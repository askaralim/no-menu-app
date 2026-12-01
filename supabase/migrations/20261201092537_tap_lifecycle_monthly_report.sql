-- Merchant monthly reports are derived from the existing append-only ledger.
CREATE SCHEMA IF NOT EXISTS nomenu_tap_reporting;
REVOKE ALL ON SCHEMA nomenu_tap_reporting FROM PUBLIC, anon, authenticated;

CREATE FUNCTION nomenu_tap_reporting.monthly_report(p_tenant_id uuid, p_month text)
RETURNS jsonb
LANGUAGE plpgsql STABLE
SET search_path = ''
AS $$
DECLARE
  v_lo timestamptz;
  v_hi timestamptz;
  v_data_since timestamptz;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR p_tenant_id IS NULL
     OR public.taplist_can_view_tenant(p_tenant_id) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_month IS NULL OR p_month !~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Invalid report month' USING ERRCODE = '22023';
  END IF;
  v_lo := (p_month || '-01')::timestamp AT TIME ZONE 'Asia/Shanghai';
  v_hi := ((p_month || '-01')::timestamp + interval '1 month') AT TIME ZONE 'Asia/Shanghai';
  IF v_hi > statement_timestamp() THEN
    RAISE EXCEPTION 'The report month has not ended' USING ERRCODE = '22023';
  END IF;
  SELECT t.tap_lifecycle_started_at INTO v_data_since FROM public.tenants t WHERE t.id = p_tenant_id;

  WITH candidates AS MATERIALIZED (
    SELECT s.session_id
    FROM public.tap_lifecycle_sessions_v1 s
    WHERE s.tenant_id = p_tenant_id AND s.canceled IS NOT TRUE
      AND (s.started_at IS NULL OR s.started_at < v_hi)
      AND (s.ended_at IS NULL OR s.ended_at >= v_lo)
  ), prefix AS MATERIALIZED (
    SELECT e.*
    FROM candidates c JOIN public.tap_lifecycle_events e
      ON e.session_id = c.session_id AND e.tenant_id = p_tenant_id
    WHERE e.occurred_at < v_hi
  ), effective AS (
    SELECT e.* FROM prefix e
    WHERE NOT (
      e.action = 'sold_out' AND e.to_status IS NOT DISTINCT FROM 'sold_out'
      AND e.source <> 'migration_sold_out_reconciliation'
      AND e.to_tap IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM prefix b WHERE b.session_id = e.session_id
          AND b.occurred_at = e.occurred_at AND b.action = 'sold_out'
          AND b.end_reason = 'sold_out' AND b.from_tap IS NOT NULL AND b.to_tap IS NULL
          AND b.source = 'migration_sold_out_reconciliation'
      )
    )
  ), projected AS (
    SELECT session_id,
      (array_agg(drink_id ORDER BY occurred_at DESC, operation_seq DESC, id DESC))[1] AS drink_id,
      (array_agg(drink_name_snapshot ORDER BY occurred_at DESC, operation_seq DESC, id DESC))[1] AS drink_name,
      min(occurred_at) FILTER (WHERE from_tap IS NULL AND to_tap IS NOT NULL) AS first_boundary,
      min(occurred_at) FILTER (WHERE to_tap IS NOT NULL AND accuracy IN ('exact','partial_start')) AS known_present_at,
      min(occurred_at) FILTER (WHERE from_tap IS NOT NULL AND to_tap IS NULL) AS ended_at,
      (array_agg(to_tap ORDER BY occurred_at, operation_seq, id)
        FILTER (WHERE from_tap IS NULL AND to_tap IS NOT NULL))[1] AS first_tap,
      (array_agg(from_tap ORDER BY occurred_at, operation_seq, id)
        FILTER (WHERE from_tap IS NOT NULL AND to_tap IS NULL))[1] AS last_end_tap,
      (array_agg(end_reason ORDER BY occurred_at, operation_seq, id)
        FILTER (WHERE from_tap IS NOT NULL AND to_tap IS NULL))[1] AS end_reason,
      (array_agg(to_tap ORDER BY occurred_at DESC, operation_seq DESC, id DESC)
        FILTER (WHERE to_tap IS NOT NULL))[1] AS last_present_tap,
      CASE
        WHEN NOT bool_or(from_tap IS NULL AND to_tap IS NOT NULL)
          OR bool_or(accuracy = 'unclassified' AND ((from_tap IS NULL) <> (to_tap IS NULL))) THEN 'unclassified'
        WHEN bool_or(accuracy = 'partial_start') THEN 'partial_start'
        ELSE 'exact'
      END AS accuracy,
      jsonb_agg(jsonb_build_object(
        'event_id', id, 'occurred_at', occurred_at, 'action', action,
        'from_tap', from_tap, 'to_tap', to_tap, 'end_reason', end_reason
      ) ORDER BY occurred_at, operation_seq, id) AS timeline
    FROM effective GROUP BY session_id
  ), visible AS (
    SELECT p.*,
      CASE WHEN p.accuracy = 'exact' THEN p.first_boundary END AS started_at,
      coalesce(p.accuracy = 'exact' AND p.first_boundary >= v_lo
        AND (p.ended_at IS NULL OR p.ended_at >= p.first_boundary), false) AS in_started,
      coalesce(p.ended_at >= v_lo, false) AS in_ended,
      p.ended_at IS NULL AND p.known_present_at IS NOT NULL AS in_month_end,
      coalesce(nullif(btrim(dp.beer_style), ''), nullif(btrim(bp.beer_style), '')) AS raw_style
    FROM projected p
    LEFT JOIN public.drinks d ON d.id = p.drink_id AND d.tenant_id = p_tenant_id
    LEFT JOIN public.drink_products dp ON dp.id = d.product_id
    LEFT JOIN LATERAL (
      SELECT b.beer_style FROM public.drink_beer_profiles b
      WHERE b.drink_id = p.drink_id AND b.tenant_id = p_tenant_id
      ORDER BY b.updated_at DESC, b.id DESC LIMIT 1
    ) bp ON true
    WHERE p.ended_at >= v_lo OR (p.ended_at IS NULL AND p.known_present_at IS NOT NULL)
  ), classified AS (
    SELECT v.*, CASE
      WHEN m.style_key = 'ipa.sour' THEN '酸味 IPA'
      WHEN split_part(m.style_key,'.',1) IN ('lager','pilsner','bock') THEN '拉格／皮尔森'
      ELSE (jsonb_build_object(
        'ipa','IPA', 'sour','酸啤相关', 'wild','野菌／兰比克',
        'wheat','小麦／白啤', 'cider','西打／苹果酒', 'saison','赛松／农舍',
        'amber_red_brown','琥珀／红／棕艾尔', 'belgian','比利时艾尔',
        'english','英式苦啤／艾尔', 'kolsch','科隆', 'pale_ale','淡色艾尔',
        'stout','世涛／波特', 'porter','世涛／波特', 'strong_ale','烈性艾尔／大麦酒',
        'hard_seltzer','硬苏打', 'kombucha','康普茶', 'mead','蜂蜜酒', 'sake','清酒',
        'non_alcoholic','无酒精饮品'
      ) ->> split_part(m.style_key,'.',1))
    END AS mapped_group
    FROM visible v LEFT JOIN nomenu_i18n.style_localization_v12 m
      ON m.raw_style = v.raw_style AND m.consumer_delivery_tier IN ('localized_display','style_key_safe_fallback')
  ), measured AS MATERIALIZED (
    SELECT c.*,
      CASE WHEN c.mapped_group IS NOT NULL THEN 'group:' || c.mapped_group
           WHEN c.raw_style IS NOT NULL THEN 'raw:' || c.raw_style ELSE 'unrecorded' END AS style_group_key,
      coalesce(c.mapped_group,c.raw_style,'风格未记录') AS style_group_label,
      CASE WHEN c.started_at IS NOT NULL AND c.ended_at >= c.started_at
        THEN extract(epoch FROM c.ended_at - c.started_at) END AS completed_duration_seconds,
      CASE WHEN c.in_month_end AND c.started_at IS NOT NULL
        THEN extract(epoch FROM v_hi - c.started_at) END AS elapsed_at_month_end_seconds
    FROM classified c
  ), grouped AS (
    SELECT style_group_key, style_group_label, raw_style, grouping(raw_style) AS is_group,
      count(completed_duration_seconds) AS completed_count,
      count(*) FILTER (WHERE completed_duration_seconds IS NULL) AS incomplete_count,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY completed_duration_seconds) AS median_duration_seconds
    FROM measured WHERE in_ended
    GROUP BY GROUPING SETS ((style_group_key, style_group_label), (style_group_key, style_group_label, raw_style))
  )
  SELECT jsonb_build_object(
    'ok',true, 'tenant_id',p_tenant_id, 'month',p_month, 'timezone','Asia/Shanghai',
    'month_start',v_lo, 'month_end',v_hi, 'data_since',v_data_since,
    'style_mapping_version','style-localization-v1.2/monthly-v1',
    'summary',jsonb_build_object(
      'started_count',count(*) FILTER (WHERE in_started),
      'completed_count',count(completed_duration_seconds) FILTER (WHERE in_ended),
      'incomplete_count',count(*) FILTER (WHERE in_ended AND completed_duration_seconds IS NULL),
      'cross_month_count',count(*) FILTER (WHERE in_ended AND completed_duration_seconds IS NOT NULL AND started_at < v_lo),
      'month_end_count',count(*) FILTER (WHERE in_month_end),
      'median_duration_seconds',percentile_cont(0.5) WITHIN GROUP (ORDER BY completed_duration_seconds) FILTER (WHERE in_ended)
    ),
    'views',jsonb_build_object(
      'started',coalesce(jsonb_agg(session_id ORDER BY started_at DESC, session_id) FILTER (WHERE in_started),'[]'::jsonb),
      'ended',coalesce(jsonb_agg(session_id ORDER BY ended_at DESC, session_id) FILTER (WHERE in_ended),'[]'::jsonb),
      'month_end',coalesce(jsonb_agg(session_id ORDER BY last_present_tap, session_id) FILTER (WHERE in_month_end),'[]'::jsonb)
    ),
    'cycles',coalesce(jsonb_agg(jsonb_build_object(
      'session_id',session_id, 'drink_name',drink_name, 'raw_style',raw_style,
      'style_group_key',style_group_key, 'style_group_label',style_group_label, 'accuracy',accuracy,
      'started_at',started_at, 'ended_at',ended_at, 'end_reason',end_reason,
      'status',CASE WHEN in_month_end THEN 'month_end' ELSE 'ended' END,
      'start_tap',CASE WHEN started_at IS NOT NULL THEN first_tap END,
      'end_tap',last_end_tap, 'month_end_tap',CASE WHEN in_month_end THEN last_present_tap END,
      'completed_duration_seconds',completed_duration_seconds,
      'elapsed_at_month_end_seconds',elapsed_at_month_end_seconds
    ) ORDER BY session_id),'[]'::jsonb),
    'style_groups',coalesce((
      SELECT jsonb_agg(
        (to_jsonb(g) - 'raw_style' - 'is_group') || jsonb_build_object('raw_styles',(
          SELECT jsonb_agg(to_jsonb(r) - 'is_group' - 'style_group_key' - 'style_group_label'
            ORDER BY r.completed_count DESC, r.raw_style COLLATE "C" NULLS LAST)
          FROM grouped r WHERE r.is_group = 0 AND r.style_group_key = g.style_group_key
        )) ORDER BY g.completed_count DESC, g.style_group_key COLLATE "C"
      ) FROM grouped g WHERE g.is_group = 1
    ),'[]'::jsonb),
    'timelines',coalesce(jsonb_object_agg(session_id,timeline),'{}'::jsonb)
  ) INTO v_result FROM measured;

  -- Fixed timezone for datetime serialization and deterministic JSON keys/order.
  RETURN v_result || jsonb_build_object('report_version', encode(sha256(convert_to(v_result::text,'UTF8')),'hex'));
