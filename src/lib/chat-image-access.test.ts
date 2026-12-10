import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const owner = "00000000-0000-0000-0000-000000000001";
const viewer = "00000000-0000-0000-0000-000000000002";
const outsider = "00000000-0000-0000-0000-000000000003";

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$
      SELECT string_to_array($1, '/')
    $$;
    CREATE TABLE public.profiles (id uuid PRIMARY KEY);
    CREATE TABLE public.messages (user_id uuid, image_path text);
    CREATE TABLE storage.objects (name text PRIMARY KEY, bucket_id text, owner_id text);
    GRANT USAGE ON SCHEMA auth, storage TO authenticated;
    GRANT SELECT ON public.profiles, public.messages, storage.objects TO authenticated;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
    CREATE POLICY profiles_own ON public.profiles TO authenticated USING (id = auth.uid());
    CREATE POLICY messages_read ON public.messages TO authenticated USING (true);
    CREATE POLICY chat_images_read ON storage.objects FOR SELECT TO authenticated USING (true);
    INSERT INTO public.profiles VALUES ('${owner}'), ('${viewer}');
    INSERT INTO storage.objects VALUES
      ('${owner}/posted.png', 'chat-images', '${owner}'),
      ('${owner}/unposted.png', 'chat-images', '${owner}'),
      ('${owner}/forged.png', 'chat-images', '${owner}'),
      ('${viewer}/mismatched.png', 'chat-images', '${owner}'),
      ('${owner}/avatar.png', 'avatars', '${owner}');
    INSERT INTO public.messages VALUES
      ('${owner}', '${owner}/posted.png'),
      ('${viewer}', '${owner}/forged.png'),
      ('${owner}', '${viewer}/mismatched.png');
  `);
  await db.exec(readFileSync("drizzle/migrations/0016_bind_shared_chat_image_access.sql", "utf8"));
}, 20000);

afterAll(async () => { await db.close(); });

async function visible(userId: string) {
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec("SET ROLE authenticated");
  try {
    const result = await db.query<{ name: string }>("SELECT name FROM storage.objects ORDER BY name");
    return result.rows.map((row) => row.name);
  } finally {
    await db.exec("RESET ROLE");
  }
}

describe("private chat-photo access", () => {
  it("allows players to read correctly owned posted photos only", async () => {
    expect(await visible(viewer)).toEqual([`${owner}/posted.png`]);
  });
  it("keeps the uploader's unposted photos accessible to the uploader", async () => {
    expect(await visible(owner)).toContain(`${owner}/unposted.png`);
  });
  it("denies unposted photos to other players", async () => {
    expect(await visible(viewer)).not.toContain(`${owner}/unposted.png`);
  });
  it("denies a photo linked by someone other than its uploader", async () => {
    expect(await visible(viewer)).not.toContain(`${owner}/forged.png`);
  });
  it("denies shared photos with a mismatched author folder", async () => {
    expect(await visible(viewer)).not.toContain(`${viewer}/mismatched.png`);
  });
  it("denies shared photos to accounts without a player profile", async () => {
    expect(await visible(outsider)).toEqual([]);
  });
  it("denies unauthenticated reads", async () => {
    expect(await visible("")).toEqual([]);
  });
  it("does not allow access to another bucket", async () => {
    expect(await visible(owner)).not.toContain(`${owner}/avatar.png`);
  });
});