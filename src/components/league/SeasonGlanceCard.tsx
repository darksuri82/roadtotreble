import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { describeLeagueRank } from '../../engine/standingsEngine';
import type { Club, MatchResult, PlayerSeasonStats, StandingRow } from '../../types/league';
import { matchStageTitle } from '../../utils/matchStage';
import { formatPitchPlayerShortName } from '../../utils/playerShortName';

/** On a phone the top scorer and the top assister share a line: two long names fit at this length. */
const NAME_CHARS = 6;

type Outcome = 'win' | 'draw' | 'loss';

const OUTCOME_LABEL: Record<Outcome, string> = { win: '승', draw: '무', loss: '패' };
const OUTCOME_TONE: Record<Outcome, string> = {
  win: 'bg-emerald-500/15 text-emerald-300',
  draw: 'bg-slate-400/10 text-slate-300',
  loss: 'bg-rose-500/15 text-rose-300',
};

/** My result of one match; a shoot-out (or a tie settled on aggregate in extra time) has a winner too. */
function outcomeOf(match: MatchResult, myTeamId: string): Outcome {
  const winner = match.extraTime?.penalties?.winnerTeamId;
  if (winner) return winner === myTeamId ? 'win' : 'loss';
  const mine = match.homeTeamId === myTeamId ? match.homeGoals : match.awayGoals;
  const theirs = match.homeTeamId === myTeamId ? match.awayGoals : match.homeGoals;
  return mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw';
}

function GlanceRow({ label, onOpen, children }: { label: string; onOpen: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-11 w-full min-w-0 items-center gap-3 px-3 py-1.5 text-left text-xs text-slate-200 tabular-nums transition-colors duration-150 hover:bg-hover cursor-pointer"
    >
      <span className="w-14 shrink-0 text-[11px] font-bold text-slate-500">{label}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
    </button>
  );
}

interface SeasonGlanceCardProps {
  /** the match just played, a cup tie too */
  last: MatchResult;
  leagueMatches: readonly MatchResult[];
  clubsById: Record<string, Club>;
  myTeamId: string;
  standings: StandingRow[];
  /** what the last league match did to the table; null once another round has passed */
  rankMove: ReturnType<typeof describeLeagueRank> | null;
  topScorer: PlayerSeasonStats | null;
  topAssister: PlayerSeasonStats | null;
  onOpenMatch: (match: MatchResult) => void;
  onOpenTable: () => void;
  onOpenRecords: () => void;
}

/** v15.8 the foot of the match tab: last match, table, records and form, one line each. */
export function SeasonGlanceCard({
  last,
  leagueMatches,
  clubsById,
  myTeamId,
  standings,
  rankMove,
  topScorer,
  topAssister,
  onOpenMatch,
  onOpenTable,
  onOpenRecords,
}: SeasonGlanceCardProps) {
  const nameOf = (id: string) => (id === myTeamId ? '내 팀' : (clubsById[id]?.name ?? '상대'));
  // a long name gives way, never the score
  const nameClass = (id: string) => (id === myTeamId ? 'shrink-0' : 'min-w-0 truncate');
  const mine = standings.find((r) => r.teamId === myTeamId);
  const rank = rankMove ?? describeLeagueRank(standings, null);
  const lastOutcome = outcomeOf(last, myTeamId);
  // a level score says nothing of who went through: the shoot-out takes the place of the round
  const pens = last.extraTime?.penalties;

  return (
    <section
      id="season-glance"
      aria-label="지금까지"
      className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel lg:grid lg:grid-cols-2 lg:divide-y-0"
    >
      <GlanceRow label="직전 경기" onOpen={() => onOpenMatch(last)}>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold ${OUTCOME_TONE[lastOutcome]}`}>
          {OUTCOME_LABEL[lastOutcome]}
        </span>
        <span className="flex min-w-0 items-baseline gap-1 font-semibold">
          <span className={nameClass(last.homeTeamId)}>{nameOf(last.homeTeamId)}</span>
          <strong className="shrink-0 font-display text-white">
            {last.homeGoals}:{last.awayGoals}
          </strong>
          <span className={nameClass(last.awayTeamId)}>{nameOf(last.awayTeamId)}</span>
        </span>
        <span className="ml-auto shrink-0 text-[11px] text-slate-500">
          {pens ? `승부차기 ${pens.homePenGoals}:${pens.awayPenGoals}` : matchStageTitle(last)}
        </span>
      </GlanceRow>

      {mine && mine.played > 0 && (
        <GlanceRow label="순위" onOpen={onOpenTable}>
          <strong
            className={`shrink-0 font-bold ${
              rank.climbed > 0 ? 'text-emerald-300' : rank.climbed < 0 ? 'text-rose-300' : 'text-white'
            }`}
          >
            {rank.place}
          </strong>
          <span className="shrink-0 text-slate-300">승점 {mine.points}</span>
          {rank.gap && <span className="ml-auto min-w-0 truncate text-[11px] text-slate-500">{rank.gap}</span>}
        </GlanceRow>
      )}

      {topScorer && (
        <GlanceRow label="득점 1위" onOpen={onOpenRecords}>
          <span className="flex min-w-0 items-baseline gap-1">
            <strong className={`min-w-0 truncate font-bold ${topScorer.isUserTeam ? 'text-emerald-300' : 'text-white'}`}>
              <span className="sm:hidden">{formatPitchPlayerShortName(topScorer.playerName, NAME_CHARS)}</span>
              <span className="max-sm:hidden">{topScorer.playerName}</span>
            </strong>
            <span className="shrink-0">{topScorer.goals}골</span>
          </span>
          {topAssister && (
            <span className="ml-auto flex min-w-0 items-baseline gap-1 text-[11px] text-slate-400">
              <span className="shrink-0">도움 1위</span>
              <span className={`min-w-0 truncate ${topAssister.isUserTeam ? 'text-emerald-300' : 'text-slate-200'}`}>
                <span className="sm:hidden">{formatPitchPlayerShortName(topAssister.playerName, NAME_CHARS)}</span>
                <span className="max-sm:hidden">{topAssister.playerName}</span>
              </span>
              <span className="shrink-0">{topAssister.assists}</span>
            </span>
          )}
        </GlanceRow>
      )}

      {leagueMatches.length > 1 && (
        <div className="flex min-h-11 min-w-0 items-center gap-3 px-3 py-1">
          <span className="w-14 shrink-0 text-[11px] font-bold text-slate-500">최근 리그</span>
          <div className="grid min-w-0 flex-1 grid-cols-6 gap-1">
            {leagueMatches.slice(-6).map((m) => {
              const outcome = outcomeOf(m, myTeamId);
              const title = `${matchStageTitle(m)} ${nameOf(m.homeTeamId)} ${m.homeGoals}:${m.awayGoals} ${nameOf(m.awayTeamId)}`;
              return (
                <button
                  key={m.fixtureId}
                  type="button"
                  onClick={() => onOpenMatch(m)}
                  title={title}
                  aria-label={`${title} 기록 보기`}
                  className={`min-h-9 rounded text-[11px] font-bold transition-colors duration-150 hover:brightness-125 cursor-pointer ${OUTCOME_TONE[outcome]}`}
                >
                  {OUTCOME_LABEL[outcome]}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
