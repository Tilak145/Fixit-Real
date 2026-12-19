-- A job title for each person on the dashboard team (Co-owner, President, Vice
-- President, Manager and so on). It is only a name: what a person can open is
-- still decided by their access (owner, manager or staff) and the screens the
-- owner switches on for them. Only an owner may set a title.

alter table public.app_roles add column if not exists title text;

alter table public.app_roles drop constraint if exists app_roles_title_length;
alter table public.app_roles add constraint app_roles_title_length
  check (title is null or char_length(title) between 1 and 40);

-- The team list now carries each person's title.
drop function if exists public.admin_team_roles();
create function public.admin_team_roles()
returns table (user_id uuid, role text, created_at timestamptz, staff_number bigint, title text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_owner()) then
    raise exception 'Only the owner may see the dashboard team.';
  end if;
  return query
    select r.user_id, r.role, r.created_at, r.staff_number, r.title
    from public.app_roles r
    order by r.created_at asc;
end;
$$;
revoke all on function public.admin_team_roles() from public, anon;
grant execute on function public.admin_team_roles() to authenticated, service_role;

-- Choose (or clear) a title. An empty title removes it.
create or replace function public.set_team_title(p_user_id uuid, p_title text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  if not (select public.is_owner()) then
    raise exception 'Only the owner may choose titles.';
  end if;
  if not exists (select 1 from public.app_roles where user_id = p_user_id) then
    raise exception 'That account does not work in the dashboard.';
  end if;
  if v_title is not null and char_length(v_title) > 40 then
    raise exception 'A title can be at most 40 characters.';
  end if;
  update public.app_roles set title = v_title where user_id = p_user_id;
end;
$$;
revoke all on function public.set_team_title(uuid, text) from public, anon;
grant execute on function public.set_team_title(uuid, text) to authenticated;
