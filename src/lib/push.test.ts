import { afterEach, describe, expect, it, vi } from "vitest";
import { enablePush, pushErrorMessage, pushMessages } from "./push";

afterEach(() => vi.unstubAllGlobals());

function browser(userAgent: string, standalone = false) {
  const self = {};
  vi.stubGlobal("window", { top: self, self, matchMedia: () => ({ matches: standalone }) });
  vi.stubGlobal("navigator", { userAgent, platform: "iPhone", maxTouchPoints: 1 });
}

describe("push browser eligibility", () => {
  it("requires an iPhone browser to use the installed Home Screen app", async () => {
    browser("iPhone Safari");
    expect(await enablePush()).toEqual({ status: "home-screen-required" });
  });
  it("also recognises iPad desktop-mode browsers", async () => {
    browser("Macintosh Safari");
    vi.stubGlobal("navigator", { userAgent: "Macintosh Safari", platform: "MacIntel", maxTouchPoints: 5 });
    expect(await enablePush()).toEqual({ status: "home-screen-required" });
  });
  it("does not reject an installed iPhone app as needing installation", async () => {
    browser("iPhone Safari", true);
    expect(await enablePush()).toEqual({ status: "unsupported" });
  });
  it("rejects embedded previews before attempting permission", async () => {
    browser("Chrome");
    vi.stubGlobal("window", { top: {}, self: {} });
    expect(await enablePush()).toEqual({ status: "open-in-new-tab" });
  });
  it("maps Firebase permission failures without exposing raw errors", () => {
    expect(pushErrorMessage({ code: "messaging/permission-blocked" })).toBe(pushMessages.denied);
  });
});