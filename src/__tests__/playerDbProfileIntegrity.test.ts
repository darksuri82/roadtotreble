import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import { CURATED_ATTRIBUTE_OVERRIDES } from '../data/attributeOverrides';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { PLAYSTYLES } from '../data/playstyles';
import uclTeamsRaw from '../data/uclTeams.json';
import {
  computePositionWeightedAttributeOvr,
  getPlayerAttributes,
} from '../engine/attributeEngine';
import { getPlayerAge, getPlayerPotentialCap } from '../engine/dynastyAgingEngine';
import { getLineForSubPosition } from '../engine/positionEngine';
import { assertGlobalRosterIntegrity } from '../engine/rosterIntegrity';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Player, PlaystyleId, Position } from '../types/player';

const ACTIVE_LIST = activePlayersRaw as Player[];
const UCL_TEAMS = uclTeamsRaw as Array<{ club: { id: string; name: string }; country: string; roster: Player[] }>;
const UCL_LIST = UCL_TEAMS.flatMap((t) => t.roster);
const ALL_PLAYERS = [...ACTIVE_LIST, ...UCL_LIST];
const INAKI_ID = 'act-0282';

const FORBIDDEN_BY_POS: Record<Position, Set<PlaystyleId>> = {
  GK: new Set([
    'line_breaker',
    'complete_forward',
    'poacher',
    'inverted_winger',
    'classic_winger',
    'playmaker_10',
    'box_to_box',
    'deep_playmaker',
    'ball_winner',
    'attacking_wingback',
    'ball_playing_cb',
    'stopper_cb',
  ]),
  DF: new Set([
    'sweeper_keeper',
    'shot_stopper',
    'poacher',
    'complete_forward',
    'line_breaker',
    'inverted_winger',
    'classic_winger',
    'playmaker_10',
  ]),
  MF: new Set([
    'sweeper_keeper',
    'shot_stopper',
    'stopper_cb',
    'ball_playing_cb',
    'poacher',
    'complete_forward',
  ]),
  FW: new Set([
    'sweeper_keeper',
    'shot_stopper',
    'stopper_cb',
    'ball_playing_cb',
    'ball_winner',
    'deep_playmaker',
    'attacking_wingback',
    'box_to_box',
  ]),
};

const FORBIDDEN_CB_PRIMARY = new Set<PlaystyleId>([
  'attacking_wingback',
  'box_to_box',
  'deep_playmaker',
  'playmaker_10',
  'inverted_winger',
  'classic_winger',
]);

