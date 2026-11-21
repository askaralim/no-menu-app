-- Executed in production on 2026-11-20 Asia/Shanghai. Updated exactly 5 rows.
-- Audit artifact, not a migration. Re-running after success must fail preconditions.
BEGIN;
CREATE TEMP TABLE s1_expected(id uuid PRIMARY KEY, raw_style text, old_en text, target_en text) ON COMMIT DROP;
INSERT INTO s1_expected VALUES
('21576212-6b70-4707-980b-6ff6caf60cbd','爱尔兰红色艾尔','Ale','Irish Red Ale'),
('96141b18-9a37-4e93-b928-cd9de9ba0523','氮气红色艾尔','Nitro Ale','Nitro Red Ale'),
('d99d1757-0c6d-4241-9a68-154043b31d76','墨西哥玉米拉格','Rice Lager','Corn Lager'),
('e57dc75b-dfe2-4cf3-aa18-f81dbc92130a','东北玉米拉格','Rice Lager','Corn Lager'),
('ecbacd20-d498-4197-85b0-334d922be25c','爱尔兰红色艾尔','Ale','Irish Red Ale');
CREATE TEMP TABLE s1_actual(id uuid,raw_style text,old_en text,target_en text,source text,status text,version text,updated_at timestamptz) ON COMMIT DROP;
DO $$
DECLARE n integer;
BEGIN
PERFORM p.id FROM public.drink_products p JOIN s1_expected e ON p.id=e.id FOR UPDATE OF p;
SELECT count(*) INTO n FROM public.drink_products p JOIN s1_expected e ON p.id=e.id
JOIN nomenu_i18n.style_localization_v12 d ON d.raw_style=e.raw_style
WHERE p.beer_style=e.raw_style AND p.beer_style_en=e.old_en
AND p.beer_style_en_source='dictionary' AND p.beer_style_en_status='approved'
AND p.beer_style_en_version='style-localization-v1.2' AND d.display_en=e.target_en;
IF n<>5 THEN RAISE EXCEPTION 'S1 precondition failed: matched % of 5',n; END IF;
WITH changed AS (
UPDATE public.drink_products p SET beer_style_en=e.target_en FROM s1_expected e
WHERE p.id=e.id AND p.beer_style=e.raw_style AND p.beer_style_en=e.old_en
AND p.beer_style_en_source='dictionary' AND p.beer_style_en_status='approved'
AND p.beer_style_en_version='style-localization-v1.2'
RETURNING p.id,p.beer_style,e.old_en,p.beer_style_en,p.beer_style_en_source,p.beer_style_en_status,p.beer_style_en_version,p.updated_at
) INSERT INTO s1_actual SELECT * FROM changed;
GET DIAGNOSTICS n=ROW_COUNT;
IF n<>5 THEN RAISE EXCEPTION 'S1 update failed: updated % of 5',n; END IF;
END $$;
SELECT jsonb_build_object('updated_count',count(*),'rows',jsonb_agg(to_jsonb(a) ORDER BY id),'executed_at',now()) AS audit FROM s1_actual a;
COMMIT;
