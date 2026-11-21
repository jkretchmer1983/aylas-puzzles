import { beforeEach, describe, expect, it } from "vitest";
import { claimMenuScroll, isInitialPageRender, resetScrollOwnershipForTests, routerShouldRestoreScroll } from "@/lib/scroll-ownership";
import { consumeMenuReturn, readMenuReturn, saveMenuReturn } from "@/lib/menu-state";

describe("scroll ownership after render", () => {
  beforeEach(() => { resetScrollOwnershipForTests(); sessionStorage.clear(); });

  it("skips the router's restore on the hydration render so an early visitor scroll is kept", () => {
    expect(isInitialPageRender()).toBe(true);
    expect(routerShouldRestoreScroll("/")).toBe(false);
    expect(isInitialPageRender()).toBe(false);
    expect(routerShouldRestoreScroll("/")).toBe(true); // later navigations restore/reset as before
    expect(routerShouldRestoreScroll("/session")).toBe(true);
  });

  it("skips exactly one menu render after the menu restored its own return position", () => {
    routerShouldRestoreScroll("/session");
    claimMenuScroll();
    expect(routerShouldRestoreScroll("/")).toBe(false);
    expect(routerShouldRestoreScroll("/")).toBe(true);
  });

  it("a menu claim never suppresses another page's restore", () => {
    routerShouldRestoreScroll("/");
    claimMenuScroll();
    expect(routerShouldRestoreScroll("/session")).toBe(true);
    expect(routerShouldRestoreScroll("/")).toBe(true);
  });

  it("the return-from-game position is restored at most once", () => {
    saveMenuReturn(10, 828);
    expect(consumeMenuReturn()).toEqual({ level: 10, scrollY: 828 });
    expect(consumeMenuReturn()).toBeUndefined();
    expect(readMenuReturn()).toBeUndefined();
  });

  it("keeps the card the visitor left from, once, and drops a malformed anchor", () => {
    saveMenuReturn(7, 2412.4, { id: "radio-symbols", top: -27.4 });
    expect(consumeMenuReturn()).toEqual({ level: 7, scrollY: 2412, anchor: { id: "radio-symbols", top: -27 } });
    expect(consumeMenuReturn()).toBeUndefined();
    sessionStorage.setItem("ayla-commons-return-v2", JSON.stringify({ level: 7, scrollY: 10, anchor: { id: "x\"]", top: 1 } }));
    expect(consumeMenuReturn()).toEqual({ level: 7, scrollY: 10 });
  });
});
