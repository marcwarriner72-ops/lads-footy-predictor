ALTER TABLE public.fixtures ADD COLUMN IF NOT EXISTS game_week integer;

UPDATE public.fixtures f
SET game_week = sub.gw
FROM (
  SELECT id,
         DENSE_RANK() OVER (ORDER BY date_trunc('week', kickoff)) AS gw
  FROM public.fixtures
) sub
WHERE f.id = sub.id AND f.game_week IS NULL;

CREATE INDEX IF NOT EXISTS fixtures_game_week_idx ON public.fixtures (game_week);