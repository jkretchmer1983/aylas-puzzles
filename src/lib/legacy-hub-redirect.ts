/**
 * Permanent move of the legacy public hub address to the new site.
 *
 * Only GET/HEAD page navigations whose request URL host is exactly LEGACY_HUB_HOST are redirected.
 * The target origin is fixed; only an allowlisted path and allowlisted query keys are carried over,
 * so nothing from the request (headers, tokens, unknown params) can choose or leak into the destination.
 * The host is read from the request URL the platform routed on, never from forwarded/proxy headers.
 */
export const LEGACY_HUB_HOST = "aylas-puzzles.lovable.app";
export const NEW_HUB_ORIGIN = "https://aylaspuzzles.com";

/** Public pages that exist at the same path on the new site, with the query keys each one understands. */
const CARRIED_PAGES: Readonly<Record<string, readonly string[]>> = {
  "/": [],
  "/session": ["difficulty", "level", "band", "mode", "game", "step"],
};

const NON_PAGE_PREFIXES = ["/api/", "/assets/", "/.well-known/", "/_", "/@"];

function isPagePath(pathname: string): boolean {
  if (pathname === "/api") return false;
  if (NON_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return false;
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  return !lastSegment.includes("."); // files: favicon.ico, robots.txt, *.js, *.css, images …
}

/** The absolute redirect target for this request, or null when the request must be served as before. */
export function legacyHubRedirectTarget(request: Request): string | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  if (url.hostname !== LEGACY_HUB_HOST) return null;
  if (!isPagePath(url.pathname)) return null;

  // Browsers label every request; anything that is not a top-level document (fetch, iframe, script) is left alone.
  const dest = request.headers.get("sec-fetch-dest");
  if (dest !== null && dest !== "document") return null;

  const target = new URL(`${NEW_HUB_ORIGIN}/`);
  const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  const carriedKeys = CARRIED_PAGES[pathname];
  if (carriedKeys !== undefined) {
    target.pathname = pathname;
    for (const key of carriedKeys) {
      const value = url.searchParams.get(key);
      if (value !== null) target.searchParams.set(key, value);
    }
  }
  // Any other page path never existed on the hub (it sent visitors home), so it goes to the new homepage.
  return target.origin === NEW_HUB_ORIGIN ? target.href : `${NEW_HUB_ORIGIN}/`;
}

export function legacyHubRedirectResponse(request: Request): Response | null {
  const location = legacyHubRedirectTarget(request);
  if (location === null) return null;
  return new Response(null, {
    status: 308,
    headers: { location, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" },
  });
}
