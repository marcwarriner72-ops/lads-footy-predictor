DROP TRIGGER IF EXISTS predictions_single_joker ON public.predictions;
DROP FUNCTION IF EXISTS public.enforce_single_joker();

CREATE OR REPLACE FUNCTION private.enforce_single_joker()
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

REVOKE ALL ON FUNCTION private.enforce_single_joker() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER predictions_single_joker
BEFORE INSERT OR UPDATE ON public.predictions
FOR EACH ROW EXECUTE FUNCTION private.enforce_single_joker();