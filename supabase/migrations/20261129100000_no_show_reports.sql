-- A customer can say a professional did not show up. Nothing counts against the
-- professional until FixIt staff confirm it, and they can give their side first.
--
-- Nobody reads or writes the table directly: the functions below check who is
-- asking and hand out only what each side may see.

create table if not exists public.no_show_reports (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  provider_id uuid not null references public.providers (id) on delete cascade,
  reporter_user_id uuid not null references auth.users (id) on delete cascade,
  visit_at timestamptz not null,
  note text check (note is null or length(note) <= 1000),
  pro_reply text check (pro_reply is null or length(pro_reply) <= 1000),
  status text not null default 'open' check (status in ('open', 'confirmed', 'dismissed')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists no_show_reports_provider_idx on public.no_show_reports (provider_id, status);
alter table public.no_show_reports enable row level security;
revoke all on public.no_show_reports from anon, authenticated;

alter table public.provider_notices drop constraint if exists provider_notices_kind_check;
alter table public.provider_notices add constraint provider_notices_kind_check
  check (kind in ('license', 'insurance', 'registration', 'approval', 'no_show'));

-- From one hour after the booked time, for 14 days.
create or replace function public.report_no_show(p_appointment uuid, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_a public.appointments;
begin
  select a.* into v_a from public.appointments a
  join public.quote_requests q on q.id = a.quote_request_id
  where a.id = p_appointment and q.customer_user_id = (select auth.uid());
  if not found then raise exception 'That visit is not yours.'; end if;
  if v_a.status = 'cancelled' then raise exception 'That visit was cancelled.'; end if;
  if v_a.scheduled_for > now() - interval '1 hour' then
    raise exception 'Give them an hour after the booked time before reporting.';
  end if;
  if v_a.scheduled_for < now() - interval '14 days' then
    raise exception 'A no-show can be reported for 14 days after the visit.';
  end if;
  insert into public.no_show_reports (appointment_id, provider_id, reporter_user_id, visit_at, note)
  values (v_a.id, v_a.provider_id, (select auth.uid()), v_a.scheduled_for, nullif(btrim(p_note), ''))
  on conflict (appointment_id) do nothing;
  if not found then raise exception 'You already reported this visit.'; end if;
  insert into public.provider_notices (provider_id, kind, tone, title, body)
  values (v_a.provider_id, 'no_show', 'bad', 'A customer says you did not show up',
    'A customer reported that nobody came for a booked visit. Open your FixIt dashboard, then Jobs, to give your side. Nothing counts against you unless FixIt confirms it.');
end;
$$;

create or replace function public.reply_no_show(p_report uuid, p_reply text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if length(btrim(coalesce(p_reply, ''))) < 3 then raise exception 'Write a few words about what happened.'; end if;
  update public.no_show_reports r set pro_reply = btrim(p_reply)
  where r.id = p_report and r.status = 'open'
    and exists (select 1 from public.providers p where p.id = r.provider_id and p.auth_user_id = (select auth.uid()));
  if not found then raise exception 'This report can no longer be answered.'; end if;
end;
$$;

create or replace function public.decide_no_show(p_report uuid, p_confirm boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_provider uuid;
begin
  if not public.can_open('lead_integrity') then raise exception 'Only FixIt staff can decide this.'; end if;
  update public.no_show_reports
  set status = case when p_confirm then 'confirmed' else 'dismissed' end, decided_by = (select auth.uid()), decided_at = now()
  where id = p_report and status = 'open'
  returning provider_id into v_provider;
  if v_provider is null then raise exception 'This report was already decided.'; end if;
  insert into public.provider_notices (provider_id, kind, tone, title, body)
  values (v_provider, 'no_show',
    case when p_confirm then 'bad' else 'good' end,
    case when p_confirm then 'A missed visit was confirmed' else 'A missed-visit report was dismissed' end,
    case when p_confirm then 'FixIt confirmed a visit you did not attend. It now counts in your reliability record. Reply to this email if you disagree.'
         else 'FixIt reviewed the report and it does not count against you.' end);
end;
$$;

-- The customer's own reports.
create or replace function public.my_no_show_reports()
returns table (appointment_id uuid, status text)
language sql stable security definer set search_path = ''
as $$
  select r.appointment_id, r.status from public.no_show_reports r where r.reporter_user_id = (select auth.uid());
$$;

-- Reports about the signed-in professional's business.
create or replace function public.no_shows_about_me()
returns table (id uuid, visit_at timestamptz, note text, pro_reply text, status text)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.visit_at, r.note, r.pro_reply, r.status
  from public.no_show_reports r
  join public.providers p on p.id = r.provider_id
  where p.auth_user_id = (select auth.uid())
  order by r.created_at desc
  limit 50;
$$;

-- For staff, waiting reports first.
create or replace function public.staff_no_show_reports()
returns table (id uuid, business_name text, customer_name text, city text, visit_at timestamptz,
  note text, pro_reply text, status text, created_at timestamptz, confirmed_before bigint)
language sql stable security definer set search_path = ''
as $$
  select r.id, p.business_name, a.customer_name, a.city, r.visit_at, r.note, r.pro_reply, r.status, r.created_at,
    (select count(*) from public.no_show_reports c where c.provider_id = r.provider_id and c.status = 'confirmed')
  from public.no_show_reports r
  join public.providers p on p.id = r.provider_id
  join public.appointments a on a.id = r.appointment_id
  where public.can_open('lead_integrity')
  order by (r.status = 'open') desc, r.created_at desc
  limit 100;
$$;

revoke all on function public.report_no_show(uuid, text), public.reply_no_show(uuid, text), public.decide_no_show(uuid, boolean),
  public.my_no_show_reports(), public.no_shows_about_me(), public.staff_no_show_reports() from public, anon;
grant execute on function public.report_no_show(uuid, text), public.reply_no_show(uuid, text), public.decide_no_show(uuid, boolean),
  public.my_no_show_reports(), public.no_shows_about_me(), public.staff_no_show_reports() to authenticated;

-- Trust record: confirmed missed visits are counted, and such a visit is not
-- also counted as completed.
do $$
declare v_def text; v_new text;
begin
  select pg_get_viewdef('public.provider_trust_evidence'::regclass, true) into v_def;
  if position('visits_missed' in v_def) > 0 then return; end if;
  v_new := replace(v_def, 'a.status = ''completed''::text',
    'a.status = ''completed''::text AND NOT (EXISTS ( SELECT 1 FROM public.no_show_reports n WHERE n.appointment_id = a.id AND n.status = ''confirmed''))');
  if v_new = v_def then raise exception 'Could not update completed visits.'; end if;
  v_def := v_new;
  v_new := replace(v_def, 'created_at AS joined_at',
    'created_at AS joined_at, ( SELECT count(*) FROM public.no_show_reports n WHERE n.provider_id = p.id AND n.status = ''confirmed'') AS visits_missed');
  if v_new = v_def then raise exception 'Could not add missed visits.'; end if;
  execute 'create or replace view public.provider_trust_evidence as ' || v_new;
end $$;
