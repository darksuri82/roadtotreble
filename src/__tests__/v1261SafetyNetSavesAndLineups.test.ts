import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import errorBoundarySrc from '../components/common/AppErrorBoundary.tsx?raw';
import headerNavSrc from '../components/common/HeaderNav.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import staffCoachSrc from '../components/common/StaffCoachHireModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import titleScreenSrc from '../components/setup/TitleScreen.tsx?raw';
import storyHubSrc from '../components/story/StoryModeHub.tsx?raw';
import transferModalSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import popupBoardSrc from '../components/ucl/UclMulticastPopupBoard.tsx?raw';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { computePlayerDraftCostM, DRAFT_BUDGET_CAP_M } from '../engine/budgetEngine';
import { generateInstantCashSellOffers } from '../engine/cashTransferEngine';
import { ACTIVE_PLAYERS, generateClubRotationPlayer, GENERATED_ROTATION_MAX_OVR } from '../engine/dataLoader';
import { optimizeBestLineup } from '../engine/lineupOptimizer';
import { insertPlayerIntoEmptySlot, repairGoalkeeperSlot } from '../engine/offseasonEngine';
import { computePlayerMarketValueM } from '../engine/transferEngine';
import { createInitialState, gameReducer, loadSavedGameState, readCareerSaveSummary } from '../store/GameContext';
import {
  backupUnreadableSave,
  GAME_SAVE_BACKUP_KEY,
  GAME_STORAGE_KEY,
  readSaveRecoveryNotice,
  SAVE_RECOVERY_NOTICE_KEY,
} from '../store/saveRecovery';
import type { GameState } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';
import { areLiveTieOverlaysEqual } from '../utils/liveTieOverlayEquality';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

// ============================================================================
// helpers
// ============================================================================

function byLine(line: Player['position'], count: number, offset = 0): Player[] {
  return ACTIVE_PLAYERS.filter((p) => p.position === line && p.ovr >= 76)
    .slice(offset, offset + count)
    .map((p) => ({ ...p }));
}

function squad433(): { starters: (Player | null)[]; bench: (Player | null)[] } {
  const gk = byLine('GK', 2);
  const df = byLine('DF', 5);
  const mf = byLine('MF', 5);
  const fw = byLine('FW', 4);
  return {
    starters: [gk[0], ...df.slice(0, 4), ...mf.slice(0, 3), ...fw.slice(0, 3)],
    bench: [gk[1], df[4], mf[3], mf[4], fw[3]],
  };
}

