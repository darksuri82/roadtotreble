import { ChevronDown, RotateCcw } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import {
  describeTeamStyleColour,
  describeTeamStyleTraits,
  evaluateTeamStyleSquadStrain,
  isNeutralTeamStyle,
  resolveTeamStyleLevels,
  STYLE_STRAIN_SHOW,
  TACTIC_STYLE_PRESETS,
  TEAM_STYLE_AXIS_META,
  teamStyleLevelLabel,
} from '../../engine/teamStyleEngine';
import { TACTICS } from '../../engine/tacticEngine';
import type { TacticId } from '../../types/league';
import type { Player } from '../../types/player';
import {
  TEAM_STYLE_AXES,
  TEAM_STYLE_DETAIL_AXES,
  TEAM_STYLE_MAX_LEVEL,
  TEAM_STYLE_MIN_LEVEL,
  type TeamStyleAxisId,
  type TeamStyleLevels,
  type TeamStyleTweaks,
} from '../../types/tactics';
import { InfoHelpButton } from '../common/InfoHelpButton';

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Colours (restrained HUD accents: emerald = ball, sky = back line, amber = press / tempo)
// ─────────────────────────────────────────────────────────────────────────────────────────────
const C_TURF = '#0b1712';
const C_LINE = 'rgba(148,163,184,0.22)';
const C_BALL = '#34d399';
const C_BACK = '#38bdf8';
const C_PRESS = '#fbbf24';
const C_DOT = '#cbd5e1';

const LEVELS: readonly number[] = [-2, -1, 0, 1, 2];
const DETAIL_LEVELS: readonly number[] = [-1, 0, 1];

