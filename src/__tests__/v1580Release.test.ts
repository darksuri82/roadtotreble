import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchSrc from '../components/league/PitchMatch2D.tsx?raw';
import dashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import glanceSrc from '../components/league/SeasonGlanceCard.tsx?raw';
import { SeasonGlanceCard } from '../components/league/SeasonGlanceCard';
import summarySrc from '../components/league/SeasonSummary.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { HOF_MAX_ENTRIES, keepHallOfFameWithin } from '../engine/legacyEngine';
import { optimizeCurrentStartersForFormation } from '../engine/lineupOptimizer';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { describeLeagueRank } from '../engine/standingsEngine';
import { gameReducer } from '../store/GameContext';
import contextSrc from '../store/GameContext.tsx?raw';
import type { FormationId, GameState } from '../types/game';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow, TacticId } from '../types/league';
import type { HallOfFameEntry } from '../types/legacy';
import type { Player } from '../types/player';
import { findStoredCoachVariation } from '../utils/tacticsReportMatch';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.8.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.8.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.7.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.8.0"')).toBe(isInReleaseWindow('v15.8.0'));
    expect(whatsNewSrc).not.toContain('version="v15.3.0"'); // rolled off with v15.8.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the popup is read once: opening it is enough', () => {
    expect(whatsNewSrc).toContain('useEffect(() => dismissWhatsNewForVersion(CURRENT_APP_VERSION), []);');
    expect(whatsNewSrc).not.toContain('type="checkbox"');
  });

  it('the note is written for players', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
  });

  it('nothing on the screen offers the multiplayer league any more', () => {
    for (const src of [guideSrc, tutorialSrc]) expect(src).not.toContain('멀티 리그');
    expect(whatsNewSrc.match(/멀티 리그/g)?.length).toBe(2); // the note that it closed
  });
});

const entry = (id: string, o: Partial<HallOfFameEntry> = {}) =>
  ({ id, isTreble: false, uclWon: false, isLeagueChampion: false, cupWon: false, ...o }) as HallOfFameEntry;

describe('v15.8.0 the Hall of Fame keeps the titles', () => {
  it('gives up the oldest season without a trophy first, a title only when nothing else is left', () => {
    const old = [entry('treble', { isTreble: true, uclWon: true, isLeagueChampion: true, cupWon: true }), entry('plainOld')];
    const list = [entry('new'), entry('cup', { cupWon: true }), entry('plain'), entry('league', { isLeagueChampion: true }), ...old];
    const ids = (max: number) => keepHallOfFameWithin(list, max).map((e) => e.id);
    expect(ids(6)).toHaveLength(6);
    expect(ids(5)).toEqual(['new', 'cup', 'plain', 'league', 'treble']);
    expect(ids(4)).toEqual(['new', 'cup', 'league', 'treble']);
    expect(ids(3)).toEqual(['new', 'league', 'treble']);
    expect(ids(2)).toEqual(['new', 'treble']);
  });

  it('the season just played stays even when fifty titles are there, and the newer of two titles stays', () => {
    const titles = Array.from({ length: HOF_MAX_ENTRIES }, (_, i) => entry(`t${i}`, { isLeagueChampion: true }));
    const kept = keepHallOfFameWithin([entry('new'), ...titles]);
    expect(kept).toHaveLength(HOF_MAX_ENTRIES);
    expect(kept[0].id).toBe('new');
    expect(kept.some((e) => e.id === `t${HOF_MAX_ENTRIES - 1}`)).toBe(false);
  });

  it('every season 1 registers by itself, and no window asks', () => {
    expect(contextSrc).not.toContain('isEligibleForAutoHofInduction');
    expect(summarySrc).not.toMatch(/수동 등록|hof-before-next-season/);
    expect(summarySrc).toContain('명예의 전당에 등록됨');
  });
});

