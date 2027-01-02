import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { resolveActiveBlockingModal } from '../engine/blockingModalGate';
import { findWinningGoal, listFullTimeScorers } from '../engine/fullTimeCard';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { describeLeagueRank, readLeagueRankMove } from '../engine/standingsEngine';
import type { GameState } from '../types/game';
import type { MatchEvent, StandingRow } from '../types/league';
import { CUT_OFF_MATCH_NOTE, isLeagueMatch } from '../utils/matchStage';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.7.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.7.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.6.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.7.0"')).toBe(isInReleaseWindow('v15.7.0'));
    expect(whatsNewSrc).not.toContain('version="v15.2.0"'); // rolled off with v15.7.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players', () => {
    const lines = [n.codename, n.summary, CUT_OFF_MATCH_NOTE, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
  });

  it('the guide and the tutorial know the goal banner, the tactic line and the rank', () => {
    for (const rule of ['name="골 표시"', 'name="내 전술이 한 일"', 'name="순위 변화"']) expect(guideSrc).toContain(rule);
    expect(tutorialSrc).toContain('골 표시:');
  });
});

describe('v15.7.0 the table after my match', () => {
  const row = (teamId: string, points: number, played = 5) => ({ teamId, teamName: teamId, points, played, goalDifference: 0, goalsFor: 0 }) as unknown as StandingRow;
  const table = (mine: number, played = 5) => [row('a', 20), row('b', 15), row('c', 10), row(USER_CLUB_ID, mine, played)].sort((x, y) => y.points - x.points);

  it('says where I stood, where I stand and who is next', () => {
    expect(describeLeagueRank(table(13), 4)).toEqual({ place: '4위 → 3위', gap: '2위와 2점 차', climbed: 1 });
    expect(describeLeagueRank(table(9), 3)).toEqual({ place: '3위 → 4위', gap: '3위와 1점 차', climbed: -1 });
    expect(describeLeagueRank(table(13), 3).place).toBe('3위 유지');
    expect(describeLeagueRank(table(13), null)).toMatchObject({ place: '3위', climbed: 0 });
    expect(describeLeagueRank(table(24), 2).gap).toBe('2위에 4점 앞섬');
    expect(describeLeagueRank(table(20), 2).gap).toMatch(/승점 같음/);
  });

  it('remembers a move only when my own match was added to the table', () => {
    expect(readLeagueRankMove(table(9), table(12, 6), 6)).toEqual({ round: 6, from: 4 });
    expect(readLeagueRankMove(table(9), table(9), 6)).toBeNull(); // a cup week
    expect(readLeagueRankMove(table(0, 0), table(3, 1), 1)).toEqual({ round: 1, from: null }); // nobody had played
  });

  it('a league round is not a cup tie', () => {
    expect(isLeagueMatch({ round: 8 })).toBe(true);
    expect(isLeagueMatch({ round: 8, competitionLabel: '프리미어리그 8R' })).toBe(true);
    expect(isLeagueMatch({ round: 8, competition: 'cup' })).toBe(false);
    expect(isLeagueMatch({ round: 3, competitionLabel: 'UCL 3R' })).toBe(false);
  });
});

describe('v15.7.0 the end of a match', () => {
  const goal = (teamId: string, scorerName: string, minute: number, extra: Partial<MatchEvent> = {}) => ({ type: 'goal', teamId, scorerName, minute, ...extra }) as MatchEvent;

  it('marks the goal that broke the last level score', () => {
    const comeback = [goal('you', '너', 10), goal('me', '나', 40), goal('me', '또', 71, { isPenalty: true })];
    expect(findWinningGoal(comeback)?.minute).toBe(71);
    expect(listFullTimeScorers(comeback, 'me').map((r) => r.minutes)).toEqual(["40'", "71' (PK, 결승골)"]);
    expect(findWinningGoal([goal('me', '나', 40)])?.minute).toBe(40);
    expect(findWinningGoal([goal('you', '너', 10), goal('me', '나', 40)])).toBeNull();
    expect(findWinningGoal([])).toBeNull();
    // never caught after the first: 3-2 from 3-0 up, and a 4-1 with the other side's goal in the middle
    expect(findWinningGoal([goal('me', 'a', 5), goal('me', 'b', 15), goal('me', 'c', 25), goal('you', 'd', 60), goal('you', 'e', 80)])?.scorerName).toBe('a');
    expect(findWinningGoal([goal('me', 'a', 5), goal('me', 'b', 13), goal('you', 'c', 34), goal('me', 'd', 72), goal('me', 'e', 81)])?.scorerName).toBe('a');
    // ahead, caught, ahead again in added time (the record need not be in order)
    expect(findWinningGoal([goal('me', 'c', 90, { addedMinute: 3 }), goal('me', 'a', 5), goal('you', 'b', 90, { addedMinute: 1 })])?.scorerName).toBe('c');
  });

  it('one confirm button, in the bar above on a computer and at the foot of a phone', () => {
    expect(broadcastSrc.match(/id="commit-live-match-btn"/g)).toHaveLength(1);
    expect(broadcastSrc).toContain('{!isPhone && commitButton}');
    expect(broadcastSrc).toContain('{isPhone && commitButton && <div className="modal-footer">{commitButton}</div>}');
  });

  it('an early finish and a cut-off match end on the result window, and the notices wait behind it', () => {
    const state = { phase: 'season', season: { lastUserMatch: {}, userUclMatchHistory: [], transferMarket: {} } } as unknown as GameState;
    expect(resolveActiveBlockingModal(state, { leagueQuickSkipOpen: true, resultInterrupted: true })).toBe('quick_skip_result');
    expect(appSrc).toContain('isPlayableSeason && activeBlockingModal === null');
    expect(broadcastSrc).toContain("{ uclSkipResultOpen: true } : { leagueQuickSkipOpen: true }");
  });
});
