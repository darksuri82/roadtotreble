import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormationId } from '../../types/game';
import type { Club, MatchResult, TacticId } from '../../types/league';
import type { TourneyLiveSave, TourneyRun } from '../../types/mixedTournament';
import type { Player } from '../../types/player';
import type { SlotRef } from '../common/PitchBoard';
import type { LiveMatchBroadcastOverride } from '../league/LiveMatchBroadcast';
import {
  applyLiveSub,
  applyPitchPeriod,
  applyTouchlineOrder,
  buildKnockoutTie,
  buildUserSide,
  changeShape,
  enterEtHalftime,
  enterExtraTimeBreak,
  enterHalftime,
  enterPenalties,
  finishLiveMatch,
  isDecided,
  opponentRosterNow,
  pickBestLineup,
  pitchOpponentEleven,
  playUserTieInstantly,
  rearrangeStarters,
  savePlayedPeriod,
  startEtSecondHalf,
  startExtraTime,
  startLiveMatch,
  startSecondHalf,
  swapPlaces,
  swapPlacesLive,
} from './knockoutMatch';
import type { KnockoutTie, Lineup } from './knockoutMatch';

interface KnockoutLiveMatchProps {
  run: TourneyRun;
  onChange: (run: TourneyRun) => void;
  onFinish: (result: MatchResult) => void;
}

/** One step of the match; the same object back means that nothing happened. */
type Step = (live: TourneyLiveSave, tie: KnockoutTie) => TourneyLiveSave;

const lineOf = ({ formation, starters, bench }: Lineup): Lineup => ({ formation, starters, bench });

const isRunning = (live: TourneyLiveSave) =>
  !['halftime', 'extra_time_break', 'extra_time_ht', 'penalties'].includes(live.halftime.phase);

/**
 * v14.0 the user's tournament match: the line-up in the tactics room (kept in the run) and the match on the
 * pitch (kept at the start of every period, so a reload comes back there). The kick-off line-up is never
 * touched by a match: the run's squad is only written from the tactics room.
 */
