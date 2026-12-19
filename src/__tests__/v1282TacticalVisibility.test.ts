import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import reportCardSrc from '../components/tactics/PostMatchTacticsReportCard.tsx?raw';
import pitchMatchSrc from '../components/league/PitchMatch2D.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { FORMATIONS } from '../data/formations';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { calculateChemistry } from '../engine/chemistryEngine';
import { ALL_PLAYERS, buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import {
  buildFocalTacticTrace,
  extractPitchSideTrace,
  mergeLivePitchTrace,
  TACTIC_TRACE_MIN_TEAM_TOUCHES,
} from '../engine/liveTacticTrace';
import {
  LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK,
  LIVE_FINAL_BALL_FOCAL_FINISH_PREF,
  pickLiveFinalBall,
  resolveLiveFinalBallFocalPref,
} from '../engine/pitchDirectorReach';
import { estimateLiveShotXg } from '../engine/pitchLiveResolve';
import { computeOffsideLineX, isInOffsidePosition } from '../engine/pitchOffsideEngine';
import { createPitchSimState, FIXED_DT, LIVE_CUE_FOCAL_SOLO_MULT, resolveLiveCueSoloFocalMult, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState, PitchSimTeamInput, PlayerAgentState } from '../engine/pitchSimTypes';
import {
  FOCAL_FINISH_EXTRA_PASS_VALUE,
  FOCAL_FINISH_POCKET_LANES,
  FOCAL_ISO_TAKE_ON_BONUS,
  findFocalFinisherIdx,
  pickFocalFinishPocketY,
  resolveFocalIsoTakeOnBonus,
  resolveStyleWidthTargetY,
  STYLE_WIDTH_TARGET_PULL_PER_LEVEL,
} from '../engine/pitchTacticalAiEngine';
import type { LivePitchTrace } from '../types/league';
import type { Player } from '../types/player';
import { createDefaultPlayerTacticsConfig } from '../types/tactics';
import type { FocalPointMode } from '../types/tactics';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';

function squad(target: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot) => {
    const pool = ALL_PLAYERS.filter((p) => !p.isLegend && Math.abs(p.ovr - target) <= 1 && !used.has(p.id) && (p.age ?? 27) <= 31);
    const pick = pool.find((p) => p.mainPositions?.[0] === slot.subPosition) ?? pool.find((p) => p.position === slot.position) ?? pool[0];
    used.add(pick.id);
    return pick;
  });
}

function makeHalf(seed: string, focal: { slot: number; mode: FocalPointMode } | null): { sim: PitchSimState; xi: Player[] } {
  const xi = squad(84);
  const league = LEAGUES[0];
  const opp = league.clubs[3];
  const oppXi = buildAiClubRoster(opp, league.id).slice(0, 11);
  const pt = focal ? { ...createDefaultPlayerTacticsConfig(), focalPoint: { playerId: xi[focal.slot].id, mode: focal.mode } } : null;
  const mk = (st: Player[], f: string, p: unknown) =>
    ({
      formation: f,
      tactic: 'balanced',
      starters: st,
      chemistry: calculateChemistry(f as '4-3-3', st, 'balanced', null),
      managerTraitId: null,
      managerOvr: 84,
      teamStyle: null,
      playerTactics: p,
      touchlineDirectives: { tempo: 'balanced', manMark: null, focus: null },
    }) as unknown as PitchSimTeamInput;
  const sim = createPitchSimState({
    seed,
    homeTeamId: 'user',
    awayTeamId: opp.id,
    home: mk(xi, '4-3-3', pt),
    away: mk(oppXi, opp.formation, null),
    startMinute: 0,
    endMinute: 45,
    half: 1,
    targetHomePossession: 52,
    homeShotsTarget: 7,
    awayShotsTarget: 6,
    homeShotsOnTargetTarget: 3,
    awayShotsOnTargetTarget: 2,
    homeXgTarget: 0.8,
    awayXgTarget: 0.65,
    homeGoalsSoFar: 0,
    awayGoalsSoFar: 0,
    liveResolve: true,
    events: [],
    preHandledKeys: [],
  } as never);
  return { sim, xi };
}

function place(a: PlayerAgentState, x: number, y: number): void {
  a.x = x;
  a.y = y;
  a.vx = 0;
  a.vy = 0;
}

