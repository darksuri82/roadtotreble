import { ArrowUpDown, Crown, Diamond } from 'lucide-react';
import { SwipeTable } from '../common/SwipeTable';
import { useState } from 'react';
import { formatMainPositions } from '../../engine/positionEngine';
import type {
  SquadPlayerAnalyticsRow,
  TeamSeasonAnalytics,
} from '../../types/league';
import {
  getClassicEraMeta,
  SUPERSTAR_MIN_OVR,
} from '../../types/player';
import { PlayerNameButton } from '../common/PlayerNameButton';
import { matchVenueLabel } from '../../utils/matchVenue';

interface TeamAnalyticsTabProps {
  teamAnalytics: TeamSeasonAnalytics;
  squadRows: SquadPlayerAnalyticsRow[];
  clubName: string;
  onSelectPlayer?: (playerId: string) => void;
}

type SquadSortKey =
  | 'apps'
  | 'mins'
  | 'goals'
  | 'assists'
  | 'ga'
  | 'xg'
  | 'cs'
  | 'mom'
  | 'rating';

const SORT_KEY_LABEL: Record<SquadSortKey, string> = {
  apps: '출전',
  mins: '출전 시간',
  goals: '골',
  assists: '도움',
  ga: '공격포인트',
  xg: 'xG',
  cs: '클린시트',
  mom: 'MOM',
  rating: '평점',
};

