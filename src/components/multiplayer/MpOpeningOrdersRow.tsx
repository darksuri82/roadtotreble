import { Flame, Lock, Scale } from 'lucide-react';
import type { LiveTempoMode, LiveTouchlineDirectives } from '../../types/league';
import { LIVE_FOCUS_UI, LiveFocusGlyph } from '../tactics/LiveFocusGlyph';

const TEMPO_OPTIONS: readonly { id: LiveTempoMode; label: string; activeCls: string }[] = [
  { id: 'park', label: '잠그기', activeCls: 'bg-sky-500/15 text-sky-200 border border-sky-400/50' },
  { id: 'balanced', label: '균형', activeCls: 'bg-hover text-white border border-line-strong' },
  { id: 'all_out', label: '총공세', activeCls: 'bg-rose-500/[0.12] text-rose-200 border border-rose-500/40' },
];

const TEMPO_ICON = { park: Lock, balanced: Scale, all_out: Flame } as const;

/** The opening tempo label with the same line icon as the in-match console. */
export function MpTempoLabel({ id, label }: { id: LiveTempoMode; label: string }) {
  const Icon = TEMPO_ICON[id];
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

/**
 * v12.77 the blind pre-match orders of a synced friend match: the opening tempo and one focus (a mark
 * needs the reveal, so it is never set here).
 */
export function MpOpeningOrdersRow({
  directives,
  locked,
  attackDir,
  onChange,
}: {
  directives: LiveTouchlineDirectives;
  locked: boolean;
  attackDir: 1 | -1;
  onChange: (next: LiveTouchlineDirectives) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-2.5 py-1.5">
        <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">경기 시작 템포</span>
        <div className="inline-flex items-center rounded-lg border border-line p-0.5" role="group" aria-label="경기 시작 템포">
          {TEMPO_OPTIONS.map((opt) => {
            const active = directives.tempo === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={locked}
                aria-pressed={active}
                onClick={() => onChange({ tempo: opt.id, manMark: null, focus: directives.focus ?? null })}
                className={`min-h-9 rounded-md px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 ${
                  active ? opt.activeCls : 'border border-transparent text-slate-400 hover:text-slate-200'
                } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <MpTempoLabel id={opt.id} label={opt.label} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1.5 rounded-md bg-canvas px-2.5 py-1.5 sm:flex-row sm:items-center">
        <span className="shrink-0 text-[11px] font-bold text-slate-400">시작 지시</span>
        <div className="grid w-full min-w-0 grid-cols-5 gap-1 sm:w-auto sm:flex-1" role="group" aria-label="경기 시작 지시">
          {LIVE_FOCUS_UI.map((opt) => {
            const active = directives.focus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.title}
                aria-pressed={active}
                disabled={locked}
                onClick={() =>
                  onChange({
                    ...directives,
                    manMark: null,
                    focus: directives.focus === opt.id ? null : opt.id,
                  })
                }
                className={`flex min-h-9 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border px-0.5 py-1 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-200'
                    : 'border-line bg-panel text-slate-400 hover:border-line-strong hover:text-slate-200'
                } ${locked ? '' : 'cursor-pointer'}`}
              >
                <LiveFocusGlyph focus={opt.id} dir={attackDir} />
                <span className="whitespace-nowrap text-[10.5px] font-bold leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
