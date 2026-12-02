import { memo } from 'react';
import type { Club, StandingRow } from '../../types/league';
import { JerseySvg } from '../common/JerseySvg';

interface StandingsTableProps {
  standings: StandingRow[];
  clubsById: Record<string, Club>;
  uclSpots?: number;
  midZoneSpots?: number;
  relegationSpots?: number;
  title?: string;
  topZoneLabel?: string;
  midZoneLabel?: string;
  bottomZoneLabel?: string;
  accent?: 'league' | 'ucl';
  onSelectClub?: (clubId: string) => void;
}

export const StandingsTable = memo(function StandingsTable({
  standings,
  clubsById,
  uclSpots = 4,
  midZoneSpots,
  relegationSpots = 3,
  title = '리그 순위표',
  topZoneLabel,
  midZoneLabel,
  bottomZoneLabel = '강등권',
  accent = 'league',
  onSelectClub,
}: StandingsTableProps) {
  const totalTeams = standings.length;
  const resolvedTopLabel = topZoneLabel ?? `1~${uclSpots}위 챔피언스리그 진출권`;

  return (
    <div
      className={`overflow-hidden rounded-lg border bg-panel ${
        accent === 'ucl' ? 'border-line-strong' : 'border-line'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line px-3 sm:px-4 py-2.5">
        <h2 className={`hud-title text-sm ${accent === 'ucl' ? 'hud-title--mono' : ''}`}>{title}</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="h-2.5 w-[3px] rounded-sm bg-slate-100" />
            {resolvedTopLabel}
          </span>
          {midZoneSpots && midZoneLabel && (
            <span className="hidden sm:flex items-center gap-1.5 text-slate-400">
              <span className="h-2.5 w-[3px] rounded-sm bg-slate-500" />
              {midZoneLabel}
            </span>
          )}
          {relegationSpots > 0 && (
            <span className="hidden sm:flex items-center gap-1.5 text-rose-400">
              <span className="h-2.5 w-[3px] rounded-sm bg-rose-500" />
              {bottomZoneLabel}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] sm:text-xs tabular-nums">
          <thead>
            <tr className="border-b border-line bg-canvas/50 text-[10px] sm:text-[11px] font-semibold text-slate-500">
              <th className="py-1.5 sm:py-2.5 pl-2 sm:pl-3 pr-1 sm:pr-2 w-8 sm:w-10 text-center whitespace-nowrap">#</th>
              <th className="py-1.5 sm:py-2.5 px-1.5 sm:px-2 whitespace-nowrap">구단</th>
              <th className="py-1.5 sm:py-2.5 px-1 sm:px-1.5 text-center whitespace-nowrap">경기</th>
              <th className="py-1.5 sm:py-2.5 px-1 sm:px-1.5 text-center whitespace-nowrap">승</th>
              <th className="py-1.5 sm:py-2.5 px-1 sm:px-1.5 text-center whitespace-nowrap">무</th>
              <th className="py-1.5 sm:py-2.5 px-1 sm:px-1.5 text-center whitespace-nowrap">패</th>
              <th className="py-1.5 sm:py-2.5 px-1.5 text-center hidden sm:table-cell whitespace-nowrap">득</th>
              <th className="py-1.5 sm:py-2.5 px-1.5 text-center hidden sm:table-cell whitespace-nowrap">실</th>
              <th className="py-1.5 sm:py-2.5 px-1 sm:px-1.5 text-center whitespace-nowrap">득실</th>
              <th className="py-1.5 sm:py-2.5 px-1.5 sm:px-2 text-center text-slate-200 whitespace-nowrap">승점</th>
              <th className="py-1.5 sm:py-2.5 pr-3 pl-2 text-right hidden md:table-cell whitespace-nowrap">최근</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {standings.map((row, idx) => {
              const rank = idx + 1;
              const isUcl = rank <= uclSpots;
              const isMidZone = Boolean(midZoneSpots && rank > uclSpots && rank <= midZoneSpots);
              const isRelegation = rank > totalTeams - relegationSpots;
              const club = clubsById[row.teamId];

              return (
                <tr
                  key={row.teamId}
                  onClick={onSelectClub ? () => onSelectClub(row.teamId) : undefined}
                  className={`relative transition-colors duration-150 ${
                    onSelectClub ? 'cursor-pointer' : ''
                  } ${
                    row.isUser
                      ? 'bg-white/[0.04] hover:bg-white/[0.07]'
                      : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <td className="relative py-1 sm:py-2 pl-2 sm:pl-3 pr-1 sm:pr-2 text-center font-display text-xs sm:text-sm font-bold">
                    {isUcl && (
                      <span className="absolute inset-y-0 left-0 w-[3px] bg-slate-100" />
                    )}
                    {isMidZone && (
                      <span className="absolute inset-y-0 left-0 w-[3px] bg-slate-500" />
                    )}
                    {isRelegation && (
                      <span className="absolute inset-y-0 left-0 w-[3px] bg-rose-500" />
                    )}
                    <span
                      className={
                        isUcl
                          ? 'text-white'
                          : isMidZone
                            ? 'text-slate-300'
                            : isRelegation
                              ? 'text-rose-400'
                              : 'text-slate-400'
                      }
                    >
                      {rank}
                    </span>
                  </td>

                  <td className="py-1 sm:py-2 px-1.5 sm:px-2">
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-[110px] sm:min-w-[130px]">
                      <JerseySvg
                        primaryColor={row.primaryColor}
                        secondaryColor={row.secondaryColor}
                        pattern={club?.pattern}
                        size={18}
                      />
                      <span
                        className={`truncate ${
                          row.isUser
                            ? 'font-extrabold text-white'
                            : 'font-medium text-slate-200'
                        } ${onSelectClub ? 'hover:text-white hover:underline' : ''}`}
                      >
                        {row.teamName}
                      </span>
                      {row.isUser && (
                        <span className="rounded border border-line-strong px-1 py-px text-[8px] sm:text-[9px] font-bold text-white shrink-0">
                          MY
                        </span>
                      )}
                      {isUcl && rank === 1 && row.played > 0 && (
                        <span className="hidden sm:inline shrink-0 rounded border border-amber-400/30 px-1 py-px text-[9px] font-bold text-amber-300">
                          1위
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center text-slate-300">
                    {row.played}
                  </td>
                  <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center text-slate-300">
                    {row.won}
                  </td>
                  <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center text-slate-400">
                    {row.drawn}
                  </td>
                  <td className="py-1 sm:py-2 px-1 sm:px-1.5 text-center text-slate-400">
                    {row.lost}
                  </td>
                  <td className="py-1 sm:py-2 px-1.5 text-center text-slate-400 hidden sm:table-cell">
                    {row.goalsFor}
                  </td>
                  <td className="py-1 sm:py-2 px-1.5 text-center text-slate-400 hidden sm:table-cell">
                    {row.goalsAgainst}
                  </td>
                  <td
                    className={`py-1 sm:py-2 px-1 sm:px-1.5 text-center font-semibold ${
                      row.goalDifference > 0
                        ? 'text-emerald-400'
                        : row.goalDifference < 0
                          ? 'text-rose-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {row.goalDifference > 0
                      ? `+${row.goalDifference}`
                      : row.goalDifference}
                  </td>
                  <td className="py-1 sm:py-2 px-1.5 sm:px-2 text-center font-display text-sm sm:text-base font-bold text-white">
                    {row.points}
                  </td>
                  <td className="py-1 sm:py-2 pr-3 pl-2 hidden md:table-cell">
                    <div className="flex items-center justify-end gap-1">
                      {row.form.length === 0 ? (
                        <span className="text-slate-600">-</span>
                      ) : (
                        row.form.map((f, fIdx) => (
                          <span
                            key={fIdx}
                            className={`flex h-4 w-4 items-center justify-center rounded text-[9px] font-extrabold ${
                              f === 'W'
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : f === 'D'
                                  ? 'bg-hover text-slate-300'
                                  : 'bg-rose-500/25 text-rose-300'
                            }`}
                          >
                            {f}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
