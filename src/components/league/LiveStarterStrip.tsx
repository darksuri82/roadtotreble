import { ChevronDown, ChevronsDown, ChevronsUp, ChevronUp, HeartHandshake, X } from 'lucide-react';
import type { AdvisorIdea } from '../../engine/liveAssistantAdvisor';
import { formatLiveRating, liveRatingTone } from '../../engine/liveMatchRatingEngine';
import { LIVE_MORALE_TIER_LABEL, liveMoraleTier } from '../../engine/liveMoraleEngine';
import type { LiveMoraleTier } from '../../engine/liveMoraleEngine';
import { evaluatePositionFit } from '../../engine/positionEngine';
import type { ManagerTraitId } from '../../types/game';
import type { Player, SubPosition } from '../../types/player';
import { playerFamilyName, squadCardNames, textWidthUnits } from '../../utils/playerShortName';

export function getStaminaBarColor(pct: number): string {
  if (pct >= 70) return 'bg-emerald-400';
  if (pct >= 55) return 'bg-yellow-400';
  if (pct >= 40) return 'bg-orange-400';
  return 'bg-rose-500';
}

export function getStaminaTextColor(pct: number): string {
  if (pct >= 70) return 'text-emerald-300';
  if (pct >= 55) return 'text-yellow-300';
  if (pct >= 40) return 'text-orange-300';
  return 'text-rose-400';
}

const RATING_TONE_CLS = {
  top: 'text-amber-200',
  good: 'text-emerald-300',
  plain: 'text-slate-200',
  poor: 'text-rose-300',
} as const;

const MORALE_TONE_CLS: Record<LiveMoraleTier, string> = {
  inspired: 'text-emerald-300',
  good: 'text-emerald-400/80',
  steady: 'text-slate-500',
  subdued: 'text-amber-300',
  shaken: 'text-rose-400',
};

export function LiveMoraleIcon({ value }: { value: number }) {
  const tier = liveMoraleTier(value);
  if (tier === 'steady') return null;
  const Icon =
    tier === 'inspired' ? ChevronsUp : tier === 'good' ? ChevronUp : tier === 'subdued' ? ChevronDown : ChevronsDown;
  return (
    <Icon
      className={`h-2.5 w-2.5 shrink-0 ${MORALE_TONE_CLS[tier]}`}
      aria-label={`사기 ${LIVE_MORALE_TIER_LABEL[tier]}`}
      role="img"
    />
  );
}

