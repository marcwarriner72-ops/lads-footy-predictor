CREATE OR REPLACE VIEW public.prediction_points WITH (security_invoker=true) AS
SELECT p.id, p.user_id, p.fixture_id, p.home_score, p.away_score, p.is_joker,
  (CASE
    WHEN f.home_score IS NULL OR f.away_score IS NULL THEN 0
    WHEN p.home_score = f.home_score AND p.away_score = f.away_score THEN 5
    WHEN sign((p.home_score - p.away_score)::double precision) = sign((f.home_score - f.away_score)::double precision) THEN 2
    WHEN p.home_score = f.home_score OR p.away_score = f.away_score THEN 1
    ELSE 0 END * CASE WHEN p.is_joker THEN 2 ELSE 1 END) AS points,
  CASE
    WHEN f.home_score IS NULL OR f.away_score IS NULL THEN 0
    WHEN p.home_score = f.home_score AND p.away_score = f.away_score THEN 5
    WHEN sign((p.home_score - p.away_score)::double precision) = sign((f.home_score - f.away_score)::double precision) THEN 2
    WHEN p.home_score = f.home_score OR p.away_score = f.away_score THEN 1
    ELSE 0 END AS base_points
FROM public.predictions p JOIN public.fixtures f ON f.id = p.fixture_id;

CREATE OR REPLACE VIEW public.game_week_table WITH (security_invoker=true) AS
SELECT pr.id AS user_id, pr.display_name, f.game_week,
  COALESCE(sum(pp.points), 0::bigint)::integer AS points,
  count(pp.id) FILTER (WHERE pp.base_points = 5)::integer AS exact_scores,
  count(pp.id) FILTER (WHERE pp.base_points = 2)::integer AS correct_outcomes,
  count(pp.id)::integer AS played
FROM public.profiles pr
JOIN public.prediction_points pp ON pp.user_id = pr.id
JOIN public.fixtures f ON f.id = pp.fixture_id
WHERE f.game_week IS NOT NULL
GROUP BY pr.id, pr.display_name, f.game_week;

CREATE OR REPLACE VIEW public.league_table WITH (security_invoker=true) AS
WITH gw AS (
  SELECT user_id, game_week, points, rank() OVER (PARTITION BY game_week ORDER BY points DESC) AS rnk
  FROM public.game_week_table
), wins AS (
  SELECT user_id, count(*)::integer AS events_won FROM gw WHERE rnk = 1 AND points > 0 GROUP BY user_id
)
SELECT pr.id AS user_id, pr.display_name,
  COALESCE(sum(pp.points), 0::bigint)::integer AS points,
  count(pp.id) FILTER (WHERE pp.base_points = 5)::integer AS exact_scores,
  count(pp.id) FILTER (WHERE pp.base_points = 2)::integer AS correct_outcomes,
  count(pp.id)::integer AS played,
  COALESCE(max(w.events_won), 0) AS events_won
FROM public.profiles pr
LEFT JOIN public.prediction_points pp ON pp.user_id = pr.id
LEFT JOIN wins w ON w.user_id = pr.id
GROUP BY pr.id, pr.display_name;