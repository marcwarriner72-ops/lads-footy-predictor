CREATE OR REPLACE FUNCTION public.activate_game_week(_fixture_ids uuid[], _game_week integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE matched integer;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(), 'admin'::public.app_role) THEN RAISE EXCEPTION 'Admin access required'; END IF;
  PERFORM pg_advisory_xact_lock(817426);
  IF cardinality(_fixture_ids) IS DISTINCT FROM 10 OR (SELECT count(DISTINCT id) FROM unnest(_fixture_ids) id) <> 10 THEN RAISE EXCEPTION 'Select exactly 10 different fixtures'; END IF;
  IF _game_week IS NULL OR _game_week < 1 THEN RAISE EXCEPTION 'Invalid game week'; END IF;
  SELECT count(*) INTO matched FROM public.fixtures WHERE id = ANY(_fixture_ids) AND kickoff > now() AND home_score IS NULL AND away_score IS NULL;
  IF matched <> 10 THEN RAISE EXCEPTION 'All 10 fixtures must exist and not have started'; END IF;
  IF EXISTS (SELECT 1 FROM public.predictions p JOIN public.fixtures f ON f.id=p.fixture_id WHERE f.id=ANY(_fixture_ids) AND f.game_week IS DISTINCT FROM _game_week) THEN RAISE EXCEPTION 'A selected fixture already has predictions in another game week'; END IF;
  IF EXISTS (SELECT 1 FROM public.fixtures WHERE game_week=_game_week AND NOT(id=ANY(_fixture_ids))) THEN RAISE EXCEPTION 'That game week already has other fixtures; choose a new week'; END IF;
  -- Keep other upcoming weeks open; only retire this week's old set and finished weeks.
  UPDATE public.fixtures SET is_active=false WHERE is_active AND (game_week=_game_week OR game_week IS NULL OR id=ANY(_fixture_ids) OR NOT EXISTS (SELECT 1 FROM public.fixtures f2 WHERE f2.game_week=fixtures.game_week AND f2.home_score IS NULL));
  UPDATE public.fixtures SET is_active=true, game_week=_game_week WHERE id=ANY(_fixture_ids);
  GET DIAGNOSTICS matched=ROW_COUNT;
  RETURN matched;
END; $$;
REVOKE ALL ON FUNCTION public.activate_game_week(uuid[],integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.activate_game_week(uuid[],integer) TO authenticated;
UPDATE public.fixtures SET is_active=true WHERE game_week=22 AND kickoff > now() AND home_score IS NULL;