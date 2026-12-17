import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import type { UserMatchContext } from '../engine/matchEngine';
import {
  PITCH_SPRITE_ACTION_SPECS,
  PITCH_SPRITE_CELL_W,
  resolvePitchSpriteHeldBallAnchor,
} from '../engine/pitchPixelSprites';
import { createPitchSimState, FIXED_DT, indexMatchEventsWithStableKeys, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchLiveMoment, PitchSimState, PitchSpriteAction } from '../engine/pitchSimTypes';
import {
  KEEPER_CATCH_CONTACT_TIMER,
  REACT_SLIDE_REACH_M,
  REACT_STRETCH_MAX_M,
  resolveReactLungeDelaySec,
} from '../engine/pitchSkillBallPhysics';
import { makePlayerAppearance } from '../types/appearance';
import type { Club, Fixture, MatchEvent, TacticId } from '../types/league';
import type { Player } from '../types/player';
import { NOTES_SINCE_V1260, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

const KEEPER_STRIP_TIMER_RATE = 1.4;

const LOOKS = [
  makePlayerAppearance('S', 2, 'short_neat', 'black', 'normal'),
  makePlayerAppearance('M', 3, 'spiky', 'dark_brown', 'normal'),
  makePlayerAppearance('L', 5, 'afro', 'black', 'normal'),
];

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function squadFor(offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pool = ALL_PLAYERS.filter((p) => p.ovr >= 82).slice(offset * 13);
    const pick =
      pool.find((p) => !used.has(p.id) && p.mainPositions?.[0] === slot.subPosition) ??
      pool.find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[idx];
    used.add(pick.id);
    return pick;
  });
}

