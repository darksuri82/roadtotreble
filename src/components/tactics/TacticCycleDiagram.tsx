import { TACTIC_LIST, TACTICS } from '../../engine/tacticEngine';
import type { TacticId } from '../../types/league';

/**
 * v12.83 the tactic matchups as a cycle: each arrow runs from the tactic to the one it beats (read from
 * the tactic data's `strongAgainst`), balanced sits in the middle with no edge either way. Tapping a
 * node picks it; its arrows light up (green = it wins there, amber = it loses there).
 */

/** why the arrow wins, keyed by the side that wins (the four clashes of the zone battle) */
export const TACTIC_CLASH_REASON: Readonly<Partial<Record<TacticId, string>>> = {
  possession: '측면 고립',
  wingplay: '블록 벌리기',
  counter: '뒷공간 침투',
  gegenpressing: '압박 덫',
};

const VB_W = 300;
const VB_H = 236;
const CX = 150;
const CY = 118;
const RING = [
  { x: 150, y: 32 },
  { x: 262, y: 118 },
  { x: 150, y: 204 },
  { x: 38, y: 118 },
] as const;
const NODE_R = 30;

/** the tactic each one beats (none for balanced) */
export function beatsOf(id: TacticId): TacticId | null {
  const me = TACTICS[id];
  return TACTIC_LIST.find((t) => t.id !== id && t.shortName === me.strongAgainst)?.id ?? null;
}

/** the tactic that beats it */
export function beatenBy(id: TacticId): TacticId | null {
  return TACTIC_LIST.find((t) => beatsOf(t.id) === id)?.id ?? null;
}

/** the cycle in order (each one beats the next), starting from the first tactic of the list */
function cycleOrder(): TacticId[] {
  const start = TACTIC_LIST.find((t) => beatsOf(t.id) !== null)?.id;
  if (!start) return [];
  const out: TacticId[] = [];
  let cur: TacticId | null = start;
  while (cur && !out.includes(cur) && out.length < RING.length) {
    out.push(cur);
    cur = beatsOf(cur);
  }
  return out;
}

const ORDER = cycleOrder();
const POS: Partial<Record<TacticId, { x: number; y: number }>> = Object.fromEntries(
  ORDER.map((id, i) => [id, RING[i]]),
);
const CENTRE_ID: TacticId | undefined = TACTIC_LIST.find((t) => !ORDER.includes(t.id))?.id;

function edgePath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const ox = mid.x - CX;
  const oy = mid.y - CY;
  const olen = Math.max(1, Math.hypot(ox, oy));
  const nx = ox / olen;
  const ny = oy / olen;
  // leave the rims clear (a little more room at the arrow head) and bow the line outward
  const s = { x: a.x + ux * (NODE_R + 4) + nx * 6, y: a.y + uy * (NODE_R + 4) + ny * 6 };
  const e = { x: b.x - ux * (NODE_R + 9) + nx * 6, y: b.y - uy * (NODE_R + 9) + ny * 6 };
  const c = { x: mid.x + nx * 22, y: mid.y + ny * 22 };
  const label = { x: mid.x + nx * 24, y: mid.y + ny * 24 };
  const f = (v: number) => v.toFixed(1);
  return { d: `M${f(s.x)},${f(s.y)} Q${f(c.x)},${f(c.y)} ${f(e.x)},${f(e.y)}`, label };
}

interface TacticCycleDiagramProps {
  mine: TacticId;
  selected: TacticId;
  onSelect: (id: TacticId) => void;
  opponent?: TacticId | null;
  className?: string;
}

export function TacticCycleDiagram({ mine, selected, onSelect, opponent = null, className = '' }: TacticCycleDiagramProps) {
  const edges = ORDER.map((from) => {
    const to = beatsOf(from);
    const a = POS[from];
    const b = to ? POS[to] : undefined;
    if (!to || !a || !b) return null;
    const state = selected === from ? 'win' : selected === to ? 'lose' : 'idle';
    return { from, to, state, ...edgePath(a, b) };
  }).filter((e): e is NonNullable<typeof e> => e !== null);

  const nodeIds: TacticId[] = CENTRE_ID ? [...ORDER, CENTRE_ID] : ORDER;
  const posOf = (id: TacticId) => POS[id] ?? { x: CX, y: CY };

  return (
    <div className={`relative mx-auto w-full max-w-[320px] ${className}`} style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          {(['idle', 'win', 'lose'] as const).map((k) => (
            <marker
              key={k}
              id={`tcd-head-${k}`}
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={k === 'win' ? '#34d399' : k === 'lose' ? '#fbbf24' : '#475569'} />
            </marker>
          ))}
        </defs>
        {/* the quiet middle: balanced has no edge either way */}
        <circle cx={CX} cy={CY} r={44} fill="none" stroke="rgba(148,163,184,0.16)" strokeDasharray="3 4" />
        {edges.map((e) => (
          <g key={`${e.from}-${e.to}`}>
            <path
              d={e.d}
              fill="none"
              stroke={e.state === 'win' ? '#34d399' : e.state === 'lose' ? '#fbbf24' : 'rgba(148,163,184,0.32)'}
              strokeWidth={e.state === 'idle' ? 1.6 : 2.4}
              strokeLinecap="round"
              markerEnd={`url(#tcd-head-${e.state})`}
            />
            <text
              x={e.label.x}
              y={e.label.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="10"
              fontWeight="700"
              fill={e.state === 'win' ? '#a7f3d0' : e.state === 'lose' ? '#fde68a' : '#7a8aa1'}
              stroke="#0e141d"
              strokeWidth="3"
              paintOrder="stroke"
            >
              {TACTIC_CLASH_REASON[e.from] ?? ''}
            </text>
          </g>
        ))}
      </svg>
      {nodeIds.map((id) => {
        const p = posOf(id);
        const isMine = id === mine;
        const isOpp = id === opponent;
        const isSel = id === selected;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSel}
            aria-label={`${TACTICS[id].shortName}${isMine ? ' (내 전술)' : ''}${isOpp ? ' (상대 전술)' : ''}`}
            onClick={() => onSelect(id)}
            className={`absolute flex h-[22%] min-h-11 aspect-square -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border text-[11px] font-black leading-none cursor-pointer ${
              isMine
                ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                : isOpp
                  ? 'border-amber-400/60 border-dashed bg-amber-500/10 text-amber-100'
                  : 'border-line-strong bg-panel text-slate-200 hover:border-slate-400'
            } ${isSel ? 'ring-2 ring-sky-400/60 ring-offset-2 ring-offset-panel' : ''}`}
            style={{ left: `${(p.x / VB_W) * 100}%`, top: `${(p.y / VB_H) * 100}%` }}
          >
            <span>{TACTICS[id].shortName}</span>
            {(isMine || isOpp) && (
              <span className={`mt-0.5 text-[11px] tracking-tighter font-bold ${isMine ? 'text-emerald-300' : 'text-amber-300'}`}>
                {isMine ? '내 전술' : '상대'}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
