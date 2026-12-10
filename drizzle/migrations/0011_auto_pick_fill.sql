CREATE OR REPLACE FUNCTION public.apply_auto_picks()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker)
  SELECT f.id, p.id, split_part(p.auto_pick_score,'-',1)::int, split_part(p.auto_pick_score,'-',2)::int, false
  FROM fixtures f
  CROSS JOIN profiles p
  WHERE p.auto_pick_enabled
    AND f.game_week IS NOT NULL
    AND f.kickoff <= now()
    AND f.kickoff >= now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM predictions x WHERE x.fixture_id = f.id AND x.user_id = p.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.apply_auto_picks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_auto_picks() TO service_role;