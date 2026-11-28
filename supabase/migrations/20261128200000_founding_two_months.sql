-- The founding discount is now half price for 2 months (was 6), so the trial
-- reminder must say the same.

do $$
declare v_fn text; v_new text;
begin
  select pg_get_functiondef('public.trial_reminder_message(text, timestamptz, text, integer)'::regprocedure) into v_fn;
  if position('for your first 2 months' in v_fn) = 0 then
    v_new := replace(v_fn, 'for your first 6 months', 'for your first 2 months');
    if v_new = v_fn then raise exception 'Could not update the reminder wording.'; end if;
    execute v_new;
  end if;
end $$;
