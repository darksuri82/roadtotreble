import { describe, expect, it } from 'vitest';
import mpLeagueEngineSrc from '../engine/mpLeagueEngine.ts?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';
import { MANAGER_TRAIT_LIST } from '../data/managerTraits';
import { getLeagueById, LEAGUES } from '../engine/dataLoader';
import { rateOpeningClubsFromRosters, recalculateClubStrengthFromRoster } from '../engine/dynastyAgingEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Club } from '../types/league';

const USER = 'user-club';

function startCareer(): GameState {
  let st = createInitialState();
  st = gameReducer(st, { type: 'START_NEW_CAREER' });
  st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
  st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[0].id } });
  st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
  st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
  return gameReducer(st, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
}

const lineAvg = (c: Club) => (c.att + c.mid + c.def) / 3;

describe('v12.80 season one rates clubs from their rosters', () => {
  it('1) the helper re-rates every club but the user\'s, with the offseason formula', () => {
    const league = getLeagueById('epl');
    const [a, b] = league.clubs;
    const userClub = { ...b, id: USER, isUser: true };
    const st = startCareer();
    const roster = st.season!.aiRosters[st.season!.clubs.find((c) => !c.isUser)!.id];
    const rated = rateOpeningClubsFromRosters([a, userClub], { [a.id]: roster, [USER]: roster }, USER);
    expect(rated[0]).toEqual(recalculateClubStrengthFromRoster(a, roster));
    expect(rated[1]).toBe(userClub);
    // a club without a roster keeps its data-sheet ratings
    expect(rateOpeningClubsFromRosters([a], {}, USER)[0]).toEqual(a);
  });

  it('2) a new career: league and background clubs stand on the same scale the offseason uses', () => {
    const st = startCareer();
    const se = st.season!;
    const sheet = new Map(getLeagueById('epl').clubs.map((c) => [c.id, c]));
    for (const c of se.clubs.filter((x) => !x.isUser)) {
      const expected = recalculateClubStrengthFromRoster(sheet.get(c.id)!, se.aiRosters[c.id]);
      expect([c.att, c.mid, c.def]).toEqual([expected.att, expected.mid, expected.def]);
    }
    // the top of the table is rated from its real starting eleven (about 86-88), not the sheet (about 84-85)
    const top = se.clubs.filter((c) => !c.isUser).map(lineAvg).sort((x, y) => y - x);
    const sheetTop = getLeagueById('epl').clubs.map(lineAvg).sort((x, y) => y - x);
    expect(top[0]).toBeGreaterThan(sheetTop[0] + 1);
    for (const league of LEAGUES.filter((l) => l.id !== 'epl')) {
      const ol = se.otherLeagues[league.id]!;
      const club = ol.clubs[0];
      const base = league.clubs.find((c) => c.id === club.id)!;
      const expected = recalculateClubStrengthFromRoster(base, ol.aiRosters![club.id]);
      expect([club.att, club.mid, club.def]).toEqual([expected.att, expected.mid, expected.def]);
    }
  });

  it('3) only the single-player opening changes: the multiplayer league builds its own clubs', () => {
    expect(gameContextSrc).toContain('const clubs = rateOpeningClubsFromRosters(dataSheetClubs, aiRosters, USER_CLUB_ID);');
    expect(gameContextSrc).toContain('otherLeagues: rateOpeningOtherLeagues(createOtherLeaguesState(league.id, allocatedIds, Math.random, 16)),');
    expect(mpLeagueEngineSrc).not.toContain('rateOpeningClubsFromRosters');
  });
});

describe('v12.80.0 release', () => {
  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.80.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.79.1');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.80.0"')).toBe(isInReleaseWindow('v12.80.0'));
    expect(whatsNewSrc).not.toContain('version="v12.76.0"'); // rolled off with v12.80.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(note).toContain('계약 만료 -30%');
    expect(note).toContain('30~31세 +1');
  });
});
