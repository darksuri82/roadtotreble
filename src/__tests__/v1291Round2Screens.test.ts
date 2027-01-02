import { describe, expect, it } from 'vitest';
import clubhouseSrc from '../components/clubhouse/ClubhouseCampusView.tsx?raw';
import clubSquadSrc from '../components/common/ClubSquadModal.tsx?raw';
import injurySrc from '../components/common/InjuryAlertModal.tsx?raw';
import oddsPanelSrc from '../components/common/LiveOddsGraphPanel.tsx?raw';
import newsFeedSrc from '../components/common/NewsFeedModal.tsx?raw';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import playerNameButtonSrc from '../components/common/PlayerNameButton.tsx?raw';
import offseasonSrc from '../components/dynasty/OffseasonWizard.tsx?raw';
import midSeasonSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import seasonGlanceSrc from '../components/league/SeasonGlanceCard.tsx?raw';
import tierPickerSrc from '../components/setup/ClubTierPicker.tsx?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import marketSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import { startingSponsorM } from '../engine/clubTierEngine';
import { buildAiClubRoster, getLeagueById } from '../engine/dataLoader';
import {
  computeMvpOddsSnapshot,
  formatOddsStepLabel,
  formatUclOddsSubtitle,
  resolveOddsListRank,
} from '../engine/oddsEngine';
import { playerLeagueLabel } from '../engine/playerLeagueLabel';
import { createInitialStandings } from '../engine/standingsEngine';
import { UCL_EXTERNAL_TEAMS } from '../engine/uclEngine';
import { keepScoreTogether } from '../utils/numberFormat';
import { benchNameSizeClass } from '../utils/playerShortName';

const allSources = import.meta.glob('../components/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('v12.91 2차 · 휴대폰에서 이름과 제목이 끝까지 보인다 (newbie-8, textB-3)', () => {
  it('player names and window titles are never cut with an ellipsis', () => {
    expect(playerNameButtonSrc).not.toContain('truncate');
    for (const src of [injurySrc, midSeasonSrc, marketSrc, offseasonSrc, clubSquadSrc]) {
      const cutName = src
        .split('\n')
        .filter((l) => /\btruncate\b/.test(l) && /(font-black|font-extrabold|font-bold) text-white|text-white truncate/.test(l))
        // the explorer list keeps one row height, so its long names shrink instead (checked below)
        .filter((l) => !/min-w-0 truncate text-xs font-extrabold text-white \$\{/.test(l));
      expect(cutName).toEqual([]);
    }
    for (const [path, src] of Object.entries(allSources)) {
      const cut = src
        .split('\n')
        // a fixed one-word title is short enough on any phone
        .filter((l) => /className="modal-title[^"]*\btruncate\b/.test(l) && !/>[^{<]+<\/h2>/.test(l));
      expect(cut, path).toEqual([]);
    }
  });

  it('long family names step down in the bench cells instead of spilling over', () => {
    expect(benchNameSizeClass('파티')).toBe('text-[11px]');
    expect(benchNameSizeClass('흐라벤베르흐')).toContain('text-[9px]');
    // the longest word decides, a space can break the line
    expect(benchNameSizeClass('디 그레고리오')).toContain('text-[10px]');
    expect(benchNameSizeClass('크바라츠헬리아')).toContain('text-[10px]');
    expect(marketWidgetsSrc).toContain('[overflow-wrap:anywhere] font-semibold leading-tight ${benchNameSizeClass(');
  });

  it('the market explorer keeps chemistry under the price, so the name has the first line', () => {
    const row = marketSrc.slice(marketSrc.indexOf('{pagedExplorerRows.map((row) => {'));
    const name = row.indexOf('{formatPlayerRecordName(row.player)}');
    const secondLine = row.indexOf('mt-0.5 flex h-4 items-center justify-end');
    const chem = row.indexOf('{row.quickChemDelta !== 0 && (');
    expect(name).toBeGreaterThan(0);
    expect(secondLine).toBeGreaterThan(name);
    expect(chem).toBeGreaterThan(secondLine);
    expect(row).toContain("'tracking-tighter max-sm:text-[11px]'");
  });

  it('the club window puts the view switch under the title on phones', () => {
    expect(clubSquadSrc).toContain('max-sm:order-last max-sm:w-full');
  });
});

