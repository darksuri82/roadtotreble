import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileCustomizerModal } from '../components/common/ProfileCustomizerModal';
import { MasteryCodexView } from '../components/legacy/MasteryCodexView';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { MASTERY_DEFINITIONS } from '../data/masteryCodex';
import { loadStoryScenarioBundle } from '../data/story/storyRegistry';
import { createClubBusinessState } from '../engine/clubBusinessEngine';
import { LEGACY_STORAGE_KEY, loadLegacyState, saveMasteryState } from '../engine/legacyEngine';
import { advanceMastery, applyCupRunToFacts, type MasteryCupRun } from '../engine/masteryEngine';
import { createEmptyMasteryState, MASTERY_BACKUP_KEY } from '../engine/masteryState';
import { MIXED_TOURNEY_SAVE_KEY } from '../engine/mixedTournamentSave';
import { STORY_ACTIVE_SAVE_KEY } from '../engine/storyModeEngine';
import { createInitialState, gameReducer, GameProvider, useGame } from '../store/GameContext';
import { collectSaveExport, GAME_STORAGE_KEY, LAST_ACTIVE_SLOT_KEY } from '../store/saveRecovery';
import type { SponsorDeal } from '../types/clubBusiness';
import { DEFAULT_MANAGER_AVATAR, type GameState, type ManagerAvatarConfig } from '../types/game';
import { loadActiveUserProfile, saveActiveUserProfile } from '../utils/clubPresets';

/** Just enough of a document for react-dom to mount the real provider and the codex. */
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

let store: Map<string, string>;
let full: boolean;
/** only the codex and its backup are refused */
let codexFull: boolean;
let unmount: (() => Promise<void>) | null = null;

beforeEach(() => {
  store = new Map();
  full = false;
  codexFull = false;
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full || (codexFull && (k === LEGACY_STORAGE_KEY || k === MASTERY_BACKUP_KEY))) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
  };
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
    localStorage,
    location: { search: '', href: 'http://localhost/', pathname: '/', hash: '', origin: 'http://localhost' },
    history: { replaceState: () => undefined, state: null },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    scrollTo: () => undefined,
    HTMLIFrameElement: class {},
  };
  Object.assign(document, { defaultView: window });
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('localStorage', localStorage);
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
async function mount(first: ReactNode = null) {
  let game: Game | null = null;
  const Probe = ({ children }: { children?: ReactNode }) => {
    game = useGame();
    return children;
  };
  const container = (document as unknown as { createElement: (n: string) => FakeNode }).createElement('DIV');
  const root = createRoot(container as unknown as Element);
  const show = (node: ReactNode) => settle(() => root.render(createElement(GameProvider, null, createElement(Probe, null, node))));
  await show(first);
  unmount = () => settle(() => root.unmount());
  const press = (label: string) => {
    const button = container
      .all()
      .find((n) => n.nodeName.toUpperCase() === 'BUTTON' && (n.attributes.get('aria-label') ?? n.textContent.trim()) === label);
    if (!button) throw new Error(`no button ${label}`);
    const key = Object.keys(button).find((k) => k.startsWith('__reactProps$'))!;
    return settle((button as unknown as Record<string, { onClick: () => void }>)[key].onClick);
  };
  return { game: () => game!, show, press };
}

const NOW = '2026-12-24T00:00:00.000Z';
const everything = () => ({
  ...createEmptyMasteryState(),
  backfilled: true,
  unlockedAt: Object.fromEntries(MASTERY_DEFINITIONS.map((m) => [m.id, NOW])),
});
const wonFinal: MasteryCupRun = {
  runId: 'r1',
  themeId: 'century_mix',
  weekKey: null,
  shared: false,
  champion: true,
  finalDrama: true,
  legendsBeaten: [],
};