describe('v12.82 the finishing focal point gets the ball when he is on', () => {
  it('1) the passer looks for him first and plays him in a beat tighter (anyone else as before)', () => {
    expect(resolveLiveFinalBallFocalPref({ isFocalPoint: true, focalMode: 'finish' })).toBe(LIVE_FINAL_BALL_FOCAL_FINISH_PREF);
    expect(resolveLiveFinalBallFocalPref({ isFocalPoint: true, focalMode: 'iso_crack' })).toBe(1);
    expect(resolveLiveFinalBallFocalPref({ isFocalPoint: false, focalMode: null })).toBe(1);
    expect(LIVE_FINAL_BALL_FOCAL_FINISH_PREF).toBeGreaterThan(1);
    expect(LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK).toBeGreaterThan(0);
    expect(LIVE_FINAL_BALL_FOCAL_FINISH_MARGIN_SLACK).toBeLessThan(0.3);
    // the extra pass across in the box reads him as a little better (who gets it, never how well)
    expect(FOCAL_FINISH_EXTRA_PASS_VALUE).toBeGreaterThan(1);
    expect(FOCAL_FINISH_EXTRA_PASS_VALUE).toBeLessThan(1.3);
  });

  it('2) a striker marked tight is found only as the focal finisher; a free one either way', () => {
    const { sim } = makeHalf('v1282-fb', null);
    const atk = sim.homeAgents;
    const def = sim.awayAgents;
    const passer = atk[7];
    const st = atk[9];
    // everyone else is out of the picture: team-mates deep in their own half, defenders far away
    for (const a of atk) if (a !== passer && a !== st && a.slotIndex !== 0) place(a, 0.3, 0.2 + a.slotIndex * 0.05);
    for (const d of def) if (d.slotIndex !== 0) place(d, 0.6, 0.1 + d.slotIndex * 0.07);
    place(def[0], 0.98, 0.5);
    place(passer, 0.66, 0.5);
    sim.ball.x = passer.x + 0.008;
    sim.ball.y = passer.y;
    sim.ball.z = 0;
    const marker = def[2];
    const run = (focal: boolean, gapM: number) => {
      st.profile = { ...st.profile, isFocalPoint: focal, focalMode: focal ? 'finish' : null };
      place(st, 0.8, 0.46);
      // his marker goal-side of him, `gapM` metres away (along the pitch)
      place(marker, 0.8 + gapM / 105, 0.46);
      const lineX = computeOffsideLineX(def, sim.ball.x, true);
      return pickLiveFinalBall({
        from: sim.ball,
        fromZ: 0,
        passer,
        attackers: atk,
        defenders: def,
        attackIsHome: true,
        minMargin: 0.06,
        maxRollDist: 0.4,
        preferIdx: -1,
        isOnside: (a) => !isInOffsidePosition(a.x, lineX, true),
        chanceAt: (x, y, aerial) => estimateLiveShotXg({ isHome: true, x, y, header: aerial }),
        receiverSpeedOf: (a) => Math.max(0.08, a.profile.baseMaxSpeed) * 1.1,
      });
    };
    let onlyFocal = 0;
    for (let g = 0.4; g <= 8; g += 0.2) {
      const plain = run(false, g);
      const focal = run(true, g);
      // never fewer balls into him as the focal finisher
      if (plain?.receiverIdx === 9) expect(focal?.receiverIdx).toBe(9);
      if (focal?.receiverIdx === 9 && plain?.receiverIdx !== 9) onlyFocal += 1;
    }
    expect(onlyFocal).toBeGreaterThan(0);
  });

  it('3) his box run hunts the pocket between the centre-backs', () => {
    const { sim: s0 } = makeHalf('v1282-find', { slot: 9, mode: 'finish' });
    expect(findFocalFinisherIdx(s0.homeAgents, 7)).toBe(9);
    expect(findFocalFinisherIdx(s0.homeAgents, 9)).toBe(-1); // never the carrier himself
    expect(findFocalFinisherIdx(s0.awayAgents, 7)).toBe(-1);
    const { sim } = makeHalf('v1282-pocket', null);
    const def = sim.awayAgents;
    for (const d of def) if (d.slotIndex !== 0) place(d, 0.3, 0.1 + d.slotIndex * 0.07);
    // two centre-backs on the centre and the left post: the open lane is the right one
    place(def[2], 0.85, 0.5);
    place(def[3], 0.85, 0.4);
    const y = pickFocalFinishPocketY(true, def);
    expect(FOCAL_FINISH_POCKET_LANES).toContain(y);
    expect(y).toBeGreaterThan(0.55);
    // nobody there: the centre
    for (const d of def) if (d.slotIndex !== 0) place(d, 0.3, 0.1 + d.slotIndex * 0.07);
    expect(pickFocalFinishPocketY(true, def)).toBe(0.5);
  });
});

