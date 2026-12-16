import { describe, expect, it } from "vitest";
import { redirectTarget } from "@/lib/site-redirect";

const nav = (url: string, dest: string | null = "document", method = "GET") =>
  redirectTarget({ method, url, headers: new Headers(dest ? { "sec-fetch-dest": dest } : { accept: "text/html" }) });
const OLD = "https://aylas-puzzles.lovable.app";
const NEW = "https://aylaspuzzles.com";

describe("old hub redirect", () => {
  it("redirects root", () => expect(nav(`${OLD}/`)).toBe("https://aylaspuzzles.com/"));
  it("keeps /play and leaves the previous unified host alone", () => {
    expect(nav(`${OLD}/play?band=3`)).toBe("https://aylaspuzzles.com/play?band=3");
    expect(nav("https://aylas-puzzles-unified.lovable.app/")).toBeNull();
  });
  it("keeps session level deep link", () =>
    expect(nav(`${OLD}/session?difficulty=v2&level=10&mode=single&game=trains&seed=abc`)).toBe(
      `${NEW}/session?difficulty=v2&level=10&mode=single&game=trains&seed=abc`,
    ));
  it("drops session secrets", () =>
    expect(nav(`${OLD}/session?difficulty=v2&level=3&host_session=x&nonce=y&token=z`)).toBe(
      `${NEW}/session?difficulty=v2&level=3`,
    ));
  it("rejects invalid level", () => expect(nav(`${OLD}/?difficulty=v2&level=11`)).toBe(`${NEW}/`));
  it("unknown and legacy paths go home keeping level", () => {
    expect(nav(`${OLD}/airship?difficulty=v2&level=4&seed=1`)).toBe(`${NEW}/?difficulty=v2&level=4`);
    expect(nav(`${OLD}/nope`)).toBe(`${NEW}/`);
  });
  it("no open redirect", () => {
    expect(nav(`${OLD}//evil.com/x?next=https://evil.com`)?.startsWith(`${NEW}/`)).toBe(true);
    expect(nav(`${OLD}/?game=https://evil.com`)).toBe(`${NEW}/`);
  });
  it("leaves frames, APIs, assets, other hosts and POST alone", () => {
    expect(nav(`${OLD}/session?level=3`, "iframe")).toBeNull();
    expect(nav(`${OLD}/api/release`)).toBeNull();
    expect(nav(`${OLD}/assets/a.js`, "script")).toBeNull();
    expect(nav(`${OLD}/logo.png`)).toBeNull();
    expect(nav(`${NEW}/`)).toBeNull();
    expect(nav("http://localhost:8080/")).toBeNull();
    expect(nav(`${OLD}/`, "document", "POST")).toBeNull();
  });
});