describe('v14.0.0 the codex in the running game', () => {
  it('a finished tournament puts its new masteries into the notice queue, once', async () => {
    const app = await mount();
    let added: string[] = [];
    await settle(() => void (added = app.game().recordMixedTourneyRun(wonFinal)));
    expect(added).toEqual(['cup_first_title', 'cup_final_drama']);
    expect(app.game().masteryUnlocks).toEqual(added);
    await settle(() => void (added = app.game().recordMixedTourneyRun(wonFinal)));
    expect(added).toEqual([]);
    expect(app.game().masteryUnlocks).toEqual(['cup_first_title', 'cup_final_drama']);
    // the tournament screens take away the ones they have shown
    await settle(() => app.game().dismissMasteryToast('cup_first_title'));
    expect(app.game().masteryUnlocks).toEqual(['cup_final_drama']);
  });

  it('a run another tab has counted reaches this screen too', async () => {
    const app = await mount();
    const mastery = loadLegacyState().mastery!;
    saveMasteryState(advanceMastery(mastery, applyCupRunToFacts(mastery.facts, wonFinal), NOW).next);
    expect(app.game().legacyState.mastery?.unlockedAt.cup_first_title).toBeUndefined();
    await settle(() => void app.game().recordMixedTourneyRun(wonFinal));
    expect(app.game().legacyState.mastery?.unlockedAt.cup_first_title).toBe(NOW);
    expect(app.game().legacyState.mastery?.facts.cup.titles).toBe(1);
    expect(app.game().masteryUnlocks).toEqual([]);
  });

  it('a full device keeps every look on screen, says so, and stores them all once there is room', async () => {
    saveMasteryState(everything());
    const app = await mount();
    full = true;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'champions_gold_gallery' }));
    expect(app.game().saveFailed).toBe(true);
    await settle(() => app.game().equipMastery({ kind: 'mow', id: 'rings_arena' }));
    const both = { mow: 'rings_arena', cabinet: 'champions_gold_gallery', hiddenRelics: [] };
    expect(app.game().legacyState.mastery?.equipped).toEqual(both);
    expect(loadLegacyState().mastery?.equipped.cabinet).toBe('mahogany');
    full = false;
    await settle(() => app.game().equipMastery({ kind: 'relic', id: 'first_boots', shown: false }));
    expect(loadLegacyState().mastery?.equipped).toEqual({ ...both, hiddenRelics: ['first_boots'] });
    // stored again, so the looks another tab picks next are the ones this tab goes on from
    const other = loadLegacyState().mastery!;
    saveMasteryState({ ...other, equipped: { ...other.equipped, mow: null } });
    await settle(() => app.game().equipMastery({ kind: 'relic', id: 'first_boots', shown: true }));
    expect(loadLegacyState().mastery?.equipped).toEqual({ ...both, mow: null });
  });

  it('a career that is stored does not take back the notice of a codex that is not', async () => {
    saveMasteryState(everything());
    const app = await mount();
    await settle(() => app.game().startNewCareer());
    const shape = async (id: '4-4-2' | '4-3-3' | '3-5-2') => {
      const before = store.get(GAME_STORAGE_KEY);
      await settle(() => app.game().changeFormation(id));
      await settle();
      return store.get(GAME_STORAGE_KEY) !== before;
    };
    codexFull = true;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'champions_gold_gallery' }));
    expect(app.game().saveFailed).toBe(true);
    expect(await shape('4-4-2')).toBe(true);
    expect(app.game().saveFailed).toBe(true);
    // closed by hand it stays closed
    await settle(() => app.game().dismissSaveFailed());
    expect(await shape('4-3-3')).toBe(true);
    expect(app.game().saveFailed).toBe(false);
    // and a notice of the career alone goes away as before
    codexFull = false;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'royal_navy_brass' }));
    full = true;
    expect(await shape('4-4-2')).toBe(false);
    expect(app.game().saveFailed).toBe(true);
    full = false;
    expect(await shape('3-5-2')).toBe(true);
    expect(app.game().saveFailed).toBe(false);
  });

  it('a codex that is stored again takes back its own notice, not the one of a career', async () => {
    saveMasteryState(everything());
    const app = await mount();
    await settle(() => app.game().startNewCareer());
    await settle();
    codexFull = true;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'champions_gold_gallery' }));
    expect(app.game().saveFailed).toBe(true);
    codexFull = false;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'royal_navy_brass' }));
    expect(app.game().saveFailed).toBe(false);
    full = true;
    await settle(() => app.game().changeFormation('3-5-2'));
    await settle();
    expect(app.game().saveFailed).toBe(true);
    full = false;
    await settle(() => app.game().equipMastery({ kind: 'cabinet', id: 'champions_gold_gallery' }));
    expect(app.game().saveFailed).toBe(true);
    // the career itself, stored again, closes it
    await settle(() => app.game().changeFormation('4-3-3'));
    await settle();
    expect(app.game().saveFailed).toBe(false);
  });

  it('the save file holds the codex and the tournament too', () => {
    const keys = [GAME_STORAGE_KEY, STORY_ACTIVE_SAVE_KEY, LEGACY_STORAGE_KEY, MASTERY_BACKUP_KEY, MIXED_TOURNEY_SAVE_KEY];
    for (const key of keys) store.set(key, `"${key}"`);
    store.set('rtt_active_user_profile_v1', '{}');
    expect(collectSaveExport()).toEqual(Object.fromEntries(keys.map((key) => [key, `"${key}"`])));
  });

  // a career left in the middle of a match is read as it lies: loading it would play that match out
  it.each([false, true])('old career records open quietly even when the first start goes into a story (mid-match: %s)', async (midMatch) => {
    let career = gameReducer(createInitialState(), { type: 'START_NEW_CAREER' });
    career = gameReducer(career, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
    career = gameReducer(career, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
    career = gameReducer(career, { type: 'CONFIRM_MANAGER_TRAIT' });
    career = gameReducer(career, { type: 'AUTO_COMPLETE_DRAFT' });
    career = gameReducer(career, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    const met = Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, status: 'met' }) as SponsorDeal);
    career = {
      ...career,
      clubTier: 'small',
      season: {
        ...career.season!,
        clubBusiness: { ...createClubBusinessState({ tier: 'small', seasonNumber: 1 }), pastDeals: met },
      },
    } satisfies GameState;
    if (midMatch) career = gameReducer(career, { type: 'START_LIVE_MATCH' });
    expect(Boolean(career.season!.liveHalftime)).toBe(midMatch);
    const bundle = await loadStoryScenarioBundle('0708_manutd');
    let story = gameReducer(createInitialState(), { type: 'ENTER_STORY_SETUP', payload: { bundle } });
    story = gameReducer(story, { type: 'START_STORY_SEASON', payload: { bundle } });
    store.set(GAME_STORAGE_KEY, JSON.stringify(career));
    store.set(STORY_ACTIVE_SAVE_KEY, JSON.stringify(story));
    store.set(LAST_ACTIVE_SLOT_KEY, 'story');

    const app = await mount();
    expect(app.game().state.storyMode).toBeTruthy();
    expect(app.game().legacyState.mastery?.backfilled).toBe(true);
    expect(Object.keys(app.game().legacyState.mastery!.unlockedAt)).toEqual(['sponsor_goals']);
    expect(store.get(GAME_STORAGE_KEY)).toBe(JSON.stringify(career));
    await settle(() => void app.game().resumeCareerSave());
    expect(app.game().state.storyMode).toBeFalsy();
    expect(app.game().masteryUnlocks).toEqual([]);
  });
});

