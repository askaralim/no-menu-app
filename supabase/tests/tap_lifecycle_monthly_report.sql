-- Isolated PostgreSQL fixture test. Use an empty local database with Supabase
-- roles/auth.uid(), never a linked database. All fixture objects roll back.
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE public.tenants (id uuid PRIMARY KEY, tap_lifecycle_started_at timestamptz);
CREATE TABLE public.drinks (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, product_id uuid, image_url text, brand_name text);
CREATE TABLE public.drink_products (id uuid PRIMARY KEY, beer_style text, image_url text, brewery text, brand_name text);
CREATE TABLE public.drink_beer_profiles (id uuid PRIMARY KEY, drink_id uuid, tenant_id uuid, beer_style text, updated_at timestamptz, brewery text);
CREATE TABLE public.tap_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL, session_id uuid,
  drink_id uuid NOT NULL, drink_name_snapshot text NOT NULL, operation_seq smallint NOT NULL DEFAULT 1,
  action text NOT NULL, occurred_at timestamptz NOT NULL, from_tap integer, to_tap integer,
  end_reason text, to_status text, accuracy text NOT NULL DEFAULT 'exact', source text NOT NULL DEFAULT 'fixture',
  actor_name_snapshot text, actor_user_id uuid
);
CREATE FUNCTION public.taplist_can_view_tenant(p_tenant_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT auth.uid() = '00000000-0000-0000-0000-000000000011'::uuid
    AND p_tenant_id = '00000000-0000-0000-0000-000000000001'::uuid;
$$;
CREATE SCHEMA nomenu_i18n;
CREATE TABLE nomenu_i18n.style_localization_v12 (raw_style text PRIMARY KEY, style_key text NOT NULL, consumer_delivery_tier text NOT NULL);
INSERT INTO nomenu_i18n.style_localization_v12 VALUES ('酸IPA','ipa.sour','localized_display');
-- The runner expands this reference to the repository's lifecycle view.
\ir monthly_report_fixture_view
\ir ../migrations/20261201092537_tap_lifecycle_monthly_report.sql
\ir ../migrations/20261204032138_tap_monthly_review_drink_identity.sql

DO $$
DECLARE
  t uuid := '00000000-0000-0000-0000-000000000001';
  d uuid := gen_random_uuid();
  product uuid := 'b5170dfb-7255-46a1-9a95-0e3ce188fa61';
  boundary uuid := gen_random_uuid();
  crossover uuid := gen_random_uuid();
  instant uuid := gen_random_uuid();
  partial uuid := gen_random_uuid();
  canceled uuid := gen_random_uuid();
  recovered uuid := gen_random_uuid();
  partial_end uuid := gen_random_uuid();
  future uuid := gen_random_uuid();
  a jsonb;
  b jsonb;
  row_data jsonb;
  v text;
  full_month uuid := gen_random_uuid();
BEGIN
  ASSERT NOT has_function_privilege('anon','public.get_tap_lifecycle_monthly_report(uuid,text)','EXECUTE');
  ASSERT has_function_privilege('authenticated','public.get_tap_lifecycle_monthly_report(uuid,text)','EXECUTE');
  ASSERT NOT has_schema_privilege('authenticated','nomenu_tap_reporting','USAGE');
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_report(t,'2025-11');
    RAISE EXCEPTION 'Unauthenticated report returned';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',true);
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_report(gen_random_uuid(),'2025-11');
    RAISE EXCEPTION 'Cross-tenant report returned';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_report(t,'2025-1');
    RAISE EXCEPTION 'Invalid month accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_report(t,'9999-12');
    RAISE EXCEPTION 'Future month accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  INSERT INTO public.tenants VALUES (t,'2025-09-01 00:00+08');
  INSERT INTO public.drink_products (id,beer_style,brewery) VALUES (product,'酸IPA','三子酿造');
  INSERT INTO public.drinks VALUES (d,t,product);
  INSERT INTO public.tap_lifecycle_events
    (tenant_id,session_id,drink_id,drink_name_snapshot,action,occurred_at,from_tap,to_tap,end_reason,accuracy,operation_seq)
  VALUES
    (t,boundary,d,'A','assign','2025-11-28 00:00+08',NULL,3,NULL,'exact',1),
    (t,boundary,d,'A','move','2025-11-29 00:00+08',3,7,NULL,'exact',1),
    (t,boundary,d,'A','keg_change','2025-11-30 00:00+08',7,7,NULL,'exact',1),
    (t,boundary,d,'A','sold_out','2025-12-01 00:00+08',7,NULL,'sold_out','exact',1),
    (t,crossover,d,'B','assign','2025-09-30 00:00+08',NULL,2,NULL,'exact',1),
    (t,crossover,d,'B','move','2025-11-02 00:00+08',2,8,NULL,'exact',1),
    (t,crossover,d,'B','replace','2025-11-03 00:00+08',8,NULL,'replace','exact',1),
    (t,instant,d,'C','assign','2025-11-01 00:00+08',NULL,4,NULL,'exact',1),
    (t,instant,d,'C','replace','2025-11-01 00:00+08',4,NULL,'replace','exact',2),
    (t,partial,d,'D','baseline','2025-11-14 00:00+08',NULL,9,NULL,'partial_start',1),
    (t,partial_end,d,'E','baseline','2025-10-14 00:00+08',NULL,6,NULL,'partial_start',1),
    (t,partial_end,d,'E','clear','2025-11-14 00:00+08',6,NULL,'clear','partial_start',1),
    (t,canceled,d,'F','assign','2025-11-11 00:00+08',NULL,10,NULL,'exact',1),
    (t,canceled,d,'F','cancel','2025-12-04 00:00+08',10,NULL,'cancel','exact',1),
    (t,future,d,'G','baseline','2025-12-01 00:00+08',NULL,11,NULL,'partial_start',1),
    (t,recovered,d,'A','keg_change','2025-12-02 00:00+08',NULL,7,NULL,'exact',1);

  a := public.get_tap_lifecycle_monthly_report(t,'2025-11');
  v := a->>'report_version';
  ASSERT NOT (a ? 'timelines');
  ASSERT (a->'summary'->>'started_count')::int = 2;
  ASSERT (a->'summary'->>'completed_count')::int = 2;
  ASSERT (a->'summary'->>'cross_month_count')::int = 1;
  ASSERT (a->'summary'->>'incomplete_count')::int = 1;
  ASSERT (a->'summary'->>'month_end_count')::int = 2;
  ASSERT (a->'summary'->>'median_duration_seconds')::numeric = 17 * 86400;
  ASSERT jsonb_array_length(a->'cycles') = 5;
  ASSERT jsonb_array_length(a->'style_groups') = 1;
  ASSERT a#>>'{style_groups,0,style_group_label}' = '酸味 IPA';
  ASSERT (a#>>'{style_groups,0,completed_count}')::int = 2;
  ASSERT (a#>>'{style_groups,0,incomplete_count}')::int = 1;
  ASSERT (a->'views'->'started') ? boundary::text AND (a->'views'->'month_end') ? boundary::text;
  ASSERT (a->'views'->'started') ? instant::text AND (a->'views'->'ended') ? instant::text;
  SELECT elem INTO row_data FROM jsonb_array_elements(a->'cycles') elem WHERE elem->>'session_id'=boundary::text;
  ASSERT row_data->>'start_tap' = '3' AND row_data->>'month_end_tap' = '7';
  ASSERT row_data->>'drink_id' = d::text;
  ASSERT row_data->>'brewery_name' = '三子酿造';
  ASSERT row_data->>'ended_at' IS NULL AND row_data->>'end_reason' IS NULL AND row_data->>'end_tap' IS NULL;
  ASSERT row_data->>'completed_duration_seconds' IS NULL AND (row_data->>'elapsed_at_month_end_seconds')::numeric = 259200;
  SELECT elem INTO row_data FROM jsonb_array_elements(a->'cycles') elem WHERE elem->>'session_id'=crossover::text;
  ASSERT row_data->>'start_tap' = '2' AND row_data->>'end_tap' = '8' AND row_data->>'month_end_tap' IS NULL;
  SELECT elem INTO row_data FROM jsonb_array_elements(a->'cycles') elem WHERE elem->>'session_id'=partial::text;
  ASSERT row_data->>'started_at' IS NULL AND row_data->>'elapsed_at_month_end_seconds' IS NULL AND row_data->>'month_end_tap' = '9';
  b := public.get_tap_lifecycle_monthly_cycle_detail(t,'2025-11',boundary,'started',v);
  ASSERT jsonb_array_length(b->'timeline') = 3;
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_cycle_detail(t,'2025-11',boundary,'ended',v);
    RAISE EXCEPTION 'Wrong view returned';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  BEGIN
    PERFORM public.get_tap_lifecycle_monthly_cycle_detail(gen_random_uuid(),'2025-11',boundary,'started',v);
    RAISE EXCEPTION 'Cross-tenant detail returned';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  ASSERT (public.get_tap_lifecycle_monthly_report(t,'2025-10')->'summary'->>'completed_count')::int = 0;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-10')#>>'{summary,median_duration_seconds}' IS NULL;
  b := public.get_tap_lifecycle_monthly_report(t,'2025-12');
  ASSERT (b->'summary'->>'completed_count')::int = 1;
  ASSERT (b->'summary'->>'median_duration_seconds')::numeric = 259200;
  ASSERT (b->'views'->'started') ? recovered::text AND (b->'views'->'ended') ? boundary::text;

  UPDATE public.drink_products SET image_url='https://example.invalid/beer.png' WHERE id=product;
  b := public.get_tap_lifecycle_monthly_report(t,'2025-11');
  ASSERT b->'drink_images'->>d::text = 'https://example.invalid/beer.png';
  ASSERT b->>'report_version' = v;

  INSERT INTO public.tap_lifecycle_events
    (tenant_id,session_id,drink_id,drink_name_snapshot,action,occurred_at,from_tap,to_tap)
  VALUES (t,partial,d,'D later','move','2025-12-03 00:00+08',9,12);
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')->>'report_version'=v;
  INSERT INTO public.tap_lifecycle_events
    (tenant_id,session_id,drink_id,drink_name_snapshot,action,occurred_at,from_tap,to_tap,end_reason,to_status,source)
  VALUES
    (t,recovered,d,'A','sold_out','2025-12-10 00:00+08',7,7,NULL,'sold_out','fixture'),
    (t,recovered,d,'A','sold_out','2025-12-10 00:00+08',7,NULL,'sold_out','sold_out','migration_sold_out_reconciliation');
  b := public.get_tap_lifecycle_monthly_report(t,'2025-12');
  ASSERT (b->'summary'->>'completed_count')::int = 2;
  ASSERT jsonb_array_length(public.get_tap_lifecycle_monthly_cycle_detail(t,'2025-12',recovered,'ended',b->>'report_version')->'timeline')=2;

  UPDATE public.drink_products SET beer_style='未归类标签' WHERE id=product;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')->>'report_version'<>v;
  ASSERT public.get_tap_lifecycle_monthly_cycle_detail(t,'2025-11',boundary,'started',v)->>'code'='report_changed';

  INSERT INTO public.tap_lifecycle_events
    (tenant_id,session_id,drink_id,drink_name_snapshot,action,occurred_at,from_tap,to_tap)
  VALUES (t,full_month,d,'Full month','assign','2025-08-15 00:00+08',NULL,5);
  b := public.get_tap_lifecycle_monthly_report(t,'2025-09');
  ASSERT (b->'views'->'month_end') ? full_month::text;
  ASSERT NOT ((b->'views'->'started') ? full_month::text);

  UPDATE public.drink_products SET beer_style='节日庆典拉格' WHERE id=product;
  b := public.get_tap_lifecycle_monthly_report(t,'2025-11');
  ASSERT b#>>'{style_groups,0,style_group_label}' = '拉格';
  ASSERT (b#>>'{style_groups,0,completed_count}')::int = 2;
  ASSERT (b#>>'{style_groups,0,median_duration_seconds}')::numeric = 17 * 86400;
  UPDATE public.drink_products SET beer_style='冰激凌果泥西打' WHERE id=product;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')#>>'{style_groups,0,style_group_label}' = '西打／苹果酒';
  UPDATE public.drink_products SET beer_style='节日啤酒' WHERE id=product;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')#>>'{style_groups,0,style_group_key}' = 'group:拉格';
  INSERT INTO public.drink_products (id,beer_style) VALUES (future,'节日啤酒');
  UPDATE public.drinks SET product_id=future WHERE id=d;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')#>>'{style_groups,0,style_group_key}' = 'raw:节日啤酒';
  UPDATE public.drink_products SET beer_style='德式黑啤' WHERE id=future;
  ASSERT public.get_tap_lifecycle_monthly_report(t,'2025-11')#>>'{style_groups,0,style_group_key}' = 'raw:德式黑啤';
END;
$$;
SET LOCAL ROLE authenticated;
SELECT public.get_tap_lifecycle_monthly_report('00000000-0000-0000-0000-000000000001','2025-11')->>'ok' AS authenticated_report_ok;
ROLLBACK;
