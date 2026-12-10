import { describe, expect, it } from "vitest";
import { matchLines } from "./vidiprinter";

const base = {
  id: "1",
  date: "2026-11-01T15:00:00Z",
  status: { type: { state: "post", completed: true, name: "STATUS_FULL_TIME" } },
  competitions: [{
    competitors: [
      { homeAway: "home", score: "0", team: { id: "10", displayName: "Liverpool" } },
      { homeAway: "away", score: "1", team: { id: "20", displayName: "Arsenal" } },
    ],
    details: [{ scoringPlay: true, team: { id: "20" }, clock: { value: 930, displayValue: "16'" }, athletesInvolved: [{ displayName: "Kai Havertz" }] }],
  }],
};

describe("matchLines", () => {
  it("prints a goal with the running score and scorer", () => {
    expect(matchLines(base, "Premier League", "domestic")[0]!.text).toBe(
      "PREMIER LEAGUE ... LIVERPOOL 0 ARSENAL 1 (KAI HAVERTZ 16') ... GOAL GOAL GOAL",
    );
  });
  it("adds a full time line", () => {
    expect(matchLines(base, "Premier League", "domestic").at(-1)!.text).toBe("FULL TIME ... PREMIER LEAGUE ... LIVERPOOL 0 ARSENAL 1");
  });
  it("prints nothing before kick-off", () => {
    expect(matchLines({ ...base, status: { type: { state: "pre" } } }, "Premier League", "domestic")).toEqual([]);
  });
});
