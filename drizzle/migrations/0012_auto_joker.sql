ALTER TABLE public.predictions
  ADD COLUMN is_auto_pick boolean NOT NULL DEFAULT false,
  ADD COLUMN is_auto_joker boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.guard_joker()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_joker AND EXISTS (
    SELECT 1 FROM predictions x
    JOIN fixtures fx ON fx.id = x.fixture_id
    JOIN fixtures fn ON fn.id = NEW.fixture_id
    WHERE x.user_id = NEW.user_id AND x.id <> NEW.id AND x.is_joker
      AND fx.game_week = fn.game_week AND fx.kickoff <= now()
  ) THEN
    RAISE EXCEPTION 'Your Joker for this game week is already locked in';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER predictions_guard_joker BEFORE INSERT OR UPDATE OF is_joker ON public.predictions
  FOR EACH ROW EXECUTE FUNCTION public.guard_joker();

CREATE OR REPLACE FUNCTION public.apply_auto_picks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; j integer;
BEGIN
  INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker, is_auto_pick)
  SELECT f.id, p.id, split_part(p.auto_pick_score,'-',1)::int, split_part(p.auto_pick_score,'-',2)::int, false, true
  FROM fixtures f
  CROSS JOIN profiles p
  WHERE p.auto_pick_enabled
    AND f.game_week IS NOT NULL
    AND f.kickoff <= now()
    AND f.kickoff >= now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM predictions x WHERE x.fixture_id = f.id AND x.user_id = p.id);
  GET DIAGNOSTICS n = ROW_COUNT;

  -- Universal Auto-Joker: earliest predicted fixture in the week, once it has kicked off
  UPDATE predictions pr SET is_joker = true, is_auto_joker = true
  FROM (
    SELECT DISTINCT ON (x.user_id, f.game_week) x.id, f.kickoff
    FROM predictions x JOIN fixtures f ON f.id = x.fixture_id
    WHERE f.game_week IS NOT NULL
    ORDER BY x.user_id, f.game_week, f.kickoff, f.id
  ) t
  JOIN fixtures tf ON true
  WHERE pr.id = t.id
    AND tf.id = pr.fixture_id
    AND t.kickoff <= now()
    AND t.kickoff >= now() - interval '1 day'
    AND NOT EXISTS (
      SELECT 1 FROM predictions y JOIN fixtures g ON g.id = y.fixture_id
      WHERE y.user_id = pr.user_id AND y.is_joker AND g.game_week = tf.game_week
    );
  GET DIAGNOSTICS j = ROW_COUNT;
  RETURN n + j;
END $$;
REVOKE ALL ON FUNCTION public.apply_auto_picks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_auto_picks() TO service_role;