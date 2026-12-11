-- Boundary XI: Supabase database foundation
-- Run this entire file once in Supabase Dashboard > SQL Editor.
-- Public visitors may submit registration details, but cannot read or edit records.
-- Only user IDs explicitly added to public.admin_users can use the admin panel.

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  registration_code text not null unique
    default ('BXI-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  player_name text not null check (char_length(btrim(player_name)) between 2 and 80),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  email text,
  city text not null check (char_length(btrim(city)) between 2 and 80),
  age smallint not null check (age between 12 and 70),
  cricket_role text not null check (cricket_role in ('Batter', 'Bowler', 'All-rounder', 'Wicketkeeper')),
  batting_style text not null check (batting_style in ('Right-hand', 'Left-hand', 'Not applicable')),
  bowling_style text not null check (bowling_style in (
    'Right-arm fast', 'Left-arm fast', 'Right-arm medium', 'Left-arm medium',
    'Right-arm spin', 'Left-arm spin', 'Do not bowl'
  )),
  payment_amount numeric(10,2) not null default 500 check (payment_amount = 500),
  transaction_reference text not null check (char_length(btrim(transaction_reference)) between 6 and 80),
  -- "submitted" means a player supplied a reference. It does NOT mean the payment is verified.
  payment_status text not null default 'submitted'
    check (payment_status in ('submitted', 'verified', 'rejected', 'refunded')),
  auction_status text not null default 'pending'
    check (auction_status in ('pending', 'selected', 'not_selected')),
  refund_status text not null default 'not_due'
    check (refund_status in ('not_due', 'pending', 'processed')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists registrations_transaction_reference_unique
  on public.registrations (lower(btrim(transaction_reference)));
create index if not exists registrations_created_at_idx
  on public.registrations (created_at desc);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'admin' check (role in ('owner', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.registration_audit (
  id bigint generated always as identity primary key,
  registration_id uuid not null references public.registrations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  previous_state jsonb not null,
  new_state jsonb not null,
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER avoids a recursive policy on admin_users.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users as au
    where au.user_id = (select auth.uid())
  );
$$;
grant execute on function public.is_admin() to authenticated;

create or replace function public.set_registration_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists registrations_set_updated_at on public.registrations;
create trigger registrations_set_updated_at
before update on public.registrations
for each row execute function public.set_registration_updated_at();

-- Audit status changes without copying player PII into the audit payload.
create or replace function public.audit_registration_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.payment_status is distinct from new.payment_status
     or old.auction_status is distinct from new.auction_status
     or old.refund_status is distinct from new.refund_status
     or old.admin_notes is distinct from new.admin_notes then
    insert into public.registration_audit (
      registration_id, actor_user_id, previous_state, new_state
    ) values (
      new.id,
      (select auth.uid()),
      jsonb_build_object(
        'payment_status', old.payment_status,
        'auction_status', old.auction_status,
        'refund_status', old.refund_status,
        'admin_notes', old.admin_notes
      ),
      jsonb_build_object(
        'payment_status', new.payment_status,
        'auction_status', new.auction_status,
        'refund_status', new.refund_status,
        'admin_notes', new.admin_notes
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists registrations_audit_status_change on public.registrations;
create trigger registrations_audit_status_change
after update on public.registrations
for each row execute function public.audit_registration_status_change();

alter table public.registrations enable row level security;
alter table public.admin_users enable row level security;
alter table public.registration_audit enable row level security;

grant usage on schema public to anon, authenticated;
revoke all on table public.registrations from anon, authenticated;
revoke all on table public.admin_users from anon, authenticated;
revoke all on table public.registration_audit from anon, authenticated;

-- Public registration can INSERT only player-provided fields.
-- It cannot set payment, auction, refund, registration-code or timestamp fields.
grant insert (
  player_name, phone, email, city, age, cricket_role,
  batting_style, bowling_style, transaction_reference
) on public.registrations to anon;

-- Admin reads are protected by RLS. Admin updates are column-restricted.
grant select on public.registrations to authenticated;
grant update (payment_status, auction_status, refund_status, admin_notes)
  on public.registrations to authenticated;
grant select on public.admin_users to authenticated;
grant select on public.registration_audit to authenticated;

drop policy if exists "Public can submit a registration" on public.registrations;
create policy "Public can submit a registration"
  on public.registrations for insert to anon
  with check (true);

drop policy if exists "Admins can view registrations" on public.registrations;
create policy "Admins can view registrations"
  on public.registrations for select to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update registration statuses" on public.registrations;
create policy "Admins can update registration statuses"
  on public.registrations for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can view their own admin record" on public.admin_users;
create policy "Admins can view their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins can view registration audit" on public.registration_audit;
create policy "Admins can view registration audit"
  on public.registration_audit for select to authenticated
  using (public.is_admin());

-- Add the first admin manually after creating that user in Supabase Auth.
-- See SUPABASE_SETUP.md for the exact INSERT statement.


-- Boundary XI: public registration submission RPC
-- Run this once for the already-created Supabase project.
-- It lets a public player submit details and receive ONLY a registration code.
-- Public users cannot SELECT rows from the registrations table.

create or replace function public.submit_public_registration(
  p_player_name text,
  p_phone text,
  p_email text,
  p_city text,
  p_age smallint,
  p_cricket_role text,
  p_batting_style text,
  p_bowling_style text,
  p_transaction_reference text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registration_code text;
begin
  insert into public.registrations (
    player_name,
    phone,
    email,
    city,
    age,
    cricket_role,
    batting_style,
    bowling_style,
    transaction_reference
  ) values (
    btrim(p_player_name),
    btrim(p_phone),
    nullif(btrim(coalesce(p_email, '')), ''),
    btrim(p_city),
    p_age,
    p_cricket_role,
    p_batting_style,
    p_bowling_style,
    btrim(p_transaction_reference)
  )
  returning registration_code into v_registration_code;

  return v_registration_code;
end;
$$;

-- Remove direct table insertion so anonymous clients must use the narrow RPC.
revoke insert on public.registrations from anon;
revoke insert (
  player_name, phone, email, city, age, cricket_role,
  batting_style, bowling_style, transaction_reference
) on public.registrations from anon;

revoke all on function public.submit_public_registration(
  text, text, text, text, smallint, text, text, text, text
) from public;

grant execute on function public.submit_public_registration(
  text, text, text, text, smallint, text, text, text, text
) to anon;
