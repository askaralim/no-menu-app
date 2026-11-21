-- Additive catalog entries only. Existing tenant tag selections are preserved.

INSERT INTO public.bar_tag_definitions (
  key,
  label_zh,
  category,
  sort_order,
  label_en,
  category_en
) VALUES
  ('food_available', '提供餐食', '服务与体验', 100, 'Food available', 'Services & Experience'),
  ('live_sports', '赛事直播', '服务与体验', 110, 'Live sports', 'Services & Experience')
ON CONFLICT (key) DO UPDATE SET
  label_zh = EXCLUDED.label_zh,
  category = EXCLUDED.category,
  sort_order = EXCLUDED.sort_order,
  label_en = EXCLUDED.label_en,
  category_en = EXCLUDED.category_en;
