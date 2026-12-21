import { Radar } from 'lucide-react';
import {
  FIELD_ATTR_META,
  getEffectivePlayerAttributes,
  getPlayerArchetypeProfile,
  GK_ATTR_META,
  readFieldAttr,
  readGoalkeeperAttr,
} from '../../engine/attributeEngine';
import type { Player } from '../../types/player';

interface PlayerSubAttributesCardProps {
  player: Player;
  effectiveOvr?: number;
}

const ATTR_TOOLTIPS: Record<string, string> = {
  IQ: 'IQ(판단·침착): 선택지 판단과 판단 속도, 압박 속 침착성 (시야·패스 범위는 PAS)',
  PAC: 'PAC(속도): 가속·최고 속도 — 침투·추격·역습',
  PHY: 'PHY(피지컬): 힘·몸싸움·밸런스·점프 — 어깨 경합·볼 지키기·공중 경합',
};

function statTextColor(val: number): string {
  if (val >= 92) return 'text-cyan-300';
  if (val >= 85) return 'text-emerald-300';
  if (val >= 76) return 'text-amber-300';
  return 'text-slate-400';
}

function statBarColor(val: number): string {
  if (val >= 92) return 'bg-cyan-400';
  if (val >= 85) return 'bg-emerald-400';
  if (val >= 76) return 'bg-amber-400';
  return 'bg-slate-500';
}

export function PlayerSubAttributesCard({
  player,
  effectiveOvr,
}: PlayerSubAttributesCardProps) {
  const attrs = getEffectivePlayerAttributes(player, effectiveOvr);
  const archetype = getPlayerArchetypeProfile(player);
  const isGk = player.position === 'GK' && Boolean(attrs.gk);

  // v12.53.0: 필드 9대(속도 PAC / 피지컬 PHY 분리 · 정9각 레이더 · 3×3) / GK 6대(정6각 레이더 · 3×2), 마지막 = IQ(판단/침착)
  const items: { key: string; label: string; value: number }[] = isGk
    ? GK_ATTR_META.map((m) => ({
        key: m.shortLabel,
        label: m.fullLabel,
        value: readGoalkeeperAttr(attrs, m.key),
      }))
    : FIELD_ATTR_META.map((m) => ({
        key: m.shortLabel,
        label: m.fullLabel,
        value: readFieldAttr(attrs, m.key),
      }));

  // Compact SVG polygon radar chart (40..99 scale)
  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 48;
  const count = items.length;

  const pointAt = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const gridLevels = [0.33, 0.66, 1.0];
  const dataPoints = items.map((it, idx) => {
    const norm = Math.max(0.15, Math.min(1, (it.value - 35) / 64));
    return pointAt(idx, norm);
  });
  const polygonStr = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-3">
      {/* Header + Archetype Tag */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
          <Radar className="h-3.5 w-3.5 text-emerald-400" />
          <span>세부 능력치 프로필</span>
          {effectiveOvr !== undefined && effectiveOvr !== player.ovr && (
            <span className="text-[10px] font-semibold text-slate-400">
              (실효 OVR {effectiveOvr} 반영)
            </span>
          )}
        </div>
        <span
          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold ${archetype.badgeClass}`}
        >
          {archetype.tag}
        </span>
      </div>

      {/* Radar Chart + Stat Bars */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[152px_1fr] items-center">
        <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-panel py-1.5">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="overflow-visible"
            aria-label={`${player.name} 세부 능력치 레이더 차트`}
          >
            {/* Background web */}
            {gridLevels.map((lvl) => {
              const ring = items
                .map((_, idx) => {
                  const pt = pointAt(idx, lvl);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon
                  key={lvl}
                  points={ring}
                  fill="none"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Axis lines */}
            {items.map((it, idx) => {
              const end = pointAt(idx, 1);
              return (
                <line
                  key={it.key}
                  x1={cx}
                  y1={cy}
                  x2={end.x}
                  y2={end.y}
                  stroke="rgba(148,163,184,0.15)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Data polygon */}
            <polygon
              points={polygonStr}
              fill={
                player.isLegend
                  ? 'rgba(251, 191, 36, 0.24)'
                  : 'rgba(16, 185, 129, 0.24)'
              }
              stroke={player.isLegend ? '#fbbf24' : '#34d399'}
              strokeWidth="1.8"
            />

            {/* Data vertices */}
            {dataPoints.map((pt, idx) => (
              <circle
                key={items[idx].key}
                cx={pt.x}
                cy={pt.y}
                r="2.4"
                fill={player.isLegend ? '#fde68a' : '#6ee7b7'}
              />
            ))}

            {/* Axis labels */}
            {items.map((it, idx) => {
              const lbl = pointAt(idx, 1.25);
              return (
                <text
                  key={it.key}
                  x={lbl.x}
                  y={lbl.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={it.key === 'IQ' ? '#7dd3fc' : '#94a3b8'}
                  fontSize="9"
                  fontWeight="700"
                >
                  {it.key}
                </text>
              );
            })}
          </svg>
        </div>

        <div
          className={`grid gap-x-3 gap-y-1.5 tabular-nums ${isGk ? 'grid-cols-2' : 'grid-cols-3'}`}
        >
          {items.map((it) => {
            const pct = Math.max(8, Math.min(100, ((it.value - 35) / 64) * 100));
            const isIq = it.key === 'IQ';
            return (
              <div
                key={it.key}
                className="min-w-0 space-y-0.5"
                title={ATTR_TOOLTIPS[it.key]}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="flex min-w-0 items-center gap-1 text-slate-300">
                    <span
                      className={`inline-block w-7 shrink-0 font-mono text-[10px] font-bold ${isIq ? 'text-sky-300' : 'text-slate-400'}`}
                    >
                      {it.key}
                    </span>
                    <span className="truncate text-[10px] text-slate-400" title={it.label}>{it.label.split('/')[0]}</span>
                  </span>
                  <span className={`font-display text-xs font-extrabold ${statTextColor(it.value)}`}>
                    {it.value}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised/90">
                  <div
                    className={`h-full rounded-full ${statBarColor(it.value)}`}
                    style={{ width: `${pct.toFixed(0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Concise archetype trait summary */}
      <p className="text-[11px] leading-snug text-slate-400 border-t border-line pt-2">
        {archetype.description}
      </p>
    </div>
  );
}
