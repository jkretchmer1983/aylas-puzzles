// Old-hub → unified-app cutover (Jordan approved 2026-11-26).
// Rollback: set SITE_REDIRECT_ENABLED = false (or revert this file + server.ts hook).
export const SITE_REDIRECT_ENABLED = true;
export const OLD_HUB_HOST = "aylas-puzzles.lovable.app";
export const UNIFIED_ORIGIN = "https://aylas-puzzles-unified.lovable.app";

// Paths the unified app serves directly (verified against its public site).
const PRESERVED_PATHS = new Set(["/", "/session", "/play"]);
// Safe, non-secret query keys with strict value shapes. Anything else
// (host_session, nonce, auth, tokens, private review params) is dropped.
const SAFE_QUERY: Record<string, RegExp> = {
  difficulty: /^v2$/,
  level: /^(?:[1-9]|10)$/,
  band: /^[1-6]$/,
  mode: /^(?:single|all)$/,
  game: /^[a-z][a-z-]{0,31}$/,
  seed: /^[A-Za-z0-9_-]{1,64}$/,
};
const HOME_QUERY_KEYS = new Set(["difficulty", "level", "band"]);

export function redirectTarget(
  request: Pick<Request, "method" | "url" | "headers">,
): string | null {
  if (!SITE_REDIRECT_ENABLED) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return null;
  }
  if (url.hostname !== OLD_HUB_HOST) return null;
  // Only top-level page loads; embedded frames, fetches and assets stay put.
  const dest = request.headers.get("sec-fetch-dest");
  if (dest !== null && dest !== "document") return null;
  if (dest === null && !(request.headers.get("accept") ?? "").includes("text/html")) return null;
  const path = url.pathname;
  if (/^\/(?:api|assets|qa|_build|\.well-known)(?:\/|$)/.test(path)) return null;
  if (/\.[a-z0-9]+$/i.test(path)) return null;

  const keepPath = PRESERVED_PATHS.has(path);
  const allowed = keepPath ? Object.keys(SAFE_QUERY) : [...HOME_QUERY_KEYS];
  const out = new URLSearchParams();
  for (const key of allowed) {
    const values = url.searchParams.getAll(key);
    const pattern = SAFE_QUERY[key];
    if (values.length === 1 && pattern && pattern.test(values[0] ?? "")) out.set(key, values[0]!);
  }
  if (out.has("level") && out.get("difficulty") !== "v2") out.delete("level");
  if (!out.has("level")) out.delete("difficulty");
  const qs = out.toString();
  // Fixed trusted origin; never derived from the request.
  return `${UNIFIED_ORIGIN}${keepPath ? path : "/"}${qs ? `?${qs}` : ""}`;
}
