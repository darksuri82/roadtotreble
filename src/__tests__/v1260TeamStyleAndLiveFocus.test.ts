import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import matchDayRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import squadManagerSrc from '../components/league/SquadManagerModal.tsx?raw';
import liveFocusGlyphSrc from '../components/tactics/LiveFocusGlyph.tsx?raw';
import { LIVE_FOCUS_UI } from '../components/tactics/LiveFocusGlyph';
import teamStylePanelSrc from '../components/tactics/TeamStylePanel.tsx?raw';
import { getClubManager } from '../data/aiManagers';
import { FORMATIONS } from '../data/formations';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, getLeagueById, LEAGUES } from '../engine/dataLoader';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import { createPitchSimState, FIXED_DT, stepPitchSim, syncPitchSimConfig } from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput } from '../engine/pitchSimTypes';
import { resolveTeamBlockEnvelope } from '../engine/pitchTacticalParams';
import { generateDoubleRoundRobin } from '../engine/scheduleEngine';
import { appendTouchlineSegment, sanitizeLiveFocus, sanitizeTouchlineDirectives } from '../engine/staminaEngine';
import teamStyleEngineSrc from '../engine/teamStyleEngine.ts?raw';
import {
  buildAiTeamStyleTweaks,
  describeTeamStyleTraits,
  evaluateLiveFocusMatchImpact,
  evaluateTeamStyleMatchImpact,
  evaluateTeamStyleSquadStrain,
  isZeroStyleShift,
  resolveLiveFocusStaminaMult,
  resolveStyleLineLift,
  resolveTeamStyleLevels,
  resolveTeamStyleShift,
  resolveTeamStyleStaminaMult,
  resolveTeamStyleStaminaMultFor,
  sanitizeTeamStyleTweaks,
  setTeamStyleAxisLevel,
  STYLE_STRAIN_SHOW,
  TACTIC_STYLE_PRESETS,
  TEAM_STYLE_AXIS_META,
  teamStyleSignature,
  type SquadStyleRead,
} from '../engine/teamStyleEngine';
import { createInitialState, gameReducer, loadSavedGameState } from '../store/GameContext';
import type { Club, LiveFocusId, LiveTouchlineDirectives, MatchResult, TacticId } from '../types/league';
import { LIVE_FOCUS_IDS } from '../types/league';
import type { Player } from '../types/player';
import { TEAM_STYLE_AXES, type TeamStyleLevels, type TeamStyleTweaks } from '../types/tactics';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

// ============================================================================
// helpers
// ============================================================================

const TACTICS: TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];
const ZERO: TeamStyleLevels = { passing: 0, width: 0, tempo: 0, block: 0, freedom: 0, transition: 0, finishing: 0, setPiece: 0 };

function squadFor(minOvr: number, offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= minOvr && p.ovr < minOvr + 14).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

function teamInput(
  tactic: TacticId,
  starters: Player[],
  style: TeamStyleTweaks | null,
  focus: LiveFocusId | null,
  ovr: number,
): PitchSimTeamInput {
  const touchline: LiveTouchlineDirectives = { tempo: 'balanced', manMark: null, focus };
  return {
    formation: '4-3-3',
    tactic,
    starters,
    chemistry: calculateChemistry('4-3-3', starters, tactic, null),
    managerTraitId: null,
    managerOvr: ovr,
    teamStyle: style,
    touchlineDirectives: touchline,
  } as PitchSimTeamInput;
}

