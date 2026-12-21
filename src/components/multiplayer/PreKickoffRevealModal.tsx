import {
  Check,
  Crown,
  Diamond,
  Loader2,
  LogOut,
  Play,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import {
  evaluateManagerTeamEffect,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import {
  calculateChemistry,
  calculateTeamRatings,
} from '../../engine/chemistryEngine';
import { evaluateManMarkSuitability } from '../../engine/matchEngine';
import { evaluatePositionFit } from '../../engine/positionEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  evaluateTeamTacticalProfile,
  evaluateUnifiedTacticalMatchup,
} from '../../engine/unifiedTacticsEngine';
import type {
  ChemistryLineType,
  ChemistryResult,
  FormationId,
  ManagerTraitId,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type {
  LiveTempoMode,
  LiveTouchlineDirectives,
} from '../../types/league';
import type {
  MpRoomPlayerRow,
  MpTacticSubmission,
} from '../../types/multiplayer';
import { getCardTier } from '../../types/player';
import type { Player, SubPosition } from '../../types/player';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { UnifiedTacticsStrip } from '../common/UnifiedTacticsStrip';
import { LIVE_FOCUS_UI, LiveFocusGlyph } from '../tactics/LiveFocusGlyph';
import { MpTempoLabel } from './MpOpeningOrdersRow';

function shortFormationLabel(id: FormationId): string {
  if (id === '4-4-2-diamond') return '4-4-2◇';
  if (id === '3-5-2-dm') return '3-5-2 DM';
  return id;
}

const SYNERGY_LINE_COLORS: Record<
  ChemistryLineType,
  { stroke: string; glow: string }
> = {
  club: {
    stroke: '#10b981',
    glow: 'rgba(16, 185, 129, 0.55)',
  },
  nation: {
    stroke: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
  },
  style: {
    stroke: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.55)',
  },
  elite: {
    stroke: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.52)',
  },
};

const SUFFIX_KEEP_FIRST = new Set([
  '주니오르',
  '주니어',
  '필류',
  '네투',
  '시니어',
]);

function shortPlayerName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 7) return trimmed;
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (SUFFIX_KEEP_FIRST.has(last)) return parts[0];
    if (last.length >= 2 && last.length <= 8) return last;
  }
  return trimmed;
}

