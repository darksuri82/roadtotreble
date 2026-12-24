import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MASTERY_DEFINITIONS } from '../data/masteryCodex';
import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { buildAiClubRoster, LEAGUES } from '../engine/dataLoader';
import { spinClubRoulette } from '../engine/draftEngine';
import { loadLegacyState, saveMasteryState } from '../engine/legacyEngine';
import { equipMasteryLook } from '../engine/masteryEngine';
import { createEmptyMasteryState, RELIC_IDS } from '../engine/masteryState';
import { simulateMatch, USER_CLUB_ID } from '../engine/matchEngine';
import { createMatchRng } from '../engine/matchSeed';
import type { UserMatchContext } from '../engine/matchEngine';
import type { MasteryStorageState } from '../types/mastery';

const sources = import.meta.glob<string>('../{engine,data,utils,services,hooks}/**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** every module of the codex: nothing that plays, rates, pays or awakens may reach one of them */
const CODEX = ['../engine/masteryEngine.ts', '../engine/masteryState.ts', '../data/masteryCodex.ts'];
/** the records module keeps the field, the tournament hands over its result; both are checked below */
const CARRIERS = ['../engine/legacyEngine.ts', '../engine/mixedTournamentEngine.ts'];

function importsOf(path: string): string[] {
  const dir = path.slice(0, path.lastIndexOf('/'));
  return [...sources[path].matchAll(/^(import|export) (type )?[^;]*?from '(\.[^']+)'/gm)].flatMap(([, , type, spec]) => {
    if (type) return [];
    const parts = `${dir}/${spec}`.split('/');
    const out: string[] = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..' && out.length > 0 && out[out.length - 1] !== '..') out.pop();
      else out.push(part);
    }
    return [`${out.join('/')}.ts`];
  });
}

function fullCodex(): MasteryStorageState {
  let state: MasteryStorageState = {
    ...createEmptyMasteryState(),
    unlockedAt: Object.fromEntries(MASTERY_DEFINITIONS.map((m) => [m.id, '2026-12-24T00:00:00.000Z'])),
    backfilled: true,
  };
  state = equipMasteryLook(state, { kind: 'mow', id: 'rings_arena' });
  state = equipMasteryLook(state, { kind: 'cabinet', id: 'champions_gold_gallery' });
  for (const id of RELIC_IDS) state = equipMasteryLook(state, { kind: 'relic', id, shown: true });
  return state;
}

/** a draft spin, the chemistry of a squad and ten whole matches, with every random number written down */
function playEverything() {
  const rolls: number[] = [];
  const counted = (seed: string) => {
    const rng = createMatchRng(seed);
    return () => {
      const value = rng();
      rolls.push(value);
      return value;
    };
  };
  const out: unknown[] = [spinClubRoulette('ST', 'FW', new Set(), { rng: counted('spin') })];
  const league = LEAGUES[0];
  const mine = buildAiClubRoster(LEAGUES[1].clubs[0], LEAGUES[1].id);
  const starters = mine.slice(0, 11);
  const chemistry = calculateChemistry('4-3-3', starters, 'possession', 'tiki_taka');
  const ratings = calculateTeamRatings('4-3-3', starters, chemistry.total, 'tiki_taka', chemistry.slotSynergies, 'possession');
  out.push(chemistry, ratings);
  for (let i = 0; i < 10; i += 1) {
    const away = league.clubs[i];
    const home = { ...LEAGUES[1].clubs[0], id: USER_CLUB_ID, isUser: true };
    const context: UserMatchContext = {
      userClubId: USER_CLUB_ID,
      formation: '4-3-3',
      tactic: 'possession',
      chemistry: chemistry.total,
      ratings,
      managerTraitId: 'tiki_taka',
      starters,
      bench: mine.slice(11, 16),
    };
    out.push(
      simulateMatch(
        { id: `f${i}`, round: 1, homeTeamId: USER_CLUB_ID, awayTeamId: away.id, played: false },
        home,
        away,
        starters,
        buildAiClubRoster(away, league.id).slice(0, 11),
        context,
        counted(`match-${i}`),
      ),
    );
  }
  return { text: JSON.stringify(out), rolls };
}

describe('v14.0 the codex and its rewards never touch the game', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    vi.stubGlobal('window', { localStorage });
    vi.stubGlobal('localStorage', localStorage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a full, fully dressed codex plays the same matches with the same random numbers as an empty one', () => {
    const bare = playEverything();
    const state = fullCodex();
    saveMasteryState(state);
    const stored = loadLegacyState().mastery!;
    expect(Object.keys(stored.unlockedAt)).toHaveLength(MASTERY_DEFINITIONS.length);
    expect([stored.equipped.mow, stored.equipped.cabinet, stored.equipped.hiddenRelics.length]).toEqual([
      'rings_arena',
      'champions_gold_gallery',
      0,
    ]);
    const dressed = playEverything();
    expect(bare.rolls.length).toBeGreaterThan(500); // ten matches roll about 790 times
    expect(dressed.rolls).toEqual(bare.rolls);
    expect(dressed.text).toBe(bare.text);
  });

  it('no module outside the codex, the records and the tournament imports it', () => {
    const direct = Object.keys(sources).filter((p) => importsOf(p).some((dep) => CODEX.includes(dep)));
    expect(direct.filter((p) => !CODEX.includes(p) && !CARRIERS.includes(p))).toEqual([]);
    // the tournament only names the type of the result it hands over, or builds that result
    expect(sources['../engine/mixedTournamentEngine.ts']).not.toMatch(/import \{[^}]*(?:equip|resolveEquipped|loadLegacy)/);
  });

  it('what the match, squad and market engines take from the records module is the season score, never the codex', () => {
    const users = Object.keys(sources).filter((p) => importsOf(p).includes('../engine/legacyEngine.ts') && !CODEX.includes(p));
    for (const path of users) {
      const names = sources[path].match(/import \{([^}]*)\} from '[^']*legacyEngine'/)?.[1] ?? '';
      expect(names, path).not.toMatch(/mastery|loadLegacyState/i);
    }
  });
});