describe('v15.8.0 the foot of the match tab', () => {
  const clubsById = { a: { id: 'a', name: '가나' }, [USER_CLUB_ID]: { id: USER_CLUB_ID, name: '내 구단' } } as unknown as Record<string, Club>;
  const match = (i: number, home: number, away: number, o: Partial<MatchResult> = {}) =>
    ({ fixtureId: `f${i}`, round: i, homeTeamId: USER_CLUB_ID, awayTeamId: 'a', homeGoals: home, awayGoals: away, ...o }) as MatchResult;
  const standings = [
    { teamId: 'a', teamName: '가나', points: 9, played: 3, goalDifference: 4, goalsFor: 6 },
    { teamId: USER_CLUB_ID, teamName: '내 구단', points: 6, played: 3, goalDifference: 1, goalsFor: 3 },
  ] as unknown as StandingRow[];
  const draw = (matches: MatchResult[], rankMove: ReturnType<typeof describeLeagueRank> | null = null, last?: MatchResult) =>
    renderToStaticMarkup(
      createElement(SeasonGlanceCard, {
        last: last ?? matches[matches.length - 1],
        leagueMatches: matches,
        clubsById,
        myTeamId: USER_CLUB_ID,
        standings,
        rankMove,
        topScorer: { playerName: '홍길동', goals: 4, isUserTeam: true } as unknown as PlayerSeasonStats,
        topAssister: null,
        onOpenMatch: () => {},
        onOpenTable: () => {},
        onOpenRecords: () => {},
      }),
    );

  it('says the last match, the place, the top scorer and the form, one line each', () => {
    const html = draw([match(1, 0, 1), match(2, 1, 1), match(3, 2, 1)]);
    for (const text of ['직전 경기', '3라운드', '2위', '승점 6', '1위와 3점 차', '홍길동', '4골', '최근 리그']) expect(html).toContain(text);
    const form = [...html.matchAll(/기록 보기"[^>]*>(승|무|패)</g)].map((m) => m[1]);
    expect(form).toEqual(['패', '무', '승']);
  });

  it('keeps at most six results, and a shoot-out has a winner', () => {
    const html = draw(Array.from({ length: 9 }, (_, i) => match(i + 1, 1, 0)));
    expect(html.match(/기록 보기"/g)).toHaveLength(6);
    const pens = match(2, 1, 1, { competition: 'cup', extraTime: { penalties: { winnerTeamId: 'a', homePenGoals: 2, awayPenGoals: 4 } } } as unknown as Partial<MatchResult>);
    expect(draw([match(1, 1, 0), pens])).toMatch(/직전 경기<\/span><span[^>]*><span[^>]*>패</);
    expect(draw([match(1, 1, 0), pens])).toContain('승부차기 2:4');
  });

  it('on a phone the two names of the scoring line are short enough to share it', () => {
    expect(glanceSrc).toContain('formatPitchPlayerShortName(topScorer.playerName, NAME_CHARS)');
    expect(glanceSrc).toContain('formatPitchPlayerShortName(topAssister.playerName, NAME_CHARS)');
    expect(glanceSrc).toContain('const NAME_CHARS = 6;');
  });

  it('has the move of the last round', () => {
    expect(draw([match(3, 2, 1)], describeLeagueRank(standings, 4))).toContain('4위 → 2위');
  });

  it('a cup tie just played is the last match, and the league form stays the league form', () => {
    const tie = match(50, 0, 2, { competition: 'cup' } as Partial<MatchResult>);
    const html = draw([match(1, 1, 0), match(2, 3, 0)], null, tie);
    expect(html).toMatch(/직전 경기<\/span><span[^>]*><span[^>]*>패</);
    expect([...html.matchAll(/기록 보기"[^>]*>(승|무|패)</g)].map((m) => m[1])).toEqual(['승', '승']);
    expect(dashboardSrc).toContain('last={displayLastMatch}');
    // a line opens on what it names, not on the foot of the tab
    expect(dashboardSrc).toContain('openStandingsAt(STANDINGS_TABLE_ID)');
    expect(dashboardSrc).toContain('openStandingsAt(PLAYER_RECORDS_ID)');
  });

  it('what a watched match did to the table is said once, and not after a result window said it', () => {
    expect(dashboardSrc).toMatch(/watchedRound !== null && quickSkipModalOpen\) \{[\s\S]{0,120}setWatchedRound\(null\)/);
    expect(dashboardSrc).toContain('onSaid={forgetWatchedRound}');
  });
});

describe('v15.8.0 one set of buttons', () => {
  it('on a phone the kickoff buttons are in the bar at the foot, on a PC in the card', () => {
    for (const src of [dashboardSrc, uclDashboardSrc]) {
      expect(src).not.toContain('IntersectionObserver');
      expect(src).toContain('sm:hidden fixed inset-x-0 bottom-0');
      expect(src).not.toContain('경기 전 라커룸·터널');
      expect(src).toContain('빅매치 전 라커룸 다시 켜기');
    }
    expect(dashboardSrc).toContain('grid grid-cols-12 gap-2 max-sm:hidden');
  });

  it('the live match can be held at any time, but not one between two people', () => {
    expect(broadcastSrc).toContain('live-pause-btn');
    expect(broadcastSrc).toMatch(/canPause =[\s\S]{0,200}disableLiveSub/);
    expect(guideSrc).not.toContain('75분');
  });

  it('a substitution window that says the match goes on also ends the pause', () => {
    const confirm = broadcastSrc.slice(broadcastSrc.indexOf('const handleConfirmLiveSubs'));
    expect(confirm.slice(0, 200)).toContain('setPausedHalfKey(null)');
    const cancel = broadcastSrc.slice(0, broadcastSrc.indexOf('취소 · 경기 재개')).slice(-400);
    expect(cancel).toContain('setPausedHalfKey(null)');
  });

  it('at the break another shape puts the same men in their best places, chemistry included', () => {
    const pick = (positions: string[]) =>
      positions.map((pos, i) => ACTIVE_PLAYERS.filter((p) => p.position === pos)[i * 7 + 3]);
    const starters = pick(['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW']);
    const state = {
      phase: 'season',
      formation: '4-3-3',
      starters,
      bench: [],
      manager: { traitId: null },
      userClub: { name: '내 구단' },
      season: null,
      playerTactics: null,
    } as unknown as GameState;
    const to = (formation: FormationId, breakTactic?: TacticId) =>
      gameReducer(state, { type: 'CHANGE_FORMATION', payload: { formation, breakTactic } }).starters;
    const ids = (men: (Player | null)[]) => men.map((p) => p?.id);
    for (const formation of ['3-5-2', '4-4-2', '3-4-3', '4-2-3-1'] as const) {
      const best = optimizeCurrentStartersForFormation(starters, formation, 'possession', null, '내 구단');
      expect(ids(to(formation, 'possession'))).toEqual(ids(best));
      expect(ids(to(formation)).sort()).toEqual(ids(starters).sort());
    }
    expect(broadcastSrc).toContain('changeFormation(f.id, selectedTactic)');
  });

  it('on a phone the lock chip of a big match stays away, so [⋯] keeps its row, and the cup bar sits on the floor', () => {
    const chip = broadcastSrc.indexOf('spotlight-broadcast-2d-lock-chip');
    expect(broadcastSrc.slice(chip, chip + 600)).toContain('max-sm:hidden');
    expect(uclDashboardSrc).toContain('sm:hidden fixed inset-x-0 bottom-0 z-30 mb-0');
    expect(uclDashboardSrc).toContain('youthGrowthEvents={season.youthMatchGrowthEvents}');
  });

  it('the record of a match the assistant varied says so from the cup bracket and the cup screens too', () => {
    const stored = { fixtureId: 'ucl-9', competition: 'ucl', coachVariedFrom: 'pressing' } as unknown as MatchResult;
    const copy = { ...stored, coachVariedFrom: undefined } as MatchResult;
    const season = { userMatchHistory: [], userCupMatchHistory: [], userUclMatchHistory: [stored] };
    expect(findStoredCoachVariation(copy, season)).toBe('pressing');
    expect(findStoredCoachVariation({ ...copy, competition: 'cup' }, season)).toBeNull();
    for (const src of [dashboardSrc, uclDashboardSrc, summarySrc]) {
      expect(src).toContain('findCoachVariation={(m) => findStoredCoachVariation(m, season)}');
    }
  });

  it('a view picked while the match is held is framed at once', () => {
    expect(pitchSrc).toContain('nowPixel && (!wasPixel || curPaused)');
    for (const text of [guideSrc, tutorialSrc]) expect(text).toContain('[일시정지]로 언제든 멈춥니다');
  });

  it('on a phone the view and full screen buttons keep a row of their own, so the pitch never jumps', () => {
    const row = pitchSrc.indexOf('max-sm:basis-full');
    expect(row).toBeGreaterThan(0);
    expect(pitchSrc.indexOf('id="pitch-view-mode-btn"')).toBeGreaterThan(row);
    expect(pitchSrc.indexOf("'전체화면으로 보기'")).toBeGreaterThan(row);
  });

  it('one button turns through the three views, the close camera among them', () => {
    expect(pitchSrc.match(/pitch-view-mode-btn/g)).toHaveLength(1);
    for (const label of ['광각 TV', '액션 줌', '전술 바둑알']) expect(pitchSrc).toContain(label);
  });
});
