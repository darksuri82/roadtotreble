import { describe, expect, it } from 'vitest';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import postMatchReportSrc from '../components/tactics/PostMatchTacticsReportCard.tsx?raw';
import effectsGuideSrc from '../components/tactics/ManagerTacticsEffectsGuide.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import matchEngineSrc from '../engine/matchEngine.ts?raw';
import pitchSimEngineSrc from '../engine/pitchSimEngine.ts?raw';
import pitchLiveMoraleSrc from '../engine/pitchLiveMorale.ts?raw';
import pitchLiveConversionSrc from '../engine/pitchLiveConversion.ts?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { buildAiPlayerTacticsConfig } from '../engine/aiPlayerTacticsEngine';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { collectMatchInterventions, computeInterventionImpacts, INTERVENTION_SAVE_XG_ESTIMATE } from '../engine/interventionImpactEngine';
import { adaptLiveRoleFamiliarity, COMMAND_LATE_CHASE_SPAN, resolveLateChaseDrive } from '../engine/managerCommandEngine';
import { resolveCarrierTakeOnTendency } from '../engine/pitchIndividualLicense';
import { LIVE_CONFIDENCE_PASS_LEAN, LIVE_CONFIDENCE_SHOOT_LEAN, LIVE_CONFIDENCE_TAKE_ON_LEAN } from '../engine/pitchLiveConfidence';
import {
  LIVE_CONVERSION_KEEPER_REF,
  LIVE_CONVERSION_MAX,
  LIVE_CONVERSION_MIN,
  LIVE_CONVERSION_SHO_REF,
  resolveLiveConversionOutlook,
} from '../engine/pitchLiveConversion';
import { driftMoraleBaseline, moraleToConfidence } from '../engine/pitchLiveMorale';
import {
  createPitchSimState,
  FIXED_DT,
  LIVE_ATTACK_COMMIT_URGENCY,
  LIVE_ATTACK_PATIENCE_FLOOR,
  LIVE_ATTACKS_PER_HALF_CAP,
  resolveLiveAttackCommitUrgency,
  resolveLiveAttackPatience,
  stepPitchSim,
} from '../engine/pitchSimEngine';
import {
  MIN_LONG_RANGE_SHOT_DEPTH,
  resolveCarrierPassTendency,
  resolveCarrierShootTendency,
  STYLE_FINISHING_ORDER_MIN_DEPTH,
} from '../engine/pitchTacticalAiEngine';
import { isCounterPressHunter } from '../engine/pitchTacticalParams';
import { evaluateTacticFormationRoleFit } from '../engine/playerRoleTacticsEngine';
import { getRoleFamiliarityKey, ROLE_FAMILIARITY_INITIAL } from '../types/tactics';
import { evaluateTacticMatchup } from '../engine/tacticEngine';
import { resolveStyleCounterPressWindowSec } from '../engine/teamStyleEngine';
import type { PitchSimState, PlayerAgentProfile } from '../engine/pitchSimTypes';
import type { MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// fixtures
// ─────────────────────────────────────────────────────────────────────────────────────────────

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

function makeLiveSim(seed: string, m: number, extra: { homeMorale?: Record<string, number>; homeXg?: number } = {}): PitchSimState {
  const league = LEAGUES[m % LEAGUES.length];
  const squad = squadFor(78, m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  return createPitchSimState({
    seed: `${seed}-${m}`,
    homeTeamId: 'home',
    awayTeamId: 'away',
    home: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: squad,
      chemistry: calculateChemistry('4-3-3', squad, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
      moraleBaseline: extra.homeMorale,
    },
    away: {
      formation: '4-3-3',
      tactic: 'balanced',
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, 'balanced', null),
      managerTraitId: null,
      managerOvr: 82,
    },
    startMinute: extra.homeMorale ? 46 : 0,
    endMinute: extra.homeMorale ? 90 : 45,
    half: extra.homeMorale ? 2 : 1,
    targetHomePossession: 52,
    homeShotsTarget: 8,
    awayShotsTarget: 7,
    homeShotsOnTargetTarget: 4,
    awayShotsOnTargetTarget: 3,
    homeXgTarget: extra.homeXg ?? 1.2,
    awayXgTarget: 1.0,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  } as never);
}

function profileWith(confidence: number, over: Partial<PlayerAgentProfile> = {}): PlayerAgentProfile {
  const sim = makeLiveSim('v1279-prof', 1);
  return { ...sim.homeAgents[9].profile, assignedRole: null, isFocalPoint: false, liveConfidence: confidence, ...over };
}

function ev(partial: Partial<MatchEvent> & Pick<MatchEvent, 'minute' | 'type' | 'teamId'>): MatchEvent {
  return { half: partial.minute > 45 ? 2 : 1, ...partial } as MatchEvent;
}

const TACTICS: TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];