describe('v12.91 2차 · 배당 목록의 번호는 진짜 순위 (newbie-5, textB-6)', () => {
  it('uses the saved place, the list place for the top five, and nothing for an old save', () => {
    expect(resolveOddsListRank({ oddsRank: 14 }, 5)).toBe(14);
    expect(resolveOddsListRank({}, 0)).toBe(1);
    expect(resolveOddsListRank({}, 4)).toBe(5);
    expect(resolveOddsListRank({}, 5)).toBeNull();
    expect(oddsPanelSrc).not.toContain('rankIdx + 1');
  });

  it('my best player carries his place among every candidate, not his row in the list', () => {
    const clubs = getLeagueById('epl')!.clubs;
    const rosters = Object.fromEntries(clubs.map((c) => [c.id, buildAiClubRoster(c, 'epl')]));
    const bestOvr = (id: string) => Math.max(...rosters[id].map((p) => p.ovr));
    const weakest = [...clubs].sort((a, b) => bestOvr(a.id) - bestOvr(b.id))[0];
    const snap = computeMvpOddsSnapshot({
      round: 0,
      totalRounds: 38,
      clubs: clubs.map((c) => ({ ...c, isUser: c.id === weakest.id })),
      standings: createInitialStandings(clubs),
      allPlayerStats: {},
      aiRosters: rosters,
      userStarters: rosters[weakest.id].slice(0, 11),
      userBench: rosters[weakest.id].slice(11, 16),
      userTeamId: weakest.id,
    });
    const mineIdx = snap.entries.findIndex((e) => e.isUserPlayer);
    expect(mineIdx).toBe(5);
    expect(snap.entries[mineIdx].oddsRank).toBeGreaterThan(6);
    expect(resolveOddsListRank(snap.entries[mineIdx], mineIdx)).toBe(snap.entries[mineIdx].oddsRank);
  });

  it('the Champions League odds window has one plain subtitle', () => {
    const step = (s: number, label: string) => ({ step: s, label, maxSteps: 17 });
    expect(formatUclOddsSubtitle('챔피언스리그', step(4, 'MD4'))).toBe('챔피언스리그 · 4R 기준');
    expect(formatUclOddsSubtitle('챔피언스리그', step(0, '개막'))).toBe('챔피언스리그 · 개막 전');
    expect(formatUclOddsSubtitle('챔피언스리그', step(13, '8강 1차'))).toBe('챔피언스리그 · 8강 1차 기준');
    expect(formatUclOddsSubtitle('챔피언스리그', step(17, '우승확정'))).toBe('챔피언스리그 · 대회 종료');
    expect(formatOddsStepLabel('우승확정')).toBe('우승 확정');
    expect(uclDashboardSrc).not.toContain('까지의 우승');
  });
});

describe('v12.91 2차 · 피치 카드 키보드 (code-2)', () => {
  it('a key pressed on a button inside a card stays with that button', () => {
    const handlers = pitchBoardSrc.split('onKeyDown={(e) => {').slice(1).map((s) => s.slice(0, 260));
    expect(handlers).toHaveLength(2);
    for (const h of handlers) expect(h).toContain('e.target !== e.currentTarget');
  });

  it('the role chip is a real button when it can be changed', () => {
    expect(pitchBoardSrc).toMatch(/onStarterRoleChipClick \? \(\s*<button\s+type="button"/);
  });
});

describe('v12.91 2차 · 표시만 바로잡은 것', () => {
  it('players of clubs outside the five leagues show their own country, not the Premier League (textB-2)', () => {
    const olympiacos = UCL_EXTERNAL_TEAMS.find((t) => t.club.id === 'ucl-olympiacos')!;
    expect(playerLeagueLabel(olympiacos.roster[0])).toBe('그리스 리그');
    for (const team of UCL_EXTERNAL_TEAMS)
      for (const p of team.roster) expect(playerLeagueLabel(p)).toBe(`${team.country} 리그`);
    expect(playerLeagueLabel({ id: 'epl-someone', leagueId: 'epl' })).toBe('프리미어리그');
  });

  it('the tier card prints the sponsor money a new career really gets (newbie-13)', () => {
    expect([startingSponsorM('small'), startingSponsorM('mid'), startingSponsorM('big')]).toEqual([7, 26, 60]);
    expect(tierPickerSrc).toContain('startingSponsorM(id)');
    expect(tierPickerSrc).not.toContain('시즌 뒤 기본 스폰서');
  });

  it('a score in the news never breaks over two lines (newbie-16)', () => {
    expect(keepScoreTogether('풀럼 1 - 0으로')).toBe('풀럼 1\u00A0-\u2060\u00A00으로');
    expect(keepScoreTogether('1 - 1 (PK 4 - 3)')).toBe('1\u00A0-\u2060\u00A01 (PK 4\u00A0-\u2060\u00A03)');
    expect(keepScoreTogether('2026 여름 - 겨울')).toBe('2026 여름 - 겨울');
    expect(newsFeedSrc).toContain('keepScoreTogether(out)');
  });

  it('the clubhouse only names the E key where there is a mouse (newbie-17)', () => {
    expect(clubhouseSrc).toMatch(/pointer-coarse:hidden">\s*E\s*</);
    expect(clubhouseSrc).toContain('hidden sm:pointer-fine:flex');
  });

  it('no list marks an away match with "@", and the recent results keep home first (newbie-15)', () => {
    for (const [path, src] of Object.entries(allSources)) expect(src, path).not.toContain("'vs' : '@'");
    // v15.8 the last match and the recent form live in the glance card, still home side first
    expect(seasonGlanceSrc).toMatch(
      /\{nameOf\(last\.homeTeamId\)\}[\s\S]{0,120}\{last\.homeGoals\}:\{last\.awayGoals\}[\s\S]{0,120}\{nameOf\(last\.awayTeamId\)\}/
    );
    expect(seasonGlanceSrc).toContain('${nameOf(m.homeTeamId)} ${m.homeGoals}:${m.awayGoals} ${nameOf(m.awayTeamId)}');
  });
});
