import { describe, expect, it } from "vitest";
import { activeUpcoming, fixtureIdentity, nextWeekend, toggleFixtureId, validateSelection } from "./fixture-selection";

describe("active fixture selection", () => {
  it("recognizes the same fixture under feed and existing short team names", () => {
    expect(fixtureIdentity({ home_team: "Leeds United FC", away_team: "Tottenham Hotspur FC", kickoff: "2026-11-07T12:30:00Z" })).toBe(fixtureIdentity({ home_team: "Leeds United", away_team: "Tottenham", kickoff: "2026-11-07T12:30:00Z" }));
  });
  it("submits only the ten individually checked IDs out of twenty", () => {
    const all = Array.from({ length: 20 }, (_, index) => `fixture-${index}`);
    const selected = all.filter((_, index) => index % 2 === 0).reduce(toggleFixtureId, [] as string[]);
    expect(validateSelection(selected)).toEqual(all.filter((_, index) => index % 2 === 0));
    expect(toggleFixtureId(selected, "fixture-1")).toEqual(selected);
  });
  it("requires exactly ten distinct IDs", () => {
    expect(() => validateSelection(Array.from({ length: 9 }, (_, i) => String(i)))).toThrow();
    expect(() => validateSelection(Array.from({ length: 11 }, (_, i) => String(i)))).toThrow();
    expect(() => validateSelection(Array(10).fill("same"))).toThrow();
  });
  it("never exposes imported unselected matches or a fallback of all twenty", () => {
    const fixtures = Array.from({ length: 20 }, (_, i) => ({ id: i, is_active: i < 10, kickoff: "2026-11-07T15:00:00Z" }));
    expect(activeUpcoming(fixtures, Date.parse("2026-11-06T23:30:00Z")).map(f => f.id)).toEqual([0,1,2,3,4,5,6,7,8,9]);
    expect(activeUpcoming(fixtures.map(f => ({ ...f, is_active: false })), 0)).toEqual([]);
  });
  it("falls back to the latest game week when none are active", () => {
    const fixtures = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: i, is_active: false, game_week: 21, kickoff: "2026-11-07T15:00:00Z" })),
      ...Array.from({ length: 5 }, (_, i) => ({ id: 100 + i, is_active: false, game_week: null, kickoff: "2026-11-07T15:00:00Z" })),
    ];
    expect(activeUpcoming(fixtures, Date.parse("2026-11-06T23:30:00Z")).map(f => f.id)).toEqual([0,1,2,3,4,5,6,7,8,9]);
  });
  it("chooses the next Saturday and Sunday in London", () => {
    expect(nextWeekend(new Date("2026-11-06T23:30:00Z"))).toEqual({ saturday: "2026-11-07", sunday: "2026-11-08" });
    expect(nextWeekend(new Date("2026-11-08T12:00:00Z"))).toEqual({ saturday: "2026-11-07", sunday: "2026-11-08" });
  });
});
import { matchWindow } from "./fixture-selection";
describe("matchWindow", () => {
  it("weekend runs Friday to Monday", () => {
    expect(matchWindow("weekend", new Date("2026-11-24T12:00:00Z")).days).toEqual(["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(matchWindow("weekend", new Date("2026-11-30T12:00:00Z")).start).toBe("2026-11-27");
  });
  it("midweek runs Tuesday to Thursday", () => {
    expect(matchWindow("midweek", new Date("2026-11-24T12:00:00Z")).days).toEqual(["2026-11-24", "2026-11-25", "2026-11-26"]);
    expect(matchWindow("midweek", new Date("2026-11-27T12:00:00Z")).start).toBe("2026-12-01");
  });
});