/** One half of a real fixture: the 2D match either decides it (live) or plays the record (scripted). */
function makeHalf(params: {
  m: number;
  tactic: TacticId;
  liveResolve: boolean;
  extraEvents?: (squad: Player[]) => { key: string; event: MatchEvent }[];
}): PitchSimState {
  const { m, tactic, liveResolve } = params;
  const league = LEAGUES[m % 3];
  const squad = squadFor(m % 4);
  const opp = league.clubs[(m * 3 + 1) % league.clubs.length];
  const oppRoster = buildAiClubRoster(opp, league.id);
  const oppStarters = oppRoster.slice(0, 11);
  const userClub: Club = {
    ...league.clubs[league.clubs.length - 1],
    id: USER_CLUB_ID,
    isUser: true,
    formation: '4-3-3',
    defaultTactic: tactic,
  };
  const chem = calculateChemistry('4-3-3', squad, tactic, null);
  const ratings = calculateTeamRatings('4-3-3', squad, chem.total ?? 60, null);
  const fixture = { id: `v1255-${m}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: opp.id, played: false } as Fixture;
  const res = simulateMatch(
    fixture,
    userClub,
    opp,
    squad,
    oppRoster,
    {
      userClubId: USER_CLUB_ID,
      starters: squad,
      formation: '4-3-3',
      tactic,
      chemistry: chem.total ?? 60,
      ratings,
      managerTraitId: null,
    } as unknown as UserMatchContext,
    seeded(9100 + m * 977),
  );
  const indexed = indexMatchEventsWithStableKeys(res.events);
  const recorded = indexed.filter(({ ev }) => ev.half === 1).map(({ ev, key }) => ({ key, event: ev }));
  const events = [...recorded, ...(params.extraEvents?.(squad) ?? [])].sort(
    (a, b) => a.event.minute - b.event.minute,
  );
  const oppTactic = opp.defaultTactic ?? 'balanced';
  return createPitchSimState({
    seed: `${fixture.id}-h1-${liveResolve ? 'live' : 'scripted'}`,
    homeTeamId: USER_CLUB_ID,
    awayTeamId: opp.id,
    home: { formation: '4-3-3', tactic, starters: squad, chemistry: chem, managerTraitId: null, managerOvr: 85 },
    away: {
      formation: '4-3-3',
      tactic: oppTactic,
      starters: oppStarters,
      chemistry: calculateChemistry('4-3-3', oppStarters, oppTactic, null),
      managerTraitId: null,
      managerOvr: 83,
    },
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: res.homePossession,
    homeShotsTarget: Math.round(res.homeShots / 2),
    awayShotsTarget: Math.round(res.awayShots / 2),
    homeShotsOnTargetTarget: Math.round(res.homeShotsOnTarget / 2),
    awayShotsOnTargetTarget: Math.round(res.awayShotsOnTarget / 2),
    homeXgTarget: res.homeXg / 2,
    awayXgTarget: res.awayXg / 2,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve,
    events: liveResolve ? recorded : events,
    preHandledKeys: [],
  } as never);
}

const cornerGoal = (key: string, minute: number, teamId: string, scorer: Player, assist: Player) => ({
  key,
  event: {
    minute,
    half: 1 as const,
    type: 'goal' as const,
    teamId,
    scorerId: scorer.id,
    scorerName: scorer.name,
    assistId: assist.id,
    assistName: assist.name,
    description: `${scorer.name} 코너킥 헤더 골!`,
    highlightPattern: 'corner_kick' as const,
    attackRoute: 'corner_header' as const,
  },
});

// ============================================================================
// 1. Keeper hands: the ball is in the gloves
// ============================================================================

describe('v12.55 keeper hands', () => {
  it('1. a catch strip starts on the frame the gloves meet the ball, never on its ready frame', () => {
    const poses = Object.keys(KEEPER_CATCH_CONTACT_TIMER) as PitchSpriteAction[];
    // v12.58 + the diving catch (gloves meet the ball at full stretch, frame 4 of 10)
    expect(poses.sort()).toEqual(['gk_dive', 'gk_dive_catch', 'gk_high_claim', 'gk_low_collapse_save', 'gk_low_scoop_collect', 'gk_mid_catch']);
    for (const pose of poses) {
      const spec = PITCH_SPRITE_ACTION_SPECS[pose];
      const timer = KEEPER_CATCH_CONTACT_TIMER[pose]!;
      const progress = timer / (spec.durationSec * KEEPER_STRIP_TIMER_RATE);
      const frame = progress * spec.frameCount;
      // a whole frame of the strip, past the first and before the last
      expect(Math.abs(frame - Math.round(frame)), `${pose} ${spec.frameCount}f @${frame}`).toBeLessThan(1e-9);
      expect(Math.round(frame)).toBeGreaterThanOrEqual(2);
      expect(Math.round(frame)).toBeLessThan(spec.frameCount - 1);
    }
  });

  it('2. carrying the ball, both gloves are on it and the near glove is drawn over it (every look, both facings)', () => {
    const cradles: PitchSpriteAction[] = ['gk_hold_walk_cradle', 'gk_getup_with_ball'];
    for (const look of LOOKS) {
      for (const action of cradles) {
        const spec = PITCH_SPRITE_ACTION_SPECS[action];
        for (let f = 0; f < spec.frameCount; f += 1) {
          const frameIndex = spec.frames[f].frameIndex;
          const a = resolvePitchSpriteHeldBallAnchor(look, frameIndex, 0);
          expect(a.grips.length, `${look.height} ${action} #${f}`).toBeGreaterThanOrEqual(1);
          for (const g of a.grips) expect(Math.hypot(g.x - a.x, g.y - a.y)).toBeLessThanOrEqual(7.75);
          // inside the cell, at chest height (not at the feet, not over the head)
          expect(a.x).toBeGreaterThan(4);
          expect(a.x).toBeLessThan(PITCH_SPRITE_CELL_W - 4);
          // the mirrored row flips the ball and the gloves with the body
          const m = resolvePitchSpriteHeldBallAnchor(look, frameIndex, 1);
          expect(m.x).toBeCloseTo(PITCH_SPRITE_CELL_W - 1 - a.x, 6);
          expect(m.y).toBe(a.y);
          expect(m.grips.map((g) => g.x)).toEqual(a.grips.map((g) => PITCH_SPRITE_CELL_W - 1 - g.x));
        }
      }
    }
  });

  it('3. the catch strips end in the same two-handed cradle he carries the ball in', () => {
    const look = LOOKS[1];
    const carry = resolvePitchSpriteHeldBallAnchor(look, PITCH_SPRITE_ACTION_SPECS.gk_hold_walk_cradle.frames[0].frameIndex, 0);
    for (const action of ['gk_mid_catch', 'gk_high_claim', 'gk_low_scoop_collect'] as PitchSpriteAction[]) {
      const spec = PITCH_SPRITE_ACTION_SPECS[action];
      const last = resolvePitchSpriteHeldBallAnchor(look, spec.frames[spec.frameCount - 1].frameIndex, 0);
      expect(last.grips.length, action).toBeGreaterThanOrEqual(1);
      expect(Math.hypot(last.x - carry.x, last.y - carry.y), action).toBeLessThanOrEqual(3);
    }
  });

  it('4. the 2D view draws the held ball between the gloves and the gloves over it, with afterimages off at 4x', () => {
    expect(pitchMatch2dSrc).toContain('resolvePitchSpriteHeldBallAnchor');
    expect(pitchMatch2dSrc).toContain('drawBakedPitchSpriteGlovePatch');
    expect(pitchMatch2dSrc).toContain('HELD_BALL_DRAW_SCALE');
    expect(pitchMatch2dSrc).toContain('AGENT_GHOST_SLOTS');
    expect(pitchMatch2dSrc).not.toMatch(/zoom:/);
  });
});

