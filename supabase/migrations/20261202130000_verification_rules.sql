-- What a pro must show in each place, and where the owner checks it. Both are
-- set by the owner without changing code. A state's rules apply everywhere in the
-- state; a city's own rules (a local permit, say) are added on top. Ohio's
-- current links and rules are kept exactly as they are today: the licence
-- number is asked for, the business registration is optional.

create table if not exists public.verification_links (
  id uuid primary key default gen_random_uuid(),
  state text not null references public.service_states (code),
  city text check (city is null or length(btrim(city)) between 2 and 80),
  kind text not null check (kind in ('license', 'registration', 'insurance', 'background', 'other')),
  label text not null check (length(btrim(label)) between 2 and 120),
  url text not null check (url ~* '^https://[^ ]+$' and length(url) <= 500),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists verification_links_place on public.verification_links (state, city);

create table if not exists public.verification_requirements (
  id uuid primary key default gen_random_uuid(),
  state text not null references public.service_states (code),
  city text check (city is null or length(btrim(city)) between 2 and 80),
  -- Empty means every trade.
  category_slug text references public.service_categories (slug) on delete cascade,
  kind text not null check (kind in ('license', 'registration', 'insurance', 'background', 'other')),
  title text not null check (length(btrim(title)) between 2 and 120),
  description text check (description is null or length(description) <= 600),
  required boolean not null default false,
  -- A pattern the number must match, such as ^[A-Z]{2}[0-9]{6}$. Empty means any 4 to 24 letters or digits.
  number_pattern text check (number_pattern is null or length(number_pattern) <= 200),
  number_example text check (number_example is null or length(number_example) <= 60),
  link_id uuid references public.verification_links (id) on delete set null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists verification_requirements_place on public.verification_requirements (state, city);

alter table public.verification_links enable row level security;
alter table public.verification_requirements enable row level security;
revoke all on public.verification_links, public.verification_requirements from anon, authenticated;
grant select on public.verification_links, public.verification_requirements to anon, authenticated;
grant insert, update, delete on public.verification_links, public.verification_requirements to authenticated;

-- Anyone may read what is switched on, so a pro sees it at sign-up; staff see all.
drop policy if exists "read active links" on public.verification_links;
create policy "read active links" on public.verification_links for select to anon, authenticated using (active or (select public.is_admin()));
drop policy if exists "owner writes links" on public.verification_links;
create policy "owner writes links" on public.verification_links for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
drop policy if exists "read active requirements" on public.verification_requirements;
create policy "read active requirements" on public.verification_requirements for select to anon, authenticated using (active or (select public.is_admin()));
drop policy if exists "owner writes requirements" on public.verification_requirements;
create policy "owner writes requirements" on public.verification_requirements for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

drop trigger if exists log_activity on public.verification_links;
create trigger log_activity after insert or update or delete on public.verification_links for each row execute function public.log_activity();
drop trigger if exists log_activity on public.verification_requirements;
create trigger log_activity after insert or update or delete on public.verification_requirements for each row execute function public.log_activity();

-- Ohio as it works today: the same two official sites, both optional.
insert into public.verification_links (state, kind, label, url, sort_order)
select 'OH', 'license', 'Ohio eLicense (contractor and trade licences)', 'https://elicense.ohio.gov/', 1
where not exists (select 1 from public.verification_links where state = 'OH' and kind = 'license' and city is null);
insert into public.verification_links (state, kind, label, url, sort_order)
select 'OH', 'registration', 'Ohio Secretary of State business search', 'https://businesssearch.ohiosos.gov/', 2
where not exists (select 1 from public.verification_links where state = 'OH' and kind = 'registration' and city is null);

insert into public.verification_requirements (state, kind, title, description, required, link_id, sort_order)
select 'OH', 'license', 'Trade or contractor licence', 'If your trade needs a licence in Ohio, enter its number. Checked on the state''s licence site.', true,
  (select id from public.verification_links where state = 'OH' and kind = 'license' and city is null limit 1), 1
where not exists (select 1 from public.verification_requirements where state = 'OH' and kind = 'license' and city is null);
insert into public.verification_requirements (state, kind, title, description, required, link_id, sort_order)
select 'OH', 'registration', 'Ohio business registration', 'Your business''s registration number from the Ohio Secretary of State.', false,
  (select id from public.verification_links where state = 'OH' and kind = 'registration' and city is null limit 1), 2
where not exists (select 1 from public.verification_requirements where state = 'OH' and kind = 'registration' and city is null);
