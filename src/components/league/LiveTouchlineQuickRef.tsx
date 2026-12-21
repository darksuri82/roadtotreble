import {
  ArrowLeftRight,
  Flame,
  HeartHandshake,
  Lock,
  Megaphone,
  Scale,
  Target,
  UserCog,
  UserRound,
  Wind,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { BottomSheet } from '../common/BottomSheet';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { RefTagChips } from '../tactics/RefTagChips';
import { LiveFocusGlyph } from '../tactics/LiveFocusGlyph';
import {
  ENCOURAGE_LIMIT_TAGS,
  ENCOURAGE_REFERENCE,
  FOCUS_REFERENCE,
  MARK_REFERENCE,
  REF_TAG_TONE_CLASS,
  ROLE_SUB_REFERENCE,
  TEMPO_REFERENCE,
  type TouchlineRefEntry,
} from '../tactics/touchlineReference';
import { useDirectionalTab } from '../../hooks/useDirectionalTab';
import type { LiveFocusId } from '../../types/league';

export type QuickRefSection = 'tempo' | 'focus' | 'encourage' | 'mark';

const SECTION_ORDER: readonly QuickRefSection[] = ['tempo', 'focus', 'encourage', 'mark'];

const SECTION_LABEL: Readonly<Record<QuickRefSection, string>> = {
  tempo: '템포',
  focus: '지시',
  encourage: '격려',
  mark: '마크 · 역할',
};

const ICON_CLS = 'h-4 w-4';

function entryIcon(entry: TouchlineRefEntry, dir: 1 | -1): ReactNode {
  switch (entry.id) {
    case 'park':
      return <Lock className={`${ICON_CLS} text-sky-300`} />;
    case 'balanced':
      return <Scale className={`${ICON_CLS} text-slate-300`} />;
    case 'all_out':
      return <Flame className={`${ICON_CLS} text-rose-300`} />;
    case 'mark':
      return <Target className={`${ICON_CLS} text-amber-300`} />;
    case 'lift':
      return <HeartHandshake className={`${ICON_CLS} text-emerald-300`} />;
    case 'demand':
      return <Megaphone className={`${ICON_CLS} text-amber-300`} />;
    case 'calm':
      return <Wind className={`${ICON_CLS} text-sky-300`} />;
    case 'player':
      return <UserRound className={`${ICON_CLS} text-emerald-300`} />;
    case 'role':
      return <UserCog className={`${ICON_CLS} text-sky-300`} />;
    case 'sub':
      return <ArrowLeftRight className={`${ICON_CLS} text-sky-300`} />;
    default: {
      const focus: LiveFocusId = entry.id === 'flank' ? 'flank_top' : (entry.id as LiveFocusId);
      return (
        <span className="text-emerald-300">
          <LiveFocusGlyph focus={focus} dir={dir} />
        </span>
      );
    }
  }
}

function RefRow({ entry, dir, active }: { entry: TouchlineRefEntry; dir: 1 | -1; active: boolean }) {
  return (
    <li
      className={`flex gap-2.5 rounded-md border px-2.5 py-2 ${
        active ? 'border-emerald-400/40 bg-emerald-500/5' : 'border-line bg-raised'
      }`}
    >
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-canvas">
        {entryIcon(entry, dir)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[12.5px] font-extrabold text-white">{entry.name}</span>
          {active && (
            <span className="rounded border border-emerald-400/40 px-1 py-px text-[9.5px] font-bold text-emerald-200">
              사용 중
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-400 break-keep">{entry.oneLine}</p>
        <RefTagChips tags={entry.tags} className="mt-1.5" />
      </div>
    </li>
  );
}

/**
 * v12.83 the broadcast's quick reference: every touchline call with one line and what it buys / costs.
 * A sheet from the bottom on phones (v12.88: the solo pitch pauses while it is open), a card from 640px and a drawer
 * on the right edge from 1024px (over the commentary, clear of the pitch). Rendered
 * where it is opened, so it also shows inside the fullscreen pitch.
 */
export function LiveTouchlineQuickRef({
  open,
  onClose,
  initialSection,
  dir,
  activeIds,
  zClass,
}: {
  open: boolean;
  onClose: () => void;
  initialSection: QuickRefSection;
  /** my side's attacking direction on screen, for the focus pictograms */
  dir: 1 | -1;
  /** the calls in force now (tempo id, focus id, 'mark'), marked 사용 중 */
  activeIds: readonly string[];
  zClass?: string;
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="터치라인 빠른 참고"
      subtitle={
        <span className="inline-flex items-center gap-1">
          <span className={`rounded border px-1 text-[10px] font-bold ${REF_TAG_TONE_CLASS.gain}`}>이득</span>
          <span className={`rounded border px-1 text-[10px] font-bold ${REF_TAG_TONE_CLASS.cost}`}>대가</span>
        </span>
      }
      id="live-touchline-quick-ref"
      zClass={zClass}
      lockScroll={false}
      variant="drawer"
    >
      {open && <QuickRefBody initialSection={initialSection} dir={dir} activeIds={activeIds} />}
    </BottomSheet>
  );
}

function QuickRefBody({
  initialSection,
  dir,
  activeIds,
}: {
  initialSection: QuickRefSection;
  dir: 1 | -1;
  activeIds: readonly string[];
}) {
  const { tab, slideClass, select } = useDirectionalTab(SECTION_ORDER, initialSection);
  const isActive = (e: TouchlineRefEntry) =>
    activeIds.includes(e.id) || (e.id === 'flank' && activeIds.some((a) => a.startsWith('flank')));
  let entries: readonly TouchlineRefEntry[];
  let footer: ReactNode = null;
  if (tab === 'tempo') entries = TEMPO_REFERENCE;
  else if (tab === 'focus') entries = FOCUS_REFERENCE;
  else if (tab === 'encourage') {
    entries = ENCOURAGE_REFERENCE;
    footer = <RefTagChips tags={ENCOURAGE_LIMIT_TAGS} className="mt-2" />;
  } else entries = [MARK_REFERENCE, ...ROLE_SUB_REFERENCE];
  return (
    <div className="space-y-2.5">
      <SegmentedTabs
        items={SECTION_ORDER.map((id) => ({ id, label: SECTION_LABEL[id], buttonId: `live-quick-ref-${id}` }))}
        value={tab}
        onChange={select}
        ariaLabel="참고 항목"
        size="sm"
        tone="emerald"
      />
      <div key={tab} className={slideClass}>
        <ul className="space-y-1.5">
          {entries.map((e) => (
            <RefRow key={e.id} entry={e} dir={dir} active={isActive(e)} />
          ))}
        </ul>
        {footer}
      </div>
    </div>
  );
}
