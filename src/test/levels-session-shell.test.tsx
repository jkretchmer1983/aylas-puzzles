import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionShell } from '@/host/SessionShell';
import { makeMessage, readLaunchIdentity, type ChildMessageType } from '@/host/protocol';
import type { HubSession } from '@/host/session-queue';
import { readLevelPrefs, saveSelectedLevel } from '@/lib/level-prefs';

/** Real SessionShell with Levels: an upgraded (v2) Pipes/water target beside a classic robot target. */
const WATER = { gameId: 'water', releaseId: 'registry-1', origin: 'https://pipes-host.lovable.app', bands: [3, 4, 5, 6], levelsV2: true };
const ROBOT = { gameId: 'robot', releaseId: 'registry-1', origin: 'https://robot-host.lovable.app', bands: [4, 5, 6], levelsV2: false };
const mocks = vi.hoisted(() => ({
  navigate: vi.fn(), refresh: vi.fn(), release: vi.fn(), save: vi.fn(), saveIntent: vi.fn(),
  saved: null as HubSession | null, intent: null as null | { level: number; gameId: string; step: 'next' | 'previous' },
  targets: [] as Array<Record<string, unknown>>,
}));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/lib/catalog-store', () => ({
  useCatalog: () => null, useRegistry: () => null, getCurrentCatalog: () => null, getCurrentRegistry: () => null,
  refreshCatalog: () => mocks.refresh(), getManifestStatus: () => 'fresh',
}));
vi.mock('@/host/eligibility', () => ({ sessionTargets: () => mocks.targets }));
vi.mock('@/host/session-store', () => ({
  readHubSession: () => mocks.saved, saveHubSession: (s: HubSession) => mocks.save(s),
  saveStepIntent: (i: unknown) => mocks.saveIntent(i),
  consumeStepIntent: () => { const i = mocks.intent; mocks.intent = null; return i; },
}));
vi.mock('@/host/release-check', async (original) => ({
  ...await original<typeof import('@/host/release-check')>(), fetchHostRelease: (...args: unknown[]) => mocks.release(...args),
}));

const frames = () => Array.from(document.querySelectorAll('iframe'));
const visible = () => frames().find((f) => f.getAttribute('aria-hidden') !== 'true')!;
const hidden = () => frames().find((f) => f.getAttribute('aria-hidden') === 'true')!;
const q = (frame: HTMLIFrameElement) => new URL(frame.src).searchParams;
function send(frame: HTMLIFrameElement, type: ChildMessageType, extra: Record<string, unknown> = {}) {
  const url = new URL(frame.src);
  const identity = readLaunchIdentity(url.search)!;
  act(() => window.dispatchEvent(new MessageEvent('message', { data: { ...makeMessage(type, identity), ...extra }, origin: url.origin, source: frame.contentWindow })));
}
const latest = (): HubSession => mocks.save.mock.calls.at(-1)![0];
async function ready(level: number, mode: 'single' | 'all' = 'single', gameId = 'water') {
  render(<SessionShell level={level} mode={mode} gameId={mode === 'single' ? gameId : undefined} />);
  await waitFor(() => expect(frames()).toHaveLength(1));
  const current = visible();
  send(current, 'hello');
  send(current, 'ready');
  await waitFor(() => expect(frames()).toHaveLength(2));
  return { current, preload: hidden() };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.targets = [WATER, ROBOT];
  mocks.saved = null;
  mocks.intent = null;
  mocks.refresh.mockResolvedValue({});
  mocks.release.mockResolvedValue('build-1');
});
afterEach(cleanup);

