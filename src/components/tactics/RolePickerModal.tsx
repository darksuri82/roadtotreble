import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import { PLAYSTYLES } from '../../data/playstyles';
import { BOTTLENECK_THRESHOLD } from '../../engine/playerRoleTacticsEngine';
import { getPrimaryPosition } from '../../engine/positionEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { PlayerRoleGuideModal } from './PlayerRoleGuideModal';
import type { FormationId, ManagerTraitId } from '../../types/game';
import type { Player, SubPosition } from '../../types/player';
import {
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_DEFINITIONS,
  type PlayerIndividualRoleAssignment,
  type PlayerRoleId,
} from '../../types/tactics';
import {
  ATTR_SHORT_CODE,
  getGradeBadgeClasses,
  getSortedRoleCandidatesForStarter,
  ROLE_CHIP_SHORT_LABELS,
  ROLE_PITCH_CHIP_CLS,
  type RoleCandidateEvaluation,
} from './playerTacticsUiMeta';

interface RolePickerModalProps {
  open: boolean;
  initialPlayerId?: string | null;
  starters: readonly (Player | null)[];
  bench?: readonly (Player | null)[];
  formation: FormationId;
  managerTraitId: ManagerTraitId | null;
  individualRoles: readonly PlayerIndividualRoleAssignment[];
  onAssignRole: (playerId: string, roleId: PlayerRoleId | null) => void;
  onClose: () => void;
}

interface OutfieldStarterEntry {
  player: Player;
  slotIndex: number;
  slotLabel: string;
  subPosition: SubPosition;
  assignedRoleId: PlayerRoleId | null;
}

