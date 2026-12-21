import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import type { Player } from '../../types/player';

/**
 * v12.78 1:1 compare: the player against one teammate on a light six-axis radar with the differences.
 * The same-position teammate comes first and is picked to start with.
 */

interface CompareAxis {
  key: string;
  label: string;
  read: (p: Player) => number;
}

const OUTFIELD_AXES: readonly CompareAxis[] = [
  { key: 'pac', label: '속도', read: (p) => getPlayerAttributes(p).pac },
  { key: 'sho', label: '슈팅', read: (p) => getPlayerAttributes(p).sho },
  { key: 'pas', label: '패스', read: (p) => getPlayerAttributes(p).pas },
  { key: 'dri', label: '드리블', read: (p) => getPlayerAttributes(p).dri },
  { key: 'def', label: '수비', read: (p) => getPlayerAttributes(p).def },
  { key: 'phy', label: '피지컬', read: (p) => getPlayerAttributes(p).phy },
];

const GK_AXES: readonly CompareAxis[] = [
  { key: 'div', label: '다이빙', read: (p) => getPlayerAttributes(p).gk?.div ?? 50 },
  { key: 'han', label: '핸들링', read: (p) => getPlayerAttributes(p).gk?.han ?? 50 },
  { key: 'ref', label: '반사', read: (p) => getPlayerAttributes(p).gk?.ref ?? 50 },
  { key: 'kic', label: '킥', read: (p) => getPlayerAttributes(p).gk?.kic ?? 50 },
  { key: 'pos', label: '위치', read: (p) => getPlayerAttributes(p).gk?.pos ?? 50 },
  { key: 'iq', label: 'IQ', read: (p) => getPlayerAttributes(p).iq },
];

const RADAR_MIN = 40;
const RADAR_MAX = 99;
const SIZE = 148;
const C = SIZE / 2;
const R = 52;

function point(i: number, v: number): [number, number] {
  const t = Math.max(0, Math.min(1, (v - RADAR_MIN) / (RADAR_MAX - RADAR_MIN)));
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6;
  return [C + Math.cos(a) * R * t, C + Math.sin(a) * R * t];
}

function polygon(values: readonly number[]): string {
  return values.map((v, i) => point(i, v).map((n) => n.toFixed(1)).join(',')).join(' ');
}

/** Teammates to compare with: same position line first, then OVR (the player himself left out). */
export function orderComparePool(player: Player, pool: readonly Player[]): Player[] {
  const seen = new Set<string>([player.id]);
  const out: Player[] = [];
  for (const p of pool) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push(p);
  }
  const samePos = (p: Player) =>
    p.mainPositions.some((sp) => player.mainPositions.includes(sp)) ? 0 : p.position === player.position ? 1 : 2;
  return out.sort((a, b) => samePos(a) - samePos(b) || b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
}