describe('Levels 1–10 through the real hub session', () => {
  it('launches Level 10 unclamped to an upgraded game; a classic preload gets only its compatibility band', async () => {
    const { current, preload } = await ready(10);
    expect(Object.fromEntries(['game', 'band', 'difficulty', 'level'].map((k) => [k, q(current).get(k)]))).toEqual({ game: 'water', band: '6', difficulty: 'v2', level: '10' });
    expect(q(preload).get('host_phase')).toBe('prepare');
    expect(q(preload).has('difficulty')).toBe(false);
    expect(q(preload).has('level')).toBe(false);
    expect(q(preload).get('band')).toBe('6');
    expect(latest()).toMatchObject({ v: 2, level: 10, current: { gameId: 'water', level: 10 }, reserved: { gameId: 'robot', level: 10 } });
  });

  it('Level 1 maps an upgraded game with ages 6–10 to its lowest covered band, still sending Level 1', async () => {
    const { current } = await ready(1);
    expect(q(current).get('band')).toBe('3');
    expect(q(current).get('level')).toBe('1');
  });

  it('New (child-owned) keeps the game and Level; top Next changes type; Previous replays the exact Level-10 board', async () => {
    const { current, preload } = await ready(10);
    const first = latest().current!;
    const board = '/adventures?game=water&band=6&seed=4242&deal=3&difficulty=v2&level=10&from=commons';
    send(current, 'location', { href: board });
    // New: same document, same instance, same Level; only the saved location changed.
    expect(visible()).toBe(current);
    expect(latest().current).toMatchObject({ instanceId: first.instanceId, gameId: 'water', href: board });
    expect(latest().level).toBe(10);
    expect(frames()).toHaveLength(2);
    // Top Next: a different puzzle type (the prepared classic robot).
    send(current, 'next');
    await waitFor(() => expect(visible()).toBe(preload));
    expect(latest().current?.gameId).toBe('robot');
    send(preload, 'hello');
    send(preload, 'ready');
    // Previous: the same water instance resumes its exact saved board at Level 10 in a fresh document.
    send(preload, 'previous');
    await waitFor(() => expect(latest().current?.gameId).toBe('water'));
    const replay = visible();
    expect(replay).not.toBe(current);
    expect(latest().current).toMatchObject({ instanceId: first.instanceId, seed: first.seed, href: board });
    expect(Object.fromEntries(['seed', 'deal', 'difficulty', 'level'].map((k) => [k, q(replay).get(k)]))).toEqual({ seed: '4242', deal: '3', difficulty: 'v2', level: '10' });
    expect(q(replay).getAll('level')).toEqual(['10']);
  });

  it("a game's own level report updates only that game (session + device), never the hub Level; hidden preloads are ignored", async () => {
    saveSelectedLevel(10);
    const { current, preload } = await ready(10, 'all');
    const currentGame = latest().current!.gameId;
    const preloadGame = latest().reserved!.gameId;
    const path = (gameId: string) => gameId === 'water' ? '/adventures?game=water&seed=1&difficulty=v2&level=' : '/robot?s=1&difficulty=v2&level=';
    send(preload, 'location', { href: `${path(preloadGame)}2` });
    send(current, 'location', { href: `${path(currentGame)}7` });
    expect(latest().level).toBe(10);
    expect(latest().levels).toEqual({ [currentGame]: 7 });
    expect(readLevelPrefs()).toEqual({ v: 2, selected: 10, games: { [currentGame]: 7 } });
    // A malformed level report is dropped entirely.
    send(current, 'location', { href: `${path(currentGame)}11` });
    expect(latest().current?.href).toBe(`${path(currentGame)}7`);
  });

  it('refresh restores the same instance for the same Level; a different Level starts fresh', async () => {
    await ready(10);
    const saved = latest();
    cleanup();
    vi.clearAllMocks();
    mocks.refresh.mockResolvedValue({});
    mocks.release.mockResolvedValue('build-1');
    mocks.saved = saved;
    render(<SessionShell level={10} mode="single" gameId="water" />);
    await waitFor(() => expect(frames().length).toBeGreaterThan(0));
    expect(latest().current?.instanceId).toBe(saved.current?.instanceId);
    cleanup();
    vi.clearAllMocks();
    mocks.refresh.mockResolvedValue({});
    mocks.saved = saved;
    render(<SessionShell level={9} mode="single" gameId="water" />);
    await waitFor(() => expect(frames().length).toBeGreaterThan(0));
    expect(latest().current?.instanceId).not.toBe(saved.current?.instanceId);
    expect(q(visible()).get('level')).toBe('9');
  });

  it('Back and standalone steps keep the Level in the canonical query', async () => {
    const { current } = await ready(10);
    send(current, 'back');
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/', search: { difficulty: 'v2', level: 10 } });
    cleanup();
    vi.clearAllMocks();
    mocks.refresh.mockResolvedValue({});
    mocks.release.mockResolvedValue('build-1');
    mocks.intent = { level: 10, gameId: 'water', step: 'next' };
    render(<SessionShell level={10} mode="all" step={{ gameId: 'water', step: 'next' }} />);
    expect(mocks.saveIntent).toHaveBeenCalledWith({ level: 10, gameId: 'water', step: 'next' });
    expect(mocks.navigate).toHaveBeenCalledWith({ to: '/session', search: { difficulty: 'v2', level: 10, mode: 'all' }, replace: true });
    await waitFor(() => expect(frames().length).toBeGreaterThan(0));
    expect(latest().current?.gameId).toBe('robot');
  });

  it('at most two frames exist and the hidden preload stays inert and in the prepare phase', async () => {
    const { preload } = await ready(10);
    expect(frames()).toHaveLength(2);
    expect(preload.hasAttribute('inert')).toBe(true);
    expect(preload.tabIndex).toBe(-1);
    expect(q(preload).get('host_phase')).toBe('prepare');
  });
});
