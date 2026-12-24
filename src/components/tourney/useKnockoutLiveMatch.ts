import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyPlayerTacticsEdit, sanitizeMpPlayerTactics } from '../../engine/mpTacticsSync';
import type { PlayerTacticsEdit } from '../../engine/mpTacticsSync';
import { setTeamStyleAxisLevel } from '../../engine/teamStyleEngine';
import type { FormationId } from '../../types/game';
import type { Club, MatchResult, TacticId } from '../../types/league';
import type { TourneyLiveSave, TourneyRun } from '../../types/mixedTournament';
import type { Player } from '../../types/player';
import type { TeamStyleAxisId } from '../../types/tactics';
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
  opponentPlanNow,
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

const isRunning = (live: TourneyLiveSave) =>
  !['halftime', 'extra_time_break', 'extra_time_ht', 'penalties'].includes(live.halftime.phase);

/**
 * v14.0 the user's tournament match: the line-up in the tactics room (kept in the run) and the match on the
 * pitch (kept at the start of every period, so a reload comes back there). The kick-off line-up is never
 * touched by a match: the run's squad is only written from the tactics room. The roles are the exception:
 * as in the season, what is handed out during a match stays for the next one.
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
  // the run as it was last written: a role and the order that goes with it come in one click
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);
  const save = useCallback(
    (patch: Partial<TourneyRun>) => {
      runRef.current = { ...runRef.current, ...patch };
      onChange(runRef.current);
    },
    [onChange],
  );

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
      if (keep === 'keep' || !isRunning(after)) save({ live: after });
    },
    [tie, save],
  );

  const start = useCallback(() => {
    if (liveRef.current || !tie || finishedSeedRef.current === tie.seed) return;
    const first = startLiveMatch(run);
    if (!first) return;
    liveRef.current = first;
    setLive(first);
    save({ live: first });
  }, [tie, run, save]);

  const skip = useCallback(() => {
    if (liveRef.current || !tie) return;
    finish(tie.seed, playUserTieInstantly(run));
  }, [tie, run, finish]);

  // ── The tactics room ──────────────────────────────────────────────────────

  const { squad } = run;
  const editSquad = useCallback(
    (line: Lineup | null) => {
      if (!line || liveRef.current) return;
      // a man who leaves the eleven hands back what he was told
      const playerTactics = sanitizeMpPlayerTactics(squad.playerTactics, line.starters, line.bench);
      save({ squad: { ...squad, ...line, playerTactics } });
    },
    [squad, save],
  );

  const selectTactic = useCallback(
    (tactic: TacticId) => {
      if (tactic !== squad.defaultTactic) save({ squad: { ...squad, defaultTactic: tactic } });
    },
    [squad, save],
  );
  const changeFormation = useCallback(
    (formation: FormationId) => {
      if (tie) editSquad(changeShape(tie, squad, formation));
    },
    [tie, squad, editSquad],
  );
  const swapSquad = useCallback(
    (from: SlotRef, to: SlotRef) => editSquad(swapPlaces(squad, from, to)),
    [squad, editSquad],
  );
  const autoOptimize = useCallback(() => {
    if (tie) editSquad(pickBestLineup(tie, squad, squad.defaultTactic));
  }, [tie, squad, editSquad]);

  /** Roles, core axis, takers and substitution plan, before the match and during it. */
  const editPlayerTactics = useCallback(
    (edit: PlayerTacticsEdit) => {
      const kept = runRef.current;
      const now = liveRef.current;
      if (!now) {
        const { playerTactics, starters, bench } = kept.squad;
        const next = applyPlayerTacticsEdit(playerTactics, edit, starters, bench);
        save({ squad: { ...kept.squad, playerTactics: sanitizeMpPlayerTactics(next, starters, bench) } });
        return;
      }
      const onPitch = [now.starters, now.bench, { includeBench: true }] as const;
      const playerTactics = sanitizeMpPlayerTactics(
        applyPlayerTacticsEdit(now.playerTactics, edit, ...onPitch),
        ...onPitch,
      );
      const after = { ...now, playerTactics };
      liveRef.current = after;
      setLive(after);
      save({
        squad: {
          ...kept.squad,
          playerTactics: sanitizeMpPlayerTactics(playerTactics, kept.squad.starters, kept.squad.bench),
        },
        // the running period itself is only kept at its start (see `step`)
        live: isRunning(now) && kept.live ? { ...kept.live, playerTactics } : after,
      });
    },
    [save],
  );
  const setStyleAxis = useCallback(
    (axis: TeamStyleAxisId, level: number, tactic?: TacticId) => {
      const teamStyle = setTeamStyleAxisLevel(tactic ?? squad.defaultTactic, squad.teamStyle ?? undefined, axis, level);
      save({ squad: { ...squad, teamStyle } });
    },
    [squad, save],
  );
  const resetStyle = useCallback(() => save({ squad: { ...squad, teamStyle: null } }), [squad, save]);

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
  const opponentPlan = useMemo(() => (tie && live ? opponentPlanNow(tie, live) : null), [tie, live]);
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
      soloControls: true,
      myPlayerTactics: live.playerTactics ?? null,
      myRoleFamiliarity: squad.roleFamiliarity,
      onEditPlayerTactics: editPlayerTactics,
      homePlayerTacticsOverride: live.playerTactics ?? null,
      homeTeamStyleOverride: squad.teamStyle ?? null,
      awayPlayerTacticsOverride: opponentPlan?.playerTactics ?? null,
      awayTeamStyleOverride: opponentPlan?.teamStyle ?? null,
      chemistry,
      applyLiveHalfOutcome: (outcome) => {
        const now = liveRef.current;
        if (!now) return;
        const after = applyPitchPeriod(tie, now, outcome);
        if (after === now) return;
        liveRef.current = after;
        setLive(after);
        const saved = savePlayedPeriod(tie, after, outcome);
        if (saved) save({ live: saved });
      },
      changeFormation: (next) => step((l, t) => ({ ...l, ...changeShape(t, l, next) }), 'at-breaks'),
      optimizeHalftimeStarters: (next) =>
        step((l, t) => ({ ...l, ...rearrangeStarters(t, l, next ?? l.tactic) }), 'at-breaks'),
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
  }, [live, tie, chemistry, squad, opponentPlan, editPlayerTactics, save, step, finish]);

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
    editPlayerTactics,
    setStyleAxis,
    resetStyle,
  };
}
