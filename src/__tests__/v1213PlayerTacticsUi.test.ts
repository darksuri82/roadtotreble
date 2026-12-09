import { describe, expect, it } from 'vitest';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import tacticsGuideSrc from '../components/common/TacticsGuideModal.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import matchDayRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import playerTacticsPanelSrc from '../components/tactics/PlayerTacticsPanel.tsx?raw';
import {
  buildMatchupFacingDetail,
  getRankedSetPieceCandidates,
  getSortedRoleCandidatesForStarter,
  ROLE_CHIP_SHORT_LABELS,
} from '../components/tactics/playerTacticsUiMeta';
import rolePickerModalSrc from '../components/tactics/RolePickerModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { evaluatePlayerRoleMatchups } from '../engine/playerRoleTacticsEngine';
import type { Player, PlaystyleId, SubPosition } from '../types/player';
import {
  createDefaultPlayerTacticsConfig,
  isGoalkeeperRoleId,
  PLAYER_ROLE_IDS,
  type PlayerTacticsConfig,
} from '../types/tactics';

function makeTestPlayer(opts: {
  id: string;
  name: string;
  position: Player['position'];
  subPosition: SubPosition;
  ovr: number;
  stamina?: number;
  playstyles?: PlaystyleId[];
  attrs: {
    sho: number;
    pas: number;
    cro: number;
    dri: number;
    aer: number;
    def: number;
    phy: number;
  };
}): Player {
  return {
    id: opts.id,
    name: opts.name,
    position: opts.position,
    mainPositions: [opts.subPosition],
    secondaryPositions: [],
    club: 'Test FC',
    leagueId: 'epl',
    nationality: '스페인',
    nationalityCode: 'ES',
    age: 25,
    ovr: opts.ovr,
    att: Math.round((opts.attrs.sho + opts.attrs.dri) / 2),
    mid: Math.round((opts.attrs.pas + opts.attrs.dri) / 2),
    def: Math.round((opts.attrs.def + opts.attrs.phy) / 2),
    stamina: opts.stamina ?? 84,
    playstyles: opts.playstyles ?? [],
    isLegend: false,
    scoutNote: '테스트 선수',
    attrs: opts.attrs,
  };
}

function buildSquad(prefix: string): Player[] {
  return [
    makeTestPlayer({
      id: `${prefix}-gk`,
      name: `${prefix}GK`,
      position: 'GK',
      subPosition: 'GK',
      ovr: 85,
      attrs: { sho: 40, pas: 74, cro: 40, dri: 45, aer: 80, def: 86, phy: 80 },
    }),
    makeTestPlayer({
      id: `${prefix}-lb`,
      name: `${prefix}LB`,
      position: 'DF',
      subPosition: 'LB',
      ovr: 84,
      stamina: 88,
      playstyles: ['attacking_wingback'],
      attrs: { sho: 70, pas: 80, cro: 88, dri: 82, aer: 74, def: 77, phy: 84 },
    }),
    makeTestPlayer({
      id: `${prefix}-cb1`,
      name: `${prefix}CB1`,
      position: 'DF',
      subPosition: 'CB',
      ovr: 86,
      playstyles: ['stopper_cb'],
      attrs: { sho: 58, pas: 74, cro: 62, dri: 68, aer: 90, def: 88, phy: 87 },
    }),
    makeTestPlayer({
      id: `${prefix}-cb2`,
      name: `${prefix}CB2`,
      position: 'DF',
      subPosition: 'CB',
      ovr: 85,
      playstyles: ['ball_playing_cb'],
      attrs: { sho: 60, pas: 84, cro: 68, dri: 76, aer: 84, def: 86, phy: 82 },
    }),
    makeTestPlayer({
      id: `${prefix}-rb`,
      name: `${prefix}RB`,
      position: 'DF',
      subPosition: 'RB',
      ovr: 83,
      attrs: { sho: 68, pas: 82, cro: 80, dri: 79, aer: 74, def: 83, phy: 81 },
    }),
    makeTestPlayer({
      id: `${prefix}-cdm`,
      name: `${prefix}CDM`,
      position: 'MF',
      subPosition: 'CDM',
      ovr: 87,
      playstyles: ['deep_playmaker'],
      attrs: { sho: 76, pas: 92, cro: 85, dri: 88, aer: 74, def: 80, phy: 78 },
    }),
    makeTestPlayer({
      id: `${prefix}-cm1`,
      name: `${prefix}CM1`,
      position: 'MF',
      subPosition: 'CM',
      ovr: 84,
      playstyles: ['box_to_box'],
      attrs: { sho: 79, pas: 84, cro: 78, dri: 83, aer: 76, def: 78, phy: 84 },
    }),
    makeTestPlayer({
      id: `${prefix}-cm2`,
      name: `${prefix}CM2`,
      position: 'MF',
      subPosition: 'CM',
      ovr: 84,
      playstyles: ['playmaker_10'],
      attrs: { sho: 82, pas: 88, cro: 89, dri: 86, aer: 68, def: 70, phy: 74 },
    }),
    makeTestPlayer({
      id: `${prefix}-lw`,
      name: `${prefix}LW`,
      position: 'FW',
      subPosition: 'LW',
      ovr: 86,
      playstyles: ['inverted_winger'],
      attrs: { sho: 86, pas: 82, cro: 84, dri: 90, aer: 70, def: 52, phy: 83 },
    }),
    makeTestPlayer({
      id: `${prefix}-st`,
      name: `${prefix}ST`,
      position: 'FW',
      subPosition: 'ST',
      ovr: 88,
      playstyles: ['poacher'],
      attrs: { sho: 92, pas: 76, cro: 72, dri: 83, aer: 85, def: 46, phy: 86 },
    }),
    makeTestPlayer({
      id: `${prefix}-rw`,
      name: `${prefix}RW`,
      position: 'FW',
      subPosition: 'RW',
      ovr: 86,
      playstyles: ['classic_winger'],
      attrs: { sho: 82, pas: 90, cro: 93, dri: 90, aer: 70, def: 52, phy: 91 },
    }),
  ];
}

