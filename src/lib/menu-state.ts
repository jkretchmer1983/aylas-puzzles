import { isLevel, isLegacyBand, legacyBandToLevel } from "@/lib/levels";

/**
 * Menu return-from-game state (sessionStorage, consumed once). v2 keys by Level; a pending v1 entry
 * (legacy age band) is migrated through the fixed band → Level table.
 */
const RETURN_KEY = "ayla-commons-return-v2";
const LEGACY_RETURN_KEY = "ayla-commons-return-v1";

/** anchor: a menu card and its viewport top when leaving, so the return lands on the same card even if images reflow. */
export type MenuAnchor = { id: string; top: number };
export type MenuReturnState = { level: number; scrollY: number; anchor?: MenuAnchor };

export function saveMenuReturn(level: number, scrollY: number, anchor?: MenuAnchor) {
  if (typeof window === "undefined" || !isLevel(level)) return;
  const state: MenuReturnState = { level, scrollY: Math.max(0, Math.round(scrollY)) };
  if (anchor && validAnchor(anchor)) state.anchor = { id: anchor.id, top: Math.round(anchor.top) };
  try { sessionStorage.setItem(RETURN_KEY, JSON.stringify(state)); } catch { /* Storage is optional. */ }
}

function validScroll(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validAnchor(value: unknown): value is MenuAnchor {
  if (!value || typeof value !== "object") return false;
  const anchor = value as Record<string, unknown>;
  return typeof anchor.id === "string" && /^[\w-]{1,80}$/.test(anchor.id) && typeof anchor.top === "number" && Number.isFinite(anchor.top);
}

export function readMenuReturn(): MenuReturnState | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(RETURN_KEY) ?? "null");
    if (value && typeof value === "object") {
      const state = value as Record<string, unknown>;
      if (!isLevel(state.level) || !validScroll(state.scrollY)) return undefined;
      return validAnchor(state.anchor) ? { level: state.level, scrollY: state.scrollY, anchor: { id: state.anchor.id, top: state.anchor.top } } : { level: state.level, scrollY: state.scrollY };
    }
    const legacy: unknown = JSON.parse(sessionStorage.getItem(LEGACY_RETURN_KEY) ?? "null");
    if (!legacy || typeof legacy !== "object") return undefined;
    const old = legacy as Record<string, unknown>;
    return isLegacyBand(old.band) && validScroll(old.scrollY) ? { level: legacyBandToLevel(old.band), scrollY: old.scrollY } : undefined;
  } catch {
    return undefined;
  }
}

/** Reads the return-from-game position and removes it, so it is restored at most once. */
export function consumeMenuReturn(): MenuReturnState | undefined {
  const state = readMenuReturn();
  try { sessionStorage.removeItem(RETURN_KEY); sessionStorage.removeItem(LEGACY_RETURN_KEY); } catch { /* Storage is optional. */ }
  return state;
}
