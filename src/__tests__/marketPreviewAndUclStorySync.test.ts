import { describe, expect, it } from 'vitest';
import freeAgentModalSrc from '../components/common/FreeAgentMarketModal.tsx?raw';
import seasonDashSrc from '../components/league/SeasonDashboard.tsx?raw';
import summarySrc from '../components/league/SeasonSummary.tsx?raw';
import squadModalSrc from '../components/league/SquadManagerModal.tsx?raw';
import widgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import transferModalSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import uclDashSrc from '../components/ucl/UclDashboard.tsx?raw';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import {
  loadStoryScenarioBundle,
  STORY_SCENARIOS,
} from '../data/story/storyRegistry';
import {
  ALWAYS_FA_MIN_LISTINGS,
  getAlwaysFaMarketListings,
  MAX_ALWAYS_FA_SIGNINGS_PER_SEASON,
} from '../engine/alwaysFaMarketEngine';
import {
  calculateChemistry,
  calculateTeamRatings,
} from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  createQuickChemEvaluator,
  pickDefaultPreviewSlot,
  simulateTransferSquadPreview,
} from '../engine/marketPreviewEngine';
import { round1 } from '../utils/numberFormat';
import { assertGlobalRosterIntegrity } from '../engine/rosterIntegrity';
import { STORY_ACTIVE_SAVE_KEY } from '../engine/storyModeEngine';
import {
  ACADEMY_MAX_SLOTS,
  ACADEMY_MAX_OPENING_OVR,
  ACADEMY_MIN_OPENING_OVR,
} from '../engine/youthAcademyEngine';
import {
  createInitialState,
  gameReducer,
  loadSavedGameState,
  loadSavedStoryGameState,
} from '../store/GameContext';
import contextSrc from '../store/GameContext.tsx?raw';
import type { GameState } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';

function buildDraftedCareerState(leagueId: LeagueId = 'epl'): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, {
    type: 'SELECT_MANAGER_TRAIT',
    payload: { traitId: MANAGER_TRAIT_LIST[0].id },
  });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId } });
  return st;
}

function forceLeagueFinishedTop4(state: GameState): GameState {
  const s = state.season!;
  const sortedStandings = [...s.standings].sort((a, b) => {
    if (a.teamId === 'user-club') return -1;
    if (b.teamId === 'user-club') return 1;
    return b.points - a.points;
  });
  return {
    ...state,
    phase: 'season_end',
    season: {
      ...s,
      currentRound: s.totalRounds,
      standings: sortedStandings,
    },
  };
}

function pickReleasableOutfieldPlayer(state: GameState): Player {
  const squad = [...state.starters, ...state.bench].filter(
    (p): p is Player => p !== null,
  );
  const gkCount = squad.filter((p) => p.position === 'GK').length;
  const candidate =
    [...state.bench]
      .filter((p): p is Player => p !== null)
      .find((p) => p.position !== 'GK' || gkCount > 1) ??
    squad.find((p) => p.position !== 'GK');
  if (!candidate) {
    throw new Error('No releasable outfield player found in user squad');
  }
  return candidate;
}