describe('v12.13.0 Player-Centric Tactics Phase 2 UI & Direct Matchup Briefing', () => {
  it('1) sorts position-recommended roles descending by suitability and maps all 12 pitch chip labels', () => {
    const squad = buildSquad('my');
    const cdm = squad[5];
    const { recommended, others } = getSortedRoleCandidatesForStarter(
      cdm,
      'CDM',
      null,
    );

    expect(recommended.length).toBeGreaterThanOrEqual(2);
    expect(recommended[0].definition.id).toBe('regista');
    for (let i = 1; i < recommended.length; i += 1) {
      expect(recommended[i - 1].suitability.score).toBeGreaterThanOrEqual(
        recommended[i].suitability.score,
      );
    }
    // v12.41.0: GK-only roles (sweeper_keeper · line_shot_stopper) are never offered to outfield starters
    expect(recommended.length + others.length).toBe(
      PLAYER_ROLE_IDS.filter((id) => !isGoalkeeperRoleId(id)).length,
    );

    for (const id of PLAYER_ROLE_IDS) {
      expect(ROLE_CHIP_SHORT_LABELS[id].length).toBeGreaterThanOrEqual(2);
      expect(ROLE_CHIP_SHORT_LABELS[id].length).toBeLessThanOrEqual(4);
    }
  });

  it('2) ranks PK, Direct FK, and Corner Kick TOP 3 candidates excluding GK', () => {
    const squad = buildSquad('my');
    const pkRanked = getRankedSetPieceCandidates(squad, '4-3-3', 'penalty');
    const fkRanked = getRankedSetPieceCandidates(squad, '4-3-3', 'directFk');
    const ckRanked = getRankedSetPieceCandidates(squad, '4-3-3', 'cornerFk');

    expect(pkRanked).toHaveLength(10);
    expect(pkRanked.some((c) => c.player.position === 'GK')).toBe(false);
    expect(pkRanked[0].player.id).toBe('my-st');
    expect(pkRanked[0].statSummary).toContain('SHO 92');

    expect(fkRanked[0].statSummary).toMatch(/SHO \d+·CRO \d+/);
    expect(ckRanked[0].player.id).toBe('my-rw');
    expect(ckRanked[0].statSummary).toContain('CRO 93');
    expect(ckRanked[0].suitability.score).toBeGreaterThanOrEqual(
      ckRanked[1].suitability.score,
    );
  });

  it('3) builds direct opponent matchup facing summary with real opposing starter stats & actionable hints', () => {
    const mySquad = buildSquad('my');
    const oppSquad = buildSquad('opp');
    // Opponent RW is a rapid counter threat (PHY 95, DRI 93)
    oppSquad[10] = makeTestPlayer({
      id: 'opp-rw-threat',
      name: '비니시우스',
      position: 'FW',
      subPosition: 'RW',
      ovr: 91,
      playstyles: ['inverted_winger'],
      attrs: { sho: 88, pas: 84, cro: 84, dri: 93, aer: 68, def: 48, phy: 95 },
    });

    const tactics: PlayerTacticsConfig = {
      ...createDefaultPlayerTacticsConfig(),
      individualRoles: [
        { playerId: mySquad[5].id, roleId: 'regista' },
        { playerId: mySquad[1].id, roleId: 'overlapping_wb' },
      ],
    };

    const report = evaluatePlayerRoleMatchups(
      {
        starters: mySquad,
        formation: '4-3-3',
        tactic: 'possession',
        managerTraitId: null,
        managerOvr: 86,
        playerTactics: tactics,
      },
      {
        starters: oppSquad,
        formation: '4-3-3',
        tactic: 'counter',
        managerTraitId: null,
        managerOvr: 84,
      },
    );

    const regItem = report.playerMatchups.find((m) => m.roleId === 'regista');
    const wbItem = report.playerMatchups.find((m) => m.roleId === 'overlapping_wb');
    expect(regItem).toBeDefined();
    expect(wbItem).toBeDefined();

    const regFacing = buildMatchupFacingDetail({
      item: regItem!,
      myPlayer: mySquad[5],
      mySlotSub: 'CDM',
      mySlotX: 50,
      oppStarters: oppSquad,
      oppFormation: '4-3-3',
      oppTactic: 'counter',
      oppManagerOvr: 84,
      hasCoverRole: false,
    });
    expect(regFacing.myStatSummary).toContain('PAS 92');
    expect(regFacing.oppFacingSummary).toContain('전방 압박');

    const wbFacing = buildMatchupFacingDetail({
      item: wbItem!,
      myPlayer: mySquad[1],
      mySlotSub: 'LB',
      mySlotX: 16,
      oppStarters: oppSquad,
      oppFormation: '4-3-3',
      oppTactic: 'counter',
      oppManagerOvr: 84,
      hasCoverRole: false,
    });
    expect(wbFacing.myStatSummary).toContain('CRO 88');
    expect(wbFacing.actionHint).toBeTruthy();
  });

  it('4) enforces UI tech constraints, MP isolation, 2D focal ring, halftime locker room tab, and guidebook sync', () => {
    const newUiSources: [string, string][] = [
      ['PlayerTacticsPanel.tsx', playerTacticsPanelSrc],
      ['RolePickerModal.tsx', rolePickerModalSrc],
      ['MatchDayTacticsRoom.tsx', matchDayRoomSrc],
      ['PitchBoard.tsx', pitchBoardSrc],
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ];

    for (const [name, src] of newUiSources) {
      expect(src.includes('backdrop-blur'), `${name} must not use backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not use CSS zoom`).toBe(false);
    }

    // RolePickerModal uses useBodyScrollLock + 90dvh
    expect(rolePickerModalSrc).toContain('useBodyScrollLock');
    expect(rolePickerModalSrc).toContain('max-h-[90dvh]');

    // No forbidden meta words in new UI panels
    for (const src of [playerTacticsPanelSrc, rolePickerModalSrc]) {
      expect(/\bAI\b|봇|컴퓨터/.test(src)).toBe(false);
    }

    // PitchBoard respects isolateFromGameContext for playerTactics
    expect(pitchBoardSrc).toContain('effectivePlayerTactics');
    expect(pitchBoardSrc).toContain('isolateFromGameContext');

    // LiveMatchBroadcast integrates PlayerTacticsPanel in Halftime/ET locker room with MP isolation
    expect(liveMatchBroadcastSrc).toContain('PlayerTacticsPanel');
    expect(liveMatchBroadcastSrc).toContain('lockerTab');
    expect(liveMatchBroadcastSrc).toContain('soloPlayerTactics');

    // PitchMatch2D draws subtle focal point gold ring and resolves role-based phase labels
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');

    // Guidebooks include player-centric tactics sections
    expect(tacticsGuideSrc).toContain('5. 선수 중심 전술');
    expect(systemGuideSrc).toContain('guide-tactics-player-roles');
  });

  it('5) keeps v12.13.1 patchNotes and WhatsNewModal (strict 5-tab rolling cap) synchronized', () => {
    expect(PATCH_NOTES.some((e) => e.version === 'v12.13.1')).toBe(true);
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
