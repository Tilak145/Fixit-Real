-- Choosing a pro, and changing your mind.
--
-- Until now, accepting one price turned every other quote into "declined" and
-- there was no way back. Now the other pros are put on STANDBY: they can see the
-- customer chose someone else, but are still on the list. If the customer
-- switches, the first pro loses the customer's contact details and the chat,
-- and the standby pros go back to "waiting for an answer".
--
-- The contact rules are not touched: details are readable only by the pro whose
-- quote is accepted (or who holds the request), so the moment the choice moves,
-- access moves with it.

-- 1. A new quote status.
alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes
  add constraint quotes_status_check check (status in ('sent', 'accepted', 'declined', 'withdrawn', 'standby'));

-- 2. Standby quotes still take one of the four places on a job.
create or replace function public.quotes_at_most_four()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'sent' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('sent', 'standby') then return new; end if;
  end if;
  perform 1 from public.quote_requests where id = new.quote_request_id for update;
  if (select count(*) from public.quotes q
      where q.quote_request_id = new.quote_request_id
        and q.provider_id <> new.provider_id
        and q.status in ('sent', 'accepted', 'standby')) >= 4 then
    raise exception 'This job already has 4 prices, which is the most a customer is sent.';
  end if;
  return new;
end;
$$;
revoke all on function public.quotes_at_most_four() from public, anon, authenticated;

create or replace function public.jobs_with_no_price_place(p_ids uuid[])
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select q.quote_request_id
  from public.quotes q
  where q.quote_request_id = any (p_ids)
    and q.status in ('sent', 'accepted', 'standby')
    and not exists (select 1 from public.providers p where p.id = q.provider_id and p.auth_user_id = (select auth.uid()))
    and exists (select 1 from public.providers me where me.auth_user_id = (select auth.uid()) and me.status = 'approved')
  group by q.quote_request_id
  having count(*) >= 4;
$$;
revoke all on function public.jobs_with_no_price_place(uuid[]) from public, anon;
grant execute on function public.jobs_with_no_price_place(uuid[]) to authenticated;

-- 3. (Deliberately no change to who may answer a quote: a standby quote cannot be
--    accepted directly, because that would leave two accepted pros. The customer
--    switches first, which puts the standby quotes back to "sent".)

-- 4. The guard on quote edits. Changes from before: a pro cannot edit a standby
--    price, and the platform's own choice-moving steps (flagged for this one
--    transaction only) are allowed through.
create or replace function public.quotes_protect_terms()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_caller_is_owner boolean;
  v_caller_is_admin boolean;
begin
  if v_uid is null or coalesce(current_setting('fixit.moving_choice', true), '') = '1' then
    return new;
  end if;

  v_caller_is_owner := exists (
    select 1 from public.providers p where p.id = old.provider_id and p.auth_user_id = v_uid
  );
  v_caller_is_admin := (select public.is_admin());

  if new.quote_request_id is distinct from old.quote_request_id
     or new.provider_id is distinct from old.provider_id then
    raise exception 'A quote cannot be moved to another request or professional.'
      using errcode = 'check_violation';
  end if;

  if v_caller_is_owner then
    if old.status = 'accepted' then
      raise exception 'This quote was accepted and can no longer be changed.'
        using errcode = 'check_violation';
    end if;
    if old.status = 'standby' then
      raise exception 'The customer has chosen another pro. You are still on the list, and this price cannot be changed meanwhile.'
        using errcode = 'check_violation';
    end if;
    if new.status = 'sent' then
      new.decline_reason := null;
    else
      new.decline_reason := old.decline_reason;
    end if;
    return new;
  end if;

  if v_caller_is_admin then
    return new;
  end if;

  if new.amount_cents is distinct from old.amount_cents
     or new.note is distinct from old.note then
    raise exception 'The price on a quote cannot be changed when answering it.'
      using errcode = 'check_violation';
  end if;
  if old.status <> 'sent' or new.status not in ('accepted', 'declined') then
    raise exception 'A quote can only be answered once, with accepted or declined.'
      using errcode = 'check_violation';
  end if;
  if new.status = 'declined' then
    new.decline_reason := nullif(btrim(coalesce(new.decline_reason, '')), '');
    if new.decline_reason is null then
      raise exception 'Please say why you are declining, so the professional knows.'
        using errcode = 'check_violation';
    end if;
  else
    new.decline_reason := null;
  end if;
  return new;
end;
$$;

-- 5. Accepting a price: the others go on standby instead of being declined.
create or replace function public.quotes_award_on_accept()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'accepted' or old.status = 'accepted' then
    return new;
  end if;

  perform set_config('fixit.moving_choice', '1', true);

  update public.quote_requests
  set claimed_by = new.provider_id, status = 'claimed'
  where id = new.quote_request_id;

  update public.quotes
  set status = 'standby', decline_reason = null
  where quote_request_id = new.quote_request_id
    and id <> new.id
    and status = 'sent';

  perform set_config('fixit.moving_choice', '', true);
  return new;
end;
$$;

-- 6. The customer changes their mind.
create or replace function public.switch_chosen_pro(p_request uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_request public.quote_requests;
  v_chosen public.quotes;
  v_others integer;
begin
  select * into v_request from public.quote_requests where id = p_request;
  if v_request.id is null or v_uid is null or v_request.customer_user_id is distinct from v_uid then
    raise exception 'That job was not found.';
  end if;
  if v_request.status = 'completed' then
    raise exception 'This job is finished, so the pro can no longer be changed.';
  end if;
  select * into v_chosen from public.quotes where quote_request_id = p_request and status = 'accepted';
  if v_chosen.id is null then
    raise exception 'You have not chosen a pro for this job yet.';
  end if;
  if exists (select 1 from public.appointments a
             where a.quote_request_id = p_request and a.provider_id = v_chosen.provider_id and a.status = 'completed')
     or exists (select 1 from public.maintenance_requests m
                where m.quote_request_id = p_request and m.status in ('in_progress', 'completed')) then
    raise exception 'The work has already started or finished, so the pro can no longer be changed.';
  end if;

  perform set_config('fixit.moving_choice', '1', true);

  -- The standby pros are waiting for an answer again.
  update public.quotes set status = 'sent', responded_at = null
  where quote_request_id = p_request and status = 'standby';
  get diagnostics v_others = row_count;

  -- The first pro steps back. Their access ends because their quote is no
  -- longer accepted and they no longer hold the request.
  update public.quotes
  set status = 'declined',
      decline_reason = 'The customer decided not to go ahead with this price and is choosing again.'
  where id = v_chosen.id;

  update public.quote_requests set claimed_by = null, status = 'new' where id = p_request;

  update public.appointments set status = 'cancelled'
  where quote_request_id = p_request and provider_id = v_chosen.provider_id and status = 'scheduled';

  update public.maintenance_requests
  set status = case when v_others > 0 then 'awaiting_approval' else 'awaiting_quotes' end, updated_at = now()
  where quote_request_id = p_request and status in ('assigned', 'scheduled');

  perform set_config('fixit.moving_choice', '', true);
end;
$$;
revoke all on function public.switch_chosen_pro(uuid) from public, anon;
grant execute on function public.switch_chosen_pro(uuid) to authenticated;
