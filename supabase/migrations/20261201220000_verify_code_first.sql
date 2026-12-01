-- The code is checked first, and only then are the person's details shown.
-- A checked code then pays for exactly one change, within fifteen minutes.

alter table public.detail_change_codes add column if not exists verified_at timestamptz;

create or replace function public.use_detail_code(p_id uuid, p_staff uuid, p_number text, p_hash text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_code public.detail_change_codes;
begin
  select * into v_code from public.detail_change_codes
  where id = p_id and staff_id = p_staff and target_number = p_number for update;
  if v_code.id is null or v_code.used_at is not null or v_code.expires_at <= now() or v_code.code_hash is null then return 'expired'; end if;
  if v_code.attempts >= 5 then return 'locked'; end if;
  if v_code.code_hash <> p_hash then
    update public.detail_change_codes set attempts = attempts + 1 where id = p_id;
    return case when v_code.attempts >= 4 then 'locked' else 'wrong' end;
  end if;
  update public.detail_change_codes
  set verified_at = now(), code_hash = null, expires_at = now() + interval '15 minutes'
  where id = p_id;
  return 'ok';
end;
$$;

create or replace function public.spend_detail_code(p_id uuid, p_staff uuid, p_number text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.detail_change_codes set used_at = now()
  where id = p_id and staff_id = p_staff and target_number = p_number
    and verified_at is not null and used_at is null and expires_at > now();
  return found;
end;
$$;

revoke all on function public.use_detail_code(uuid, uuid, text, text), public.spend_detail_code(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.use_detail_code(uuid, uuid, text, text), public.spend_detail_code(uuid, uuid, text) to service_role;