describe('v12.3.0: Market Squad/Chem Live Preview & UCL/Story Full Sync', () => {
  it('1) simulateTransferSquadPreview & createQuickChemEvaluator accurately compute OVR/chem/synergy deltas without mutating userSquad', () => {
    const st = buildDraftedCareerState('epl');
    const season = st.season!;
    const formation = st.formation;
    const tactic = season.defaultTactic;
    const managerTraitId = st.manager.traitId;
    const managerOvr = 84;
    const staffCoachId = season.staffCoach?.hiredCoachId ?? null;
    const adaptationMatches = season.playerAdaptationMatches ?? null;

    // Deep-freeze snapshot of starters, bench, and a high-OVR external candidate
    const startersBeforeJson = JSON.stringify(st.starters);
    const benchBeforeJson = JSON.stringify(st.bench);
    const ownedIds = new Set(
      [...st.starters, ...st.bench]
        .filter((p): p is Player => p !== null)
        .map((p) => p.id),
    );
    const candidates = [
      ACTIVE_PLAYERS.find((p) => !ownedIds.has(p.id) && p.position === 'FW' && p.ovr >= 88)!,
      ACTIVE_PLAYERS.find((p) => !ownedIds.has(p.id) && p.position === 'MF' && p.ovr >= 86)!,
      ACTIVE_PLAYERS.find((p) => !ownedIds.has(p.id) && p.position === 'DF' && p.ovr >= 85)!,
      ACTIVE_PLAYERS.find((p) => !ownedIds.has(p.id) && p.position === 'GK' && p.ovr >= 84)!,
    ];
    expect(candidates.every(Boolean)).toBe(true);

    const frozenStarters = Object.freeze([...st.starters]);
    const frozenBench = Object.freeze([...st.bench]);

    const quickEval = createQuickChemEvaluator({
      formation,
      starters: frozenStarters,
      tactic,
      managerTraitId,
      staffCoachId,
      ffpChemPenalty: 0,
      adaptationMatches,
    });

    for (const candidate of candidates) {
      const candidateJson = JSON.stringify(candidate);
      const preview = simulateTransferSquadPreview({
        candidate,
        formation,
        starters: frozenStarters,
        bench: frozenBench,
        tactic,
        managerTraitId,
        managerOvr,
        staffCoachId,
        ffpChemPenalty: 0,
        adaptationMatches,
      });

      // Exact match against independent chemistryEngine & ratings calculation
      const defaultSlot = pickDefaultPreviewSlot(candidate, formation, st.starters);
      expect(preview.targetSlot).toEqual(defaultSlot);

      const expectedNextStarters = [...st.starters];
      expectedNextStarters[defaultSlot.index] = candidate;

      const directBeforeChem = calculateChemistry(
        formation,
        st.starters,
        tactic,
        managerTraitId,
        managerOvr,
        { staffCoachId, ffpChemPenalty: 0, adaptationMatches },
      );
      const directAfterChem = calculateChemistry(
        formation,
        expectedNextStarters,
        tactic,
        managerTraitId,
        managerOvr,
        { staffCoachId, ffpChemPenalty: 0, adaptationMatches },
      );
      const directBeforeRatings = calculateTeamRatings(
        formation,
        st.starters,
        directBeforeChem.total,
        managerTraitId,
        directBeforeChem.slotSynergies,
        tactic,
        staffCoachId,
      );
      const directAfterRatings = calculateTeamRatings(
        formation,
        expectedNextStarters,
        directAfterChem.total,
        managerTraitId,
        directAfterChem.slotSynergies,
        tactic,
        staffCoachId,
      );

      expect(preview.chemBefore).toBe(directBeforeChem.total);
      expect(preview.chemAfter).toBe(directAfterChem.total);
      expect(preview.chemDelta).toBe(directAfterChem.total - directBeforeChem.total);
      expect(preview.ovrBefore).toBe(directBeforeRatings.ovr);
      expect(preview.ovrAfter).toBe(directAfterRatings.ovr);
      expect(preview.ovrDelta).toBe(
        directAfterRatings.ovr - directBeforeRatings.ovr,
      );
      expect(preview.attDelta).toBe(
        round1(directAfterRatings.effectiveAtt - directBeforeRatings.effectiveAtt),
      );
      expect(preview.midDelta).toBe(
        round1(directAfterRatings.effectiveMid - directBeforeRatings.effectiveMid),
      );
      expect(preview.defDelta).toBe(
        round1(directAfterRatings.effectiveDef - directBeforeRatings.effectiveDef),
      );
      expect(preview.startersAfter[defaultSlot.index].player?.id).toBe(candidate.id);
      expect(preview.startersAfter[defaultSlot.index].isCandidate).toBe(true);
      expect(Array.isArray(preview.linkDiffs)).toBe(true);
      expect(preview.linkDiffs.length).toBe(directAfterChem.links.length);
      for (const edge of preview.linkDiffs) {
        expect(Array.isArray(edge.addedLines)).toBe(true);
        expect(Array.isArray(edge.maintainedLines)).toBe(true);
        expect(Array.isArray(edge.removedLines)).toBe(true);
      }
      expect(preview.previewStarters[defaultSlot.index]?.id).toBe(candidate.id);

      // Fast incremental quick-evaluator must match exact full simulation 1:1
      const quickRes = quickEval(candidate);
      expect(quickRes.targetSlotIndex).toBe(defaultSlot.index);
      expect(quickRes.chemAfter).toBe(preview.chemAfter);
      expect(quickRes.chemDelta).toBe(preview.chemDelta);

      // Candidate object itself must remain untouched
      expect(JSON.stringify(candidate)).toBe(candidateJson);
    }

    // Switching target slot (custom starter slot & bench slot) works cleanly
    const fwCandidate = candidates[0];
    const altStarterIdx = 5;
    const altPreview = simulateTransferSquadPreview({
      candidate: fwCandidate,
      formation,
      starters: frozenStarters,
      bench: frozenBench,
      tactic,
      managerTraitId,
      managerOvr,
      staffCoachId,
      replaceSlot: { area: 'starter', index: altStarterIdx },
    });
    expect(altPreview.targetSlot).toEqual({ area: 'starter', index: altStarterIdx });
    expect(altPreview.replacedPlayer?.id).toBe(st.starters[altStarterIdx]?.id);
    expect(altPreview.startersAfter[altStarterIdx].player?.id).toBe(fwCandidate.id);

    const benchPreview = simulateTransferSquadPreview({
      candidate: fwCandidate,
      formation,
      starters: frozenStarters,
      bench: frozenBench,
      tactic,
      managerTraitId,
      managerOvr,
      staffCoachId,
      replaceSlot: { area: 'bench', index: 0 },
    });
    expect(benchPreview.targetSlot).toEqual({ area: 'bench', index: 0 });
    expect(benchPreview.chemDelta).toBe(0);
    expect(benchPreview.ovrDelta).toBe(0);
    expect(benchPreview.benchAfter[0].player?.id).toBe(fwCandidate.id);
    expect(benchPreview.benchAfter[0].isCandidate).toBe(true);

    // Original userSquad arrays & contents must be 100% unmutated
    expect(JSON.stringify(st.starters)).toBe(startersBeforeJson);
    expect(JSON.stringify(st.bench)).toBe(benchBeforeJson);
  });

  it('2) UCL special_transfer is completely removed across regular & Story modes while legacy saves safely migrate to main draw', async () => {
    // 2-A) Regular 36-team UCL goes straight to league_phase
    const regFinished = forceLeagueFinishedTop4(buildDraftedCareerState('epl'));
    const regUcl = gameReducer(regFinished, { type: 'ENTER_UCL_MODE' });
    expect(regUcl.phase).toBe('ucl');
    expect(regUcl.season!.ucl?.stage).toBe('league_phase');
    expect(regUcl.season!.transferMarket.isOpen).toBe(false);

    // Defensive check: if UCL already exists but somehow stuck in special_transfer, ENTER_UCL_MODE upgrades it
    const forcedStuckReg: GameState = {
      ...regUcl,
      phase: 'season_end',
      season: {
        ...regUcl.season!,
        ucl: { ...regUcl.season!.ucl!, stage: 'special_transfer' },
      },
    };
    const recoveredRegUcl = gameReducer(forcedStuckReg, { type: 'ENTER_UCL_MODE' });
    expect(recoveredRegUcl.phase).toBe('ucl');
    expect(recoveredRegUcl.season!.ucl?.stage).toBe('league_phase');

    // 2-B) All 7 Story Mode scenarios have allowUclTransferWindow=false & winter_1_only
    for (const sc of STORY_SCENARIOS) {
      expect(sc.allowUclTransferWindow).toBe(false);
      expect(sc.transferRule).toBe('winter_1_only');
    }

    // Story Mode direct-R16 UCL goes straight to r16 (never special_transfer)
    const manUtdBundle = await loadStoryScenarioBundle('0708_manutd');
    let storyBase = gameReducer(createInitialState(), {
      type: 'ENTER_STORY_SETUP',
      payload: { bundle: manUtdBundle },
    });
    storyBase = gameReducer(storyBase, {
      type: 'START_STORY_SEASON',
      payload: { bundle: manUtdBundle },
    });
    const storyUcl = gameReducer(forceLeagueFinishedTop4(storyBase), {
      type: 'ENTER_UCL_MODE',
    });
    expect(storyUcl.phase).toBe('ucl');
    expect(storyUcl.season!.ucl?.stage).toBe('r16');
    expect(storyUcl.season!.transferMarket.isOpen).toBe(false);

    // 2-C) Legacy save loaders safely migrate stuck special_transfer saves (both regular and Story)
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    const mockStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
      removeItem: (k: string) => storageMap.delete(k),
      clear: () => storageMap.clear(),
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: mockStorage },
    });
    try {
      // Regular legacy save stuck at special_transfer
      const legacyRegular = JSON.parse(JSON.stringify(regUcl)) as GameState;
      legacyRegular.season!.ucl!.stage = 'special_transfer';
      legacyRegular.season!.transferMarket.isOpen = true;
      legacyRegular.season!.transferMarket.isUclSpecial = true;
      storageMap.set('football_draft_game_state_v5', JSON.stringify(legacyRegular));

      const migratedRegular = loadSavedGameState();
      expect(migratedRegular.season!.ucl?.stage).toBe('league_phase');
      expect(migratedRegular.season!.transferMarket.isOpen).toBe(false);

      // Story legacy save stuck at special_transfer & missing academy/alwaysFaMarket
      const legacyStory = JSON.parse(JSON.stringify(storyUcl)) as GameState;
      legacyStory.season!.ucl!.stage = 'special_transfer';
      legacyStory.season!.ucl!.isDirectR16 = true;
      legacyStory.season!.transferMarket.isOpen = true;
      legacyStory.season!.transferMarket.isUclSpecial = true;
      delete legacyStory.season!.academyYouth;
      delete legacyStory.season!.alwaysFaMarket;
      storageMap.set(STORY_ACTIVE_SAVE_KEY, JSON.stringify(legacyStory));

      const migratedStory = loadSavedStoryGameState();
      expect(migratedStory).not.toBeNull();
      expect(migratedStory!.season!.ucl?.stage).toBe('r16');
      expect(migratedStory!.season!.transferMarket.isOpen).toBe(false);
      expect(migratedStory!.season!.academyYouth?.length).toBe(ACADEMY_MAX_SLOTS);
      expect(
        getAlwaysFaMarketListings(migratedStory!.season!).length,
      ).toBeGreaterThanOrEqual(ALWAYS_FA_MIN_LISTINGS);
      expect(assertGlobalRosterIntegrity(migratedStory!).ok).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }

    // 2-D) Static UI remnant check: zero special_transfer buttons/actions left in UCL/Season/Context
    expect(uclDashSrc).not.toContain('openUclSpecialTransfer');
    expect(uclDashSrc).not.toContain('skipUclSpecialTransfer');
    expect(uclDashSrc).not.toContain('특별 이적시장');
    expect(summarySrc).not.toContain('특별 이적시장');
    expect(contextSrc).not.toContain('OPEN_UCL_SPECIAL_TRANSFER');
    expect(contextSrc).not.toContain('SKIP_UCL_SPECIAL_TRANSFER');
  });

  it('3) UCL mode and Story Mode both provide 3 homegrown academy youth (anytime €0 call-up) & always-on FA signings with 0 roster duplicates', async () => {
    // 3-A) Regular UCL phase: Academy call-up + Always-FA signing work seamlessly
    const regFinished = forceLeagueFinishedTop4(buildDraftedCareerState('epl'));
    let regUcl = gameReducer(regFinished, { type: 'ENTER_UCL_MODE' });
    expect(regUcl.phase).toBe('ucl');
    expect(regUcl.season!.academyYouth?.length).toBe(ACADEMY_MAX_SLOTS);
    expect(assertGlobalRosterIntegrity(regUcl).ok).toBe(true);

    // Call up 1st academy youth at €0 during UCL
    const uclBudgetBefore = regUcl.season!.budgetState!.transferCashM;
    const uclYouth = regUcl.season!.academyYouth![0];
    const uclRelease1 = pickReleasableOutfieldPlayer(regUcl);
    regUcl = gameReducer(regUcl, {
      type: 'CALL_UP_ACADEMY_YOUTH',
      payload: { youthPlayerId: uclYouth.id, releasePlayerId: uclRelease1.id },
    });
    expect(regUcl.season!.budgetState!.transferCashM).toBe(uclBudgetBefore);
    expect(regUcl.season!.academyYouth!.length).toBe(ACADEMY_MAX_SLOTS - 1);
    const uclSquadAfterCallUp = [...regUcl.starters, ...regUcl.bench].filter(
      (p): p is Player => p !== null,
    );
    expect(uclSquadAfterCallUp.some((p) => p.id === uclYouth.id)).toBe(true);
    expect(regUcl.season!.userReleasedFaIds).not.toContain(uclRelease1.id);
    expect(regUcl.season!.userDepartedSeasonById?.[uclRelease1.id]).toBe(1);
    expect(assertGlobalRosterIntegrity(regUcl).ok).toBe(true);

    // Sign Always-FA player during UCL
    const uclFaListings = getAlwaysFaMarketListings(regUcl.season!);
    expect(uclFaListings.length).toBeGreaterThanOrEqual(ALWAYS_FA_MIN_LISTINGS);
    const affordableUclFa =
      uclFaListings.find((l) => l.isEmergencyFree) ?? uclFaListings[0];
    const uclRelease2 = pickReleasableOutfieldPlayer(regUcl);
    regUcl = gameReducer(regUcl, {
      type: 'SIGN_ALWAYS_FA_PLAYER',
      payload: {
        faPlayerId: affordableUclFa.player.id,
        releasePlayerId: uclRelease2.id,
      },
    });
    expect(regUcl.season!.faSigningsUsed).toBe(1);
    const uclSquadAfterFa = [...regUcl.starters, ...regUcl.bench].filter(
      (p): p is Player => p !== null,
    );
    expect(uclSquadAfterFa.some((p) => p.id === affordableUclFa.player.id)).toBe(true);
    expect(assertGlobalRosterIntegrity(regUcl).ok).toBe(true);

    // 3-B) Story Mode (League + Direct-R16 UCL scenarios): 3 opening homegrown youth + Always-FA + 0 duplicates
    for (const scenarioId of [
      '1516_leicester',
      '0708_manutd',
      '2324_leverkusen',
    ] as const) {
      const bundle = await loadStoryScenarioBundle(scenarioId);
      let story = gameReducer(createInitialState(), {
        type: 'ENTER_STORY_SETUP',
        payload: { bundle },
      });
      story = gameReducer(story, {
        type: 'START_STORY_SEASON',
        payload: { bundle },
      });

      const academy = story.season!.academyYouth ?? [];
      expect(academy.length).toBe(ACADEMY_MAX_SLOTS);
      const posSet = new Set(academy.map((p) => p.position));
      expect(posSet.has('FW')).toBe(true);
      expect(posSet.has('MF')).toBe(true);
      // v12.84.0: the back-line slot is sometimes a goalkeeper prospect
      expect(posSet.has('DF') || posSet.has('GK')).toBe(true);
      for (const y of academy) {
        expect(y.isHomegrownYouth).toBe(true);
        expect(y.ovr).toBeGreaterThanOrEqual(ACADEMY_MIN_OPENING_OVR);
        expect(y.ovr).toBeLessThanOrEqual(ACADEMY_MAX_OPENING_OVR);
      }

      const faListings = getAlwaysFaMarketListings(story.season!);
      expect(faListings.length).toBeGreaterThanOrEqual(ALWAYS_FA_MIN_LISTINGS);
      expect(faListings.some((l) => l.player.position === 'GK')).toBe(true);
      expect(faListings.some((l) => l.isEmergencyFree)).toBe(true);
      expect(assertGlobalRosterIntegrity(story).ok).toBe(true);

      // Call up homegrown youth at €0 during Story League
      const storyCashBefore = story.season!.budgetState!.transferCashM;
      const storyYouth = academy[0];
      const storyRel1 = pickReleasableOutfieldPlayer(story);
      story = gameReducer(story, {
        type: 'CALL_UP_ACADEMY_YOUTH',
        payload: { youthPlayerId: storyYouth.id, releasePlayerId: storyRel1.id },
      });
      expect(story.season!.budgetState!.transferCashM).toBe(storyCashBefore);
      expect(story.season!.academyYouth!.length).toBe(ACADEMY_MAX_SLOTS - 1);
      expect(
        [...story.starters, ...story.bench].some((p) => p?.id === storyYouth.id),
      ).toBe(true);
      expect(assertGlobalRosterIntegrity(story).ok).toBe(true);

      // Sign Always-FA in Story League
      const storyFaList1 = getAlwaysFaMarketListings(story.season!);
      const storyFa1 =
        storyFaList1.find((l) => l.isEmergencyFree) ?? storyFaList1[0];
      const storyRel2 = pickReleasableOutfieldPlayer(story);
      story = gameReducer(story, {
        type: 'SIGN_ALWAYS_FA_PLAYER',
        payload: {
          faPlayerId: storyFa1.player.id,
          releasePlayerId: storyRel2.id,
        },
      });
      expect(story.season!.faSigningsUsed).toBe(1);
      expect(assertGlobalRosterIntegrity(story).ok).toBe(true);

      // For UCL-capable story scenario, enter UCL R16 and verify 2nd FA + 2nd youth call-up work cleanly
      if (scenarioId === '0708_manutd') {
        story = gameReducer(forceLeagueFinishedTop4(story), {
          type: 'ENTER_UCL_MODE',
        });
        expect(story.phase).toBe('ucl');
        expect(story.season!.ucl?.stage).toBe('r16');
        expect(story.season!.academyYouth!.length).toBe(ACADEMY_MAX_SLOTS - 1);

        const secondYouth = story.season!.academyYouth![0];
        const uclStoryRel = pickReleasableOutfieldPlayer(story);
        story = gameReducer(story, {
          type: 'CALL_UP_ACADEMY_YOUTH',
          payload: {
            youthPlayerId: secondYouth.id,
            releasePlayerId: uclStoryRel.id,
          },
        });
        expect(story.season!.academyYouth!.length).toBe(ACADEMY_MAX_SLOTS - 2);
        expect(assertGlobalRosterIntegrity(story).ok).toBe(true);

        const storyFaList2 = getAlwaysFaMarketListings(story.season!);
        const storyFa2 =
          storyFaList2.find(
            (l) =>
              l.isEmergencyFree ||
              l.signingBonusM <= (story.season!.budgetState?.transferCashM ?? 0),
          ) ?? storyFaList2[0];
        const uclStoryRel2 = pickReleasableOutfieldPlayer(story);
        story = gameReducer(story, {
          type: 'SIGN_ALWAYS_FA_PLAYER',
          payload: {
            faPlayerId: storyFa2.player.id,
            releasePlayerId: uclStoryRel2.id,
          },
        });
        expect(story.season!.faSigningsUsed).toBe(MAX_ALWAYS_FA_SIGNINGS_PER_SEASON);
        expect(assertGlobalRosterIntegrity(story).ok).toBe(true);
      }
    }
  });

  it('4) Fixed App-Shell layout, zero backdrop-blur/zoom, and full Academy/FA exposure in UCL & Story UIs', () => {
    // Fixed App-Shell invariants (independent dual scroll on lg:, zero nested scroll jitter, Fit-to-View pitch pane)
    for (const src of [transferModalSrc, freeAgentModalSrc]) {
      expect(src).toContain('lg:h-[92dvh]');
      expect(src).toContain('max-w-[1440px]');
      expect(src).toContain('lg:w-[400px] xl:w-[430px]');
      expect(src).toContain('lg:overflow-hidden');
      expect(src).toContain('overscroll-contain');
      expect(src).not.toContain('backdrop-blur');
      expect(src).not.toMatch(/\bzoom\s*:/);
    }
    expect(widgetsSrc).toContain('fitToView');
    expect(widgetsSrc).not.toContain('backdrop-blur');
    expect(widgetsSrc).not.toMatch(/\bzoom\s*:/);

    // Genuine PitchBoard formation & synergy link diff preview mounted in MarketSharedWidgets, TransferMarketModal (Tab 1 & Tab 2), and FreeAgentMarketModal
    expect(widgetsSrc).toContain('<PitchBoard');
    expect(widgetsSrc).toContain('previewLinkDiffs');
    expect(widgetsSrc).toContain('FormationSynergyPreviewPitch');
    expect(widgetsSrc).not.toContain('구단 {preview.clubLinksAfter}선');
    expect(widgetsSrc).not.toContain('국적 {preview.nationLinksAfter}선');
    expect(transferModalSrc).toContain('FormationSynergyPreviewPitch');
    expect(freeAgentModalSrc).toContain('FormationSynergyPreviewPitch');

    // Bench click must NEVER auto-overwrite starters via pickDefaultPreviewSlot (OUT vs IN strictly separated)
    expect(freeAgentModalSrc).not.toContain('pickDefaultPreviewSlot');
    expect(transferModalSrc).not.toContain('pickDefaultPreviewSlot');
    expect(freeAgentModalSrc).not.toContain('<select');
    expect(widgetsSrc).not.toContain('벤치 클릭 시 추천 선발 투입 프리뷰');
    expect(widgetsSrc).toContain(
      '벤치 선택: 방출(OUT) 지정 · 피치 선택: 선발 시너지 프리뷰',
    );
    expect(widgetsSrc).toContain(
      '피치 선수 선택: 해당 자리 선발 프리뷰 · 다시 누르면 해제',
    );

    // UCL Dashboard mounts both AcademyPanel and FreeAgentMarketModal
    expect(uclDashSrc).toContain('AcademyPanel');
    expect(uclDashSrc).toContain('FreeAgentMarketModal');

    // SquadManagerModal & SeasonDashboard do not gate Academy/FA off for Story Mode
    expect(squadModalSrc).not.toContain('state.season && !state.storyMode');
    expect(seasonDashSrc).toContain('FreeAgentMarketModal');
  });
});
