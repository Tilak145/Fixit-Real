-- "The first 100" means 100 businesses in total. The count looked only at who
-- is on the free plan right now, so each move to a paid plan opened the place
-- again. It now counts everyone who ever claimed one.

do $$
declare v_name text; v_fn text; v_new text;
begin
  foreach v_name in array array['public.providers_guard_founding()', 'public.founding_slots_left()'] loop
    select pg_get_functiondef(v_name::regprocedure) into v_fn;
    if position('founding_trial_used)' in v_fn) > 0 or position('where founding_trial_used;' in v_fn) > 0 then
      continue;
    end if;
    v_new := replace(v_fn, 'from public.providers where plan = ''founding'')', 'from public.providers where founding_trial_used)');
    v_new := replace(v_new, 'from public.providers where plan = ''founding'';', 'from public.providers where founding_trial_used;');
    if v_new = v_fn then raise exception 'Could not update the founding count in %.', v_name; end if;
    execute v_new;
  end loop;
end $$;

-- The reminder a founding pro is sent must quote the half price, not only the full one.
do $$
declare v_fn text; v_new text;
begin
  select pg_get_functiondef('public.trial_reminder_message(text, timestamptz, text, integer)'::regprocedure) into v_fn;
  if position('half price' in v_fn) = 0 then
    v_new := replace(v_fn, 'money text := ''$'' || p_price || '' a month'';',
      'money text := ''$'' || p_price || '' a month (half price, $'' || to_char(p_price / 2.0, ''FM9990.00'') || '', for your first 6 months)'';');
    if v_new = v_fn then raise exception 'Could not update the reminder wording.'; end if;
    execute v_new;
  end if;
end $$;
