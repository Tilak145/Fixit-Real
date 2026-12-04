-- Founding and Starter professionals see a new job at the same time: 30 minutes
-- after it is posted. Business and Professional (the paying plans) still see it
-- at once. An emergency is never held back for anyone. Nothing else about the
-- Founding plan changes (cities, services and placement stay as they were).

create or replace function public.plan_entitlements(p_plan text)
returns table (max_cities int, max_categories int, placement int, first_pick_minutes int)
language sql immutable
as $$
  select
    case when p_plan = 'professional' then 5
         when p_plan = 'founding' then 2
         when p_plan = 'business' then null
         else 1 end,
    case when p_plan = 'professional' then 3
         when p_plan = 'business' then null
         else 2 end,
    case when p_plan = 'business' then 10
         when p_plan in ('professional', 'founding') then 20
         else 30 end,
    case when p_plan in ('business', 'professional') then 0
         else 30 end;
$$;
