import { Award, Flame, Trophy } from 'lucide-react';
import type { MonthlyAwardRecord, PotmHotStreakEntry } from '../../types/game';

interface MonthlyAwardsHistoryCardProps {
  history: readonly MonthlyAwardRecord[];
  activeHotStreaks?: readonly PotmHotStreakEntry[];
  onSelectPlayer?: (playerId: string) => void;
}

export function MonthlyAwardsHistoryCard({
  history,
  activeHotStreaks = [],
  onSelectPlayer,
}: MonthlyAwardsHistoryCardProps) {
  if (history.length === 0) return null;

  return (
    <div className="rounded-lg border border-line bg-panel p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <h3 className="hud-title hud-title--gold text-xs">
            이달의 선수 · 감독
          </h3>
        </div>
        {activeHotStreaks.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap tabular-nums">
            <Flame className="w-3 h-3 text-amber-300 shrink-0" />
            {activeHotStreaks[0].playerName} OVR +1 ({activeHotStreaks[0].matchesRemaining}경기 남음)
          </span>
        )}
      </div>

      <div className="divide-y divide-line border-t border-line">
        {[...history].reverse().map((rec) => {
          const isDefOrGk =
            rec.potm.position === 'GK' || rec.potm.position === 'DF';
          return (
            <div
              key={rec.id}
              className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:items-center text-[11px] tabular-nums"
            >
              <div className="sm:col-span-2 font-mono text-[11px] font-bold text-slate-400 whitespace-nowrap">
                {rec.fromRound}~{rec.toRound}R
              </div>
              <div className="sm:col-span-6 flex items-center gap-1.5 min-w-0">
                <Award className="w-3 h-3 text-amber-300 shrink-0" />
                <span
                  className="h-2 w-2 rounded-full shrink-0 ring-1 ring-white/30"
                  style={{ backgroundColor: rec.potm.teamPrimaryColor }}
                />
                {onSelectPlayer ? (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(rec.potm.playerId)}
                    className={`tap-pad truncate font-extrabold hover:underline cursor-pointer ${
                      rec.potm.isUserPlayer ? 'text-emerald-300' : 'text-white'
                    }`}
                  >
                    {rec.potm.playerName}
                  </button>
                ) : (
                  <span
                    className={`truncate font-extrabold ${
                      rec.potm.isUserPlayer ? 'text-emerald-300' : 'text-white'
                    }`}
                  >
                    {rec.potm.playerName}
                  </span>
                )}
                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                  ({rec.potm.teamShortName})
                </span>
                <span className="ml-auto text-[10px] font-mono text-slate-300 whitespace-nowrap shrink-0">
                  {isDefOrGk
                    ? `무실점 ${rec.potm.intervalCleanSheets}`
                    : `${rec.potm.intervalGoals}골 ${rec.potm.intervalAssists}도움`}{' '}
                  · <strong className="text-amber-300">{rec.potm.intervalAvgRating.toFixed(2)}</strong>
                </span>
              </div>
              <div className="sm:col-span-4 flex items-center sm:justify-end gap-1.5 min-w-0 text-[11px] text-slate-400">
                <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap shrink-0">
                  이달의 감독
                </span>
                <span
                  className={`min-w-0 break-keep font-bold leading-tight ${
                    rec.motm.isUserTeam ? 'text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  {rec.motm.managerName} ({rec.motm.teamShortName})
                </span>
                <span className="text-[10px] text-slate-500 whitespace-nowrap shrink-0">
                  승점 {rec.motm.intervalPoints}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