export function LiveMoraleChip({ value }: { value: number }) {
  const tier = liveMoraleTier(value);
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-0.5 rounded border border-line bg-canvas px-1.5 text-[11px] font-bold whitespace-nowrap ${MORALE_TONE_CLS[tier]}`}
    >
      <LiveMoraleIcon value={value} />
      {LIVE_MORALE_TIER_LABEL[tier]}
    </span>
  );
}

/** 10×12 booking card. */
function BookingCard() {
  return <span aria-label="경고" role="img" className="inline-block h-3 w-2.5 shrink-0 rounded-[2px] bg-amber-300" />;
}

/** v12.83 the name a narrow strip card can hold; the family-name rule is shared with the pitch cards. */
export const stripCardName = playerFamilyName;

export interface LiveStripRow {
  index: number;
  slotLabel: string;
  subPosition: SubPosition;
  player: Player | null;
  staminaPct: number;
  isFreshSub: boolean;
}

export function LiveStarterStripCards({
  rows,
  ratings,
  morale,
  bookedIds,
  markerId,
  interactive,
  selectedId,
  onPick,
}: {
  rows: readonly LiveStripRow[];
  ratings: Readonly<Record<string, number>>;
  morale: Readonly<Record<string, number>>;
  bookedIds: ReadonlySet<string>;
  markerId: string | null;
  interactive: boolean;
  selectedId: string | null;
  onPick: (playerId: string) => void;
}) {
  const cardName = squadCardNames(rows.map((r) => r.player?.name));
  return (
    <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-6 gap-1 sm:gap-1.5 tabular-nums">
      {rows.map((row) => {
        const p = row.player;
        if (!p) return null;
        const isMarker = markerId === p.id;
        const rating = ratings[p.id];
        const isSelected = selectedId === p.id;
        return (
          <button
            key={`live-stam-${row.index}`}
            id={`live-strip-card-${row.index}`}
            type="button"
            disabled={!interactive}
            aria-pressed={interactive ? isSelected : undefined}
            onClick={() => onPick(p.id)}
            title={p.name}
            className={`min-w-0 rounded-md border px-1 py-1 text-left sm:px-2 transition-[transform,border-color,background-color] duration-150 ${
              interactive ? 'cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70' : 'cursor-default'
            } ${
              isSelected
                ? 'border-sky-400/70 bg-hover'
                : row.staminaPct < 40
                  ? 'border-rose-500/45 bg-rose-500/10'
                  : row.staminaPct < 55
                    ? 'border-orange-500/35 bg-orange-500/5'
                    : isMarker
                      ? 'border-amber-400/40 bg-raised'
                      : 'border-transparent bg-raised'
            } ${interactive && !isSelected ? 'hover:border-line-strong' : ''}`}
          >
            <span className="flex items-center justify-between gap-0.5 whitespace-nowrap text-[11px]">
              <span className="font-bold text-slate-400">{row.slotLabel}</span>
              <span className="inline-flex items-center gap-0.5">
                <LiveMoraleIcon value={morale[p.id] ?? 0} />
                {rating !== undefined && (
                  <span className={`font-extrabold tabular-nums ${RATING_TONE_CLS[liveRatingTone(rating)]}`}>
                    {formatLiveRating(rating)}
                  </span>
                )}
              </span>
            </span>
            <span className="flex min-w-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-bold text-slate-100">
              <span
                className={`min-w-0 truncate sm:hidden ${textWidthUnits(cardName(p.name)) > 5 ? 'tracking-tighter' : ''}`}
              >
                {cardName(p.name)}
              </span>
              <span className="hidden min-w-0 truncate sm:inline">{p.name}</span>
              {bookedIds.has(p.id) && <BookingCard />}
            </span>
            {/* the tags share the bar's line, so the name keeps the card's full width */}
            <span className="mt-0.5 flex items-center gap-1">
              {isMarker && <span className="shrink-0 text-[11px] font-black leading-none text-amber-300">마크</span>}
              {row.isFreshSub && <span className="shrink-0 text-[11px] font-black leading-none text-sky-300">IN</span>}
              <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-canvas">
                <span
                  className={`block h-full w-full origin-left rounded-full transition-transform duration-200 ${getStaminaBarColor(row.staminaPct)}`}
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, row.staminaPct)) / 100})` }}
                />
              </span>
              <span className={`shrink-0 text-[11px] leading-none font-bold tabular-nums ${getStaminaTextColor(row.staminaPct)}`}>
                {row.staminaPct}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface QuickBenchOption {
  player: Player;
  staminaPct: number;
}

const FIT_LABEL = { main: '제자리', secondary: '부포지션', out_of_pos: '자리 밖', severe: '자리 밖' } as const;

