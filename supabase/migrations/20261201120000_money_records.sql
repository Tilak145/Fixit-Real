-- Phase 3, part B: a landlord records invoices and other costs. This is a
-- record only. FixIt takes no payment and charges nobody.

create table if not exists public.expense_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  property_id uuid not null,
  unit_id uuid,
  maintenance_request_id uuid,
  kind text not null check (kind in ('invoice', 'expense')),
  vendor text not null check (length(btrim(vendor)) between 2 and 150),
  description text not null check (length(btrim(description)) between 2 and 500),
  invoice_number text check (invoice_number is null or length(invoice_number) <= 60),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  spent_on date not null,
  paid boolean not null default false,
  paid_on date,
  -- A photo or PDF in the private property-files area, under this account's folder.
  file_path text check (file_path is null or file_path like organization_id::text || '/%'),
  created_at timestamptz not null default now(),
  -- A record belongs to one of the account's own properties, units and repairs.
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (unit_id, property_id) references public.property_units (id, property_id),
  foreign key (maintenance_request_id, organization_id) references public.maintenance_requests (id, organization_id)
);
create index if not exists expense_records_org_idx on public.expense_records (organization_id, spent_on desc);
-- A repair is recorded once, so a report never counts it twice.
create unique index if not exists expense_records_repair_idx on public.expense_records (maintenance_request_id)
  where maintenance_request_id is not null;

alter table public.expense_records enable row level security;
revoke all on public.expense_records from anon, authenticated;
grant select, insert, update, delete on public.expense_records to authenticated;
drop policy if exists "money: managers" on public.expense_records;
create policy "money: managers" on public.expense_records for all to authenticated
  using (public.can_manage_org(organization_id)) with check (public.can_manage_org(organization_id));
