import { describe, expect, it } from 'vitest';
import freeAgentSrc from '../components/common/FreeAgentMarketModal.tsx?raw';
import helpSrc from '../components/common/InfoHelpButton.tsx?raw';
import managerFitSrc from '../components/common/ManagerFitBadge.tsx?raw';
import swipeTableSrc from '../components/common/SwipeTable.tsx?raw';
import midSeasonSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import analyticsSrc from '../components/league/TeamAnalyticsTab.tsx?raw';
import finalBoardSrc from '../components/multiplayer/league/MpLeagueFinalBoard.tsx?raw';
import mpSummarySrc from '../components/multiplayer/league/MpLeagueSeasonSummary.tsx?raw';
import formationSelectSrc from '../components/setup/FormationSelect.tsx?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import milestoneSrc from '../components/ucl/UclMilestoneModal.tsx?raw';
import { formatTieSummary } from '../components/ucl/uclTieVerdict';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { formatTitleEntryRecordText, normalizeLegacyDomesticSummary } from '../engine/oddsEngine';
import type { TitleOddsEntry } from '../types/game';
import type { Club } from '../types/league';
import type { UclKnockoutTie } from '../types/ucl';
import { formatSignedEuroM, keepScoreTogether } from '../utils/numberFormat';

const WJ = '\u2060';
const componentSources = import.meta.glob('../components/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** The JSX of the block that starts at `anchor`, a fixed number of characters long. */
const near = (src: string, anchor: string, before: number, after: number) => {
  const at = src.indexOf(anchor);
  expect(at, anchor).toBeGreaterThan(-1);
  return src.slice(Math.max(0, at - before), at + after);
};

describe('v12.91 round 2 · season-end screens keep names, scores and amounts whole', () => {
  it('the Ballon d\'Or winner wraps to a second line in solo and multiplayer (2-modes-6)', () => {
    for (const src of [seasonSummarySrc, finalBoardSrc]) {
      const block = near(src, '시즌 발롱도르 수상자', 0, 900);
      expect(block).toContain('PlayerNameButton');
      expect(block).toContain('leading-tight');
      expect(block).not.toMatch(/truncate|whitespace-nowrap/);
    }
  });

  it('the UCL final popup shows the shoot-out on its own line and never cuts a name (2-modes-7)', () => {
    const final = {
      stage: 'final',
      teamAId: USER_CLUB_ID,
      teamBId: 'rma',
      leg1: {
        homeTeamId: USER_CLUB_ID,
        awayTeamId: 'rma',
        homeGoals: 0,
        awayGoals: 0,
        extraTime: { penalties: { homePenGoals: 6, awayPenGoals: 5 } },
      },
    } as unknown as UclKnockoutTie;
    const clubs = { rma: { name: '레알 마드리드', shortName: 'RMA' } } as unknown as Record<string, Club>;
    expect(formatTieSummary(final, clubs, 'FUD')).toEqual({
      oppName: '레알 마드리드',
      scoreText: 'FUD 0 : 0 RMA',
      decidedText: '승부차기 6-5',
    });
    expect(milestoneSrc).not.toContain('truncate');
    expect(milestoneSrc).toMatch(/decidedText/);
  });

  it('the mid-season review names a place that exists for the training ground (2-solo-13)', () => {
    expect(midSeasonSrc).not.toContain('스쿼드 관리');
    expect(midSeasonSrc).toContain('스쿼드/전술 탭의 [훈련장]');
  });

  it('the final UCL table fits a phone without a sideways push (2-solo-19, 2-critic-9)', () => {
    expect(seasonSummarySrc).not.toContain('min-w-[380px]');
    for (const cell of ['>무</th>', '>패</th>', '>{row.drawn}</td>', '>{row.lost}</td>']) {
      expect(seasonSummarySrc).toMatch(new RegExp(`max-sm:hidden"${cell.replace(/[{}.]/g, '\\$&')}`));
    }
  });

  it('the sideways hint suits mouse and touch, and the fade stays off the numbers (2-critic-9)', () => {
    expect(swipeTableSrc).toContain('옆으로 더 보기');
    expect(swipeTableSrc).not.toContain('옆으로 밀기');
    expect(swipeTableSrc).not.toMatch(/\bw-8\b/);
  });

  it('bench, fit and formation labels are not covered or cut (2-solo-19)', () => {
    expect(formationSelectSrc).toMatch(/y=\{slotLabelY\(fmt\.slots, s, [\d.]+\)\}/);
    expect(managerFitSrc).not.toMatch(/truncate[^>]*>\{ms\.summary\}/);
    expect(marketWidgetsSrc).toContain('activeBenchIndex < realBench.length');
    expect(freeAgentSrc).not.toMatch(/truncate">\s*\{(player|sq|selectedReleaseEntry\.player)\.name\}/);
  });

  it('table cells keep a count and its unit on one line', () => {
    for (const src of [analyticsSrc, mpSummarySrc]) {
      expect(src).toMatch(/whitespace-nowrap">\s*\{r(ow)?\.minutesPlayed\.toLocaleString\(\)\}분/);
      expect(src).toMatch(/whitespace-nowrap">\s*<strong className="text-white">\{r(ow)?\.appearances\}/);
    }
  });
});

describe('v12.91 round 2 · a sign never parts from its amount (2-critic-17)', () => {
  it('signed money carries one sign, the real minus and no bare zero sign', () => {
    expect(formatSignedEuroM(5)).toBe(`+${WJ}€5M`);
    expect(formatSignedEuroM(-2.5)).toBe(`\u2212${WJ}€2.5M`);
    expect(formatSignedEuroM(0)).toBe('€0M');
    expect(formatSignedEuroM(-0.01)).toBe('€0M');
  });

  it('text that is only drawn gets the same glue', () => {
    expect(keepScoreTogether('오프시즌 +€5M')).toBe(`오프시즌 +${WJ}€5M`);
    expect(keepScoreTogether('승부차기 6-5')).toBe(`승부차기 6-${WJ}5`);
    expect(keepScoreTogether('SV전 3 - 0 대승')).toBe(`SV전 3\u00A0-${WJ}\u00A00 대승`);
    expect(helpSrc).toContain('keepScoreTogether');
  });

  it('no screen writes a sign next to € by hand', () => {
    const bad: string[] = [];
    for (const [path, src] of Object.entries(componentSources)) {
      for (const [i, line] of src.split('\n').entries()) {
        if (/[+\-\u2212±]€\$?\{/.test(line) && !/keepScoreTogether|title=|aria-label/.test(line)) {
          bad.push(`${path}:${i + 1} ${line.trim().slice(0, 90)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('a goal difference says what it is and stays with its number', () => {
    expect(normalizeLegacyDomesticSummary('EPL 1위 · 경기당 2.39점 · +53')).toBe(
      'EPL 1위 · 경기당 2.39점 · 득실\u00A0+53',
    );
    expect(normalizeLegacyDomesticSummary(normalizeLegacyDomesticSummary('분데스 2위 · 경기당 2.00점 · -4'))).toBe(
      '분데스 2위 · 경기당 2.00점 · 득실\u00A0-4',
    );
    const entry = { rank: 8, wins: 12, draws: 8, losses: 14, points: 44, goalDiff: -11 } as unknown as TitleOddsEntry;
    expect(formatTitleEntryRecordText(entry, 34)).toBe('8위 · 12승 8무 14패 · 승점 44 · 득실\u00A0-11');
    expect(seasonSummarySrc).not.toContain("득실{' '}");
  });
});
