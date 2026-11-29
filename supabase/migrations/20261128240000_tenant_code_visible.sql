-- The landlord can read a code again while it is still waiting to be used.
-- Only managers of that account can read invitations (see the row rule), and the
-- code is erased the moment it is used or cancelled.

alter table public.tenant_invitations add column if not exists code text;
grant select (code) on public.tenant_invitations to authenticated;

create or replace function public.keep_waiting_tenant_codes_only()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.accepted_at is not null or new.revoked_at is not null then
    new.code := null;
  end if;
  return new;
end;
$$;
revoke all on function public.keep_waiting_tenant_codes_only() from public, anon, authenticated;
drop trigger if exists tenant_invitations_forget_code on public.tenant_invitations;
create trigger tenant_invitations_forget_code before update on public.tenant_invitations
  for each row execute function public.keep_waiting_tenant_codes_only();

-- The same function as before, now keeping the code beside its fingerprint.
do $$
declare v_fn text; v_new text;
begin
  select pg_get_functiondef('public.create_tenant_invitation(uuid, uuid, text)'::regprocedure) into v_fn;
  if position('token_hash, code,' in v_fn) = 0 then
    v_new := replace(v_fn, 'token_hash, created_by)', 'token_hash, code, created_by)');
    v_new := replace(v_new, 'public.tenant_token_hash(v_code), (select auth.uid()));', 'public.tenant_token_hash(v_code), v_code, (select auth.uid()));');
    if v_new = v_fn or position('v_code, (select auth.uid())' in v_new) = 0 then
      raise exception 'Could not update create_tenant_invitation.';
    end if;
    execute v_new;
  end if;
end $$;
