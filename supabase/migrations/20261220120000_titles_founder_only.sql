-- Only the founder (the protected owner) may choose titles, unless the founder
-- has approved another owner to do it too. The rule is enforced by a trigger on
-- the team table as well as by the function, so it holds even if someone tries
-- to change a title without going through the Team page.

alter table public.app_roles add column if not exists can_set_titles boolean not null default false;

-- True for the founder, and for an owner the founder has approved.
create or replace function public.can_change_titles()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.protected_owner p where p.user_id = (select auth.uid()))
      or exists (
        select 1 from public.app_roles r
        where r.user_id = (select auth.uid()) and r.role = 'admin' and r.can_set_titles
      );
$$;
revoke all on function public.can_change_titles() from public, anon;
grant execute on function public.can_change_titles() to authenticated;

-- What the signed-in person may do about titles, so the Team page can show it.
create or replace function public.my_title_rights()
returns table (can_change boolean, is_founder boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select public.can_change_titles()),
    exists (select 1 from public.protected_owner p where p.user_id = (select auth.uid()));
$$;
revoke all on function public.my_title_rights() from public, anon;
grant execute on function public.my_title_rights() to authenticated;

-- The guard: nobody changes a title, or who may change titles, without the right to.
create or replace function public.app_roles_title_guard()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Changes made by the database itself, with no signed-in person, are left alone.
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.title is distinct from old.title and not (select public.can_change_titles()) then
    raise exception 'Only the founder, or someone the founder has allowed, may choose titles.';
  end if;
  if new.can_set_titles is distinct from old.can_set_titles
     and not exists (select 1 from public.protected_owner p where p.user_id = (select auth.uid())) then
    raise exception 'Only the founder may allow others to choose titles.';
  end if;
  -- Someone who stops being an owner loses the approval; it must be given again.
  if new.role is distinct from old.role and new.role <> 'admin' then
    new.can_set_titles := false;
  end if;
  return new;
end;
$$;
revoke all on function public.app_roles_title_guard() from public, anon, authenticated;
drop trigger if exists app_roles_title_guard on public.app_roles;
create trigger app_roles_title_guard before update on public.app_roles
  for each row execute function public.app_roles_title_guard();

-- Choosing a title now needs that right.
create or replace function public.set_team_title(p_user_id uuid, p_title text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  if not (select public.can_change_titles()) then
    raise exception 'Only the founder, or someone the founder has allowed, may choose titles.';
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

-- The founder approves (or stops approving) another owner to choose titles.
create or replace function public.set_title_editor(p_user_id uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.protected_owner p where p.user_id = (select auth.uid())) then
    raise exception 'Only the founder may allow others to choose titles.';
  end if;
  if exists (select 1 from public.protected_owner p where p.user_id = p_user_id) then
    return; -- the founder can always choose titles
  end if;
  if not exists (select 1 from public.app_roles r where r.user_id = p_user_id and r.role = 'admin') then
    raise exception 'Only an owner can be allowed to choose titles.';
  end if;
  update public.app_roles set can_set_titles = coalesce(p_on, false) where user_id = p_user_id;
end;
$$;
revoke all on function public.set_title_editor(uuid, boolean) from public, anon;
grant execute on function public.set_title_editor(uuid, boolean) to authenticated;

-- The team list also says who has been approved.
drop function if exists public.admin_team_roles();
create function public.admin_team_roles()
returns table (user_id uuid, role text, created_at timestamptz, staff_number bigint, title text, can_set_titles boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_owner()) then
    raise exception 'Only the owner may see the dashboard team.';
  end if;
  return query
    select r.user_id, r.role, r.created_at, r.staff_number, r.title, r.can_set_titles
    from public.app_roles r
    order by r.created_at asc;
end;
$$;
revoke all on function public.admin_team_roles() from public, anon;
grant execute on function public.admin_team_roles() to authenticated, service_role;