describe('v12.82 the 1v1 focal point takes his man on out wide', () => {
  it('4a) isolated out wide with no cover behind his man: he goes at him more; nobody else, nowhere else', () => {
    const iso = { isFocalPoint: true, focalMode: 'iso_crack' as const };
    expect(resolveFocalIsoTakeOnBonus(iso, 0.85, false)).toBe(FOCAL_ISO_TAKE_ON_BONUS);
    expect(resolveFocalIsoTakeOnBonus(iso, 0.15, false)).toBe(FOCAL_ISO_TAKE_ON_BONUS);
    expect(resolveFocalIsoTakeOnBonus(iso, 0.55, false)).toBe(0); // in the middle
    expect(resolveFocalIsoTakeOnBonus(iso, 0.85, true)).toBe(0); // a man covering behind
    expect(resolveFocalIsoTakeOnBonus({ isFocalPoint: true, focalMode: 'finish' }, 0.85, false)).toBe(0);
    expect(resolveFocalIsoTakeOnBonus({ isFocalPoint: false, focalMode: null }, 0.85, false)).toBe(0);
    // the solo run of a live move is his more often when he has it
    expect(resolveLiveCueSoloFocalMult(iso)).toBe(LIVE_CUE_FOCAL_SOLO_MULT);
    expect(resolveLiveCueSoloFocalMult({ isFocalPoint: true, focalMode: 'finish' })).toBe(1);
    expect(LIVE_CUE_FOCAL_SOLO_MULT).toBeGreaterThan(1);
  });
});

describe('v12.82 the width style moves the wide men', () => {
  it('4) wide takes a winger / full-back toward the touchline, narrow brings him in; others untouched', () => {
    const pull2 = STYLE_WIDTH_TARGET_PULL_PER_LEVEL * 2;
    expect(resolveStyleWidthTargetY(0.75, 'RW', 0)).toBe(0.75);
    expect(resolveStyleWidthTargetY(0.75, 'CM', 2)).toBe(0.75);
    expect(resolveStyleWidthTargetY(0.75, 'ST', -2)).toBe(0.75);
    // RW at 0.25 off the centre, wide lane 0.43 off it
    expect(resolveStyleWidthTargetY(0.75, 'RW', 2)).toBeCloseTo(0.5 + 0.25 + (0.43 - 0.25) * pull2, 6);
    expect(resolveStyleWidthTargetY(0.25, 'LW', 2)).toBeCloseTo(0.5 - (0.25 + (0.43 - 0.25) * pull2), 6);
    // narrow: toward the half-space edge (0.2 off the centre for a winger, 0.26 for a full-back)
    expect(resolveStyleWidthTargetY(0.8, 'RW', -2)).toBeCloseTo(0.5 + 0.3 + (0.2 - 0.3) * pull2, 6);
    expect(resolveStyleWidthTargetY(0.15, 'LB', -2)).toBeCloseTo(0.5 - (0.35 + (0.26 - 0.35) * pull2), 6);
    // never past the lane: already out wide / already inside stays put
    expect(resolveStyleWidthTargetY(0.95, 'RW', 2)).toBe(0.95);
    expect(resolveStyleWidthTargetY(0.6, 'RB', -2)).toBe(0.6);
    // a half step is a smaller move
    const half = resolveStyleWidthTargetY(0.75, 'RW', 1);
    expect(half).toBeGreaterThan(0.75);
    expect(half).toBeLessThan(resolveStyleWidthTargetY(0.75, 'RW', 2));
  });
});

