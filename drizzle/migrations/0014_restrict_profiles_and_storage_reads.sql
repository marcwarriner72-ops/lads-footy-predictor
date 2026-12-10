CREATE OR REPLACE FUNCTION public.player_directory()
RETURNS TABLE (id uuid, display_name text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.display_name, p.avatar_url FROM public.profiles p WHERE auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.player_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_directory() TO authenticated, service_role;

CREATE OR REPLACE VIEW public.game_week_table WITH (security_invoker=true) AS
 SELECT pr.id AS user_id, pr.display_name, f.game_week,
    (COALESCE(sum(pp.points), (0)::bigint))::integer AS points,
    (count(pp.id) FILTER (WHERE (pp.base_points = 5)))::integer AS exact_scores,
    (count(pp.id) FILTER (WHERE (pp.base_points = 3)))::integer AS correct_outcomes,
    (count(pp.id))::integer AS played
   FROM ((public.player_directory() pr
     JOIN public.prediction_points pp ON ((pp.user_id = pr.id)))
     JOIN public.fixtures f ON ((f.id = pp.fixture_id)))
  WHERE (f.game_week IS NOT NULL)
  GROUP BY pr.id, pr.display_name, f.game_week;

CREATE OR REPLACE VIEW public.league_table WITH (security_invoker=true) AS
 WITH gw AS (
   SELECT g.user_id, g.game_week, g.points,
     rank() OVER (PARTITION BY g.game_week ORDER BY g.points DESC) AS rnk
   FROM public.game_week_table g
 ), wins AS (
   SELECT gw.user_id, (count(*))::integer AS events_won FROM gw
   WHERE ((gw.rnk = 1) AND (gw.points > 0)) GROUP BY gw.user_id
 )
 SELECT pr.id AS user_id, pr.display_name,
    (COALESCE(sum(pp.points), (0)::bigint))::integer AS points,
    (count(pp.id) FILTER (WHERE (pp.base_points = 5)))::integer AS exact_scores,
    (count(pp.id) FILTER (WHERE (pp.base_points = 3)))::integer AS correct_outcomes,
    (count(pp.id))::integer AS played,
    COALESCE(max(w.events_won), 0) AS events_won
   FROM ((public.player_directory() pr
     LEFT JOIN public.prediction_points pp ON ((pp.user_id = pr.id)))
     LEFT JOIN wins w ON ((w.user_id = pr.id)))
  GROUP BY pr.id, pr.display_name;

DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS avatars_read_auth ON storage.objects;
CREATE POLICY avatars_read_auth ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'avatars' AND (
    owner_id = (select auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.player_directory() d WHERE d.avatar_url = storage.objects.name)
  ));

DROP POLICY IF EXISTS chat_images_read ON storage.objects;
CREATE POLICY chat_images_read ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'chat-images' AND (
    owner_id = (select auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.messages m WHERE m.image_path = storage.objects.name)
  ));