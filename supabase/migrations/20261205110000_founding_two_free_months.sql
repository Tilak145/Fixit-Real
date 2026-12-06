-- The founding offer is now: two months free, then 20% off the first paid month
-- (it was one month free, then 50% off for two months). Only the length of the
-- free period and the reminder wording live in the database; the Stripe discount
-- lives in the billing function.
--
-- Pros who already have a free period keep the dates they were given.

do $$
declare v_fn text; v_new text;
begin
  select pg_get_functiondef('public.providers_guard_founding()'::regprocedure) into v_fn;
  if position('interval ''2 months''' in v_fn) = 0 then
    v_new := replace(v_fn, 'One month free from the moment', 'Two months free from the moment');
    v_new := replace(v_new, 'now() + interval ''1 month''', 'now() + interval ''2 months''');
    v_new := replace(v_new, 'free founding month has already', 'free founding period has already');
    if position('interval ''2 months''' in v_new) = 0 then raise exception 'Could not update the founding free period.'; end if;
    execute v_new;
  end if;
end $$;

do $$
declare v_fn text; v_new text;
begin
  select pg_get_functiondef('public.trial_reminder_message(text, timestamptz, text, integer)'::regprocedure) into v_fn;
  if position('20% off' in v_fn) = 0 then
    -- Older copies still say "first 6 months", so both wordings are replaced.
    v_new := replace(v_fn, '(half price, $'' || to_char(p_price / 2.0, ''FM9990.00'') || '', for your first 2 months)', '(20% off, $'' || to_char(p_price * 0.8, ''FM9990.00'') || '', for your first paid month)');
    v_new := replace(v_new, '(half price, $'' || to_char(p_price / 2.0, ''FM9990.00'') || '', for your first 6 months)', '(20% off, $'' || to_char(p_price * 0.8, ''FM9990.00'') || '', for your first paid month)');
    if position('20% off' in v_new) = 0 then raise exception 'Could not update the reminder wording.'; end if;
    execute v_new;
  end if;
end $$;
