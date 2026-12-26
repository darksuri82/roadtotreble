import { describe, expect, it } from 'vitest';
import guideModalSrc from '../components/tactics/PlayerRoleGuideModal.tsx?raw';
import guideDataSrc from '../components/tactics/playerRoleGuideData.ts?raw';
import playerTacticsPanelSrc from '../components/tactics/PlayerTacticsPanel.tsx?raw';
import rolePickerSrc from '../components/tactics/RolePickerModal.tsx?raw';
import tacticsGuideSrc from '../components/common/TacticsGuideModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import matchDayRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import postMatchReportSrc from '../components/tactics/PostMatchTacticsReportCard.tsx?raw';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import {
  getHairStyleOptionsForGender,
  resolveManagerRigSourceFromAvatar,
} from '../components/common/PixelManagerAvatar';
import {
  getRoleCounterEdges,
  getRoleCounterThreats,
  ROLE_COUNTER_CHEAT_SHEET,
  ROLE_GUIDE_COMBOS,
  ROLE_GUIDE_USE_CASE,
} from '../components/tactics/playerRoleGuideData';
import { ROLE_CHIP_SHORT_LABELS } from '../components/tactics/playerTacticsUiMeta';
import { FORMATIONS } from '../data/formations';
import { evaluateSharedClubHeritage, getPlayerAllClubs } from '../data/formerClubs';
import { CURRENT_APP_VERSION } from '../data/patchNotes';
import {
  AI_ACE_MARK_MIN_OVR,
  evaluateFocalPointStreakRead,
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
  getAiRoleImpactScale,
  resolveAiAceMark,
} from '../engine/aiPlayerTacticsEngine';
import { getPlayerAttributes } from '../engine/attributeEngine';
import { applySlotSynergiesToStarters, calculateChemistry } from '../engine/chemistryEngine';
import {
  bakeManagerFrameGrid,
  FEMALE_MANAGER_HAIRS,
  MALE_MANAGER_HAIRS,
  MANAGER_RIG_CELL,
  managerHeadJoint,
} from '../engine/clubhouseManagerRig';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { hashPixelGrid } from '../engine/pitchPixelSprites';
import {
  resolveRoleCarryLean,
  resolveRolePassLean,
  resolveRoleShotLean,
  resolveRoleTakeOnLean,
} from '../engine/pitchEpvDecision';
import { createPitchSimState, stepPitchSim } from '../engine/pitchSimEngine';
import type { PitchSimState } from '../engine/pitchSimTypes';
import {
  LINE_KEEPER_DEPTH_MAX,
  LINE_KEEPER_DEPTH_MIN,
  SWEEPER_KEEPER_DEPTH_MAX,
  SWEEPER_KEEPER_DEPTH_MIN,
} from '../engine/pitchTacticalParams';
import { ANCHOR_SHADOW_BLEND } from '../engine/pitchTacticalAiEngine';
import {
  getRoleCounterDelta,
  ROLE_COUNTER_PAIRS,
} from '../engine/playerRoleTacticsEngine';
import { ROLE_KEY_GROWTH_STATS } from '../engine/roleDevelopmentEngine';
import type { ManagerAvatarConfig, PlayerSlotSynergy } from '../types/game';
import type { Player } from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  isGoalkeeperRoleId,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  type PlayerRoleId,
  type PlayerTacticsConfig,
} from '../types/tactics';
import { RELEASE_LATEST } from './releaseWindow';

const UI_SCAN: Record<string, string> = {
  PitchBoard: pitchBoardSrc,
  PitchMatch2D: pitchMatch2dSrc,
  LiveMatchBroadcast: liveMatchBroadcastSrc,
  PlayerRoleGuideModal: guideModalSrc,
  playerRoleGuideData: guideDataSrc,
  PlayerTacticsPanel: playerTacticsPanelSrc,
  RolePickerModal: rolePickerSrc,
  MatchDayTacticsRoom: matchDayRoomSrc,
};

