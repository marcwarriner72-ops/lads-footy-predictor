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
      AND p.fixture_id <> NEW.fixture_id
  ) THEN
    RAISE EXCEPTION 'You have already played your joker for game week %', gw;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_single_joker() FROM PUBLIC, anon;

CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text NOT NULL,
  contact_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.feedback TO authenticated;
GRANT ALL ON public.feedback TO service_role;

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY feedback_insert_own ON public.feedback
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY feedback_select_own_or_admin ON public.feedback
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::app_role));