import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { FORMATIONS } from '../data/formations';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import masterySrc from '../engine/pitchBallMastery.ts?raw';
import { BALL_MASTERY_STYLES, planBallMasteryTouch, resolveBallMasteryDegree } from '../engine/pitchBallMastery';
import type { BallMasteryProfile, BallMasteryStyle } from '../engine/pitchBallMastery';
import { createPitchSimState, FIXED_DT, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  KNOCK_AND_RUN_MAX_EXTRA_M,
  SKILL_ACTOR_MAX_SPEED_MS,
  SKILL_ACTOR_OWN_TOP_MARGIN,
  SKILL_EXIT_AHEAD_SEC,
  SKILL_EXIT_BURST_END_KEEP,
  SKILL_EXIT_BURST_SEC,
  SKILL_EXIT_KNOCK_SEC,
  SKILL_EXIT_MIN_TOP_SHARE,
  resolveAgentOwnTopSpeedMs,
  resolveKnockAndRunExtra,
} from '../engine/pitchSkillBallPhysics';
import skillPhysicsSrc from '../engine/pitchSkillBallPhysics.ts?raw';
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from '../engine/pitchBallRoll';
import type { TacticId } from '../types/league';
import type { Player } from '../types/player';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

// ============================================================================
// helpers
// ============================================================================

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

