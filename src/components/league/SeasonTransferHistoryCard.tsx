import { useMemo } from 'react';
import {
  getSeasonTransferLog,
  transferLogKindLabel,
  transferLogTimeLabel,
} from '../../engine/seasonTransferLog';
import type { SeasonState } from '../../types/game';
import type { Player } from '../../types/player';
import { formatEuroM } from '../../utils/numberFormat';

interface SeasonTransferHistoryCardProps {
  season: SeasonState;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  userClubName: string;
}

/** Every player who came or went this season: sales, signings, loans, free agents, swaps. */
export function SeasonTransferHistoryCard({
  season,
  starters,
  bench,
  userClubName,
}: SeasonTransferHistoryCardProps) {
  const log = useMemo(
    () => getSeasonTransferLog({ season, starters, bench, userClubName }),
    [season, starters, bench, userClubName],
  );
  const inCount = log.filter((e) => e.direction === 'in').length;
  const outCount = log.length - inCount;

  return (
    <div className="rounded-lg border border-line bg-panel p-3 sm:p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="hud-title text-xs">시즌 이적 내역</h3>
        {log.length > 0 && (
          <span className="text-[11px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
            들어온 선수 {inCount} · 나간 선수 {outCount}
          </span>
        )}
      </div>
      {log.length === 0 ? (
        <p className="empty-state">이번 시즌 이적 없음</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {log.map((e, idx) => {
            const isIn = e.direction === 'in';
            const detail = [transferLogTimeLabel(e), e.clubName].filter(Boolean).join(' · ');
            return (
              <li
                key={`${e.direction}-${e.playerId}-${idx}`}
                className="flex items-center justify-between gap-2 py-2 text-xs tabular-nums"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`w-[3.75rem] shrink-0 rounded border px-1 py-0.5 text-center text-[10px] font-black leading-tight whitespace-nowrap ${
                      isIn
                        ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
                        : 'border-rose-400/40 bg-rose-500/12 text-rose-200'
                    }`}
                  >
                    {isIn ? '들어옴' : '나감'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <span className="truncate font-bold text-white">{e.playerName}</span>
                      <span className="shrink-0 text-[11px] font-bold text-slate-400">OVR {e.ovr}</span>
                    </div>
                    {detail && <div className="truncate text-[11px] text-slate-400">{detail}</div>}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[11px] font-bold text-slate-200 whitespace-nowrap">
                    {transferLogKindLabel(e)}
                  </div>
                  {Boolean(e.feeM) && (
                    <div className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
                      {formatEuroM(e.feeM ?? 0)}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
