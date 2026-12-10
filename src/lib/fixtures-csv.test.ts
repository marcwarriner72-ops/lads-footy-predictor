import { describe, it, expect } from "vitest";
import { parseFixturesCsv } from "./fixtures-csv";

describe("parseFixturesCsv", () => {
  it("reads rows and converts UK time to UTC", () => {
    const r = parseFixturesCsv(
      "home_team,away_team,match_date,kickoff_time,tier\nArsenal,Chelsea,2026-11-07,15:00,Tier 1\nLeeds,Hull,01/07/2026,15:00,",
    );
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ home_team: "Arsenal", tier: "Tier 1", kickoff: "2026-11-07T15:00:00.000Z" });
    expect(r.rows[1]!.kickoff).toBe("2026-07-01T14:00:00.000Z");
  });
  it("flags missing columns", () => {
    expect(parseFixturesCsv("home_team,away_team\nA,B").errors[0]).toContain("match_date");
  });
});
