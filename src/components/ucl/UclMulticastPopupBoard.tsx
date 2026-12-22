import {
  FastForward,
  Pause,
  Play,
  Square,
  Tv,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import type { SquadsByClubId } from '../../engine/playerArtIdentity';
import type { Club } from '../../types/league';
import type {
  MpCastLive,
  MpCastMatch,
  MpLeagueHuman,
} from '../../types/mpLeague';
import type { UclKnockoutTie } from '../../types/ucl';
import { JerseySvg } from '../common/JerseySvg';
import { PenaltyShootoutVisual } from '../common/PenaltyShootoutVisual';
import { SOLO_LIVE_SPEED_OPTIONS } from '../common/SoloLiveScoreboard';
import type { SoloLiveDurationMs } from '../common/SoloLiveScoreboard';
import { LIVE_PK_KICK_INTERVAL_MS } from '../multiplayer/league/MpLiveTicker';
import type { LiveTieOverlay } from './UclBracketTree';

export type UclCastPhase =
  | 'regular'
  | 'etBreak'
  | 'extra'
  | 'penalties'
  | 'ended'
  | 'final';

export interface SoloUclCastProgress {
  minute: number;
  phase: UclCastPhase;
  revealedPenKicks: number;
  inPenalties: boolean;
  settled: boolean;
}

/**
 * Single-player only playback & takeover controls.
 * Multiplayer boards NEVER pass this prop, guaranteeing zero solo controls in multiplayer.
 */
export interface SoloUclCastControls {
  paused: boolean;
  onTogglePause: () => void;
  speedMs: SoloLiveDurationMs;
  onChangeSpeedMs: (ms: SoloLiveDurationMs) => void;
  /** Shown only when the user's club is alive and can take over into 2D broadcast */
  onStopAndDirectPlay?: (snapshot: SoloUclCastProgress) => void;
  directPlayLabel?: string;
  /** Stop auto-sim and return to dashboard / tactics room */
  onStopToDashboard: () => void;
  stopLabel?: string;
  /** Optional quick switch to fast-skip (League Phase) */
  onQuickSkip?: () => void;
  quickSkipLabel?: string;
  /** Optional status pill (e.g. next-round countdown) */
  statusPill?: string | null;
  /** Hide active playback controls once post-FT boundary confirmation bar is shown */
  hidePlaybackControls?: boolean;
}

export interface UclMulticastPopupBoardProps {
  cast: MpCastLive;
  clubsById: Record<string, Club>;
  humans?: MpLeagueHuman[];
  myClubId: string | null;
  /** squads by club id: a shoot-out shows its kickers and keepers as they look in the match */
  squads?: SquadsByClubId;
  /** Render inline inside the dashboard instead of a centered popup modal */
  inline?: boolean;
  /** Backdrop z-index utility class (default matches multiplayer z-[75]) */
  backdropZClass?: string;
  /** Optional board element id */
  boardId?: string;
  /** Regular 0' -> 90' duration in ms (multiplayer default: 6800ms) */
  regularDurationMs?: number;
  /** Pre-match ties used to map home/away goals to Team A / Team B for live bracket overlays */
  bracketTies?: UclKnockoutTie[];
  /** Emits live bracket tie overlays as the match stream progresses (spoiler-free until final) */
  onLiveOverlays?: (
    overlays: Record<string, LiveTieOverlay>,
    settled: boolean,
  ) => void;
  /** Fires strictly once when the cast finishes 90'/120' + PK shootout sequence */
  onSettled?: (castKey: string) => void;
  /**
   * When true, mounts directly in the settled FT/AET/PK final state without replaying
   * the match clock (prevents replaying an already-committed match after a post-match
   * interview/injury/awakening modal temporarily hides and remounts the popup).
   */
  initiallySettled?: boolean;
  /** Single-player only controls (omitted in multiplayer) */
  soloControls?: SoloUclCastControls;
  /** Optional footer slot inside the modal panel (e.g. solo standings strip or knockout boundary CTA) */
  footerSlot?: ReactNode;
}

const DEFAULT_REGULAR_DURATION_MS = 6800; // 0' -> 90'
const ET_BREAK_MS = 700;
const DEFAULT_EXTRA_DURATION_MS = 2300; // 90' -> 120'
const PENALTY_REVEAL_MS = 750;

function fallbackClub(
  id: string,
): Pick<Club, 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'pattern'> {
  return {
    name: id,
    shortName: id.slice(0, 3).toUpperCase(),
    primaryColor: '#334155',
    secondaryColor: '#94a3b8',
    pattern: 'solid',
  };
}

/** Minute up to which this match's goals are revealed. */
function revealMinute(
  match: MpCastMatch,
  minute: number,
  phase: UclCastPhase,
): number {
  if (phase === 'penalties' || phase === 'ended' || phase === 'final') {
    return Number.POSITIVE_INFINITY;
  }
  if (!match.extraTime && minute >= 90) return Number.POSITIVE_INFINITY;
  return minute;
}

function computeLiveScore(
  match: MpCastMatch,
  minute: number,
  phase: UclCastPhase,
): { home: number; away: number } {
  const upTo = revealMinute(match, minute, phase);
  let home = 0;
  let away = 0;
  for (const goal of match.goals) {
    if (goal.minute > upTo) continue;
    if (goal.teamId === match.homeTeamId) home += 1;
    else if (goal.teamId === match.awayTeamId) away += 1;
  }
  return { home, away };
}

function CastSide({
  club,
  align,
  friendLabel,
  isMine,
  dimmed,
  winner,
}: {
  club: ReturnType<typeof fallbackClub>;
  align: 'left' | 'right';
  friendLabel: string | null;
  isMine: boolean;
  dimmed: boolean;
  winner: boolean;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-1 transition-opacity duration-500 ${
        align === 'left' ? 'items-start text-left' : 'items-end text-right'
      } ${dimmed ? 'opacity-45' : ''}`}
    >
      <div
        className={`flex min-w-0 max-w-full items-center gap-2 ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <JerseySvg
          primaryColor={club.primaryColor}
          secondaryColor={club.secondaryColor}
          pattern={club.pattern}
          size={30}
        />
        <div className="min-w-0">
          <div
            className={`font-display text-xs sm:text-sm leading-tight tracking-wide ${
              winner ? 'font-black text-amber-200' : 'font-bold text-slate-100'
            }`}
          >
            {club.shortName}
          </div>
          <div className="truncate text-[10px] font-medium leading-tight text-slate-500">
            {club.name}
          </div>
        </div>
      </div>
      {isMine ? (
        <span className="inline-flex max-w-full items-center rounded border border-emerald-500/45 bg-emerald-500/15 px-1.5 py-px text-[10px] font-bold text-emerald-200 whitespace-nowrap">
          내 팀
        </span>
      ) : friendLabel !== null ? (
        <span className="inline-flex max-w-full items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-px text-[10px] font-bold text-emerald-300">
          <span className="shrink-0">친구</span>
          <span className="truncate">{friendLabel}</span>
        </span>
      ) : null}
    </div>
  );
}

const CastMatchCard = memo(function CastMatchCard({
  match,
  minute,
  phase,
  revealedPenKicks,
  clubsById,
  nicknameByClubId,
  myClubId,
  hideLabel = false,
  squads,
}: {
  match: MpCastMatch;
  minute: number;
  phase: UclCastPhase;
  revealedPenKicks: number;
  clubsById: Record<string, Club>;
  nicknameByClubId: Record<string, string>;
  myClubId: string | null;
  /** The board title already names this stage (every solo cast card shares it) */
  hideLabel?: boolean;
  squads?: SquadsByClubId;
}) {
  const { home: liveHome, away: liveAway } = computeLiveScore(
    match,
    minute,
    phase,
  );

  const homeClubObj = clubsById[match.homeTeamId] ?? null;
  const awayClubObj = clubsById[match.awayTeamId] ?? null;
  const home = homeClubObj ?? fallbackClub(match.homeTeamId);
  const away = awayClubObj ?? fallbackClub(match.awayTeamId);

  const clockOver =
    phase === 'penalties' || phase === 'ended' || phase === 'final';
  const matchOver = clockOver || (!match.extraTime && minute >= 90);
  const hasPens = Boolean(match.penalties);
  const pkKicks = match.penalties?.kicks ?? [];
  const pkTotal = pkKicks.length;
  const pkRevealed =
    phase === 'final'
      ? pkTotal
      : Math.min(pkTotal, Math.max(0, revealedPenKicks));
  const pkInProgress =
    hasPens && phase === 'penalties' && pkTotal > 0 && pkRevealed < pkTotal;
  const settled = hasPens ? phase === 'final' : matchOver;
  const winnerId = settled
    ? (match.winnerId ?? match.penalties?.winnerId ?? null)
    : null;

  const hasAgg =
    match.aggHomeBefore !== undefined && match.aggAwayBefore !== undefined;

  let statusLabel: string | null = null;
  let statusClass = 'border-line bg-canvas text-slate-400';
  if (hasPens && phase === 'penalties') {
    statusLabel = '승부차기';
    statusClass = 'border-sky-400/50 bg-sky-500/15 text-sky-200';
  } else if (matchOver) {
    statusLabel = match.extraTime ? '연장 종료' : '종료';
  } else if (match.extraTime && (phase === 'etBreak' || phase === 'extra')) {
    statusLabel = '연장전';
    statusClass = 'border-amber-500/40 bg-amber-500/10 text-amber-200';
  }

  const friendLabel = (clubId: string): string | null =>
    match.humanClubIds.includes(clubId) && nicknameByClubId[clubId]
      ? nicknameByClubId[clubId]
      : null;

  return (
    <div
      title={match.label}
      className="relative overflow-hidden rounded-md border border-line bg-raised px-3 py-2.5"
    >
      {liveHome + liveAway > 0 && (
        <span
          key={`flash-${liveHome}-${liveAway}`}
          className="pointer-events-none absolute inset-0 rounded-md border border-amber-400/70 bg-amber-400/10"
          style={{
            opacity: 0,
            animation: 'mplCastCardFlash 1s ease-out 1',
          }}
        />
      )}

      <div className="relative flex items-center justify-between gap-2 border-b border-line pb-1.5">
        {!hideLabel && (
          <span className="truncate text-[10px] font-semibold text-slate-500">
            {match.label}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {phase === 'final' && match.penalties && (
            <span
              className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200"
              style={{ animation: 'mplCastReveal 0.35s ease-out 1' }}
            >
              PK {match.penalties.home}–{match.penalties.away}
            </span>
          )}
          {statusLabel !== null && (
            <span
              className={`whitespace-nowrap rounded border px-1.5 py-px text-[10px] font-bold ${statusClass}`}
            >
              {statusLabel}
            </span>
          )}
        </div>
      </div>

      <div className="relative mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <CastSide
          club={home}
          align="left"
          friendLabel={friendLabel(match.homeTeamId)}
          isMine={myClubId !== null && myClubId === match.homeTeamId}
          dimmed={winnerId !== null && winnerId !== match.homeTeamId}
          winner={winnerId === match.homeTeamId}
        />

        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1.5 font-display text-2xl sm:text-3xl font-bold leading-none tabular-nums text-white">
            <span
              key={`h-${liveHome}`}
              className="inline-block min-w-[1ch] text-center"
              style={
                liveHome > 0
                  ? { animation: 'mplCastScorePop 1s ease-out 1' }
                  : undefined
              }
            >
              {liveHome}
            </span>
            <span className="text-lg sm:text-xl text-slate-600">:</span>
            <span
              key={`a-${liveAway}`}
              className="inline-block min-w-[1ch] text-center"
              style={
                liveAway > 0
                  ? { animation: 'mplCastScorePop 1s ease-out 1' }
                  : undefined
              }
            >
              {liveAway}
            </span>
          </div>
          {hasAgg && (
            <div className="mt-1 whitespace-nowrap text-[10px] font-semibold tabular-nums text-slate-500">
              합산 {(match.aggHomeBefore ?? 0) + liveHome} –{' '}
              {(match.aggAwayBefore ?? 0) + liveAway}
            </div>
          )}
        </div>

        <CastSide
          club={away}
          align="right"
          friendLabel={friendLabel(match.awayTeamId)}
          isMine={myClubId !== null && myClubId === match.awayTeamId}
          dimmed={winnerId !== null && winnerId !== match.awayTeamId}
          winner={winnerId === match.awayTeamId}
        />
      </div>

      {hasPens &&
        match.penalties &&
        (phase === 'penalties' || phase === 'final') && (
          <PenaltyShootoutVisual
            title="UCL 승부차기"
            homeClub={homeClubObj}
            awayClub={awayClubObj}
            homeTeamId={match.homeTeamId}
            awayTeamId={match.awayTeamId}
            homeScore={match.penalties.home}
            awayScore={match.penalties.away}
            kicks={pkKicks}
            revealedCount={pkRevealed}
            winnerId={match.penalties.winnerId}
            myClubId={myClubId}
            inProgress={pkInProgress}
            variant="compact"
            squads={squads}
          />
        )}
    </div>
  );
});

/**
 * Computes the initial clock state for UclMulticastPopupBoardInner.
 * When `initiallySettled` is true (e.g. remounting after a post-match interview/injury modal
 * temporarily hid the already-finished cast), starts directly at the final FT/AET/PK state.
 */
export function getInitialUclCastClock(
  cast: MpCastLive,
  initiallySettled = false,
): {
  minute: number;
  phase: UclCastPhase;
  revealedPenKicks: number;
} {
  if (!initiallySettled) {
    return { minute: 0, phase: 'regular', revealedPenKicks: 0 };
  }
  const hasExtraTime = cast.matches.some((m) => m.extraTime);
  const maxPkKicks = cast.matches.reduce(
    (max, m) => Math.max(max, m.penalties?.kicks?.length ?? 0),
    0,
  );
  return {
    minute: hasExtraTime ? 120 : 90,
    phase: 'final',
    revealedPenKicks: maxPkKicks,
  };
}

function UclMulticastPopupBoardInner({
  cast,
  clubsById,
  humans = [],
  myClubId,
  squads,
  inline = false,
  backdropZClass = 'z-[75]',
  boardId = 'mp-ucl-multicast-board',
  regularDurationMs = DEFAULT_REGULAR_DURATION_MS,
  bracketTies,
  onLiveOverlays,
  onSettled,
  initiallySettled = false,
  soloControls,
  footerSlot,
}: UclMulticastPopupBoardProps) {
  const [clock, setClock] = useState<{
    minute: number;
    phase: UclCastPhase;
    revealedPenKicks: number;
  }>(() => getInitialUclCastClock(cast, initiallySettled));

  const paused = Boolean(soloControls?.paused);
  const effectiveRegularMs = soloControls
    ? soloControls.speedMs
    : regularDurationMs;

  const onLiveOverlaysRef = useRef(onLiveOverlays);
  const onSettledRef = useRef(onSettled);
  const pausedRef = useRef(paused);
  const regularMsRef = useRef(effectiveRegularMs);
  const settledFiredRef = useRef(initiallySettled);

  // Stage-accumulated timeline refs so pause/resume & mid-stream speed changes never jump backward
  const timelineRef = useRef({
    regProgress: initiallySettled ? 1 : 0,
    etBreakMs: initiallySettled ? ET_BREAK_MS : 0,
    etProgress: initiallySettled ? 1 : 0,
    postMs: initiallySettled ? Number.MAX_SAFE_INTEGER : 0,
  });

  useEffect(() => {
    onLiveOverlaysRef.current = onLiveOverlays;
  }, [onLiveOverlays]);
  useEffect(() => {
    onSettledRef.current = onSettled;
  }, [onSettled]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    regularMsRef.current = effectiveRegularMs;
  }, [effectiveRegularMs]);

  const hasExtraTime = cast.matches.some((m) => m.extraTime);
  const hasPenalties = cast.matches.some((m) => Boolean(m.penalties));
  const maxPkKicks = useMemo(
    () =>
      cast.matches.reduce(
        (max, m) => Math.max(max, m.penalties?.kicks?.length ?? 0),
        0,
      ),
    [cast.matches],
  );

  // Wall-clock + rAF timeline (background-tab resilient, pause-safe, speed-change-safe, synced to multiplayer PK cadence)
  useEffect(() => {
    // Already-settled cast remounted after a post-match modal: never replay from 0'
    if (initiallySettled) {
      settledFiredRef.current = true;
      return;
    }
    // Zero CPU/GPU while paused or already settled
    if (paused || settledFiredRef.current) {
      return;
    }
    let rafId = 0;
    let lastTickAt: number | null = performance.now();
    let lastMin = -1;
    let lastPhase: UclCastPhase = 'regular';
    let lastRevealedPk = -1;

    const resolvePostMatch = (
      afterMatchMs: number,
    ): { phase: UclCastPhase; revealedPenKicks: number } => {
      if (!hasPenalties) {
        return { phase: 'final', revealedPenKicks: 0 };
      }
      if (maxPkKicks > 0) {
        const pkTotalMs = maxPkKicks * LIVE_PK_KICK_INTERVAL_MS;
        if (afterMatchMs < pkTotalMs) {
          return {
            phase: 'penalties',
            revealedPenKicks: Math.min(
              maxPkKicks,
              Math.floor(afterMatchMs / LIVE_PK_KICK_INTERVAL_MS) + 1,
            ),
          };
        }
        return { phase: 'final', revealedPenKicks: maxPkKicks };
      }
      return {
        phase: afterMatchMs < PENALTY_REVEAL_MS ? 'ended' : 'final',
        revealedPenKicks: 0,
      };
    };

    const evaluate = () => {
      const now = performance.now();
      if (pausedRef.current) {
        lastTickAt = null;
        return false;
      }
      if (lastTickAt === null) {
        lastTickAt = now;
      }
      let dt = Math.max(0, now - lastTickAt);
      lastTickAt = now;

      const tl = timelineRef.current;
      const curRegMs = Math.max(1000, regularMsRef.current);
      const curExtraMs =
        curRegMs === DEFAULT_REGULAR_DURATION_MS
          ? DEFAULT_EXTRA_DURATION_MS
          : Math.max(1200, Math.round(curRegMs * 0.34));

      if (tl.regProgress < 1 && dt > 0) {
        const remainingRegMs = (1 - tl.regProgress) * curRegMs;
        if (dt < remainingRegMs) {
          tl.regProgress += dt / curRegMs;
          dt = 0;
        } else {
          tl.regProgress = 1;
          dt -= remainingRegMs;
        }
      }

      if (tl.regProgress >= 1 && hasExtraTime) {
        if (tl.etBreakMs < ET_BREAK_MS && dt > 0) {
          const rem = ET_BREAK_MS - tl.etBreakMs;
          if (dt < rem) {
            tl.etBreakMs += dt;
            dt = 0;
          } else {
            tl.etBreakMs = ET_BREAK_MS;
            dt -= rem;
          }
        }
        if (tl.etBreakMs >= ET_BREAK_MS && tl.etProgress < 1 && dt > 0) {
          const remainingEtMs = (1 - tl.etProgress) * curExtraMs;
          if (dt < remainingEtMs) {
            tl.etProgress += dt / curExtraMs;
            dt = 0;
          } else {
            tl.etProgress = 1;
            dt -= remainingEtMs;
          }
        }
        if (tl.etProgress >= 1 && dt > 0) {
          tl.postMs += dt;
        }
      } else if (tl.regProgress >= 1 && dt > 0) {
        tl.postMs += dt;
      }

      let nextMin = 0;
      let nextPhase: UclCastPhase = 'regular';
      let nextRevealedPk = 0;

      if (tl.regProgress < 1) {
        nextMin = Math.min(90, Math.floor(tl.regProgress * 90));
        nextPhase = 'regular';
      } else if (hasExtraTime) {
        if (tl.etBreakMs < ET_BREAK_MS) {
          nextMin = 90;
          nextPhase = 'etBreak';
        } else if (tl.etProgress < 1) {
          nextMin = Math.min(120, 90 + Math.floor(tl.etProgress * 30));
          nextPhase = 'extra';
        } else {
          nextMin = 120;
          const post = resolvePostMatch(tl.postMs);
          nextPhase = post.phase;
          nextRevealedPk = post.revealedPenKicks;
        }
      } else {
        nextMin = 90;
        const post = resolvePostMatch(tl.postMs);
        nextPhase = post.phase;
        nextRevealedPk = post.revealedPenKicks;
      }

      if (
        nextMin !== lastMin ||
        nextPhase !== lastPhase ||
        nextRevealedPk !== lastRevealedPk
      ) {
        lastMin = nextMin;
        lastPhase = nextPhase;
        lastRevealedPk = nextRevealedPk;
        setClock({
          minute: nextMin,
          phase: nextPhase,
          revealedPenKicks: nextRevealedPk,
        });
      }

      const isFinal = nextPhase === 'final';
      if (isFinal && !settledFiredRef.current) {
        settledFiredRef.current = true;
        onSettledRef.current?.(cast.key);
      }
      return isFinal;
    };

    let watchdog = 0;
    const step = () => {
      const done = evaluate();
      if (done) {
        if (watchdog) {
          window.clearInterval(watchdog);
          watchdog = 0;
        }
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);

    watchdog = window.setInterval(() => {
      if (evaluate()) {
        window.clearInterval(watchdog);
        watchdog = 0;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }
    }, 350);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (watchdog) window.clearInterval(watchdog);
    };
  }, [cast.key, hasExtraTime, hasPenalties, maxPkKicks, initiallySettled, paused]);

  // v12.61: parents pass a freshly built ties array every render; the publish effect keys on the
  // ties' identity (id + teams) instead, so a re-render alone never re-publishes.
  const bracketTiesRef = useRef(bracketTies);
  useEffect(() => {
    bracketTiesRef.current = bracketTies;
  }, [bracketTies]);
  const bracketTiesSignature = (bracketTies ?? [])
    .map((t) => `${t.id}:${t.teamAId}:${t.teamBId}`)
    .join('|');

  // Publish live overlays to the shared UclBracketTree (spoiler-free until phase === 'final')
  useEffect(() => {
    if (!onLiveOverlaysRef.current) return;
    const ties = bracketTiesRef.current ?? [];
    const tieById = new Map<string, UclKnockoutTie>();
    for (const t of ties) tieById.set(t.id, t);

    const overlays: Record<string, LiveTieOverlay> = {};
    for (const m of cast.matches) {
      const tie =
        (m.tieId ? tieById.get(m.tieId) : undefined) ??
        ties.find(
          (t) =>
            (t.teamAId === m.homeTeamId && t.teamBId === m.awayTeamId) ||
            (t.teamAId === m.awayTeamId && t.teamBId === m.homeTeamId),
        );
      if (!tie) continue;
      const { home, away } = computeLiveScore(m, clock.minute, clock.phase);
      const aIsHome = tie.teamAId === m.homeTeamId;
      const liveGoalsA = aIsHome ? home : away;
      const liveGoalsB = aIsHome ? away : home;
      const matchOver =
        clock.phase === 'penalties' ||
        clock.phase === 'ended' ||
        clock.phase === 'final' ||
        (!m.extraTime && clock.minute >= 90);
      const settled = m.penalties ? clock.phase === 'final' : matchOver;
      const clockLabel = settled
        ? '종료'
        : clock.phase === 'penalties'
          ? 'PK'
          : clock.phase === 'etBreak'
            ? '연장전'
            : `${clock.minute}'`;

      overlays[tie.id] = {
        liveGoalsA,
        liveGoalsB,
        clockLabel,
        isLive: !settled,
        penaltyScoreA:
          settled && m.penalties
            ? aIsHome
              ? m.penalties.home
              : m.penalties.away
            : undefined,
        penaltyScoreB:
          settled && m.penalties
            ? aIsHome
              ? m.penalties.away
              : m.penalties.home
            : undefined,
      };
    }
    onLiveOverlaysRef.current(overlays, clock.phase === 'final');
  }, [cast.matches, bracketTiesSignature, clock.minute, clock.phase]);

  const nicknameByClubId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const human of humans) map[human.clubId] = human.nickname;
    return map;
  }, [humans]);

  const { minute, phase, revealedPenKicks } = clock;

  const latestGoal = useMemo(() => {
    let latest: {
      id: string;
      minute: number;
      scorer: string;
      teamId: string;
    } | null = null;
    for (const match of cast.matches) {
      const upTo = revealMinute(match, minute, phase);
      match.goals.forEach((goal, idx) => {
        if (goal.minute > upTo) return;
        if (latest === null || goal.minute >= latest.minute) {
          latest = {
            id: `${match.key}-${idx}`,
            minute: goal.minute,
            scorer: goal.scorer,
            teamId: goal.teamId,
          };
        }
      });
    }
    return latest as {
      id: string;
      minute: number;
      scorer: string;
      teamId: string;
    } | null;
  }, [cast.matches, minute, phase]);

  const running =
    phase === 'regular' ||
    phase === 'etBreak' ||
    phase === 'extra' ||
    phase === 'penalties';
  const settledNow = phase === 'final';
  const clockLabel =
    phase === 'penalties'
      ? '승부차기'
      : phase === 'etBreak'
        ? '연장전'
        : running
          ? `${minute}'`
          : cast.matches.length > 1
            ? '전 경기 종료'
            : '경기 종료';

  const currentProgress: SoloUclCastProgress = {
    minute,
    phase,
    revealedPenKicks,
    inPenalties: phase === 'penalties',
    settled: settledNow,
  };

  const boardContent = (
    <div
      id={boardId}
      className={`overflow-hidden ${
        inline
          ? 'rounded-lg border border-sky-500/35 bg-ucl'
          : 'modal-panel flex max-h-[90dvh] w-full max-w-3xl flex-col border-sky-500/30 bg-ucl'
      }`}
    >
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2.5 gap-y-2 border-b border-line px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="hud-title hud-title--sky truncate text-sm sm:text-[15px]">
            {cast.title}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {soloControls?.statusPill && (
            <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200">
              {soloControls.statusPill}
            </span>
          )}
          {(running || paused) && (
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
              paused
                ? 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                paused ? 'bg-amber-400' : 'bg-rose-400'
              }`}
              style={
                !paused && running
                  ? { animation: 'mplCastLiveDot 1s ease-in-out infinite' }
                  : undefined
              }
            />
            {paused ? '일시정지' : 'LIVE'}
          </span>
          )}
          <span
            className={`min-w-[3.25rem] whitespace-nowrap rounded border px-2 py-0.5 text-center font-display text-xs sm:text-sm font-bold tabular-nums ${
              phase === 'penalties'
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : phase === 'etBreak' || phase === 'extra'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-line bg-canvas text-slate-100'
            }`}
          >
            {clockLabel}
          </span>
        </div>
      </div>

      {/* Single-player ONLY playback & takeover bar (strictly absent in multiplayer) */}
      {soloControls && !soloControls.hidePlaybackControls && (
        <div
          id="solo-ucl-cast-controls"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-3.5 py-2 sm:px-4"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="solo-ucl-cast-pause-btn"
              type="button"
              onClick={soloControls.onTogglePause}
              className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors duration-150 cursor-pointer touch-manipulation ${
                paused
                  ? 'border-emerald-400/50 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20'
                  : 'border-amber-400/40 text-amber-200 hover:bg-amber-500/10'
              }`}
            >
              {paused ? (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  재개
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" />
                  일시정지
                </>
              )}
            </button>

            <div className="inline-flex items-center rounded-md border border-line p-0.5 text-[11px]">
              <span className="px-1.5 font-semibold text-slate-500 whitespace-nowrap">경기당</span>
              {SOLO_LIVE_SPEED_OPTIONS.map((ms) => {
                const active = soloControls.speedMs === ms;
                return (
                  <button
                    key={ms}
                    type="button"
                    aria-pressed={active}
                    title={`한 경기를 ${ms / 1000}초에 보여 줍니다`}
                    onClick={() => soloControls.onChangeSpeedMs(ms)}
                    className={`min-h-8 whitespace-nowrap rounded px-2 py-1 font-bold tabular-nums transition-colors duration-150 cursor-pointer touch-manipulation ${
                      active
                        ? 'bg-sky-500/15 text-sky-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ms / 1000}초
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {soloControls.onStopAndDirectPlay && (
              <button
                id="solo-ucl-cast-direct-2d-btn"
                type="button"
                onClick={() => soloControls.onStopAndDirectPlay?.(currentProgress)}
                title="지금 스코어 그대로 2D 중계에서 이어 갑니다"
                className="btn-primary min-h-9 px-2.5 py-1.5 text-[11px] touch-manipulation"
              >
                <Tv className="h-3 w-3" />
                {soloControls.directPlayLabel ?? '2D로 이어서'}
              </button>
            )}
            {soloControls.onQuickSkip && (
              <button
                id="solo-ucl-cast-quick-skip-btn"
                type="button"
                onClick={soloControls.onQuickSkip}
                title="이 경기를 끝내고 남은 라운드를 건너뜁니다"
                className="btn-ghost min-h-9 border-sky-400/40 px-2.5 py-1.5 text-[11px] text-sky-200 hover:bg-sky-500/10 touch-manipulation"
              >
                <FastForward className="h-3 w-3" />
                {soloControls.quickSkipLabel ?? '남은 라운드 스킵'}
              </button>
            )}
            <button
              id="solo-ucl-cast-stop-btn"
              type="button"
              onClick={soloControls.onStopToDashboard}
              title="이 경기 결과까지만 남기고 자동진행을 멈춥니다"
              className="btn-ghost min-h-9 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-rose-500/45 hover:text-rose-200 touch-manipulation"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              {soloControls.stopLabel ?? '여기서 멈추기'}
            </button>
          </div>
        </div>
      )}

      {/* Score cards */}
      <div
        className={
          inline
            ? ''
            : 'modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y overflow-x-hidden'
        }
      >
        <div
          className={`grid grid-cols-1 gap-2 p-3 ${
            cast.matches.length > 1 ? 'sm:grid-cols-2' : ''
          }`}
        >
          {cast.matches.map((match) => (
            <CastMatchCard
              key={match.key}
              match={match}
              minute={minute}
              phase={phase}
              revealedPenKicks={revealedPenKicks}
              clubsById={clubsById}
              nicknameByClubId={nicknameByClubId}
              myClubId={myClubId}
              hideLabel={match.label === cast.title}
              squads={squads}
            />
          ))}
        </div>
      </div>

      {/* Ticker */}
      <div className="flex shrink-0 items-center gap-2.5 border-t border-line bg-canvas px-3.5 py-2">
        <span className="hud-chip shrink-0 border-amber-500/35 bg-amber-500/10 text-amber-300">
          최근 골
        </span>
        <div className="min-w-0 flex-1 overflow-hidden">
          {latestGoal !== null ? (
            <div
              key={latestGoal.id}
              className="truncate text-xs font-bold text-slate-100"
              style={{ animation: 'mplCastTickerIn 0.3s ease-out 1' }}
            >
              <span className="tabular-nums text-amber-300">
                {latestGoal.minute}&apos;
              </span>{' '}
              {latestGoal.scorer} (
              {clubsById[latestGoal.teamId]?.shortName ??
                fallbackClub(latestGoal.teamId).shortName}
              )
            </div>
          ) : (
            <div className="truncate text-xs font-medium text-slate-500">
              {settledNow ? '골 없이 끝났습니다' : '아직 골이 없습니다'}
            </div>
          )}
        </div>
      </div>

      {/* Optional Footer Slot (Solo live standings summary or Knockout boundary confirmation) */}
      {footerSlot && <div className="shrink-0">{footerSlot}</div>}
    </div>
  );

  if (inline) return boardContent;

  return (
    <div
      className={`modal-backdrop fixed inset-0 ${backdropZClass} flex items-center justify-center p-3 sm:p-4`}
    >
      <ModalBodyLock />
      {boardContent}
    </div>
  );
}

/** Shared UCL live multicast popup scoreboard (restarts cleanly whenever `cast.key` changes). */
export function UclMulticastPopupBoard(props: UclMulticastPopupBoardProps) {
  return <UclMulticastPopupBoardInner key={props.cast.key} {...props} />;
}