END;
$$;

CREATE FUNCTION public.get_tap_lifecycle_monthly_report(p_tenant_id uuid, p_month text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET timezone = 'UTC'
AS $$
  SELECT (nomenu_tap_reporting.monthly_report(p_tenant_id,p_month) - 'timelines')
    || jsonb_build_object('read_at',statement_timestamp());
$$;

CREATE FUNCTION public.get_tap_lifecycle_monthly_cycle_detail(
  p_tenant_id uuid, p_month text, p_session_id uuid, p_view text, p_report_version text
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
SET timezone = 'UTC'
AS $$
DECLARE
  v_report jsonb;
BEGIN
  v_report := nomenu_tap_reporting.monthly_report(p_tenant_id,p_month);
  IF p_session_id IS NULL OR p_view IS NULL OR p_view NOT IN ('started','ended','month_end') THEN
    RAISE EXCEPTION 'Invalid report cycle or view' USING ERRCODE = '22023';
  END IF;
  IF p_report_version IS DISTINCT FROM v_report->>'report_version' THEN
    RETURN jsonb_build_object('ok',false,'code','report_changed');
  END IF;
  IF NOT ((v_report->'views'->p_view) ? p_session_id::text) THEN
    RAISE EXCEPTION 'Cycle not found in view' USING ERRCODE = 'P0002';
  END IF;
  RETURN jsonb_build_object('ok',true,'report_version',p_report_version,'session_id',p_session_id,
    'timeline',v_report->'timelines'->(p_session_id::text));
END;
$$;

REVOKE ALL ON FUNCTION nomenu_tap_reporting.monthly_report(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_tap_lifecycle_monthly_report(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_tap_lifecycle_monthly_cycle_detail(uuid,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_tap_lifecycle_monthly_report(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tap_lifecycle_monthly_cycle_detail(uuid,text,uuid,text,text) TO authenticated;
