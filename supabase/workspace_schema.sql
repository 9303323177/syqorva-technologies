-- ============================================================================
-- SYQORVA TECHNOLOGIES — Zoho-Style Business Workspace App Schema
-- Modules: Employee & User Directory, Attendance, Leaves, Team Groups,
--          Group Tasks & Chat, and Quotations.
-- ============================================================================

-- 1. Upgrade profiles table for employee & admin workspace roles
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('client', 'employee', 'admin'));

alter table public.profiles
  add column if not exists employee_code text,
  add column if not exists department text,
  add column if not exists designation text,
  add column if not exists joining_date date,
  add column if not exists is_active boolean not null default true;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role in ('admin', 'employee')
      and is_active = true
  );
$$;

drop policy if exists "Staff view team directory profiles" on public.profiles;
create policy "Staff view team directory profiles"
  on public.profiles for select
  to authenticated
  using (public.is_staff() and role in ('admin', 'employee'));

-- 2. Employee Daily Attendance Logs
create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null default current_date,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  work_mode text not null default 'Office' check (work_mode in ('Office', 'Remote', 'Client Site')),
  status text not null default 'Present' check (status in ('Present', 'Half Day', 'Late', 'On Leave')),
  location_note text,
  daily_note text,
  worked_minutes integer,
  created_at timestamptz not null default now(),
  unique (user_id, work_date)
);

create index if not exists idx_attendance_work_date_user on public.attendance_logs (work_date desc, user_id);
alter table public.attendance_logs enable row level security;

drop policy if exists "Staff view attendance logs" on public.attendance_logs;
create policy "Staff view attendance logs"
  on public.attendance_logs for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Staff clock in own attendance" on public.attendance_logs;
create policy "Staff clock in own attendance"
  on public.attendance_logs for insert
  to authenticated
  with check (public.is_admin() or (public.is_staff() and (select auth.uid()) = user_id));

drop policy if exists "Staff update own attendance or admin updates all" on public.attendance_logs;
create policy "Staff update own attendance or admin updates all"
  on public.attendance_logs for update
  to authenticated
  using (public.is_admin() or (public.is_staff() and (select auth.uid()) = user_id))
  with check (public.is_admin() or (public.is_staff() and (select auth.uid()) = user_id));

drop policy if exists "Admins delete attendance logs" on public.attendance_logs;
create policy "Admins delete attendance logs"
  on public.attendance_logs for delete
  to authenticated
  using (public.is_admin());

-- 3. Leave Requests
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  leave_type text not null check (leave_type in ('Casual Leave', 'Sick Leave', 'Paid Leave', 'Work From Home')),
  start_date date not null,
  end_date date not null,
  reason text not null check (char_length(trim(reason)) >= 3),
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  admin_note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_leave_requests_user on public.leave_requests (user_id, created_at desc);
alter table public.leave_requests enable row level security;

drop policy if exists "Staff view own leaves or admin views all" on public.leave_requests;
create policy "Staff view own leaves or admin views all"
  on public.leave_requests for select
  to authenticated
  using (public.is_admin() or (public.is_staff() and (select auth.uid()) = user_id));

drop policy if exists "Staff submit own leave requests" on public.leave_requests;
create policy "Staff submit own leave requests"
  on public.leave_requests for insert
  to authenticated
  with check (public.is_staff() and (select auth.uid()) = user_id and status = 'Pending');

drop policy if exists "Admins review leave requests" on public.leave_requests;
create policy "Admins review leave requests"
  on public.leave_requests for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins delete leave requests" on public.leave_requests;
create policy "Admins delete leave requests"
  on public.leave_requests for delete
  to authenticated
  using (public.is_admin());

-- 4. Team Groups
create table if not exists public.team_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  department text not null default 'Engineering',
  description text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.team_groups enable row level security;

drop policy if exists "Staff view team groups" on public.team_groups;
create policy "Staff view team groups"
  on public.team_groups for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Admins manage team groups" on public.team_groups;
create policy "Admins manage team groups"
  on public.team_groups for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Team Group Members
