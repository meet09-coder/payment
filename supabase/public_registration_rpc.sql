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