function RevealFormationPitch({
  formation,
  starters,
  chemistry,
  managerTraitId,
  onInspectPlayer,
}: {
  formation: FormationId;
  starters: Player[];
  chemistry: ChemistryResult;
  managerTraitId: ManagerTraitId;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
}) {
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null);
  const config = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];

  return (
    <div
      onPointerLeave={() => setFocusedIdx(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setFocusedIdx(null);
        }
      }}
      className="pitch-surface relative aspect-[4/3.95] w-full overflow-hidden rounded-lg border border-line"
    >
      {/* Pitch SVG Markings + 4-Color Parallel Synergy Lines */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <rect
          x="4"
          y="4"
          width="92"
          height="92"
          rx="1.5"
          fill="none"
          stroke="rgba(255,255,255,0.11)"
          strokeWidth="0.5"
        />
        <line
          x1="4"
          y1="50"
          x2="96"
          y2="50"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="0.42"
        />
        <circle
          cx="50"
          cy="50"
          r="10.5"
          fill="none"
          stroke="rgba(255,255,255,0.10)"
          strokeWidth="0.42"
        />
        <rect
          x="24"
          y="4"
          width="52"
          height="14"
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="0.42"
        />
        <rect
          x="24"
          y="82"
          width="52"
          height="14"
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="0.42"
        />

        {chemistry.links.map((link) => {
          const fromSlot = config.slots[link.fromIndex];
          const toSlot = config.slots[link.toIndex];
          if (!fromSlot || !toSlot) return null;

          const isLinkFocused =
            focusedIdx !== null &&
            (link.fromIndex === focusedIdx || link.toIndex === focusedIdx);
          const hasAnyFocus = focusedIdx !== null;
          const activeLines = link.activeLines;

          if (activeLines.length === 0) {
            return (
              <line
                key={`${link.fromIndex}-${link.toIndex}-none`}
                x1={fromSlot.x}
                y1={fromSlot.y}
                x2={toSlot.x}
                y2={toSlot.y}
                stroke="rgba(148, 163, 184, 0.16)"
                strokeOpacity={
                  hasAnyFocus ? (isLinkFocused ? 0.35 : 0.08) : 0.16
                }
                strokeWidth="0.45"
                strokeDasharray="2 3"
                strokeLinecap="round"
              />
            );
          }

          const dx = toSlot.x - fromSlot.x;
          const dy = toSlot.y - fromSlot.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const spacing =
            activeLines.length >= 4
              ? 0.8
              : activeLines.length === 3
                ? 1.0
                : 1.12;
          const centerOffset = ((activeLines.length - 1) * spacing) / 2;
          const baseWidth =
            activeLines.length >= 4
              ? 0.6
              : activeLines.length === 3
                ? 0.7
                : 0.82;
          const strokeWidth = isLinkFocused ? baseWidth * 1.3 : baseWidth;
          const lineOpacity = hasAnyFocus ? (isLinkFocused ? 1 : 0.3) : 0.9;

          return (
            <g key={`${link.fromIndex}-${link.toIndex}-active`}>
              {activeLines.map((lineType, idx) => {
                const offset = idx * spacing - centerOffset;
                const ox = nx * offset;
                const oy = ny * offset;
                const style = SYNERGY_LINE_COLORS[lineType];
                return (
                  <g key={`${link.fromIndex}-${link.toIndex}-${lineType}`}>
                    {isLinkFocused && (
                      <line
                        x1={fromSlot.x + ox}
                        y1={fromSlot.y + oy}
                        x2={toSlot.x + ox}
                        y2={toSlot.y + oy}
                        stroke={style.glow}
                        strokeOpacity={0.5}
                        strokeWidth={strokeWidth * 1.8}
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={fromSlot.x + ox}
                      y1={fromSlot.y + oy}
                      x2={toSlot.x + ox}
                      y2={toSlot.y + oy}
                      stroke={style.stroke}
                      strokeOpacity={lineOpacity}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* 11 Starter Pitch Nodes */}
      {config.slots.map((slot) => {
        const player = starters[slot.index] ?? null;
        const tier = player ? getCardTier(player) : null;
        const isLegend = tier === 'legend';
        const isSuperstar = tier === 'superstar';
        const isWorldclass = tier === 'worldclass';

        const fit = player
          ? evaluatePositionFit(player, slot.subPosition, managerTraitId)
          : null;
        const hasPenalty = Boolean(fit && fit.penalty < 0);
        const slotSyn = player
          ? chemistry.slotSynergies?.[slot.index]
          : undefined;
        const synBonus = slotSyn?.totalBonus ?? 0;
        const neighborBonus = slotSyn?.neighborBonus ?? 0;
        const managerBonus = slotSyn?.managerBonus ?? 0;

        const penaltyTagCls =
          fit?.fit === 'secondary'
            ? 'border border-amber-400/45 bg-[#231a0d]/95 text-amber-200'
            : 'border border-rose-500/60 bg-[#2b1117]/95 text-rose-200';

        return (
          <div
            key={slot.index}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                setFocusedIdx(slot.index);
              }
            }}
            onPointerLeave={() =>
              setFocusedIdx((prev) => (prev === slot.index ? null : prev))
            }
            onClick={(e) => {
              e.stopPropagation();
              setFocusedIdx((prev) =>
                prev === slot.index ? null : slot.index,
              );
              if (player && onInspectPlayer) {
                onInspectPlayer(player, slot.subPosition);
              }
            }}
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            className="group absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center select-none cursor-pointer"
          >
            <div
              className={`relative flex flex-col items-center justify-center rounded-lg px-1.5 py-0.5 min-w-[50px] sm:min-w-[60px] max-w-[82px] text-center shadow-md transition-colors ${
                isLegend
                  ? 'bg-gradient-to-b from-amber-950/95 via-stone-900/95 to-amber-950/95 border border-amber-400/90'
                  : isSuperstar
                    ? 'bg-gradient-to-b from-cyan-950/95 via-panel/95 to-cyan-950/95 border border-cyan-400/85'
                    : isWorldclass
                      ? 'bg-gradient-to-b from-sky-950/90 via-raised/95 to-sky-950/90 border border-sky-400/65'
                      : 'bg-panel/95 border border-line-strong hover:border-slate-500/80'
              }`}
            >
              {isLegend ? (
                <Crown className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 text-amber-300 drop-shadow" />
              ) : isSuperstar ? (
                <Diamond className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 text-cyan-300 drop-shadow" />
              ) : null}

              {hasPenalty && fit && (
                <span
                  className={`absolute -top-2 -left-1.5 rounded px-1 text-[7.5px] font-bold leading-tight ${penaltyTagCls}`}
                >
                  {fit.penalty}
                </span>
              )}

              <div className="flex items-center justify-center gap-0.5 leading-none tabular-nums">
                <span
                  className={`font-display text-[10.5px] sm:text-xs font-bold ${
                    hasPenalty
                      ? fit?.fit === 'secondary'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                      : isLegend
                        ? 'text-amber-300'
                        : isSuperstar
                          ? 'text-cyan-200'
                          : isWorldclass
                            ? 'text-sky-200'
                            : 'text-slate-100'
                  }`}
                >
                  {fit ? fit.effectiveOvr : (player?.ovr ?? '-')}
                </span>
                {synBonus > 0 && (
                  <span
                    title={[
                      neighborBonus > 0
                        ? `연결 ${slotSyn?.lineCount ?? 0}선 (+${neighborBonus})`
                        : null,
                      managerBonus > 0 ? `감독 궁합 (+${managerBonus})` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    className="rounded bg-emerald-950/80 border border-emerald-500/25 px-0.5 py-px text-[7px] font-bold text-emerald-300/90 leading-none"
                  >
                    +{synBonus}
                  </span>
                )}
                {managerBonus > 0 && (
                  <span
                    title={`감독 궁합 (+${managerBonus})`}
                    className="text-[8px] font-bold text-amber-300 leading-none"
                  >
                    ★
                  </span>
                )}
                {player && (
                  <CountryFlagSvg
                    code={player.nationalityCode}
                    nationality={player.nationality}
                    size="xs"
                  />
                )}
              </div>

              <span className="mt-0.5 max-w-[72px] truncate text-[8.5px] sm:text-[9px] font-semibold text-slate-200 leading-tight">
                {player ? shortPlayerName(player.name) : slot.label}
              </span>
            </div>

            <span className="mt-0.5 rounded bg-canvas/85 px-1 py-px text-[7.5px] font-bold tracking-wider text-slate-400">
              {slot.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface PreKickoffRevealModalProps {
  roomCode: string;
  matchNumber: number;
  isHost: boolean;
  hostRow: MpRoomPlayerRow;
  guestRow: MpRoomPlayerRow;
  hostSub: MpTacticSubmission;
  guestSub: MpTacticSubmission;
  hostTraitId: ManagerTraitId;
  guestTraitId: ManagerTraitId;
  myTouchlineDirectives: LiveTouchlineDirectives;
  onChangeMyTouchlineDirectives: (next: LiveTouchlineDirectives) => void;
  busy: boolean;
  errorMsg: string | null;
  onToggleReady: (nextReady: boolean) => void;
  onHostKickoff: () => void;
  onInspectPlayer?: (player: Player, slotSubPosition?: SubPosition) => void;
  onLeave?: () => void;
}

export function PreKickoffRevealModal({
  roomCode,
  matchNumber,
  isHost,
  hostRow,
  guestRow,
  hostSub,
  guestSub,
  hostTraitId,
  guestTraitId,
  myTouchlineDirectives,
  onChangeMyTouchlineDirectives,
  busy,
  errorMsg,
  onToggleReady,
  onHostKickoff,
  onInspectPlayer,
  onLeave,
}: PreKickoffRevealModalProps) {
  const hostStats = useMemo(() => {
    const chem = calculateChemistry(
      hostSub.formation,
      hostSub.starters,
      hostSub.tactic,
      hostTraitId,
    );
    const ratings = calculateTeamRatings(
      hostSub.formation,
      hostSub.starters,
      chem.total,
      hostTraitId,
      chem.slotSynergies,
      hostSub.tactic,
    );
    const fit = evaluateTeamTacticalProfile({
      starters: hostSub.starters,
      formation: hostSub.formation,
      tactic: hostSub.tactic,
      managerTraitId: hostTraitId,
      managerOvr: 86,
      playerTactics: hostSub.playerTactics ?? null,
    }).tacticalFit;
    return { chem, ratings, fit };
  }, [hostSub, hostTraitId]);

  const guestStats = useMemo(() => {
    const chem = calculateChemistry(
      guestSub.formation,
      guestSub.starters,
      guestSub.tactic,
      guestTraitId,
    );
    const ratings = calculateTeamRatings(
      guestSub.formation,
      guestSub.starters,
      chem.total,
      guestTraitId,
      chem.slotSynergies,
      guestSub.tactic,
    );
    const fit = evaluateTeamTacticalProfile({
      starters: guestSub.starters,
      formation: guestSub.formation,
      tactic: guestSub.tactic,
      managerTraitId: guestTraitId,
      managerOvr: 86,
      playerTactics: guestSub.playerTactics ?? null,
    }).tacticalFit;
    return { chem, ratings, fit };
  }, [guestSub, guestTraitId]);

  const myMatchup = useMemo(() => {
    const mySub = isHost ? hostSub : guestSub;
    const oppSub = isHost ? guestSub : hostSub;
    const myTrait = isHost ? hostTraitId : guestTraitId;
    const oppTrait = isHost ? guestTraitId : hostTraitId;
    return evaluateUnifiedTacticalMatchup(
      {
        starters: mySub.starters,
        formation: mySub.formation,
        tactic: mySub.tactic,
        managerTraitId: myTrait,
        managerOvr: 86,
        playerTactics: mySub.playerTactics ?? null,
      },
      {
        starters: oppSub.starters,
        formation: oppSub.formation,
        tactic: oppSub.tactic,
        managerTraitId: oppTrait,
        managerOvr: 86,
        playerTactics: oppSub.playerTactics ?? null,
      },
    );
  }, [isHost, hostSub, guestSub, hostTraitId, guestTraitId]);

  const hostMgrEffect = useMemo(
    () =>
      evaluateManagerTeamEffect({
        traitId: hostTraitId,
        starters: hostSub.starters,
        tactic: hostSub.tactic,
        userAvgOvr: hostStats.ratings.ovr,
        oppAvgOvr: guestStats.ratings.ovr,
      }),
    [hostTraitId, hostSub.starters, hostSub.tactic, hostStats.ratings.ovr, guestStats.ratings.ovr],
  );

  const guestMgrEffect = useMemo(
    () =>
      evaluateManagerTeamEffect({
        traitId: guestTraitId,
        starters: guestSub.starters,
        tactic: guestSub.tactic,
        userAvgOvr: guestStats.ratings.ovr,
        oppAvgOvr: hostStats.ratings.ovr,
      }),
    [guestTraitId, guestSub.starters, guestSub.tactic, guestStats.ratings.ovr, hostStats.ratings.ovr],
  );

  const myRow = isHost ? hostRow : guestRow;
  const bothReady = Boolean(hostRow.is_ready && guestRow.is_ready);
  const mySub = isHost ? hostSub : guestSub;
  const oppSub = isHost ? guestSub : hostSub;
  const touchlineLocked = Boolean(myRow.is_ready || busy);

  const [manMarkPickerOpen, setManMarkPickerOpen] = useState(false);
  const [draftMarkTargetId, setDraftMarkTargetId] = useState<string>('');
  const [draftMarkMarkerId, setDraftMarkMarkerId] = useState<string>('');

  const markableOppCandidates = useMemo(
    () =>
      [...oppSub.starters]
        .filter((p) => p.position === 'FW' || p.position === 'MF')
        .sort((a, b) => b.ovr - a.ovr),
    [oppSub.starters],
  );
  const selectedDraftTarget =
    markableOppCandidates.find((p) => p.id === draftMarkTargetId) ??
    markableOppCandidates[0] ??
    null;
  const rankedMarkerCandidates = useMemo(
    () =>
      [...mySub.starters]
        .filter((p) => p.position !== 'GK')
        .map((player) => ({
          player,
          suit: evaluateManMarkSuitability(player, selectedDraftTarget),
        }))
        .sort((a, b) => b.suit.score - a.suit.score || b.player.ovr - a.player.ovr),
    [mySub.starters, selectedDraftTarget],
  );
  const selectedDraftMarkerEntry =
    rankedMarkerCandidates.find((x) => x.player.id === draftMarkMarkerId) ??
    rankedMarkerCandidates[0] ??
    null;

  const activeManMark = myTouchlineDirectives.manMark ?? null;
  const activeMarkTarget = activeManMark
    ? oppSub.starters.find((p) => p.id === activeManMark.targetPlayerId) ?? null
    : null;
  const activeMarkMarker = activeManMark
    ? mySub.starters.find((p) => p.id === activeManMark.markerPlayerId) ?? null
    : null;

  const handleOpenRevealMarkPicker = () => {
    if (touchlineLocked) return;
    if (manMarkPickerOpen) {
      setManMarkPickerOpen(false);
      return;
    }
    const initTarget = activeMarkTarget ?? markableOppCandidates[0] ?? null;
    setDraftMarkTargetId(initTarget?.id ?? '');
    const bestMarker =
      activeMarkMarker ??
      [...mySub.starters]
        .filter((p) => p.position !== 'GK')
        .sort(
          (a, b) =>
            evaluateManMarkSuitability(b, initTarget).score -
            evaluateManMarkSuitability(a, initTarget).score,
        )[0] ??
      null;
    setDraftMarkMarkerId(bestMarker?.id ?? '');
    setManMarkPickerOpen(true);
  };

  const handleConfirmRevealMark = () => {
    if (touchlineLocked || !selectedDraftTarget || !selectedDraftMarkerEntry) return;
    onChangeMyTouchlineDirectives({
      tempo: myTouchlineDirectives.tempo,
      manMark: {
        markerPlayerId: selectedDraftMarkerEntry.player.id,
        markerPlayerName: selectedDraftMarkerEntry.player.name,
        targetPlayerId: selectedDraftTarget.id,
        targetPlayerName: selectedDraftTarget.name,
      },
      focus: myTouchlineDirectives.focus ?? null,
    });
    setManMarkPickerOpen(false);
  };

  const handleClearRevealMark = () => {
    if (touchlineLocked) return;
    onChangeMyTouchlineDirectives({
      tempo: myTouchlineDirectives.tempo,
      manMark: null,
      focus: myTouchlineDirectives.focus ?? null,
    });
    setManMarkPickerOpen(false);
  };

  const cards = [
    {
      roleLabel: 'HOME · 방장',
      row: hostRow,
      sub: hostSub,
      traitId: hostTraitId,
      stats: hostStats,
      mgrEffect: hostMgrEffect,
      isMe: isHost,
      isHostCard: true,
    },
    {
      roleLabel: 'AWAY · 도전자',
      row: guestRow,
      sub: guestSub,
      traitId: guestTraitId,
      stats: guestStats,
      mgrEffect: guestMgrEffect,
      isMe: !isHost,
      isHostCard: false,
    },
  ];

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      <ModalBodyLock />
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header shrink-0 flex-wrap gap-x-3 gap-y-1">
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="modal-title text-[13px] sm:text-[15px] tabular-nums">
              최종 포메이션 · 전술 공개 · 매치 #{matchNumber}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">#{roomCode}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hud-chip border-sky-500/40 text-sky-200">2x 동기화 중계</span>
            {onLeave && (
              <TwoTapConfirmButton
                onConfirm={onLeave}
                confirmLabel="한 번 더 눌러 나가기"
                className="btn-ghost min-h-8 gap-1 px-2 text-[11px]"
                idleClassName="text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
              >
                <LogOut className="h-3 w-3" />
                나가기
              </TwoTapConfirmButton>
            )}
          </div>
        </div>

        {/* Scrollable Comparison Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-3">
          {errorMsg && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2 text-xs font-bold text-rose-200 break-keep">
              {errorMsg}
            </div>
          )}

          {/* v12.77 my kickoff orders first (one thumb on 360px), then both line-ups */}
          <div className="rounded-lg border border-line bg-canvas p-2.5 sm:p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border border-line p-0.5">
                {(
                  [
                    {
                      id: 'park' as LiveTempoMode,
                      label: '잠그기',
                      title: '수비 라인 하강 · 블록 압축 (양 팀 xG 하락)',
                      activeCls:
                        'bg-sky-500/15 text-sky-200 border border-sky-400/50',
                    },
                    {
                      id: 'balanced' as LiveTempoMode,
                      label: '균형',
                      title: '기본 전술 템포 유지',
                      activeCls:
                        'bg-hover text-white border border-line-strong',
                    },
                    {
                      id: 'all_out' as LiveTempoMode,
                      label: '총공세',
                      title: '전방 압박·박스 침투 극대화 (체력 소모·역습 허용↑)',
                      activeCls:
                        'bg-rose-500/[0.12] text-rose-200 border border-rose-500/40',
                    },
                  ] as const
                ).map((opt) => {
                  const isActive = myTouchlineDirectives.tempo === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={touchlineLocked}
                      title={opt.title}
                      onClick={() =>
                        onChangeMyTouchlineDirectives({
                          tempo: opt.id,
                          manMark: myTouchlineDirectives.manMark ?? null,
                          focus: myTouchlineDirectives.focus ?? null,
                        })
                      }
                      className={`min-h-8 rounded-md px-2 py-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-colors duration-150 ${
                        isActive
                          ? opt.activeCls
                          : 'border border-transparent text-slate-400 hover:text-slate-200'
                      } ${touchlineLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <MpTempoLabel id={opt.id} label={opt.label} />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {activeMarkTarget && activeMarkMarker && (
                  <span className="hud-chip inline-block max-w-full truncate border-amber-400/35 bg-amber-500/10 py-0.5 text-amber-200">
                    {activeMarkMarker.name} → {activeMarkTarget.name}
                  </span>
                )}
                <button
                  id="mp-reveal-manmark-btn"
                  type="button"
                  disabled={touchlineLocked || markableOppCandidates.length === 0}
                  onClick={handleOpenRevealMarkPicker}
                  className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-colors duration-150 ${
                    activeMarkTarget && activeMarkMarker
                      ? 'border-amber-400/55 bg-amber-500/12 text-amber-200'
                      : 'border-line-strong text-slate-200 hover:border-amber-400/45 hover:text-amber-200'
                  } ${touchlineLocked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <Target className="w-3 h-3 shrink-0" />
                  {activeMarkTarget && activeMarkMarker ? '마크 변경' : '1:1 에이스 마크'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="shrink-0 text-[10px] font-semibold text-slate-500">지시</span>
              <div className="grid min-w-0 flex-1 grid-cols-5 gap-1" role="group" aria-label="경기 시작 지시">
                {LIVE_FOCUS_UI.map((opt) => {
                  const isActive = myTouchlineDirectives.focus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.title}
                      aria-pressed={isActive}
                      disabled={touchlineLocked}
                      onClick={() =>
                        onChangeMyTouchlineDirectives({
                          tempo: myTouchlineDirectives.tempo,
                          manMark: myTouchlineDirectives.manMark ?? null,
                          focus: isActive ? null : opt.id,
                        })
                      }
                      className={`flex min-h-9 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border px-0.5 py-1 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200'
                          : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
                      } ${touchlineLocked ? '' : 'cursor-pointer'}`}
                    >
                      <LiveFocusGlyph focus={opt.id} dir={isHost ? 1 : -1} />
                      <span className="max-w-full truncate text-[9.5px] font-bold leading-none">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {manMarkPickerOpen && !touchlineLocked && (
              <div className="rounded-md bg-panel p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <label className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <span className="text-[10px] font-bold text-rose-300 whitespace-nowrap">
                      상대 타깃
                    </span>
                    <select
                      value={selectedDraftTarget?.id ?? ''}
                      onChange={(e) => setDraftMarkTargetId(e.target.value)}
                      className="h-8 flex-1 min-w-0 rounded-md border border-line-strong bg-canvas px-2.5 text-[11px] font-semibold text-slate-100"
                    >
                      {markableOppCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.mainPositions[0] ?? p.position} · OVR {p.ovr})
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedDraftMarkerEntry && selectedDraftTarget && (
                    <div className="flex items-center gap-1.5 rounded-md bg-emerald-500/8 px-2 py-1 text-[10px] tabular-nums whitespace-nowrap">
                      <span className="text-slate-400">봉쇄</span>
                      <strong className="text-emerald-300">
                        -{selectedDraftMarkerEntry.suit.estimatedTargetSuppressionPct}%
                      </strong>
                      <span className="text-slate-600">·</span>
                      <strong className="text-sky-300">
                        xG -{selectedDraftMarkerEntry.suit.estimatedOppXgSuppress.toFixed(2)}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {rankedMarkerCandidates.map(({ player, suit }) => {
                    const isSelected =
                      player.id === (selectedDraftMarkerEntry?.player.id ?? '');
                    const tierBadgeCls =
                      suit.tier === 'optimal'
                        ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
                        : suit.tier === 'good'
                          ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                          : suit.tier === 'fair'
                            ? 'border-line text-slate-400'
                            : 'border-rose-500/35 bg-rose-500/10 text-rose-300';
                    return (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => setDraftMarkMarkerId(player.id)}
                        className={`flex min-h-8 min-w-0 items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-left text-[10.5px] transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'border-amber-400/70 bg-amber-500/12 text-white'
                            : 'border-line text-slate-300 hover:bg-hover'
                        }`}
                      >
                        <span className="min-w-0 truncate font-bold">
                          {player.name}{' '}
                          <span className="text-slate-400 font-normal">
                            ({player.mainPositions[0] ?? player.position})
                          </span>
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold shrink-0 whitespace-nowrap ${tierBadgeCls}`}
                        >
                          {suit.tier === 'optimal'
                            ? '★ 최적'
                            : suit.tier === 'good'
                              ? '✓ 추천'
                              : suit.tierLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-line">
                  {activeManMark && (
                    <button
                      type="button"
                      onClick={handleClearRevealMark}
                      className="btn-ghost min-h-8 border-rose-500/40 px-2.5 text-[10.5px] text-rose-300 hover:text-rose-200"
                    >
                      마크 해제
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setManMarkPickerOpen(false)}
                    className="btn-ghost min-h-8 px-2.5 text-[10.5px] text-slate-300 hover:text-white"
                  >
                    닫기
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRevealMark}
                    className="btn-ghost min-h-8 bg-raised hover:bg-hover border-amber-400/50 px-3 text-[10.5px] text-amber-200"
                  >
                    마크 적용
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Side-by-Side Formation Pitches */}
          <div className="stagger-in grid grid-cols-1 gap-3 md:grid-cols-2">
            {cards.map(
              ({ roleLabel, row, sub, traitId, stats, mgrEffect, isMe, isHostCard }) => (
                <div
                  key={row.player_id}
                  className={`min-w-0 rounded-lg border bg-canvas p-3 space-y-2.5 ${
                    isMe
                      ? 'border-emerald-500/40'
                      : 'border-line'
                  }`}
                >
                  {/* Card Top: Role & Ready Status */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-400 whitespace-nowrap">
                      {isHostCard && (
                        <Crown className="w-3 h-3 text-amber-400" />
                      )}
                      {roleLabel}
                      {isMe && (
                        <span className="hud-chip border-emerald-500/40 bg-emerald-500/15 text-[9px] text-emerald-300">
                          나
                        </span>
                      )}
                    </span>
                    <span
                      className={`hud-chip ${
                        row.is_ready
                          ? 'border-emerald-500/40 bg-emerald-500/[0.07] text-emerald-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.is_ready ? <Check className="w-3 h-3" /> : null}
                      {row.is_ready ? '준비 완료' : '대기 중'}
                    </span>
                  </div>

                  {/* Club, Manager, Final Formation & Tactic */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex h-10 w-9 items-center justify-center rounded-md bg-panel shrink-0">
                        <PixelManagerAvatar
                          avatar={row.avatar_json ?? DEFAULT_MANAGER_AVATAR}
                          clubPrimaryColor={row.club_profile.primaryColor}
                          clubSecondaryColor={row.club_profile.secondaryColor}
                          size={28}
                        />
                      </div>
                      <JerseySvg
                        primaryColor={row.club_profile.primaryColor}
                        secondaryColor={row.club_profile.secondaryColor}
                        pattern={row.club_profile.pattern}
                        label={row.club_profile.shortName}
                        size={30}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold text-white">
                          {row.club_profile.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {row.nickname} · {MANAGER_TRAITS[traitId]?.name ?? ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-extrabold text-sky-300 tabular-nums whitespace-nowrap">
                        {shortFormationLabel(sub.formation)}
                      </div>
                      <div className="text-[11px] font-bold text-amber-300 whitespace-nowrap">
                        {TACTICS[sub.tactic].shortName}
                      </div>
                    </div>
                  </div>

                  {/* Concise Manager Ability Row */}
                  <div
                    className="flex items-center justify-between gap-2 rounded-md bg-slate-400/7 px-2.5 py-1 text-[10.5px]"
                    title={MANAGER_TRAITS[traitId]?.effectSummary}
                  >
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-300 shrink-0 whitespace-nowrap">
                      <span className="text-amber-300">★</span>
                      <span>{MANAGER_TRAITS[traitId]?.name ?? ''}</span>
                      {mgrEffect.targetCount > 0 && (
                        <span className="text-slate-400 tabular-nums">
                          {Math.min(mgrEffect.matchedCount, mgrEffect.targetCount)}/{mgrEffect.targetCount}
                        </span>
                      )}
                    </span>
                    <span className="truncate font-semibold text-emerald-300/90 tabular-nums">
                      {mgrEffect.compactSummary}
                    </span>
                  </div>

                  {/* Key Metrics Strip */}
                  <div className="grid grid-cols-5 divide-x divide-line rounded-md border border-line text-center tabular-nums">
                    <div className="py-1">
                      <div className="text-[9px] text-slate-500">ATT</div>
                      <div className="font-display text-xs font-bold text-white">
                        {Math.round(
                          stats.ratings.effectiveAtt || stats.ratings.att,
                        )}
                      </div>
                    </div>
                    <div className="py-1">
                      <div className="text-[9px] text-slate-500">MID</div>
                      <div className="font-display text-xs font-bold text-white">
                        {Math.round(
                          stats.ratings.effectiveMid || stats.ratings.mid,
                        )}
                      </div>
                    </div>
                    <div className="py-1">
                      <div className="text-[9px] text-slate-500">DEF</div>
                      <div className="font-display text-xs font-bold text-white">
                        {Math.round(
                          stats.ratings.effectiveDef || stats.ratings.def,
                        )}
                      </div>
                    </div>
                    <div className="py-1">
                      <div className="text-[9px] text-slate-500">케미</div>
                      <div className="font-display text-xs font-bold text-sky-300">
                        {stats.chem.total}
                      </div>
                    </div>
                    <div className="py-1">
                      <div className="text-[9px] text-slate-500">완성도</div>
                      <div className="font-display text-xs font-bold text-emerald-300">
                        {stats.fit}%
                      </div>
                    </div>
                  </div>

                  {/* Visual Formation Pitch View (Replaces text list!) */}
                  <RevealFormationPitch
                    formation={sub.formation}
                    starters={sub.starters}
                    chemistry={stats.chem}
                    managerTraitId={traitId}
                    onInspectPlayer={onInspectPlayer}
                  />
                </div>
              ),
            )}
          </div>

          {/* Real 5-Zone Tactical Matchup Strip (from MY perspective) */}
          <div className="rounded-lg border border-line bg-canvas p-3 space-y-2">
            <div className="hud-title text-xs">
              최종 전술 상성 비교 (내 팀 기준)
            </div>
            <UnifiedTacticsStrip matchup={myMatchup} />
          </div>
        </div>

        {/* Footer: Dual Ready + Host Kickoff Button */}
        <div className="modal-footer shrink-0 flex-wrap justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <button
              id="mp-reveal-ready-btn"
              type="button"
              disabled={busy}
              onClick={() => onToggleReady(!myRow.is_ready)}
              className={`px-4 py-2.5 text-xs ${
                myRow.is_ready
                  ? 'btn-ghost'
                  : 'btn-primary'
              }`}
            >
              <Check className="w-4 h-4" />
              {myRow.is_ready ? '준비 취소' : '준비 완료'}
            </button>
          </div>

          {isHost ? (
            <button
              id="mp-reveal-kickoff-btn"
              type="button"
              disabled={busy || !bothReady}
              onClick={onHostKickoff}
              className={`${bothReady ? 'btn-primary' : 'btn-ghost'} gap-2 px-5 py-2.5 text-sm`}
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              {bothReady ? '킥오프' : '양측 준비 완료 대기 중...'}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 py-2.5 text-xs font-bold text-slate-400 break-keep">
              {bothReady ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  방장의 경기 시작 대기 중...
                </>
              ) : (
                '양측 모두 준비 완료를 눌러주세요'
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