create table if not exists public.team_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.team_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null default 'Member' check (member_role in ('Lead', 'Member')),
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create index if not exists idx_team_group_members_group on public.team_group_members (group_id, user_id);
alter table public.team_group_members enable row level security;

drop policy if exists "Staff view group members" on public.team_group_members;
create policy "Staff view group members"
  on public.team_group_members for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Admins manage group members" on public.team_group_members;
create policy "Admins manage group members"
  on public.team_group_members for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. Team Tasks (Board inside Team Groups)
create table if not exists public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.team_groups(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 2),
  description text,
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_by uuid references public.profiles(id) on delete set null,
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Urgent')),
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Review', 'Done')),
  due_date date,
  created_at timestamptz not null default now()
);

create index if not exists idx_team_tasks_group on public.team_tasks (group_id, status);
alter table public.team_tasks enable row level security;

drop policy if exists "Staff view team tasks" on public.team_tasks;
create policy "Staff view team tasks"
  on public.team_tasks for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Staff create team tasks" on public.team_tasks;
create policy "Staff create team tasks"
  on public.team_tasks for insert
  to authenticated
  with check (public.is_staff() and assigned_by = (select auth.uid()));

drop policy if exists "Staff update assigned or created tasks" on public.team_tasks;
create policy "Staff update assigned or created tasks"
  on public.team_tasks for update
  to authenticated
  using (
    public.is_admin()
    or (public.is_staff() and (assigned_to = (select auth.uid()) or assigned_by = (select auth.uid())))
  )
  with check (
    public.is_admin()
    or (public.is_staff() and (assigned_to = (select auth.uid()) or assigned_by = (select auth.uid())))
  );

drop policy if exists "Admins delete team tasks" on public.team_tasks;
create policy "Admins delete team tasks"
  on public.team_tasks for delete
  to authenticated
  using (public.is_admin());

-- 7. Team Group Chat / Announcements
create table if not exists public.team_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.team_groups(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  message text not null check (char_length(trim(message)) >= 1),
  created_at timestamptz not null default now()
);

create index if not exists idx_team_messages_group_time on public.team_messages (group_id, created_at desc);
alter table public.team_messages enable row level security;

drop policy if exists "Staff view team messages" on public.team_messages;
create policy "Staff view team messages"
  on public.team_messages for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Staff post team messages" on public.team_messages;
create policy "Staff post team messages"
  on public.team_messages for insert
  to authenticated
  with check (public.is_staff() and sender_id = (select auth.uid()));

drop policy if exists "Admins delete team messages" on public.team_messages;
create policy "Admins delete team messages"
  on public.team_messages for delete
  to authenticated
  using (public.is_admin());

-- 8. Business Quotations (Zoho Books / CRM Quote Builder)
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique,
  client_name text not null,
  company_name text,
  client_email text,
  client_phone text,
  issue_date date not null default current_date,
  valid_until date,
  currency text not null default 'INR',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null default 0,
  tax_percent numeric(5, 2) not null default 0,
  discount_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null default 0,
  notes text,
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Approved', 'Rejected', 'Converted')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quotations_created on public.quotations (created_at desc);
alter table public.quotations enable row level security;

drop policy if exists "Staff view quotations" on public.quotations;
create policy "Staff view quotations"
  on public.quotations for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Staff create or update quotations" on public.quotations;
create policy "Staff create or update quotations"
  on public.quotations for insert
  to authenticated
  with check (public.is_staff());

drop policy if exists "Staff update quotations" on public.quotations;
create policy "Staff update quotations"
  on public.quotations for update
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "Admins delete quotations" on public.quotations;
create policy "Admins delete quotations"
  on public.quotations for delete
  to authenticated
  using (public.is_admin());

-- 9. Explicit Grants for authenticated staff workspace tables
grant select, insert, update, delete on
  public.attendance_logs,
  public.leave_requests,
  public.team_groups,
  public.team_group_members,
  public.team_tasks,
  public.team_messages,
  public.quotations
  to authenticated;

grant execute on function public.is_staff() to authenticated;
