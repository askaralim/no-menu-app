-- Preserve the original directory RPC for installed clients.
create function public.get_my_drink_history_months_v2()
returns table(month_key text, drink_count integer, preview_image_urls text[])
language sql stable security definer
set search_path = ''
as $$
  with activity as (
    select to_char(v.first_drank_at at time zone 'Asia/Shanghai', 'YYYY-MM') as month_key,
           v.light_id, max(v.first_drank_at) as last_activity
    from public.user_drink_venues v
    where v.user_id = (select auth.uid())
    group by 1, v.light_id
  ), illustrated as (
    select a.*, coalesce(nullif(trim(p.image_url), ''), nullif(trim(source.image_url), '')) as image_url
    from activity a
    join public.user_drink_lights l on l.id = a.light_id and l.user_id = (select auth.uid())
    left join public.drink_products p on p.id = l.product_id
    left join lateral (
      select d.image_url
      from public.user_drink_venues v
      left join public.drinks d on d.id = v.source_drink_id and d.tenant_id = v.tenant_id
      where v.light_id = a.light_id and v.user_id = (select auth.uid())
        and nullif(trim(p.image_url), '') is null
      order by v.first_drank_at desc, v.id
      limit 1
    ) source on true
  )
  select i.month_key, count(*)::integer,
         coalesce((array_agg(i.image_url order by i.last_activity desc, i.light_id)
                   filter (where i.image_url is not null))[1:5], array[]::text[])
  from illustrated i
  group by i.month_key
  order by i.month_key desc
$$;

revoke all on function public.get_my_drink_history_months_v2() from public, anon;
grant execute on function public.get_my_drink_history_months_v2() to authenticated;