function makeSquad(offset: number): Player[] {
  const used = new Set<string>();
  return FORMATIONS['4-3-3'].slots.map((slot, idx) => {
    const pick =
      ALL_PLAYERS.slice(offset * 20).find((p) => !used.has(p.id) && p.position === slot.position) ??
      ALL_PLAYERS[(idx + offset * 11) % ALL_PLAYERS.length];
    used.add(pick.id);
    return pick;
  });
}

describe('v12.41.0 manager side profile · fake club synergy · GK roles · difficulty · role guide', () => {
  it('1. the side head is a compact profile with a nose, and the skinhead is a real style', () => {
    // a full skinhead joins the balding style for male managers only
    expect(MALE_MANAGER_HAIRS).toContain('shaved');
    expect(MALE_MANAGER_HAIRS).toContain('bald');
    expect(MALE_MANAGER_HAIRS).toHaveLength(10);
    expect(FEMALE_MANAGER_HAIRS).not.toContain('shaved');
    const maleOptions = getHairStyleOptionsForGender('male').map((o) => o.id);
    expect(maleOptions).toContain('shaved');

    const avatar = (hairStyle: ManagerAvatarConfig['hairStyle'], gender: 'male' | 'female' = 'male') =>
      ({ gender, skinTone: 'peach', hairStyle, hairColor: 'brown', outfit: gender === 'male' ? 'classic_suit' : 'female_blazer' }) as ManagerAvatarConfig;
    const shaved = resolveManagerRigSourceFromAvatar(avatar('shaved'), '#c8102e', '#ffffff');
    const bald = resolveManagerRigSourceFromAvatar(avatar('bald'), '#c8102e', '#ffffff');
    for (const view of ['front', 'side', 'back'] as const) {
      expect(hashPixelGrid(bakeManagerFrameGrid(shaved, view, 0))).not.toBe(
        hashPixelGrid(bakeManagerFrameGrid(bald, view, 0)),
      );
    }
    // the face looks right: the outline steps out at the nose and back in under it
    for (const gender of ['male', 'female'] as const) {
      const g = bakeManagerFrameGrid(resolveManagerRigSourceFromAvatar(avatar(gender === 'male' ? 'shaved' : 'updo_bun', gender)), 'side', 0);
      const edge = (y: number) => {
        let x = MANAGER_RIG_CELL - 1;
        while (x > 0 && !g.get(x, y)) x -= 1;
        return x;
      };
      const { y: joint } = managerHeadJoint(gender);
      const face = Array.from({ length: 16 }, (_, i) => edge(joint + 1 + i)); // from under the fringe to the chin;
      const nose = face.indexOf(Math.max(...face));
      expect(nose, gender).toBeGreaterThan(2);
      expect(nose, gender).toBeLessThan(13);
      expect(face[nose] - face[0], gender).toBeGreaterThanOrEqual(1);
      expect(face[nose] - face[15], gender).toBeGreaterThanOrEqual(2);
      // no wider than the head seen from the front, ears and all
      const front = bakeManagerFrameGrid(resolveManagerRigSourceFromAvatar(avatar(gender === 'male' ? 'shaved' : 'updo_bun', gender)), 'front', 0);
      const span = (grid: typeof g, y: number) => {
        const xs = Array.from({ length: MANAGER_RIG_CELL }, (_, x) => x).filter((x) => grid.get(x, y));
        return xs[xs.length - 1] - xs[0] + 1;
      };
      expect(span(g, joint + 2), gender).toBeLessThanOrEqual(span(front, joint + 2) + 2);
    }
    // the skinhead shows a full skull of skin where the balding style keeps its side/back fringe
    const countSkin = (src: typeof shaved) => {
      const g = bakeManagerFrameGrid(src, 'side', 0);
      const light = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + Number.parseInt(hex.slice(i, i + 2), 16), 0);
      let n = 0;
      for (let y = 0; y < managerHeadJoint('male').y + 12; y += 1) {
        for (let x = 0; x < MANAGER_RIG_CELL; x += 1) if (light(g.get(x, y) ?? '#000000') >= light(src.skinShadow)) n += 1;
      }
      return n;
    };
    expect(countSkin(shaved)).toBeGreaterThan(countSkin(bald) + 10);
    // legacy female avatars carrying a male-only style fall back to a female cut
    const femaleShaved = resolveManagerRigSourceFromAvatar(avatar('shaved', 'female'), '#c8102e', '#ffffff');
    expect(femaleShaved.avatarConfig.hairStyle).toBe('pixie');
  });

  it('2. academy youth and the user club name never fake a club line; real shared history survives; iq is lifted', () => {
    const userClub = '로드 투 트레블 FC';
    const transferA = { name: '테스트 이적생 A', club: userClub, formerClubs: ['아스널'], isLegend: false };
    const transferB = { name: '테스트 이적생 B', club: userClub, formerClubs: ['아스널'], isLegend: false };
    const transferC = { name: '테스트 이적생 C', club: userClub, formerClubs: ['FC 바르셀로나'], isLegend: false };

    // without the guard the stamped user club looks like a current club line
    expect(evaluateSharedClubHeritage(transferA, transferC).type).toBe('current');
    const opts = { excludedCurrentClubName: userClub };
    expect(evaluateSharedClubHeritage(transferA, transferC, opts).type).toBe('none');
    // two ex-Arsenal signings keep a real former-club line
    expect(evaluateSharedClubHeritage(transferA, transferB, opts)).toEqual({ type: 'former', clubName: '아스널' });
    expect(getPlayerAllClubs(transferA, opts)).toEqual(['아스널']);

    // academy youth: the Platinum Homegrown Bond is their only club link, with or without the option
    const youth = { ...transferB, name: '테스트 유스', isHomegrownYouth: true };
    expect(evaluateSharedClubHeritage(transferA, youth).type).toBe('none');
    expect(evaluateSharedClubHeritage(youth, transferA, opts).type).toBe('none');

    // calculateChemistry threads userClubName through to every pair link
    const squad = makeSquad(0).map((p, i) => ({ ...p, name: `v1241 테스트 ${i}`, club: userClub, formerClubs: [] }));
    const isPair = (l: { fromIndex: number; toIndex: number }) =>
      (l.fromIndex === 1 && l.toIndex === 2) || (l.fromIndex === 2 && l.toIndex === 1);
    const before = calculateChemistry('4-3-3', squad).links.find(isPair);
    const after = calculateChemistry('4-3-3', squad, 'balanced', null, 84, { userClubName: userClub }).links.find(isPair);
    expect(before?.hasClubLink).toBe(true);
    expect(after?.hasClubLink).toBe(false);

    // applySlotSynergiesToStarters lifts the 8th attribute (IQ) with the rest
    const starter = squad.find((p) => p.position !== 'GK')!;
    const baseIq = getPlayerAttributes(starter).iq;
    const lifted = applySlotSynergiesToStarters(
      [starter],
      { 0: { totalBonus: 2 } as unknown as PlayerSlotSynergy },
    )[0];
    expect(getPlayerAttributes(lifted).iq).toBe(Math.min(99, baseIq + 2));
  });

  it('3. two GK roles use real goalkeeper stats (+IQ), grow them, and hold their own depth bands in the 2D match', () => {
    expect(PLAYER_ROLE_IDS).toHaveLength(18);
    for (const id of ['sweeper_keeper', 'line_shot_stopper'] as const) {
      const def = PLAYER_ROLE_DEFINITIONS[id];
      expect(def.lineGroup).toBe('GK');
      expect(def.allowedSubPositions).toEqual(['GK']);
      expect(isGoalkeeperRoleId(id)).toBe(true);
      expect(def.keyStats.some((k) => k.startsWith('gk_'))).toBe(true);
      expect(ROLE_KEY_GROWTH_STATS[id].some((k) => k.startsWith('gk_'))).toBe(true);
    }
    expect(PLAYER_ROLE_DEFINITIONS.sweeper_keeper.keyStats).toContain('iq');
    expect(isGoalkeeperRoleId('regista')).toBe(false);

    expect(SWEEPER_KEEPER_DEPTH_MIN).toBe(0.14);
    expect(SWEEPER_KEEPER_DEPTH_MAX).toBe(0.2);
    expect(LINE_KEEPER_DEPTH_MIN).toBe(0.04);
    expect(LINE_KEEPER_DEPTH_MAX).toBe(0.08);

    const home = makeSquad(0);
    const away = makeSquad(2);
    const gkId = home[0].id;
    const run = (roleId: PlayerRoleId): { meanInPossession: number; maxX: number } => {
      const tactics: PlayerTacticsConfig = {
        ...createDefaultPlayerTacticsConfig(),
        individualRoles: [{ playerId: gkId, roleId }],
      };
      const sim: PitchSimState = createPitchSimState({
        seed: 'v1241-gk-depth',
        homeTeamId: 'home-club',
        awayTeamId: 'away-club',
        home: {
          formation: '4-3-3',
          tactic: 'balanced',
          starters: home,
          chemistry: calculateChemistry('4-3-3', home, 'balanced', null),
          managerTraitId: null,
          managerOvr: 84,
          playerTactics: tactics,
        },
        away: {
          formation: '4-3-3',
          tactic: 'balanced',
          starters: away,
          chemistry: calculateChemistry('4-3-3', away, 'balanced', null),
          managerTraitId: null,
          managerOvr: 83,
        },
        targetHomePossession: 55,
        homeShotsTarget: 11,
        awayShotsTarget: 10,
        homeXgTarget: 1.5,
        awayXgTarget: 1.2,
        events: [],
        half: 1,
        startMinute: 20,
        endMinute: 45,
        homeGoalsSoFar: 0,
        awayGoalsSoFar: 0,
      });
      let sum = 0;
      let n = 0;
      let maxX = 0;
      for (let i = 0; i < 1800 && !sim.completed; i += 1) {
        stepPitchSim(sim, 1 / 60);
        const gk = sim.homeAgents[0];
        maxX = Math.max(maxX, gk.x);
        if (sim.ball.ownerTeamIsHome === true && !sim.restart) {
          sum += gk.x;
          n += 1;
        }
      }
      return { meanInPossession: n > 0 ? sum / n : 0, maxX };
    };
    const sweeper = run('sweeper_keeper');
    const stopper = run('line_shot_stopper');
    expect(sweeper.meanInPossession).toBeGreaterThan(stopper.meanInPossession + 0.03);
    expect(stopper.meanInPossession).toBeLessThan(0.11);
  });

  it('4. difficulty: opposing role plans, 4-match focal read and ace mark scale with the opposing manager', () => {
    // v12.43.0: opposing role impact 0.05~0.10 → 0.10~0.24 (curved toward elite managers)
    expect(getAiRoleImpactScale(70)).toBe(0.1);
    expect(getAiRoleImpactScale(92)).toBe(0.24);
    expect(getAiRoleImpactScale(83)).toBeGreaterThan(0.1);
    expect(getAiRoleImpactScale(83)).toBeLessThan(0.17);

    const history = (n: number) =>
      Array.from({ length: n }, () => ({ focalPointPlayerId: 'ace' })) as unknown as Parameters<
        typeof evaluateFocalPointStreakRead
      >[0]['history'];
    expect(FOCAL_STREAK_READ_THRESHOLD).toBe(4);
    // 3 straight + this match = 4 -> read by an 82+ manager
    const read = evaluateFocalPointStreakRead({ history: history(3), focalPlayerId: 'ace', opponentManagerOvr: 90 });
    expect(read.active).toBe(true);
    expect(read.cutPct).toBeGreaterThanOrEqual(0.35);
    expect(read.cutPct).toBeLessThanOrEqual(0.65);
    expect(read.warning).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(evaluateFocalPointStreakRead({ history: history(2), focalPlayerId: 'ace', opponentManagerOvr: 90 }).active).toBe(false);
    expect(
      evaluateFocalPointStreakRead({ history: history(5), focalPlayerId: 'ace', opponentManagerOvr: FOCAL_STREAK_READ_MIN_OVR - 1 }).active,
    ).toBe(false);
    // a different focal player resets the streak
    expect(evaluateFocalPointStreakRead({ history: history(5), focalPlayerId: 'other', opponentManagerOvr: 90 }).active).toBe(false);

    const starters = makeSquad(0);
    const focal = starters.find((p) => p.position === 'FW')!;
    const tactics: PlayerTacticsConfig = {
      ...createDefaultPlayerTacticsConfig(),
      focalPoint: { playerId: focal.id, mode: 'finish' },
    };
    expect(resolveAiAceMark({ managerOvr: AI_ACE_MARK_MIN_OVR - 1, userPlayerTactics: tactics, userStarters: starters })).toBeNull();
    const mark = resolveAiAceMark({ managerOvr: 92, userPlayerTactics: tactics, userStarters: starters });
    expect(mark?.targetId).toBe(focal.id);
    expect(mark!.xgPenalty).toBeGreaterThanOrEqual(0.12);
    expect(mark!.xgPenalty).toBeLessThanOrEqual(0.22);
    expect(mark!.secondGoalMult).toBeGreaterThan(1);
    expect(mark!.markerDefDelta).toBeLessThan(0);
  });

  it('5. role counters are anti-symmetric and every pair is visible in the guide data', () => {
    for (const p of ROLE_COUNTER_PAIRS) {
      expect(getRoleCounterDelta(p.winner, p.loser)).toBeCloseTo(p.delta, 6);
      expect(getRoleCounterDelta(p.loser, p.winner)).toBeCloseTo(-p.delta, 6);
      expect(p.reason).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
    expect(getRoleCounterDelta('covering_stopper', 'line_breaker_st')).toBeGreaterThan(0);
    expect(getRoleCounterDelta('sweeper_keeper', 'line_breaker_st')).toBeGreaterThan(0);
    expect(getRoleCounterDelta('ball_winner_anchor', 'free_roam_10')).toBeGreaterThan(0);

    for (const id of PLAYER_ROLE_IDS) {
      expect(ROLE_GUIDE_USE_CASE[id].length).toBeGreaterThan(0);
      expect(ROLE_GUIDE_COMBOS[id].length).toBeGreaterThan(0);
      expect(ROLE_GUIDE_COMBOS[id]).not.toContain(id);
      for (const t of getRoleCounterThreats(id)) expect(t.loser).toBe(id);
      for (const e of getRoleCounterEdges(id)) expect(e.winner).toBe(id);
      // chip labels stay 2..4 chars
      expect([...ROLE_CHIP_SHORT_LABELS[id]].length).toBeGreaterThanOrEqual(2);
      expect([...ROLE_CHIP_SHORT_LABELS[id]].length).toBeLessThanOrEqual(4);
    }
    // cheat-sheet answers that have a direct counter pair actually win it
    const sheet = Object.fromEntries(ROLE_COUNTER_CHEAT_SHEET.map((e) => [e.id, e.answer]));
    expect(sheet.vs_runner).toEqual(['sweeper_keeper', 'covering_stopper']);
    expect(sheet.vs_aerial).toEqual(['line_shot_stopper', 'covering_stopper']);
    expect(sheet.vs_playmaker).toEqual(['ball_winner_anchor']);
    expect(sheet.vs_overlap).toEqual(['inside_forward', 'touchline_winger']);
    expect(sheet.vs_low_block).toEqual(['target_man', 'mezzala', 'free_roam_10']);
    for (const r of sheet.vs_runner) expect(getRoleCounterDelta(r, 'line_breaker_st')).toBeGreaterThan(0);
    for (const r of sheet.vs_aerial) expect(getRoleCounterDelta(r, 'target_man')).toBeGreaterThan(0);
    for (const r of sheet.vs_overlap) expect(getRoleCounterDelta(r, 'overlapping_wb')).toBeGreaterThan(0);
  });

  it('6. 2D role leans only tilt perceived EPV and match each role signature', () => {
    const at = { isHome: true };
    // inside forward curler from the corner of the box, regista keeps shooting rare
    expect(resolveRoleShotLean({ ...at, role: 'inside_forward', x: 0.84, y: 0.36 })).toBeGreaterThan(0);
    expect(resolveRoleShotLean({ ...at, role: 'regista', x: 0.84, y: 0.5 })).toBeLessThan(0);
    expect(resolveRoleShotLean({ ...at, role: null, x: 0.84, y: 0.5 })).toBe(0);
    // touchline winger and inside forward like the take-on in their lanes
    expect(resolveRoleTakeOnLean({ ...at, role: 'touchline_winger', x: 0.7, y: 0.06 })).toBeGreaterThan(0);
    // ball-playing CB carries forward into space
    expect(
      resolveRoleCarryLean({ ...at, role: 'ball_playing_cb', fromX: 0.25, toX: 0.36, corridorSpace: 0.7 }),
    ).toBeGreaterThan(0);
    // sweeper keeper prefers the short build-up over the long ball
    const shortPass = resolveRolePassLean({
      ...at,
      passerRole: 'sweeper_keeper',
      receiverRole: null,
      fromX: 0.06,
      fromY: 0.5,
      destX: 0.18,
      destY: 0.36,
      flightType: 'ground_pass',
      bypassed: 0,
    });
    const longPass = resolveRolePassLean({
      ...at,
      passerRole: 'sweeper_keeper',
      receiverRole: null,
      fromX: 0.06,
      fromY: 0.5,
      destX: 0.62,
      destY: 0.3,
      flightType: 'long_switch',
      bypassed: 4,
    });
    expect(shortPass).toBeGreaterThan(longPass);
    for (const lean of [shortPass, longPass]) expect(Math.abs(lean)).toBeLessThanOrEqual(0.03);
    expect(ANCHOR_SHADOW_BLEND).toBeGreaterThan(0);
    expect(ANCHOR_SHADOW_BLEND).toBeLessThan(1);
  });

  it('7. role guide UI: one-click entry, scroll lock, 90dvh, no blur/zoom, no meta words; guides keep their anchors', () => {
    expect(playerTacticsPanelSrc).toContain('역할·상성 가이드');
    expect(rolePickerSrc).toContain('역할·상성 가이드');
    expect(playerTacticsPanelSrc).toContain('<PlayerRoleGuideModal');
    expect(rolePickerSrc).toContain('<PlayerRoleGuideModal');
    expect(guideModalSrc).toContain('useBodyScrollLock');
    expect(guideModalSrc).toContain('90dvh');
    for (const label of ['역할 도감', '상성 카운터', '중심축·성장']) expect(guideModalSrc).toContain(label);
    for (const chip of ['전체', 'GK', 'DF', 'MF', 'FW']) expect(guideDataSrc).toContain(`label: '${chip}'`);

    for (const [name, src] of Object.entries(UI_SCAN)) {
      expect(src, name).not.toContain('backdrop-blur');
      expect(src, name).not.toContain('zoom:');
      expect(src, name).not.toMatch(/\bAI\b|봇|컴퓨터/);
    }
    expect(postMatchReportSrc).toContain('전술 승부처');

    expect(tacticsGuideSrc).toContain('5. 선수 중심 전술');
    expect(systemGuideSrc).toContain('guide-tactics-player-roles');
    for (const src of [tacticsGuideSrc, systemGuideSrc]) {
      expect(src).toContain('스위퍼 키퍼');
      expect(src).toContain('FOCAL_STREAK_READ_THRESHOLD');
    }
    // v12.54.0 is current; v12.41.0 stays in the full patch notes
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
  });
});