// ─────────────────────────────────────────────────────────────────────────────────────────────
// balance: live halves no longer count the finishing / keeper match-up twice
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.79 live chance volume and the finishing / keeper match-up', () => {
  it('1) the outlook is 1 for the average match-up, rises with finishing, falls with the keeper faced, and is bounded', () => {
    expect(resolveLiveConversionOutlook(LIVE_CONVERSION_SHO_REF, LIVE_CONVERSION_KEEPER_REF)).toBe(1);
    const better = resolveLiveConversionOutlook(LIVE_CONVERSION_SHO_REF + 6, LIVE_CONVERSION_KEEPER_REF);
    const greatKeeper = resolveLiveConversionOutlook(LIVE_CONVERSION_SHO_REF, LIVE_CONVERSION_KEEPER_REF + 6);
    expect(better).toBeGreaterThan(1);
    expect(greatKeeper).toBeLessThan(1);
    // a keeper point weighs more than a finishing point (what 1,200 measured halves show)
    expect(1 - greatKeeper).toBeGreaterThan(better - 1);
    expect(resolveLiveConversionOutlook(99, 40)).toBe(LIVE_CONVERSION_MAX);
    expect(resolveLiveConversionOutlook(40, 99)).toBe(LIVE_CONVERSION_MIN);
  });

  it('2) a live half reads both outlooks at kick-off, and its attacks are planned in them (chance volume only)', () => {
    const sim = makeLiveSim('v1279-conv', 2);
    expect(sim.liveConvHome).toBeGreaterThan(0);
    expect(sim.liveConvAway).toBeGreaterThan(0);
    // the record's pace itself is untouched (a re-plan still reads it); the outlook divides it where it is spent
    expect(sim.liveXgPaceHome).toBeCloseTo(1.2, 5);
    expect(pitchSimEngineSrc).toContain('state.liveXgPaceHome / (state.liveConvHome ?? 1)');
    expect(pitchSimEngineSrc).toContain('state.liveXgPaceAway / (state.liveConvAway ?? 1)');
    // the half's cap is shared by each side's planned attacks (v12.86: the plan alone, open loop)
    expect(pitchSimEngineSrc).toContain('(LIVE_ATTACKS_PER_HALF_CAP * planned)');
    expect(LIVE_ATTACKS_PER_HALF_CAP).toBe(26);
    // nothing in it decides a shot, a save or a goal
    expect(pitchLiveConversionSrc).not.toMatch(/Math\.random|nextSimRng|homeGoalsLive|awayGoalsLive/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2D: a patient side keeps its patience in its own attacks; finishing / transition orders differ
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.79 tactics on the pitch', () => {
  it('3) inside a live attack a possession side keeps part of its patience and urgency; a direct side goes as before', () => {
    const possession = resolveLiveAttackPatience(0.86);
    const balanced = resolveLiveAttackPatience(0.56);
    expect(possession).toBeGreaterThan(balanced);
    expect(balanced).toBeGreaterThan(LIVE_ATTACK_PATIENCE_FLOOR);
    // a counter side (0.22) is already below the floor: min() keeps its own
    expect(Math.min(0.22, resolveLiveAttackPatience(0.22))).toBe(0.22);
    expect(resolveLiveAttackCommitUrgency(0.86)).toBeLessThan(LIVE_ATTACK_COMMIT_URGENCY);
    expect(resolveLiveAttackCommitUrgency(0.56)).toBe(LIVE_ATTACK_COMMIT_URGENCY);
  });

  it('4) finishing +: the clutch striker may let fly from the edge; transition: + hunts the ball back, - drops off it', () => {
    expect(STYLE_FINISHING_ORDER_MIN_DEPTH).toBeLessThan(MIN_LONG_RANGE_SHOT_DEPTH);
    expect(isCounterPressHunter({ tactic: 'balanced', managerTraitId: null, styleShift: { transition: 1 } as never })).toBe(true);
    expect(isCounterPressHunter({ tactic: 'balanced', managerTraitId: null, styleShift: { transition: 0 } as never })).toBe(false);
    expect(isCounterPressHunter({ tactic: 'gegenpressing', managerTraitId: null })).toBe(true);
    expect(resolveStyleCounterPressWindowSec(1.2, { transition: -1 } as never)).toBe(0);
    expect(resolveStyleCounterPressWindowSec(1.2, { transition: 1 } as never)).toBeGreaterThan(1.2);
  });

  it('5) the tactic cycle stays locked: possession > wing play > counter > gegenpressing > possession, balanced neutral', () => {
    const cycle: [TacticId, TacticId][] = [
      ['possession', 'wingplay'],
      ['wingplay', 'counter'],
      ['counter', 'gegenpressing'],
      ['gegenpressing', 'possession'],
    ];
    for (const [a, b] of cycle) {
      expect(evaluateTacticMatchup(a, b).delta).toBeGreaterThan(0);
      expect(evaluateTacticMatchup(b, a).delta).toBeLessThan(0);
    }
    for (const t of TACTICS) {
      expect(evaluateTacticMatchup('balanced', t).delta).toBe(0);
      expect(evaluateTacticMatchup(t, t).delta).toBe(0);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// 2D: each player's match morale leans his choices
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.79 match morale on the pitch', () => {
  it('6) confidence is morale / 3, bounded; the half-time morale wears off at the live rates', () => {
    expect(moraleToConfidence(3)).toBe(1);
    expect(moraleToConfidence(-9)).toBe(-1);
    expect(moraleToConfidence(0)).toBe(0);
    expect(driftMoraleBaseline(-1, 10)).toBeGreaterThan(-1);
    expect(driftMoraleBaseline(-1, 10)).toBeLessThanOrEqual(0);
    expect(driftMoraleBaseline(1, 10)).toBeLessThan(1);
    expect(driftMoraleBaseline(1, 10)).toBeGreaterThanOrEqual(0);
  });

  it('7) a confident player shoots and takes his man on a little more readily, a shaken one gives it simple sooner', () => {
    const doctrine = { buildUpPatience: 0.56, attackUrgency: 0, tactic: 'balanced' as TacticId };
    const high = profileWith(1);
    const flat = profileWith(0);
    const low = profileWith(-1);
    expect(resolveCarrierShootTendency(high)).toBeGreaterThan(resolveCarrierShootTendency(flat));
    expect(resolveCarrierShootTendency(low)).toBeLessThan(resolveCarrierShootTendency(flat));
    expect(resolveCarrierTakeOnTendency(high)).toBeGreaterThanOrEqual(resolveCarrierTakeOnTendency(flat));
    expect(resolveCarrierPassTendency(low, doctrine)).toBeGreaterThan(resolveCarrierPassTendency(flat, doctrine));
    // mild leans (a choice, never a buff to how well he does it)
    for (const lean of [LIVE_CONFIDENCE_SHOOT_LEAN, LIVE_CONFIDENCE_TAKE_ON_LEAN, LIVE_CONFIDENCE_PASS_LEAN]) {
      expect(lean).toBeGreaterThan(0);
      expect(lean).toBeLessThanOrEqual(0.2);
    }
  });

  it('8) the half starts on the morale it was given, and the pitch re-reads it from its own record once a minute', () => {
    const base = makeLiveSim('v1279-mor', 4);
    const striker = base.homeAgents[9].profile.playerId;
    const sim = makeLiveSim('v1279-mor', 4, { homeMorale: { [striker]: 2.4 } });
    expect(sim.homeAgents[9].profile.liveConfidence).toBeCloseTo(0.8, 2);
    expect(sim.homeAgents[3].profile.liveConfidence).toBe(0);
    // a few minutes in, the lift has faded a little (and nothing is drawn at random for it)
    let guard = 0;
    while (sim.matchMinuteFloat < 52 && guard < 60000) {
      stepPitchSim(sim, FIXED_DT);
      guard += 1;
    }
    const later = sim.homeAgents.find((a) => a.profile.playerId === striker)?.profile.liveConfidence ?? 0;
    expect(later).toBeLessThanOrEqual(0.8);
    expect(pitchLiveMoraleSrc).not.toMatch(/Math\.random|nextSimRng/);
    expect(pitchSimEngineSrc).toContain('refreshPitchLiveMorale(state, intMin);');
  });

  it('9) the broadcast hands the pitch each side\'s kick-off morale (the record before the half)', () => {
    expect(liveMatchBroadcastSrc).toContain('homeMoraleBaseline={homeMoraleBaselineForPitch}');
    expect(liveMatchBroadcastSrc).toContain('awayMoraleBaseline={awayMoraleBaselineForPitch}');
    expect(liveMatchBroadcastSrc).toContain('.filter((ev) => ev.minute < moraleKickoffStart)');
    expect(pitchMatch2dSrc).toContain('moraleBaseline: homeMoraleBaseline,');
    expect(pitchMatch2dSrc).toContain('moraleBaseline: awayMoraleBaseline,');
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// manager command reaches the role change, the resonance and the late chase
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.79 manager command links', () => {
  it('10) a sharp tactician\'s mid-match role change settles faster; an ordinary manager leaves the map as it was', () => {
    const log = [{ minute: 60, kind: 'role' as const, label: '역할 변경', playerId: 'p1', roleId: 'inside_forward' as const }];
    const map = { [getRoleFamiliarityKey('p1', 'inside_forward')]: 70 };
    const sharp = adaptLiveRoleFamiliarity(map, log, { tactical: 90, motivation: 50, crisis: 50 });
    expect(sharp?.[getRoleFamiliarityKey('p1', 'inside_forward')]).toBeGreaterThan(70);
    const plain = { tactical: 50, motivation: 50, crisis: 50 };
    expect(adaptLiveRoleFamiliarity(map, log, plain)).toBe(map);
    // a role he never played starts from the initial familiarity
    const fresh = adaptLiveRoleFamiliarity(undefined, log, { tactical: 90, motivation: 50, crisis: 50 });
    expect(fresh?.[getRoleFamiliarityKey('p1', 'inside_forward')]).toBeGreaterThan(ROLE_FAMILIARITY_INITIAL);
  });

  it('11) trailing from 75\': a motivator drives the chase harder, an ordinary one as before, nobody before 75\' or ahead', () => {
    const fiery = { tactical: 50, motivation: 90, crisis: 50 };
    expect(resolveLateChaseDrive(fiery, 80, true)).toBeCloseTo(1 + COMMAND_LATE_CHASE_SPAN, 5);
    expect(resolveLateChaseDrive({ tactical: 50, motivation: 50, crisis: 50 }, 80, true)).toBe(1);
    expect(resolveLateChaseDrive(fiery, 70, true)).toBe(1);
    expect(resolveLateChaseDrive(fiery, 80, false)).toBe(1);
    expect(matchEngineSrc).toContain('resolveLateChaseDrive(');
  });

  it('12) a resonant set-up\'s gains scale with the tactical axis (and a neutral manager reads as before)', () => {
    let checked = 0;
    for (let m = 0; m < 12 && checked === 0; m += 1) {
      const starters = squadFor(80, m % 3);
      for (const tactic of TACTICS) {
        const plan = buildAiPlayerTacticsConfig({ starters, formation: '4-3-3', tactic, managerOvr: 90, managerTraitId: null, clubTier: 'strong' } as never).config;
        const fit = (commandTactical?: number) => evaluateTacticFormationRoleFit({ starters, formation: '4-3-3', tactic, playerTactics: plan, commandTactical });
        const base = fit();
        if (base.tone !== 'resonance' || base.xgDelta <= 0) continue;
        expect(fit(50).xgDelta).toBeCloseTo(base.xgDelta, 6);
        expect(fit(90).xgDelta).toBeGreaterThan(base.xgDelta);
        expect(fit(20).xgDelta).toBeLessThan(base.xgDelta);
        checked += 1;
        break;
      }
    }
    expect(checked).toBe(1);
  });

  it('13) the live role change, the extra-time quick change and the effect-landed moments are wired', () => {
    expect(gameContextSrc).toContain('adaptLiveRoleFamiliarity(');
    expect(gameContextSrc).toContain('isEtLiveSub');
    expect(matchEngineSrc).toMatch(/newSubs\?: readonly LiveSubRecord\[\]/);
    expect(liveMatchBroadcastSrc).toContain('roleChange: { playerId');
    for (const label of ['격려 적중', '총공세 적중', '잠그기 성공', '조커 적중']) expect(liveMatchBroadcastSrc).toContain(label);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────
// screens
// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('v12.79 report, guide and compare', () => {
  it('14) the touchline report shows chances and xG before/after and the joker\'s line', () => {
    const interventions = collectMatchInterventions({
      log: [],
      liveSubs: [{ minute: 62, inPlayerName: '조커', inPlayerId: 'j', outPlayerName: 'y', outPlayerId: 'y', slotIndex: 9 }],
    });
    const events: MatchEvent[] = [
      ev({ minute: 50, type: 'save', teamId: 'them' }),
      ev({ minute: 70, type: 'goal', teamId: 'me', scorerId: 'j', xgDelta: 0.31 }),
      ev({ minute: 74, type: 'save', teamId: 'them' }),
    ];
    const [item] = computeInterventionImpacts({ interventions, events, myTeamId: 'me', endMinute: 90 });
    expect(item.joker).toEqual({ playerName: '조커', goals: 1, assists: 0 });
    expect(item.xgForBefore).toBeCloseTo(INTERVENTION_SAVE_XG_ESTIMATE, 1);
    expect(item.xgForAfter).toBeCloseTo(0.31 + INTERVENTION_SAVE_XG_ESTIMATE, 1);
    expect(postMatchReportSrc).toContain('post-match-intervention-impacts');
    // the touchline block is the card's last section
    expect(postMatchReportSrc.lastIndexOf('post-match-intervention-impacts')).toBeGreaterThan(postMatchReportSrc.lastIndexOf('</section>') - 4000);
  });

  it('15) the guide lists individual roles and each tactic\'s cost; the dashboards open the compare tab', () => {
    expect(effectsGuideSrc).toContain('개인 역할');
    expect(effectsGuideSrc).toContain('대가');
    expect(seasonDashboardSrc).toContain('comparePool');
    expect(uclDashboardSrc).toContain('comparePool');
  });
});

describe('v12.79.0 release', () => {
  it('16) patch notes, What\'s New window, guide and tutorial card', () => {
    // v12.79.1 index-based: this release stays in the window as a FEATURE entry under newer ones
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.79.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.78.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.79.0"')).toBe(isInReleaseWindow('v12.79.0'));
    expect(whatsNewSrc).not.toContain('version="v12.74.0"'); // rolled off with v12.79.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(systemGuideSrc).toContain('v12.79');
    expect(tutorialSrc).toContain('v12.79');
  });
});
