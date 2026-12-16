import { describe, expect, it } from "vitest";
import { legacyHubRedirectResponse, legacyHubRedirectTarget } from "@/lib/legacy-hub-redirect";

const OLD = "https://aylas-puzzles.lovable.app";
const req = (url: string, init?: RequestInit) => new Request(url, init);

describe("legacy hub redirect", () => {
  it("sends the root to https://aylaspuzzles.com/ with a 308 for GET and HEAD", () => {
    for (const method of ["GET", "HEAD"]) {
      const res = legacyHubRedirectResponse(req(`${OLD}/`, { method }));
      expect(res?.status).toBe(308);
      expect(res?.headers.get("location")).toBe("https://aylaspuzzles.com/");
      expect(res?.body).toBeNull();
    }
  });

  it("keeps the /session deep link and its known query keys", () => {
    expect(legacyHubRedirectTarget(req(`${OLD}/session?difficulty=v2&level=4&mode=single&game=sudoku`)))
      .toBe("https://aylaspuzzles.com/session?difficulty=v2&level=4&mode=single&game=sudoku");
    expect(legacyHubRedirectTarget(req(`${OLD}/session/`))).toBe("https://aylaspuzzles.com/session");
  });

  it("never forwards tokens, unknown params or request headers", () => {
    const target = legacyHubRedirectTarget(req(`${OLD}/session?mode=all&__lovable_token=secret&access_token=a&code=b`, {
      headers: { authorization: "Bearer secret", cookie: "sb=secret" },
    }));
    expect(target).toBe("https://aylaspuzzles.com/session?mode=all");
    expect(legacyHubRedirectTarget(req(`${OLD}/?token=secret&next=https://evil.example`))).toBe("https://aylaspuzzles.com/");
  });

  it("cannot be steered to another origin", () => {
    for (const path of ["//evil.example", "//evil.example/session", "/%2F%2Fevil.example", "/\\evil.example", "/session@evil.example", "/unknown/page"]) {
      const target = legacyHubRedirectTarget(req(`${OLD}${path}`));
      // A dotted last segment counts as a file and is not redirected; everything else falls back to the homepage.
      const lastSegment = path.slice(path.lastIndexOf("/") + 1);
      expect(target).toBe(lastSegment.includes(".") ? null : "https://aylaspuzzles.com/");
    }
  });

  it("leaves every other host alone, whatever the headers claim", () => {
    const spoof = { host: "aylas-puzzles.lovable.app", "x-forwarded-host": "aylas-puzzles.lovable.app", forwarded: "host=aylas-puzzles.lovable.app" };
    for (const origin of [
      "https://romis-workshop-playtest.lovable.app", "https://aylas-puzzles-unified.lovable.app", "https://aylas-puzzles-qa.lovable.app",
      "https://id-preview--3e22c9ac-25d7-467f-bd7c-fcc03efa8926.lovable.app", "https://www.aylas-puzzles.lovable.app",
      "https://aylas-puzzles.lovable.app.evil.example", "https://aylaspuzzles.com", "http://localhost:8080",
    ]) {
      expect(legacyHubRedirectTarget(req(`${origin}/`, { headers: spoof }))).toBeNull();
      expect(legacyHubRedirectTarget(req(`${origin}/session?mode=all`, { headers: spoof }))).toBeNull();
    }
  });

  it("leaves API, assets, files, non-navigations and other methods on the old host alone", () => {
    for (const path of ["/api/release", "/api/public/catalog", "/api", "/_serverFn/abc", "/__l5e/assets-v1/x/y", "/assets/index-abc.js", "/favicon.ico", "/robots.txt", "/.well-known/x", "/session.json"]) {
      expect(legacyHubRedirectTarget(req(`${OLD}${path}`))).toBeNull();
    }
    for (const dest of ["empty", "iframe", "script", "image"]) {
      expect(legacyHubRedirectTarget(req(`${OLD}/session`, { headers: { "sec-fetch-dest": dest } }))).toBeNull();
    }
    expect(legacyHubRedirectTarget(req(`${OLD}/`, { headers: { "sec-fetch-dest": "document" } }))).toBe("https://aylaspuzzles.com/");
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      expect(legacyHubRedirectTarget(req(`${OLD}/`, { method }))).toBeNull();
    }
  });
});