describe('v12.23.0 Full Player DB Profile Integrity (2026-12 Audit)', () => {
  it('1) every active and UCL player has explicit verified age (16..43, zero fallback) and coherent potentialCap', () => {
    expect(ACTIVE_LIST.length).toBeGreaterThanOrEqual(2100);
    expect(UCL_LIST.length).toBe(176);

    for (const p of ALL_PLAYERS) {
      expect(typeof p.age).toBe('number');
      expect(Number.isFinite(p.age)).toBe(true);
      expect(p.age!).toBeGreaterThanOrEqual(16);
      expect(p.age!).toBeLessThanOrEqual(43);
      // Explicit age matches getPlayerAge directly without fallback
      expect(getPlayerAge(p)).toBe(p.age);

      expect(typeof p.potentialCap).toBe('number');
      expect(p.potentialCap!).toBeGreaterThanOrEqual(p.ovr);
      expect(p.potentialCap!).toBeLessThanOrEqual(95);
      expect(getPlayerPotentialCap(p)).toBe(p.potentialCap);

      if (p.age! >= 28) {
        expect(p.potentialCap).toBe(p.ovr);
      }
    }
  });

  it('2) spot checks key corrected real-world profiles (2026-12-07 reference)', () => {
    const byId = new Map(ALL_PLAYERS.map((p) => [p.id, p]));

    const gotze = byId.get('act-735')!;
    expect(gotze.age).toBe(34);
    expect(gotze.position).toBe('MF');
    expect(gotze.mainPositions[0]).toBe('CAM');
    expect(gotze.playstyles).toContain('playmaker_10');

    const nicoOreilly = byId.get('act-552')!;
    expect(nicoOreilly.age).toBe(21);
    expect(nicoOreilly.position).toBe('DF');
    expect(nicoOreilly.mainPositions).toContain('LB');

    const mattOriley = byId.get('act-0074')!;
    expect(mattOriley.age).toBe(26);
    expect(mattOriley.position).toBe('MF');
    expect(mattOriley.mainPositions).toContain('CM');

    expect(byId.get('act-004')?.age).toBe(19);
    expect(byId.get('act-0119')?.age).toBe(19);
    expect(byId.get('act-931')?.age).toBe(40);
    expect(byId.get('act-492')?.age).toBe(40);
    expect(byId.get('act-106')?.age).toBe(41);
    expect(byId.get('ucl-celtic-p1')?.age).toBe(40);
    expect(byId.get('ucl-porto-p2')?.age).toBe(20);
    expect(byId.get('ucl-brugge-p2')?.age).toBe(21);
  });

  it('3) all 2,380 players have calibrated attrs within ±2 of OVR and 1:1 synced attributeOverrides.ts', () => {
    const activeById = new Map(ACTIVE_LIST.map((p) => [p.id, p]));

    for (const p of ALL_PLAYERS) {
      expect(p.attrs).toBeDefined();
      const attrs = p.attrs!;
      expect(attrs.sho).toBeGreaterThanOrEqual(40);
      expect(attrs.sho).toBeLessThanOrEqual(99);
      expect(attrs.phy).toBeGreaterThanOrEqual(40);
      expect(attrs.phy).toBeLessThanOrEqual(99);
      // v12.53.0: speed is its own stat (EA FC pace scale), separate from strength/duels
      expect(attrs.pac).toBeDefined();
      expect(attrs.pac!).toBeGreaterThanOrEqual(40);
      expect(attrs.pac!).toBeLessThanOrEqual(97);

      const weightedOvr = computePositionWeightedAttributeOvr(p, attrs);
      expect(Math.abs(weightedOvr - p.ovr)).toBeLessThanOrEqual(2);

      if (p.position === 'GK') {
        expect(attrs.gk).toBeDefined();
        expect(Math.abs(attrs.def - p.ovr)).toBeLessThanOrEqual(5);
      } else {
        const vals = [attrs.sho, attrs.pas, attrs.cro, attrs.dri, attrs.aer, attrs.def, attrs.pac!, attrs.phy];
        expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThanOrEqual(10);
        if (p.ovr <= 85) {
          // football skills stay near OVR; raw pace/strength may legitimately exceed it (fast or strong role players)
          const skills = [attrs.sho, attrs.pas, attrs.cro, attrs.dri, attrs.aer, attrs.def];
          expect(Math.max(...skills)).toBeLessThanOrEqual(p.ovr + 16);
        }
      }
      // v12.40.0: the stored seven skills are returned untouched; IQ is resolved on top (40..99)
      const resolved = getPlayerAttributes(p);
      expect(resolved.iq).toBeGreaterThanOrEqual(40);
      expect(resolved.iq).toBeLessThanOrEqual(99);
      expect(resolved).toEqual({ ...attrs, iq: resolved.iq });
    }

    for (const [id, ov] of Object.entries(CURATED_ATTRIBUTE_OVERRIDES)) {
      if (!id.startsWith('act-')) continue;
      const pl = activeById.get(id);
      expect(pl).toBeDefined();
      expect(pl!.attrs).toEqual(ov);
    }
  });

  it('4) playstyles (1..3) are valid, free of position taboos & stat conflicts, and veterans age>=32 cap phy/stamina < 88', () => {
    for (const p of ALL_PLAYERS) {
      const attrs = p.attrs!;
      expect(p.playstyles.length).toBeGreaterThanOrEqual(1);
      expect(p.playstyles.length).toBeLessThanOrEqual(3);
      expect(new Set(p.playstyles).size).toBe(p.playstyles.length);

      for (const ps of p.playstyles) {
        expect(ps in PLAYSTYLES).toBe(true);
        expect(FORBIDDEN_BY_POS[p.position].has(ps)).toBe(false);
        if (p.mainPositions[0] === 'CB') {
          expect(FORBIDDEN_CB_PRIMARY.has(ps)).toBe(false);
        }
        if (ps === 'deep_playmaker') expect(attrs.pas).toBeGreaterThanOrEqual(p.ovr - 2);
        if (ps === 'stopper_cb') {
          expect(attrs.def).toBeGreaterThanOrEqual(p.ovr - 2);
          expect(attrs.aer).toBeGreaterThanOrEqual(p.ovr - 2);
        }
        if (ps === 'attacking_wingback') {
          expect(attrs.cro).toBeGreaterThanOrEqual(p.ovr - 3);
          expect(attrs.pac!).toBeGreaterThanOrEqual(50);
        }
        if (ps === 'poacher') expect(attrs.sho).toBeGreaterThanOrEqual(p.ovr);
        if (ps === 'ball_winner') expect(attrs.def).toBeGreaterThanOrEqual(p.ovr - 2);
      }

      if ((p.age ?? 25) >= 32 && p.position !== 'GK') {
        expect(attrs.phy).toBeLessThan(90);
        expect(p.stamina).toBeLessThan(88);
      }
    }
  });

  it('4b) PAC/PHY split follows real evaluations: fast-light, strong-slow, both, and fast veterans exist', () => {
    const byId = new Map(ALL_PLAYERS.map((p) => [p.id, p]));
    const sheet = (id: string) => {
      const p = byId.get(id);
      expect(p).toBeDefined();
      return p!.attrs!;
    };
    // Mbappé: elite pace, average strength
    expect(sheet('act-001').pac!).toBeGreaterThanOrEqual(94);
    expect(sheet('act-001').phy).toBeLessThanOrEqual(82);
    // Kane: strong target, slow
    expect(sheet('act-002').phy).toBeGreaterThanOrEqual(82);
    expect(sheet('act-002').pac!).toBeLessThanOrEqual(68);
    // Haaland: both
    expect(sheet('act-006').pac!).toBeGreaterThanOrEqual(85);
    expect(sheet('act-006').phy).toBeGreaterThanOrEqual(88);
    // Yamal: quick but slight
    expect(sheet('act-004').pac!).toBeGreaterThanOrEqual(84);
    expect(sheet('act-004').phy).toBeLessThanOrEqual(66);
    // Bernardo Silva: neither fast nor strong, still elite on the ball
    expect(sheet('act-043').pac!).toBeLessThanOrEqual(60);
    expect(sheet('act-043').phy).toBeLessThanOrEqual(65);
    // Van Dijk (35) and Rüdiger (33) still strong; Iñaki Williams (32) still very fast
    expect(sheet('act-025').phy).toBeGreaterThanOrEqual(84);
    expect(sheet('act-036').phy).toBeGreaterThanOrEqual(84);
    expect(sheet(INAKI_ID).pac!).toBeGreaterThanOrEqual(88);
  });

  it('5) zero duplicate IDs/names, valid position alignment, and global roster integrity passes on drafted state', () => {
    const activeIds = new Set(ACTIVE_LIST.map((p) => p.id));
    const activeNames = new Set(ACTIVE_LIST.map((p) => p.name));
    expect(activeIds.size).toBe(ACTIVE_LIST.length);
    expect(activeNames.size).toBe(ACTIVE_LIST.length);

    for (const p of ALL_PLAYERS) {
      expect(p.mainPositions.length).toBeGreaterThanOrEqual(1);
      expect(new Set(p.mainPositions).size).toBe(p.mainPositions.length);
      expect(getLineForSubPosition(p.mainPositions[0])).toBe(p.position);
      const mainSet = new Set(p.mainPositions);
      for (const sec of p.secondaryPositions) {
        expect(mainSet.has(sec)).toBe(false);
      }
    }

    let st: GameState = createInitialState();
    st = gameReducer(st, { type: 'START_NEW_CAREER' });
    st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
    st = gameReducer(st, {
      type: 'SELECT_MANAGER_TRAIT',
      payload: { traitId: MANAGER_TRAIT_LIST[0].id },
    });
    st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
    st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
    st = gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });

    const integrity = assertGlobalRosterIntegrity(st);
    expect(integrity.ok).toBe(true);
    expect(integrity.duplicates).toEqual([]);
    expect(integrity.clubSizeViolations).toEqual([]);
    expect(integrity.loanViolations).toEqual([]);
  });
});
