CREATE OR REPLACE FUNCTION public.guard_joker_deletion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.is_joker AND auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.joker_reselection_windows w JOIN public.fixtures f ON f.game_week = w.game_week
    WHERE w.user_id = OLD.user_id AND f.id = OLD.fixture_id AND now() >= w.deadline
  ) THEN
    RAISE EXCEPTION 'Your one-off Joker selection deadline has passed';
  END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_joker_deletion() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER predictions_guard_joker_deletion BEFORE DELETE ON public.predictions
FOR EACH ROW EXECUTE FUNCTION public.guard_joker_deletion();