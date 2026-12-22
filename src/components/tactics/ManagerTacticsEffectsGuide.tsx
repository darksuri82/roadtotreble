import { Brain, ChevronRight, Flame, HeartHandshake, Lock, Megaphone, ShieldAlert, Sparkles, Target, UserRound } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import {
  ENCOURAGE_EFFECT_MINUTES,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_MAX,
} from '../../engine/liveMoraleEngine';
import {
  COMMAND_SWITCH_EFFICIENCY_SPAN,
  commandPercent,
  MANAGER_COMMAND_AXES,
  MANAGER_COMMAND_AXIS_LABEL,
  MANAGER_COMMAND_BASE,
  MANAGER_COMMAND_MAX,
  managerCommandGrade,
  resolveAssistantStaminaFlag,
  resolveCrisisSwitchEfficiency,
  resolveEncouragementEfficiency,
  resolveManagerCommandProfile,
  resolveMoraleRecoveryRate,
  resolveTacticalAdaptation,
  type ManagerCommandAxisId,
  type ManagerCommandProfile,
} from '../../engine/managerCommandEngine';
import { TOUCHLINE_ALL_OUT_EFFECT, TOUCHLINE_PARK_EFFECT } from '../../engine/matchEngine';
import { COUNTER_PRESS_WINDOW_SEC, TACTIC_LINE_OFFSET } from '../../engine/pitchTacticalParams';
import { TACTIC_STAMINA_MULT } from '../../engine/staminaEngine';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  STYLE_TRANSITION_STAMINA_PER_LEVEL,
  STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL,
} from '../../engine/teamStyleEngine';
import { TACTIC_ZONE_MODS } from '../../engine/unifiedTacticsEngine';
import { useDirectionalTab } from '../../hooks/useDirectionalTab';
import type { ManagerTraitId, StaffCoachId } from '../../types/game';
import type { TacticId } from '../../types/league';
import { MAX_INDIVIDUAL_ROLES, PLAYER_ROLE_DEFINITIONS, type PlayerRoleId } from '../../types/tactics';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { roleTradeoffLine } from './playerRoleGuideData';
import { RefTagChips } from './RefTagChips';
import { beatenBy, beatsOf, TACTIC_CLASH_REASON, TacticCycleDiagram } from './TacticCycleDiagram';
import {
  ENCOURAGE_LIMIT_TAGS,
  ENCOURAGE_REFERENCE,
  FOCUS_REFERENCE,
  MARK_REFERENCE,
  TEMPO_REFERENCE,
  type RefTag,
  type TouchlineRefEntry,
} from './touchlineReference';

interface ManagerTacticsEffectsGuideProps {
  traitId: ManagerTraitId | null;
  staffCoachId: StaffCoachId | null;
  tactic: TacticId;
  /** v12.79 the individual roles given in this squad (with the player's name) */
  roles?: readonly { playerName: string; roleId: PlayerRoleId }[];
  /** v12.83 the next opponent's tactic (marked on the matchup cycle) */
  opponentTactic?: TacticId | null;
}

/** the back line in metres (the doctrine's offset over a 105 m pitch) */
const lineMetres = (offset: number) => Math.round(offset * 105);
const ROLE_LINE_ORDER = ['FW', 'MF', 'DF', 'GK'] as const;

const signedPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}%`;

type Grade = ReturnType<typeof managerCommandGrade>;
const GRADE_TONE: Record<Grade, { text: string; ring: string }> = {
  S: { text: 'text-amber-200', ring: '#fbbf24' },
  A: { text: 'text-emerald-200', ring: '#34d399' },
  B: { text: 'text-sky-200', ring: '#38bdf8' },
  C: { text: 'text-slate-300', ring: '#94a3b8' },
  D: { text: 'text-slate-400', ring: '#64748b' },
};

const AXIS_META: Readonly<Record<ManagerCommandAxisId, { icon: ReactNode; moment: string }>> = {
  tactical: { icon: <Brain className="h-3.5 w-3.5" />, moment: '경기 중 지시가 먹히는 속도' },
  motivation: { icon: <HeartHandshake className="h-3.5 w-3.5" />, moment: '격려 · 실점 뒤 반등' },
  crisis: { icon: <ShieldAlert className="h-3.5 w-3.5" />, moment: '잠그기 · 총공세 승부수' },
};

/** the manager's colour in one line: the axis he leans on most */
function managerIdentity(p: ManagerCommandProfile): { headline: string; sub: string } {
  const values = MANAGER_COMMAND_AXES.map((a) => ({ a, v: p[a] }));
  const top = [...values].sort((x, y) => y.v - x.v)[0];
  const spread = Math.max(...values.map((x) => x.v)) - Math.min(...values.map((x) => x.v));
  if (top.v <= MANAGER_COMMAND_BASE + 2 && spread <= 4) {
    return { headline: '아직 색깔이 없는 감독', sub: '특성과 수석코치를 고르면 장점이 생깁니다' };
  }
  if (top.a === 'tactical') return { headline: '경기 중에 판을 바꾸는 감독', sub: '집중 지시가 더 잘 먹힙니다' };
  if (top.a === 'motivation') return { headline: '라커룸을 움직이는 감독', sub: '격려가 잘 먹히고 실점 뒤에도 금방 추스릅니다' };
  return { headline: '막판 승부수에 강한 감독', sub: '잠그기와 총공세가 더 잘 먹힙니다' };
}

function axisEffectTags(axis: ManagerCommandAxisId, p: ManagerCommandProfile): RefTag[] {
  const tone = (v: number): RefTag['tone'] => (v > 0 ? 'gain' : v < 0 ? 'cost' : 'info');
  if (axis === 'tactical') {
    const v = commandPercent(resolveTacticalAdaptation(p));
    return [{ text: `집중 지시 ${signedPct(v)}`, tone: tone(v) }];
  }
  if (axis === 'motivation') {
    const e = commandPercent(resolveEncouragementEfficiency(p));
    const r = commandPercent(resolveMoraleRecoveryRate(p));
    return [
      { text: `격려 ${signedPct(e)}`, tone: tone(e) },
      { text: `실점 뒤 회복 ${signedPct(r)}`, tone: tone(r) },
    ];
  }
  const c = commandPercent(resolveCrisisSwitchEfficiency(p));
  return [
    { text: `잠그기 · 총공세 ${signedPct(c)}`, tone: tone(c) },
    { text: `체력 ${resolveAssistantStaminaFlag(p)}% 미만 교체 제안`, tone: 'info' },
  ];
}

function CommandRing({ value, grade }: { value: number; grade: Grade }) {
  const r = 22;
  const len = 2 * Math.PI * r;
  const fill = Math.max(0, Math.min(1, value / MANAGER_COMMAND_MAX));
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="5" />
      <g className="ring-draw">
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={GRADE_TONE[grade].ring}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={len.toFixed(2)}
          strokeDashoffset={(len * (1 - fill)).toFixed(2)}
          transform="rotate(-90 28 28)"
        />
      </g>
      <text x="28" y="27" textAnchor="middle" dominantBaseline="middle" fontSize="17" fontWeight="900" fill="currentColor">
        {grade}
      </text>
      <text x="28" y="41" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#7a8aa1">
        {value}
      </text>
    </svg>
  );
}

function Disclosure({ summary, children, id }: { summary: ReactNode; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="disclosure rounded-md border border-line bg-canvas">
      <summary className="flex min-h-9 items-center justify-between gap-2 rounded-md px-2.5 text-[11px] font-bold text-slate-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70">
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronRight className="disclosure-chevron h-3.5 w-3.5 shrink-0 text-slate-500" />
      </summary>
      <div className="disclosure-body border-t border-line px-2.5 py-2">{children}</div>
    </details>
  );
}

function RefCard({ entry, icon, accent }: { entry: TouchlineRefEntry; icon: ReactNode; accent: string }) {
  return (
    <div className="min-w-0 rounded-md border border-line bg-canvas p-2.5">
      <div className="flex items-center gap-1.5">
        <span className={`shrink-0 ${accent}`}>{icon}</span>
        <span className="text-[12px] font-extrabold text-slate-100">{entry.name}</span>
      </div>
      <p className="mt-0.5 text-[11px] text-slate-400 break-keep">{entry.oneLine}</p>
      <RefTagChips tags={entry.tags} className="mt-1.5" />
    </div>
  );
}

/** a tactic's lean on one zone as a bar out of the middle (green = it buys, rose = it pays) */
function ZoneLeanRow({ label, v }: { label: string; v: number }) {
  const pct = Math.min(50, (Math.abs(v) / 24) * 50);
  return (
    <div className="grid grid-cols-[3.2rem_minmax(0,1fr)_2rem] items-center gap-1.5 text-[10px]">
      <span className="font-bold text-slate-400">{label}</span>
      <span className="relative h-1.5 overflow-hidden rounded-sm bg-canvas">
        <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
        <span
          className={`bar-grow absolute inset-y-0 ${v >= 0 ? 'left-1/2 bg-emerald-400/70' : 'right-1/2 bg-rose-400/70'}`}
          style={{ width: `${pct}%`, transformOrigin: v >= 0 ? 'left center' : 'right center' }}
        />
      </span>
      <span className={`text-right font-bold tabular-nums ${v > 0 ? 'text-emerald-300' : v < 0 ? 'text-rose-300' : 'text-slate-500'}`}>
        {v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0'}
      </span>
    </div>
  );
}

function tacticCostTags(id: TacticId): RefTag[] {
  const tags: RefTag[] = [];
  const stam = Math.round((TACTIC_STAMINA_MULT[id] - 1) * 100);
  if (stam !== 0) tags.push({ text: `체력 소모 ${stam > 0 ? '+' : '−'}${Math.abs(stam)}%`, tone: stam > 0 ? 'cost' : 'gain' });
  const m = lineMetres(TACTIC_LINE_OFFSET[id]);
  if (m > 0) tags.push({ text: `수비 라인 +${m}m · 뒷공간 노출`, tone: 'cost' });
  else if (m < 0) tags.push({ text: `수비 라인 −${Math.abs(m)}m · 압박 약함`, tone: 'cost' });
  tags.push({ text: `볼 잃은 뒤 역압박 ${COUNTER_PRESS_WINDOW_SEC[id].toFixed(1)}초`, tone: 'info' });
  const poss = TACTICS[id].possessionMod;
  if (poss !== 0) tags.push({ text: `점유 ${poss > 0 ? '+' : '−'}${Math.abs(poss)}%p`, tone: 'info' });
  return tags;
}

function TacticDetail({ id, mine }: { id: TacticId; mine: TacticId }) {
  const t = TACTICS[id];
  const win = beatsOf(id);
  const lose = beatenBy(id);
  const z = TACTIC_ZONE_MODS[id];
  return (
    <div key={id} className="tab-in-fade space-y-2 rounded-md border border-line bg-canvas p-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="text-[13px] font-extrabold text-slate-100">{t.shortName}</span>
        {id === mine && (
          <span className="rounded border border-emerald-400/40 bg-emerald-500/10 px-1 text-[10px] font-bold text-emerald-200">내 전술</span>
        )}
      </div>
      <p className="text-[11px] text-slate-400 break-keep">{t.description}</p>
      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        <div className="rounded bg-emerald-500/[0.08] px-2 py-1.5">
          <div className="text-[10px] font-bold text-emerald-300">▲ 유리한 상대</div>
          <div className="font-extrabold text-slate-100">{win ? TACTICS[win].shortName : '없음'}</div>
          <div className="text-[10px] text-slate-400">{win ? TACTIC_CLASH_REASON[id] : '물고 물리지 않음'}</div>
        </div>
        <div className="rounded bg-amber-500/[0.08] px-2 py-1.5">
          <div className="text-[10px] font-bold text-amber-300">▼ 불리한 상대</div>
          <div className="font-extrabold text-slate-100">{lose ? TACTICS[lose].shortName : '없음'}</div>
          <div className="text-[10px] text-slate-400">{lose ? TACTIC_CLASH_REASON[lose] : '물고 물리지 않음'}</div>
        </div>
      </div>
      <div className="space-y-1">
        <ZoneLeanRow label="중원" v={z.mid} />
        <ZoneLeanRow label="측면" v={z.flankAtt} />
        <ZoneLeanRow label="전환" v={z.transition} />
        <ZoneLeanRow label="박스" v={z.boxAtt} />
        <ZoneLeanRow label="압박" v={z.press} />
        <ZoneLeanRow label="박스 수비" v={z.boxDef} />
      </div>
      <RefTagChips tags={tacticCostTags(id)} />
    </div>
  );
}

const SUB_TABS = ['matchup', 'touchline', 'encourage', 'roles'] as const;
type SubTab = (typeof SUB_TABS)[number];

export function ManagerTacticsEffectsGuide({
  traitId,
  staffCoachId,
  tactic,
  roles = [],
  opponentTactic = null,
}: ManagerTacticsEffectsGuideProps) {
  const profile = resolveManagerCommandProfile({ traitId, staffCoachId });
  const trait = traitId ? MANAGER_TRAITS[traitId] : null;
  const coach = staffCoachId ? getStaffCoachById(staffCoachId) : null;
  const identity = managerIdentity(profile);
  const spanPct = Math.round(COMMAND_SWITCH_EFFICIENCY_SPAN * 100);
  const park = TOUCHLINE_PARK_EFFECT;
  const allOut = TOUCHLINE_ALL_OUT_EFFECT;
  const { tab, slideClass, select } = useDirectionalTab<SubTab>(SUB_TABS, 'matchup');
  const [picked, setPicked] = useState<TacticId>(tactic);

  return (
    <div id="manager-tactics-effects-guide" className="space-y-2.5">
      {/* the manager in one card: who he is, and the three moments he shines in */}
      <section className="rounded-lg border border-line bg-panel p-3">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-[11px] font-bold text-slate-400">감독 역량</h4>
            <p className="mt-0.5 text-[14px] font-extrabold leading-snug text-slate-100 break-keep">{identity.headline}</p>
            <p className="text-[11px] text-slate-400 break-keep">{identity.sub}</p>
          </div>
          <div className="shrink-0 text-right text-[10.5px] leading-tight">
            <div className="font-bold text-slate-300">{trait?.name ?? '특성 없음'}</div>
            {coach && <div className="text-slate-500">{coach.name}</div>}
          </div>
        </div>
        <ul className="mt-2.5 grid grid-cols-3 gap-1.5">
          {MANAGER_COMMAND_AXES.map((axis) => {
            const v = profile[axis];
            const grade = managerCommandGrade(v);
            return (
              <li key={axis} className="flex min-w-0 flex-col items-center rounded-md border border-line bg-canvas px-1.5 pb-2 pt-1.5 text-center">
                <span className={GRADE_TONE[grade].text}>
                  <CommandRing value={v} grade={grade} />
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-200">
                  <span className="text-slate-400">{AXIS_META[axis].icon}</span>
                  {MANAGER_COMMAND_AXIS_LABEL[axis]}
                </span>
                <span className="text-[10px] leading-snug text-slate-500 break-keep">{AXIS_META[axis].moment}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-2">
          <Disclosure summary="역량이 바꾸는 수치">
            <ul className="space-y-1.5">
              {MANAGER_COMMAND_AXES.map((axis) => (
                <li key={axis} className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="w-14 shrink-0 text-[10.5px] font-bold text-slate-300">{MANAGER_COMMAND_AXIS_LABEL[axis]}</span>
                  <RefTagChips tags={axisEffectTags(axis, profile)} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-slate-500 break-keep">
              선수 능력치는 바뀌지 않습니다. 지시로 얻는 이득만 커지거나 줄고(잠그기 · 총공세 최대 ±{spanPct}%), 대가는 누구에게나 같습니다.
            </p>
          </Disclosure>
        </div>
      </section>

      <SegmentedTabs<SubTab>
        ariaLabel="감독 · 효과 항목"
        value={tab}
        onChange={select}
        tone="sky"
        size="sm"
        items={[
          { id: 'matchup', label: '전술 상성', buttonId: 'effects-sub-matchup' },
          { id: 'touchline', label: '터치라인', buttonId: 'effects-sub-touchline' },
          { id: 'encourage', label: '격려', buttonId: 'effects-sub-encourage' },
          { id: 'roles', label: '역할', buttonId: 'effects-sub-roles' },
        ]}
      />

      <div key={tab} className={slideClass}>
        {tab === 'matchup' && (
          <section className="space-y-2 rounded-lg border border-line bg-panel p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-[12px] font-extrabold text-slate-200">전술 상성</h4>
              <span className="text-[10px] text-slate-500">화살표 = 이기는 방향</span>
            </div>
            <TacticCycleDiagram mine={tactic} opponent={opponentTactic} selected={picked} onSelect={setPicked} />
            <TacticDetail id={picked} mine={tactic} />
          </section>
        )}

        {tab === 'touchline' && (
          <section className="space-y-2 rounded-lg border border-line bg-panel p-3">
            <h4 className="text-[12px] font-extrabold text-slate-200">터치라인 지시</h4>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <RefCard entry={TEMPO_REFERENCE[0]} icon={<Lock className="h-3.5 w-3.5" />} accent="text-sky-300" />
              <RefCard entry={TEMPO_REFERENCE[2]} icon={<Flame className="h-3.5 w-3.5" />} accent="text-amber-300" />
            </div>
            <p className="text-[10px] text-slate-500 break-keep">
              {park.earlyBeforeMinute}분 전에 잠그면 상대 xG를 −{park.gain.oppXgPenaltyEarly.toFixed(2)}만 깎습니다. 총공세는 공격{' '}
              +{allOut.gain.attDelta.toFixed(1)}, 수비 {allOut.cost.defDelta.toFixed(1)}입니다.
            </p>
            <Disclosure summary="공격 방향 지시 · 에이스 마크">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {FOCUS_REFERENCE.map((e) => (
                  <RefCard key={e.id} entry={e} icon={<Sparkles className="h-3.5 w-3.5" />} accent="text-emerald-300" />
                ))}
                <RefCard entry={MARK_REFERENCE} icon={<Target className="h-3.5 w-3.5" />} accent="text-amber-300" />
              </div>
            </Disclosure>
          </section>
        )}

        {tab === 'encourage' && (
          <section className="space-y-2 rounded-lg border border-line bg-panel p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h4 className="text-[12px] font-extrabold text-slate-200">격려</h4>
              <RefTagChips tags={ENCOURAGE_LIMIT_TAGS} />
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {ENCOURAGE_REFERENCE.map((e) => (
                <RefCard
                  key={e.id}
                  entry={e}
                  icon={e.id === 'player' ? <UserRound className="h-3.5 w-3.5" /> : <Megaphone className="h-3.5 w-3.5" />}
                  accent="text-emerald-300"
                />
              ))}
            </div>
            <p className="text-[10px] text-slate-500 break-keep">
              팀 격려 {TEAM_ENCOURAGE_MAX}회({TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격 · {ENCOURAGE_EFFECT_MINUTES}분 효과), 개인 격려 {PLAYER_ENCOURAGE_MAX}회(
              {PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격). 사기는 골 · 도움 · 선방에 오르고 실점 · 놓친 찬스 · 경고에 내려갑니다. 시간이 지나면
              제자리로 돌아옵니다.
            </p>
          </section>
        )}

        {tab === 'roles' && (
          <section className="space-y-2 rounded-lg border border-line bg-panel p-3">
            <h4 className="text-[12px] font-extrabold text-slate-200">개인 역할</h4>
            {roles.length > 0 ? (
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {roles.map((r) => {
                  const def = PLAYER_ROLE_DEFINITIONS[r.roleId];
                  const stam = Math.round((def.staminaMult - 1) * 100);
                  return (
                    <li key={`${r.playerName}-${r.roleId}`} className="min-w-0 rounded-md border border-line bg-canvas p-2.5">
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className="min-w-0 truncate text-[12px] font-extrabold text-slate-100">{r.playerName}</span>
                        <span className="shrink-0 text-[11px] font-bold text-sky-200">{def.name}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400 break-keep">{def.ipSummary}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 break-keep">대가: {roleTradeoffLine(def.oopTradeoff)}</p>
                      <RefTagChips
                        className="mt-1.5"
                        tags={
                          stam !== 0
                            ? [{ text: `체력 소모 ${stam > 0 ? '+' : '−'}${Math.abs(stam)}%`, tone: stam > 0 ? 'cost' : 'gain' }]
                            : []
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-md bg-canvas px-3 py-3 text-center text-[11px] text-slate-500">
                역할을 맡긴 선수 없음 · [선수 전술]에서 {MAX_INDIVIDUAL_ROLES}명까지
              </p>
            )}
            <Disclosure summary="전체 역할 효과 · 대가">
              <div className="space-y-2">
                {ROLE_LINE_ORDER.map((line) => {
                  const defs = Object.values(PLAYER_ROLE_DEFINITIONS).filter((d) => d.lineGroup === line);
                  if (defs.length === 0) return null;
                  return (
                    <ul key={line} className="space-y-1">
                      {defs.map((d) => (
                        <li key={d.id} className="text-[10.5px] leading-snug">
                          <span className="font-bold text-slate-300">{d.name}</span>
                          {d.staminaMult !== 1 && (
                            <span className="ml-1 text-slate-500 tabular-nums">체력 ×{d.staminaMult.toFixed(2)}</span>
                          )}
                          <span className="block text-slate-400 break-keep">{d.ipSummary}</span>
                          <span className="block text-slate-500 break-keep">대가: {roleTradeoffLine(d.oopTradeoff)}</span>
                        </li>
                      ))}
                    </ul>
                  );
                })}
              </div>
            </Disclosure>
            <Disclosure summary="세부 지시">
              <ul className="space-y-1 text-[10.5px] text-slate-400">
                <li className="break-keep">
                  <span className="font-bold text-slate-300">볼 잃은 뒤</span> 한 단계마다 역압박 ±
                  {STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL.toFixed(2)}초 · 체력 소모 ±{(STYLE_TRANSITION_STAMINA_PER_LEVEL * 100).toFixed(1)}%
                </li>
                <li className="break-keep">
                  <span className="font-bold text-slate-300">마무리</span> 과감한 슈팅: 감아차기 · 얼리 크로스 증가 / 만들어 넣기: 컷백 · 연계 증가
                </li>
                <li className="break-keep">
                  <span className="font-bold text-slate-300">코너킥</span> 박스 경합: 문전 혼전 증가 / 숏 코너: 2대1 전개 증가
                </li>
              </ul>
            </Disclosure>
          </section>
        )}
      </div>
    </div>
  );
}
