-- Same venue activity and Shanghai calendar months as get_my_drink_insights.
create function public.get_my_drink_history_months()
returns table(month_key text, drink_count integer)
language sql stable security invoker
set search_path = ''
as $$
  select to_char(v.first_drank_at at time zone 'Asia/Shanghai', 'YYYY-MM'),
         count(distinct v.light_id)::integer
  from public.user_drink_venues v
  where v.user_id = (select auth.uid())
  group by 1
  order by 1 desc
$$;

revoke all on function public.get_my_drink_history_months() from public, anon;
grant execute on function public.get_my_drink_history_months() to authenticated;
