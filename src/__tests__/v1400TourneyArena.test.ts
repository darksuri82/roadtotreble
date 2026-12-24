import { act, createElement } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MixedTournamentArena } from '../components/tourney/MixedTournamentArena';
import { loadTourneyDraft, storeTourneyDraft } from '../components/tourney/tourneySquad';
import type { TourneyDraft } from '../components/tourney/tourneySquad';
import { TOURNEY_THEME_BY_ID, TOURNEY_THEMES } from '../data/tournamentThemes';
import { spinClubRoulette } from '../engine/draftEngine';
import { LEAGUES } from '../engine/dataLoader';
import { loadLegacyState } from '../engine/legacyEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import {
  createTourneyRun,
  createTourneySetup,
  finishUserTie,
  getUserTie,
  getWeeklyTourney,
  resolveTourneyTeam,
} from '../engine/mixedTournamentEngine';
import { loadTourneyRun, storeTourneyRun } from '../engine/mixedTournamentSave';
import { getKstWeekStartKey } from '../services/globalRankingService';
import { GameProvider, useGame } from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { MatchResult } from '../types/league';
import type { TourneyRun, TourneySetup, TourneySquad } from '../types/mixedTournament';

const DRAFT_KEY = 'rtt_mixed_tourney_draft_v1';

