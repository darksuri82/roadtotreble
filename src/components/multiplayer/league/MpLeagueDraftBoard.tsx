import {
  Bell,
  Check,
  FastForward,
  Loader2,
  LogOut,
  Timer,
  Volume2,
  VolumeX,
  WifiOff,
  Wand2,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FORMATIONS } from '../../../data/formations';
import { GALACTICO_MIN_OVR, MANAGER_TRAITS } from '../../../data/managerTraits';
import { PLAYSTYLES } from '../../../data/playstyles';
import {
  calculateChemistry,
  calculateTeamRatings,
  evaluatePairLink,
} from '../../../engine/chemistryEngine';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_MAX_GAIN,
  AWAKENING_MIN_GAIN,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
} from '../../../engine/awakeningEngine';
import { DEFAULT_ROULETTE_LEGEND_RATE } from '../../../engine/draftEngine';
import {
  buildAutoPick,
  buildQuickLineupOverrides,
  chooseSlotForPlayer,
  collectTakenIds,
  draftRoundOf,
  findNextOpenDraftSlot,
  mayAutoDraftOverspend,
  rebuildSquadFromPicks,
  resolveMpRouletteTargetDisplay,
  rollCandidates,
  roundOrderIds,
  roundSpinnerId,
  snakePickerId,
  spinSharedRoll,
} from '../../../engine/mpLeagueDraft';
import { DEFAULT_MP_LEAGUE_POOL } from '../../../services/multiplayerService';
import { broadcastLeagueEvent, insertLeaguePick } from '../../../services/mpLeagueService';
import type { FormationId, ManagerTraitId } from '../../../types/game';
import type { LeagueId, TacticId } from '../../../types/league';
import type {
  MpDraftRoll,
  MpLeagueLive,
  MpLeaguePickRow,
  MpLeagueSquadPayload,
} from '../../../types/mpLeague';
import type { MpRoomPlayerRow, MpRoomRow } from '../../../types/multiplayer';
import type { Player, SubPosition } from '../../../types/player';
import { DraftBudgetBar } from '../../common/DraftBudgetBar';
import { InfoHelpButton } from '../../common/InfoHelpButton';
import { ManagerFitBadge } from '../../common/ManagerFitBadge';
import { PitchBoard } from '../../common/PitchBoard';
import type { SlotRef } from '../../common/PitchBoard';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import { RouletteReelsView } from '../../draft/RouletteReelsView';
import { useTurnAttention } from '../../../hooks/useTurnAttention';

const TURN_SOUND_STORAGE_KEY = 'rtt_mp_draft_turn_sound_v1';

function readTurnSoundPref(): boolean {
  try {
    return window.localStorage.getItem(TURN_SOUND_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Plays a very gentle, non-intrusive 2-note Web Audio chime when the player's turn arrives. */
function playSoftTurnChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.055, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.18);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Ignore autoplay/browser audio restrictions silently
  }
}

interface MpLeagueDraftBoardProps {
  room: MpRoomRow;
  players: MpRoomPlayerRow[];
  playerId: string;
  live: MpLeagueLive;
  picks: MpLeaguePickRow[];
  onlinePlayerIds: string[];
  ackKeys: string[];
  onSavePayload: (payload: MpLeagueSquadPayload) => Promise<void>;
  onSetRoll: (roll: MpDraftRoll) => void;
  onAck: (key: string) => void;
  onLeaveRoom: () => void;
}

function buildBoard(
  picks: MpLeaguePickRow[],
  playerId: string,
  overrides: Record<string, SlotRef>,
): { starters: (Player | null)[]; bench: (Player | null)[] } {
  const starters: (Player | null)[] = Array.from({ length: 11 }, () => null);
  const bench: (Player | null)[] = Array.from({ length: 5 }, () => null);
  const mine = picks
    .filter((p) => p.picker_id === playerId)
    .sort((a, b) => a.pick_no - b.pick_no);
  const leftovers: Player[] = [];
  for (const row of mine) {
    const { player, area, index } = row.player_json;
    const slot = overrides[player.id] ?? { area, index };
    const list = slot.area === 'starter' ? starters : bench;
    if (slot.index >= 0 && slot.index < list.length && !list[slot.index]) {
      list[slot.index] = player;
    } else {
      leftovers.push(player);
    }
  }
  for (const player of leftovers) {
    const sIdx = starters.findIndex((x) => !x);
    if (sIdx !== -1) starters[sIdx] = player;
    else {
      const bIdx = bench.findIndex((x) => !x);
      if (bIdx !== -1) bench[bIdx] = player;
    }
  }
  return { starters, bench };
}

