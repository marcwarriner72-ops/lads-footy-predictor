ALTER TABLE public.predictions ADD COLUMN IF NOT EXISTS is_joker boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reminders_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.enforce_single_joker()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  gw integer;
BEGIN
  IF NEW.is_joker IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  SELECT f.game_week INTO gw FROM public.fixtures f WHERE f.id = NEW.fixture_id;

  IF gw IS NULL THEN
    RAISE EXCEPTION 'Joker can only be used on a fixture with a game week';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.predictions p
    JOIN public.fixtures f2 ON f2.id = p.fixture_id
    WHERE p.user_id = NEW.user_id
      AND p.is_joker
      AND f2.game_week = gw
      AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'You have already played your joker for game week %', gw;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS predictions_single_joker ON public.predictions;
CREATE TRIGGER predictions_single_joker
BEFORE INSERT OR UPDATE ON public.predictions
FOR EACH ROW EXECUTE FUNCTION public.enforce_single_joker();

DROP VIEW IF EXISTS public.league_table;
DROP VIEW IF EXISTS public.game_week_table;
DROP VIEW IF EXISTS public.prediction_points;

CREATE VIEW public.prediction_points
WITH (security_invoker = true) AS
SELECT p.id, p.user_id, p.fixture_id, p.home_score, p.away_score, p.is_joker,
  (CASE
    WHEN f.home_score IS NULL OR f.away_score IS NULL THEN 0
    WHEN p.home_score = f.home_score AND p.away_score = f.away_score THEN 5
    WHEN sign(p.home_score - p.away_score) = sign(f.home_score - f.away_score) THEN 3
    WHEN p.home_score = f.home_score OR p.away_score = f.away_score THEN 1
    ELSE 0
  END) * (CASE WHEN p.is_joker THEN 2 ELSE 1 END) AS points,
  (CASE
    WHEN f.home_score IS NULL OR f.away_score IS NULL THEN 0
    WHEN p.home_score = f.home_score AND p.away_score = f.away_score THEN 5
    WHEN sign(p.home_score - p.away_score) = sign(f.home_score - f.away_score) THEN 3
    WHEN p.home_score = f.home_score OR p.away_score = f.away_score THEN 1
    ELSE 0
  END) AS base_points
FROM public.predictions p
JOIN public.fixtures f ON f.id = p.fixture_id;

GRANT SELECT ON public.prediction_points TO authenticated;

CREATE VIEW public.game_week_table
WITH (security_invoker = true) AS
  SELECT pr.id AS user_id,
         pr.display_name,
         f.game_week,
         COALESCE(sum(pp.points), 0)::integer AS points,
         count(pp.id) FILTER (WHERE pp.base_points = 5)::integer AS exact_scores,
         count(pp.id) FILTER (WHERE pp.base_points = 3)::integer AS correct_outcomes,
         count(pp.id)::integer AS played
  FROM public.profiles pr
  JOIN public.prediction_points pp ON pp.user_id = pr.id
  JOIN public.fixtures f ON f.id = pp.fixture_id
  WHERE f.game_week IS NOT NULL
  GROUP BY pr.id, pr.display_name, f.game_week;

GRANT SELECT ON public.game_week_table TO authenticated;

CREATE VIEW public.league_table
WITH (security_invoker = true) AS
  WITH gw AS (
    SELECT user_id, game_week, points,
           rank() OVER (PARTITION BY game_week ORDER BY points DESC) AS rnk
    FROM public.game_week_table
  ),
  wins AS (
    SELECT user_id, count(*)::integer AS events_won
    FROM gw WHERE rnk = 1 AND points > 0
    GROUP BY user_id
  )
  SELECT pr.id AS user_id,
      pr.display_name,
      COALESCE(sum(pp.points), 0::bigint)::integer AS points,
      count(pp.id) FILTER (WHERE pp.base_points = 5)::integer AS exact_scores,
      count(pp.id) FILTER (WHERE pp.base_points = 3)::integer AS correct_outcomes,
      count(pp.id)::integer AS played,
      COALESCE(max(w.events_won), 0)::integer AS events_won
  FROM public.profiles pr
  LEFT JOIN public.prediction_points pp ON pp.user_id = pr.id
  LEFT JOIN wins w ON w.user_id = pr.id
  GROUP BY pr.id, pr.display_name;

GRANT SELECT ON public.league_table TO authenticated;