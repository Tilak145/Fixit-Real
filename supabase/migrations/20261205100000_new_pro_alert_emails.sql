-- When a professional finishes signing up, every FixIt admin is emailed, so a new
-- pro never waits unseen for review. The sign-up queues one row per admin; the
-- notify-admin function sends it, woken at once and retried by a once-a-minute
-- schedule. Only the server touches this queue.

create table if not exists public.admin_notices (
  id uuid primary key default gen_random_uuid(),
  recipient_email text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  email_status text not null default 'pending' check (email_status in ('pending', 'sending', 'sent', 'failed')),
  email_attempts integer not null default 0,
  email_claimed_at timestamptz,
  email_detail text
);
create index if not exists admin_notices_pending_idx on public.admin_notices (created_at)
  where email_status in ('pending', 'sending');

alter table public.admin_notices enable row level security;
revoke all on public.admin_notices from anon, authenticated;
grant select, update on public.admin_notices to service_role;

create or replace function public.queue_new_pro_alert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_notices (recipient_email, title, body)
  select u.email::text,
    'New pro to review: ' || left(new.business_name, 80),
    left(new.business_name, 120) || ' (' || left(coalesce(new.contact_name, 'no name'), 80) || ') finished signing up as a professional.'
      || ' Phone: ' || left(coalesce(new.phone, 'none'), 40) || '. Email: ' || left(coalesce(new.email, 'none'), 120) || '.'
      || ' Their profile stays hidden until you review and approve it.'
  from public.app_roles r
  join auth.users u on u.id = r.user_id
  where u.email is not null
  group by u.email;
  return null;
exception when others then
  -- An alert must never stop someone from signing up.
  return null;
end;
$$;
revoke all on function public.queue_new_pro_alert() from public, anon, authenticated;
drop trigger if exists providers_queue_new_pro_alert on public.providers;
create trigger providers_queue_new_pro_alert after insert on public.providers
  for each row execute function public.queue_new_pro_alert();

-- Hands each waiting alert to exactly one sender.
create or replace function public.claim_admin_emails(p_limit integer default 25)
returns table (id uuid, title text, body text, email text, email_attempts integer)
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.admin_notices n
    set email_status = 'sending', email_claimed_at = now(), email_attempts = n.email_attempts + 1
    where n.id in (
      select c.id from public.admin_notices c
      where c.email_status = 'pending'
         or (c.email_status = 'sending' and c.email_claimed_at < now() - interval '5 minutes')
      order by c.created_at
      limit p_limit
      for update skip locked
    )
    returning n.id, n.title, n.body, n.recipient_email, n.email_attempts
  )
  select c.id, c.title, c.body, c.recipient_email, c.email_attempts from claimed c;
$$;
revoke all on function public.claim_admin_emails(integer) from public, anon, authenticated;
grant execute on function public.claim_admin_emails(integer) to service_role;

create or replace function public.wake_admin_sender()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://kghmrjphvvgfcbllbsxe.supabase.co/functions/v1/notify-admin',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  return null;
exception when others then
  return null;
end;
$$;
revoke all on function public.wake_admin_sender() from public, anon, authenticated;
drop trigger if exists admin_notices_wake_sender on public.admin_notices;
create trigger admin_notices_wake_sender after insert on public.admin_notices
  for each statement execute function public.wake_admin_sender();

do $$ begin
  perform cron.unschedule('notify-admin');
exception when others then null;
end $$;
select cron.schedule('notify-admin', '* * * * *', $cron$
  select net.http_post(
    url := 'https://kghmrjphvvgfcbllbsxe.supabase.co/functions/v1/notify-admin',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
  where exists (select 1 from public.admin_notices where email_status in ('pending', 'sending'));
$cron$);