/** Small deterministic jitter in [-1, 1] (the picture never flickers between renders). */
function jitter(i: number, salt: number): number {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** Zig-zag pass path from a to b in `hops` passes (1 = one long ball). */
function passPath(ax: number, ay: number, bx: number, by: number, hops: number, amp: number): string {
  if (hops <= 1) {
    const mx = (ax + bx) / 2;
    const my = Math.min(ay, by) - amp * 1.6;
    return `M${ax},${ay} Q${mx},${my} ${bx},${by}`;
  }
  const pts: string[] = [`M${ax},${ay}`];
  for (let i = 1; i <= hops; i += 1) {
    const t = i / hops;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t + (i < hops ? (i % 2 === 0 ? -amp : amp) : 0);
    pts.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The team colour map: one mini-pitch that draws all five axes at once (attacking left -> right)
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface TeamStyleMapProps {
  levels: TeamStyleLevels;
  className?: string;
  /** compact: no dots / rails, for the small fingerprint */
  compact?: boolean;
  title?: string;
}

export function TeamStyleMap({ levels, className = '', compact = false, title }: TeamStyleMapProps) {
  const uid = useId().replace(/:/g, '');
  const p = levels.passing;
  const w = levels.width;
  const t = levels.tempo;
  const b = levels.block;
  const f = levels.freedom;

  // width: the channels the side attacks through
  const bandHalf = 15 + (w + 2) * 8.5; // 15..49
  // block: back line and press line
  const backX = 24 + (b + 2) * 10.5; // 24..66
  const pressX = backX + 28 + b * 3;
  // passing: hops from the back to the box
  const hops = [6, 4, 3, 2, 1][p + 2];
  const amp = [6, 7, 8, 7, 8][p + 2];
  const ax = backX + 6;
  const ay = 64;
  const bx = 147;
  const by = 41;
  // tempo: chevrons lit (1..5)
  const lit = t + 3;
  // freedom: jitter amplitude and discipline rails
  const jit = [0, 1.2, 2.6, 4.6, 6.8][f + 2];
  const widthScale = 0.66 + (w + 2) * 0.1;
  const lines: { x: number; ys: number[] }[] = [
    { x: backX, ys: [22, 40, 60, 78] },
    { x: backX + 24, ys: [30, 50, 70] },
    { x: backX + 50, ys: [24, 50, 76] },
  ];
  let k = 0;
  const dots = lines.flatMap((ln, li) =>
    ln.ys.map((y0) => {
      k += 1;
      const yy = 50 + (y0 - 50) * (li === 0 ? 1 : widthScale);
      return {
        x: ln.x + jitter(k, 1) * jit,
        y: yy + jitter(k, 2) * jit,
        li,
      };
    }),
  );

  return (
    <svg
      viewBox="0 0 160 100"
      className={`block w-full h-auto ${className}`}
      role="img"
      aria-label={title ?? describeTeamStyleColour(levels)}
    >
      <defs>
        <marker
          id={`ts-arrow-${uid}`}
          viewBox="0 0 8 8"
          refX="6"
          refY="4"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0,0 L8,4 L0,8 z" fill={C_BALL} />
        </marker>
      </defs>
      <rect x="1" y="1" width="158" height="98" rx="5" fill={C_TURF} stroke={C_LINE} />
      {[0, 2, 4, 6].map((i) => (
        <rect key={i} x={1 + i * 19.75} y="1" width="19.75" height="98" fill="rgba(16,185,129,0.03)" />
      ))}
      {/* pitch markings */}
      <line x1="80" y1="1" x2="80" y2="99" stroke={C_LINE} />
      <circle cx="80" cy="50" r="11" fill="none" stroke={C_LINE} />
      <rect x="1" y="29" width="20" height="42" fill="none" stroke={C_LINE} />
      <rect x="139" y="29" width="20" height="42" fill="none" stroke={C_LINE} />

      {/* width: the attacking channels */}
      <rect
        x="56"
        y={50 - bandHalf}
        width="100"
        height={bandHalf * 2}
        fill="rgba(52,211,153,0.07)"
      />
      <line x1="56" y1={50 - bandHalf} x2="156" y2={50 - bandHalf} stroke="rgba(52,211,153,0.4)" strokeDasharray="3 3" />
      <line x1="56" y1={50 + bandHalf} x2="156" y2={50 + bandHalf} stroke="rgba(52,211,153,0.4)" strokeDasharray="3 3" />

      {/* block: space behind the line, back line, press line */}
      <rect x="1" y="1" width={Math.max(0, backX - 1)} height="98" rx="5" fill="rgba(56,189,248,0.045)" />
      <line x1={backX} y1="8" x2={backX} y2="92" stroke={C_BACK} strokeWidth="1.4" />
      <line x1={pressX} y1="12" x2={pressX} y2="88" stroke={C_PRESS} strokeOpacity="0.7" strokeDasharray="2 3" />

      {/* freedom: discipline rails or roam loops */}
      {!compact && f <= -1 &&
        lines.map((ln, i) => (
          <line
            key={`rail-${i}`}
            x1={ln.x}
            y1="14"
            x2={ln.x}
            y2="86"
            stroke="rgba(203,213,225,0.16)"
            strokeDasharray={f <= -2 ? '0' : '1 2'}
          />
        ))}
      {!compact &&
        dots.map((d, i) => (
          <circle key={`dot-${i}`} cx={d.x} cy={d.y} r="2.6" fill={C_DOT} fillOpacity={d.li === 0 ? 0.55 : 0.8} />
        ))}
      {!compact && f >= 1 && (
        <g fill="none" stroke={C_DOT} strokeOpacity="0.55" strokeWidth="0.9">
          <path d={`M${backX + 26},${36} q 9,-10 18,-2`} />
          {f >= 2 && <path d={`M${backX + 28},${66} q 10,9 20,1`} />}
        </g>
      )}

      {/* passing: from the back to the box */}
      <path
        d={passPath(ax, ay, bx, by, hops, amp)}
        fill="none"
        stroke={C_BALL}
        strokeWidth={hops <= 1 ? 1.8 : 1.4}
        strokeLinejoin="round"
        strokeLinecap="round"
        markerEnd={`url(#ts-arrow-${uid})`}
      />
      <circle cx={ax} cy={ay} r="2.2" fill={C_BALL} />

      {/* tempo: chevrons (top right) */}
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={`chev-${i}`}
          d={`M${118 + i * 7},6 l4,4 l-4,4`}
          fill="none"
          stroke={C_PRESS}
          strokeOpacity={i < lit ? 0.9 : 0.16}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Per-axis glyphs for the five-notch selectors (drawn in currentColor)
// ─────────────────────────────────────────────────────────────────────────────────────────────

function AxisGlyph({ axis, level }: { axis: TeamStyleAxisId; level: number }) {
  const i = level + 2;
  let body: ReactNode = null;
  if (axis === 'passing') {
    const hops = [5, 4, 3, 2, 1][i];
    body = (
      <>
        <path
          d={passPath(4, 14, 25, 6, hops, 2.6)}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path d="M22.5,4.2 L26.5,5.6 L23.6,8.6 z" fill="currentColor" />
      </>
    );
  } else if (axis === 'width') {
    const h = [3, 6, 9, 12, 15][i];
    body = (
      <>
        <rect x="2" y="2" width="26" height="16" rx="2" fill="none" stroke="currentColor" strokeOpacity="0.45" />
        <rect x="2.5" y={10 - h / 2} width="25" height={h} fill="currentColor" fillOpacity="0.35" />
      </>
    );
  } else if (axis === 'tempo') {
    const n = i + 1;
    body = (
      <>
        {Array.from({ length: 5 }, (_, c) => (
          <path
            key={c}
            d={`M${4 + c * 5},6 l4,4 l-4,4`}
            fill="none"
            stroke="currentColor"
            strokeOpacity={c < n ? 1 : 0.2}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </>
    );
  } else if (axis === 'block') {
    const x = [7, 11, 15, 19, 23][i];
    body = (
      <>
        <rect x="2" y="2" width="26" height="16" rx="2" fill="none" stroke="currentColor" strokeOpacity="0.45" />
        <rect x="2.5" y="2.5" width={x - 2.5} height="15" fill="currentColor" fillOpacity="0.14" />
        <line x1={x} y1="3" x2={x} y2="17" stroke="currentColor" strokeWidth="1.6" />
      </>
    );
  } else {
    const amp = [0, 0.7, 1.5, 2.4, 3.2][i];
    const base = [
      [8, 6],
      [15, 6],
      [22, 6],
      [8, 14],
      [15, 14],
      [22, 14],
    ];
    body = (
      <>
        {base.map(([bx, by], d) => (
          <circle
            key={d}
            cx={bx + jitter(d + 1, 7) * amp}
            cy={by + jitter(d + 1, 9) * amp}
            r="1.7"
            fill="currentColor"
          />
        ))}
        {level <= -2 && (
          <>
            <line x1="4" y1="6" x2="26" y2="6" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
            <line x1="4" y1="14" x2="26" y2="14" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
          </>
        )}
      </>
    );
  }
  return (
    <svg viewBox="0 0 30 20" className="h-[18px] w-[27px]" aria-hidden="true">
      {body}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Compact fingerprint (map + colour name) for match day / dashboards
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface TeamStyleFingerprintProps {
  tactic: TacticId;
  tweaks?: TeamStyleTweaks | null;
  caption?: string;
  className?: string;
}

export function TeamStyleFingerprint({ tactic, tweaks, caption, className = '' }: TeamStyleFingerprintProps) {
  const levels = resolveTeamStyleLevels(tactic, tweaks);
  const colour = describeTeamStyleColour(levels);
  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <div className="w-[64px] shrink-0">
        <TeamStyleMap levels={levels} compact title={colour} />
      </div>
      <div className="min-w-0">
        {caption && <div className="text-[10px] font-semibold text-slate-500 truncate">{caption}</div>}
        <div className="text-[11px] font-bold text-slate-200 break-keep leading-snug">{colour}</div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// The editor: one picture + five rows of glyph notches
// ─────────────────────────────────────────────────────────────────────────────────────────────

interface TeamStylePanelProps {
  tactic: TacticId;
  tweaks?: TeamStyleTweaks | null;
  starters: readonly (Player | null)[];
  locked?: boolean;
  defaultOpen?: boolean;
  onSetAxis: (axis: TeamStyleAxisId, level: number) => void;
  onReset: () => void;
}

export function TeamStylePanel({
  tactic,
  tweaks,
  starters,
  locked = false,
  defaultOpen = true,
  onSetAxis,
  onReset,
}: TeamStylePanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const levels = resolveTeamStyleLevels(tactic, tweaks);
  const preset = TACTIC_STYLE_PRESETS[tactic] ?? TACTIC_STYLE_PRESETS.balanced;
  const neutral = isNeutralTeamStyle(tweaks);
  const colour = describeTeamStyleColour(levels);
  const traits = describeTeamStyleTraits(levels);
  const strain = evaluateTeamStyleSquadStrain(levels, starters).find((s) => s.severity >= STYLE_STRAIN_SHOW);
  const tacticName = TACTICS[tactic]?.shortName ?? TACTICS[tactic]?.name ?? '';

  return (
    <section
      id="team-style-panel"
      className={`rounded-lg border border-line bg-panel ${locked ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          {!open && (
            <span className="w-[46px] shrink-0">
              <TeamStyleMap levels={levels} compact title={colour} />
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold text-slate-400">
              팀 스타일
              <span className="ml-1.5 text-slate-500">{tacticName} 기반</span>
            </span>
            <span className="block text-xs font-bold text-white break-keep leading-snug">{colour}</span>
          </span>
          <ChevronDown
            className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
        {!neutral && (
          <button
            id="team-style-reset-btn"
            type="button"
            disabled={locked}
            onClick={onReset}
            title={`${tacticName} 기본값으로`}
            className="btn-ghost min-h-8 shrink-0 gap-1 px-2 py-1 text-[10.5px] whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            기본값
          </button>
        )}
        <InfoHelpButton
          title="팀 스타일"
          guideTab="tactics"
          guideSection="guide-tactics-team-style"
          items={[
            '기본 전술을 고르면 다섯 축이 그 전술의 기본값으로 맞춰지고, 여기서 한 칸씩 팀 색깔을 조정합니다.',
            '능력치 보너스는 없습니다. 패스 길이·폭·템포·라인 높이·자유도가 2D 경기의 움직임과 공간·체력에 그대로 반영됩니다.',
            '자유도는 기본값까지 팀 패턴과 간격이 먼저이고, 최대 단계에서 개인 돌파·개인기가 크게 늘어납니다. 누가 직접 가는지는 선수 스타일·포지션·전술이 정합니다.',
            '빠르지 않은 수비진의 높은 라인, 체력이 낮은 스쿼드의 쉼 없는 압박처럼 스쿼드와 맞지 않는 조합은 경기 안에서 자연스럽게 대가를 치릅니다.',
            '세부 지시 — 볼 잃은 뒤: 역압박은 되찾으러 가는 시간이 길어지고(체력 소모), 재정비는 곧바로 대형으로 돌아갑니다. 마무리: 과감한 슈팅은 박스 밖 슈팅·얼리 크로스가, 만들어 넣기는 컷백·마지막 연계가 늘어납니다. 코너킥: 박스 경합은 문전 혼전, 숏 코너는 2대1 전개가 늘어납니다.',
          ]}
        />
      </div>

      {open && (
        <div className="border-t border-line px-3 pb-3 pt-2.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,13.5rem)_minmax(0,1fr)]">
            <div className="space-y-2">
              <div className="rounded-md border border-line bg-canvas p-1">
                <TeamStyleMap levels={levels} />
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10.5px] leading-snug sm:grid-cols-1">
                <ul className="space-y-0.5">
                  {traits.strengths.map((s) => (
                    <li key={s} className="flex gap-1 text-slate-300 break-keep">
                      <span className="font-black text-emerald-400">+</span>
                      {s}
                    </li>
                  ))}
                </ul>
                <ul className="space-y-0.5">
                  {traits.risks.map((s) => (
                    <li key={s} className="flex gap-1 text-slate-400 break-keep">
                      <span className="font-black text-amber-400">−</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-1.5">
              {TEAM_STYLE_AXES.map((axis) => {
                const meta = TEAM_STYLE_AXIS_META[axis];
                const current = levels[axis];
                return (
                  <div key={axis} className="flex items-center gap-2">
                    <div className="w-[62px] shrink-0">
                      <div className="text-[10.5px] font-bold text-slate-300 break-keep">{meta.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{teamStyleLevelLabel(axis, current)}</div>
                    </div>
                    <div
                      className="grid min-w-0 flex-1 grid-cols-5 gap-1"
                      role="radiogroup"
                      aria-label={meta.name}
                    >
                      {LEVELS.map((lv) => {
                        const selected = current === lv;
                        const isPreset = preset[axis] === lv;
                        return (
                          <button
                            key={lv}
                            id={`team-style-${axis}-${lv + 2}`}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={locked || lv < TEAM_STYLE_MIN_LEVEL || lv > TEAM_STYLE_MAX_LEVEL}
                            title={`${meta.name} · ${teamStyleLevelLabel(axis, lv)}${isPreset ? ' (기본)' : ''}`}
                            onClick={() => onSetAxis(axis, lv)}
                            className={`relative flex h-9 min-w-0 items-center justify-center rounded-md border transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${
                              selected
                                ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300'
                                : 'border-line bg-canvas text-slate-500 hover:border-line-strong hover:text-slate-300'
                            }`}
                          >
                            <AxisGlyph axis={axis} level={lv} />
                            {isPreset && (
                              <span
                                aria-hidden="true"
                                className={`absolute bottom-[3px] left-1/2 h-[2px] w-3 -translate-x-1/2 rounded-sm ${
                                  selected ? 'bg-emerald-300/70' : 'bg-sky-400/55'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between pl-[70px] text-[9.5px] text-slate-500">
                <span>낮음</span>
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className="inline-block h-[2px] w-3 rounded-sm bg-sky-400/55" />
                  기본
                </span>
                <span>높음</span>
              </div>

              <div id="team-style-detail-orders" className="mt-1 space-y-1.5 border-t border-line pt-2">
                <div className="text-[10px] font-semibold text-slate-500">세부 지시</div>
                {TEAM_STYLE_DETAIL_AXES.map((axis) => {
                  const meta = TEAM_STYLE_AXIS_META[axis];
                  const current = levels[axis];
                  return (
                    <div key={axis} className="flex items-center gap-2">
                      <div className="w-[62px] shrink-0 text-[10.5px] font-bold text-slate-300 break-keep">{meta.name}</div>
                      <div className="grid min-w-0 flex-1 grid-cols-3 gap-1" role="radiogroup" aria-label={meta.name}>
                        {DETAIL_LEVELS.map((lv) => {
                          const selected = current === lv;
                          const isPreset = preset[axis] === lv;
                          const label = teamStyleLevelLabel(axis, lv);
                          return (
                            <button
                              key={lv}
                              id={`team-style-${axis}-${lv + 1}`}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              disabled={locked}
                              title={`${meta.name} · ${label}${isPreset ? ' (기본)' : ''}`}
                              onClick={() => onSetAxis(axis, lv)}
                              className={`relative flex h-8 min-w-0 items-center justify-center rounded-md border px-1 text-[10.5px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${
                                selected
                                  ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300'
                                  : 'border-line bg-canvas text-slate-500 hover:border-line-strong hover:text-slate-300'
                              }`}
                            >
                              <span className="truncate">{label}</span>
                              {isPreset && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute bottom-[3px] left-1/2 h-[2px] w-3 -translate-x-1/2 rounded-sm ${
                                    selected ? 'bg-emerald-300/70' : 'bg-sky-400/55'
                                  }`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {strain && (
            <div className="mt-2.5 border-l-2 border-amber-400/60 pl-2 text-[10.5px] text-amber-200/90 break-keep">
              {strain.text}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