/** Just enough of a document for react-dom to mount the real provider and the arena. */
class FakeNode {
  nodeType: number;
  nodeName: string;
  ownerDocument: unknown = null;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  attributes = new Map<string, string>();
  style: Record<string, unknown> & { setProperty: () => void } = { setProperty: () => undefined };
  data = '';
  constructor(nodeType: number, nodeName: string) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
  }
  get tagName() {
    return this.nodeName;
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get textContent(): string {
    return this.data + this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(value: string) {
    this.childNodes = [];
    this.data = value;
  }
  set nodeValue(value: string) {
    this.data = value;
  }
  appendChild(child: FakeNode) {
    return this.insertBefore(child, null);
  }
  insertBefore(child: FakeNode, before: FakeNode | null) {
    child.parentNode?.removeChild(child);
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child: FakeNode) {
    this.childNodes = this.childNodes.filter((c) => c !== child);
    child.parentNode = null;
    return child;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  addEventListener() {}
  removeEventListener() {}
  all(): FakeNode[] {
    return [this, ...this.childNodes.flatMap((c) => c.all())];
  }
}

/** what the browser keeps: the device, and one tab */
let device: Map<string, string>;
let tab: Map<string, string>;
let unmount: (() => Promise<void>) | null = null;

const storageOf = (data: Map<string, string>) => ({
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});

beforeEach(() => {
  device = new Map();
  tab = new Map();
  const document = new FakeNode(9, '#document') as FakeNode & Record<string, unknown>;
  const element = (name: string) => Object.assign(new FakeNode(1, name), { ownerDocument: document });
  Object.assign(document, {
    createElement: element,
    createElementNS: (_ns: string, name: string) => element(name),
    createTextNode: (text: string) => Object.assign(new FakeNode(3, '#text'), { ownerDocument: document, data: text }),
    body: element('BODY'),
    documentElement: element('HTML'),
    activeElement: null,
    visibilityState: 'visible',
  });
  const window = {
    document,
    localStorage: storageOf(device),
    sessionStorage: storageOf(tab),
    location: { search: '', href: 'http://localhost/', pathname: '/', hash: '', origin: 'http://localhost' },
    history: { replaceState: () => undefined, state: null },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: (run: () => void) => globalThis.setTimeout(run, 0),
    cancelAnimationFrame: globalThis.clearTimeout.bind(globalThis),
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    scrollTo: () => undefined,
    HTMLIFrameElement: class {},
  };
  Object.assign(document, { defaultView: window });
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('localStorage', window.localStorage);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterEach(async () => {
  await unmount?.();
  unmount = null;
  vi.unstubAllGlobals();
});

type Game = ReturnType<typeof useGame>;
/** React commits when act ends, so the timers its effects start need a second turn. */
const settle = async (run: () => void = () => undefined) => {
  await act(async () => run());
  await act(() => new Promise<void>((done) => void setTimeout(done, 10)));
};

/** Opens the arena the way a visit does. Opening it again is a reload. */
async function open() {
  await unmount?.();
  let game: Game | null = null;
  const Probe = ({ children }: { children?: ReactNode }) => {
    game = useGame();
    return children;
  };
  const container = (document as unknown as { createElement: (n: string) => FakeNode }).createElement('DIV');
  const root = createRoot(container as unknown as Element);
  await settle(() =>
    root.render(createElement(GameProvider, null, createElement(Probe, null, createElement(MixedTournamentArena)))),
  );
  unmount = () => settle(() => root.unmount());
  // the codex counts the run first, the finish screen answers after that
  await settle();
  const press = (label: string) => {
    const button = container
      .all()
      .find((n) => n.nodeName.toUpperCase() === 'BUTTON' && (n.attributes.get('aria-label') ?? n.textContent.trim()) === label);
    if (!button) throw new Error(`no button ${label}`);
    const key = Object.keys(button).find((k) => k.startsWith('__reactProps$'))!;
    return settle((button as unknown as Record<string, { onClick: () => void }>)[key].onClick);
  };
  const byId = (id: string) => container.all().find((n) => n.attributes.get('id') === id)?.textContent;
  return { game: () => game!, press, byId, text: () => container.textContent };
}

const barcelona = resolveTourneyTeam('lal-bar')!;
const WEEK = getKstWeekStartKey();
const weekly = getWeeklyTourney(WEEK);
const freeSetup: TourneySetup = { themeId: 'century_mix', seed: 'arena1', weekKey: null, shared: false };

const squad = {
  source: 'draft',
  sourceLabel: '새로 뽑은 팀',
  userClub: { name: '테스트 FC', shortName: 'TST', primaryColor: '#123456', secondaryColor: '#ffffff', pattern: 'solid' },
  manager: { name: '김감독', avatar: DEFAULT_MANAGER_AVATAR, traitId: 'tiki_taka', rerollsRemaining: 0, hasSpun: true },
  formation: barcelona.club.formation,
  defaultTactic: 'possession',
  starters: barcelona.starters,
  bench: barcelona.bench.slice(0, 5),
} as TourneySquad;

/** Wins the given number of matches, then loses the next one if asked to. */
function play(setup: TourneySetup, runId: string, wins: number, loses = false): TourneyRun {
  let run = createTourneyRun({ setup, squad, runId });
  for (let i = 0; i < wins + (loses ? 1 : 0); i += 1) {
    const { opponent } = getUserTie(run)!;
    const won = i < wins;
    run = finishUserTie(run, {
      homeTeamId: USER_CLUB_ID,
      awayTeamId: opponent.club.id,
      homeGoals: won ? 1 : 0,
      awayGoals: won ? 0 : 1,
      events: [{ minute: 10, half: 1, type: 'goal', teamId: won ? USER_CLUB_ID : opponent.club.id, description: '골', scorerName: '가나다' }],
    } as unknown as MatchResult);
  }
  return run;
}

/** The first picks of a team; `count` 16 is a whole one. */
function draftOf(setup: TourneySetup, count: number): TourneyDraft {
  const men = [...barcelona.starters, ...barcelona.bench].map((p, i) => (i < count ? p : null));
  return {
    setup,
    team: {
      clubName: '새 이름 FC',
      managerTraitId: 'tiki_taka',
      formation: barcelona.club.formation,
      tactic: 'possession',
      leaguePool: [LEAGUES[0].id],
      starters: men.slice(0, 11),
      bench: men.slice(11, 16),
      reels: null,
    },
  };
}

describe('v14.0 a finished run', () => {
  it('keeps the goals it reached with the run, shows them and takes them out of the notice queue', async () => {
    storeTourneyRun(play(freeSetup, 'won', 4));
    const app = await open();
    expect(app.text()).toContain('테스트 FC 우승');
    const { unlocked = [] } = loadTourneyRun()!;
    expect(unlocked).toContain('cup_first_title');
    expect(app.text().match(/새로 달성/g)).toHaveLength(unlocked.length);
    expect(app.game().masteryUnlocks).toEqual([]);
    const again = await open();
    expect(again.text().match(/새로 달성/g)).toHaveLength(unlocked.length);
    expect(loadLegacyState().mastery?.facts.cup.titles).toBe(1);
  });

  it('goes on to the next theme with a new seed once this week’s draw is played', async () => {
    const at = TOURNEY_THEMES.findIndex((t) => t.id === weekly.themeId);
    const after = TOURNEY_THEMES[(at + 1) % TOURNEY_THEMES.length];
    const ofWeek = createTourneySetup(weekly, WEEK, false);
    for (const run of [play(ofWeek, 'week-lost', 0, true), play(ofWeek, 'week-won', 4)]) {
      storeTourneyRun(run);
      const app = await open();
      await app.press('새 대진');
      const [theme, seed] = app.byId('tourney-draw-code')!.split('-');
      expect(theme).toBe(after.id);
      expect(seed).toMatch(/^[0-9a-z]{6}$/);
      expect(app.text()).toContain(TOURNEY_THEME_BY_ID[after.id].blurb);
      expect(loadTourneyRun()).toBeNull();
    }
  });

  it('comes back to this week’s draw from any other one until it is won', async () => {
    storeTourneyRun(play(freeSetup, 'free-lost', 0, true));
    const app = await open();
    await app.press('새 대진');
    expect(app.byId('tourney-draw-code')).toBe(`${weekly.themeId}-${weekly.seed}`);

    storeTourneyRun(play(createTourneySetup(weekly, WEEK, false), 'week-won', 4));
    await open();
    storeTourneyRun(play(freeSetup, 'free-lost-2', 0, true));
    const later = await open();
    await later.press('새 대진');
    expect(later.byId('tourney-draw-code')).toMatch(/^treble_dynasty-/);
    expect(later.byId('tourney-draw-code')).not.toBe(`${weekly.themeId}-${weekly.seed}`);
  });

  it('marks the themes that are won, and no others', async () => {
    storeTourneyRun(play(freeSetup, 'won', 4));
    const app = await open();
    await app.press('새 대진');
    expect(app.text().match(/우승한 테마/g)).toHaveLength(1);
    expect(app.byId('tourney-theme-list')).toContain(`${TOURNEY_THEME_BY_ID.century_mix.name} 우승한 테마`);
  });

  it('leaves the slot alone when another tab has started a run in it', async () => {
    for (const label of ['나가기', '새 대진']) {
      storeTourneyRun(play(freeSetup, 'mine', 0, true));
      const app = await open();
      storeTourneyRun(play(freeSetup, 'theirs', 1));
      await app.press(label);
      expect(loadTourneyRun()?.runId, label).toBe('theirs');
    }
  });
});

describe('v14.0 a team that is still being drafted', () => {
  it('comes back after a reload, with the draw and the settings it was picked for', async () => {
    const ofWeek = createTourneySetup(weekly, WEEK, false);
    storeTourneyDraft(draftOf(ofWeek, 3));
    expect(loadTourneyDraft()!.setup).toEqual(ofWeek);
    const app = await open();
    expect(app.text()).toContain('드래프트 3/16');
    await app.press('나머지 자동 완성');
    expect(app.text()).toContain('드래프트 16/16');
    const kept = loadTourneyDraft()!;
    expect(kept.team.starters.slice(0, 3)).toEqual(barcelona.starters.slice(0, 3));
    expect([...kept.team.starters, ...kept.team.bench]).not.toContain(null);
    const again = await open();
    expect(again.text()).toContain('드래프트 16/16');
    expect(again.text()).toContain('새 이름 FC');
    // the device itself never holds a draft
    expect([...device.keys()].filter((k) => k.includes('draft'))).toEqual([]);
    expect([...tab.keys()]).toEqual([DRAFT_KEY]);
  });

  it('keeps the spin that waits for a pick, and the players the roulette made up', async () => {
    const team = { ...draftOf(freeSetup, 2).team };
    const rng = createMatchRng('made-up');
    const spin = () => spinClubRoulette('GK', 'GK', new Set(), { rng });
    let reels = spin();
    const madeUp = () => reels.flatMap((r) => r.candidates).find((p) => p.isGenerated);
    for (let i = 0; i < 300 && !madeUp(); i += 1) reels = spin();
    const keeper = madeUp()!;
    expect(keeper).toBeTruthy();
    const bench = [keeper, null, null, null, null];
    storeTourneyDraft({ setup: freeSetup, team: { ...team, bench, reels } });
    expect(loadTourneyDraft()).toEqual(JSON.parse(JSON.stringify({ setup: freeSetup, team: { ...team, bench, reels } })));
    const app = await open();
    expect(app.text()).toContain('드래프트 3/16');
    expect(app.text()).toContain(reels[0].candidates[0].name);
  });

  it('is gone once it plays, and the run it replaces still counts for the codex', async () => {
    const old = play(freeSetup, 'given-up', 2);
    storeTourneyRun(old);
    storeTourneyDraft(draftOf(freeSetup, 16));
    const app = await open();
    await app.press('이 팀으로 출전');
    expect(tab.has(DRAFT_KEY)).toBe(false);
    const run = loadTourneyRun()!;
    expect(run.runId).not.toBe('given-up');
    expect(run.matches).toEqual([]);
    expect(run.squad.userClub.name).toBe('새 이름 FC');
    const { cup } = loadLegacyState().mastery!.facts;
    expect(cup.recordedRunIds).toEqual(['given-up']);
    expect(cup.titles).toBe(0);
    const beaten = old.matches.filter((m) => m.winnerId === USER_CLUB_ID).map((m) => m.awayId);
    expect(cup.legendsBeaten.length).toBe(beaten.filter((id) => resolveTourneyTeam(id)!.kind !== 'current').length);
  });

  it('tells when the device refuses the run, and takes the notice back once a later one is stored', async () => {
    const notice = '저장 공간이 모자라 저장하지 못했습니다';
    storeTourneyDraft(draftOf(freeSetup, 16));
    const app = await open();
    const write = window.localStorage.setItem;
    let full = true;
    window.localStorage.setItem = (key: string, value: string) => {
      if (full && key === 'rtt_mixed_tourney_save_v1') throw new DOMException('full', 'QuotaExceededError');
      write(key, value);
    };
    await app.press('이 팀으로 출전');
    expect(loadTourneyRun()).toBeNull();
    expect(app.text()).toContain(notice);
    full = false;
    await app.press('경기 준비');
    expect(app.text()).toContain(notice);
    await app.press('경기 스킵');
    expect(loadTourneyRun()?.matches.length).toBeGreaterThan(0);
    expect(app.text()).not.toContain(notice);
  });

  it('counts nothing for a run that is replaced before its first match', async () => {
    storeTourneyRun(play(freeSetup, 'untouched', 0));
    storeTourneyDraft(draftOf(freeSetup, 16));
    const app = await open();
    await app.press('이 팀으로 출전');
    expect(loadLegacyState().mastery?.facts.cup.recordedRunIds ?? []).toEqual([]);
  });

  it('is thrown away by [나가기] and [처음부터], each after a second tap', async () => {
    for (const [first, second] of [
      ['나가기', '뽑은 팀 버리고 나가기'],
      ['처음부터', '뽑은 팀 버리기'],
    ]) {
      storeTourneyDraft(draftOf(freeSetup, 5));
      const app = await open();
      await app.press(first);
      expect(tab.has(DRAFT_KEY), first).toBe(true);
      await app.press(second);
      expect(tab.has(DRAFT_KEY), first).toBe(false);
    }
  });

  it('waits behind a shared link: the same draw goes on with it, another draw gives it up', async () => {
    for (const code of ['century_mix-arena1', 'iron_wall-other1']) {
      storeTourneyDraft(draftOf(freeSetup, 5));
      Object.assign(window.location, { search: `?cup=${code}` });
      const app = await open();
      expect(app.byId('tourney-draw-code')).toBe(code);
      await app.press('이 대진으로 시작');
      const same = code === 'century_mix-arena1';
      expect(tab.has(DRAFT_KEY), code).toBe(same);
      await app.press('16명 뽑기');
      expect(app.text().includes('드래프트 5/16'), code).toBe(same);
    }
  });

  it('is read only when every part of it still makes sense', () => {
    storeTourneyDraft(draftOf(freeSetup, 4));
    const good = JSON.parse(tab.get(DRAFT_KEY)!);
    const readBack = (value: unknown) => {
      tab.set(DRAFT_KEY, typeof value === 'string' ? value : JSON.stringify(value));
      return loadTourneyDraft();
    };
    expect(readBack(good)?.setup).toEqual(freeSetup);
    for (const bad of [
      '',
      '{',
      'null',
      '[]',
      { ...good, team: null },
      { team: good.team },
      { ...good, setup: { ...freeSetup, themeId: 'nope' } },
      { ...good, setup: { ...freeSetup, seed: '../x' } },
      { ...good, team: { ...good.team, formation: '9-9-9' } },
      { ...good, team: { ...good.team, starters: ['ghost', ...good.team.starters.slice(1)] } },
      { ...good, team: { ...good.team, starters: [good.team.starters[1], ...good.team.starters.slice(1)] } },
      { ...good, team: { ...good.team, starters: [{ id: 'gen-x', name: '가상' }, ...good.team.starters.slice(1)] } },
      { ...good, team: { ...good.team, bench: [] } },
      { ...good, team: { ...good.team, leaguePool: ['nope'] } },
    ]) {
      expect(readBack(bad), JSON.stringify(bad)).toBeNull();
    }
    // a week that is not the draw's own week is not believed
    expect(readBack({ ...good, setup: { ...freeSetup, weekKey: WEEK } })?.setup.weekKey).toBeNull();
    vi.stubGlobal('window', {});
    expect(loadTourneyDraft()).toBeNull();
  });
});
