import { Check, Eye, FastForward, Loader2, Play, Star, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { calculateChemistry, calculateTeamRatings } from '../../../engine/chemistryEngine';
import {
  optimizeBestLineup,
  optimizeCurrentStartersForFormation,
  remapStartersForFormation,
} from '../../../engine/lineupOptimizer';
import { applyAwakeningToPlayer } from '../../../engine/awakeningEngine';
import {
  buildMpH2HClubs,
  mpH2HDoneKey,
  mpH2HPreMatchKey,
  mpH2HPreSkipKey,
  mpH2HSkipKey,
} from '../../../engine/mpLeagueH2H';
import {
  applyPlayerTacticsEdit,
  describeTouchlineChange,
  mpLiveHalfOf,
  MP_LIVE_ORDER_MAX_PER_SIDE,
  mpLiveOrderKey,
  nextMpLiveOrderSeq,
  playerTacticsSignature,
  readMpLiveOrderOutcome,
  readPendingMpLiveOrder,
  resolveMpLiveOrderMinute,
  sanitizeMpPlayerTactics,
  sanitizeMpTeamStyle,
} from '../../../engine/mpTacticsSync';
import type { PlayerTacticsEdit } from '../../../engine/mpTacticsSync';
import { sanitizeTouchlineDirectives } from '../../../engine/staminaEngine';
import { setTeamStyleAxisLevel } from '../../../engine/teamStyleEngine';
import { ModalBodyLock } from '../../../hooks/useBodyScrollLock';
import type { FormationId, ManagerRouletteState } from '../../../types/game';
import type {
  Club,
  LiveHalftimeState,
  LiveTouchlineDirectives,
  TacticId,
} from '../../../types/league';
import type { MpH2HLive, MpHumanLive, MpLeagueHuman } from '../../../types/mpLeague';
import type {
  MpMatchPhase,
  MpMatchState,
  MpRoomPlayerRow,
  MpTacticBarrierPhase,
  MpTacticSubmission,
} from '../../../types/multiplayer';
import type { Player, SubPosition } from '../../../types/player';
import type { PlayerTacticsConfig, TeamStyleTweaks } from '../../../types/tactics';
import { createDefaultPlayerTacticsConfig } from '../../../types/tactics';
import { JerseySvg } from '../../common/JerseySvg';
import { MomNameRating } from '../../common/MomNameRating';
import type { SlotRef } from '../../common/PitchBoard';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { ScreenSkeleton } from '../../common/Skeletons';
import { LiveMatchBroadcast } from '../../league/LiveMatchBroadcast';
import type { LiveMatchBroadcastOverride } from '../../league/LiveMatchBroadcast';
import { MatchDayTacticsRoom } from '../../league/MatchDayTacticsRoom';
import { MpOpeningOrdersRow } from '../MpOpeningOrdersRow';
import { MpWaitCountdown } from './MpWaitCountdown';
import { useMpLiveSyncLag } from '../useMpLiveSyncLag';
import { formatManagerTitle } from '../../../utils/managerTitle';
import { describeServiceError } from '../../../services/serviceErrorText';

const EMPTY_PLAYER_TACTICS: PlayerTacticsConfig = createDefaultPlayerTacticsConfig();
const DEFAULT_DIRECTIVES: LiveTouchlineDirectives = { tempo: 'balanced', manMark: null, focus: null };

interface MpLeagueH2HViewProps {
  h2h: MpH2HLive;
  seasonKey: string;
  humans: MpLeagueHuman[];
  players: MpRoomPlayerRow[];
  byClub?: Record<string, MpHumanLive>;
  myClubId: string | null;
  ackKeys: string[];
  onlinePlayerIds?: string[];
  hostPlayerId?: string;
  /** v15.4 when the room reached this phase (host clock) */
  waitSince?: number;
  onLeaveRoom?: () => void;
  onSubmitBarrier: (submission: MpTacticSubmission) => Promise<void>;
  onClearBarrier: () => Promise<void>;
  onAck: (key: string) => void;
}

interface EditState {
  key: string;
  formation: FormationId;
  tactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  /** v12.77 touchline orders · individual roles · team style (sent with every lock) */
  touchline: LiveTouchlineDirectives;
  playerTactics: PlayerTacticsConfig | null;
  teamStyle: TeamStyleTweaks | null;
}

function sideOfMatch(match: MpMatchState, isHome: boolean) {
  return {
    formation: isHome ? match.hostFormation : match.guestFormation,
    tactic: isHome ? match.hostTactic : match.guestTactic,
    starters: isHome ? match.hostStarters : match.guestStarters,
    bench: isHome ? match.hostBench : match.guestBench,
    traitId: isHome ? match.hostManagerTraitId : match.guestManagerTraitId,
    halftimeSubs: isHome ? match.hostHalftimeSubIds : match.guestHalftimeSubIds,
    touchline: (isHome ? match.hostTouchlineDirectives : match.guestTouchlineDirectives) ?? DEFAULT_DIRECTIVES,
    timeline: isHome ? match.hostTouchlineTimeline : match.guestTouchlineTimeline,
    playerTactics: (isHome ? match.hostPlayerTactics : match.guestPlayerTactics) ?? null,
    teamStyle: (isHome ? match.hostTeamStyle : match.guestTeamStyle) ?? null,
  };
}

function ManagerFace({ human, sub }: { human: MpLeagueHuman; sub?: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 min-w-0">
      <div className="flex items-end gap-1.5">
        <PixelManagerAvatar
          avatar={human.avatar}
          clubPrimaryColor={human.profile.primaryColor}
          clubSecondaryColor={human.profile.secondaryColor}
          size={46}
        />
        <JerseySvg
          primaryColor={human.profile.primaryColor}
          secondaryColor={human.profile.secondaryColor}
          pattern={human.profile.pattern}
          label={human.profile.shortName}
          size={30}
        />
      </div>
      <div className="max-w-[130px] truncate text-sm font-extrabold text-white">
        {human.nickname}
      </div>
      {sub && <div className="text-[11px] font-bold text-slate-400">{sub}</div>}
    </div>
  );
}

export function MpLeagueH2HView(props: MpLeagueH2HViewProps) {
  // Local tactics / phase state must restart for every new friend match
  return <MpLeagueH2HInner key={props.h2h.spec.key} {...props} />;
}

function MpLeagueH2HInner({
  h2h,
  seasonKey,
  humans,
  players,
  byClub,
  myClubId,
  ackKeys,
  onlinePlayerIds,
  hostPlayerId,
  waitSince,
  onLeaveRoom,
  onSubmitBarrier,
  onClearBarrier,
  onAck,
}: MpLeagueH2HViewProps) {
  const { spec, match } = h2h;
  const homeHuman = humans.find((h) => h.clubId === spec.homeClubId) ?? null;
  const awayHuman = humans.find((h) => h.clubId === spec.awayClubId) ?? null;
  const isParticipant = myClubId === spec.homeClubId || myClubId === spec.awayClubId;
  // Spectators watch from the home bench
  const viewIsHome = isParticipant ? myClubId === spec.homeClubId : true;
  const viewHuman = viewIsHome ? homeHuman : awayHuman;
  const oppHuman = viewIsHome ? awayHuman : homeHuman;
  const rowOf = (human: MpLeagueHuman | null) =>
    players.find((p) => p.player_id === human?.playerId) ?? null;
  const viewRow = rowOf(viewHuman);
  const oppRow = rowOf(oppHuman);
  // v12.91 who has dropped out (known only once my own presence has arrived)
  const myPlayerId = humans.find((h) => h.clubId === myClubId)?.playerId ?? null;
  const presenceKnown = Boolean(onlinePlayerIds && myPlayerId && onlinePlayerIds.includes(myPlayerId));
  const isOffline = (id: string | null | undefined) =>
    Boolean(presenceKnown && id && !onlinePlayerIds?.includes(id));
  const oppOffline = isOffline(oppHuman?.playerId);
  const hostOffline = isOffline(hostPlayerId);
  const viewLive = viewHuman ? byClub?.[viewHuman.clubId] : undefined;
  const oppLive = oppHuman ? byClub?.[oppHuman.clubId] : undefined;
  const viewStaffCoachId = viewLive?.staffCoach?.hiredCoachId ?? null;
  const viewFfpChemPenalty = viewLive?.budget?.chemPenalty ?? 0;

  const hydrateList = (
    list: Player[],
    awakened: MpHumanLive['awakenedPlayers'],
  ): Player[] => {
    if (!awakened || Object.keys(awakened).length === 0) return list;
    return list.map((p) => {
      const rec = awakened[p.id];
      return rec && (!p.awakening || p.awakening.ovrGain !== rec.ovrGain)
        ? applyAwakeningToPlayer(p, rec)
        : p;
    });
  };

  const [edit, setEdit] = useState<EditState | null>(null);
  // v12.77 the newest edit, for handlers that change two things in one tap (a role, then the order)
  const latestEditRef = useRef<EditState | null>(null);
  const [localPhase, setLocalPhase] = useState<{
    remote: string;
    phase: MpMatchPhase;
  } | null>(null);
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // v12.77 my latest mid-half order (its chip: "n' 적용" until the host has played it)
  const [myLiveOrder, setMyLiveOrder] = useState<{
    key: string | null;
    matchId: string;
    label: string;
    atMinute: number | null;
    note?: string;
  } | null>(null);
  // v12.77 the friend's squad as it stood when this match opened: his pre-match edits stay blind
  const [oppPayloadAtOpen] = useState(() => {
    const oppClubId = myClubId === spec.homeClubId ? spec.awayClubId : spec.homeClubId;
    const opp = humans.find((h) => h.clubId === oppClubId);
    return players.find((p) => p.player_id === opp?.playerId)?.league_payload ?? null;
  });
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);

  const remotePhaseKey = match ? `${match.matchId}:${match.phase}` : 'pre';
  const effectivePhase: MpMatchPhase | null = match
    ? localPhase && localPhase.remote === remotePhaseKey
      ? localPhase.phase
      : match.phase
    : null;
  const liveHalfForLag = mpLiveHalfOf(effectivePhase);
  const readLiveSyncLag = useMpLiveSyncLag(
    match && liveHalfForLag ? `${match.matchId}:${liveHalfForLag}` : null,
  );

  const basePayload = viewRow?.league_payload ?? null;
  const base: Omit<EditState, 'key'> | null = match
    ? (() => {
        const s = sideOfMatch(match, viewIsHome);
        return {
          formation: s.formation,
          tactic: s.tactic,
          starters: hydrateList([...s.starters], viewLive?.awakenedPlayers),
          bench: hydrateList([...s.bench], viewLive?.awakenedPlayers),
          touchline: s.touchline,
          playerTactics: s.playerTactics,
          teamStyle: s.teamStyle,
        };
      })()
    : basePayload
      ? {
          formation: basePayload.formation,
          tactic: basePayload.tactic,
          starters: hydrateList([...basePayload.starters], viewLive?.awakenedPlayers),
          bench: hydrateList([...basePayload.bench], viewLive?.awakenedPlayers),
          touchline: DEFAULT_DIRECTIVES,
          playerTactics: basePayload.playerTactics ?? null,
          teamStyle: basePayload.teamStyle ?? null,
        }
      : null;

  const current: EditState | null =
    edit && edit.key === remotePhaseKey
      ? edit
      : base
        ? { key: remotePhaseKey, ...base }
        : null;

  const traitId =
    (match ? sideOfMatch(match, viewIsHome).traitId : null) ??
    viewHuman?.managerTraitId ??
    'big_game_hunter';

  const chemistry = useMemo(
    () =>
      calculateChemistry(
        current?.formation ?? '4-3-3',
        current?.starters ?? [],
        current?.tactic ?? 'balanced',
        traitId,
        undefined,
        {
          staffCoachId: viewStaffCoachId,
          ffpChemPenalty: viewFfpChemPenalty,
          adaptationMatches: viewLive?.playerAdaptationMatches,
        },
      ),
    [
      current?.formation,
      current?.starters,
      current?.tactic,
      traitId,
      viewStaffCoachId,
      viewFfpChemPenalty,
      viewLive?.playerAdaptationMatches,
    ],
  );

  const clubsById = useMemo<Record<string, Club>>(
    () => (match ? buildMpH2HClubs(humans, match, byClub) : {}),
    [humans, match, byClub],
  );

  if (!homeHuman || !awayHuman || !viewHuman || !oppHuman || !current) {
    return (
      <div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 pt-4 sm:px-5">
          <span className="text-xs font-bold text-slate-400">맞대결을 불러오는 중</span>
          {onLeaveRoom && (
            <button type="button" onClick={onLeaveRoom} className="btn-ghost min-h-9 px-3 text-xs">
              로비로 돌아가기
            </button>
          )}
        </div>
        <ScreenSkeleton shape="versus" />
      </div>
    );
  }

  const latestCurrent = (): EditState => {
    const r = latestEditRef.current;
    return r && r.key === remotePhaseKey ? r : current;
  };
  const patch = (changes: Partial<EditState>) => {
    const next: EditState = { ...latestCurrent(), ...changes, key: remotePhaseKey };
    latestEditRef.current = next;
    setEdit(next);
  };
  const editPlayerTactics = (e: PlayerTacticsEdit) => {
    if (!isParticipant) return;
    const cur = latestCurrent();
    patch({
      playerTactics: applyPlayerTacticsEdit(cur.playerTactics, e, cur.starters, cur.bench, {
        includeBench: true,
      }),
    });
  };
  const oppStartersInPlay = match ? sideOfMatch(match, !viewIsHome).starters : [];

  const handleSwap = (from: SlotRef, to: SlotRef) => {
    if (from.area === to.area && from.index === to.index) return;
    const nextS = [...current.starters];
    const nextB = [...current.bench];
    const pA = from.area === 'starter' ? nextS[from.index] : nextB[from.index];
    const pB = to.area === 'starter' ? nextS[to.index] : nextB[to.index];
    if (from.area === 'starter') nextS[from.index] = pB;
    else nextB[from.index] = pB;
    if (to.area === 'starter') nextS[to.index] = pA;
    else nextB[to.index] = pA;
    patch({ starters: nextS, bench: nextB });
  };

  const handleFormation = (next: FormationId) => {
    patch({
      formation: next,
      starters: remapStartersForFormation(current.starters, current.formation, next, traitId),
    });
  };

  const submitBarrier = async (
    phase: MpTacticBarrierPhase,
    barrierKey: string,
    tactic: TacticId,
    subIds: string[] = [],
  ) => {
    const cur = latestCurrent();
    const starters = cur.starters.filter((p): p is Player => p !== null);
    const bench = cur.bench.filter((p): p is Player => p !== null);
    if (starters.length < 11) return;
    setSubmittingKey(barrierKey);
    setSubmitError(null);
    // v12.77 the blind lock keeps the tempo and the focus (a mark needs the reveal)
    const touchlineDirectives: LiveTouchlineDirectives =
      phase === 'pre_match'
        ? { tempo: cur.touchline.tempo, manMark: null, focus: cur.touchline.focus ?? null }
        : sanitizeTouchlineDirectives(cur.touchline, starters, oppStartersInPlay);
    try {
      await onSubmitBarrier({
        phase,
        barrierKey,
        formation: cur.formation,
        tactic,
        starters,
        bench,
        subPlayerIds: subIds,
        touchlineDirectives,
        playerTactics: sanitizeMpPlayerTactics(cur.playerTactics, starters, bench, {
          includeBench: true,
        }),
        teamStyle: sanitizeMpTeamStyle(cur.teamStyle),
        submittedAt: new Date().toISOString(),
      });
    } catch (err) {
      setSubmittingKey(null);
      setSubmitError(describeServiceError(err, '전술이 전달되지 않았습니다. 다시 눌러 주세요.'));
    }
  };

  const spectatorBadge = !isParticipant && (
    <div className="fixed top-2 left-1/2 z-[70] -translate-x-1/2 rounded-md border border-sky-400/45 bg-canvas/95 px-3.5 py-1 text-[11px] font-bold text-sky-300 shadow-lg flex items-center gap-1.5 whitespace-nowrap">
      <Eye className="w-3.5 h-3.5" />
      관전 중
    </div>
  );

  // ── Pre-match ──────────────────────────────────────────────────────────────
  if (!match) {
    const preKey = mpH2HPreMatchKey(spec, seasonKey);
    const preSkipKey = mpH2HPreSkipKey(spec, seasonKey);
    const lockedOf = (row: MpRoomPlayerRow | null) =>
      row?.tactic_submission?.barrierKey === preKey;
    const preSkipOf = (row: MpRoomPlayerRow | null) =>
      Boolean(row?.activity?.ackKeys?.includes(preSkipKey));
    const myLocked = isParticipant && (submittingKey === preKey || lockedOf(viewRow));
    const oppLocked = lockedOf(oppRow);
    const myPreSkip = isParticipant && ackKeys.includes(preSkipKey);
    const oppPreSkip = isParticipant && preSkipOf(oppRow);

    if (!isParticipant) {
      const homeRow = rowOf(homeHuman);
      const awayRow = rowOf(awayHuman);
      return (
        <div className="mx-auto max-w-xl px-3 py-10 sm:py-14 space-y-4">
          {spectatorBadge}
          <div className="rounded-lg border border-line bg-panel p-5 space-y-4">
            <div className="text-center text-xs font-extrabold text-sky-300 break-keep">
              {spec.label}
            </div>
            <div className="flex items-center justify-around gap-3">
              <ManagerFace
                human={homeHuman}
                sub={
                  preSkipOf(homeRow)
                    ? '스킵 요청'
                    : lockedOf(homeRow)
                      ? '전술 확정'
                      : '전술 수정 중'
                }
              />
              <span className="text-lg font-black text-slate-500">VS</span>
              <ManagerFace
                human={awayHuman}
                sub={
                  preSkipOf(awayRow)
                    ? '스킵 요청'
                    : lockedOf(awayRow)
                      ? '전술 확정'
                      : '전술 수정 중'
                }
              />
            </div>
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {hostOffline ? '방장 연결을 기다리는 중' : '킥오프 대기'}
              <MpWaitCountdown kind="h2h_pre" since={waitSince} />
            </div>
          </div>
        </div>
      );
    }

    const oppPayload = oppPayloadAtOpen ?? oppRow?.league_payload;
    const oppStarters = hydrateList(oppPayload?.starters ?? [], oppLive?.awakenedPlayers);
    // v12.65: the friend's team reads the same as on the public screen and in the match engine
    // (position fit, chemistry and manager bonuses), not a raw average that counts the goalkeeper.
    const oppFormation = oppPayload?.formation ?? '4-3-3';
    const oppTactic = oppPayload?.tactic ?? 'balanced';
    const oppStaffCoachId = oppLive?.staffCoach?.hiredCoachId ?? null;
    const oppChem = calculateChemistry(
      oppFormation,
      oppStarters,
      oppTactic,
      oppHuman.managerTraitId,
      undefined,
      {
        staffCoachId: oppStaffCoachId,
        ffpChemPenalty: oppLive?.budget?.chemPenalty ?? 0,
        adaptationMatches: oppLive?.playerAdaptationMatches,
      },
    );
    const oppRatings = calculateTeamRatings(
      oppFormation,
      oppStarters,
      oppChem.total,
      oppHuman.managerTraitId,
      oppChem.slotSynergies,
      oppTactic,
      oppStaffCoachId,
    );
    const oppClub: Club = {
      id: oppHuman.clubId,
      name: oppHuman.profile.name,
      shortName: oppHuman.profile.shortName,
      primaryColor: oppHuman.profile.primaryColor,
      secondaryColor: oppHuman.profile.secondaryColor,
      pattern: oppHuman.profile.pattern,
      formation: oppFormation,
      defaultTactic: oppTactic,
      att: oppRatings.att,
      mid: oppRatings.mid,
      def: oppRatings.def,
      topScorers: [
        oppStarters[10]?.name ?? '에이스',
        oppStarters[9]?.name ?? '공격수',
        oppStarters[8]?.name ?? '미드필더',
      ],
    };

    return (
      <div className="mx-auto max-w-6xl px-2.5 py-3 sm:px-4 sm:py-5 space-y-3">
        <MatchDayTacticsRoom
          opponent={oppClub}
          opponentRoster={oppStarters}
          opponentSubtitle={`${formatManagerTitle(oppHuman.nickname)}`}
          opponentManagerOverride={{
            name: oppHuman.nickname,
            ovr: 86,
            traitId: oppHuman.managerTraitId,
            isHuman: true,
          }}
          isHome={viewIsHome}
          neutralVenue={Boolean(spec.isFinal)}
          headerBadge={spec.label}
          headerAccent={spec.ctx === 'league' ? 'league' : spec.ctx === 'cup' ? 'cup' : 'ucl'}
          activeTactic={current.tactic}
          defaultTactic={basePayload?.tactic ?? current.tactic}
          formation={current.formation}
          starters={current.starters}
          bench={current.bench}
          chemistry={chemistry}
          managerTraitId={traitId}
          staffCoachId={viewStaffCoachId}
          tacticalHistory={viewLive?.tacticalAdaptation?.history}
          conditionByPlayerId={viewLive?.conditions}
          isolateFromGameContext
          locked={myLocked}
          playerTactics={current.playerTactics ?? EMPTY_PLAYER_TACTICS}
          onSetPlayerIndividualRole={(pid, roleId) =>
            editPlayerTactics({ kind: 'role', playerId: pid, roleId })
          }
          onSetFocalPoint={(focalPoint) => editPlayerTactics({ kind: 'focal', focalPoint })}
          onSetSetPieceTaker={(setPiece, pid) =>
            editPlayerTactics({ kind: 'set_piece', setPiece, playerId: pid })
          }
          onSetSubstitutionPolicy={(patchPolicy) =>
            editPlayerTactics({ kind: 'sub_policy', patch: patchPolicy })
          }
          onResetPlayerTactics={() => editPlayerTactics({ kind: 'reset' })}
          teamStyleControl={{
            tweaks: current.teamStyle,
            onSetAxis: (axis, level, tacticOverride) =>
              patch({
                teamStyle: setTeamStyleAxisLevel(
                  tacticOverride ?? current.tactic,
                  current.teamStyle,
                  axis,
                  level,
                ),
              }),
            onReset: () => patch({ teamStyle: null }),
          }}
          blindOpponentStatus={myLocked && oppLocked ? null : oppLocked ? 'locked' : 'editing'}
          firstLegBanner={
            spec.ctx === 'ucl_ko' && spec.aggHomeBefore !== undefined
              ? {
                  stageLabel: spec.label,
                  homeName: homeHuman.profile.name,
                  awayName: awayHuman.profile.name,
                  homeLeg1Goals: spec.aggHomeBefore ?? 0,
                  awayLeg1Goals: spec.aggAwayBefore ?? 0,
                  isUserHomeLeg2: viewIsHome,
                }
              : null
          }
          onSelectTactic={(t) => patch({ tactic: t })}
          onChangeFormation={handleFormation}
          onSwapSquad={handleSwap}
          onAutoOptimize={() => {
            const opt = optimizeBestLineup(
              current.starters,
              current.bench,
              current.formation,
              current.tactic,
              traitId,
            );
            patch({ starters: opt.starters, bench: opt.bench });
          }}
          onInspectPlayer={(player, slotSubPosition) =>
            setInspected({ player, slotSubPosition })
          }
        >
          <div className="pt-1">
            <MpOpeningOrdersRow
              directives={current.touchline}
              locked={myLocked}
              attackDir={viewIsHome ? 1 : -1}
              onChange={(next) => patch({ touchline: next })}
            />
          </div>
          {submitError && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3 py-2 text-xs text-rose-200 break-keep">
              {submitError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <span
              className={`inline-flex min-w-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold ${
                oppPreSkip
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : oppLocked
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-line text-slate-400'
              }`}
            >
              {oppPreSkip ? (
                <FastForward className="w-3.5 h-3.5" />
              ) : oppLocked ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
              )}
              {oppHuman.nickname}:{' '}
              {oppPreSkip
                ? '스킵 요청'
                : oppLocked
                  ? '전술 확정'
                  : oppOffline
                    ? '연결 끊김 · 곧 저장된 전술로 시작'
                    : '전술 수정 중'}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {/* v15.4 the line-up on screen goes out by itself when the time is up */}
              <MpWaitCountdown
                kind="h2h_pre"
                since={waitSince}
                onBeforeEnd={
                  myLocked || myPreSkip
                    ? undefined
                    : () => void submitBarrier('pre_match', preKey, latestCurrent().tactic)
                }
              />
              <button
                id="mpl-pre-h2h-skip-btn"
                type="button"
                disabled={myPreSkip}
                onClick={() => onAck(preSkipKey)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2.5 text-xs font-bold transition-colors duration-150 ${
                  myPreSkip
                    ? 'border-line text-slate-500'
                    : oppPreSkip
                      ? 'border-amber-400/60 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                      : 'border-line-strong text-slate-200 hover:bg-hover hover:text-white cursor-pointer'
                }`}
              >
                <FastForward className="w-3.5 h-3.5" />
                {myPreSkip
                  ? '상대 동의 대기 중'
                  : oppPreSkip
                    ? '상대 스킵 요청 · 동의'
                    : '스킵 요청'}
              </button>

              {myLocked ? (
                <>
                  {!oppLocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittingKey(null);
                        void onClearBarrier();
                      }}
                      className="btn-ghost px-3.5 py-2.5 text-xs"
                    >
                      전술 수정
                    </button>
                  )}
                  <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-sky-400/45 bg-sky-500/10 px-5 py-2.5 text-sm font-bold text-sky-200">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {hostOffline ? '방장 연결을 기다리는 중' : '킥오프 대기'}
                  </div>
                </>
              ) : (
                <button
                  id="mpl-lock-h2h-btn"
                  type="button"
                  onClick={() => void submitBarrier('pre_match', preKey, current.tactic)}
                  className="btn-primary gap-2 px-6 py-2.5 text-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  전술 확정
                </button>
              )}
            </div>
          </div>
        </MatchDayTacticsRoom>
        {inspected && (
          <PlayerDetailModal
            player={inspected.player}
            slotSubPosition={inspected.slotSubPosition}
            managerTraitId={traitId}
            condition={viewLive?.conditions?.[inspected.player.id] ?? null}
            ignoreSeasonCondition
            onClose={() => setInspected(null)}
          />
        )}
      </div>
    );
  }

  // ── Live synced broadcast (participants play, everyone else spectates) ─────
  const doneKey = mpH2HDoneKey(match.matchId);
  const skipKey = mpH2HSkipKey(match.matchId);
  const skipOf = (human: MpLeagueHuman | null) =>
    Boolean(rowOf(human)?.activity?.ackKeys?.includes(skipKey));
  const mySkip = isParticipant && ackKeys.includes(skipKey);
  const oppSkip = isParticipant && skipOf(oppHuman);
  const bothSkip = isParticipant
    ? mySkip && oppSkip
    : skipOf(homeHuman) && skipOf(awayHuman);
  const myDoneAcked = ackKeys.includes(doneKey);
  const showResultPopup =
    closed || effectivePhase === 'finished' || bothSkip || myDoneAcked;

  if (showResultPopup || !effectivePhase) {
    const res = match.finalResult;
    const goalEvents = res
      ? (() => {
          const hasEt = res.events.some((e) => e.minute > 90);
          const all = hasEt ? res.events : [...res.events, ...(res.extraTime?.etEvents ?? [])];
          return all.filter((e) => e.type === 'goal').sort((a, b) => a.minute - b.minute);
        })()
      : [];
    const pendingConfirmNames = humans
      .filter((h) => !rowOf(h)?.activity?.ackKeys?.includes(doneKey))
      .map((h) => h.nickname);
    const aggHome =
      spec.ctx === 'ucl_ko' && spec.aggHomeBefore !== undefined && res
        ? spec.aggHomeBefore + res.homeGoals
        : null;
    const aggAway =
      spec.ctx === 'ucl_ko' && spec.aggAwayBefore !== undefined && res
        ? spec.aggAwayBefore + res.awayGoals
        : null;

    return (
      <div className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5">
        <ModalBodyLock />
        <div className="modal-panel flex w-full max-w-lg max-h-[90dvh] flex-col overflow-hidden">
          <div className="modal-header shrink-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="modal-title modal-title--sky shrink-0 whitespace-nowrap">
                맞대결 결과
              </span>
              <span className="truncate text-[11px] font-bold text-slate-400">
                {spec.label}
              </span>
            </div>
            {!isParticipant && (
              <span className="hud-chip shrink-0 border-sky-400/35 bg-sky-500/10 text-sky-300">
                <Eye className="w-3 h-3" />
                관전
              </span>
            )}
          </div>

          <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3">
            {!res ? (
              <div className="empty-state py-8 font-bold">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                결과를 불러오는 중
              </div>
            ) : (
              <>
                {/* Scoreboard */}
                <div className="rounded-lg border border-line bg-canvas p-3 sm:p-4">
                  <div className="flex items-center justify-around gap-2 sm:gap-3">
                    <ManagerFace human={homeHuman} sub={homeHuman.profile.shortName} />
                    <div className="shrink-0 text-center">
                      <div className="font-mono text-2xl sm:text-4xl font-black text-white tabular-nums whitespace-nowrap">
                        {res.homeGoals}
                        <span className="mx-1 sm:mx-1.5 text-slate-600">:</span>
                        {res.awayGoals}
                      </div>
                      {res.extraTime?.penalties && (
                        <div className="mt-1 text-[11px] font-extrabold text-amber-300 tabular-nums whitespace-nowrap">
                          PK {res.extraTime.penalties.homePenGoals}–
                          {res.extraTime.penalties.awayPenGoals}
                        </div>
                      )}
                      {!res.extraTime?.penalties && res.extraTime && (
                        <div className="mt-1 text-[10px] font-bold text-sky-300 whitespace-nowrap">
                          연장 종료
                        </div>
                      )}
                      {aggHome !== null && aggAway !== null && (
                        <div className="mt-1 text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                          합산 {aggHome} : {aggAway}
                        </div>
                      )}
                    </div>
                    <ManagerFace human={awayHuman} sub={awayHuman.profile.shortName} />
                  </div>
                </div>

                {/* Goal & Assist list */}
                <div className="rounded-lg border border-line bg-canvas p-3 space-y-2">
                  <div className="hud-title hud-title--mono text-[11px]">득점 기록</div>
                  {goalEvents.length === 0 ? (
                    <div className="text-xs text-slate-500">득점 없이 끝났습니다.</div>
                  ) : (
                    <div className="space-y-1">
                      {goalEvents.map((ev, idx) => {
                        const isHomeGoal = ev.teamId === spec.homeClubId;
                        const scorerClub = isHomeGoal
                          ? homeHuman.profile.shortName
                          : awayHuman.profile.shortName;
                        return (
                          <div
                            key={`${ev.minute}-${idx}`}
                            className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs"
                          >
                            <span className="w-7 font-mono font-bold text-slate-500 tabular-nums shrink-0">
                              {ev.minute}&apos;
                            </span>
                            <span
                              className={`rounded px-1.5 py-px text-[10px] font-extrabold shrink-0 ${
                                isHomeGoal
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-sky-500/15 text-sky-300'
                              }`}
                            >
                              {scorerClub}
                            </span>
                            <span className="font-bold text-white">
                              {ev.scorerName ?? '득점'}
                            </span>
                            {ev.assistName && (
                              <span className="text-[11px] text-slate-400">
                                ({ev.assistName})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Match Stats */}
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center tabular-nums">
                  <div className="min-w-0 rounded-md border border-line bg-canvas p-2">
                    <div className="text-[10px] text-slate-500 truncate">점유율</div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-white">
                      {Math.round(res.homePossession)}:{100 - Math.round(res.homePossession)}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-md border border-line bg-canvas p-2">
                    <div className="text-[10px] text-slate-500 truncate">xG</div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-emerald-300">
                      {res.homeXg.toFixed(1)}:{res.awayXg.toFixed(1)}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-md border border-line bg-canvas p-2">
                    <div className="text-[10px] text-slate-500 truncate">슈팅</div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-white">
                      {res.homeShots}:{res.awayShots}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-md border border-line bg-canvas p-2">
                    <div className="text-[10px] text-slate-500 truncate">유효슈팅</div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-sky-300">
                      {res.homeShotsOnTarget}:{res.awayShotsOnTarget}
                    </div>
                  </div>
                </div>

                {/* MOM */}
                {res.momPlayerName && (
                  <div className="flex items-center justify-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-950/20 px-3 py-2 text-xs font-bold text-amber-200 tabular-nums break-keep">
                    <Star className="w-3.5 h-3.5 shrink-0 text-amber-300 fill-current" />
                    MOM <MomNameRating name={res.momPlayerName} rating={res.momRating} />
                  </div>
                )}
              </>
            )}
          </div>

          <div className="modal-footer shrink-0 flex-wrap justify-between">
            <div className="min-w-0 text-[11px] font-bold text-slate-400 break-keep">
              {pendingConfirmNames.length > 0
                ? `아직 확인 전: ${pendingConfirmNames.join(', ')}`
                : '전원 확인 완료'}
            </div>
            {res && !myDoneAcked ? (
              <button
                id="mpl-h2h-result-confirm-btn"
                type="button"
                onClick={() => onAck(doneKey)}
                className="btn-primary ml-auto gap-1.5 px-5 py-2 text-xs sm:text-sm"
              >
                <Check className="w-4 h-4" />
                확인
              </button>
            ) : (
              <div className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-4 py-2 text-xs font-bold text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                {pendingConfirmNames.length > 0 ? '다른 감독을 기다리는 중' : '곧 넘어갑니다'}
                {pendingConfirmNames.length > 0 && <MpWaitCountdown kind="h2h_done" since={waitSince} />}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const side = sideOfMatch(match, viewIsHome);
  const barrierKeyFor = (phase: MpMatchPhase): string | null => {
    if (phase === 'halftime') return `halftime:${match.matchId}`;
    if (phase === 'extra_time_break') return `extra_time_break:${match.matchId}`;
    if (phase === 'extra_time_ht') return `extra_time_ht:${match.matchId}`;
    return null;
  };
  const currentBarrierKey = barrierKeyFor(effectivePhase);
  const submittedCurrent = Boolean(
    currentBarrierKey &&
      (submittingKey === currentBarrierKey ||
        viewRow?.tactic_submission?.barrierKey === currentBarrierKey),
  );
  // v15.4 a break left open until its limit goes on with the line-up and orders on this screen
  const sendBreakAsItStands = () => {
    if (!isParticipant || !currentBarrierKey) return;
    if (
      effectivePhase !== 'halftime' &&
      effectivePhase !== 'extra_time_break' &&
      effectivePhase !== 'extra_time_ht'
    ) {
      return;
    }
    void submitBarrier(effectivePhase, currentBarrierKey, latestCurrent().tactic);
  };
  const waitingLabel = !isParticipant
    ? currentBarrierKey
      ? '양 팀이 전술을 정하는 중'
      : null
    : submittedCurrent
      ? hostOffline
        ? '방장 연결을 기다리는 중'
        : oppOffline
          ? `${formatManagerTitle(oppHuman.nickname)} 연결 끊김 · 곧 쓰던 전술로 이어집니다`
          : `${formatManagerTitle(oppHuman.nickname)} 전술을 기다리는 중`
      : null;

  const mySideKey: 'host' | 'guest' = viewIsHome ? 'host' : 'guest';
  const safeTouchline = sanitizeTouchlineDirectives(
    current.touchline,
    current.starters,
    oppStartersInPlay,
  );
  const adaptedHalftime: LiveHalftimeState = {
    ...match.liveHalftime,
    isUserHome: viewIsHome,
    userTacticAtKickoff: side.tactic,
    userFormationAtKickoff: side.formation,
    halftimeSubsMade: side.halftimeSubs.length,
    touchlineDirectives: safeTouchline,
    touchlineTimeline: side.timeline,
    phase: effectivePhase,
  };
  // v12.77 when a too-late order is played instead
  const deferredNote = (phase: MpMatchPhase | null): { note: string; applies: boolean } => {
    if (phase === 'first_half') return { note: '하프타임에 반영', applies: true };
    if (phase === 'second_half') {
      return spec.knockout
        ? { note: '연장 돌입 시 반영', applies: true }
        : { note: '경기 막바지 · 지시 마감', applies: false };
    }
    if (phase === 'extra_time') return { note: '연장 후반에 반영', applies: true };
    return { note: '경기 막바지 · 지시 마감', applies: false };
  };
  const liveOrderChip = (() => {
    if (!myLiveOrder || myLiveOrder.matchId !== match.matchId) return null;
    if (myLiveOrder.key) {
      const outcome = readMpLiveOrderOutcome(match, myLiveOrder.key);
      if (outcome === 'played') return null;
      if (outcome === 'deferred') {
        return { label: myLiveOrder.label, atMinute: null, note: deferredNote(match.phase).note };
      }
    }
    return { label: myLiveOrder.label, atMinute: myLiveOrder.atMinute, note: myLiveOrder.note };
  })();
  // v12.77 an order either friend sent this half that the host has not published yet: the 90' call waits
  const liveOrderInFlight =
    match.phase === 'second_half' &&
    (Boolean(
      myLiveOrder?.key &&
        myLiveOrder.matchId === match.matchId &&
        readMpLiveOrderOutcome(match, myLiveOrder.key) === 'pending',
    ) ||
      Boolean(
        readPendingMpLiveOrder(viewRow?.tactic_submission, match) ||
          readPendingMpLiveOrder(oppRow?.tactic_submission, match),
      ));
  const liveOrderLog = (match.liveOrderLog ?? []).map((l) => ({
    key: l.key,
    minute: l.minute,
    label: l.label,
    mine: isParticipant && l.side === mySideKey,
  }));
  const applyLiveOrder = (minute: number, directives: LiveTouchlineDirectives) => {
    if (!isParticipant) return;
    const cur = latestCurrent();
    const safe = sanitizeTouchlineDirectives(directives, cur.starters, oppStartersInPlay);
    // Locker rooms: kept here, sent with the break's lock
    if (
      effectivePhase === 'halftime' ||
      effectivePhase === 'extra_time_break' ||
      effectivePhase === 'extra_time_ht' ||
      effectivePhase === 'penalties'
    ) {
      patch({ touchline: safe });
      return;
    }
    const rolesChanged =
      playerTacticsSignature(cur.playerTactics) !== playerTacticsSignature(side.playerTactics);
    const label = describeTouchlineChange(side.touchline, safe, rolesChanged);
    patch({ touchline: safe });
    if (!label) {
      setMyLiveOrder(null);
      return;
    }
    const half = mpLiveHalfOf(effectivePhase);
    // (timed by where the friend's screen is: a screen that was in the background plays it later, a
    // reloaded one keeps it for the break)
    const syncLag = readLiveSyncLag();
    // (past the per-match cap an order rides on the next break instead)
    const capReached =
      (match.liveOrderLog ?? []).filter((l) => l.side === mySideKey).length >= MP_LIVE_ORDER_MAX_PER_SIDE;
    const atMinute =
      half && syncLag !== null && !capReached
        ? resolveMpLiveOrderMinute({ half, requestedMinute: minute + syncLag })
        : null;
    if (!half || atMinute === null) {
      const deferred = deferredNote(effectivePhase);
      setMyLiveOrder({
        key: null,
        matchId: match.matchId,
        label,
        atMinute: null,
        // (a reloaded screen cannot tell how far behind the friend's it is)
        note: syncLag === null && half && !deferred.applies ? '재접속 · 후반 지시 마감' : deferred.note,
      });
      return;
    }
    const key = mpLiveOrderKey(match.matchId, mySideKey, nextMpLiveOrderSeq(match, mySideKey, Date.now()));
    setMyLiveOrder({ key, matchId: match.matchId, label, atMinute });
    const starters = cur.starters.filter((p): p is Player => p !== null);
    const bench = cur.bench.filter((p): p is Player => p !== null);
    onSubmitBarrier({
      phase: 'live_order',
      barrierKey: key,
      formation: cur.formation,
      tactic: cur.tactic,
      starters,
      bench,
      subPlayerIds: [],
      touchlineDirectives: safe,
      playerTactics: sanitizeMpPlayerTactics(cur.playerTactics, starters, bench),
      liveOrder: { half, requestedMinute: minute + (syncLag ?? 0) },
      submittedAt: new Date().toISOString(),
    }).catch(() => {
      setMyLiveOrder((prev) =>
        prev?.key === key
          ? { ...prev, key: null, atMinute: null, note: deferredNote(effectivePhase).note }
          : prev,
      );
    });
  };
  // v12.77 a reconnected screen may catch up once the friend is already waiting at the next break
  const oppBarrierKey = oppRow?.tactic_submission?.barrierKey ?? null;
  const catchUpAvailable =
    isParticipant &&
    Boolean(oppBarrierKey) &&
    ((effectivePhase === 'first_half' && oppBarrierKey === `halftime:${match.matchId}`) ||
      (effectivePhase === 'second_half' && oppBarrierKey === `extra_time_break:${match.matchId}`) ||
      (effectivePhase === 'extra_time' && oppBarrierKey === `extra_time_ht:${match.matchId}`));
  const managerState: ManagerRouletteState = {
    name: viewHuman.nickname,
    avatar: viewHuman.avatar,
    traitId,
    rerollsRemaining: 0,
    hasSpun: true,
  };
  const goLocal = (phase: MpMatchPhase) => setLocalPhase({ remote: remotePhaseKey, phase });

  const homeBarrierLocked = Boolean(
    currentBarrierKey &&
      rowOf(homeHuman)?.tactic_submission?.barrierKey === currentBarrierKey,
  );
  const awayBarrierLocked = Boolean(
    currentBarrierKey &&
      rowOf(awayHuman)?.tactic_submission?.barrierKey === currentBarrierKey,
  );

  const override: LiveMatchBroadcastOverride = {
    state: {
      formation: current.formation,
      defaultTactic: current.tactic,
      starters: current.starters,
      bench: current.bench,
      manager: managerState,
      userClub: viewHuman.profile,
      season: {
        liveHalftime: adaptedHalftime,
        allPlayerStats: {},
        playerConditions: viewLive?.conditions,
        staffCoach: { hiredCoachId: viewStaffCoachId },
      },
    },
    myTeamId: viewHuman.clubId,
    simSeed: match.matchId,
    isFinalMatch: Boolean(spec.isFinal),
    homeStartersOverride: match.hostStarters,
    awayStartersOverride: match.guestStarters,
    opponentRoster: viewIsHome ? match.guestStarters : match.hostStarters,
    opponentManagerOverride: {
      name: oppHuman.nickname,
      ovr: 86,
      traitId: viewIsHome ? match.guestManagerTraitId : match.hostManagerTraitId,
      isHuman: true,
    },
    isSpectator: !isParticipant,
    spectatorStatus: !isParticipant
      ? {
          homeName: homeHuman.nickname,
          awayName: awayHuman.nickname,
          homeLocked: homeBarrierLocked,
          awayLocked: awayBarrierLocked,
        }
      : undefined,
    disableInstantFinish: true,
    disableLiveSub: true,
    // v12.77 touchline orders mid-half too (the host plays them a few minutes ahead of both screens)
    touchlineLockerOnly: false,
    homeTouchlineDirectivesOverride: match.hostTouchlineDirectives,
    awayTouchlineDirectivesOverride: match.guestTouchlineDirectives,
    homePlayerTacticsOverride: match.hostPlayerTactics ?? null,
    awayPlayerTacticsOverride: match.guestPlayerTactics ?? null,
    homeTeamStyleOverride: match.hostTeamStyle ?? null,
    awayTeamStyleOverride: match.guestTeamStyle ?? null,
    myPlayerTactics: isParticipant ? current.playerTactics : null,
    onEditPlayerTactics: isParticipant ? editPlayerTactics : undefined,
    liveOrderStatus: { pending: liveOrderChip, log: liveOrderLog },
    holdFullTimeDecision: liveOrderInFlight,
    applyLiveTouchlineDirectives: isParticipant
      ? ({ minute, directives }) => applyLiveOrder(minute, directives)
      : undefined,
    catchUpAvailable,
    // v12.77 in the broadcast bar: the floating corner button sat over the mini tactics tab on 360px
    topBarAction: isParticipant ? (
      <>
      {currentBarrierKey && effectivePhase !== match.phase && (
        <MpWaitCountdown
          kind="h2h_break"
          since={waitSince}
          onBeforeEnd={submittedCurrent ? undefined : sendBreakAsItStands}
        />
      )}
      <button
        id="mpl-h2h-skip-btn"
        type="button"
        disabled={mySkip}
        onClick={() => onAck(skipKey)}
        className={`inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-[11px] font-bold transition-colors duration-150 ${
          mySkip
            ? 'border-line bg-canvas text-slate-500'
            : oppSkip
              ? 'border-amber-400/60 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15 cursor-pointer'
              : 'border-line-strong bg-panel text-slate-200 hover:bg-hover cursor-pointer'
        }`}
      >
        <FastForward className="w-3.5 h-3.5" />
        {mySkip ? '상대 동의 대기 중' : oppSkip ? '상대 스킵 요청 · 동의' : '스킵 요청'}
      </button>
      </>
    ) : (
      <span className="hud-chip min-h-7 border-sky-400/45 px-2.5 text-[11px] text-sky-300">
        <Eye className="w-3.5 h-3.5" />
        관전 중
      </span>
    ),
    lockSpeed: 2,
    waitingForOpponentLabel: waitingLabel,
    commitButtonLabel: isParticipant ? '결과 확인 →' : '관전 종료 →',
    chemistry,
    changeFormation: (f) => {
      if (isParticipant) handleFormation(f);
    },
    optimizeHalftimeStarters: (tacticOverride) => {
      if (!isParticipant) return;
      patch({
        starters: optimizeCurrentStartersForFormation(
          current.starters,
          current.formation,
          tacticOverride ?? current.tactic,
          traitId,
        ),
      });
    },
    swapSquadPositions: (from, to) => {
      if (isParticipant) handleSwap(from, to);
    },
    enterHalftimeLocker: () => goLocal('halftime'),
    startSecondHalfBroadcast: ({ secondHalfTactic, subPlayerIds = [] }) => {
      if (!isParticipant) return;
      patch({ tactic: secondHalfTactic });
      void submitBarrier(
        'halftime',
        `halftime:${match.matchId}`,
        secondHalfTactic,
        subPlayerIds,
      );
    },
    applySecondHalfLiveSub: () => {
      // Subs are only made at the synced breaks in friend matches
    },
    enterExtraTimeBreak: () => goLocal('extra_time_break'),
    startExtraTimeBroadcast: (params) => {
      if (!isParticipant) return;
      const next = params?.etTactic ?? current.tactic;
      patch({ tactic: next });
      void submitBarrier('extra_time_break', `extra_time_break:${match.matchId}`, next);
    },
    enterEtHalftimeLocker: () => goLocal('extra_time_ht'),
    startEtSecondHalfBroadcast: (params) => {
      if (!isParticipant) return;
      const next = params?.etTactic ?? current.tactic;
      patch({ tactic: next });
      void submitBarrier('extra_time_ht', `extra_time_ht:${match.matchId}`, next);
    },
    enterPenaltyShootout: () => goLocal('penalties'),
    commitLiveMatch: () => {
      // Open the H2H Match Result Popup; doneKey is sent when the user clicks [확인]
      setClosed(true);
    },
  };

  return (
    <div className="relative" data-sfx-scope="off">
      {submitError && (
        <div className="fixed top-2 left-1/2 z-[96] flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1.5 rounded-md border border-rose-500/50 bg-canvas py-1 pl-3.5 pr-1 text-[11px] font-bold text-rose-200 shadow-lg break-keep">
          {submitError}
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-slate-400 hover:text-white cursor-pointer"
            aria-label="오류 안내 닫기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <LiveMatchBroadcast clubsById={clubsById} override={override} />
    </div>
  );
}