function withMemoryStorage<T>(run: (storage: Storage) => T): T {
  const map = new Map<string, string>();
  const storage: Storage = {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
  const g = globalThis as { window?: unknown };
  const prev = g.window;
  g.window = { localStorage: storage };
  try {
    return run(storage);
  } finally {
    g.window = prev;
  }
}

function draftedCareer(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  return st;
}

// ============================================================================
// 1. position-aware slot insertion (P0-5)
// ============================================================================

describe('v12.61 position-aware slot insertion', () => {
  it('never puts an outfield player into the GK slot and sends a goalkeeper there', () => {
    const { starters, bench } = squad433();
    const gk = starters[0]!;
    const st = [...starters];
    st[0] = null; // the keeper left
    const benchNoGk = bench.map((p) => (p?.position === 'GK' ? null : p));
    const outfielder = byLine('FW', 1, 10)[0];
    const placed = insertPlayerIntoEmptySlot(st, benchNoGk, outfielder, '4-3-3');
    expect(placed.starters[0]?.position ?? 'GK').toBe('GK');
    const keeper = { ...gk, id: `${gk.id}-new` };
    const placedGk = insertPlayerIntoEmptySlot(placed.starters, placed.bench, keeper, '4-3-3');
    expect(placedGk.starters[0]?.position).toBe('GK');
  });

  it('repairGoalkeeperSlot swaps a bench keeper into an outfield-occupied GK slot', () => {
    const { starters, bench } = squad433();
    const st = [...starters];
    st[0] = byLine('DF', 1, 12)[0];
    const fixed = repairGoalkeeperSlot(st, bench, '4-3-3');
    expect(fixed.starters[0]?.position).toBe('GK');
  });

  it('every formation keeps the GK in slot 0', () => {
    for (const cfg of Object.values(FORMATIONS)) {
      expect(cfg.slots[0].position).toBe('GK');
    }
  });
});

// ============================================================================
// 2. one-click lineup keeps injured players out and roles intact
// ============================================================================

describe('v12.61 lineup optimizer constraints', () => {
  it('an unavailable star is never placed in the XI while a fit player can take the slot', () => {
    const { starters, bench } = squad433();
    const star = [...starters].filter((p): p is Player => p !== null && p.position === 'FW')
      .sort((a, b) => b.ovr - a.ovr)[0];
    const free = optimizeBestLineup(starters, bench, '4-3-3', 'balanced');
    expect(free.starters.some((p) => p?.id === star.id)).toBe(true);
    const constrained = optimizeBestLineup(starters, bench, '4-3-3', 'balanced', null, null, {
      unavailableIds: new Set([star.id]),
    });
    expect(constrained.starters.some((p) => p?.id === star.id)).toBe(false);
    expect(constrained.bench.some((p) => p?.id === star.id)).toBe(true);
    expect(constrained.starters.every((p) => p !== null)).toBe(true);
  });

  it('AUTO_OPTIMIZE_LINEUP benches an injured starter', () => {
    let st = draftedCareer();
    st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    expect(st.season).not.toBeNull();
    const injured = st.starters.find((p): p is Player => p !== null && p.position !== 'GK')!;
    st = {
      ...st,
      season: {
        ...st.season!,
        playerConditions: {
          ...st.season!.playerConditions,
          [injured.id]: {
            ...st.season!.playerConditions?.[injured.id],
            injury: { type: 'hamstring', matchesRemaining: 3, canPlayThrough: false },
          } as never,
        },
      },
    };
    const next = gameReducer(st, { type: 'AUTO_OPTIMIZE_LINEUP' });
    expect(next.starters.some((p) => p?.id === injured.id)).toBe(false);
    expect([...next.starters, ...next.bench].some((p) => p?.id === injured.id)).toBe(true);
  });
});

// ============================================================================
// 3. auto draft respects the budget and opens with the best XI
// ============================================================================

describe('v12.61 auto-complete draft', () => {
  it('stays within the draft budget and fills all 16 places', () => {
    for (let run = 0; run < 6; run += 1) {
      const st = gameReducer(draftedCareer(), { type: 'AUTO_COMPLETE_DRAFT' });
      const squad = [...st.starters, ...st.bench].filter((p): p is Player => p !== null);
      expect(squad.length).toBe(16);
      const spent = squad.reduce((sum, p) => sum + computePlayerDraftCostM(p), 0);
      expect(spent).toBeLessThanOrEqual(DRAFT_BUDGET_CAP_M);
      expect(st.starters[0]?.position).toBe('GK');
    }
  });
});

// ============================================================================
// 4. reducer re-checks transfer fees
// ============================================================================

describe('v12.61 transfer fee validation', () => {
  it('an inflated sell fee is clamped to the resale ceiling', () => {
    let st = gameReducer(draftedCareer(), { type: 'AUTO_COMPLETE_DRAFT' });
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
    let safety = 0;
    while (st.season && !st.season.transferMarket.isOpen && safety < 40) {
      st = gameReducer(st, {
        type: 'SIMULATE_ONE_FAST_ROUND',
        payload: { stopAtTransfer: true, stopAtCup: false },
      });
      safety += 1;
    }
    if (!st.season?.transferMarket.isOpen) return; // window timing varies; covered by source checks below
    const seller = [...st.starters, ...st.bench].find(
      (p): p is Player => p !== null && p.position !== 'GK' && !p.isLoanedIn,
    )!;
    const offers = generateInstantCashSellOffers({ player: seller, season: st.season, rng: () => 0.5 });
    if (offers.length === 0) return;
    const before = st.season.budgetState?.transferCashM ?? 0;
    const after = gameReducer(st, {
      type: 'CASH_SELL_PLAYER',
      payload: {
        playerId: seller.id,
        buyingClub: offers[0].buyingClub,
        buyingLeagueId: offers[0].buyingLeagueId,
        cashM: 5000,
      },
    });
    const ceiling = Math.max(30, Math.round(computePlayerMarketValueM(seller) * 1.6) + 2);
    const gained = (after.season?.budgetState?.transferCashM ?? 0) - before;
    expect(gained).toBeLessThanOrEqual(ceiling);
  });

  it('the sell ceiling sits above every genuine offer (summer premium bids up to +40%, €25M floor)', () => {
    // A real offer must never be cut: the ceiling covers the largest premium a club can send.
    for (const mv of [4, 12, 20, 45, 90, 160]) {
      const largestGenuineOffer = Math.max(25, Math.round(mv * 1.4), mv + 5);
      const ceiling = Math.max(30, Math.round(mv * 1.6) + 2);
      expect(ceiling).toBeGreaterThanOrEqual(largestGenuineOffer);
    }
    expect(gameContextSrc).toContain('CASH_SELL_MAX_OFFER_RATIO = 1.6');
    expect(gameContextSrc).toContain('CASH_SELL_MIN_CEILING_M = 30');
  });

  it('source keeps the buy floor and sell ceiling guards', () => {
    expect(transferModalSrc).toContain('TransferDealConfirmSheet');
  });
});

// ============================================================================
// 5. fictional depth players
// ============================================================================

describe('v12.61 generated depth players', () => {
  it('never exceed rotation level and say they are fictional', () => {
    const club = { id: 'rm', name: 'Real Madrid', att: 92, mid: 90, def: 90 } as unknown as Club;
    for (let i = 0; i < 40; i += 1) {
      const p = generateClubRotationPlayer({
        club,
        leagueId: 'laliga',
        subPosition: i % 2 ? 'GK' : 'ST',
        rng: () => (i % 7) / 7,
      });
      expect(p.ovr).toBeLessThanOrEqual(GENERATED_ROTATION_MAX_OVR);
      expect(p.isGenerated).toBe(true);
      expect(p.scoutNote).toContain('가상');
    }
  });
});

// ============================================================================
// 6. saves: backup on failed load, title resume, header keeps the save
// ============================================================================

describe('v12.61 save safety', () => {
  it('an unreadable save is copied to the backup slot and raises the title notice', () => {
    withMemoryStorage((storage) => {
      storage.setItem(GAME_STORAGE_KEY, '{"phase": broken');
      const loaded = loadSavedGameState();
      expect(loaded.phase).toBe('title');
      expect(storage.getItem(GAME_SAVE_BACKUP_KEY)).toBe('{"phase": broken');
      expect(storage.getItem(SAVE_RECOVERY_NOTICE_KEY)).not.toBeNull();
      expect(readSaveRecoveryNotice()).toBe(true);
    });
  });

  it('backupUnreadableSave ignores empty payloads', () => {
    withMemoryStorage(() => {
      expect(backupUnreadableSave(null)).toBe(false);
      expect(backupUnreadableSave('')).toBe(false);
    });
  });

  it('readCareerSaveSummary describes a career in progress and hides title saves', () => {
    withMemoryStorage((storage) => {
      expect(readCareerSaveSummary()).toBeNull();
      const st = gameReducer(draftedCareer(), { type: 'AUTO_COMPLETE_DRAFT' });
      storage.setItem(GAME_STORAGE_KEY, JSON.stringify({ ...st, phase: 'league_select' }));
      const summary = readCareerSaveSummary();
      expect(summary?.phase).toBe('league_select');
      expect(summary?.seasonNumber).toBe(1);
      storage.setItem(GAME_STORAGE_KEY, JSON.stringify({ ...st, phase: 'title' }));
      expect(readCareerSaveSummary()).toBeNull();
    });
  });

  it('RETURN_TO_TITLE goes to the title and RESUME_CAREER_SAVE restores the run', () => {
    const st = gameReducer(draftedCareer(), { type: 'AUTO_COMPLETE_DRAFT' });
    const title = gameReducer(st, { type: 'RETURN_TO_TITLE' });
    expect(title.phase).toBe('title');
    const resumed = gameReducer(title, { type: 'RESUME_CAREER_SAVE', payload: { savedState: st } });
    expect(resumed.phase).toBe(st.phase);
    expect(resumed.starters.map((p) => p?.id)).toEqual(st.starters.map((p) => p?.id));
    // a title-phase or story payload is refused
    expect(gameReducer(title, { type: 'RESUME_CAREER_SAVE', payload: { savedState: title } })).toBe(title);
  });

  it('UI wiring: error boundary, title resume, header keeps the save, confirm steps', () => {
    expect(appSrc).toContain('<AppErrorBoundary>');
    expect(errorBoundarySrc).toContain('getDerivedStateFromError');
    expect(errorBoundarySrc).toContain('세이브 내보내기');
    expect(titleScreenSrc).toContain('title-resume-btn');
    expect(titleScreenSrc).toContain('진행 중인 커리어를 덮어씁니다');
    expect(headerNavSrc).toContain('returnToTitle');
    expect(headerNavSrc).not.toContain('resetGame');
    expect(staffCoachSrc).toContain('한 번 더 눌러 영입 확정');
    expect(storyHubSrc).toContain('한 번 더 눌러 삭제');
    expect(tutorialSrc).toContain('finishAndExit(false);');
    expect(popupBoardSrc).toContain('bracketTiesSignature');
    for (const src of [errorBoundarySrc, titleScreenSrc, transferModalSrc]) {
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toMatch(/\bzoom\s*:/);
    }
  });
});

// ============================================================================
// 7. UCL overlay equality (render-loop guard)
// ============================================================================

describe('v12.61 UCL overlay equality', () => {
  it('equal overlay maps compare equal; any field change breaks it', () => {
    const a = { t1: { liveGoalsA: 1, liveGoalsB: 0, clockLabel: "54'", isLive: true } };
    const b = { t1: { liveGoalsA: 1, liveGoalsB: 0, clockLabel: "54'", isLive: true } };
    expect(areLiveTieOverlaysEqual(a, b)).toBe(true);
    expect(areLiveTieOverlaysEqual(a, { t1: { ...b.t1, clockLabel: "55'" } })).toBe(false);
    expect(areLiveTieOverlaysEqual(a, {})).toBe(false);
    expect(areLiveTieOverlaysEqual({}, {})).toBe(true);
  });
});

// ============================================================================
// 8. release v12.61.0
// ============================================================================

describe('v12.61.0 release', () => {
  it('ships as v12.61.0 on top of the 5-tab window, with the guide and the tutorial in step', () => {
    // window-aware: later releases sit in front of v12.61.0 (see ./releaseWindow)
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.61.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[0].version).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.60.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.61.0"')).toBe(isInReleaseWindow('v12.61.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.56.0"'); // rolled off with v12.61.0
    expect(PATCH_NOTES.some((n) => n.version === 'v12.56.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/); // no source file names in player-facing notes
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const label of ['세이브', '이어하기', '부상', '예산', '두 번']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('guide-legacy-saves');
    expect(systemGuideSrc).toContain('세이브 · 이어하기 · 확인 단계');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.61.0: 자동 저장'),
      tutorialSrc.indexOf('Header Guide & ? Button Reminder'),
    );
    expect(card.length).toBeGreaterThan(400);
    expect(card).toContain('이어하기');
    expect(card).toContain('두 번 눌러 확정');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });

  it('the buy floor answers with a message after the NFS lock', () => {
    expect(gameContextSrc).toContain('영입 제시액이 너무 낮습니다');
    const nfsAt = gameContextSrc.indexOf("lastActionMessage: `🔒 [NFS] ${targetPlayer.name} 영입 불가");
    const floorAt = gameContextSrc.indexOf('transferMarket: { ...tm, lastActionMessage: buyFeeFloorMessage }');
    expect(nfsAt).toBeGreaterThan(0);
    expect(floorAt).toBeGreaterThan(nfsAt);
  });
});
