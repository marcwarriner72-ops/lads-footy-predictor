ALTER TABLE public.profiles
  ADD COLUMN auto_pick_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN auto_pick_score text NOT NULL DEFAULT '1-1';
ALTER TABLE public.profiles ADD CONSTRAINT profiles_auto_pick_score_chk CHECK (auto_pick_score IN ('1-1','2-0','2-1'));

CREATE OR REPLACE FUNCTION public.auto_pick_locked()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH gw AS (
    SELECT COALESCE(
      (SELECT max(game_week) FROM fixtures WHERE is_active),
      (SELECT max(game_week) FROM fixtures WHERE game_week IS NOT NULL AND kickoff <= now())
    ) AS w
  )
  SELECT COALESCE((
    SELECT min(f.kickoff) <= now() AND bool_or(f.home_score IS NULL OR f.away_score IS NULL)
    FROM fixtures f, gw WHERE f.game_week = gw.w
  ), false)
$$;
GRANT EXECUTE ON FUNCTION public.auto_pick_locked() TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_auto_pick()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (NEW.auto_pick_enabled IS DISTINCT FROM OLD.auto_pick_enabled
      OR NEW.auto_pick_score IS DISTINCT FROM OLD.auto_pick_score)
     AND public.auto_pick_locked() THEN
    RAISE EXCEPTION 'Locked while Gameweek is in progress';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_guard_auto_pick BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_auto_pick();