/** The tapped player: individual encouragement and the instant substitution (one more tap). */
export function LiveQuickPlayerPanel({
  row,
  rating,
  moraleValue,
  managerTraitId,
  benchOptions,
  sentOff,
  canSub,
  subsLeft,
  encourage,
  onEncourage,
  onSub,
  onClose,
}: {
  row: LiveStripRow & { player: Player };
  rating: number | undefined;
  moraleValue: number;
  managerTraitId?: ManagerTraitId | null;
  benchOptions: readonly QuickBenchOption[];
  /** shown a red card: nobody comes on for him, and he is not there to be encouraged */
  sentOff: boolean;
  canSub: boolean;
  subsLeft: number;
  /** null = individual encouragement not offered here */
  encourage: { ready: boolean; left: number; cooldown: number; title: string } | null;
  onEncourage: () => void;
  onSub: (inPlayer: Player) => void;
  onClose: () => void;
}) {
  const p = row.player;
  return (
    <div id="live-quick-player-panel" className="rounded-md border border-sky-400/35 bg-panel p-1.5 sm:p-2 space-y-1.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-[11px] font-bold text-slate-400">{row.slotLabel}</span>
        <span className="min-w-0 truncate text-[11px] font-bold text-white">{p.name}</span>
        {rating !== undefined && (
          <span className={`shrink-0 text-[11px] font-extrabold tabular-nums ${RATING_TONE_CLS[liveRatingTone(rating)]}`}>
            {formatLiveRating(rating)}
          </span>
        )}
        <LiveMoraleChip value={moraleValue} />
        <span className={`shrink-0 text-[11px] font-bold tabular-nums ${getStaminaTextColor(row.staminaPct)}`}>
          {row.staminaPct}%
        </span>
        <span className="flex-1" />
        {sentOff && <span className="shrink-0 text-[11px] font-bold text-rose-300">퇴장 · 교체 불가</span>}
        {encourage && !sentOff && (
          <button
            id="live-quick-encourage-btn"
            type="button"
            disabled={!encourage.ready}
            onClick={onEncourage}
            title={encourage.title}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 px-2 text-[11px] font-bold whitespace-nowrap text-emerald-200 transition-colors duration-150 hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:border-line disabled:text-slate-500 cursor-pointer"
          >
            <HeartHandshake className="h-3.5 w-3.5" />
            격려
            <span className="text-[11px] tabular-nums text-slate-400">
              {encourage.cooldown > 0 ? `${encourage.cooldown}'` : encourage.left}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:text-white transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {canSub && !sentOff && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>교체 투입</span>
            <span className="tabular-nums">남은 교체 {subsLeft}</span>
          </div>
          {benchOptions.length === 0 ? (
            <div className="text-[11px] text-slate-500">벤치에 넣을 선수가 없습니다</div>
          ) : (
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {benchOptions.slice(0, 4).map((b) => {
                const fit = evaluatePositionFit(b.player, row.subPosition, managerTraitId);
                return (
                  <button
                    key={b.player.id}
                    type="button"
                    onClick={() => onSub(b.player)}
                    className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-md border border-line bg-canvas px-2 text-left text-[11px] transition-[transform,border-color] duration-150 hover:border-sky-400/50 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70"
                  >
                    <span
                      className={`shrink-0 rounded px-1 text-[11px] font-bold ${
                        fit.fit === 'main'
                          ? 'bg-emerald-500/15 text-emerald-200'
                          : fit.fit === 'secondary'
                            ? 'bg-sky-500/15 text-sky-200'
                            : 'bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      {FIT_LABEL[fit.fit]}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold text-slate-100">{b.player.name}</span>
                    <span className="shrink-0 text-[11px] text-slate-400">{b.player.mainPositions[0] ?? b.player.position}</span>
                    {/* a fresh bench is the norm: stamina shows only when it is not (a bare 100% read like a fit) */}
                    {b.staminaPct < 100 && (
                      <span className={`shrink-0 text-[11px] font-bold tabular-nums ${getStaminaTextColor(b.staminaPct)}`}>
                        {b.staminaPct}%
                      </span>
                    )}
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-300">{b.player.ovr}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The assistant's one-line idea (it never stops the match). */
export function LiveAssistantBar({
  idea,
  onApply,
  onDismiss,
}: {
  idea: AdvisorIdea;
  onApply: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      id="live-assistant-bar"
      role="status"
      aria-live="polite"
      className="flex min-w-0 items-center gap-1.5 rounded-md border border-sky-400/30 bg-panel px-2 py-1"
    >
      <span className="shrink-0 text-[11px] font-bold text-sky-300">코치</span>
      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{idea.line}</span>
      <button
        id="live-assistant-apply-btn"
        type="button"
        onClick={onApply}
        className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-sky-400/50 px-2 text-[11px] font-bold whitespace-nowrap text-sky-100 transition-colors duration-150 hover:bg-sky-500/15 cursor-pointer"
      >
        교체하기
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="inline-flex min-h-9 shrink-0 items-center rounded-md px-2 text-[11px] font-bold whitespace-nowrap text-slate-400 transition-colors duration-150 hover:text-slate-200 cursor-pointer"
      >
        넘기기
      </button>
    </div>
  );
}
