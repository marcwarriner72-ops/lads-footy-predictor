// @ts-nocheck
import { describe, expect, it } from "vitest";
import { selectDueWeeks } from "./kickoff-reminders";

const now = new Date("2026-10-20T12:00:00Z");
const at = (m: number) => new Date(now.getTime() + m * 60_000).toISOString();

describe("selectDueWeeks", () => {
  it("selects a week whose first kickoff is 50 minutes away", () => {
    expect(selectDueWeeks([{ game_week: 18, kickoff: at(50), reminder_sent: false }], now)).toEqual([18]);
  });
  it("skips a week kicking off in 30 minutes", () => {
    expect(selectDueWeeks([{ game_week: 18, kickoff: at(30), reminder_sent: false }], now)).toEqual([]);
  });
  it("skips a week kicking off in 70 minutes", () => {
    expect(selectDueWeeks([{ game_week: 18, kickoff: at(70), reminder_sent: false }], now)).toEqual([]);
  });
  it("skips a week already reminded", () => {
    expect(selectDueWeeks([{ game_week: 18, kickoff: at(50), reminder_sent: true }], now)).toEqual([]);
  });
});
