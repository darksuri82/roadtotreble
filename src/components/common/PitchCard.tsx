import type { ReactNode } from 'react';
import { pitchCardNameSizeClass, playerFamilyName } from '../../utils/playerShortName';

/*
 * The parts every formation pitch draws its player cards with (own XI, opponent, reveal, best XI).
 * Everything stays inside the card's own box: `PITCH_CARD_POINTS` keeps the boxes apart, and a line that
 * runs out of room drops its last items instead of growing. Put the most important item first.
 */

/** Positioned box around one card; the pitch wrapper must be `@container`. */
export const PITCH_NODE_CLASS =
  'group absolute -translate-x-1/2 -translate-y-1/2 z-20 hover:z-30 focus-within:z-30 flex w-[24%] max-w-[112px] flex-col items-center select-none touch-manipulation';

/** The card itself (add background and border). */
export const PITCH_CARD_CLASS =
  'relative flex w-fit min-w-[60px] max-w-full flex-col items-center rounded-lg px-px pt-[3px] pb-px text-center shadow-md transition-colors @sm:min-w-[74px] @sm:px-1';

const DROP_LINE =
  'flex w-full flex-wrap content-start items-center justify-center gap-y-4 overflow-hidden whitespace-nowrap leading-none tabular-nums';

/** One small tag on the card's top edge. */
export const PITCH_TAG_CLASS =
  'flex h-[13px] shrink-0 items-center rounded px-1 text-[10px] font-black leading-none whitespace-nowrap';

/** Tags over the top edge (state, position penalty, award). Reserved height, so they never touch the card above. */
export function PitchCardTags({ children }: { children: ReactNode }) {
  return <div className={`${DROP_LINE} absolute inset-x-0 -top-[10px] z-10 h-[13px] gap-x-0.5`}>{children}</div>;
}

/** OVR first, then bonuses, flag last. */
export function PitchCardScore({ children }: { children: ReactNode }) {
  return <div className={`${DROP_LINE} h-[15px] gap-x-0.5 @sm:h-[17px] @sm:gap-x-1`}>{children}</div>;
}

export const PITCH_OVR_CLASS = 'font-display text-[13px] font-bold leading-[15px] @sm:text-sm @sm:leading-[17px]';

/** "+2" next to the OVR: plain on a small pitch, a chip where there is room. */
export const PITCH_DELTA_CLASS =
  'text-[11px] font-bold leading-[15px] @sm:rounded @sm:border @sm:px-0.5 @sm:leading-[13px]';

export const PITCH_NAME_CLASS = 'block w-full truncate font-semibold leading-[14px] text-slate-200 @sm:leading-4';

/**
 * The name on one line; the full name is in the card's tooltip. Without `label` it is the family name. A
 * pitch passes the label of `squadCardNames`, so two players who share a family name can be told apart.
 */
export function PitchCardName({ name, label, className = '' }: { name: string; label?: string; className?: string }) {
  const shown = label ?? playerFamilyName(name);
  return <span className={`${PITCH_NAME_CLASS} ${pitchCardNameSizeClass(shown)} ${className}`}>{shown}</span>;
}

/** Position first, then role and state marks. */
export function PitchCardFoot({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className={`${DROP_LINE} h-[13px] gap-x-1 @sm:h-[14px]`}>
      <span className="text-[11px] font-medium leading-[13px] text-slate-400">{label}</span>
      {children}
    </div>
  );
}

/** One more 13px line under the foot (stamina, age, trade value). */
export function PitchCardExtraLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-[13px] w-full items-center justify-center overflow-hidden text-[11px] leading-none tabular-nums">
      {children}
    </div>
  );
}

/** Detail button: appears on hover or keyboard focus, 24px, inside the card's corner. Touch uses the bar under the pitch. */
export function PitchCardInspectIcon({ label, onInspect, children }: { label: string; onInspect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onInspect();
      }}
      className="absolute right-0 top-0 z-20 hidden h-6 w-6 items-center justify-center rounded-md border border-line-strong bg-panel text-slate-300 opacity-0 transition-opacity duration-150 hover:border-slate-400 hover:text-white focus-visible:opacity-100 group-hover:opacity-100 cursor-pointer sm:pointer-fine:flex"
    >
      {children}
    </button>
  );
}
