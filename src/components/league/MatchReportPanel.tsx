import { Star } from 'lucide-react';
import { useState } from 'react';
import { formatFormationShort } from '../../data/formations';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { restampScoreLines, sortRecordEvents } from '../../engine/matchScoreLines';
import { TACTICS } from '../../engine/tacticEngine';
import type { YouthMatchGrowthEvent } from '../../types/game';
import type { Club, MatchResult } from '../../types/league';
import { ClubTag } from '../common/ClubTag';
import { JerseySvg } from '../common/JerseySvg';
import { PlayerNameButton } from '../common/PlayerNameButton';
import { PostMatchTacticsReportCard } from '../tactics/PostMatchTacticsReportCard';
import { formatMatchEventMinute } from '../../utils/matchMinute';
import { ResponsivePlayerName } from '../common/ResponsivePlayerName';
import { displayTeamIdForEvent } from '../../utils/matchEventTeam';

interface MatchReportPanelProps {
  match: MatchResult;
  clubsById: Record<string, Club>;
  myTeamId?: string;
  youthGrowthEvents?: readonly YouthMatchGrowthEvent[];
  onSelectPlayer?: (playerId: string) => void;
  onOpenDetail?: (match: MatchResult) => void;
  /** v12.88 a one-off match (dream) has no round: the caller names it */
  headerLabel?: string;
}

const LOG_PREVIEW_COUNT = 8;

