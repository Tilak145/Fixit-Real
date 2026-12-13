-- Pros inviting pros.
--
-- Every pro has an invite code. A new pro may enter one code when they join. An
-- invite COUNTS only once the invited pro has finished a real job: a customer
-- accepted their price and the job was closed. Every 5 counted invites earns the
-- inviter one free month, up to 3 free months in all. The free month is added to
-- the founding free period (if the pro is still on it). A pro on a paid plan
-- keeps the earned month on record for FixIt to credit by hand.
--
-- FixIt can also make special codes (a partner, an event). Those only record
-- where a pro came from; they never earn anyone a free month.
--
-- All of it is reached through the functions below. The tables themselves are
-- closed to the browser, so nobody can edit a count, a code or a free month.

create table if not exists public.invite_codes (
  code text primary key check (code = upper(code) and char_length(code) between 4 and 32),
  kind text not null check (kind in ('pro', 'special')),
  provider_id uuid unique references public.providers (id) on delete cascade,
  label text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind = 'pro') = (provider_id is not null))
);

create table if not exists public.provider_invites (
  id uuid primary key default gen_random_uuid(),
  invited_provider_id uuid not null unique references public.providers (id) on delete cascade,
  code text not null references public.invite_codes (code),
  inviter_provider_id uuid references public.providers (id) on delete set null,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  revoked_at timestamptz
);
create index if not exists provider_invites_inviter_idx on public.provider_invites (inviter_provider_id);

create table if not exists public.provider_invite_rewards (
  provider_id uuid primary key references public.providers (id) on delete cascade,
  months_earned integer not null default 0 check (months_earned between 0 and 3),
  months_applied integer not null default 0 check (months_applied between 0 and 3)
);

alter table public.invite_codes enable row level security;
alter table public.provider_invites enable row level security;
alter table public.provider_invite_rewards enable row level security;
revoke all on table public.invite_codes, public.provider_invites, public.provider_invite_rewards from anon, authenticated;

-- The most free months invites can ever earn, and how many invites make one.
create or replace function public.invites_per_free_month() returns integer language sql immutable as $$ select 5 $$;
create or replace function public.invite_months_cap() returns integer language sql immutable as $$ select 3 $$;

-- ---------------------------------------------------------------------------
-- A pro's own code, created the first time they ask.
-- ---------------------------------------------------------------------------
create or replace function public.my_invite_summary()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_provider uuid;
  v_code text;
  v_counted integer;
  v_joined integer;
  v_earned integer := 0;
  v_applied integer := 0;
begin
  select id into v_provider from public.providers where auth_user_id = (select auth.uid());
  if v_provider is null then
    raise exception 'Only professionals have an invite code.';
  end if;

  select code into v_code from public.invite_codes where provider_id = v_provider;
  if v_code is null then
    loop
      v_code := 'FIX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      begin
        insert into public.invite_codes (code, kind, provider_id) values (v_code, 'pro', v_provider);
        exit;
      exception when unique_violation then
        select code into v_code from public.invite_codes where provider_id = v_provider;
        exit when v_code is not null;
      end;
    end loop;
  end if;

  select count(*) filter (where qualified_at is not null and revoked_at is null),
         count(*) filter (where revoked_at is null)
    into v_counted, v_joined
    from public.provider_invites where inviter_provider_id = v_provider;
  select months_earned, months_applied into v_earned, v_applied
    from public.provider_invite_rewards where provider_id = v_provider;

  return jsonb_build_object(
    'code', v_code,
    'counted', coalesce(v_counted, 0),
    'joined', coalesce(v_joined, 0),
    'per_month', public.invites_per_free_month(),
    'months_earned', coalesce(v_earned, 0),
    'months_applied', coalesce(v_applied, 0),
    'months_cap', public.invite_months_cap()
  );
