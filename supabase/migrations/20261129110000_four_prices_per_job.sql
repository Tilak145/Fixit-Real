-- A job takes at most four prices at a time, so pros are not bidding against a
-- crowd and customers are not flooded. A declined price frees its place. A pro
-- who already has a price on the job can still change it.

create or replace function public.quotes_at_most_four()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'sent' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'sent' then return new; end if;
  end if;
  -- One price at a time per job, so two pros cannot both take the last place.
  perform 1 from public.quote_requests where id = new.quote_request_id for update;
  if (select count(*) from public.quotes q
      where q.quote_request_id = new.quote_request_id
        and q.provider_id <> new.provider_id
        and q.status in ('sent', 'accepted')) >= 4 then
    raise exception 'This job already has 4 prices, which is the most a customer is sent.';
  end if;
  return new;
end;
$$;
revoke all on function public.quotes_at_most_four() from public, anon, authenticated;

drop trigger if exists quotes_at_most_four on public.quotes;
create trigger quotes_at_most_four before insert or update of status on public.quotes
  for each row execute function public.quotes_at_most_four();

-- Which of these jobs have no place left for the signed-in pro. Says nothing
-- about who quoted or how much.
create or replace function public.jobs_with_no_price_place(p_ids uuid[])
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select q.quote_request_id
  from public.quotes q
  where q.quote_request_id = any (p_ids)
    and q.status in ('sent', 'accepted')
    and not exists (select 1 from public.providers p where p.id = q.provider_id and p.auth_user_id = (select auth.uid()))
    and exists (select 1 from public.providers me where me.auth_user_id = (select auth.uid()) and me.status = 'approved')
  group by q.quote_request_id
  having count(*) >= 4;
$$;
revoke all on function public.jobs_with_no_price_place(uuid[]) from public, anon;
grant execute on function public.jobs_with_no_price_place(uuid[]) to authenticated;
