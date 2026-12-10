CREATE TABLE public.joker_reselection_windows (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_week integer NOT NULL,
  deadline timestamptz NOT NULL,
  PRIMARY KEY (user_id, game_week)
);
GRANT SELECT ON public.joker_reselection_windows TO authenticated;
GRANT ALL ON public.joker_reselection_windows TO service_role;
ALTER TABLE public.joker_reselection_windows ENABLE ROW LEVEL SECURITY;
CREATE POLICY joker_windows_select_own ON public.joker_reselection_windows FOR SELECT TO authenticated USING (user_id = auth.uid());
INSERT INTO public.joker_reselection_windows (user_id, game_week, deadline)
VALUES ('79559cae-e0e6-4060-8da7-772eef826f2c', 26, '2026-12-02T19:00:00Z');

CREATE OR REPLACE FUNCTION public.guard_joker()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE deadline_at timestamptz; joker_changed boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    joker_changed := NEW.is_joker;
  ELSE
    joker_changed := NEW.is_joker IS DISTINCT FROM OLD.is_joker;
  END IF;
  IF joker_changed AND auth.uid() IS NOT NULL THEN
    SELECT w.deadline INTO deadline_at FROM public.joker_reselection_windows w
    JOIN public.fixtures f ON f.game_week = w.game_week
    WHERE w.user_id = NEW.user_id AND f.id = NEW.fixture_id;
    IF deadline_at IS NOT NULL AND now() >= deadline_at THEN
      RAISE EXCEPTION 'Your one-off Joker selection deadline has passed';
    END IF;
  END IF;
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
END;
$$;
REVOKE ALL ON FUNCTION public.guard_joker() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_auto_picks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; j integer;
BEGIN
  INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker, is_auto_pick)
  SELECT f.id, p.id,
    CASE WHEN p.auto_pick_enabled THEN split_part(p.auto_pick_score,'-',1)::int ELSE 2 END,
    CASE WHEN p.auto_pick_enabled THEN split_part(p.auto_pick_score,'-',2)::int ELSE 1 END,
    false, true
  FROM fixtures f CROSS JOIN profiles p
  WHERE f.game_week IS NOT NULL AND f.kickoff <= now()
    AND f.kickoff >= now() - interval '1 day'
    AND (p.auto_pick_enabled OR f.kickoff >= timestamptz '2026-11-24T10:46:18Z')
    AND NOT EXISTS (SELECT 1 FROM predictions x WHERE x.fixture_id = f.id AND x.user_id = p.id)
  ON CONFLICT (fixture_id, user_id) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;

  UPDATE predictions pr SET is_joker = true, is_auto_joker = true
  FROM (
    SELECT DISTINCT ON (x.user_id, f.game_week) x.id, f.kickoff
    FROM predictions x JOIN fixtures f ON f.id = x.fixture_id
    LEFT JOIN public.joker_reselection_windows w ON w.user_id = x.user_id AND w.game_week = f.game_week
    WHERE f.game_week IS NOT NULL
      AND (w.user_id IS NULL OR (now() >= w.deadline AND f.kickoff >= w.deadline))
    ORDER BY x.user_id, f.game_week, f.kickoff, f.id
  ) t
  JOIN fixtures tf ON true
  WHERE pr.id = t.id AND tf.id = pr.fixture_id
    AND t.kickoff <= now() AND t.kickoff >= now() - interval '1 day'
    AND NOT EXISTS (
      SELECT 1 FROM predictions y JOIN fixtures g ON g.id = y.fixture_id
      WHERE y.user_id = pr.user_id AND y.is_joker AND g.game_week = tf.game_week
    );
  GET DIAGNOSTICS j = ROW_COUNT;
  RETURN n + j;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_auto_picks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_auto_picks() TO service_role;