import { memo, useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import type { FormationId, ManagerTraitId } from '../../types/game';
import type { Player, SubPosition } from '../../types/player';
import {
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_DEFINITIONS,
  type PlayerIndividualRoleAssignment,
  type PlayerRoleId,
} from '../../types/tactics';
import { squadCardNames } from '../../utils/playerShortName';
import {
  getGradeBadgeClasses,
  getSortedRoleCandidatesForStarter,
  ROLE_CHIP_SHORT_LABELS,
  ROLE_PITCH_CHIP_CLS,
} from './playerTacticsUiMeta';

/**
 * v12.77 the in-match role strip under the pitch (mini tactics): one tap on a starter shows the roles
 * that fit his slot inline (no sheet over the pitch), one more tap plays it. The same 3-role cap as
 * the tactics room.
 */
interface LiveRoleQuickPanelProps {
  starters: readonly (Player | null)[];
  formation: FormationId;
  managerTraitId: ManagerTraitId | null;
  individualRoles: readonly PlayerIndividualRoleAssignment[];
  onAssignRole: (playerId: string, roleId: PlayerRoleId | null) => void;
  disabled?: boolean;
}

interface StarterEntry {
  player: Player;
  slotLabel: string;
  subPosition: SubPosition;
  roleId: PlayerRoleId | null;
}

function LiveRoleQuickPanelInner({
  starters,
  formation,
  managerTraitId,
  individualRoles,
  onAssignRole,
  disabled = false,
}: LiveRoleQuickPanelProps) {
  const [openPlayerId, setOpenPlayerId] = useState<string | null>(null);
  const entries = useMemo<StarterEntry[]>(() => {
    const slots = (FORMATIONS[formation] ?? FORMATIONS['4-3-3']).slots;
    const roleById = new Map(individualRoles.map((r) => [r.playerId, r.roleId]));
    const out: StarterEntry[] = [];
    starters.forEach((p, idx) => {
      if (!p) return;
      const slot = slots[idx];
      out.push({
        player: p,
        slotLabel: slot?.label ?? `S${idx + 1}`,
        subPosition: slot?.subPosition ?? 'CM',
        roleId: roleById.get(p.id) ?? null,
      });
    });
    return out;
  }, [starters, formation, individualRoles]);

  const cardName = squadCardNames(entries.map((e) => e.player.name));
  const open = entries.find((e) => e.player.id === openPlayerId) ?? null;
  const candidates = useMemo(() => {
    if (!open) return [];
    const { recommended, others } = getSortedRoleCandidatesForStarter(
      open.player,
      open.subPosition,
      managerTraitId,
    );
    return [...recommended, ...others].slice(0, 6);
  }, [open, managerTraitId]);

  const usedCount = individualRoles.length;
  const slotsFull = usedCount >= MAX_INDIVIDUAL_ROLES;

  return (
    <div className="space-y-1.5">
      <div
        className="flex gap-1 overflow-x-auto overscroll-x-contain pb-0.5 touch-pan-x"
        role="listbox"
        aria-label="선발 선수 역할"
      >
        {entries.map((e) => {
          const def = e.roleId ? PLAYER_ROLE_DEFINITIONS[e.roleId] : null;
          const isOpen = e.player.id === openPlayerId;
          return (
            <button
              key={e.player.id}
              type="button"
              role="option"
              aria-selected={isOpen}
              disabled={disabled}
              onClick={() => setOpenPlayerId(isOpen ? null : e.player.id)}
              title={e.player.name}
              className={`flex min-h-12 min-w-[4.6rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-1 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                isOpen
                  ? 'border-sky-400/60 bg-sky-500/10'
                  : 'border-line bg-panel hover:border-line-strong'
              }`}
            >
              <span className="text-[11px] font-bold leading-none text-slate-400">{e.slotLabel}</span>
              <span className="whitespace-nowrap text-[11px] font-bold leading-[14px] text-slate-100">
                {cardName(e.player.name)}
              </span>
              {def ? (
                <span
                  className={`max-w-full truncate rounded border px-1 text-[10px] font-black leading-[14px] ${ROLE_PITCH_CHIP_CLS[def.lineGroup]}`}
                >
                  {ROLE_CHIP_SHORT_LABELS[def.id]}
                </span>
              ) : (
                <span className="text-[10px] leading-[14px] text-slate-500">기본</span>
              )}
            </button>
          );
        })}
      </div>

      {open && (
        <div className="rounded-md border border-line bg-panel p-1.5">
          <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
            <span className="min-w-0 truncate font-bold text-slate-200">
              {open.player.name} · {open.slotLabel}
            </span>
            <span className="shrink-0 font-mono text-slate-500 tabular-nums">
              {usedCount}/{MAX_INDIVIDUAL_ROLES}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {open.roleId && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onAssignRole(open.player.id, null);
                  setOpenPlayerId(null);
                }}
                className="min-h-9 rounded-md border border-line-strong px-2 text-[11px] font-bold text-slate-300 transition-colors hover:text-white cursor-pointer disabled:opacity-50"
              >
                기본 역할로
              </button>
            )}
            {candidates.map((cand) => {
              const isCurrent = cand.definition.id === open.roleId;
              const blocked = !isCurrent && !open.roleId && slotsFull;
              return (
                <button
                  key={cand.definition.id}
                  type="button"
                  disabled={disabled || blocked || isCurrent}
                  aria-pressed={isCurrent}
                  title={cand.suitability.summary}
                  onClick={() => {
                    onAssignRole(open.player.id, cand.definition.id);
                    setOpenPlayerId(null);
                  }}
                  className={`flex min-h-9 min-w-0 items-center justify-between gap-1 rounded-md border px-2 text-left transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${
                    isCurrent
                      ? 'border-sky-400/60 bg-sky-500/10 text-sky-100'
                      : blocked
                        ? 'border-line text-slate-600'
                        : 'border-line text-slate-200 hover:border-line-strong'
                  }`}
                >
                  <span className="min-w-0 truncate text-[11px] font-bold">{cand.definition.name}</span>
                  <span
                    className={`shrink-0 rounded border px-1 text-[10px] font-black leading-[14px] ${getGradeBadgeClasses(cand.suitability.grade)}`}
                  >
                    {cand.suitability.grade}
                  </span>
                </button>
              );
            })}
          </div>
          {slotsFull && !open.roleId && (
            <p className="mt-1 text-[10px] text-amber-300/90">역할은 {MAX_INDIVIDUAL_ROLES}명까지</p>
          )}
        </div>
      )}
    </div>
  );
}

export const LiveRoleQuickPanel = memo(LiveRoleQuickPanelInner);
