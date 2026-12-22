import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import { GoalEventLine } from '../components/common/GoalEventNames';
import matchDetailSrc from '../components/common/MatchDetailModal.tsx?raw';
import playerDetailSrc from '../components/common/PlayerDetailModal.tsx?raw';
import { PlayerNameButton } from '../components/common/PlayerNameButton';
import saveToastSrc from '../components/common/SaveStatusToast.tsx?raw';
import stripSrc from '../components/common/UnifiedTacticsStrip.tsx?raw';
import guideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import fastSimSrc from '../components/league/FastSimModal.tsx?raw';
import finaleSrc from '../components/league/LeagueFinaleBannerModal.tsx?raw';
import liveSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import tacticsRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import { MatchReportPanel } from '../components/league/MatchReportPanel';
import reportSrc from '../components/league/MatchReportPanel.tsx?raw';
import dashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import achievementToastSrc from '../components/legacy/AchievementToast.tsx?raw';
import squadTabSrc from '../components/transfer/MarketSquadTacticsTab.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import uclFastSimSrc from '../components/ucl/UclLeaguePhaseFastSimModal.tsx?raw';
import { getLeagueById } from '../engine/dataLoader';
import type { Club, MatchEvent, MatchResult } from '../types/league';
import { matchStageTitle } from '../utils/matchStage';

const text = (html: string): string => html.replace(/<[^>]*>/g, '');

const [homeClub, awayClub] = getLeagueById('epl')!.clubs;
const clubsById: Record<string, Club> = { [homeClub.id]: homeClub, [awayClub.id]: awayClub };
const goal = (minute: number, teamId: string, scorerName: string, assistName?: string): MatchEvent =>
  ({
    minute,
    teamId,
    type: 'goal',
    scorerId: `s${minute}`,
    scorerName,
    ...(assistName ? { assistId: `a${minute}`, assistName } : {}),
    description: `골! ${scorerName}`,
  }) as unknown as MatchEvent;
const record = (over: Partial<MatchResult> = {}): MatchResult =>
  ({
    fixtureId: 'f14',
    round: 14,
    homeTeamId: homeClub.id,
    awayTeamId: awayClub.id,
    homeGoals: 2,
    awayGoals: 1,
    homeXg: 1.7,
    awayXg: 1,
    homePossession: 57,
    homeShots: 12,
    awayShots: 7,
    homeShotsOnTarget: 5,
    awayShotsOnTarget: 3,
    homeFormation: '4-3-3',
    awayFormation: '4-2-3-1',
    homeTactic: 'possession',
    awayTactic: 'gegenpressing',
    momPlayerId: 's13',
    momPlayerName: '추키',
    momRating: 8.7,
    playerRatings: [],
    events: [goal(13, homeClub.id, '추키', '파티'), goal(50, awayClub.id, '네투', '팔머'), goal(64, homeClub.id, '파티')],
    ...over,
  }) as unknown as MatchResult;
const panel = (match: MatchResult): string =>
  renderToStaticMarkup(
    createElement(MatchReportPanel, {
      match,
      clubsById,
      myTeamId: homeClub.id,
      onSelectPlayer: () => {},
      onOpenDetail: () => {},
    }),
  );

describe('2-critic-3 · 골 줄은 글자 높이대로, 도움은 도움이라고 쓴다', () => {
  it('a name button adds no height of its own: the 36px to press is the invisible area', () => {
    const html = renderToStaticMarkup(createElement(PlayerNameButton, { onClick: () => {}, children: '추키' }));
    expect(html).toContain('hit-40');
    expect(html).not.toMatch(/min-h-|\bpy-|-my-/);
  });

  it('both columns read scorer first, then "도움 이름" on the next line', () => {
    const line = (side: 'home' | 'away'): string =>
      renderToStaticMarkup(
        createElement(GoalEventLine, {
          event: goal(50, awayClub.id, '네투', '팔머'),
          minute: "50'",
          side,
          minuteClass: '',
          scorerClass: '',
          assistClass: '',
          onSelectPlayer: () => {},
        }),
      );
    expect(text(line('home')).replace('&#x27;', "'")).toBe("50'네투도움 팔머");
    expect(text(line('away')).replace('&#x27;', "'")).toBe("네투도움 팔머50'");
    // the two names are closer than 36px: their text lies over the invisible areas, so each opens its own player
    expect(line('away').match(/<button[^>]*><span class="relative z-\[1\]">/g)).toHaveLength(2);
    expect(matchDetailSrc).toContain('<GoalEventLine');
    expect(reportSrc).toContain('<GoalEventLine');
  });

  it('the quick result window says it the same way', () => {
    expect(dashboardSrc).not.toContain('(도움: {ev.assistName})');
    expect(dashboardSrc).toContain('도움 {ev.assistName}');
  });
});

describe('2-critic-4 · 중계 문장이 낱말 가운데서 꺾이지 않는다', () => {
  it('every printed match line keeps its words whole', () => {
    for (const src of [reportSrc, liveSrc, matchDetailSrc]) {
      const spans = [...src.matchAll(/<span([^>]*)>\s*\{(?:keepScoreTogether\(readMatchLine\(ev\.description\)\)|ev\.description|item\.text)\}/g)];
      expect(spans.length).toBeGreaterThan(0);
      for (const m of spans) expect(m[1]).toContain('break-keep');
    }
  });
});

