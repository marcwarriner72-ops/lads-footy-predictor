import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const josh = "79559cae-e0e6-4060-8da7-772eef826f2c";
const other = "00000000-0000-0000-0000-000000000002";
const migration = readFileSync("drizzle/migrations/0017_gameweek_joker_reselection_deadlines.sql", "utf8");

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA private;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE OR REPLACE FUNCTION pg_catalog.now() RETURNS timestamptz LANGUAGE sql STABLE AS $$
      SELECT current_setting('test.clock')::timestamptz
    $$;
    CREATE TABLE profiles (id uuid PRIMARY KEY, auto_pick_enabled boolean, auto_pick_score text);
    CREATE TABLE fixtures (id text PRIMARY KEY, game_week integer, kickoff timestamptz);
    CREATE TABLE predictions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fixture_id text NOT NULL, user_id uuid NOT NULL,
      home_score integer NOT NULL, away_score integer NOT NULL, is_joker boolean NOT NULL DEFAULT false,
      is_auto_pick boolean NOT NULL DEFAULT false, is_auto_joker boolean NOT NULL DEFAULT false,
      UNIQUE (fixture_id, user_id)
    );
    INSERT INTO profiles VALUES ('${josh}', false, '1-1'), ('${other}', false, '1-1');
    GRANT USAGE ON SCHEMA auth, private TO authenticated;
    GRANT SELECT ON fixtures TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON predictions TO authenticated;
    CREATE FUNCTION private.fixture_started(_fixture_id text) RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT kickoff <= now() FROM fixtures WHERE id = _fixture_id
    $$;
    ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
    CREATE POLICY prediction_read ON predictions FOR SELECT TO authenticated USING (user_id = auth.uid());
    CREATE POLICY prediction_update ON predictions FOR UPDATE TO authenticated
      USING (user_id = auth.uid() AND NOT private.fixture_started(fixture_id))
      WITH CHECK (user_id = auth.uid() AND NOT private.fixture_started(fixture_id));
    CREATE POLICY prediction_insert ON predictions FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid() AND NOT private.fixture_started(fixture_id));
    CREATE POLICY prediction_delete ON predictions FOR DELETE TO authenticated
      USING (user_id = auth.uid() AND NOT private.fixture_started(fixture_id));
  `);
  await db.exec(migration);
  await db.exec(readFileSync("drizzle/migrations/0018_protect_expired_joker_from_deletion.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20260819215214_f94364d0-7bff-443e-8673-c40ad7bc87b8.sql", "utf8"));
  await db.exec(`CREATE TRIGGER predictions_guard_joker BEFORE INSERT OR UPDATE ON predictions
    FOR EACH ROW EXECUTE FUNCTION public.guard_joker();`);
}, 20000);

beforeEach(async () => {
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
    SELECT set_config('test.clock', '2026-12-02T10:34:00Z', false);
    TRUNCATE predictions, fixtures;
    INSERT INTO fixtures VALUES
      ('old', 26, '2026-12-01T20:00:00Z'),
      ('tonight', 26, '2026-12-02T19:30:00Z'),
      ('tomorrow', 26, '2026-12-03T20:00:00Z'),
      ('another-week', 27, '2026-12-04T20:00:00Z');
    INSERT INTO predictions (fixture_id, user_id, home_score, away_score)
      SELECT f.id, p.id, 2, 1 FROM fixtures f CROSS JOIN profiles p;
  `);
});
afterAll(async () => { await db.close(); });

