import { memo, useState } from 'react';
import type { PlayerSeasonStats } from '../../types/league';
import { getPlayerNationalityMeta } from '../../utils/playerLookup';
import { ClubTag } from '../common/ClubTag';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { PlayerNameButton } from '../common/PlayerNameButton';

interface LeagueLeadersSideCardProps {
  scorers: PlayerSeasonStats[];
  assisters: PlayerSeasonStats[];
  myClubId?: string | null;
  maxRows?: number;
  desktopLayout?: 'stack' | 'two-col';
  onSelectPlayer?: (stats: PlayerSeasonStats) => void;
}

type LeaderTab = 'goals' | 'assists';

function LeaderRows({
  entries,
  mode,
  myClubId,
  maxRows,
  onSelectPlayer,
}: {
  entries: PlayerSeasonStats[];
  mode: LeaderTab;
  myClubId?: string | null;
  maxRows: number;
  onSelectPlayer?: (stats: PlayerSeasonStats) => void;
}) {
  const sliced = entries
    .filter((e) => (mode === 'goals' ? e.goals > 0 : e.assists > 0))
    .slice(0, maxRows);

  if (sliced.length === 0) {
    return (
      <div className="empty-state py-3 text-[11px]">
        아직 기록 없음
      </div>
    );
  }

  return (
    <div className="divide-y divide-line">
      {sliced.map((entry, idx) => {
        const isMine =
          entry.isUserTeam || (myClubId != null && entry.teamId === myClubId);
        const nat = getPlayerNationalityMeta(entry.playerId);

        return (
          <div
            key={`${mode}-${entry.teamId}-${entry.playerId}`}
            className={`flex items-center justify-between gap-1.5 px-1.5 py-1.5 text-[11px] tabular-nums ${
              isMine ? 'bg-emerald-500/12' : ''
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-3.5 shrink-0 text-center font-mono text-[10px] font-bold ${
                  idx === 0 ? 'text-amber-300' : 'text-slate-500'
                }`}
              >
                {idx + 1}
              </span>
              {nat && (
                <CountryFlagSvg
                  code={nat.nationalityCode}
                  nationality={nat.nationality}
                  size="xs"
                />
              )}
              {onSelectPlayer ? (
                <PlayerNameButton
                  onClick={() => onSelectPlayer(entry)}
                  className={`min-w-0 break-keep text-slate-100 ${isMine ? 'font-extrabold' : 'font-semibold'}`}
                >
                  {entry.playerName}
                </PlayerNameButton>
              ) : (
                <span className={`min-w-0 break-keep text-slate-100 ${isMine ? 'font-extrabold' : 'font-semibold'}`}>
                  {entry.playerName}
                </span>
              )}
              <ClubTag
                shortName={entry.teamShortName}
                primaryColor={entry.teamPrimaryColor}
                isUserTeam={isMine}
                size="xs"
              />
            </div>
            <span
              className={`shrink-0 whitespace-nowrap font-display text-xs font-bold ${
                mode === 'goals' ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {mode === 'goals' ? `${entry.goals}골` : `${entry.assists}도움`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Side leaderboard showing Top Scorers + Top Assisters together:
 * - Desktop (lg+): Displays BOTH Goals & Assists simultaneously (stacked or 2-col).
 * - Mobile (<lg): Compact single card with quick [득점 | 도움] toggle to keep vertical height minimal.
 */
export const LeagueLeadersSideCard = memo(function LeagueLeadersSideCard({
  scorers,
  assisters,
  myClubId = null,
  maxRows = 5,
  desktopLayout = 'stack',
  onSelectPlayer,
}: LeagueLeadersSideCardProps) {
  const [mobileTab, setMobileTab] = useState<LeaderTab>('goals');

  const hasAny =
    scorers.some((s) => s.goals > 0) || assisters.some((a) => a.assists > 0);
  if (!hasAny) return null;

  return (
    <>
      {/* Desktop (lg+): Show Goals & Assists simultaneously */}
      <div
        className={`hidden lg:grid gap-2.5 ${
          desktopLayout === 'two-col' ? 'grid-cols-2' : 'grid-cols-1'
        }`}
      >
        <div className="rounded-lg border border-line bg-panel p-2.5 space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="hud-title text-[11px]">
              득점 순위
            </span>
            <span className="hud-eyebrow tabular-nums">TOP {maxRows}</span>
          </div>
          <LeaderRows
            entries={scorers}
            mode="goals"
            myClubId={myClubId}
            maxRows={maxRows}
            onSelectPlayer={onSelectPlayer}
          />
        </div>

        <div className="rounded-lg border border-line bg-panel p-2.5 space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="hud-title text-[11px]">
              도움 순위
            </span>
            <span className="hud-eyebrow tabular-nums">TOP {maxRows}</span>
          </div>
          <LeaderRows
            entries={assisters}
            mode="assists"
            myClubId={myClubId}
            maxRows={maxRows}
            onSelectPlayer={onSelectPlayer}
          />
        </div>
      </div>

      {/* Mobile (<lg): Compact single card with instant [득점 | 도움] toggle */}
      <div className="lg:hidden rounded-lg border border-line bg-panel p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="hud-title min-w-0 text-[11px] tabular-nums">
            개인 기록 TOP {maxRows}
          </span>
          <div className="inline-flex shrink-0 rounded-md border border-line bg-canvas p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMobileTab('goals')}
              className={`min-h-9 rounded px-3 py-1 font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer touch-manipulation ${
                mobileTab === 'goals'
                  ? 'bg-hover text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              득점
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('assists')}
              className={`min-h-9 rounded px-3 py-1 font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer touch-manipulation ${
                mobileTab === 'assists'
                  ? 'bg-hover text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              도움
            </button>
          </div>
        </div>

        <LeaderRows
          entries={mobileTab === 'goals' ? scorers : assisters}
          mode={mobileTab}
          myClubId={myClubId}
          maxRows={maxRows}
          onSelectPlayer={onSelectPlayer}
        />
      </div>
    </>
  );
});