describe('2-critic-5 · 직접 본 경기와 스킵한 경기의 제목이 같다', () => {
  it('a league record is "14라운드" with or without the label it was played under', () => {
    expect(matchStageTitle({ round: 14 })).toBe('14라운드');
    expect(matchStageTitle({ round: 14, competition: 'league', competitionLabel: '프리미어리그 14R' })).toBe('14라운드');
    // an older save has the label but not the competition
    expect(matchStageTitle({ round: 14, competitionLabel: '리그 1 14R' })).toBe('14라운드');
    expect(matchStageTitle({ round: 14, competitionLabel: '리그 14R' }, '리그')).toBe('리그 14라운드');
  });

  it('other matches keep their own name', () => {
    expect(matchStageTitle({ round: 3, competition: 'ucl', competitionLabel: 'UCL 리그 페이즈 3R' })).toBe('UCL 리그 페이즈 3R');
    expect(matchStageTitle({ round: 3, competitionLabel: 'UCL 리그 페이즈 3R' })).toBe('UCL 리그 페이즈 3R');
    expect(matchStageTitle({ round: 24, competition: 'cup', competitionLabel: 'FA 컵 준결승' })).toBe('FA 컵 4강');
    expect(matchStageTitle({ round: 1, competition: 'ucl', competitionLabel: '1대1 블라인드 대전 · #3' })).toBe('1대1 블라인드 대전 · #3');
  });

  it('the card reads the same either way and its buttons never drop to the left', () => {
    const watched = panel(record({ competition: 'league', competitionLabel: '프리미어리그 14R' }));
    const skipped = panel(record());
    for (const html of [watched, skipped]) expect(html).toContain('직전 경기 · 14라운드');
    expect(watched).not.toContain('14R');
    const header = reportSrc.slice(reportSrc.indexOf('{/* Header */}'), reportSrc.indexOf('{/* Scoreboard */}'));
    expect(header).toContain('flex items-start justify-between');
    expect(header).toContain('shrink-0 items-center gap-1.5');
  });
});

describe('2-critic-12 · 연속 스킵 창도 승·무·패', () => {
  it('the result badge is written in Korean', () => {
    for (const src of [fastSimSrc, uclFastSimSrc]) {
      expect(src).toContain("ug > og ? '승' : ug < og ? '패' : '무'");
      expect(src).not.toMatch(/resTag === '[WDL]'/);
    }
  });
});

describe('2-critic-16 · 결과 창의 [확인]은 늘 같은 자리', () => {
  it('nothing of changing length shares the footer with the button', () => {
    const modal = dashboardSrc.slice(dashboardSrc.indexOf('key={`quick-skip-${m.fixtureId}`}'));
    const footerAt = modal.indexOf('modal-footer');
    const footer = modal.slice(footerAt, modal.indexOf('</button>', footerAt));
    expect(footer).not.toContain('MomNameRating');
    expect(footer).toContain('w-full');
    expect(modal.indexOf('<MomNameRating')).toBeLessThan(footerAt);
  });
});

describe('2-critic-18 · 작은 버튼이 혼자 한 줄을 쓰지 않는다', () => {
  it('the coach switch sits on the tactic row in the league and the Champions League', () => {
    for (const src of [dashboardSrc, uclDashboardSrc]) {
      expect(src).toMatch(/tacticHeaderAction=\{\s*\w+ \? undefined : <CoachVariationToggle \/>\s*\}/);
      expect(src.match(/<CoachVariationToggle \/>/g)).toHaveLength(1);
    }
    expect(tacticsRoomSrc).toContain('{tacticHeaderAction}');
    // the guide points at the place it is in now
    expect(guideSrc).toContain('경기 탭의 전술 줄이나 [연속 스킵] 창에서 [코치 변주 켬]');
    expect(uclDashboardSrc).toContain('flex flex-wrap gap-2 max-sm:[&>.btn-ghost]:flex-1');
  });

  it('the ? is right beside the percentage and the first OVR label stays on one line', () => {
    const fit = stripSrc.indexOf('완성도 {p.tacticalFit}%');
    const help = stripSrc.indexOf('aria-label="전술 지표 안내 열기"');
    expect(help).toBeGreaterThan(fit);
    expect(help).toBeLessThan(stripSrc.indexOf('{matchup.zones.map('));
    expect(squadTabSrc).toMatch(/className="whitespace-nowrap[^"]*">선발 OVR</);
    expect(playerDetailSrc).toMatch(/className="whitespace-nowrap[^"]*">기본 OVR</);
  });
});

describe('2-critic-1 · 시즌 마감 창의 전적이 제 칸 안에 있다', () => {
  it('the record column is as wide as its text on phones', () => {
    expect(finaleSrc).toContain('grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)_minmax(0,1.15fr)] divide-x');
  });
});

describe('2-critic-19 · 알림이 진행 버튼을 덮지 않는다', () => {
  it('phones show one achievement at a time under the header, after the other notices', () => {
    expect(achievementToastSrc).toContain('max-sm:top-14 max-sm:bottom-auto');
    expect(achievementToastSrc).toContain('max-sm:[&:not(:first-child)]:hidden');
    expect(appSrc).toContain('waiting={injuryReturnToasts.length > 0 || rolePlaystyleToasts.length > 0}');
    expect(saveToastSrc).toContain('max-sm:bottom-20');
  });
});