// ============================================================================
// 2. Reflex lunges, corners, and a match nobody wrote in advance
// ============================================================================

function playOut(sim: PitchSimState, onStep?: (prevMoment: PitchLiveMoment | null) => void): void {
  let guard = 0;
  while (!sim.completed && guard < 60 * 600) {
    guard += 1;
    const prevMoment = sim.liveMoment;
    stepPitchSim(sim, FIXED_DT);
    onStep?.(prevMoment);
  }
  expect(sim.completed).toBe(true);
}

describe('v12.55 reflexes, corners and the live half', () => {
  it('5. reflex lunges read the pass: a slide only for a ball inside reach, quicker for a sharper defender', () => {
    expect(REACT_STRETCH_MAX_M).toBeLessThan(REACT_SLIDE_REACH_M);
    expect(REACT_SLIDE_REACH_M).toBeLessThanOrEqual(2.4);
    const sim = makeHalf({ m: 0, tactic: 'balanced', liveResolve: true });
    const sharp = sim.awayAgents.reduce((b, a) => (a.profile.attrs.def > b.profile.attrs.def ? a : b));
    const slack = sim.awayAgents.reduce((b, a) => (a.profile.attrs.def < b.profile.attrs.def ? a : b));
    expect(resolveReactLungeDelaySec(sharp)).toBeLessThanOrEqual(resolveReactLungeDelaySec(slack));
    for (const a of [...sim.homeAgents, ...sim.awayAgents]) {
      const d = resolveReactLungeDelaySec(a);
      expect(d).toBeGreaterThanOrEqual(0.1);
      expect(d).toBeLessThanOrEqual(0.26);
    }
  });

  it('6. a scripted (multiplayer) half keeps its own defending and whistles no phantom corner', () => {
    const sim = makeHalf({
      m: 1,
      tactic: 'wingplay',
      liveResolve: false,
      extraEvents: (squad) => [cornerGoal('v1255-corner-h', 12, USER_CLUB_ID, squad[9], squad[7])],
    });
    let cornerCues = 0;
    let jumps = 0;
    let prevKey = '';
    let prevPhase: string | undefined;
    let guard = 0;
    while (!sim.completed && guard < 60 * 600) {
      guard += 1;
      const bx = sim.ball.x;
      const by = sim.ball.y;
      stepPitchSim(sim, FIXED_DT);
      const dc = sim.director;
      if (dc && dc.pattern === 'corner_kick') {
        if (dc.key !== prevKey) {
          prevKey = dc.key;
          cornerCues += 1;
        }
        if (dc.earnPhase === 'whistle' && prevPhase !== 'whistle' && dc.setPieceSpot) {
          // the corner is given where the ball went out, not somewhere else on the pitch
          const jump = Math.hypot((dc.setPieceSpot.x - bx) * 105, (dc.setPieceSpot.y - by) * 68);
          if (jump > 25) jumps += 1;
        }
        prevPhase = dc.earnPhase;
      } else prevPhase = undefined;
    }
    expect(sim.completed).toBe(true);
    expect(cornerCues).toBeGreaterThanOrEqual(1);
    expect(sim.stats.phantomCornerWhistles ?? 0).toBe(0);
    expect(jumps).toBe(0);
    expect((sim.stats.reactSlides ?? 0) + (sim.stats.reactStretches ?? 0)).toBe(0);
  }, 120_000);

  it('7. a live half: no corner cue, every slow-motion starts undecided, lunges happen and the goals are the pitch goals', () => {
    let lunges = 0;
    let moments = 0;
    let decidedAtStart = 0;
    let cornerCues = 0;
    let goalsOnPitch = 0;
    let goalsLogged = 0;
    for (const [m, tactic] of [
      [2, 'possession'],
      [3, 'counter'],
    ] as const) {
      const sim = makeHalf({ m, tactic, liveResolve: true });
      playOut(sim, (prevMoment) => {
        if (sim.liveMoment && sim.liveMoment !== prevMoment) {
          moments += 1;
          if (sim.liveMoment.outcome !== null) decidedAtStart += 1;
        }
        if (sim.director?.pattern === 'corner_kick') cornerCues += 1;
      });
      lunges += (sim.stats.reactSlides ?? 0) + (sim.stats.reactStretches ?? 0);
      goalsOnPitch += sim.homeGoalsLive + sim.awayGoalsLive;
      goalsLogged += sim.liveEvents.filter(({ event }) => event.type === 'goal').length;
      expect(sim.stats.phantomCornerWhistles ?? 0).toBe(0);
    }
    expect(cornerCues).toBe(0);
    expect(moments).toBeGreaterThanOrEqual(2);
    expect(decidedAtStart).toBe(0);
    expect(lunges).toBeGreaterThanOrEqual(2);
    expect(goalsLogged).toBe(goalsOnPitch);
  }, 180_000);
});

