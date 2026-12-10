
-- profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- roles
CREATE TYPE public.app_role AS ENUM ('admin', 'player');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_select" ON public.user_roles FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- fixtures
CREATE TABLE public.fixtures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  home_team text NOT NULL,
  away_team text NOT NULL,
  kickoff timestamptz NOT NULL,
  home_score integer,
  away_score integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fixtures TO authenticated;
GRANT ALL ON public.fixtures TO service_role;
ALTER TABLE public.fixtures ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fixtures_select" ON public.fixtures FOR SELECT TO authenticated USING (true);
CREATE POLICY "fixtures_admin_all" ON public.fixtures FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- predictions
CREATE TABLE public.predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fixture_id uuid NOT NULL REFERENCES public.fixtures(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  home_score integer NOT NULL CHECK (home_score >= 0 AND home_score <= 20),
  away_score integer NOT NULL CHECK (away_score >= 0 AND away_score <= 20),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (fixture_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.predictions TO authenticated;
GRANT ALL ON public.predictions TO service_role;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.fixture_started(_fixture_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT kickoff <= now() FROM public.fixtures WHERE id = _fixture_id;
$$;

CREATE POLICY "predictions_select_own" ON public.predictions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.fixture_started(fixture_id));
CREATE POLICY "predictions_insert_own" ON public.predictions FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND NOT public.fixture_started(fixture_id));
CREATE POLICY "predictions_update_own" ON public.predictions FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND NOT public.fixture_started(fixture_id))
  WITH CHECK (user_id = auth.uid() AND NOT public.fixture_started(fixture_id));
CREATE POLICY "predictions_delete_own" ON public.predictions FOR DELETE TO authenticated
  USING (user_id = auth.uid() AND NOT public.fixture_started(fixture_id));

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER predictions_touch BEFORE UPDATE ON public.predictions
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- chat
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "messages_select" ON public.messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "messages_insert_own" ON public.messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "messages_delete_own" ON public.messages FOR DELETE TO authenticated USING (user_id = auth.uid());
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- scoring view
CREATE OR REPLACE VIEW public.prediction_points
WITH (security_invoker = true) AS
SELECT p.id, p.user_id, p.fixture_id, p.home_score, p.away_score,
  CASE
    WHEN f.home_score IS NULL OR f.away_score IS NULL THEN 0
    WHEN p.home_score = f.home_score AND p.away_score = f.away_score THEN 5
    WHEN sign(p.home_score - p.away_score) = sign(f.home_score - f.away_score) THEN 3
    WHEN p.home_score = f.home_score OR p.away_score = f.away_score THEN 1
    ELSE 0
  END AS points
FROM public.predictions p
JOIN public.fixtures f ON f.id = p.fixture_id;
GRANT SELECT ON public.prediction_points TO authenticated;

CREATE OR REPLACE VIEW public.league_table
WITH (security_invoker = true) AS
SELECT pr.id AS user_id, pr.display_name,
  COALESCE(SUM(pp.points), 0)::int AS points,
  COUNT(pp.id) FILTER (WHERE pp.points = 5)::int AS exact_scores,
  COUNT(pp.id) FILTER (WHERE pp.points = 3)::int AS correct_outcomes,
  COUNT(pp.id)::int AS played
FROM public.profiles pr
LEFT JOIN public.prediction_points pp ON pp.user_id = pr.id
GROUP BY pr.id, pr.display_name;
GRANT SELECT ON public.league_table TO authenticated;
