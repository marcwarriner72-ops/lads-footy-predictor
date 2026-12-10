ALTER TABLE public.fixtures ADD COLUMN IF NOT EXISTS competition text;

CREATE TABLE IF NOT EXISTS public.competitions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

GRANT SELECT ON public.competitions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.competitions TO authenticated;
GRANT ALL ON public.competitions TO service_role;

ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS competitions_select ON public.competitions;
CREATE POLICY competitions_select ON public.competitions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS competitions_admin_all ON public.competitions;
CREATE POLICY competitions_admin_all ON public.competitions FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

INSERT INTO public.competitions (name, sort_order) VALUES
  ('Premier League', 10),
  ('Championship', 20),
  ('League 1', 30),
  ('League 2', 40),
  ('National League', 50),
  ('National League North', 60),
  ('National League South', 70),
  ('Northern Premier League', 80),
  ('Northern Premier East Div', 90),
  ('Northern League Div 1', 100),
  ('Northern League Div 2', 110),
  ('FA Cup', 120),
  ('FA Vase', 130),
  ('FA Trophy', 140)
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE VIEW public.game_week_table AS
  SELECT pr.id AS user_id,
         pr.display_name,
         f.game_week,
         COALESCE(sum(pp.points), 0)::integer AS points,
         count(pp.id) FILTER (WHERE pp.points = 5)::integer AS exact_scores,
         count(pp.id) FILTER (WHERE pp.points = 3)::integer AS correct_outcomes,
         count(pp.id)::integer AS played
  FROM public.profiles pr
  JOIN public.prediction_points pp ON pp.user_id = pr.id
  JOIN public.fixtures f ON f.id = pp.fixture_id
  WHERE f.game_week IS NOT NULL
  GROUP BY pr.id, pr.display_name, f.game_week;

GRANT SELECT ON public.game_week_table TO authenticated;

CREATE OR REPLACE VIEW public.league_table AS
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
      count(pp.id) FILTER (WHERE pp.points = 5)::integer AS exact_scores,
      count(pp.id) FILTER (WHERE pp.points = 3)::integer AS correct_outcomes,
      count(pp.id)::integer AS played,
      COALESCE(max(w.events_won), 0)::integer AS events_won
  FROM public.profiles pr
  LEFT JOIN public.prediction_points pp ON pp.user_id = pr.id
  LEFT JOIN wins w ON w.user_id = pr.id
  GROUP BY pr.id, pr.display_name;

GRANT SELECT ON public.league_table TO authenticated;