// ============================================================================
// 3. Release
// ============================================================================

describe('v12.55.0 release', () => {
  it('8. v12.55.0 stays in the notes and the 5-tab update window under v12.57.0, the guides in step', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 5].version).toBe('v12.55.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 5].tag).toBe('FEATURE');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 6].version).toBe('v12.54.0');
    expect(PATCH_NOTES[NOTES_SINCE_V1260 + 6].tag).toBe('FEATURE');
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).not.toContain('version="v12.55.0"'); // rolled off with v12.60.0
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    // the v12.50.0 tab rolled off the popup (it lives on in the full patch notes)
    expect(whatsNewSrc).not.toContain('version="v12.50.0"');
    expect(PATCH_NOTES.some((n) => n.version === 'v12.50.0')).toBe(true);
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const text = [PATCH_NOTES[NOTES_SINCE_V1260 + 5].codename, PATCH_NOTES[NOTES_SINCE_V1260 + 5].summary, ...PATCH_NOTES[NOTES_SINCE_V1260 + 5].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(text).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(whatsNewSrc).not.toMatch(/backdrop-blur|zoom:/);
    // guides: the live result, the slow-motion and the multiplayer exception
    expect(systemGuideSrc).toContain('플레이가 정하는 결과');
    expect(systemGuideSrc).toContain('슬로우 하이라이트');
    expect(systemGuideSrc).toContain('멀티 리그');
    expect(tutorialSrc).toContain('SLOW · 1대1 찬스');
  });
});