export function MatchReportPanel({
  match,
  clubsById,
  myTeamId = USER_CLUB_ID,
  youthGrowthEvents,
  onSelectPlayer,
  onOpenDetail,
  headerLabel,
}: MatchReportPanelProps) {
  const [subTab, setSubTab] = useState<'timeline' | 'ratings'>('timeline');
  // v12.88 the log grows with the page (no scroller inside the page): 8 lines, then 더 보기
  const [logOpenFor, setLogOpenFor] = useState<string | null>(null);
  const home = clubsById[match.homeTeamId];
  const away = clubsById[match.awayTeamId];
  if (!home || !away) return null;

  const roundYouthGrowth = (youthGrowthEvents ?? []).filter(
    (ev) => ev.round === match.round,
  );

  const isUserHome = home.id === myTeamId;
  const momShortName = match.momPlayerName.trim().split(/\s+/).pop() || match.momPlayerName;
  const userGoals = isUserHome ? match.homeGoals : match.awayGoals;
  const oppGoals = isUserHome ? match.awayGoals : match.homeGoals;
  const outcome = match.extraTime?.penalties
    ? match.extraTime.penalties.winnerTeamId === myTeamId
      ? 'WIN'
      : 'LOSS'
    : userGoals > oppGoals
      ? 'WIN'
      : userGoals < oppGoals
        ? 'LOSS'
        : 'DRAW';

  // v12.83 the closing lines read the record's goals (older saves wrote them before the pitch's goals)
  const timelineEvents = restampScoreLines(sortRecordEvents(match.events), match.homeTeamId, match.awayTeamId);
  const logOpen = logOpenFor === match.fixtureId;
  const shownTimeline = logOpen ? timelineEvents : timelineEvents.slice(0, LOG_PREVIEW_COUNT);
  const homeGoalEvents = match.events.filter(
    (e) => e.type === 'goal' && e.teamId === home.id,
  );
  const awayGoalEvents = match.events.filter(
    (e) => e.type === 'goal' && e.teamId === away.id,
  );

  const userClub = clubsById[myTeamId];
  const oppClub = isUserHome ? away : home;

  const userRatings = match.playerRatings
    .filter((r) => r.teamId === myTeamId)
    .sort((a, b) => b.rating - a.rating);
  const oppRatings = match.playerRatings
    .filter((r) => r.teamId !== myTeamId)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 6);

  return (
    <div className="rounded-lg border border-line bg-raised p-4 space-y-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="hud-title whitespace-nowrap text-sm tabular-nums">
            {headerLabel ?? `직전 경기 · ${match.competitionLabel ?? `${match.round}라운드`}`}
          </span>
          {match.halftimeAdjusted && (
            <span className="hud-chip border-amber-400/30 bg-amber-500/15 text-amber-300">
              하프타임 수정
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {onOpenDetail && (
            <button
              type="button"
              onClick={() => onOpenDetail(match)}
              className="btn-ghost min-h-9 border-sky-400/40 px-2.5 text-[11px] text-sky-200 hover:bg-sky-500/10"
            >
              상세 보기
            </button>
          )}
          <span
            className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold ${
              outcome === 'WIN'
                ? 'bg-emerald-500/15 text-emerald-300'
                : outcome === 'DRAW'
                  ? 'bg-slate-400/10 text-slate-300'
                  : 'bg-rose-500/15 text-rose-300'
            }`}
          >
            {outcome === 'WIN' ? '승리' : outcome === 'DRAW' ? '무승부' : '패배'}
          </span>
        </div>
      </div>

      {/* Scoreboard */}
      <div className="grid grid-cols-3 items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-3">
        <div className="flex min-w-0 flex-col items-center text-center">
          <JerseySvg
            primaryColor={home.primaryColor}
            secondaryColor={home.secondaryColor}
            pattern={home.pattern}
            label={home.shortName}
            size={36}
          />
          <span
            className={`mt-1 break-keep text-xs font-bold leading-tight ${
              home.isUser ? 'text-emerald-300' : 'text-slate-300'
            }`}
          >
            {home.name}
          </span>
          <span className="text-[10px] text-slate-500">
            {formatFormationShort(match.homeFormation)} · {TACTICS[match.homeTactic].shortName}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center">
          <div className="font-display whitespace-nowrap text-3xl sm:text-4xl font-bold tracking-wider text-white tabular-nums">
            {match.homeGoals} <span className="text-slate-600">:</span>{' '}
            {match.awayGoals}
          </div>
          {/* v12.88 a tie settled on penalties shows its shoot-out under the score */}
          {match.extraTime?.penalties && (
            <div className="mt-0.5 text-[11px] font-bold tabular-nums text-slate-300">
              승부차기 {match.extraTime.penalties.homePenGoals}:{match.extraTime.penalties.awayPenGoals}
            </div>
          )}
          <div
            className="mt-1 inline-flex max-w-full items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-300"
            title={`MOM ${match.momPlayerName} (${match.momRating.toFixed(1)})`}
          >
            <Star className="w-2.5 h-2.5 fill-current shrink-0" />
            {/* v12.84.0 the chip sits in a narrow column: the surname, never a cut-off first name */}
            {onSelectPlayer ? (
              <PlayerNameButton
                onClick={() => onSelectPlayer(match.momPlayerId)}
                className="font-bold text-amber-200"
                title={`${match.momPlayerName} 기록 보기`}
              >
                {momShortName}
              </PlayerNameButton>
            ) : (
              <span className="truncate">{momShortName}</span>
            )}
            <span className="shrink-0">({match.momRating.toFixed(1)})</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-col items-center text-center">
          <JerseySvg
            primaryColor={away.primaryColor}
            secondaryColor={away.secondaryColor}
            pattern={away.pattern}
            label={away.shortName}
            size={36}
          />
          <span
            className={`mt-1 break-keep text-xs font-bold leading-tight ${
              away.isUser ? 'text-emerald-300' : 'text-slate-300'
            }`}
          >
            {away.name}
          </span>
          <span className="text-[10px] text-slate-500">
            {formatFormationShort(match.awayFormation)} · {TACTICS[match.awayTactic].shortName}
          </span>
        </div>
      </div>

      {/* Real-time Homegrown Youth Match-Exp OVR Growth Notice */}
      {roundYouthGrowth.length > 0 && (
        <div className="space-y-1">
          {roundYouthGrowth.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-400/40 bg-emerald-500/[0.10] px-3 py-1.5 text-[11px] font-extrabold text-emerald-100 break-keep tabular-nums"
            >
              <span>{ev.headline}</span>
              <span className="rounded border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-px text-[10px] text-emerald-200 whitespace-nowrap shrink-0">
                OVR +{ev.ovrDelta}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* v12.15.0: Big-Match Spotlight & Gambit 1-line outcome note */}
      {match.spotlightOutcomeNote && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-400/35 bg-amber-500/[0.08] px-3 py-1.5 text-[11px] font-bold text-amber-100 break-keep">
          {match.spotlightBadge && (
            <span className="rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap shrink-0">
              {match.spotlightBadge}
            </span>
          )}
          <span>{match.spotlightOutcomeNote}</span>
        </div>
      )}

      {/* v12.14.0: Post-Match Tactical Role Resonance & Growth Report */}
      {match.tacticsGrowthReport && (
        <PostMatchTacticsReportCard report={match.tacticsGrowthReport} compact />
      )}

      {/* Metrics Bar */}
      <div className="grid grid-cols-4 divide-x divide-line rounded-lg bg-canvas text-center text-[11px] tabular-nums">
        <div className="px-1 py-2">
          <div className="whitespace-nowrap text-[10px] text-slate-500">점유율</div>
          <div className="font-display whitespace-nowrap text-[13px] font-bold text-white sm:text-sm">
            {match.homePossession}% : {100 - match.homePossession}%
          </div>
        </div>
        <div className="px-1 py-2">
          <div className="whitespace-nowrap text-[10px] text-slate-500">xG</div>
          <div className="font-display whitespace-nowrap text-sm font-bold text-emerald-300">
            {match.homeXg.toFixed(2)} : {match.awayXg.toFixed(2)}
          </div>
        </div>
        <div className="px-1 py-2">
          <div className="whitespace-nowrap text-[10px] text-slate-500">슈팅</div>
          <div className="font-display whitespace-nowrap text-sm font-bold text-white">
            {match.homeShots} : {match.awayShots}
          </div>
        </div>
        <div className="px-1 py-2">
          <div className="whitespace-nowrap text-[10px] text-slate-500">유효슈팅</div>
          <div className="font-display whitespace-nowrap text-sm font-bold text-sky-300">
            {match.homeShotsOnTarget} : {match.awayShotsOnTarget}
          </div>
        </div>
      </div>

      {/* Scorers Summary */}
      {(homeGoalEvents.length > 0 || awayGoalEvents.length > 0) && (
        <div className="grid grid-cols-2 gap-3 divide-x divide-line rounded-lg bg-canvas p-2.5 text-[11px]">
          <div className="space-y-1">
            {homeGoalEvents.map((ev, i) => (
              <div key={i} className="text-slate-200 flex items-center gap-1 flex-wrap">
                <span className="font-display tabular-nums text-emerald-400">
                  {formatMatchEventMinute(ev)}
                </span>
                {ev.scorerId && onSelectPlayer ? (
                  <PlayerNameButton
                    onClick={() => onSelectPlayer(ev.scorerId!)}
                    className="font-semibold text-slate-100"
                  >
                    {ev.scorerName}
                  </PlayerNameButton>
                ) : (
                  <span className="font-semibold">{ev.scorerName}</span>
                )}
                {ev.assistName && (
                  <span className="text-slate-500 inline-flex items-center gap-0.5">
                    (
                    {ev.assistId && onSelectPlayer ? (
                      <PlayerNameButton
                        onClick={() => onSelectPlayer(ev.assistId!)}
                        className="text-slate-400"
                      >
                        {ev.assistName}
                      </PlayerNameButton>
                    ) : (
                      ev.assistName
                    )}
                    )
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-1 pl-3 text-right">
            {awayGoalEvents.map((ev, i) => (
              <div key={i} className="text-slate-200 flex items-center justify-end gap-1 flex-wrap">
                {ev.scorerId && onSelectPlayer ? (
                  <PlayerNameButton
                    onClick={() => onSelectPlayer(ev.scorerId!)}
                    className="font-semibold text-slate-100"
                  >
                    {ev.scorerName}
                  </PlayerNameButton>
                ) : (
                  <span className="font-semibold">{ev.scorerName}</span>
                )}
                {ev.assistName && (
                  <span className="text-slate-500 inline-flex items-center gap-0.5">
                    (
                    {ev.assistId && onSelectPlayer ? (
                      <PlayerNameButton
                        onClick={() => onSelectPlayer(ev.assistId!)}
                        className="text-slate-400"
                      >
                        {ev.assistName}
                      </PlayerNameButton>
                    ) : (
                      ev.assistName
                    )}
                    )
                  </span>
                )}
                <span className="font-display tabular-nums text-amber-400">
                  {formatMatchEventMinute(ev)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1 text-xs">
        <button
          type="button"
          onClick={() => setSubTab('timeline')}
          className={`inline-flex min-h-9 items-center justify-center gap-1 rounded py-1.5 font-bold transition-colors duration-150 cursor-pointer ${
            subTab === 'timeline'
              ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          경기 로그
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ratings')}
          className={`inline-flex min-h-9 items-center justify-center gap-1 rounded py-1.5 font-bold transition-colors duration-150 cursor-pointer ${
            subTab === 'ratings'
              ? 'bg-hover text-white shadow-[inset_0_-2px_0_var(--color-emerald-500)]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          선수 평점
        </button>
      </div>

      {subTab === 'timeline' ? (
        <div className="space-y-1 rounded-lg bg-canvas p-2.5 text-xs">
          {shownTimeline.map((ev, idx) => {
            const evClub = clubsById[displayTeamIdForEvent(ev, match.homeTeamId, match.awayTeamId)];
            return (
              <div
                key={idx}
                className={`flex items-start gap-2 rounded-md px-2 py-1 ${
                  ev.type === 'goal'
                    ? ev.teamId === myTeamId
                      ? 'bg-emerald-500/15 text-emerald-200 font-semibold'
                      : 'bg-rose-500/12 text-rose-200 font-semibold'
                    : ev.type === 'var_offside'
                      ? 'bg-purple-500/15 text-purple-200 font-semibold'
                      : ev.type === 'sub'
                        ? 'bg-amber-500/12 text-amber-200 font-semibold'
                        : 'text-slate-400'
                }`}
              >
                <span className="min-w-7 shrink-0 font-display text-xs font-bold text-slate-500 tabular-nums">
                  {formatMatchEventMinute(ev)}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {evClub && ev.type !== 'halftime' && ev.type !== 'fulltime' && ev.type !== 'kickoff' && (
                    <ClubTag
                      shortName={evClub.shortName}
                      primaryColor={evClub.primaryColor}
                      isUserTeam={evClub.id === myTeamId}
                    />
                  )}
                  <span className="leading-snug">{ev.description}</span>
                </div>
              </div>
            );
          })}
          {timelineEvents.length > LOG_PREVIEW_COUNT && (
            <button
              type="button"
              onClick={() => setLogOpenFor(logOpen ? null : match.fixtureId)}
              className="mt-1 inline-flex min-h-9 w-full items-center justify-center rounded-md border border-line text-[11px] font-bold text-slate-300 transition-colors duration-150 hover:border-line-strong hover:text-white cursor-pointer"
            >
              {logOpen ? '접기' : `더 보기 (+${timelineEvents.length - LOG_PREVIEW_COUNT})`}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
              {userClub && (
                <ClubTag
                  shortName={userClub.shortName}
                  primaryColor={userClub.primaryColor}
                  isUserTeam
                />
              )}
              우리 팀 평점
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {userRatings.map((r) => (
                <div
                  key={`${r.teamId}-${r.playerId}`}
                  className={`flex w-full items-center justify-between gap-1 rounded-md px-2 py-1.5 border text-left ${
                    r.playerId === match.momPlayerId && r.teamId === myTeamId
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : 'border-transparent bg-canvas'
                  }`}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    {onSelectPlayer ? (
                      <PlayerNameButton
                        onClick={() => onSelectPlayer(r.playerId)}
                        className="font-semibold text-slate-200"
                      >
                        <ResponsivePlayerName name={r.playerName} />
                      </PlayerNameButton>
                    ) : (
                      <span className="truncate font-semibold text-slate-200">
                        <ResponsivePlayerName name={r.playerName} />
                      </span>
                    )}
                    {r.goals > 0 && (
                      <span className="shrink-0 text-[10px]">⚽{r.goals}</span>
                    )}
                    {r.assists > 0 && (
                      <span className="shrink-0 text-[10px]">🅰️{r.assists}</span>
                    )}
                  </div>
                  <span
                    className={`font-display text-xs font-bold shrink-0 ml-1 tabular-nums ${
                      r.rating >= 8.0
                        ? 'text-amber-300'
                        : r.rating >= 7.0
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {r.rating.toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <ClubTag
                shortName={oppClub.shortName}
                primaryColor={oppClub.primaryColor}
              />
              상대 팀 평점 상위 6명
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {oppRatings.map((r) => (
                <div
                  key={`${r.teamId}-${r.playerId}`}
                  className="flex w-full items-center justify-between gap-1 rounded-md border border-transparent bg-canvas px-2 py-1.5 text-left"
                >
                  <div className="flex items-center gap-1 min-w-0">
                    {onSelectPlayer ? (
                      <PlayerNameButton
                        onClick={() => onSelectPlayer(r.playerId)}
                        className="text-slate-300"
                      >
                        <ResponsivePlayerName name={r.playerName} />
                      </PlayerNameButton>
                    ) : (
                      <span className="truncate text-slate-300">
                        <ResponsivePlayerName name={r.playerName} />
                      </span>
                    )}
                    {r.goals > 0 && (
                      <span className="shrink-0 text-[10px]">⚽{r.goals}</span>
                    )}
                  </div>
                  <span className="font-display text-xs font-bold text-slate-200 tabular-nums shrink-0">
                    {r.rating.toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