function makeLiveHalf(m: number, tactic: TacticId): PitchSimState {
  const league = LEAGUES[m % 5];
  const squad = squadFor(78, m % 3);
  const opp = league.clubs[(m * 7 + 3) % league.clubs.length];
  const oppStarters = buildAiClubRoster(opp, league.id).slice(0, 11);
  const oppTactic = opp.defaultTactic ?? 'balanced';
  return createPitchSimState({
    seed: `v1269-${m}-live`,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home: { formation: '4-3-3', tactic, starters: squad, chemistry: calculateChemistry('4-3-3', squad, tactic, null), managerTraitId: null, managerOvr: 84 },
    away: {
      formation: '4-3-3',
      tactic: oppTactic,
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null),
      managerTraitId: null,
      managerOvr: 82,
    },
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

function hashSim(sim: PitchSimState): string {
  let h = 2166136261;
  const mix = (v: number) => {
    const q = Math.round(v * 1e6);
    h = Math.imul(h ^ (q & 0xffff), 16777619);
    h = Math.imul(h ^ ((q >>> 16) & 0xffff), 16777619);
  };
  for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
    mix(a.x);
    mix(a.y);
    mix(a.vx);
    mix(a.vy);
  }
  mix(sim.ball.x);
  mix(sim.ball.y);
  mix(sim.ball.ownerIdx ?? -1);
  mix(sim.possessionIsHome ? 1 : 0);
  return `${(h >>> 0).toString(16)}:${sim.homeGoalsLive}-${sim.awayGoalsLive}:${sim.simTime.toFixed(3)}`;
}

const shares = (s: BallMasteryStyle): BallMasteryProfile['shares'] =>
  Object.fromEntries(BALL_MASTERY_STYLES.map((k) => [k, k === s ? 1 : 0])) as BallMasteryProfile['shares'];

const fakeAgent = (baseMaxSpeed: number, staminaPct: number): PlayerAgentState =>
  ({ profile: { baseMaxSpeed }, staminaPct }) as unknown as PlayerAgentState;

// ============================================================================
// 1. the exit burst constants and his own top speed
// ============================================================================

describe('v12.69.0 skill exit burst (P0-1: no brake after a skill move)', () => {
  it('1. the burst lasts long enough, fades on a curve and never asks for more than his legs', () => {
    expect(SKILL_EXIT_BURST_SEC).toBeGreaterThanOrEqual(1.2);
    expect(SKILL_EXIT_BURST_END_KEEP).toBeGreaterThan(0.8);
    expect(SKILL_EXIT_BURST_END_KEEP).toBeLessThan(1);
    expect(SKILL_EXIT_MIN_TOP_SHARE).toBeGreaterThan(0.6);
    expect(SKILL_EXIT_MIN_TOP_SHARE).toBeLessThan(0.85);
    expect(SKILL_EXIT_AHEAD_SEC).toBeGreaterThan(1);
    expect(SKILL_EXIT_KNOCK_SEC).toBeGreaterThan(0.1);
    // the body never surges past his own legs during the authored move
    expect(SKILL_ACTOR_OWN_TOP_MARGIN).toBeLessThanOrEqual(1);
    expect(SKILL_ACTOR_MAX_SPEED_MS).toBeGreaterThan(14);
  });

  it('2. his own top speed rises with pace and falls when he is tired', () => {
    const quick = resolveAgentOwnTopSpeedMs(fakeAgent(0.085, 100));
    const slow = resolveAgentOwnTopSpeedMs(fakeAgent(0.07, 100));
    const tired = resolveAgentOwnTopSpeedMs(fakeAgent(0.085, 25));
    expect(quick).toBeGreaterThan(slow);
    expect(tired).toBeLessThanOrEqual(quick);
    expect(quick).toBeCloseTo(0.085 * 1.1 * PITCH_LENGTH_M, 1);
  });

  it('3. the old 0.055 hop target and the hard exit stop are gone; the burst state is set and read', () => {
    expect(skillPhysicsSrc).not.toMatch(/actor\.x \+ dir \* 0\.055/);
    expect(skillPhysicsSrc).toMatch(/actor\.skillExitTimer = SKILL_EXIT_BURST_SEC/);
    expect(skillPhysicsSrc).toMatch(/skillExitFloorM/);
    expect(skillPhysicsSrc).toMatch(/smoothStep01\(\(agent\.skillExitTimer \?\? 0\) \/ SKILL_EXIT_BURST_SEC\)/);
  });
});

// ============================================================================
// 2. knock-and-run (치달)
// ============================================================================

describe('v12.69.0 knock-and-run: a quicker man knocks it into space and runs onto it', () => {
  const base = { ownTopMs: 10.2, oppTopMs: 8.4, nearestOppM: 14, sprint01: 1 };

  it('4. continuous and monotone in his pace edge, his room and his speed', () => {
    let prev = -1;
    for (let edge = -3; edge <= 4; edge += 0.25) {
      const v = resolveKnockAndRunExtra({ ...base, ownTopMs: base.oppTopMs + edge });
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      if (prev >= 0) expect(Math.abs(v - prev) * PITCH_LENGTH_M).toBeLessThan(0.6);
      prev = v;
    }
    prev = -1;
    for (let room = 0; room <= 20; room += 0.5) {
      const v = resolveKnockAndRunExtra({ ...base, nearestOppM: room });
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
    prev = -1;
    for (let s = 0; s <= 1.0001; s += 0.05) {
      const v = resolveKnockAndRunExtra({ ...base, sprint01: s });
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
  });

  it('5. nothing with a man on him, when slower or standing; at most the cap in metres', () => {
    expect(resolveKnockAndRunExtra({ ...base, nearestOppM: 3.5 })).toBe(0);
    expect(resolveKnockAndRunExtra({ ...base, ownTopMs: base.oppTopMs - 1 })).toBe(0);
    expect(resolveKnockAndRunExtra({ ...base, sprint01: 0 })).toBe(0);
    const max = resolveKnockAndRunExtra({ ownTopMs: 12, oppTopMs: 7, nearestOppM: 30, sprint01: 1 });
    expect(max * PITCH_LENGTH_M).toBeCloseTo(KNOCK_AND_RUN_MAX_EXTRA_M, 6);
    expect(KNOCK_AND_RUN_MAX_EXTRA_M).toBeLessThanOrEqual(5);
  });

  it('6. it only runs in open grass (never on the close touches near a defender or a decision)', () => {
    expect(skillPhysicsSrc).toMatch(/const closeTouches = closeDefender \|\| decisionSoon \|\| nearTarget;/);
    expect(skillPhysicsSrc).toMatch(/if \(!closeTouches && nearestOpp\)/);
  });
});

// ============================================================================
// 3. ball mastery: degree by ability, continuous choice
// ============================================================================

describe('v12.69.0 ball mastery shows his level: closer ball, quicker touch, sharper cut', () => {
  it('7. the degree curve is monotone: better = closer knock, shorter lock, sharper turn', () => {
    let prev = resolveBallMasteryDegree(0);
    for (let q = 0.05; q <= 1.0001; q += 0.05) {
      const d = resolveBallMasteryDegree(q);
      expect(d.knock).toBeLessThan(prev.knock);
      expect(d.lock).toBeLessThan(prev.lock);
      expect(d.turn).toBeGreaterThan(prev.turn);
      expect(d.follow).toBeGreaterThan(prev.follow);
      prev = d;
    }
    // clamped outside 0..1
    expect(resolveBallMasteryDegree(-1)).toEqual(resolveBallMasteryDegree(0));
    expect(resolveBallMasteryDegree(3)).toEqual(resolveBallMasteryDegree(1));
  });

  it('8. the same touch is tighter for the better man, and every touch turns away from the man', () => {
    const ctx = { pressure01: 0.7, defenderAhead: 0.6, defenderSide: 1, speed01: 0.6 };
    for (const style of BALL_MASTERY_STYLES) {
      const lo = planBallMasteryTouch({ mastery: 0.2, shares: shares(style) }, ctx, 0.1, 0.9);
      const hi = planBallMasteryTouch({ mastery: 0.95, shares: shares(style) }, ctx, 0.1, 0.9);
      expect(hi.pose).toBe(lo.pose);
      expect(hi.knockScale).toBeLessThan(lo.knockScale);
      expect(hi.lockSec).toBeLessThan(lo.lockSec);
      expect(Math.abs(hi.turnRad)).toBeGreaterThan(Math.abs(lo.turnRad));
      expect(Math.sign(hi.turnRad)).toBe(-1);
      expect(hi.knockScale).toBeLessThanOrEqual(0.95);
    }
  });

  it('9. the low-centre burst cut ramps in with pace (no 35% speed cut-off)', () => {
    expect(masterySrc).not.toMatch(/speed01 > 0\.35/);
    const m: BallMasteryProfile = { mastery: 0.8, shares: shares('low_centre') };
    const ctx = { pressure01: 0.6, defenderAhead: 1, defenderSide: -1 };
    const burstShare = (speed01: number) => {
      let n = 0;
      for (let i = 0; i < 200; i++) if (planBallMasteryTouch(m, { ...ctx, speed01 }, 0.5, (i + 0.5) / 200).pose === 'mastery_low_burst_cut') n++;
      return n / 200;
    };
    const shares01 = [0, 0.2, 0.3, 0.36, 0.42, 0.5, 0.8].map(burstShare);
    for (let i = 1; i < shares01.length; i++) expect(shares01[i]).toBeGreaterThanOrEqual(shares01[i - 1]);
    expect(shares01[0]).toBe(0);
    // no jump of more than ~a third between two close speeds
    expect(shares01[3] - shares01[2]).toBeLessThan(0.3);
    expect(shares01[shares01.length - 1]).toBeGreaterThan(0.6);
  });
});

// ============================================================================
// 4. headless: the carrier keeps going after beating his man; the result is deterministic
// ============================================================================

describe('v12.69.0 headless live halves', () => {
  it('10. after a move that beat his man he is still quick 0.5 s later, and the burst timer was set', () => {
    const tactics: TacticId[] = ['balanced', 'possession', 'counter', 'gegenpressing'];
    const after: number[] = [];
    let timersSet = 0;
    let beats = 0;
    for (let m = 0; m < 4; m++) {
      const sim = makeLiveHalf(m, tactics[m]);
      let open: { isHome: boolean; idx: number; beat: boolean; scripted: boolean } | null = null;
      const pending: { isHome: boolean; idx: number; endT: number; done: boolean }[] = [];
      let steps = 0;
      const successes = () => Object.values(sim.stats.skillMoveSuccessById).reduce((s, v) => s + v, 0);
      let wins = successes();
      while (!sim.completed && steps < 60 * 60 * 12) {
        stepPitchSim(sim, FIXED_DT);
        steps++;
        const mv = sim.activeSkillMove;
        const winsNow = successes();
        const resolvedWin = winsNow > wins;
        wins = winsNow;
        if (mv && !open) open = { isHome: mv.isHome, idx: mv.actorIdx, beat: mv.beatDefender, scripted: Boolean(mv.allowDuringDirector && !mv.liveDuel) };
        if (open && mv) open.beat = mv.beatDefender;
        if (open && !mv) {
          const carrying = sim.possessionIsHome === open.isHome && sim.ball.ownerIdx === open.idx;
          // a highlight's scripted move hands the ball back to the highlight, not to his legs; a move the
          // highlight's own drive takes over before its last frame is not resolved here
          if (open.beat && !open.scripted && carrying && resolvedWin) {
            beats++;
            const a = (open.isHome ? sim.homeAgents : sim.awayAgents)[open.idx];
            if ((a.skillExitTimer ?? 0) > 0) timersSet++;
            pending.push({ isHome: open.isHome, idx: open.idx, endT: sim.simTime, done: false });
          }
          open = null;
        }
        for (const p of pending) {
          if (p.done || sim.simTime - p.endT < 0.5) continue;
          p.done = true;
          const a = (p.isHome ? sim.homeAgents : sim.awayAgents)[p.idx];
          const stillHis = sim.possessionIsHome === p.isHome && sim.ball.ownerIdx === p.idx;
          if (stillHis) after.push(Math.hypot(a.vx * PITCH_LENGTH_M, a.vy * PITCH_WIDTH_M));
        }
      }
    }
    expect(beats).toBeGreaterThan(3);
    // every live move that beat his man and left him on the ball hands him the burst
    expect(timersSet / beats).toBeGreaterThan(0.95);
    expect(after.length).toBeGreaterThan(2);
    const mean = after.reduce((s, v) => s + v, 0) / after.length;
    // before v12.69 the arrive brake took him from about 11 m/s to 5.6 m/s 0.75 s out of the move; now
    // he runs on (11.4 m/s mean on these four halves)
    expect(mean).toBeGreaterThan(7.5);
  }, 600_000);

  it('11. the same half is identical whether it is stepped 1, 2 or 4 ticks per frame (1x / 2x / 4x)', () => {
    const run = (perFrame: number) => {
      const sim = makeLiveHalf(7, 'balanced');
      let steps = 0;
      while (!sim.completed && steps < 60 * 90) {
        for (let k = 0; k < perFrame; k++) {
          stepPitchSim(sim, FIXED_DT);
          steps++;
        }
      }
      return hashSim(sim);
    };
    const h1 = run(1);
    expect(run(2)).toBe(h1);
    expect(run(4)).toBe(h1);
  }, 300_000);

  it('12. the new motion code uses the sim RNG only', () => {
    const exitBlock = skillPhysicsSrc.slice(skillPhysicsSrc.indexOf('export const SKILL_ACTOR_OWN_TOP_MARGIN'), skillPhysicsSrc.indexOf('export const DUEL_WINNER_BURST_MS'));
    expect(exitBlock.length).toBeGreaterThan(200);
    expect(exitBlock).not.toMatch(/Math\.random/);
    expect(masterySrc).not.toMatch(/Math\.random/);
    const knockBlock = skillPhysicsSrc.slice(skillPhysicsSrc.indexOf('export const KNOCK_AND_RUN_MAX_EXTRA_M'), skillPhysicsSrc.indexOf('export function isDribbleTouchPoseFree'));
    expect(knockBlock).not.toMatch(/Math\.random/);
  });
});

// ============================================================================
// 5. release
// ============================================================================

describe('v12.69.0 release', () => {
  it('13. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.69.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.68.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.69.0"')).toBe(isInReleaseWindow('v12.69.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.64.0"'); // rolled off with v12.69.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['개인기', '치달', '4.5m', '1.4초']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('개인기 뒤에도 이어지는 질주 (v12.69)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.69.0: 개인기 뒤에도 이어지는 질주'),
      tutorialSrc.indexOf('v12.68.0: 역제안까지 계산한 예산 필터'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