function RoleCandidateCard({
  candidate,
  isCurrent,
  slotsFull,
  player,
  onSelect,
}: {
  candidate: RoleCandidateEvaluation;
  isCurrent: boolean;
  slotsFull: boolean;
  player: Player;
  onSelect: () => void;
}) {
  const { definition, suitability, isPositionRecommended } = candidate;
  const disabled = !isCurrent && slotsFull;
  const staminaPctDelta = Math.round((definition.staminaMult - 1) * 100);
  const matchedAffinity = player.playstyles.filter((ps) =>
    definition.affinityPlaystyles.includes(ps),
  );
  const matchedConflict = player.playstyles.filter((ps) =>
    definition.conflictPlaystyles.includes(ps),
  );

  return (
    <div
      className={`rounded-lg border p-2.5 sm:p-3 space-y-2 transition-colors ${
        isCurrent
          ? 'border-emerald-400/60 bg-emerald-500/[0.08]'
          : !isPositionRecommended
            ? 'border-line bg-canvas/70 opacity-90'
            : 'border-line bg-canvas hover:border-line-strong'
      }`}
    >
      {/* Top Row: Role Title + Grade + Action Button */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs sm:text-[13px] font-extrabold text-white break-keep">
              {definition.name}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(suitability.grade)}`}
            >
              {suitability.grade} · {suitability.score}
            </span>
            {staminaPctDelta !== 0 && (
              <span
                className={`rounded border px-1.5 py-px text-[9.5px] font-bold tabular-nums whitespace-nowrap ${
                  staminaPctDelta > 0
                    ? staminaPctDelta >= 14
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      : 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                체력 {staminaPctDelta > 0 ? `+${staminaPctDelta}%` : `${staminaPctDelta}%`}
              </span>
            )}
          </div>

          {/* Key Stats & Playstyle Chips */}
          <div className="flex flex-wrap items-center gap-1">
            {suitability.keyStats.map((ks) => (
              <span
                key={ks.key}
                title={
                  ks.isWeak
                    ? `핵심 능력치 ${BOTTLENECK_THRESHOLD} 미만 — 결함 페널티 적용`
                    : `핵심 능력치 ${ks.label} ${ks.value}`
                }
                className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-px text-[10px] font-bold tabular-nums whitespace-nowrap ${
                  ks.isWeak
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                    : ks.value >= 84
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200'
                      : 'border-line-strong bg-panel text-slate-200'
                }`}
              >
                {ks.isWeak && <AlertTriangle className="w-2.5 h-2.5 shrink-0 text-rose-300" />}
                <span>{ATTR_SHORT_CODE[ks.key]}</span>
                <span>{ks.value}</span>
              </span>
            ))}

            {matchedAffinity.length > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded border border-emerald-400/40 bg-emerald-500/12 px-1.5 py-px text-[9.5px] font-bold text-emerald-200 whitespace-nowrap">
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                {PLAYSTYLES[matchedAffinity[0]]?.shortName ?? matchedAffinity[0]} +5
              </span>
            )}
            {matchedAffinity.length === 0 && matchedConflict.length > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded border border-rose-500/40 bg-rose-500/12 px-1.5 py-px text-[9.5px] font-bold text-rose-200 whitespace-nowrap">
                스타일 상충 -3
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onSelect}
          className={`shrink-0 inline-flex min-h-8 items-center justify-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
            isCurrent
              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200'
              : 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22 hover:text-white'
          }`}
        >
          {isCurrent ? (
            <>
              <Check className="w-3 h-3" />
              적용 중
            </>
          ) : (
            '배정'
          )}
        </button>
      </div>

      {/* IP Gain & OOP Tradeoff 2-Line Breakdown */}
      <div className="space-y-1 border-t border-line pt-1.5 text-[10.5px] leading-snug break-keep">
        <div className="flex items-start gap-1.5">
          <span className="mt-0.5 shrink-0 rounded bg-emerald-500/15 px-1 py-px font-mono text-[9px] font-black text-emerald-300">
            IP
          </span>
          <span className="text-slate-200">{definition.ipSummary}</span>
        </div>
        <div className="flex items-start gap-1.5">
          <span className="mt-0.5 shrink-0 rounded bg-amber-500/15 px-1 py-px font-mono text-[9px] font-black text-amber-300">
            OOP
          </span>
          <span className="text-slate-400">{definition.oopTradeoff}</span>
        </div>
      </div>

      {/* Bottleneck / Position Warnings */}
      {suitability.warnings.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-rose-300/95 break-keep">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span>{suitability.warnings[0]}</span>
        </div>
      )}
    </div>
  );
}

function RolePickerModalInner({
  initialPlayerId,
  starters,
  bench = [],
  formation,
  managerTraitId,
  individualRoles,
  onAssignRole,
  onClose,
}: Omit<RolePickerModalProps, 'open'>) {
  const [guideOpen, setGuideOpen] = useState(false);
  // the stacked guide closes first on Escape
  useModalEscape(onClose, !guideOpen);

  const formCfg = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];

  // v12.41.0: the starting GK is listed first and only receives GK roles.
  const outfieldStarters = useMemo<OutfieldStarterEntry[]>(() => {
    const roleMap = new Map(individualRoles.map((r) => [r.playerId, r.roleId]));
    const keepers: OutfieldStarterEntry[] = [];
    const list: OutfieldStarterEntry[] = [];
    starters.forEach((p, idx) => {
      if (!p) return;
      const slot = formCfg.slots[idx];
      const entry: OutfieldStarterEntry = {
        player: p,
        slotIndex: idx,
        slotLabel: slot?.label ?? p.position,
        subPosition:
          slot?.subPosition ?? (p.position === 'GK' ? 'GK' : getPrimaryPosition(p)),
        assignedRoleId: roleMap.get(p.id) ?? null,
      };
      if (p.position === 'GK') keepers.push(entry);
      else list.push(entry);
    });
    return [...keepers, ...list];
  }, [starters, formCfg.slots, individualRoles]);

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() => {
    if (
      initialPlayerId &&
      outfieldStarters.some((e) => e.player.id === initialPlayerId)
    ) {
      return initialPlayerId;
    }
    const firstUnassigned =
      outfieldStarters.find((e) => !e.assignedRoleId && e.player.position !== 'GK') ??
      outfieldStarters.find((e) => !e.assignedRoleId);
    return firstUnassigned?.player.id ?? outfieldStarters[0]?.player.id ?? '';
  });

  const [showOtherRoles, setShowOtherRoles] = useState(false);

  const activeEntry =
    outfieldStarters.find((e) => e.player.id === selectedPlayerId) ??
    outfieldStarters[0] ??
    null;

  const { recommended, others } = useMemo(() => {
    if (!activeEntry) return { recommended: [], others: [] };
    return getSortedRoleCandidatesForStarter(
      activeEntry.player,
      activeEntry.subPosition,
      managerTraitId,
    );
  }, [activeEntry, managerTraitId]);

  const isSlotsFullForSelected =
    individualRoles.length >= MAX_INDIVIDUAL_ROLES &&
    !activeEntry?.assignedRoleId;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden break-keep"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header shrink-0">
          <div className="min-w-0">
            <h2 className="modal-title">
              개별 역할 지시 배정 ({individualRoles.length}/{MAX_INDIVIDUAL_ROLES})
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              선발 선수를 고르면 배치 포지션에 맞는 역할이 적합도 순으로 정렬됩니다.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="btn-ghost min-h-7 gap-1 px-2 py-0.5 text-[10.5px] font-bold text-sky-200 hover:border-sky-400/45 whitespace-nowrap"
            >
              📖 역할·상성 가이드
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="modal-close shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Starter Strip Selector */}
        <div className="shrink-0 border-b border-line bg-canvas px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="font-bold text-slate-400 whitespace-nowrap">
              선발 선수 선택
            </span>
            {activeEntry?.assignedRoleId && (
              <button
                type="button"
                onClick={() => {
                  onAssignRole(activeEntry.player.id, null);
                }}
                className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                현재 역할 해제
              </button>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {outfieldStarters.map((entry) => {
              const isSelected = activeEntry?.player.id === entry.player.id;
              const roleDef = entry.assignedRoleId
                ? PLAYER_ROLE_DEFINITIONS[entry.assignedRoleId]
                : null;
              return (
                <button
                  key={entry.player.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlayerId(entry.player.id);
                    setShowOtherRoles(false);
                  }}
                  className={`shrink-0 flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'border-emerald-400/65 bg-emerald-500/15 text-white'
                      : 'border-line bg-panel text-slate-300 hover:border-line-strong hover:text-white'
                  }`}
                >
                  <span className="font-mono text-[10px] font-extrabold text-slate-400">
                    {entry.slotLabel}
                  </span>
                  <span className="text-[11px] font-bold max-w-[84px] truncate">
                    {entry.player.name}
                  </span>
                  {roleDef && (
                    <span
                      className={`rounded border px-1 py-px text-[9px] font-extrabold ${ROLE_PITCH_CHIP_CLS[roleDef.lineGroup]}`}
                    >
                      {ROLE_CHIP_SHORT_LABELS[roleDef.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Role Cards */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3">
          {activeEntry ? (
            <>
              {/* Active Player Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200 font-mono">
                    {activeEntry.subPosition}
                  </span>
                  <span className="font-extrabold text-white truncate">
                    {activeEntry.player.name}
                  </span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    OVR {activeEntry.player.ovr}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {activeEntry.player.playstyles.map((ps) => (
                    <span
                      key={ps}
                      className="rounded border border-line bg-panel px-1.5 py-px text-[9.5px] font-semibold text-slate-300 whitespace-nowrap"
                    >
                      {PLAYSTYLES[ps]?.shortName ?? ps}
                    </span>
                  ))}
                </div>
              </div>

              {/* Max 3 Guard Banner */}
              {isSlotsFullForSelected && (
                <div className="rounded-lg border border-amber-400/45 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200 space-y-1.5">
                  <div className="font-bold">
                    개별 역할은 최대 {MAX_INDIVIDUAL_ROLES}명까지 배정할 수 있습니다. 기존 역할을 해제하면 이 선수에게 배정할 수 있습니다.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {individualRoles.map((r) => {
                      const starterMatch = starters.find((s) => s?.id === r.playerId);
                      const benchMatch = !starterMatch
                        ? bench.find((b) => b?.id === r.playerId)
                        : null;
                      const p = starterMatch ?? benchMatch;
                      const def = PLAYER_ROLE_DEFINITIONS[r.roleId];
                      if (!p || !def) return null;
                      return (
                        <button
                          key={r.playerId}
                          type="button"
                          onClick={() => onAssignRole(r.playerId, null)}
                          className="inline-flex items-center gap-1 rounded border border-rose-400/40 bg-rose-500/12 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/22 cursor-pointer whitespace-nowrap"
                        >
                          <span>
                            {benchMatch ? '[벤치] ' : ''}
                            {p.name} ({ROLE_CHIP_SHORT_LABELS[def.id]})
                          </span>
                          <X className="w-2.5 h-2.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recommended Roles for Deployed Position */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="hud-title text-[11.5px]">
                    {activeEntry.subPosition} 권장 역할 ({recommended.length}종 · 적합도순)
                  </span>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap">
                    핵심 스탯 {BOTTLENECK_THRESHOLD}↓ 결함 경고
                  </span>
                </div>

                {recommended.length > 0 ? (
                  <div className="space-y-2">
                    {recommended.map((cand) => {
                      const isCurrent =
                        activeEntry.assignedRoleId === cand.definition.id;
                      return (
                        <RoleCandidateCard
                          key={cand.definition.id}
                          candidate={cand}
                          isCurrent={isCurrent}
                          slotsFull={isSlotsFullForSelected}
                          player={activeEntry.player}
                          onSelect={() => {
                            if (isCurrent) {
                              onAssignRole(activeEntry.player.id, null);
                            } else {
                              onAssignRole(
                                activeEntry.player.id,
                                cand.definition.id,
                              );
                              onClose();
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-lg border border-line bg-canvas p-3 text-xs text-slate-400">
                    현재 포지션에 직접 권장되는 역할이 없습니다. 아래에서 타 포지션 역할을 확인할 수 있습니다.
                  </div>
                )}
              </div>

              {/* Collapsible Other Position Roles */}
              {others.length > 0 && (
                <div className="pt-1 border-t border-line space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowOtherRoles((prev) => !prev)}
                    className="w-full flex items-center justify-between rounded-md border border-line bg-canvas px-3 py-2 text-[11px] font-bold text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <span>
                      타 포지션 역할 ({others.length}종 · 포지션 상한 페널티 적용)
                    </span>
                    {showOtherRoles ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  {showOtherRoles && (
                    <div className="space-y-2">
                      {others.map((cand) => {
                        const isCurrent =
                          activeEntry.assignedRoleId === cand.definition.id;
                        return (
                          <RoleCandidateCard
                            key={cand.definition.id}
                            candidate={cand}
                            isCurrent={isCurrent}
                            slotsFull={isSlotsFullForSelected}
                            player={activeEntry.player}
                            onSelect={() => {
                              if (isCurrent) {
                                onAssignRole(activeEntry.player.id, null);
                              } else {
                                onAssignRole(
                                  activeEntry.player.id,
                                  cand.definition.id,
                                );
                                onClose();
                              }
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              선발 선수가 배치된 뒤 개별 역할을 지정할 수 있습니다.
            </div>
          )}
        </div>
      </div>
      <PlayerRoleGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}

export function RolePickerModal(props: RolePickerModalProps) {
  useBodyScrollLock(props.open);
  if (!props.open) return null;
  return (
    <RolePickerModalInner
      key={props.initialPlayerId ?? 'default'}
      initialPlayerId={props.initialPlayerId}
      starters={props.starters}
      bench={props.bench}
      formation={props.formation}
      managerTraitId={props.managerTraitId}
      individualRoles={props.individualRoles}
      onAssignRole={props.onAssignRole}
      onClose={props.onClose}
    />
  );
}