function makeHalf(m: number, style: TeamStyleTweaks | null, focus: LiveFocusId | null = null): PitchSimState {
  const league = LEAGUES[m % 5];
  const squad = squadFor(78, m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const oppTactic: TacticId = opp.defaultTactic ?? 'balanced';
  const oppStyle = buildAiTeamStyleTweaks({ clubId: opp.id, tactic: oppTactic, manager: getClubManager(opp), roster: oppStarters });
  return createPitchSimState({
    seed: `v1260-${m}-live`,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home: teamInput('balanced', squad, style, focus, 84),
    away: teamInput(oppTactic, oppStarters, oppStyle, null, 82),
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 6,
    awayShotsTarget: 5,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.8,
    awayXgTarget: 0.6,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  } as never);
}

function read(over: Partial<SquadStyleRead> = {}): SquadStyleRead {
  return {
    backPace: 76,
    frontPace: 76,
    buildPas: 76,
    iq: 76,
    creatorDri: 76,
    wideCro: 76,
    boxAer: 76,
    stamina: 82,
    pressEngine: 76,
    ...over,
  };
}

function rngOf(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function draftedSeason() {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return st;
}

// ============================================================================
// 1. The model: 5 axes on top of the 5 tactics, the preset is the old football
// ============================================================================

describe('v12.60.0 team style: five axes on top of the tactic', () => {
  it('1. every tactic has a natural preset; no offsets means a zero shift (the v12.59 football)', () => {
    expect(TEAM_STYLE_AXES).toEqual(['passing', 'width', 'tempo', 'block', 'freedom']);
    for (const t of TACTICS) {
      const preset = TACTIC_STYLE_PRESETS[t];
      for (const axis of TEAM_STYLE_AXES) {
        expect(preset[axis]).toBeGreaterThanOrEqual(-2);
        expect(preset[axis]).toBeLessThanOrEqual(2);
      }
      expect(resolveTeamStyleLevels(t, undefined)).toEqual(preset);
      expect(isZeroStyleShift(resolveTeamStyleShift(t, {}))).toBe(true);
      expect(isZeroStyleShift(resolveTeamStyleShift(t, null))).toBe(true);
      expect(resolveTeamStyleStaminaMultFor(t, {})).toBe(1);
      expect(teamStyleSignature(t, {})).toBe('0,0,0,0,0');
    }
    // the presets differ: each tactic already has its own colour
    expect(TACTIC_STYLE_PRESETS.possession.passing).toBeLessThan(TACTIC_STYLE_PRESETS.counter.passing);
    expect(TACTIC_STYLE_PRESETS.gegenpressing.block).toBeGreaterThan(TACTIC_STYLE_PRESETS.counter.block);
    expect(TACTIC_STYLE_PRESETS.wingplay.width).toBeGreaterThan(TACTIC_STYLE_PRESETS.balanced.width);
  });

  it('2. offsets are clamped to the 5 levels and stored as offsets only (picking the preset again drops the key)', () => {
    let tw = setTeamStyleAxisLevel('possession', {}, 'passing', 2);
    expect(tw).toEqual({ passing: 4 });
    expect(resolveTeamStyleLevels('possession', tw).passing).toBe(2);
    tw = setTeamStyleAxisLevel('possession', tw, 'passing', -2);
    expect(tw).toEqual({});
    tw = setTeamStyleAxisLevel('balanced', {}, 'block', 9);
    expect(tw).toEqual({ block: 2 });
    expect(resolveTeamStyleLevels('gegenpressing', { block: 3, tempo: 3 })).toMatchObject({ block: 2, tempo: 2 });
  });

  it('3. old and broken saves: missing / junk style values come back as the preset', () => {
    expect(sanitizeTeamStyleTweaks(undefined)).toEqual({});
    expect(sanitizeTeamStyleTweaks(null)).toEqual({});
    expect(sanitizeTeamStyleTweaks('wide')).toEqual({});
    expect(sanitizeTeamStyleTweaks({ passing: 1.6, width: 'x', tempo: Number.NaN, block: -11, junk: 3, freedom: 0 })).toEqual({
      passing: 2,
      block: -4,
    });

    const st = draftedSeason();
    const legacy: Record<string, unknown> = { ...st };
    delete legacy.teamStyle;
    const storageMap = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => storageMap.get(k) ?? null,
          setItem: (k: string, v: string) => storageMap.set(k, v),
          removeItem: (k: string) => storageMap.delete(k),
          clear: () => storageMap.clear(),
        },
      },
    });
    try {
      storageMap.set('football_draft_game_state_v5', JSON.stringify(legacy));
      const loaded = loadSavedGameState();
      expect(loaded.season).not.toBeNull();
      expect(loaded.teamStyle ?? {}).toEqual({});
      storageMap.set('football_draft_game_state_v5', JSON.stringify({ ...legacy, teamStyle: { width: 7, oops: 1 } }));
      expect(loadSavedGameState().teamStyle).toEqual({ width: 4 });
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  });

  it('4. the reducer: set an axis, reset, and a new default tactic starts from its own preset', () => {
    let st = draftedSeason();
    const tactic = st.defaultTactic;
    const preset = TACTIC_STYLE_PRESETS[tactic];
    const target = preset.width === 2 ? -2 : 2;
    st = gameReducer(st, { type: 'SET_TEAM_STYLE_AXIS', payload: { axis: 'width', level: target } });
    expect(resolveTeamStyleLevels(tactic, st.teamStyle).width).toBe(target);
    st = gameReducer(st, { type: 'SET_TEAM_STYLE_AXIS', payload: { axis: 'width', level: preset.width } });
    expect(st.teamStyle?.width).toBeUndefined();
    st = gameReducer(st, { type: 'SET_TEAM_STYLE_AXIS', payload: { axis: 'tempo', level: preset.tempo === 2 ? 0 : 2 } });
    expect(st.teamStyle?.tempo).toBeDefined();
    const same = gameReducer(st, { type: 'SET_DEFAULT_TACTIC', payload: { tactic } });
    expect(same.teamStyle).toEqual(st.teamStyle);
    const other: TacticId = tactic === 'counter' ? 'wingplay' : 'counter';
    const moved = gameReducer(st, { type: 'SET_DEFAULT_TACTIC', payload: { tactic: other } });
    expect(moved.defaultTactic).toBe(other);
    expect(moved.teamStyle).toEqual({});
    const reset = gameReducer(st, { type: 'RESET_TEAM_STYLE' });
    expect(reset.teamStyle).toEqual({});
  });
});