describe('v12.82 my tactical trace after the match', () => {
  const trace = (rows: Record<string, [number, number, number, number]>): LivePitchTrace => {
    const byPlayerId: LivePitchTrace['byPlayerId'] = {};
    let teamTouches = 0;
    let teamShots = 0;
    for (const [id, [touches, passes, shots, takeOns]] of Object.entries(rows)) {
      byPlayerId[id] = { touches, passes, shots, takeOns };
      teamTouches += touches;
      teamShots += shots;
    }
    return { byPlayerId, teamTouches, teamShots };
  };

  it('5) the focal point\'s share of the touches and his output, summed over the halves', () => {
    const h1 = trace({ st: [9, 5, 3, 0], cm: [20, 18, 1, 0], lw: [11, 6, 1, 2] });
    const h2 = trace({ st: [9, 4, 2, 1], cm: [22, 20, 0, 0], sub: [9, 5, 1, 1] });
    const both = mergeLivePitchTrace(h1, h2);
    expect(both?.teamTouches).toBe(80);
    expect(both?.teamShots).toBe(8);
    expect(both?.byPlayerId.st).toEqual({ touches: 18, passes: 9, shots: 5, takeOns: 1 });
    expect(both?.byPlayerId.sub).toEqual({ touches: 9, passes: 5, shots: 1, takeOns: 1 });
    // the merge never writes into its inputs
    expect(h1.byPlayerId.st.touches).toBe(9);
    expect(mergeLivePitchTrace(null, null)).toBeNull();
    expect(mergeLivePitchTrace(h1, null)?.teamTouches).toBe(40);

    const line = buildFocalTacticTrace({ trace: both, focalPoint: { playerId: 'st', mode: 'finish' }, playerName: '홀란' });
    expect(line).toEqual({
      playerId: 'st',
      playerName: '홀란',
      mode: 'finish',
      touchSharePct: 23,
      shots: 5,
      teamShots: 8,
      takeOns: 1,
      passes: 9,
    });
    // nothing to show: no focal point, he never played, or the 2D was skipped
    expect(buildFocalTacticTrace({ trace: both, focalPoint: null, playerName: null })).toBeNull();
    expect(buildFocalTacticTrace({ trace: both, focalPoint: { playerId: 'x', mode: 'finish' }, playerName: 'x' })).toBeNull();
    const tiny = trace({ st: [2, 1, 0, 0], cm: [TACTIC_TRACE_MIN_TEAM_TOUCHES - 3, 1, 0, 0] });
    expect(buildFocalTacticTrace({ trace: tiny, focalPoint: { playerId: 'st', mode: 'finish' }, playerName: 'a' })).toBeNull();
  });

  it('6) a real 2D half: the trace counts the pitch, a 1v1 focal point\'s solo duels count as take-ons', () => {
    const { sim, xi } = makeHalf('v1282-trace', { slot: 8, mode: 'iso_crack' });
    for (let g = 0; g < 200000 && !sim.completed; g += 1) stepPitchSim(sim, FIXED_DT);
    const tr = extractPitchSideTrace(sim, true);
    const outfield = sim.homeAgents.filter((a) => a.slotIndex !== 0);
    expect(tr.teamTouches).toBe(outfield.reduce((s, a) => s + sim.stats.touchesBySlotHome[a.slotIndex], 0));
    expect(tr.teamShots).toBe(sim.stats.openPlayShotsBySlotHome.reduce((s, v) => s + v, 0));
    expect(tr.byPlayerId[xi[8].id].takeOns).toBe(sim.stats.takeOnsBySlotHome[8]);
    expect(tr.teamTouches).toBeGreaterThanOrEqual(TACTIC_TRACE_MIN_TEAM_TOUCHES);
    const line = buildFocalTacticTrace({ trace: tr, focalPoint: { playerId: xi[8].id, mode: 'iso_crack' }, playerName: xi[8].name });
    expect(line?.touchSharePct).toBeGreaterThan(0);
    expect(line?.touchSharePct).toBeLessThan(60);
  }, 120000);

  it('7) the card shows one short numbers line; the trace reaches it from the live halves', () => {
    expect(reportCardSrc).toContain('post-match-tactic-trace');
    expect(reportCardSrc).toContain('내 전술 흔적');
    expect(reportCardSrc).toContain('터치');
    expect(reportCardSrc).toContain('돌파');
    expect(reportCardSrc).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(pitchMatchSrc).toContain('mergeLivePitchTrace');
    expect(pitchMatchSrc).toContain('extractPitchSideTrace');
    expect(gameContextSrc).toContain('buildFocalTacticTrace');
    expect(gameContextSrc).toContain('liveTrace');
  });
});

describe('v12.82.0 release', () => {
  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.82.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.81.0');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.82.0"')).toBe(isInReleaseWindow('v12.82.0'));
    expect(whatsNewSrc).not.toContain('version="v12.78.0"'); // rolled off with v12.82.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(note).toContain('내 전술 흔적');
    expect(note).toContain('중심축');
  });
});