end;
$$;
revoke all on function public.my_invite_summary() from public, anon;
grant execute on function public.my_invite_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- A new pro enters a code. Once only, and not their own.
-- ---------------------------------------------------------------------------
create or replace function public.use_invite_code(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me public.providers;
  v_code public.invite_codes;
begin
  select * into v_me from public.providers where auth_user_id = (select auth.uid());
  if v_me.id is null then
    raise exception 'Sign up as a professional first.';
  end if;
  if v_me.created_at < now() - interval '30 days' then
    raise exception 'Invite codes can only be used when you join.';
  end if;
  if exists (select 1 from public.provider_invites where invited_provider_id = v_me.id) then
    raise exception 'You have already used an invite code.';
  end if;
  select * into v_code from public.invite_codes where code = upper(btrim(coalesce(p_code, ''))) and active;
  if v_code.code is null then
    raise exception 'That invite code was not found. Check it and try again.';
  end if;
  if v_code.provider_id = v_me.id then
    raise exception 'You cannot use your own invite code.';
  end if;
  insert into public.provider_invites (invited_provider_id, code, inviter_provider_id)
  values (v_me.id, v_code.code, v_code.provider_id);
end;
$$;
revoke all on function public.use_invite_code(text) from public, anon;
grant execute on function public.use_invite_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- The moment a job is closed, check whether it makes an invite count.
-- A job qualifies when its customer has an account other than the pro's own or
-- the inviter's, and the pro's accepted price is on it.
-- ---------------------------------------------------------------------------
create or replace function public.invites_count_completed_job()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pro uuid;
  v_invite public.provider_invites;
  v_inviter_user uuid;
  v_pro_user uuid;
  v_counted integer;
  v_target integer;
  v_have integer;
  v_more integer;
  v_end timestamptz;
  v_plan text;
  v_sub text;
  v_claims text;
begin
  if new.status <> 'completed' or old.status = 'completed' or new.customer_user_id is null then
    return new;
  end if;
  select q.provider_id into v_pro from public.quotes q
    where q.quote_request_id = new.id and q.status = 'accepted' limit 1;
  if v_pro is null then return new; end if;

  select * into v_invite from public.provider_invites
    where invited_provider_id = v_pro and qualified_at is null and revoked_at is null;
  if v_invite.id is null or v_invite.inviter_provider_id is null then
    -- Special codes only record the source; they never earn a free month.
    if v_invite.id is not null then
      update public.provider_invites set qualified_at = now() where id = v_invite.id;
    end if;
    return new;
  end if;

  select auth_user_id into v_pro_user from public.providers where id = v_pro;
  select auth_user_id into v_inviter_user from public.providers where id = v_invite.inviter_provider_id;
  if new.customer_user_id in (v_pro_user, v_inviter_user) then
    return new;
  end if;

  update public.provider_invites set qualified_at = now() where id = v_invite.id;

  select count(*) into v_counted from public.provider_invites
    where inviter_provider_id = v_invite.inviter_provider_id and qualified_at is not null and revoked_at is null;
  v_target := least(public.invite_months_cap(), v_counted / public.invites_per_free_month());

  insert into public.provider_invite_rewards (provider_id) values (v_invite.inviter_provider_id)
    on conflict (provider_id) do nothing;
  select months_earned into v_have from public.provider_invite_rewards where provider_id = v_invite.inviter_provider_id;
  v_more := v_target - v_have;
  if v_more <= 0 then return new; end if;

  update public.provider_invite_rewards set months_earned = v_target where provider_id = v_invite.inviter_provider_id;

  -- Option A: extend the founding free period. A pro on a paid plan keeps the
  -- earned month on record for FixIt to credit by hand.
  select plan, trial_ends_at into v_plan, v_end from public.providers where id = v_invite.inviter_provider_id;
  if v_plan = 'founding' and v_end is not null then
    -- This is the platform's own change to a locked field, not the pro editing it.
    v_claims := current_setting('request.jwt.claims', true);
    v_sub := current_setting('request.jwt.claim.sub', true);
    perform set_config('request.jwt.claims', '', true);
    perform set_config('request.jwt.claim.sub', '', true);
    update public.providers
      set trial_ends_at = greatest(v_end, now()) + make_interval(months => v_more)
      where id = v_invite.inviter_provider_id;
    perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
    perform set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true);
    update public.provider_invite_rewards set months_applied = months_applied + v_more
      where provider_id = v_invite.inviter_provider_id;
  end if;
  return new;
end;
$$;
revoke all on function public.invites_count_completed_job() from public, anon, authenticated;

drop trigger if exists invites_count_completed_job on public.quote_requests;
create trigger invites_count_completed_job
  after update of status on public.quote_requests
  for each row execute function public.invites_count_completed_job();

-- ---------------------------------------------------------------------------
-- FixIt's side: special codes, and who invited whom.
-- ---------------------------------------------------------------------------
create or replace function public.admin_create_invite_code(p_code text, p_label text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(btrim(coalesce(p_code, '')), '\s+', '-', 'g'));
begin
  if not (select public.is_admin()) then raise exception 'Only FixIt management can make codes.'; end if;
  if char_length(v_code) not between 4 and 32 or v_code !~ '^[A-Z0-9-]+$' then
    raise exception 'A code is 4 to 32 letters, numbers or dashes.';
  end if;
  insert into public.invite_codes (code, kind, label) values (v_code, 'special', nullif(btrim(coalesce(p_label, '')), ''));
exception when unique_violation then
  raise exception 'That code already exists.';
end;
$$;
revoke all on function public.admin_create_invite_code(text, text) from public, anon;
grant execute on function public.admin_create_invite_code(text, text) to authenticated;

create or replace function public.admin_invites()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Only FixIt management can see invites.'; end if;
  return jsonb_build_object(
    'special_codes', coalesce((
      select jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'active', c.active,
        'used', (select count(*) from public.provider_invites i where i.code = c.code)) order by c.created_at desc)
      from public.invite_codes c where c.kind = 'special'), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'code', i.code,
        'inviter', inv.business_name, 'invited', me.business_name,
        'joined_at', i.created_at, 'qualified_at', i.qualified_at, 'revoked_at', i.revoked_at) order by i.created_at desc)
      from public.provider_invites i
      join public.providers me on me.id = i.invited_provider_id
      left join public.providers inv on inv.id = i.inviter_provider_id), '[]'::jsonb),
    'to_credit', coalesce((
      select jsonb_agg(jsonb_build_object('business', p.business_name, 'months', r.months_earned - r.months_applied))
      from public.provider_invite_rewards r join public.providers p on p.id = r.provider_id
      where r.months_earned > r.months_applied), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_invites() from public, anon;
grant execute on function public.admin_invites() to authenticated;

-- Cancel an invite that should not count (a fake or a mistake). Months already
-- given are not taken back; the owner decides that by hand.
create or replace function public.admin_revoke_invite(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then raise exception 'Only FixIt management can cancel an invite.'; end if;
  update public.provider_invites set revoked_at = now() where id = p_invite and revoked_at is null;
end;
$$;
revoke all on function public.admin_revoke_invite(uuid) from public, anon;
grant execute on function public.admin_revoke_invite(uuid) to authenticated;
