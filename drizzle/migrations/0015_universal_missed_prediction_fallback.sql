CREATE OR REPLACE FUNCTION public.apply_auto_picks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; j integer;
BEGIN
  INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker, is_auto_pick)
  SELECT f.id, p.id,
    CASE WHEN p.auto_pick_enabled THEN split_part(p.auto_pick_score,'-',1)::int ELSE 2 END,
    CASE WHEN p.auto_pick_enabled THEN split_part(p.auto_pick_score,'-',2)::int ELSE 1 END,
    false, true
  FROM fixtures f
  CROSS JOIN profiles p
  WHERE f.game_week IS NOT NULL
    AND f.kickoff <= now()
    AND f.kickoff >= now() - interval '1 day'
    -- Preserve past weeks: the new universal fallback starts at rollout.
    AND (p.auto_pick_enabled OR f.kickoff >= timestamptz '2026-11-24T10:46:18Z')
    AND NOT EXISTS (SELECT 1 FROM predictions x WHERE x.fixture_id = f.id AND x.user_id = p.id)
  ON CONFLICT (fixture_id, user_id) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;

  -- Universal Auto-Joker remains unchanged.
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