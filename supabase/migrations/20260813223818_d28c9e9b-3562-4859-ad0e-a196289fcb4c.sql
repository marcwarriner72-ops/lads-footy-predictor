
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION private.fixture_started(_fixture_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT kickoff <= now() FROM public.fixtures WHERE id = _fixture_id;
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.fixture_started(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.fixture_started(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS fixtures_admin_all ON public.fixtures;
CREATE POLICY fixtures_admin_all ON public.fixtures FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS predictions_select_own ON public.predictions;
CREATE POLICY predictions_select_own ON public.predictions FOR SELECT TO authenticated
  USING ((user_id = auth.uid()) OR private.fixture_started(fixture_id));

DROP POLICY IF EXISTS predictions_insert_own ON public.predictions;
CREATE POLICY predictions_insert_own ON public.predictions FOR INSERT TO authenticated
  WITH CHECK ((user_id = auth.uid()) AND NOT private.fixture_started(fixture_id));

DROP POLICY IF EXISTS predictions_update_own ON public.predictions;
CREATE POLICY predictions_update_own ON public.predictions FOR UPDATE TO authenticated
  USING ((user_id = auth.uid()) AND NOT private.fixture_started(fixture_id))
  WITH CHECK ((user_id = auth.uid()) AND NOT private.fixture_started(fixture_id));

DROP POLICY IF EXISTS predictions_delete_own ON public.predictions;
CREATE POLICY predictions_delete_own ON public.predictions FOR DELETE TO authenticated
  USING ((user_id = auth.uid()) AND NOT private.fixture_started(fixture_id));

DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);
DROP FUNCTION IF EXISTS public.fixture_started(uuid);
