-- Two fixes found while testing the landlord dashboard.
--
-- 1. "Mark completed" closed the repair but left the professional's job open, so
--    the landlord could not review them either.
-- 2. Accepting a price declines the others first, and that briefly moved the
--    repair back to "awaiting quotes", leaving a confusing line in its history.

create or replace function public.set_repair_status(p_request uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_repair public.maintenance_requests;
begin
  select * into v_repair from public.maintenance_requests where id = p_request for update;
  if not found or not public.can_manage_org(v_repair.organization_id) then
    raise exception 'That repair is not yours to change.';
  end if;
  if not (
    (p_status = 'cancelled' and v_repair.status in ('submitted', 'awaiting_quotes', 'awaiting_approval'))
    or (p_status = 'in_progress' and v_repair.status in ('assigned', 'scheduled'))
    or (p_status = 'completed' and v_repair.status in ('assigned', 'scheduled', 'in_progress'))
  ) then
    raise exception 'A repair cannot move from % to %.', v_repair.status, p_status;
  end if;
  -- Cancelling stops more prices arriving; completing closes the pro's job too.
  if p_status in ('cancelled', 'completed') and v_repair.quote_request_id is not null then
    update public.quote_requests set status = 'completed' where id = v_repair.quote_request_id;
  end if;
  update public.maintenance_requests set status = p_status, updated_at = now() where id = p_request;
end;
$$;
revoke all on function public.set_repair_status(uuid, text) from public, anon;
grant execute on function public.set_repair_status(uuid, text) to authenticated;

create or replace function public.sync_repair_from_quote()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'accepted' then
    update public.maintenance_requests
    set status = 'assigned', estimated_cost_cents = new.amount_cents, updated_at = now()
    where quote_request_id = new.quote_request_id and status in ('awaiting_quotes', 'awaiting_approval');
  elsif new.status = 'sent' then
    update public.maintenance_requests set status = 'awaiting_approval', updated_at = now()
    where quote_request_id = new.quote_request_id and status = 'awaiting_quotes';
  else
    -- Back to waiting only when no price is left to answer and none was accepted.
    update public.maintenance_requests set status = 'awaiting_quotes', updated_at = now()
    where quote_request_id = new.quote_request_id and status = 'awaiting_approval'
      and not exists (
        select 1 from public.quotes q
        where q.quote_request_id = new.quote_request_id and q.status in ('sent', 'accepted')
      );
  end if;
  return new;
end;
$$;
revoke all on function public.sync_repair_from_quote() from public, anon, authenticated;

-- Jobs of repairs already completed before this fix.
update public.quote_requests q set status = 'completed'
from public.maintenance_requests r
where r.quote_request_id = q.id and r.status = 'completed' and q.status <> 'completed';
