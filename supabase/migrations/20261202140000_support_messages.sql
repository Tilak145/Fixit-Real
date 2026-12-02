-- Messages a signed-in person sends FixIt from the website, so they do not have
-- to leave the page for their email app. Staff read them in the dashboard and
-- reply by email. A person sees only their own.

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  provider_id uuid references public.providers (id) on delete set null,
  name text check (name is null or length(name) <= 120),
  email text not null check (position('@' in email) > 1 and length(email) <= 254),
  topic text not null default 'other' check (topic in ('review', 'account', 'billing', 'other')),
  message text not null check (length(btrim(message)) between 10 and 4000),
  status text not null default 'new' check (status in ('new', 'answered', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_status_idx on public.support_messages (status, created_at desc);
create index if not exists support_messages_user_idx on public.support_messages (user_id, created_at desc);

alter table public.support_messages enable row level security;
revoke all on public.support_messages from anon, authenticated;
grant select on public.support_messages to authenticated;
grant insert (name, email, topic, message) on public.support_messages to authenticated;
grant update (status) on public.support_messages to authenticated;
grant delete on public.support_messages to authenticated;

drop policy if exists "send a support message" on public.support_messages;
create policy "send a support message" on public.support_messages for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "read support messages" on public.support_messages;
create policy "read support messages" on public.support_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "staff update support messages" on public.support_messages;
create policy "staff update support messages" on public.support_messages for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "owner deletes support messages" on public.support_messages;
create policy "owner deletes support messages" on public.support_messages for delete to authenticated
  using ((select public.is_owner()));

-- The business is filled in from the sender, not trusted from the form, and a
-- person cannot flood the inbox.
create or replace function public.support_message_prepare()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.user_id := (select auth.uid());
  new.status := 'new';
  new.email := lower(btrim(new.email));
  new.message := btrim(new.message);
  select p.id into new.provider_id from public.providers p where p.auth_user_id = new.user_id limit 1;
  if (select count(*) from public.support_messages m where m.user_id = new.user_id and m.created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.support_messages m where m.created_at > now() - interval '1 hour') >= 100 then
    raise exception 'You have sent several messages today. We will answer them by email; please wait for our reply.';
  end if;
  return new;
end;
$$;
revoke all on function public.support_message_prepare() from public, anon, authenticated;
drop trigger if exists support_messages_prepare on public.support_messages;
create trigger support_messages_prepare before insert on public.support_messages
  for each row execute function public.support_message_prepare();
