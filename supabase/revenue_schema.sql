-- ============================================================================
-- SYQORVA TECHNOLOGIES — Revenue Operations, Orders, UPI QR, CRM Prospects & Alerts
-- ============================================================================

-- 1. Private Store Payment Config (Admin uploads Paytm UPI QR PDF/Image inside /app/)
-- Never exposes raw UPI/bank metadata in GitHub source code.
create table if not exists public.store_payment_config (
  id text primary key default 'default',
  qr_image_data text,
  qr_label text not null default 'SYQORVA TECHNOLOGIES • Paytm Business UPI',
  instructions text not null default 'Scan with Paytm, PhonePe, Google Pay, or any BHIM UPI app, pay the exact Order Amount, and submit your 12-digit UTR / Transaction ID below.',
  is_active boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.store_payment_config enable row level security;

drop policy if exists "Only admins manage payment config" on public.store_payment_config;
create policy "Only admins manage payment config"
  on public.store_payment_config for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.store_payment_config (id, is_active)
values ('default', false)
on conflict (id) do nothing;

-- 2. Customer Orders (Public order creation strictly as PENDING_PAYMENT; Admin-only verification)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 120),
  business_name text,
  customer_email text not null check (customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone text not null check (char_length(trim(customer_phone)) between 8 and 24),
  package_slug text not null check (package_slug in ('micro-boost', 'starter-web', 'growth-crm')),
  package_title text not null,
  amount_inr integer not null check (amount_inr > 0),
  payment_method text not null default 'PAYTM_UPI_QR',
  utr_reference text,
  payment_notes text,
  status text not null default 'PENDING_PAYMENT' check (
    status in ('PENDING_PAYMENT', 'PENDING_VERIFICATION', 'VERIFIED_PAID', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')
  ),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

drop policy if exists "Anyone can create pending orders" on public.orders;
create policy "Anyone can create pending orders"
  on public.orders for insert
  to anon, authenticated
  with check (
    status = 'PENDING_PAYMENT'
    and verified_by is null
    and verified_at is null
  );

drop policy if exists "Staff can view and manage orders" on public.orders;
create policy "Staff can view and manage orders"
  on public.orders for select
  to authenticated
  using (public.is_staff());

drop policy if exists "Admins manage order verification" on public.orders;
create policy "Admins manage order verification"
  on public.orders for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3. Notifications & Automation Event Log
create table if not exists public.notifications_log (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'NEW_ENQUIRY',
      'NEW_ORDER',
      'UTR_SUBMITTED',
      'PAYMENT_VERIFIED',
      'NEW_PROSPECT',
      'NEW_CLIENT_SIGNUP',
      'DAILY_SUMMARY'
    )
  ),
  title text not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.notifications_log enable row level security;

drop policy if exists "Staff manage notifications" on public.notifications_log;
create policy "Staff manage notifications"
  on public.notifications_log for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- Automated DB triggers for real-time notification feed
create or replace function public.notify_on_enquiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications_log (event_type, title, body, metadata)
  values (
    'NEW_ENQUIRY',
    'New Website Enquiry: ' || coalesce(new.business_name, new.name),
    new.name || ' (' || new.email || ') requested ' || new.service_type,
    jsonb_build_object('enquiry_id', new.id, 'email', new.email, 'phone', new.phone)
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_enquiry on public.enquiries;
create trigger trg_notify_enquiry
  after insert on public.enquiries
  for each row execute function public.notify_on_enquiry();

create or replace function public.notify_on_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications_log (event_type, title, body, metadata)
  values (
    'NEW_ORDER',
    'New Order ' || new.order_code || ' (Rs.' || new.amount_inr || ')',
    new.customer_name || ' ordered ' || new.package_title || ' (' || new.status || ')',
    jsonb_build_object('order_id', new.id, 'order_code', new.order_code, 'amount_inr', new.amount_inr)
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_order on public.orders;
create trigger trg_notify_order
  after insert on public.orders
  for each row execute function public.notify_on_order();

create or replace function public.notify_on_profile_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications_log (event_type, title, body, metadata)
  values (
    'NEW_CLIENT_SIGNUP',
    'New Account Registered: ' || coalesce(nullif(trim(new.full_name), ''), new.email),
    'Role: ' || new.role || ' | Email: ' || new.email,
    jsonb_build_object('user_id', new.id, 'role', new.role)
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_profile on public.profiles;
create trigger trg_notify_profile
  after insert on public.profiles
  for each row execute function public.notify_on_profile_signup();

-- 4. Secure Checkout Lookup & UTR Submission RPCs (Requires matching Order ID + Email)
create or replace function public.get_checkout_order(p_order_code text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_cfg public.store_payment_config%rowtype;
begin
  select * into v_order
  from public.orders
  where upper(trim(order_code)) = upper(trim(p_order_code))
    and lower(trim(customer_email)) = lower(trim(p_email))
  limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select * into v_cfg
  from public.store_payment_config
  where id = 'default'
  limit 1;

  return jsonb_build_object(
    'found', true,
    'order', jsonb_build_object(
      'order_code', v_order.order_code,
      'customer_name', v_order.customer_name,
      'business_name', coalesce(v_order.business_name, ''),
      'customer_email', v_order.customer_email,
      'package_slug', v_order.package_slug,
      'package_title', v_order.package_title,
      'amount_inr', v_order.amount_inr,
      'status', v_order.status,
      'utr_reference', coalesce(v_order.utr_reference, ''),
      'verified_at', v_order.verified_at,
      'created_at', v_order.created_at
    ),
    'payment_qr', jsonb_build_object(
      'is_active', coalesce(v_cfg.is_active, false) and coalesce(v_cfg.qr_image_data, '') <> '',
      'qr_image_data', case when coalesce(v_cfg.is_active, false) then coalesce(v_cfg.qr_image_data, '') else '' end,
      'qr_label', coalesce(v_cfg.qr_label, 'SYQORVA TECHNOLOGIES • Paytm Business UPI'),
      'instructions', coalesce(v_cfg.instructions, '')
    )
  );
end;
$$;

revoke all on function public.get_checkout_order(text, text) from public;
grant execute on function public.get_checkout_order(text, text) to anon, authenticated;

create or replace function public.submit_order_utr(p_order_code text, p_email text, p_utr text, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_clean_utr text := trim(coalesce(p_utr, ''));
begin
  if char_length(v_clean_utr) < 6 or char_length(v_clean_utr) > 64 then
    raise exception 'Please enter a valid UPI UTR / Transaction Reference (6-64 characters).';
  end if;

  select * into v_order
  from public.orders
  where upper(trim(order_code)) = upper(trim(p_order_code))
    and lower(trim(customer_email)) = lower(trim(p_email))
  limit 1;

  if not found then
    raise exception 'Order not found for that Order ID and Email.';
  end if;

  if v_order.status in ('VERIFIED_PAID', 'IN_PROGRESS', 'COMPLETED') then
    return jsonb_build_object('ok', true, 'status', v_order.status, 'order_code', v_order.order_code);
  end if;

  if v_order.status = 'CANCELLED' then
    raise exception 'This order was cancelled. Please create a new order.';
  end if;

  update public.orders
  set
    utr_reference = v_clean_utr,
    payment_notes = nullif(trim(coalesce(p_note, '')), ''),
    status = 'PENDING_VERIFICATION'
  where id = v_order.id;

  insert into public.notifications_log (event_type, title, body, metadata)
  values (
    'UTR_SUBMITTED',
    'UTR Submitted: ' || v_order.order_code || ' (Rs.' || v_order.amount_inr || ')',
    v_order.customer_name || ' submitted UTR "' || v_clean_utr || '". Manual bank/Paytm verification required.',
    jsonb_build_object('order_id', v_order.id, 'order_code', v_order.order_code, 'utr', v_clean_utr)
  );

  return jsonb_build_object('ok', true, 'status', 'PENDING_VERIFICATION', 'order_code', v_order.order_code);
end;
$$;

revoke all on function public.submit_order_utr(text, text, text, text) from public;
grant execute on function public.submit_order_utr(text, text, text, text) to anon, authenticated;

-- 5. Verified Sales Prospects Pipeline (Internal Staff CRM)
create table if not exists public.sales_prospects (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  category text not null,
  city text not null,
  state text not null default 'Uttar Pradesh',
  website text,
  public_email text,
  public_phone text,
  enquiry_page text,
  source_url text not null,
  requirement text not null,
  pitch_angle text not null,
  recommended_package text not null default 'starter-web',
  potential_inr integer not null default 2500,
  priority text not null default 'High' check (priority in ('High', 'Medium', 'Low')),
  outreach_status text not null default 'Draft Ready' check (
    outreach_status in ('Researched', 'Draft Ready', 'Contacted', 'Replied', 'Interested', 'Proposal Sent', 'Won', 'Lost')
  ),
  personalized_pitch text,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.sales_prospects enable row level security;

drop policy if exists "Staff manage sales prospects" on public.sales_prospects;
create policy "Staff manage sales prospects"
  on public.sales_prospects for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- 6. Explicit Table Privileges for PostgREST (RLS enforces row-level authorization)
grant insert on public.orders to anon, authenticated;
grant select, update on public.orders to authenticated;
grant select, insert, update, delete on public.store_payment_config to authenticated;
grant select, insert, update, delete on public.sales_prospects to authenticated;
grant select, insert, update, delete on public.notifications_log to authenticated;
notify pgrst, 'reload schema';