// ============================================================================
// 2. Natural trade-offs, no stat buff for "fit"
// ============================================================================

describe('v12.60.0 natural trade-offs instead of a fit bonus', () => {
  it('5. the season read is zero on the preset and continuous in the squad (no thresholds, no fit score)', () => {
    const z = evaluateTeamStyleMatchImpact({ shift: ZERO, squad: read(), oppLevels: ZERO, oppSquad: read() });
    expect(z).toEqual({ attDelta: 0, midDelta: 0, defDelta: 0, xgBonus: 0, oppXgPenalty: 0, possessionBonus: 0 });
    const high = { ...ZERO, block: 2 };
    let prev = Number.NEGATIVE_INFINITY;
    for (let pace = 62; pace <= 90; pace += 2) {
      const d = evaluateTeamStyleMatchImpact({ shift: high, squad: read({ backPace: pace }), oppLevels: ZERO, oppSquad: read() }).defDelta;
      expect(d).toBeGreaterThanOrEqual(prev);
      if (prev !== Number.NEGATIVE_INFINITY) expect(d - prev).toBeLessThan(0.1);
      prev = d;
    }
    // the same high line is a risk for a slow back line and fine for a quick one
    const slow = evaluateTeamStyleMatchImpact({ shift: high, squad: read({ backPace: 64 }), oppLevels: ZERO, oppSquad: read() });
    const quick = evaluateTeamStyleMatchImpact({ shift: high, squad: read({ backPace: 88 }), oppLevels: ZERO, oppSquad: read() });
    expect(slow.defDelta).toBeLessThan(0);
    expect(quick.defDelta).toBeGreaterThan(slow.defDelta);
    // a high line against quick forwards gives chances away
    const vsQuick = evaluateTeamStyleMatchImpact({ shift: high, squad: read(), oppLevels: ZERO, oppSquad: read({ frontPace: 90 }) });
    expect(vsQuick.oppXgPenalty).toBeLessThan(0);
  });

  it('6. short build-up asks for passers: poor feet give chances away, good feet make them', () => {
    const short = { ...ZERO, passing: -2 };
    const poor = evaluateTeamStyleMatchImpact({ shift: short, squad: read({ buildPas: 62 }), oppLevels: { ...ZERO, block: 2 }, oppSquad: read() });
    const good = evaluateTeamStyleMatchImpact({ shift: short, squad: read({ buildPas: 88 }), oppLevels: { ...ZERO, block: 2 }, oppSquad: read() });
    expect(poor.oppXgPenalty).toBeLessThan(0);
    expect(good.xgBonus).toBeGreaterThan(poor.xgBonus);
    // no axis is free: every push has a cost somewhere
    const direct = evaluateTeamStyleMatchImpact({ shift: { ...ZERO, passing: 2 }, squad: read(), oppLevels: ZERO, oppSquad: read() });
    expect(direct.possessionBonus).toBeLessThan(0);
    const fast = evaluateTeamStyleMatchImpact({ shift: { ...ZERO, tempo: 2 }, squad: read(), oppLevels: ZERO, oppSquad: read() });
    expect(fast.oppXgPenalty).toBeLessThan(0);
    const free = evaluateTeamStyleMatchImpact({ shift: { ...ZERO, freedom: 2 }, squad: read(), oppLevels: ZERO, oppSquad: read() });
    expect(free.defDelta).toBeLessThan(0);
  });

  it('7. the legs pay for tempo and the press; sitting saves them; live orders the same', () => {
    expect(resolveTeamStyleStaminaMult({ ...ZERO, tempo: 2, block: 2 })).toBeGreaterThan(1.1);
    expect(resolveTeamStyleStaminaMult({ ...ZERO, tempo: -2, block: -2 })).toBeLessThan(0.9);
    expect(resolveTeamStyleStaminaMult({ ...ZERO, tempo: 4, block: 4, freedom: 4 })).toBeLessThanOrEqual(1.3);
    expect(resolveLiveFocusStaminaMult('press')).toBeCloseTo(1.18, 5);
    expect(resolveLiveFocusStaminaMult('hold')).toBeCloseTo(0.9, 5);
    expect(resolveLiveFocusStaminaMult(null)).toBe(1);
    // the block itself climbs or drops with the style (continuous)
    expect(resolveStyleLineLift({ ...ZERO, block: 2 }, null, false)).toBeGreaterThan(0);
    expect(resolveStyleLineLift({ ...ZERO, block: -2 }, null, false)).toBeLessThan(0);
    const env = (block: number) =>
      resolveTeamBlockEnvelope({
        ballOwnDepth: 0.6,
        inPossession: false,
        doctrine: { tactic: 'balanced', managerTraitId: null, attackUrgency: 0, protectUrgency: 0, styleShift: { ...ZERO, block }, liveFocus: null },
      }).backDepth;
    expect(env(2)).toBeGreaterThan(env(0));
    expect(env(0)).toBeGreaterThan(env(-2));
  });

  it('8. the panel shows strengths and risks only, and one restrained line for a truly unreasonable combination', () => {
    for (const t of TACTICS) {
      const traits = describeTeamStyleTraits(resolveTeamStyleLevels(t, {}));
      expect(traits.strengths.length).toBeGreaterThan(0);
      expect(traits.risks.length).toBeGreaterThan(0);
    }
    const slowTired = squadFor(70, 0).map((p) => ({ ...p, stamina: 60, pac: 55 }) as Player);
    const extreme = evaluateTeamStyleSquadStrain({ ...ZERO, tempo: 2, block: 2 }, slowTired);
    expect(extreme[0]?.severity ?? 0).toBeGreaterThanOrEqual(STYLE_STRAIN_SHOW);
    const calm = evaluateTeamStyleSquadStrain(TACTIC_STYLE_PRESETS.balanced, squadFor(80, 0));
    expect(calm.filter((x) => x.severity >= STYLE_STRAIN_SHOW)).toEqual([]);
    const ui = [teamStylePanelSrc, liveFocusGlyphSrc].join('\n');
    expect(ui).not.toMatch(/적합도|등급|점수/);
  });

  it('9. clubs play their own colour from manager and squad, the same every time, and gain nothing from it', () => {
    const league = getLeagueById('epl');
    const seen = new Set<string>();
    for (const club of league.clubs) {
      const roster = buildAiClubRoster(club, 'epl').slice(0, 11);
      const params = { clubId: club.id, tactic: club.defaultTactic ?? 'balanced', manager: getClubManager(club), roster } as const;
      const a = buildAiTeamStyleTweaks(params);
      const b = buildAiTeamStyleTweaks({ ...params, roster: [...roster] });
      expect(b).toBe(a);
      for (const axis of TEAM_STYLE_AXES) {
        const lv = resolveTeamStyleLevels(params.tactic, a)[axis];
        expect(lv).toBeGreaterThanOrEqual(-2);
        expect(lv).toBeLessThanOrEqual(2);
      }
      seen.add(JSON.stringify(a));
    }
    expect(seen.size).toBeGreaterThan(5);

    // a user match on the preset is the v12.59 match, whatever colour the opponent plays
    const weakest = league.clubs[league.clubs.length - 1];
    const squad = squadFor(78, 0);
    const chemistry = calculateChemistry('4-3-3', squad).total;
    const ratings = calculateTeamRatings('4-3-3', squad, chemistry, null);
    const userClub: Club = { ...weakest, id: USER_CLUB_ID, isUser: true, defaultTactic: 'balanced' };
    const clubs = league.clubs.map((c) => (c.id === weakest.id ? userClub : c));
    const byId = Object.fromEntries(clubs.map((c) => [c.id, c]));
    const fixtures = generateDoubleRoundRobin(clubs).filter((f) => f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID).slice(0, 12);
    const play = (style: TeamStyleTweaks | undefined, seed: number): MatchResult[] => {
      const rng = rngOf(seed);
      return fixtures.map((fix) => {
        const home = fix.homeTeamId === USER_CLUB_ID;
        const oppId = home ? fix.awayTeamId : fix.homeTeamId;
        const oppRoster = buildAiClubRoster(byId[oppId], 'epl');
        return simulateMatch(
          fix,
          byId[fix.homeTeamId],
          byId[fix.awayTeamId],
          home ? squad : oppRoster,
          home ? oppRoster : squad,
          { userClubId: USER_CLUB_ID, starters: squad, formation: '4-3-3', tactic: 'balanced', chemistry, ratings, managerTraitId: null, teamStyle: style },
          rng,
        );
      });
    };
    const base = play(undefined, 77);
    const preset = play({}, 77);
    expect(preset.map((r) => [r.homeGoals, r.awayGoals, r.homeXg, r.awayXg])).toEqual(
      base.map((r) => [r.homeGoals, r.awayGoals, r.homeXg, r.awayXg]),
    );
    const styled = play({ block: 2, tempo: 2 }, 77);
    expect(styled.map((r) => [r.homeXg, r.awayXg])).not.toEqual(base.map((r) => [r.homeXg, r.awayXg]));
  });
});