export function PlayerComparePanel({
  player,
  pool,
  onSwap,
}: {
  player: Player;
  pool: readonly Player[];
  /** swap the two players' places in the squad (absent = view only) */
  onSwap?: (otherPlayerId: string) => void;
}) {
  const ordered = orderComparePool(player, pool);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const other = ordered.find((p) => p.id === pickedId) ?? ordered[0] ?? null;
  if (!other) {
    return <div className="rounded-lg border border-line bg-canvas p-3 text-[11px] text-slate-500">비교할 선수가 없습니다</div>;
  }
  const axes = player.position === 'GK' && other.position === 'GK' ? GK_AXES : OUTFIELD_AXES;
  const mine = axes.map((a) => a.read(player));
  const theirs = axes.map((a) => a.read(other));
  const ovrDelta = player.ovr - other.ovr;

  return (
    <div id="player-compare-panel" className="space-y-2.5">
      <label className="flex min-w-0 items-center gap-2 text-[11px]">
        <span className="shrink-0 font-bold text-slate-400">비교 대상</span>
        <select
          id="player-compare-select"
          value={other.id}
          onChange={(e) => setPickedId(e.target.value)}
          className="min-w-0 flex-1 rounded-md border border-line-strong bg-panel px-2 py-1.5 text-[11px] font-semibold text-slate-100"
        >
          {ordered.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.mainPositions[0] ?? p.position} · {p.ovr}
            </option>
          ))}
        </select>
      </label>

      <div className="rounded-lg border border-line bg-canvas p-2.5">
        <div className="mb-1 text-[10px] font-semibold text-slate-500">기본 OVR · 기본 능력치</div>
        <div className="flex min-w-0 items-center justify-between gap-2 text-[11px] font-bold">
          <span className="inline-flex min-w-0 items-center gap-1 text-sky-200">
            <span className="h-2 w-2 shrink-0 rounded-sm bg-sky-400" />
            <span className="truncate">{player.name}</span>
            <span className="shrink-0 tabular-nums text-slate-300">{player.ovr}</span>
          </span>
          <span
            className={`shrink-0 tabular-nums ${ovrDelta > 0 ? 'text-emerald-300' : ovrDelta < 0 ? 'text-rose-300' : 'text-slate-400'}`}
          >
            {ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta < 0 ? `−${Math.abs(ovrDelta)}` : '±0'}
          </span>
          <span className="inline-flex min-w-0 items-center justify-end gap-1 text-amber-200">
            <span className="shrink-0 tabular-nums text-slate-300">{other.ovr}</span>
            <span className="truncate">{other.name}</span>
            <span className="h-2 w-2 shrink-0 rounded-sm bg-amber-300" />
          </span>
        </div>

        <div className="mt-1 grid grid-cols-[minmax(0,148px)_minmax(0,1fr)] items-center gap-2">
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-auto w-full max-w-[148px]" role="img" aria-label="능력치 비교">
            {[0.33, 0.66, 1].map((k) => (
              <polygon
                key={k}
                points={polygon(Array.from({ length: 6 }, () => RADAR_MIN + (RADAR_MAX - RADAR_MIN) * k))}
                fill="none"
                stroke="rgb(148 163 184 / 0.18)"
                strokeWidth="1"
              />
            ))}
            {axes.map((a, i) => {
              const [x, y] = point(i, RADAR_MAX);
              const [lx, ly] = [C + (x - C) * 1.24, C + (y - C) * 1.24];
              return (
                <g key={a.key}>
                  <line x1={C} y1={C} x2={x} y2={y} stroke="rgb(148 163 184 / 0.14)" strokeWidth="1" />
                  <text
                    x={lx}
                    y={ly}
                    fontSize="9"
                    fill="rgb(148 163 184)"
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    {a.label}
                  </text>
                </g>
              );
            })}
            <polygon points={polygon(theirs)} fill="rgb(252 211 77 / 0.14)" stroke="rgb(252 211 77 / 0.8)" strokeWidth="1.2" />
            <polygon points={polygon(mine)} fill="rgb(56 189 248 / 0.18)" stroke="rgb(56 189 248 / 0.9)" strokeWidth="1.4" />
          </svg>
          <ul className="min-w-0 space-y-0.5 text-[10.5px] tabular-nums">
            {axes.map((a, i) => {
              const d = mine[i] - theirs[i];
              return (
                <li key={a.key} className="grid grid-cols-[2.6rem_1.6rem_1.6rem_minmax(0,1fr)] items-center gap-1 whitespace-nowrap">
                  <span className="text-slate-400">{a.label}</span>
                  <span className="text-right font-bold text-sky-200">{mine[i]}</span>
                  <span className="text-right text-amber-200/90">{theirs[i]}</span>
                  <span
                    className={`text-right font-bold ${d > 0 ? 'text-emerald-300' : d < 0 ? 'text-rose-300' : 'text-slate-500'}`}
                  >
                    {d > 0 ? `+${d}` : d < 0 ? `−${Math.abs(d)}` : '0'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {onSwap && (
        <button
          id="player-compare-swap-btn"
          type="button"
          onClick={() => onSwap(other.id)}
          className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-md border border-sky-400/45 text-[12px] font-bold whitespace-nowrap text-sky-100 transition-[transform,background-color] duration-150 hover:bg-sky-500/10 active:scale-[0.99] cursor-pointer"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          두 선수 위치 맞교환
        </button>
      )}
    </div>
  );
}
