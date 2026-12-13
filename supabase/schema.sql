-- ============================================================================
-- SYQORVA TECHNOLOGIES — Complete Supabase PostgreSQL Schema, RLS & Storage
-- Execute in Supabase -> SQL Editor during backend setup.
-- ============================================================================

-- 1. Profiles & Server-Side Role Verification
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  company_name text,
  phone text,
  role text not null default 'client' check (role in ('client', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, company_name, phone, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'company_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    'client'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create policy "Users view own profile or admin views all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users update own non-role fields"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()));

create policy "Admins manage all profiles"
  on public.profiles for all
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Services (Admin-managed, Publicly readable when published)
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null,
  description text not null,
  features jsonb not null default '[]'::jsonb,
  benefits jsonb not null default '[]'::jsonb,
  process_steps jsonb not null default '[]'::jsonb,
  faqs jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.services enable row level security;

create policy "Published services are publicly readable"
  on public.services for select
  using (is_published = true or public.is_admin());

create policy "Only admins manage services"
  on public.services for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Portfolio Projects (Admin-managed, Publicly readable when published)
create table if not exists public.portfolio_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  industry text not null,
  category text not null,
  project_type text not null,
  location text,
  description text not null,
  highlights jsonb not null default '[]'::jsonb,
  screenshot_url text,
  website_url text,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.portfolio_projects enable row level security;

create policy "Published portfolio projects are publicly readable"
  on public.portfolio_projects for select
  using (is_published = true or public.is_admin());

create policy "Only admins manage portfolio projects"
  on public.portfolio_projects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 4. Project Enquiries (Public INSERT with validation, Admin-only management)
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  business_name text not null check (char_length(trim(business_name)) between 1 and 160),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text,
  service_type text not null,
  complexity text,
  selected_features jsonb not null default '[]'::jsonb,
  estimated_budget text,
  details text not null check (char_length(trim(details)) >= 5),
  status text not null default 'New' check (
    status in ('New', 'Contacted', 'Discussion', 'Quotation Sent', 'Approved', 'Rejected')
  ),
  internal_notes text,
  assigned_project_code text,
  created_at timestamptz not null default now()
);

alter table public.enquiries enable row level security;

create policy "Anyone can submit an enquiry"
  on public.enquiries for insert
  to anon, authenticated
  with check (true);

create policy "Only admins manage enquiries"
  on public.enquiries for select
  to authenticated
  using (public.is_admin());

create policy "Only admins update enquiries"
  on public.enquiries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins delete enquiries"
  on public.enquiries for delete
  to authenticated
  using (public.is_admin());

-- 5. Client Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text unique,
  client_id uuid references public.profiles(id) on delete set null,
  client_email text not null,
  project_name text not null,
  service_category text not null,
  status text not null default 'Discovery' check (
    status in ('Discovery', 'UI/UX Design', 'Development', 'Testing & QA', 'Launched', 'Maintenance', 'Completed')
  ),
  progress_percent integer not null default 10 check (progress_percent between 0 and 100),
  expected_delivery_date date,
  is_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects enable row level security;

create or replace function public.can_access_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects p
    where p.id = target_project_id
      and (
        public.is_admin()
        or p.client_id = auth.uid()
        or lower(p.client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

create policy "Clients view only own projects; admins view all"
  on public.projects for select
  to authenticated
  using (public.can_access_project(id));

create policy "Only admins manage projects"
  on public.projects for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Project Milestones
create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  due_date date,
  is_completed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.project_milestones enable row level security;

create policy "Clients view milestones for own projects"
  on public.project_milestones for select
  to authenticated
  using (public.can_access_project(project_id));

create policy "Only admins manage milestones"
  on public.project_milestones for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 7. Project Updates & Client Messages
create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_role text not null default 'admin' check (author_role in ('admin', 'client')),
  author_name text not null,
  message text not null check (char_length(trim(message)) >= 2),
  is_client_visible boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.project_updates enable row level security;

create policy "Clients view client-visible updates on own projects"
  on public.project_updates for select
  to authenticated
  using (
    public.is_admin()
    or (is_client_visible = true and public.can_access_project(project_id))
  );

create policy "Clients can post messages on own projects"
  on public.project_updates for insert
  to authenticated
  with check (
    public.is_admin()
    or (author_role = 'client' and is_client_visible = true and public.can_access_project(project_id))
  );

create policy "Only admins update or delete project updates"
  on public.project_updates for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 8. Project Documents
create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.project_documents enable row level security;

create policy "Clients view documents for own projects"
  on public.project_documents for select
  to authenticated
  using (public.can_access_project(project_id));

create policy "Only admins manage project documents"
  on public.project_documents for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 9. Pricing Settings (Admin-configured project types & multipliers)
create table if not exists public.pricing_settings (
  id uuid primary key default gen_random_uuid(),
  project_type text not null unique,
  base_price numeric(12, 2),
  per_page_price numeric(12, 2) default 0,
  basic_multiplier numeric(5, 2) not null default 1.00,
  standard_multiplier numeric(5, 2) not null default 1.25,
  advanced_multiplier numeric(5, 2) not null default 1.60,
  enterprise_multiplier numeric(5, 2) not null default 2.20,
  discount_percent numeric(5, 2) not null default 0,
  maintenance_charge numeric(12, 2) not null default 0,
  estimated_days text,
  is_configured boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.pricing_settings enable row level security;

create policy "Public can read pricing settings"
  on public.pricing_settings for select
  using (true);

create policy "Only admins manage pricing settings"
  on public.pricing_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 10. Pricing Features (Admin-configured feature prices)
create table if not exists public.pricing_features (
  id uuid primary key default gen_random_uuid(),
  group_name text not null check (group_name in ('Website', 'Mobile Application', 'Software', 'Additional')),
  feature_key text not null unique,
  label text not null,
  price numeric(12, 2),
  is_active boolean not null default true,
  sort_order integer not null default 0
);

alter table public.pricing_features enable row level security;

create policy "Public can read active pricing features"
  on public.pricing_features for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage pricing features"
  on public.pricing_features for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 11. Career Openings (Admin controls active vacancies)
create table if not exists public.career_openings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null,
  location text not null default 'Remote / Hybrid',
  type text not null default 'Internship',
  description text not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.career_openings enable row level security;

create policy "Public views active career openings"
  on public.career_openings for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage career openings"
  on public.career_openings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 12. Career Applications
create table if not exists public.career_applications (
  id uuid primary key default gen_random_uuid(),
  opening_id uuid references public.career_openings(id) on delete set null,
  applicant_name text not null check (char_length(trim(applicant_name)) >= 2),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null,
  location text not null,
  education text not null,
  skills text not null,
  position_applied text not null,
  experience text not null,
  resume_path text,
  cover_message text not null,
  status text not null default 'New' check (
    status in ('New', 'Under Review', 'Shortlisted', 'Interview', 'Selected', 'Rejected')
  ),
  internal_notes text,
  created_at timestamptz not null default now()
);

alter table public.career_applications enable row level security;

create policy "Anyone can submit a career application"
  on public.career_applications for insert
  to anon, authenticated
  with check (true);

create policy "Only admins view career applications"
  on public.career_applications for select
  to authenticated
  using (public.is_admin());

create policy "Only admins update career applications"
  on public.career_applications for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 13. Chatbot FAQ (Admin-managed FAQ entries)
create table if not exists public.chatbot_faq (
  id uuid primary key default gen_random_uuid(),
  keywords text not null,
  question text not null,
  answer text not null,
  action_label text,
  action_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0
);

alter table public.chatbot_faq enable row level security;

create policy "Public reads active chatbot FAQs"
  on public.chatbot_faq for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage chatbot FAQs"
  on public.chatbot_faq for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 14. Contact Messages & Newsletter + Site Contact Settings
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text,
  subject text,
  message text not null,
  status text not null default 'New' check (status in ('New', 'Replied', 'Archived')),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

create policy "Anyone can submit contact messages"
  on public.contact_messages for insert
  to anon, authenticated
  with check (true);

create policy "Only admins read or update contact messages"
  on public.contact_messages for select
  to authenticated
  using (public.is_admin());

create policy "Only admins update contact messages"
  on public.contact_messages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  language text not null default 'en' check (language in ('en', 'hi')),
  subscribed_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

create policy "Anyone can subscribe to newsletter"
  on public.newsletter_subscribers for insert
  to anon, authenticated
  with check (true);

create policy "Only admins view newsletter subscribers"
  on public.newsletter_subscribers for select
  to authenticated
  using (public.is_admin());

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

create policy "Public reads site settings"
  on public.site_settings for select
  using (true);

create policy "Only admins manage site settings"
  on public.site_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- Private & Portfolio Storage Buckets + Access Policies
-- ============================================================================
insert into storage.buckets (id, name, public)
values
  ('resumes', 'resumes', false),
  ('project-documents', 'project-documents', false),
  ('portfolio-assets', 'portfolio-assets', true)
on conflict (id) do nothing;

create policy "Public can upload validated resumes"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'resumes');

create policy "Only admins can read or download resumes"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'resumes' and public.is_admin());

create policy "Only admins manage project documents in storage"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'project-documents' and public.is_admin())
  with check (bucket_id = 'project-documents' and public.is_admin());

create policy "Public reads portfolio screenshots"
  on storage.objects for select
  using (bucket_id = 'portfolio-assets');

create policy "Only admins upload portfolio screenshots"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'portfolio-assets' and public.is_admin());

-- ============================================================================
-- Explicit Schema, Table & Function Privileges for anon / authenticated roles
-- (Required on Supabase projects where default public schema grants are restricted;
--  row-level authorization remains strictly enforced by RLS policies above.)
-- ============================================================================
grant usage on schema public to anon, authenticated;

grant select on public.services, public.portfolio_projects, public.pricing_settings,
  public.pricing_features, public.career_openings, public.chatbot_faq,
  public.site_settings to anon;

grant insert on public.enquiries, public.contact_messages,
  public.newsletter_subscribers, public.career_applications to anon;

grant select, insert, update, delete on
  public.profiles, public.services, public.portfolio_projects, public.enquiries,
  public.projects, public.project_milestones, public.project_updates,
  public.project_documents, public.pricing_settings, public.pricing_features,
  public.career_openings, public.career_applications, public.chatbot_faq,
  public.contact_messages, public.newsletter_subscribers, public.site_settings
  to authenticated;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.can_access_project(uuid) to anon, authenticated;

-- ============================================================================
-- Grant Founder Admin Role after creating user sakshiydv788@gmail.com:
--   update public.profiles set role = 'admin' where email = 'sakshiydv788@gmail.com';
-- ============================================================================
