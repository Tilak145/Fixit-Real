-- The site owner chooses which dashboard sections free property accounts get.
-- An account marked paid gets all of them. Marking is done by hand: nothing here
-- takes or asks for a payment.

alter table public.organizations add column if not exists plan text not null default 'free' check (plan in ('free', 'paid'));

create table if not exists public.property_features (
  feature text primary key check (feature in ('tenants', 'calendar', 'pros', 'money')),
  free boolean not null
);
insert into public.property_features (feature, free)
values ('tenants', true), ('calendar', false), ('pros', false), ('money', false)
on conflict (feature) do nothing;
alter table public.property_features enable row level security;
revoke all on public.property_features from anon, authenticated;

create or replace function public.org_has_feature(p_org uuid, p_feature text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.plan = 'paid')
      or coalesce((select f.free from public.property_features f where f.feature = p_feature), false);
$$;
revoke all on function public.org_has_feature(uuid, text) from public, anon, authenticated;

-- What the signed-in member's own account may use.
create or replace function public.my_property_features(p_org uuid)
returns table (feature text, allowed boolean)
language sql stable security definer set search_path = ''
as $$
  select f.feature, public.org_has_feature(p_org, f.feature)
  from public.property_features f
  where public.is_org_member(p_org);
$$;
revoke all on function public.my_property_features(uuid) from public, anon;
grant execute on function public.my_property_features(uuid) to authenticated;

-- The database refuses new records for a section the account does not have.
-- Old records stay, so nothing is lost if an account goes back to free.
create or replace function public.require_property_feature()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not public.org_has_feature(new.organization_id, tg_argv[0]) then
    raise exception 'This is part of the paid plan.';
  end if;
  return new;
end;
$$;
revoke all on function public.require_property_feature() from public, anon, authenticated;

drop trigger if exists tenant_invitations_feature on public.tenant_invitations;
create trigger tenant_invitations_feature before insert on public.tenant_invitations
  for each row execute function public.require_property_feature('tenants');
drop trigger if exists recurring_maintenance_feature on public.recurring_maintenance;
create trigger recurring_maintenance_feature before insert on public.recurring_maintenance
  for each row execute function public.require_property_feature('calendar');
drop trigger if exists favorite_pros_feature on public.favorite_pros;
create trigger favorite_pros_feature before insert on public.favorite_pros
  for each row execute function public.require_property_feature('pros');
drop trigger if exists expense_records_feature on public.expense_records;
create trigger expense_records_feature before insert on public.expense_records
  for each row execute function public.require_property_feature('money');

-- ---- The owner's controls ---------------------------------------------------

create or replace function public.admin_property_plans()
returns table (organization_id uuid, plan text)
language sql stable security definer set search_path = ''
as $$
  select o.id, o.plan from public.organizations o where (select public.is_owner());
$$;

create or replace function public.admin_property_features()
returns table (feature text, free boolean)
language sql stable security definer set search_path = ''
as $$
  select f.feature, f.free from public.property_features f where (select public.is_owner()) order by f.feature;
$$;

create or replace function public.set_property_plan(p_org uuid, p_plan text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_owner()) then raise exception 'Only the FixIt owner may change a plan.'; end if;
  if p_plan not in ('free', 'paid') then raise exception 'Unknown plan.'; end if;
  update public.organizations set plan = p_plan where id = p_org;
end;
$$;

create or replace function public.set_property_feature(p_feature text, p_free boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_owner()) then raise exception 'Only the FixIt owner may change this.'; end if;
  update public.property_features set free = p_free where feature = p_feature;
  if not found then raise exception 'Unknown section.'; end if;
end;
$$;

revoke all on function public.admin_property_plans(), public.admin_property_features(),
  public.set_property_plan(uuid, text), public.set_property_feature(text, boolean) from public, anon;
grant execute on function public.admin_property_plans(), public.admin_property_features(),
  public.set_property_plan(uuid, text), public.set_property_feature(text, boolean) to authenticated;