/** Own interval so the 4x-per-second countdown never re-renders the pitch or roulette. */
const TurnTimer = memo(function TurnTimer({
  turnKey,
  turnSec,
  onExpire,
}: {
  turnKey: string;
  turnSec: number;
  onExpire: (turnKey: string) => void;
}) {
  const [state, setState] = useState<{ key: string; startedAt: number; now: number }>({
    key: '',
    startedAt: 0,
    now: 0,
  });
  const firedRef = useRef<string | null>(null);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const start = Date.now();
    const boot = window.setTimeout(
      () => setState({ key: turnKey, startedAt: start, now: start }),
      0,
    );
    const interval = window.setInterval(() => {
      const now = Date.now();
      setState((prev) => (prev.key === turnKey ? { ...prev, now } : prev));
      if (now - start >= turnSec * 1000 && firedRef.current !== turnKey) {
        firedRef.current = turnKey;
        onExpireRef.current(turnKey);
      }
    }, 250);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(interval);
    };
  }, [turnKey, turnSec]);

  const remaining =
    state.key === turnKey
      ? Math.max(0, Math.ceil(turnSec - (state.now - state.startedAt) / 1000))
      : turnSec;
  const tone =
    remaining <= 5 ? 'text-rose-300' : remaining <= 10 ? 'text-amber-300' : 'text-white';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2 py-0.5 font-mono text-xs font-black tabular-nums ${tone}`}
    >
      <Timer className="w-3 h-3" />
      {remaining}초
    </span>
  );
});

export function MpLeagueDraftBoard({
  room,
  players,
  playerId,
  live,
  picks,
  onlinePlayerIds,
  ackKeys,
  onSavePayload,
  onSetRoll,
  onAck,
  onLeaveRoom,
}: MpLeagueDraftBoardProps) {
  const meRow = players.find((p) => p.player_id === playerId) ?? null;
  const myPayload = meRow?.league_payload ?? null;
  const draftPool: LeagueId[] =
    room.settings.draftLeaguePool?.length > 0
      ? room.settings.draftLeaguePool
      : DEFAULT_MP_LEAGUE_POOL;

  const [overrides, setOverrides] = useState<Record<string, SlotRef>>({});
  const [localRoll, setLocalRoll] = useState<MpDraftRoll | null>(null);
  const [previewCandidate, setPreviewCandidate] = useState<Player | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pickNotice, setPickNotice] = useState<string | null>(null);
  const [confirmingAuto, setConfirmingAuto] = useState(false);
  const [activeTabPlayerId, setActiveTabPlayerId] = useState<string>(playerId);
  const [turnSoundOn, setTurnSoundOn] = useState<boolean>(readTurnSoundPref);
  const [turnToast, setTurnToast] = useState<string | null>(null);
  const [turnPulse, setTurnPulse] = useState(false);
  const [inspected, setInspected] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);
  const finalSavedRef = useRef<string | null>(null);
  const autoActedRef = useRef<string | null>(null);
  const prevTurnCueRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const submittedTurnKeyRef = useRef<string | null>(null);

  const draft = live.draft;
  const order = useMemo(() => draft?.order ?? [], [draft?.order]);
  const generation = draft?.generation ?? 0;
  const pickNo = picks.length;
  const totalPicks = draft?.totalPicks ?? 0;
  const draftFinished = Boolean(draft && pickNo >= totalPicks);
  const round = draftRoundOf(pickNo, order.length);
  const currentPickerId = draft && !draftFinished ? snakePickerId(pickNo, order) : null;
  const spinnerId = draft && !draftFinished ? roundSpinnerId(round, order) : null;
  const nextRoundSpinnerId =
    draft && !draftFinished && round + 1 < 16 ? roundSpinnerId(round + 1, order) : null;
  const currentRoundOrder = useMemo(
    () => (draft && !draftFinished ? roundOrderIds(round, order) : []),
    [draft, draftFinished, round, order],
  );
  const isMyTurn = currentPickerId === playerId;
  const iAmSpinner = spinnerId === playerId;

  // The round's shared roulette lives on the spinner's row (optimistic copy for the spinner)
  const spinnerRow = players.find((p) => p.player_id === spinnerId) ?? null;
  const remoteRoll = spinnerRow?.activity?.roll ?? null;
  const roll: MpDraftRoll | null =
    [remoteRoll, localRoll].find(
      (r): r is MpDraftRoll =>
        Boolean(r && r.generation === generation && r.round === round),
    ) ?? null;
  // read by the turn cue without re-arming it (a reload mid-pick already has the reels)
  const rollRef = useRef(roll);
  useEffect(() => {
    rollRef.current = roll;
  });
  const rouletteClubCount = order.length >= 3 ? 4 : 3;

  const toggleTurnSound = useCallback(() => {
    const next = !turnSoundOn;
    try {
      window.localStorage.setItem(TURN_SOUND_STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      // Ignore storage write errors
    }
    setTurnSoundOn(next);
  }, [turnSoundOn]);

  // Subtle non-blocking turn cue (tab focus + brief top pill + border pulse + optional soft chime)
  const myTurnCueId = isMyTurn && !draftFinished ? `${generation}:${pickNo}` : null;
  useTurnAttention(Boolean(myTurnCueId), '내 지명 차례');
  useEffect(() => {
    if (!myTurnCueId) {
      prevTurnCueRef.current = null;
      return;
    }
    if (prevTurnCueRef.current === myTurnCueId) return;

    const msg =
      iAmSpinner && !rollRef.current && pickNo % Math.max(1, order.length) === 0
        ? '내 차례 · 룰렛을 돌리세요'
        : '내 차례 · 선수를 지명하세요';

    const tStart = window.setTimeout(() => {
      prevTurnCueRef.current = myTurnCueId;
      setActiveTabPlayerId(playerId);
      setTurnToast(msg);
      setTurnPulse(true);
    }, 0);
    if (turnSoundOn) {
      playSoftTurnChime();
    }
    try {
      navigator.vibrate?.(40);
    } catch {
      // Ignore vibration API errors
    }
    const tPulse = window.setTimeout(() => setTurnPulse(false), 2200);
    const tToast = window.setTimeout(() => setTurnToast(null), 2600);
    return () => {
      window.clearTimeout(tStart);
      window.clearTimeout(tPulse);
      window.clearTimeout(tToast);
    };
  }, [myTurnCueId, iAmSpinner, pickNo, order.length, playerId, turnSoundOn]);

  // Subtle browser tab title cue while waiting in another tab
  useEffect(() => {
    if (!isMyTurn || draftFinished) return;
    const originalTitle = document.title;
    if (!originalTitle.startsWith('[내 차례]')) {
      document.title = `[내 차례] ${originalTitle}`;
    }
    return () => {
      document.title = originalTitle;
    };
  }, [isMyTurn, draftFinished]);

  const formation: FormationId = myPayload?.formation ?? '4-3-3';
  const tactic: TacticId = myPayload?.tactic ?? 'possession';
  const managerTraitId: ManagerTraitId = myPayload?.managerTraitId ?? 'big_game_hunter';

  const board = useMemo(
    () => buildBoard(picks, playerId, overrides),
    [picks, playerId, overrides],
  );
  const takenIds = useMemo(() => collectTakenIds(picks), [picks]);

  const nicknameByPlayerId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of players) map[p.player_id] = p.nickname;
    return map;
  }, [players]);

  const takenByPlayerId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of picks) {
      map[row.player_ref] = nicknameByPlayerId[row.picker_id] ?? '선택됨';
    }
    return map;
  }, [picks, nicknameByPlayerId]);


  const autoKey = `draft-auto:${generation}`;
  const iAgreedAuto = ackKeys.includes(autoKey);
  const allAuto =
    players.length > 0 && players.every((p) => p.activity?.ackKeys?.includes(autoKey));

  const autoMayOverspend = mayAutoDraftOverspend(board.starters, board.bench);
  const handleAgreeAuto = () => {
    if (autoMayOverspend && !confirmingAuto) {
      setConfirmingAuto(true);
      return;
    }
    setConfirmingAuto(false);
    onAck(autoKey);
  };

  // Allow planning/previewing on my pitch even during opponents' turns; automatically clear if taken
  const activePreview =
    roll && previewCandidate && !takenIds.has(previewCandidate.id)
      ? previewCandidate
      : null;
  const previewSlot = useMemo(
    () =>
      activePreview
        ? chooseSlotForPlayer(formation, board.starters, board.bench, activePreview)
        : null,
    [activePreview, formation, board],
  );

  const myNextOpenSlot = useMemo(
    () => findNextOpenDraftSlot(formation, board.starters, board.bench),
    [formation, board],
  );
  const spinnerNextOpenSlot = useMemo(() => {
    if (!spinnerRow || spinnerRow.player_id === playerId) return myNextOpenSlot;
    const spFormation: FormationId = spinnerRow.league_payload?.formation ?? '4-3-3';
    const spBoard = rebuildSquadFromPicks(picks, spinnerRow.player_id);
    return findNextOpenDraftSlot(spFormation, spBoard.starters, spBoard.bench);
  }, [spinnerRow, playerId, myNextOpenSlot, picks]);
  const pickerNextOpenSlot = useMemo(() => {
    if (!currentPickerId || currentPickerId === playerId) return myNextOpenSlot;
    const pickerRow = players.find((p) => p.player_id === currentPickerId);
    const pkFormation: FormationId = pickerRow?.league_payload?.formation ?? '4-3-3';
    const pkBoard = rebuildSquadFromPicks(picks, currentPickerId);
    return findNextOpenDraftSlot(pkFormation, pkBoard.starters, pkBoard.bench);
  }, [currentPickerId, playerId, myNextOpenSlot, players, picks]);
  const rouletteTargetDisplay = useMemo(
    () =>
      resolveMpRouletteTargetDisplay({
        previewSlot,
        roll,
        myNextOpenSlot,
        spinnerNextOpenSlot,
        iAmSpinner,
        pickerNextOpenSlot,
        iAmPicker: isMyTurn,
      }),
    [previewSlot, roll, myNextOpenSlot, spinnerNextOpenSlot, iAmSpinner, pickerNextOpenSlot, isMyTurn],
  );

  const handleSelectPreview = useCallback(
    (candidate: Player | null) => {
      setPreviewCandidate(candidate);
      if (candidate) {
        setActiveTabPlayerId(playerId);
      }
    },
    [playerId],
  );

  const doSpin = useCallback((): MpDraftRoll | null => {
    if (!iAmSpinner || roll) return roll;
    const slot = findNextOpenDraftSlot(formation, board.starters, board.bench);
    const next: MpDraftRoll = {
      generation,
      round,
      subPosition: slot?.subPosition ?? 'CM',
      label: slot?.label ?? '',
      reels: spinSharedRoll({
        formation,
        starters: board.starters,
        bench: board.bench,
        takenIds,
        allowedLeagueIds: draftPool,
        playerCount: order.length,
      }),
    };
    setLocalRoll(next);
    setPreviewCandidate(null);
    onSetRoll(next);
    return next;
  }, [
    iAmSpinner,
    roll,
    formation,
    board,
    generation,
    round,
    takenIds,
    draftPool,
    order.length,
    onSetRoll,
  ]);

  const submitPick = useCallback(
    async (player: Player, auto: boolean) => {
      if (!draft || draftFinished || !isMyTurn || submittingRef.current) return;
      if (takenIds.has(player.id)) return;
      const turnKey = `${generation}:${pickNo}`;
      if (submittedTurnKeyRef.current === turnKey) return;
      const slot = chooseSlotForPlayer(formation, board.starters, board.bench, player);
      if (!slot) return;
      submittingRef.current = true;
      submittedTurnKeyRef.current = turnKey;
      setSubmitting(true);
      setPickNotice(null);
      try {
        const res = await insertLeaguePick({
          roomId: room.id,
          draftGeneration: generation,
          pickNo,
          pickerId: playerId,
          pick: { player, area: slot.area, index: slot.index, auto },
        });
        if (res.outcome === 'ok') {
          broadcastLeagueEvent(room.id, {
            type: 'player_signal',
            playerId,
            reason: 'pick',
          });
        } else if (res.outcome === 'error' || res.outcome === 'conflict') {
          submittedTurnKeyRef.current = null;
          // v12.91 a pick that did not go through used to vanish without a word
          setPickNotice(res.error ?? '지명이 겹쳤습니다. 다시 골라 주세요.');
        }
        setPreviewCandidate(null);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [
      draft,
      draftFinished,
      isMyTurn,
      takenIds,
      formation,
      board,
      room.id,
      generation,
      pickNo,
      playerId,
    ],
  );

  const autoAct = useCallback(() => {
    if (!isMyTurn || draftFinished || submittingRef.current) return;
    const usedRoll = roll ?? doSpin();
    const pick = buildAutoPick({
      formation,
      starters: board.starters,
      bench: board.bench,
      takenIds,
      allowedLeagueIds: draftPool,
      shownCandidates: usedRoll ? rollCandidates(usedRoll.reels, takenIds) : [],
    });
    if (pick) void submitPick(pick.player, true);
  }, [isMyTurn, draftFinished, roll, doSpin, formation, board, takenIds, draftPool, submitPick]);

  const handleExpire = useCallback(
    (turnKey: string) => {
      if (turnKey === `${generation}:${pickNo}`) autoAct();
    },
    [generation, pickNo, autoAct],
  );

  // Everyone agreed to auto-draft: my turns resolve by themselves
  useEffect(() => {
    if (!allAuto || !isMyTurn || draftFinished) return;
    const key = `${generation}:${pickNo}`;
    if (autoActedRef.current === key) return;
    const t = window.setTimeout(() => {
      autoActedRef.current = key;
      autoAct();
    }, 350);
    return () => window.clearTimeout(t);
  }, [allAuto, isMyTurn, draftFinished, generation, pickNo, autoAct]);

  // Upload my final 11 + 5 once every pick is in
  useEffect(() => {
    if (!draftFinished || !draft || !myPayload) return;
    const cleanStarters = board.starters.filter((p): p is Player => p !== null);
    const cleanBench = board.bench.filter((p): p is Player => p !== null);
    if (cleanStarters.length !== 11 || cleanBench.length !== 5) return;
    const key = `${generation}:${cleanStarters.map((p) => p.id).join(',')}`;
    if (finalSavedRef.current === key) return;
    finalSavedRef.current = key;
    void onSavePayload({
      managerTraitId,
      formation,
      tactic,
      starters: cleanStarters,
      bench: cleanBench,
      setupReady: true,
      rev: (myPayload.rev ?? 0) + 1,
      by: 'player',
    });
  }, [
    draftFinished,
    draft,
    myPayload,
    board,
    generation,
    managerTraitId,
    formation,
    tactic,
    onSavePayload,
  ]);

  const previewStarters = useMemo(() => {
    if (!activePreview || !previewSlot || previewSlot.area !== 'starter') return board.starters;
    const copy = [...board.starters];
    copy[previewSlot.index] = activePreview;
    return copy;
  }, [activePreview, previewSlot, board.starters]);
  const previewBench = useMemo(() => {
    if (!activePreview || !previewSlot || previewSlot.area !== 'bench') return board.bench;
    const copy = [...board.bench];
    copy[previewSlot.index] = activePreview;
    return copy;
  }, [activePreview, previewSlot, board.bench]);

  const baseChemistry = useMemo(
    () => calculateChemistry(formation, board.starters, tactic, managerTraitId),
    [formation, board.starters, tactic, managerTraitId],
  );
  const displayChemistry = useMemo(
    () => calculateChemistry(formation, previewStarters, tactic, managerTraitId),
    [formation, previewStarters, tactic, managerTraitId],
  );
  const previewSlotSynergy =
    activePreview && previewSlot?.area === 'starter'
      ? displayChemistry.slotSynergies[previewSlot.index] ?? null
      : null;
  const previewChemDelta =
    activePreview && previewSlot?.area === 'starter'
      ? displayChemistry.total - baseChemistry.total
      : 0;

  // Match solo DraftScreen [🔗 N선] expected link badge per roulette candidate
  const expectedLinksByPlayerId = useMemo(() => {
    const out: Record<string, number> = {};
    if (!roll || roll.reels.length === 0) return out;
    const cfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
    for (const reel of roll.reels) {
      for (const cand of reel.candidates) {
        if (takenIds.has(cand.id)) continue;
        const slot = chooseSlotForPlayer(formation, board.starters, board.bench, cand);
        if (!slot || slot.area !== 'starter') continue;
        let sum = 0;
        for (const [fromIdx, toIdx] of cfg.links) {
          const otherIdx =
            fromIdx === slot.index ? toIdx : toIdx === slot.index ? fromIdx : -1;
          if (otherIdx === -1) continue;
          const neighbor = board.starters[otherIdx];
          if (neighbor) {
            sum += evaluatePairLink(cand, neighbor, tactic, managerTraitId).score;
          }
        }
        if (sum > 0) out[cand.id] = sum;
      }
    }
    return out;
  }, [roll, formation, board, takenIds, tactic, managerTraitId]);

  const myPickCount = useMemo(
    () => picks.filter((x) => x.picker_id === playerId).length,
    [picks, playerId],
  );

  const handleQuickLineup = useCallback(() => {
    if (draftFinished || submittingRef.current || myPickCount < 2) return;
    const nextOverrides = buildQuickLineupOverrides({
      formation,
      starters: board.starters,
      bench: board.bench,
      tactic,
      managerTraitId,
    });
    setSelectedSlot(null);
    setOverrides(nextOverrides);
  }, [draftFinished, myPickCount, formation, board, tactic, managerTraitId]);

  const handleSwap = (from: SlotRef, to: SlotRef) => {
    if (from.area === to.area && from.index === to.index) return;
    const at = (slot: SlotRef) =>
      slot.area === 'starter' ? board.starters[slot.index] : board.bench[slot.index];
    const pA = at(from);
    const pB = at(to);
    setOverrides((prev) => {
      const next = { ...prev };
      if (pA) next[pA.id] = to;
      if (pB) next[pB.id] = from;
      return next;
    });
  };

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    const clicked = area === 'starter' ? board.starters[index] : board.bench[index];
    if (!selectedSlot) {
      if (clicked) setSelectedSlot({ area, index });
      return;
    }
    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }
    handleSwap(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  // Order tabs with "내 팀" first, followed by other participants in draft order
  const orderedPlayers = useMemo(() => {
    const byId = new Map(players.map((p) => [p.player_id, p]));
    const inOrder = order
      .map((id) => byId.get(id))
      .filter((p): p is MpRoomPlayerRow => Boolean(p));
    const mine = inOrder.find((p) => p.player_id === playerId);
    const others = inOrder.filter((p) => p.player_id !== playerId);
    return mine ? [mine, ...others] : inOrder;
  }, [order, players, playerId]);

  const participantViews = useMemo(() => {
    return orderedPlayers.map((p) => {
      const isMe = p.player_id === playerId;
      const pFormation: FormationId = p.league_payload?.formation ?? '4-3-3';
      const pTactic: TacticId = p.league_payload?.tactic ?? 'possession';
      const pTrait: ManagerTraitId = p.league_payload?.managerTraitId ?? 'big_game_hunter';
      const squad = isMe
        ? { starters: previewStarters, bench: previewBench }
        : rebuildSquadFromPicks(picks, p.player_id);
      const chemistry = isMe
        ? displayChemistry
        : calculateChemistry(pFormation, squad.starters, pTactic, pTrait);
      const ratings = calculateTeamRatings(
        pFormation,
        squad.starters.filter((x): x is Player => x !== null),
        chemistry.total,
        pTrait,
        chemistry.slotSynergies,
        pTactic,
      );
      const pickCount = picks.filter((x) => x.picker_id === p.player_id).length;
      return {
        row: p,
        isMe,
        formation: pFormation,
        tactic: pTactic,
        traitId: pTrait,
        starters: squad.starters,
        bench: squad.bench,
        chemistry,
        ratings,
        pickCount,
      };
    });
  }, [orderedPlayers, playerId, previewStarters, previewBench, picks, displayChemistry]);

  const activeView =
    participantViews.find((v) => v.row.player_id === activeTabPlayerId) ??
    participantViews[0] ??
    null;

  const currentPicker = players.find((p) => p.player_id === currentPickerId) ?? null;
  // Who has dropped out (known only once my own presence has arrived)
  const isOffline = (id: string) =>
    onlinePlayerIds.includes(playerId) && !onlinePlayerIds.includes(id);
  const hostOffline = isOffline(room.host_player_id);
  const waitingLabel = draftFinished
    ? '드래프트 완료'
    : currentPicker && isOffline(currentPicker.player_id)
      ? hostOffline
        ? '방장 연결을 기다리는 중'
        : `${currentPicker.nickname} 연결 끊김 · 곧 저절로 지명`
      : !roll
        ? `${spinnerRow?.nickname ?? '첫 순번'} 룰렛 돌리는 중`
        : `${currentPicker?.nickname ?? '상대'} 지명 중`;

  return (
    <div className="mx-auto max-w-6xl px-2.5 py-2 sm:px-4 sm:py-3 space-y-2.5">
      {/* Non-blocking subtle turn cue pill (never intercepts clicks or covers controls) */}
      {turnToast && isMyTurn && !draftFinished && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed top-3 left-1/2 z-40 -translate-x-1/2 animate-fade-in"
        >
          <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/55 bg-canvas px-3.5 py-1.5 text-xs font-extrabold text-emerald-200 shadow-lg">
            <Bell className="w-3.5 h-3.5 text-emerald-300" />
            <span>{turnToast}</span>
          </div>
        </div>
      )}

      {/* Compact Top Bar */}
      <div className="rounded-lg border border-line bg-panel px-3 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="hud-title hud-title--sky text-sm whitespace-nowrap">
              순환 드래프트
            </span>
            <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums">#{room.code}</span>
            <span className="text-xs font-bold text-white tabular-nums">
              {Math.min(round + 1, 16)}/16R · {Math.min(pickNo, totalPicks)}/{totalPicks}
            </span>
            <ManagerFitBadge
              traitId={managerTraitId}
              starters={previewStarters}
              baselineStarters={activePreview ? board.starters : null}
              tactic={tactic}
              formation={formation}
              variant="pill"
              align="left"
            />
            {MANAGER_TRAITS[managerTraitId] && (
              <InfoHelpButton
                title={`${meRow?.nickname ?? '감독'} · ${MANAGER_TRAITS[managerTraitId].name}`}
                label="감독 팁"
                size="xs"
                align="left"
                guideTab="squad"
                guideSection="guide-squad-managers"
              >
                <p className="text-[11px] leading-relaxed text-slate-300 mb-2 break-keep">
                  {MANAGER_TRAITS[managerTraitId].draftGuideTip}
                </p>
                <div className="flex flex-wrap gap-1">
                  {MANAGER_TRAITS[managerTraitId].synergyPlaystyles.map((ps) => (
                    <span
                      key={ps}
                      className="hud-chip border-amber-400/35 bg-amber-500/12 text-amber-200"
                    >
                      {PLAYSTYLES[ps]?.shortName ?? ps}
                    </span>
                  ))}
                  {managerTraitId === 'galactico_manager' && (
                    <span className="hud-chip border-cyan-400/40 bg-cyan-500/12 text-cyan-200">
                      OVR {GALACTICO_MIN_OVR}+ · 클래식
                    </span>
                  )}
                  {managerTraitId === 'total_football' && (
                    <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200">
                      포지션 3개 이상
                    </span>
                  )}
                </div>
              </InfoHelpButton>
            )}
            <InfoHelpButton
              title="각성 조건 (한 시즌 0~3명)"
              label="각성"
              size="xs"
              align="left"
              guideTab="squad"
              guideSection="guide-squad-awakening"
              items={[
                `현역 선수만 각성합니다. OVR ${FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR} 이하 선수가 잘 되고, 한 번 되면 +${AWAKENING_MIN_GAIN}~+${AWAKENING_MAX_GAIN} 오른 채로 남습니다.`,
                `주포지션에 세우고 인접 시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선+, 감독 궁합까지 맞으면 빨리 자랍니다. 사기와 체력도 챙기세요.`,
                '후보를 누르면 그 자리에 세웠을 때의 연결선과 육성 배지가 보입니다.',
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!draftFinished && draft && (
              <div className="flex items-center gap-1.5">
                <span
                  className={`max-w-[11rem] truncate rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                    isMyTurn
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-line-strong text-slate-300'
                  }`}
                >
                  {isMyTurn ? '내 차례' : `${currentPicker?.nickname ?? '상대'} 차례`}
                </span>
                <TurnTimer
                  turnKey={`${generation}:${pickNo}`}
                  turnSec={draft.turnSec}
                  onExpire={handleExpire}
                />
              </div>
            )}
            {draftFinished && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {hostOffline ? '방장 연결을 기다리는 중' : '시즌을 준비하는 중'}
              </span>
            )}
            {!draftFinished && (
              <button
                type="button"
                onClick={toggleTurnSound}
                title={turnSoundOn ? '내 차례 알림음 끄기' : '내 차례 알림음 켜기'}
                aria-label={turnSoundOn ? '내 차례 알림음 끄기' : '내 차례 알림음 켜기'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer ${
                  turnSoundOn
                    ? 'border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/10'
                    : 'border-line text-slate-500 hover:text-slate-300'
                }`}
              >
                {turnSoundOn ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            {!draftFinished && (
              <button
                id="mpl-auto-draft-btn"
                type="button"
                disabled={iAgreedAuto}
                title="모두 누르면 남은 지명을 예산 안에서 저절로 끝냅니다"
                onClick={handleAgreeAuto}
                className={`min-h-9 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-bold tabular-nums transition-colors duration-150 ${
                  iAgreedAuto
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                    : 'border-line-strong text-slate-200 hover:bg-hover cursor-pointer'
                }`}
              >
                <FastForward className="w-3 h-3" />
                자동{' '}
                {players.filter((p) => p.activity?.ackKeys?.includes(autoKey)).length}/
                {players.length}
              </button>
            )}
            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-9 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-400 transition-colors duration-150 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              나가기
            </button>
          </div>
        </div>

        {confirmingAuto && !iAgreedAuto && !draftFinished && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
            <span className="break-keep">
              자금이 모자라 자동으로 뽑으면 예산을 넘길 수 있습니다.
            </span>
            <span className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmingAuto(false)}
                className="btn-ghost min-h-9 px-3 py-1 text-[11px]"
              >
                직접 뽑기
              </button>
              <button
                type="button"
                onClick={handleAgreeAuto}
                className="btn-ghost min-h-9 border-amber-400/50 px-3 py-1 text-[11px] text-amber-200"
              >
                자동으로 뽑기
              </button>
            </span>
          </div>
        )}

        {/* Compact Rotating Round Order & Roulette Track */}
        {!draftFinished && currentRoundOrder.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line pt-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-bold text-slate-500 mr-0.5">
                {round + 1}R 순서
              </span>
              {currentRoundOrder.map((pid, idx) => {
                const nick = nicknameByPlayerId[pid] ?? '참가자';
                const isActive = pid === currentPickerId;
                const isSpinner = idx === 0;
                const doneInRound = idx < pickNo % Math.max(1, currentRoundOrder.length);
                return (
                  <span key={pid} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-slate-600">→</span>}
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold ${
                        isActive
                          ? 'border border-emerald-400/55 bg-emerald-500/18 text-emerald-200'
                          : doneInRound
                            ? 'text-slate-600 line-through'
                            : 'bg-slate-400/7 text-slate-300'
                      }`}
                    >
                      {isSpinner && (
                        <span className="rounded bg-amber-500/20 px-1 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                          룰렛
                        </span>
                      )}
                      <span>{nick}</span>
                      {pid === playerId && (
                        <span className="text-[10px] font-black text-emerald-400 whitespace-nowrap">내 팀</span>
                      )}
                    </span>
                  </span>
                );
              })}
            </div>
            {nextRoundSpinnerId && (
              <span className="text-[10px] font-semibold text-slate-400">
                다음 {round + 2}R 룰렛:{' '}
                <strong className="text-slate-200">
                  {nicknameByPlayerId[nextRoundSpinnerId] ?? '-'}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      <DraftBudgetBar
        players={[...board.starters, ...board.bench]}
        previewPlayer={activePreview}
        multiplayer
        compact
      />

      {/* Main 2-Column Layout: [Left: Player Tabs + Single Original Pitch] | [Right: Compact Candidate Pool] */}
      <div className="grid grid-cols-1 gap-2.5 sm:gap-3.5 lg:grid-cols-12 items-start">
        {/* Right/Top on mobile: Compact Shared Roulette & Candidate Pool (7 cols) */}
        <div className="lg:col-span-7 order-1 lg:order-2">
          <div
            className={`rounded-lg border bg-panel p-2 sm:p-2.5 space-y-2 transition-shadow duration-300 ${
              turnPulse
                ? 'border-emerald-400/80 ring-2 ring-emerald-400/45'
                : isMyTurn
                  ? 'border-emerald-500/45'
                  : 'border-line'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs px-0.5">
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap ${
                    isMyTurn
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-400/10 text-slate-300'
                  }`}
                >
                  {Math.min(round + 1, 16)}라운드
                </span>
                {!draftFinished && (roll?.label || rouletteTargetDisplay.label) && (
                  <span className="text-[11px] font-bold text-slate-300">
                    {roll?.label ?? rouletteTargetDisplay.label} 룰렛
                  </span>
                )}
                {allAuto && !draftFinished && (
                  <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                    · 자동 진행 중
                  </span>
                )}
              </div>
              {!isMyTurn && !draftFinished && (
                <span className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  {waitingLabel}
                </span>
              )}
              {draftFinished && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                  <Check className="w-3 h-3" />
                  16명을 모두 뽑았습니다
                </span>
              )}
            </div>

            {pickNotice && !draftFinished && (
              <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3 py-1.5 text-[11px] font-bold text-rose-200 break-keep">
                {pickNotice}
              </div>
            )}
            {!draftFinished && (
              <RouletteReelsView
              key={`${generation}:${round}`}
              hasSpun={Boolean(roll)}
              reels={roll?.reels ?? []}
              reelCount={rouletteClubCount}
              legendRatePercent={Number((DEFAULT_ROULETTE_LEGEND_RATE * 100).toFixed(1))}
              targetSubPosition={rouletteTargetDisplay.subPosition}
              managerTraitId={managerTraitId}
              allowedLeagueIds={draftPool}
              previewCandidate={activePreview}
              onSelectPreviewCandidate={handleSelectPreview}
              previewSlotSynergy={previewSlotSynergy}
              previewTargetSubPosition={previewSlot?.subPosition ?? null}
              previewSlotArea={previewSlot?.area ?? null}
              previewChemDelta={previewChemDelta}
              expectedLinksByPlayerId={expectedLinksByPlayerId}
              canPick={isMyTurn && !draftFinished && !submitting}
              canSpin={isMyTurn && iAmSpinner && !draftFinished}
              waitingStatusLabel={waitingLabel}
              takenByPlayerId={takenByPlayerId}
              onSpin={() => {
                doSpin();
              }}
              onPickPlayer={(player) => void submitPick(player, false)}
              pickActionLabel={previewSlot?.label ?? '영입'}
            />
            )}
          </div>
        </div>

        {/* Left/Bottom on mobile: Top Participant Switch Tabs + Single Original PitchBoard (5 cols) */}
        <div className="lg:col-span-5 order-2 lg:order-1 space-y-2">
          {/* Top Participant Switch Tabs */}
          <div
            role="tablist"
            aria-label="감독별 포메이션"
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${Math.min(Math.max(participantViews.length, 2), 4)}, minmax(0, 1fr))`,
            }}
          >
            {participantViews.map((pv) => {
              const isSelected = activeView?.row.player_id === pv.row.player_id;
              const onClock = pv.row.player_id === currentPickerId;
              const online = onlinePlayerIds.includes(pv.row.player_id);

              return (
                <button
                  key={pv.row.player_id}
                  role="tab"
                  aria-selected={isSelected}
                  type="button"
                  onClick={() => setActiveTabPlayerId(pv.row.player_id)}
                  className={`min-h-9 flex flex-col gap-0.5 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer min-w-0 touch-manipulation ${
                    isSelected
                      ? pv.isMe
                        ? 'border-emerald-400/70 bg-emerald-500/10'
                        : 'border-sky-400/60 bg-sky-500/10'
                      : onClock
                        ? 'border-amber-400/55 bg-amber-500/[0.06] hover:bg-hover'
                        : 'border-line bg-panel hover:bg-hover'
                  }`}
                >
                  <div className="flex items-center gap-1 min-w-0">
                    <PixelManagerAvatar
                      avatar={pv.row.avatar_json}
                      clubPrimaryColor={pv.row.club_profile.primaryColor}
                      clubSecondaryColor={pv.row.club_profile.secondaryColor}
                      size={16}
                    />
                    <span
                      className={`text-[11px] font-extrabold leading-tight ${
                        pv.isMe ? 'shrink-0 whitespace-nowrap text-emerald-300' : 'truncate'
                      } ${!pv.isMe ? (isSelected ? 'text-white' : 'text-slate-300') : ''}`}
                    >
                      {pv.isMe ? '내 팀' : pv.row.nickname}
                    </span>
                    {onClock && (
                      <span
                        className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${
                          pv.isMe ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-0.5">
                      {pv.pickCount}/16
                      {!online && <WifiOff className="h-3 w-3 text-amber-300" aria-label="연결 끊김" />}
                    </span>
                    <span className={pv.isMe ? 'text-emerald-300/90' : 'text-sky-300/85'}>
                      케미 {pv.chemistry.total}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Single Original Formation PitchBoard */}
          {activeView && (
            <div className="rounded-lg border border-line bg-panel p-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="truncate font-extrabold text-white">
                    {activeView.row.nickname}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">
                    {MANAGER_TRAITS[activeView.traitId]?.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5 tabular-nums">
                  {activeView.isMe && selectedSlot && (
                    <button
                      type="button"
                      onClick={() => setSelectedSlot(null)}
                      className="min-h-9 btn-ghost rounded-md px-2 py-1 text-[11px] border-amber-400/40 text-amber-200 hover:bg-amber-500/10"
                    >
                      선택 취소
                    </button>
                  )}
                  {activeView.isMe && !draftFinished && (
                    <button
                      id="mpl-quick-lineup-btn"
                      type="button"
                      disabled={submitting || myPickCount < 2}
                      onClick={handleQuickLineup}
                      title={
                        myPickCount < 2
                          ? '2명 이상 뽑은 뒤에 누르세요'
                          : '지금 뽑은 선수로 가장 강한 선발을 짭니다'
                      }
                      className={`min-h-9 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition-colors duration-150 whitespace-nowrap touch-manipulation ${
                        submitting || myPickCount < 2
                          ? 'border-line text-slate-600 cursor-not-allowed'
                          : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 cursor-pointer'
                      }`}
                    >
                      <Wand2 className="w-3 h-3" />
                      빠른 선발
                    </button>
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400 whitespace-nowrap">
                    A {activeView.ratings.effectiveAtt} / M {activeView.ratings.effectiveMid} / D{' '}
                    {activeView.ratings.effectiveDef}
                  </span>
                </div>
              </div>

              <PitchBoard
                formation={activeView.formation}
                starters={activeView.starters}
                bench={activeView.bench}
                chemistry={activeView.chemistry}
                managerTraitId={activeView.traitId}
                tactic={activeView.tactic}
                baselineStarters={
                  activeView.isMe && activePreview ? board.starters : null
                }
                conditionByPlayerId={{}}
                isolateFromGameContext
                activeSlot={
                  activeView.isMe && previewSlot
                    ? { area: previewSlot.area, index: previewSlot.index }
                    : null
                }
                previewSlot={
                  activeView.isMe && previewSlot
                    ? { area: previewSlot.area, index: previewSlot.index }
                    : null
                }
                selectedSlot={activeView.isMe ? selectedSlot : null}
                onSlotClick={
                  activeView.isMe
                    ? handleSlotClick
                    : (area, slotIdx) => {
                        const target =
                          area === 'starter'
                            ? activeView.starters[slotIdx]
                            : activeView.bench[slotIdx];
                        if (target) setInspected({ player: target });
                      }
                }
                onSlotSwap={activeView.isMe ? handleSwap : undefined}
                onInspectPlayer={(player, slotSubPosition) =>
                  setInspected({ player, slotSubPosition })
                }
                showBench
                draftBenchHints={!draftFinished}
                showChemBreakdown={activeView.isMe}
                showChemLegend
                compact
              />
            </div>
          )}
        </div>
      </div>

      {/* Mobile Sticky Confirm Bar when previewing on my turn */}
      {activePreview && isMyTurn && !draftFinished && (
        <div className="lg:hidden sticky bottom-2 z-30 flex items-center justify-between gap-2 rounded-lg border border-emerald-400/60 bg-raised px-3 py-2 shadow-2xl">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-xs font-extrabold text-white">
              {activePreview.name}
            </span>
            <span className="font-mono text-[11px] font-bold tabular-nums text-amber-300 shrink-0">
              {activePreview.ovr}
            </span>
            {previewChemDelta !== 0 && (
              <span
                className={`font-mono text-[10px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                  previewChemDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                케미 {previewChemDelta > 0 ? `+${previewChemDelta}` : previewChemDelta}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectPreview(null)}
              className="btn-ghost px-3 py-2 text-[11px] touch-manipulation"
            >
              취소
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitPick(activePreview, false)}
              className="btn-primary px-3.5 py-2 text-xs touch-manipulation"
            >
              {previewSlot?.label ?? '영입'} 확정
            </button>
          </div>
        </div>
      )}

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          slotSubPosition={inspected.slotSubPosition}
          slotSynergy={
            activeView
              ? Object.values(activeView.chemistry.slotSynergies).find(
                  (s) => s.playerId === inspected.player.id,
                ) ?? null
              : null
          }
          managerTraitId={activeView?.traitId ?? managerTraitId}
          ignoreSeasonCondition
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