async function clock(value: string) {
  await db.query("SELECT set_config('test.clock', $1, false)", [value]);
}
async function asPlayer(userId: string, sql: string) {
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec("SET ROLE authenticated");
  try { return await db.query(sql); }
  finally {
    await db.exec("RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}
async function jokers(userId = josh) {
  return (await db.query<{ fixture_id: string }>(
    "SELECT fixture_id FROM predictions WHERE user_id = $1 AND is_joker ORDER BY fixture_id", [userId],
  )).rows.map((row) => row.fixture_id);
}

describe("Josh's one-off GW26 joker reset", () => {
  it("stores precisely Josh, GW26 and 2 December 2026 at 19:00 UTC", async () => {
    const result = await db.query<{ user_id: string; game_week: number; deadline: Date }>("SELECT * FROM joker_reselection_windows");
    expect(result.rows.map((row) => [row.user_id, row.game_week, row.deadline.toISOString()]))
      .toEqual([[josh, 26, "2026-12-02T19:00:00.000Z"]]);
  });
  it("does not automatically reassign Josh's joker before his deadline", async () => {
    await db.query("SELECT apply_auto_picks()");
    await db.query("SELECT apply_auto_picks()");
    expect(await jokers()).toEqual([]);
    expect(await jokers(other)).toEqual(["old"]);
  });
  it("lets Josh choose an upcoming match at 18:59:59", async () => {
    await clock("2026-12-02T18:59:59Z");
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    expect(await jokers()).toEqual(["tomorrow"]);
  });
  it("blocks any new joker at exactly 19:00", async () => {
    await clock("2026-12-02T19:00:00Z");
    await expect(asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tonight'"))
      .rejects.toThrow("deadline has passed");
    expect(await jokers()).toEqual([]);
  });
  it("blocks removing a joker after 19:00, even before its match kicks off", async () => {
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    await clock("2026-12-02T19:01:00Z");
    await expect(asPlayer(josh, "UPDATE predictions SET is_joker = false WHERE fixture_id = 'tomorrow'"))
      .rejects.toThrow("deadline has passed");
    expect(await jokers()).toEqual(["tomorrow"]);
  });
  it("blocks deleting the joker prediction to bypass the 19:00 deadline", async () => {
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    await clock("2026-12-02T19:00:00Z");
    await expect(asPlayer(josh, "DELETE FROM predictions WHERE fixture_id = 'tomorrow'"))
      .rejects.toThrow("deadline has passed");
    expect(await jokers()).toEqual(["tomorrow"]);
  });
  it("blocks creating a fresh joker prediction after 19:00", async () => {
    await db.exec(`DELETE FROM predictions WHERE user_id = '${josh}' AND fixture_id = 'tomorrow'`);
    await clock("2026-12-02T19:00:00Z");
    await expect(asPlayer(josh, `INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker)
      VALUES ('tomorrow', '${josh}', 2, 1, true)`)).rejects.toThrow("deadline has passed");
    expect(await jokers()).toEqual([]);
  });
  it("still permits editing a future score without removing the locked joker", async () => {
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    await clock("2026-12-02T19:01:00Z");
    const result = await asPlayer(josh, "UPDATE predictions SET home_score = 3 WHERE fixture_id = 'tomorrow' RETURNING home_score, is_joker");
    expect(result.rows).toEqual([{ home_score: 3, is_joker: true }]);
  });
  it("never reopens a played match's score or joker", async () => {
    const result = await asPlayer(josh, "UPDATE predictions SET home_score = 9, is_joker = true WHERE fixture_id = 'old' RETURNING id");
    expect(result.rows).toEqual([]);
    expect(await jokers()).toEqual([]);
  });
  it("falls back to the first remaining kick-off if Josh makes no choice", async () => {
    await clock("2026-12-02T19:30:00Z");
    await db.query("SELECT apply_auto_picks()");
    await db.query("SELECT apply_auto_picks()");
    expect(await jokers()).toEqual(["tonight"]);
  });
  it("keeps Josh's manual selection when the scheduler runs", async () => {
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    await clock("2026-12-02T19:30:00Z");
    await db.query("SELECT apply_auto_picks()");
    expect(await jokers()).toEqual(["tomorrow"]);
  });
  it("leaves other players and other gameweeks unaffected", async () => {
    await clock("2026-12-02T19:01:00Z");
    await asPlayer(other, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'");
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'another-week'");
    expect(await jokers(other)).toEqual(["tomorrow"]);
    expect(await jokers()).toEqual(["another-week"]);
  });
  it("still prevents two jokers in the same week", async () => {
    await asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tonight'");
    await expect(asPlayer(josh, "UPDATE predictions SET is_joker = true WHERE fixture_id = 'tomorrow'"))
      .rejects.toThrow("already played your joker");
    expect(await jokers()).toEqual(["tonight"]);
  });
  it("only exposes a player's own exception", async () => {
    expect((await asPlayer(other, "SELECT * FROM joker_reselection_windows")).rows).toEqual([]);
    expect((await asPlayer(josh, "SELECT * FROM joker_reselection_windows")).rows).toHaveLength(1);
  });
  it("prevents Josh from extending his deadline", async () => {
    await expect(asPlayer(josh, "UPDATE joker_reselection_windows SET deadline = '2027-01-01'"))
      .rejects.toThrow("permission denied");
  });
});