describe('v14.0.0 taking a reward outfit off', () => {
  const wearing = (avatar: Partial<ManagerAvatarConfig>) =>
    saveActiveUserProfile({ clubProfile: {}, managerName: '한감독', managerAvatar: { ...DEFAULT_MANAGER_AVATAR, ...avatar } });
  const worn = () => loadActiveUserProfile().managerAvatar.outfit;
  const codex = () => createElement(MasteryCodexView);

  it('brings back what was worn before, after another tab of the window, a closed window or a reload', async () => {
    saveMasteryState(everything());
    wearing({ outfit: 'tuxedo' });
    let app = await mount(codex());
    await app.press('챔피언 트렌치 장착');
    expect(worn()).toBe('champ_trench');
    await app.show(null);
    await app.show(codex());
    await app.press('챔피언 트렌치 해제');
    expect(worn()).toBe('tuxedo');

    // one reward over another still leads back to the ordinary outfit
    await app.press('챔피언 트렌치 장착');
    await app.press('머플러 코트 장착');
    await unmount?.();
    app = await mount(codex());
    expect(worn()).toBe('heritage_scarf_coat');
    await app.press('머플러 코트 해제');
    expect(worn()).toBe('tuxedo');
  });

  it('counts a reward outfit put on in the customizer, and falls back to the plain one', async () => {
    saveMasteryState(everything());
    wearing({ outfit: 'team_polo' });
    const customizer = createElement(ProfileCustomizerModal, {
      initialNickname: '한감독',
      initialAvatar: { ...DEFAULT_MANAGER_AVATAR, outfit: 'team_polo' },
      initialClubProfile: createInitialState().userClub,
      onApply: ({ avatar }) => wearing(avatar),
      onClose: () => undefined,
    });
    let app = await mount(customizer);
    await app.press('골드 라펠 수트');
    await app.press('저장 · 적용');
    expect(worn()).toBe('gold_lapel_suit');
    await unmount?.();
    app = await mount(codex());
    await app.press('골드 라펠 수트 해제');
    expect(worn()).toBe('team_polo');

    await unmount?.();
    wearing({ gender: 'female', hairStyle: 'bob', outfit: 'female_champ_trench' });
    store.delete('rtt_outfit_before_reward_v1');
    app = await mount(codex());
    await app.press('챔피언 트렌치 해제');
    expect(worn()).toBe('female_blazer');
  });
});
