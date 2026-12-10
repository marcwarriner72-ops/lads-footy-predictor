import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
type Pick = { home_score: number; away_score: number; is_auto_pick: boolean; is_joker: boolean; is_auto_joker: boolean };

beforeAll(async () => {
  await db.exec(`
    -- Freeze PostgreSQL time so deadline and rollout tests remain meaningful on later dates.
    CREATE OR REPLACE FUNCTION pg_catalog.now() RETURNS timestamptz LANGUAGE sql STABLE
      AS $$ SELECT timestamptz '2026-11-24T12:00:00Z' $$;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE profiles (id text PRIMARY KEY, auto_pick_enabled boolean NOT NULL, auto_pick_score text NOT NULL);
    CREATE TABLE fixtures (id text PRIMARY KEY, game_week integer, kickoff timestamptz NOT NULL);
    CREATE TABLE predictions (
      id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      fixture_id text NOT NULL, user_id text NOT NULL,
      home_score integer NOT NULL, away_score integer NOT NULL,
      is_joker boolean DEFAULT false, is_auto_pick boolean DEFAULT false,
      is_auto_joker boolean DEFAULT false, UNIQUE (fixture_id, user_id)
    );
  `);
  await db.exec(readFileSync("drizzle/migrations/0015_universal_missed_prediction_fallback.sql", "utf8"));
}, 20000);

beforeEach(async () => {
  await db.exec("TRUNCATE predictions, fixtures, profiles;");
});
afterAll(async () => { await db.close(); });

async function seed(enabled = false, score = "1-1", kickoff = "now()") {
  await db.query("INSERT INTO profiles VALUES ('player', $1, $2)", [enabled, score]);
  await db.exec(`INSERT INTO fixtures VALUES ('match', 24, ${kickoff});`);
}
async function run() {
  await db.query("SELECT public.apply_auto_picks()");
  return (await db.query<Pick>("SELECT home_score, away_score, is_auto_pick, is_joker, is_auto_joker FROM predictions")).rows;
}

describe("kick-off prediction fallback", () => {
  it("gives a player with Auto-Pick off a 2-1 home-away prediction at kick-off", async () => {
    await seed(false, "1-1");
    expect(await run()).toEqual([{ home_score: 2, away_score: 1, is_auto_pick: true, is_joker: true, is_auto_joker: true }]);
  });

  it.each([ ["1-1", 1, 1], ["2-0", 2, 0], ["2-1", 2, 1] ])("keeps the chosen %s score for opt-in players", async (score, home, away) => {
    await seed(true, String(score));
    expect(await run()).toEqual([expect.objectContaining({ home_score: home, away_score: away, is_auto_pick: true })]);
  });

  it("does not enter a fallback before kick-off", async () => {
    await seed(false, "1-1", "now() + interval '1 hour'");
    expect(await run()).toEqual([]);
  });

  it("does not overwrite a submitted prediction or manual Joker", async () => {
    await seed();
    await db.exec("INSERT INTO predictions (fixture_id, user_id, home_score, away_score, is_joker) VALUES ('match', 'player', 3, 0, true);");
    expect(await run()).toEqual([{ home_score: 3, away_score: 0, is_auto_pick: false, is_joker: true, is_auto_joker: false }]);
  });

  it("does not duplicate an automatic prediction on repeated checks", async () => {
    await seed();
    await run();
    expect(await run()).toHaveLength(1);
  });

  it("keeps imported candidates without a gameweek unpredicted", async () => {
    await seed();
    await db.exec("UPDATE fixtures SET game_week = NULL;");
    expect(await run()).toEqual([]);
  });

  it("does not apply the new fallback to kick-offs before rollout", async () => {
    await seed(false, "1-1", "timestamptz '2026-11-24T10:46:17Z'");
    expect(await run()).toEqual([]);
  });
});