// ============================================================================
// 3. Live orders: one click, the next phase changes
// ============================================================================

describe('v12.60.0 live orders', () => {
  it('10. five orders, kept by the touchline sanitizer and written into the stamina timeline', () => {
    expect([...LIVE_FOCUS_IDS]).toEqual(['hold', 'flank_top', 'flank_bottom', 'behind', 'press']);
    expect(LIVE_FOCUS_UI.map((f) => f.id)).toEqual([...LIVE_FOCUS_IDS]);
    expect(sanitizeLiveFocus('press')).toBe('press');
    expect(sanitizeLiveFocus('zoom')).toBeNull();
    expect(sanitizeLiveFocus(undefined)).toBeNull();
    const dirs = sanitizeTouchlineDirectives({ tempo: 'balanced', manMark: null, focus: 'behind' }, [], []);
    expect(dirs.focus).toBe('behind');
    let tl = appendTouchlineSegment(undefined, 20, { tempo: 'balanced', manMark: null, focus: 'press' }, 'balanced');
    expect(tl[tl.length - 1]).toMatchObject({ fromMinute: 20, focus: 'press' });
    tl = appendTouchlineSegment(tl, 30, { tempo: 'balanced', manMark: null, focus: null }, 'balanced');
    expect(tl[tl.length - 1].fromMinute).toBe(30);
    expect(tl[tl.length - 1].focus).toBeUndefined();
    // season reads of the orders are small and each has a cost
    for (const f of LIVE_FOCUS_IDS) {
      const imp = evaluateLiveFocusMatchImpact(f);
      expect(Math.abs(imp.attDelta) + Math.abs(imp.midDelta) + Math.abs(imp.defDelta)).toBeLessThan(1.5);
      expect(imp.defDelta < 0 || imp.attDelta < 0 || imp.oppXgPenalty < 0 || imp.midDelta < 0).toBe(true);
    }
  });

  it('11. the order reaches the 2D doctrine on a hot sync, and the run stays deterministic', () => {
    const run = (switchAt: number | null) => {
      const s = makeHalf(1, { width: 1 });
      const league = LEAGUES[1];
      const opp = league.clubs[(1 * 7 + 3) % league.clubs.length];
      const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
      const trail: number[] = [];
      for (let i = 0; i < 900 && !s.completed; i += 1) {
        if (switchAt !== null && i === switchAt) {
          syncPitchSimConfig(s, {
            home: teamInput('balanced', squadFor(78, 1), { width: 1 }, 'press', 84),
            away: teamInput(opp.defaultTactic ?? 'balanced', oppStarters, null, null, 82),
            targetHomePossession: 52,
            homeShotsTarget: 6,
            awayShotsTarget: 5,
            homeShotsOnTargetTarget: 3,
            awayShotsOnTargetTarget: 2,
            homeXgTarget: 0.8,
            awayXgTarget: 0.6,
            events: [],
          } as never);
        }
        stepPitchSim(s, FIXED_DT);
        if (i % 30 === 0) trail.push(Math.round(s.ball.x * 1e6), Math.round(s.ball.y * 1e6));
      }
      return { s, trail };
    };
    const a = run(300);
    const b = run(300);
    expect(a.trail).toEqual(b.trail);
    expect(a.s.homeDoctrine.liveFocus).toBe('press');
    expect(a.s.homeDoctrine.styleShift?.width).toBe(1);
    const off = run(null);
    expect(off.s.homeDoctrine.liveFocus ?? null).toBeNull();
    expect(off.trail.slice(0, 20)).toEqual(a.trail.slice(0, 20));
  });

  it('12. a real half: a higher block defends higher and spends more legs than a deep one', () => {
    const measure = (style: TeamStyleTweaks) => {
      let line = 0;
      let n = 0;
      let sta = 0;
      for (const m of [0, 1]) {
        const s = makeHalf(m, style);
        while (!s.completed) {
          stepPitchSim(s, FIXED_DT);
          if (s.ball.ownerTeamIsHome === false) {
            const xs = s.homeAgents.slice(1).map((ag) => ag.x).sort((p, q) => p - q);
            line += (xs[0] + xs[1] + xs[2] + xs[3]) / 4;
            n += 1;
          }
        }
        sta += s.homeAgents.slice(1).reduce((acc, ag) => acc + ag.staminaPct, 0) / 10;
      }
      return { line: line / n, sta: sta / 2 };
    };
    const high = measure({ block: 2 });
    const low = measure({ block: -2 });
    expect(high.line).toBeGreaterThan(low.line + 0.03);
    expect(high.sta).toBeLessThan(low.sta);
  }, 60000);
});