export function TeamAnalyticsTab({
  teamAnalytics: t,
  squadRows,
  clubName,
  onSelectPlayer,
}: TeamAnalyticsTabProps) {
  const [sortKey, setSortKey] = useState<SquadSortKey>('rating');
  // A tie settled on penalties is a draw in W-D-L, so the line says how those ended
  const shootoutText =
    t.shootoutWins || t.shootoutLosses
      ? ` · 승부차기 ${[
          t.shootoutWins ? `${t.shootoutWins}승` : '',
          t.shootoutLosses ? `${t.shootoutLosses}패` : '',
        ]
          .filter(Boolean)
          .join(' ')}`
      : '';

  const sortedSquad = [...squadRows].sort((a, b) => {
    switch (sortKey) {
      case 'apps':
        return b.appearances - a.appearances || b.minutesPlayed - a.minutesPlayed;
      case 'mins':
        return b.minutesPlayed - a.minutesPlayed || b.appearances - a.appearances;
      case 'goals':
        return b.goals - a.goals || b.xg - a.xg;
      case 'assists':
        return b.assists - a.assists || b.goals - a.goals;
      case 'ga':
        return b.goalContributions - a.goalContributions || b.avgRating - a.avgRating;
      case 'xg':
        return b.xg - a.xg;
      case 'cs':
        return b.cleanSheets - a.cleanSheets || b.avgRating - a.avgRating;
      case 'mom':
        return b.momCount - a.momCount || b.avgRating - a.avgRating;
      case 'rating':
      default:
        return b.avgRating - a.avgRating || b.goalContributions - a.goalContributions;
    }
  });

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4">
          {t.competitionScope === 'combined' ? (
            <>
              <div className="text-[11px] text-slate-400">
                모든 대회 승률
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-2xl font-bold text-amber-300">
                  {(
                    t.winRatePct ??
                    (t.played > 0 ? Math.round((t.won / t.played) * 1000) / 10 : 0)
                  ).toFixed(1)}
                  %
                </span>
                {typeof t.leaguePoints === 'number' && (
                  <span className="text-xs font-bold text-emerald-300 whitespace-nowrap">
                    리그 승점 {t.leaguePoints}점
                  </span>
                )}
              </div>
              <div className="mt-1 break-keep text-[11px] text-slate-400">
                {t.won}승 {t.drawn}무 {t.lost}패 ({t.played}경기)
                {shootoutText}
              </div>
            </>
          ) : t.competitionScope === 'cup' || t.competitionScope === 'ucl' ? (
            <>
              <div className="text-[11px] text-slate-400">
                대회 성적
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-2xl font-bold text-amber-300">
                  {t.rankLabel ?? '-'}
                </span>
                <span className="font-display text-sm font-bold text-emerald-300 whitespace-nowrap">
                  승률{' '}
                  {(
                    t.winRatePct ??
                    (t.played > 0 ? Math.round((t.won / t.played) * 1000) / 10 : 0)
                  ).toFixed(1)}
                  %
                </span>
              </div>
              <div className="mt-1 break-keep text-[11px] text-slate-400">
                {t.won}승 {t.drawn}무 {t.lost}패 ({t.played}경기)
                {shootoutText}
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] text-slate-400">
                리그 순위 · 승점
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="font-display text-2xl font-bold text-amber-300">
                  {t.rankLabel ?? (t.finalRank > 0 ? `${t.finalRank}위` : '-')}
                </span>
                <span className="font-display text-lg font-bold text-white">
                  {t.points}점
                </span>
              </div>
              <div className="mt-1 break-keep text-[11px] text-slate-400">
                {t.won}승 {t.drawn}무 {t.lost}패 ({t.played}경기 · 승률{' '}
                {(
                  t.winRatePct ??
                  (t.played > 0 ? Math.round((t.won / t.played) * 1000) / 10 : 0)
                ).toFixed(1)}
                %)
              </div>
            </>
          )}
        </div>

        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4">
          <div className="text-[11px] text-slate-400">득점 · 실점 · 득실</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-2xl font-bold text-white">
              {t.goalsFor} : {t.goalsAgainst}
            </span>
            <span
              className={`font-display text-sm font-bold ${
                t.goalDifference >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              ({t.goalDifference >= 0 ? `+${t.goalDifference}` : t.goalDifference})
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            클린시트 <strong className="text-sky-300">{t.cleanSheets}회</strong>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4">
          <div className="text-[11px] text-slate-400">
            xG와 실제 득점
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-2xl font-bold text-emerald-300">
              {t.totalXg.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">→ {t.goalsFor}골</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            결정력{' '}
            <strong
              className={
                t.finishingDiff >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }
            >
              {t.finishingDiff >= 0 ? `+${t.finishingDiff.toFixed(2)}` : t.finishingDiff.toFixed(2)}
            </strong>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4">
          <div className="text-[11px] text-slate-400">
            xGA와 실제 실점
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-2xl font-bold text-sky-300">
              {t.totalXga.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">→ {t.goalsAgainst}실점</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            실점 억제{' '}
            <strong
              className={
                t.preventedDiff >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }
            >
              {t.preventedDiff >= 0 ? `+${t.preventedDiff.toFixed(2)}` : t.preventedDiff.toFixed(2)}
            </strong>
          </div>
        </div>
      </div>

      {/* Home/Away Splits + Averages + Streaks & Biggest Win */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 tabular-nums">
        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
          <div className="hud-title hud-title--mono text-xs">홈 · 원정</div>
          <div className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-xs whitespace-nowrap">
            <span className="font-semibold text-emerald-300">홈 ({t.homeRecord.played}경기)</span>
            <span className="font-bold text-white">
              {t.homeRecord.won}승 {t.homeRecord.drawn}무 {t.homeRecord.lost}패
            </span>
            <span className="text-slate-400">
              {t.homeRecord.gf}:{t.homeRecord.ga}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-xs whitespace-nowrap">
            <span className="font-semibold text-sky-300">원정 ({t.awayRecord.played}경기)</span>
            <span className="font-bold text-white">
              {t.awayRecord.won}승 {t.awayRecord.drawn}무 {t.awayRecord.lost}패
            </span>
            <span className="text-slate-400">
              {t.awayRecord.gf}:{t.awayRecord.ga}
            </span>
          </div>
          {t.neutralRecord && (
            <div className="flex items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-xs whitespace-nowrap">
              <span className="font-semibold text-slate-300">중립 ({t.neutralRecord.played}경기)</span>
              <span className="font-bold text-white">
                {t.neutralRecord.won}승 {t.neutralRecord.drawn}무 {t.neutralRecord.lost}패
              </span>
              <span className="text-slate-400">
                {t.neutralRecord.gf}:{t.neutralRecord.ga}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
          <div className="hud-title text-xs">
            경기당 평균
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-canvas px-1 py-2.5">
              <div className="text-[10px] text-slate-500 whitespace-nowrap">점유율</div>
              <div className="font-display text-lg font-bold text-white">
                {t.avgPossession.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-canvas px-1 py-2.5">
              <div className="text-[10px] text-slate-500 whitespace-nowrap">슈팅</div>
              <div className="font-display text-lg font-bold text-white">
                {t.avgShots.toFixed(1)}
              </div>
            </div>
            <div className="rounded-md bg-canvas px-1 py-2.5">
              <div className="text-[10px] text-slate-500 whitespace-nowrap">유효슈팅</div>
              <div className="font-display text-lg font-bold text-sky-300">
                {t.avgShotsOnTarget.toFixed(1)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
          <div className="hud-title hud-title--gold text-xs">
            연속 기록
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-md bg-canvas p-2">
              <div className="text-[10px] text-slate-500 whitespace-nowrap">최다 연승</div>
              <div className="font-display text-lg font-bold text-emerald-300">
                {t.maxWinStreak}연승
              </div>
            </div>
            <div className="rounded-md bg-canvas p-2">
              <div className="text-[10px] text-slate-500 whitespace-nowrap">최다 무패</div>
              <div className="font-display text-lg font-bold text-amber-300">
                {t.maxUnbeatenStreak}경기
              </div>
            </div>
          </div>
          <div className="rounded-md bg-canvas px-3 py-1.5 text-[11px] text-slate-300 flex items-center justify-between gap-2">
            <span className="shrink-0 text-slate-500">가장 크게 이긴 경기</span>
            {t.biggestWin ? (
              <span className="min-w-0 break-keep text-right font-bold text-white">
                {t.biggestWin.roundLabel} {matchVenueLabel(t.biggestWin.venue ?? (t.biggestWin.isHome ? 'home' : 'away'))} ·{' '}
                {t.biggestWin.opponentName}{' '}
                <span className="whitespace-nowrap">
                  ({t.biggestWin.userGoals}-{t.biggestWin.oppGoals})
                </span>
              </span>
            ) : (
              <span className="text-slate-500">아직 없음</span>
            )}
          </div>
        </div>
      </div>

      {/* Sortable 16-Player Detailed Squad Analytics Table */}
      <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="hud-title text-sm">
              {clubName} 선수 기록
            </h3>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500 whitespace-nowrap">
            <ArrowUpDown className="w-3 h-3" />
            정렬: {SORT_KEY_LABEL[sortKey]}
          </span>
        </div>

        <SwipeTable className="rounded-md bg-canvas">
          <table className="w-full text-left text-xs tabular-nums whitespace-nowrap">
            <thead>
              <tr className="border-b border-line text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-3 max-sm:px-2">선수</th>
                <th className="py-2.5 px-2 text-center">뛴 자리</th>
                <th className="py-2.5 px-3 max-sm:px-2 text-center">
                  <button type="button" onClick={() => setSortKey('rating')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-emerald-300 ${sortKey === 'rating' ? 'text-white' : ''}`}>
                    평점
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('goals')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'goals' ? 'text-white' : ''}`}>
                    골
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('assists')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'assists' ? 'text-white' : ''}`}>
                    도움
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('apps')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'apps' ? 'text-white' : ''}`}>
                    출전(선발/교체)
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('mins')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'mins' ? 'text-white' : ''}`}>
                    출전시간
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('ga')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'ga' ? 'text-white' : ''}`}>
                    G+A
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('xg')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'xg' ? 'text-white' : ''}`}>
                    xG
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('cs')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'cs' ? 'text-white' : ''}`}>
                    CS
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('mom')} className={`min-h-8 cursor-pointer transition-colors duration-150 hover:text-white ${sortKey === 'mom' ? 'text-white' : ''}`}>
                    MOM
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedSquad.map((row) => (
                <tr
                  key={row.playerId}
                  className="transition-colors duration-150 hover:bg-slate-400/5"
                >
                  <td className="py-2.5 px-3 max-sm:w-36 max-sm:min-w-36 max-sm:max-w-36 max-sm:px-2 max-sm:whitespace-normal break-keep">
                    <div className="flex items-center gap-1.5">
                      {onSelectPlayer ? (
                        <PlayerNameButton
                          onClick={() => onSelectPlayer(row.playerId)}
                          className="font-bold text-slate-100"
                        >
                          {row.playerName}
                        </PlayerNameButton>
                      ) : (
                        <span className="font-bold text-slate-100">
                          {row.playerName}
                        </span>
                      )}
                      {row.isLegend && (() => {
                        const eraMeta = row.classicEra
                          ? getClassicEraMeta(row.classicEra)
                          : null;
                        return eraMeta ? (
                          <span
                            className={`rounded px-1 py-px text-[10px] font-black shrink-0 ${eraMeta.badgeClass}`}
                            title={eraMeta.fullLabel}
                          >
                            {eraMeta.shortLabel}
                          </span>
                        ) : (
                          <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                        );
                      })()}
                      {!row.isLegend && row.ovr >= SUPERSTAR_MIN_OVR && (
                        <Diamond className="w-3 h-3 text-cyan-300 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      <span className="whitespace-nowrap">OVR {row.ovr}</span>{' '}
                      <span className="whitespace-nowrap">· 스태미나 {row.stamina}</span>{' '}
                      <span className="whitespace-nowrap">
                        ·{' '}
                        {formatMainPositions({ mainPositions: row.mainPositions })}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <span className="hud-chip whitespace-nowrap">
                      {row.primaryDeployedPosition}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 max-sm:px-2 text-center font-display text-sm font-bold text-emerald-300">
                    {row.appearances > 0 ? row.avgRating.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-white">
                    {row.goals}
                  </td>
                  <td className="py-2.5 px-2 text-center font-semibold text-sky-300">
                    {row.assists}
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-300 whitespace-nowrap">
                    <strong className="text-white">{row.appearances}</strong>{' '}
                    <span className="text-[10px] text-slate-500">
                      ({row.starts}/{row.subAppearances})
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-300 whitespace-nowrap">
                    {row.minutesPlayed.toLocaleString()}분
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-emerald-300">
                    {row.goalContributions}
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-300">
                    {row.xg.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-2 text-center text-slate-300">
                    {row.position === 'GK' || row.position === 'DF'
                      ? row.cleanSheets
                      : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-center font-bold text-amber-300">
                    {row.momCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SwipeTable>
      </div>
    </div>
  );
}