export function useKnockoutLiveMatch({ run, onChange, onFinish }: KnockoutLiveMatchProps) {
  const tie = useMemo(() => buildKnockoutTie(run), [run]);
  // a reload after the last whistle: there is nothing left to show, only a result to hand over
  const [decided] = useState<TourneyLiveSave | null>(() => (run.live && isDecided(run.live) ? run.live : null));
  const [live, setLive] = useState<TourneyLiveSave | null>(decided ? null : run.live);
  // the newest state of the match: an instant finish writes the half and commits it in the same click, and
  // the broadcast's timers call back after the render they were set in
  const liveRef = useRef(live);
  const finishedSeedRef = useRef<string | null>(null);

  const finish = useCallback(
    (seed: string, result: MatchResult) => {
      if (finishedSeedRef.current === seed) return;
      finishedSeedRef.current = seed;
      liveRef.current = null;
      setLive(null);
      onFinish(result);
    },
    [onFinish],
  );

  useEffect(() => {
    if (!decided || !tie) return;
    const timer = window.setTimeout(() => finish(tie.seed, finishLiveMatch(tie, decided)), 0);
    return () => window.clearTimeout(timer);
  }, [decided, tie, finish]);

  // a new period is always kept on the device; what happens inside one only at the breaks, because a reload
  // plays a running period from its start again
  const step = useCallback(
    (next: Step, keep: 'keep' | 'at-breaks' = 'keep') => {
      const now = liveRef.current;
      if (!now || !tie) return;
      const after = next(now, tie);
      if (after === now) return;
      liveRef.current = after;
      setLive(after);
      if (keep === 'keep' || !isRunning(after)) onChange({ ...run, live: after });
    },
    [tie, run, onChange],
  );

  const start = useCallback(() => {
    if (liveRef.current || !tie || finishedSeedRef.current === tie.seed) return;
    const first = startLiveMatch(run);
    if (!first) return;
    liveRef.current = first;
    setLive(first);
    onChange({ ...run, live: first });
  }, [tie, run, onChange]);

  const skip = useCallback(() => {
    if (liveRef.current || !tie) return;
    finish(tie.seed, playUserTieInstantly(run));
  }, [tie, run, finish]);

  // ── The tactics room ──────────────────────────────────────────────────────

  const editSquad = useCallback(
    (line: Lineup | null) => {
      if (line && !liveRef.current) onChange({ ...run, squad: { ...run.squad, ...line } });
    },
    [run, onChange],
  );
  const { squad } = run;

  const selectTactic = useCallback(
    (tactic: TacticId) => {
      if (tactic !== run.squad.defaultTactic) onChange({ ...run, squad: { ...run.squad, defaultTactic: tactic } });
    },
    [run, onChange],
  );
  const changeFormation = useCallback(
    (formation: FormationId) => {
      if (tie) editSquad(changeShape(tie, lineOf(squad), formation));
    },
    [tie, squad, editSquad],
  );
  const swapSquad = useCallback(
    (from: SlotRef, to: SlotRef) => editSquad(swapPlaces(lineOf(squad), from, to)),
    [squad, editSquad],
  );
  const autoOptimize = useCallback(() => {
    if (tie) editSquad(pickBestLineup(tie, lineOf(squad), squad.defaultTactic));
  }, [tie, squad, editSquad]);

  // ── What the screens read ─────────────────────────────────────────────────

  const line: Lineup = live ?? squad;
  const { formation, starters, bench } = line;
  const tactic = live?.tactic ?? squad.defaultTactic;
  const side = useMemo(
    () => (tie ? buildUserSide(tie, { formation, starters, bench }, tactic) : null),
    [tie, formation, starters, bench, tactic],
  );
  const opponent = tie?.opponent ?? null;

  const clubsById = useMemo<Record<string, Club>>(
    () => Object.fromEntries((side && opponent ? [side.club, opponent.club] : []).map((c) => [c.id, c])),
    [side, opponent],
  );

  const playersById = useMemo(
    () =>
      new Map<string, Player>(
        [...starters, ...bench, ...(opponent?.starters ?? []), ...(opponent?.bench ?? [])].map((p) => [p.id, p]),
      ),
    [starters, bench, opponent],
  );

  const chemistry = side?.chemistry ?? null;
  const override = useMemo<LiveMatchBroadcastOverride | null>(() => {
    if (!live || !tie || !chemistry) return null;
    return {
      state: {
        formation: live.formation,
        defaultTactic: squad.defaultTactic,
        starters: live.starters,
        bench: live.bench,
        manager: squad.manager,
        userClub: squad.userClub,
        season: { liveHalftime: live.halftime, allPlayerStats: {} },
      },
      simSeed: tie.seed,
      isFinalMatch: tie.stage === 'final',
      opponentRoster: opponentRosterNow(tie, live),
      awayStartersOverride: pitchOpponentEleven(tie, live),
      opponentManagerOverride: { name: tie.manager.name, ovr: tie.manager.ovr, traitId: tie.manager.traitId },
      chemistry,
      applyLiveHalfOutcome: (outcome) => {
        const now = liveRef.current;
        if (!now) return;
        const after = applyPitchPeriod(tie, now, outcome);
        if (after === now) return;
        liveRef.current = after;
        setLive(after);
        const saved = savePlayedPeriod(tie, after, outcome);
        if (saved) onChange({ ...run, live: saved });
      },
      changeFormation: (next) => step((l, t) => ({ ...l, ...changeShape(t, lineOf(l), next) }), 'at-breaks'),
      optimizeHalftimeStarters: (next) =>
        step((l, t) => ({ ...l, ...rearrangeStarters(t, lineOf(l), next ?? l.tactic) }), 'at-breaks'),
      swapSquadPositions: (from, to) => step((l) => swapPlacesLive(l, from, to), 'at-breaks'),
      enterHalftimeLocker: () => step((l, t) => enterHalftime(t, l)),
      startSecondHalfBroadcast: ({ secondHalfTactic }) => step((l, t) => startSecondHalf(t, l, secondHalfTactic)),
      applySecondHalfLiveSub: (request) => step((l, t) => applyLiveSub(t, l, request), 'at-breaks'),
      applyLiveTouchlineDirectives: (order) => step((l, t) => applyTouchlineOrder(t, l, order), 'at-breaks'),
      enterExtraTimeBreak: () => step((l, t) => enterExtraTimeBreak(t, l)),
      startExtraTimeBroadcast: (params) => step((l, t) => startExtraTime(t, l, params?.etTactic ?? l.tactic)),
      enterEtHalftimeLocker: () => step((l, t) => enterEtHalftime(t, l)),
      startEtSecondHalfBroadcast: (params) => step((l, t) => startEtSecondHalf(t, l, params?.etTactic ?? l.tactic)),
      enterPenaltyShootout: () => step((l) => enterPenalties(l)),
      commitLiveMatch: (chosen) => {
        const now = liveRef.current;
        if (now) finish(tie.seed, finishLiveMatch(tie, now, chosen));
      },
    };
  }, [live, tie, chemistry, squad, run, onChange, step, finish]);

  return {
    tie,
    /** a match is on the pitch, or its saved result is being handed over */
    busy: live !== null || decided !== null,
    formation,
    starters,
    bench,
    tactic,
    chemistry,
    clubsById,
    playersById,
    override,
    start,
    skip,
    selectTactic,
    changeFormation,
    swapSquad,
    autoOptimize,
  };
}