// ============================================================================
// 4. UI and release
// ============================================================================

describe('v12.60.0 visual UI and release', () => {
  it('13. pictures, not dropdowns: the panel and the order row are drawn, in the dark HUD, with no blur / zoom / glow', () => {
    expect(teamStylePanelSrc).toContain('<svg');
    expect(liveFocusGlyphSrc).toContain('<svg');
    expect(teamStylePanelSrc).not.toMatch(/<select/);
    expect(liveBroadcastSrc).toContain('id={`live-focus-${');
    expect(liveBroadcastSrc).toContain('LiveFocusGlyph');
    expect(squadManagerSrc).toContain('TeamStylePanel');
    expect(matchDayRoomSrc).toContain('TeamStyleFingerprint');
    expect(matchDayRoomSrc).toContain('matchday-team-style-toggle');
    for (const src of [teamStylePanelSrc, liveFocusGlyphSrc, liveBroadcastSrc, matchDayRoomSrc, tutorialSrc]) {
      expect(src).not.toMatch(/backdrop-blur/);
      expect(src).not.toMatch(/\bzoom:/);
      expect(src).not.toMatch(/shadow-\[0_0_/);
    }
    expect(teamStyleEngineSrc).not.toMatch(/Math\.random/);
    const labels = [
      ...Object.values(TEAM_STYLE_AXIS_META).flatMap((m) => Object.values(m).filter((v): v is string => typeof v === 'string')),
      ...LIVE_FOCUS_UI.flatMap((f) => [f.label, f.title]),
    ].join('\n');
    expect(labels).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const src of [teamStylePanelSrc, liveFocusGlyphSrc]) {
      const strings = src.match(/'[^'\n]*[가-힣][^'\n]*'|>[^<>{}\n]*[가-힣][^<>{}\n]*</g) ?? [];
      expect(strings.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
  });

  it('14. ships as v12.60.0 on top of the 5-tab window, with the guide and the tutorial in step', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260].version).toBe('v12.60.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260].tag).toBe(NOTES_SINCE_V1260 === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 1].version).toBe('v12.59.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 1].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    // its tab stays while it is in the 5-update window and rolls off after (the note itself stays)
    expect(whatsNewSrc.includes('version="v12.60.0"')).toBe(isInReleaseWindow('v12.60.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.55.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.55.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const v1260Note = PATCH_NOTES[NOTES_SINCE_V1260];
    const note = [v1260Note.codename, v1260Note.summary, ...v1260Note.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    for (const label of ['팀 스타일', '스타일 지도', '경기 중 지시', '능력치', '체력']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('guide-tactics-team-style');
    expect(systemGuideSrc).toContain('(v12.60)');
    const card = tutorialSrc.slice(tutorialSrc.indexOf('v12.60.0: 팀 스타일'), tutorialSrc.indexOf('v12.59.0: 볼 마스터리'));
    expect(card.length).toBeGreaterThan(400);
    expect(card).toContain('TeamStyleFingerprint');
    expect(card).toContain('LiveFocusGlyph');
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
