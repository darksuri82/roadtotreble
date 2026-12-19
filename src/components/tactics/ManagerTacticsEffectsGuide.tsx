import { MANAGER_TRAITS } from '../../data/managerTraits';
import {
  describeEncouragementOrder,
  ENCOURAGE_EFFECT_MINUTES,
  ENCOURAGEMENT_ORDERS,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_KINDS,
  TEAM_ENCOURAGE_MAX,
} from '../../engine/liveMoraleEngine';
import {
  COMMAND_SWITCH_EFFICIENCY_SPAN,
  commandPercent,
  MANAGER_COMMAND_AXES,
  MANAGER_COMMAND_AXIS_LABEL,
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
import { TACTIC_LIST } from '../../engine/tacticEngine';
import {
  STYLE_TRANSITION_STAMINA_PER_LEVEL,
  STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL,
} from '../../engine/teamStyleEngine';
import type { ManagerTraitId, StaffCoachId } from '../../types/game';
import type { TacticId } from '../../types/league';
import { PLAYER_ROLE_DEFINITIONS, type PlayerRoleId } from '../../types/tactics';

interface ManagerTacticsEffectsGuideProps {
  traitId: ManagerTraitId | null;
  staffCoachId: StaffCoachId | null;
  tactic: TacticId;
  /** v12.79 the individual roles given in this squad (with the player's name) */
  roles?: readonly { playerName: string; roleId: PlayerRoleId }[];
}

/** the back line in metres (the doctrine's offset over a 105 m pitch) */
const lineMetres = (offset: number) => Math.round(offset * 105);
const ROLE_LINE_ORDER = ['FW', 'MF', 'DF', 'GK'] as const;

const signed = (v: number, digits = 1) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(digits)}`;
const signedPct = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}%`;

const GRADE_TONE: Record<ReturnType<typeof managerCommandGrade>, string> = {
  S: 'text-amber-200 border-amber-400/40 bg-amber-500/10',
  A: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/10',
  B: 'text-sky-200 border-sky-400/35 bg-sky-500/10',
  C: 'text-slate-300 border-line bg-raised',
  D: 'text-slate-400 border-line bg-raised',
};

function axisEffect(axis: ManagerCommandAxisId, p: ManagerCommandProfile): string {
  if (axis === 'tactical') {
    return `집중 지시 효과 ${signedPct(commandPercent(resolveTacticalAdaptation(p)))}`;
  }
  if (axis === 'motivation') {
    return `격려 효과 ${signedPct(commandPercent(resolveEncouragementEfficiency(p)))} · 실점 뒤 회복 ${signedPct(
      commandPercent(resolveMoraleRecoveryRate(p)),
    )}`;
  }
  return `잠그기·총공세 효과 ${signedPct(commandPercent(resolveCrisisSwitchEfficiency(p)))} · 체력 ${resolveAssistantStaminaFlag(
    p,
  )}% 미만 교체 제안`;
}

function SectionTitle({ children }: { children: string }) {
  return <h4 className="text-[11px] font-bold text-slate-300">{children}</h4>;
}

export function ManagerTacticsEffectsGuide({ traitId, staffCoachId, tactic, roles = [] }: ManagerTacticsEffectsGuideProps) {
  const profile = resolveManagerCommandProfile({ traitId, staffCoachId });
  const trait = traitId ? MANAGER_TRAITS[traitId] : null;
  const coach = staffCoachId ? getStaffCoachById(staffCoachId) : null;
  const park = TOUCHLINE_PARK_EFFECT;
  const allOut = TOUCHLINE_ALL_OUT_EFFECT;
  const spanPct = Math.round(COMMAND_SWITCH_EFFICIENCY_SPAN * 100);

  return (
    <div id="manager-tactics-effects-guide" className="space-y-2.5">
      <section className="rounded-lg border border-line bg-panel p-3 space-y-2">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <SectionTitle>감독 역량</SectionTitle>
          <span className="min-w-0 truncate text-[10.5px] text-slate-500">
            {trait?.name ?? '특성 없음'}
            {coach ? ` · ${coach.name}` : ''}
          </span>
        </div>
        <ul className="space-y-1.5">
          {MANAGER_COMMAND_AXES.map((axis) => {
            const v = profile[axis];
            const grade = managerCommandGrade(v);
            return (
              <li key={axis} className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="w-[58px] shrink-0 text-[10.5px] font-bold text-slate-300">
                    {MANAGER_COMMAND_AXIS_LABEL[axis]}
                  </span>
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] font-black ${GRADE_TONE[grade]}`}
                  >
                    {grade}
                  </span>
                  <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-sm bg-canvas">
                    <span
                      className="block h-full rounded-sm bg-sky-400/60"
                      style={{ width: `${Math.round((v / MANAGER_COMMAND_MAX) * 100)}%` }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-right text-[10px] text-slate-500 tabular-nums">{v}</span>
                </div>
                <div className="pl-[66px] text-[10.5px] text-slate-400 break-keep">{axisEffect(axis, profile)}</div>
              </li>
            );
          })}
        </ul>
        <p className="text-[10px] text-slate-500 break-keep">
          선수 능력치는 그대로입니다. 감독 역량은 지시의 이득에만 곱해지고(잠그기·총공세 최대 ±{spanPct}%), 대가는 누구에게나 같습니다.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-panel p-3 space-y-1.5">
        <SectionTitle>전술 상성</SectionTitle>
        <ul className="divide-y divide-line">
          {TACTIC_LIST.map((t) => (
            <li
              key={t.id}
              className={`grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 py-1.5 text-[10.5px] ${
                t.id === tactic ? 'text-slate-200' : 'text-slate-400'
              }`}
            >
              <span className={`font-bold ${t.id === tactic ? 'text-sky-200' : 'text-slate-300'}`}>{t.shortName}</span>
              <span className="min-w-0 break-keep">
                <span className="text-emerald-300/90">강</span> {t.strongAgainst}
                <span className="mx-1 text-slate-600">·</span>
                <span className="text-amber-300/90">약</span> {t.weakAgainst}
                <span className="block text-[10px] text-slate-500">
                  볼 잃은 뒤 역압박 {COUNTER_PRESS_WINDOW_SEC[t.id].toFixed(1)}초 · 점유 {signed(t.possessionMod)}%p
                </span>
                <span className="block text-[10px] text-slate-500">
                  대가: 체력 소모 ×{TACTIC_STAMINA_MULT[t.id].toFixed(2)} · 수비 라인{' '}
                  {lineMetres(TACTIC_LINE_OFFSET[t.id]) === 0
                    ? '기본'
                    : `${lineMetres(TACTIC_LINE_OFFSET[t.id]) > 0 ? '+' : '−'}${Math.abs(lineMetres(TACTIC_LINE_OFFSET[t.id]))}m`}
                  {TACTIC_LINE_OFFSET[t.id] > 0.03 ? ' (뒷공간 노출)' : TACTIC_LINE_OFFSET[t.id] < -0.03 ? ' (내려앉아 압박 약함)' : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-panel p-3 space-y-1.5">
        <SectionTitle>터치라인 지시</SectionTitle>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <div className="rounded-md border border-line bg-canvas p-2 text-[10.5px] leading-snug">
            <div className="font-bold text-sky-200">잠그기</div>
            <div className="text-slate-300 break-keep">
              수비 {signed(park.gain.defDelta)} · 상대 xG −{park.gain.oppXgPenaltyLate.toFixed(2)}
              <span className="text-slate-500"> ({park.earlyBeforeMinute}분 전 −{park.gain.oppXgPenaltyEarly.toFixed(2)})</span>
            </div>
            <div className="text-slate-500 break-keep">
              대가: 공격 {signed(park.cost.attDelta)} · xG {signed(park.cost.xgBonus, 2)} · 점유 {signed(park.cost.possessionBonus)}%p
            </div>
          </div>
          <div className="rounded-md border border-line bg-canvas p-2 text-[10.5px] leading-snug">
            <div className="font-bold text-amber-200">총공세</div>
            <div className="text-slate-300 break-keep">
              공격 {signed(allOut.gain.attDelta)} · xG {signed(allOut.gain.xgBonus, 2)} · 점유 {signed(allOut.gain.possessionBonus)}%p
            </div>
            <div className="text-slate-500 break-keep">
              대가: 수비 {signed(allOut.cost.defDelta)} · 상대 xG +{Math.abs(allOut.cost.oppXgPenalty).toFixed(2)}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-panel p-3 space-y-1.5">
        <SectionTitle>격려</SectionTitle>
        <p className="text-[10.5px] text-slate-400 break-keep">
          팀 {TEAM_ENCOURAGE_MAX}회 · {TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격 · 효과 {ENCOURAGE_EFFECT_MINUTES}분 | 개인 {PLAYER_ENCOURAGE_MAX}회 ·{' '}
          {PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격
        </p>
        <ul className="space-y-1">
          {[...TEAM_ENCOURAGE_KINDS, 'player' as const].map((k) => (
            <li key={k} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 text-[10.5px]">
              <span className="font-bold text-slate-300">{ENCOURAGEMENT_ORDERS[k].label}</span>
              <span className="min-w-0 text-slate-400 break-keep">{describeEncouragementOrder(k)}</span>
            </li>
          ))}
        </ul>
        <p className="text-[10px] text-slate-500 break-keep">
          사기는 골·도움·선방에 오르고 실점·결정적 기회 무산·경고에 내려가며, 시간이 지나면 제자리로 돌아옵니다.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-panel p-3 space-y-1.5">
        <SectionTitle>개인 역할</SectionTitle>
        {roles.length > 0 ? (
          <ul className="space-y-1.5">
            {roles.map((r) => {
              const def = PLAYER_ROLE_DEFINITIONS[r.roleId];
              return (
                <li key={`${r.playerName}-${r.roleId}`} className="text-[10.5px] leading-snug">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span className="min-w-0 truncate font-bold text-slate-200">{r.playerName}</span>
                    <span className="shrink-0 font-bold text-sky-200">{def.name}</span>
                    {def.staminaMult !== 1 && (
                      <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">체력 ×{def.staminaMult.toFixed(2)}</span>
                    )}
                  </div>
                  <div className="text-slate-400 break-keep">{def.ipSummary}</div>
                  <div className="text-slate-500 break-keep">대가: {def.oopTradeoff}</div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[10.5px] text-slate-500">지정된 역할 없음</p>
        )}
        <details className="group rounded-md border border-line bg-canvas">
          <summary className="cursor-pointer list-none px-2 py-1.5 text-[10.5px] font-bold text-slate-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400/70 rounded-md">
            전체 역할 효과 · 대가
            <span className="ml-1 inline-block text-slate-500 transition-transform duration-150 group-open:rotate-90">›</span>
          </summary>
          <div className="space-y-2 border-t border-line px-2 py-2">
            {ROLE_LINE_ORDER.map((line) => {
              const defs = Object.values(PLAYER_ROLE_DEFINITIONS).filter((d) => d.lineGroup === line);
              if (defs.length === 0) return null;
              return (
                <ul key={line} className="space-y-1">
                  {defs.map((d) => (
                    <li key={d.id} className="text-[10px] leading-snug">
                      <span className="font-bold text-slate-300">{d.name}</span>
                      {d.staminaMult !== 1 && (
                        <span className="ml-1 text-slate-500 tabular-nums">체력 ×{d.staminaMult.toFixed(2)}</span>
                      )}
                      <span className="block text-slate-400 break-keep">{d.ipSummary}</span>
                      <span className="block text-slate-500 break-keep">대가: {d.oopTradeoff}</span>
                    </li>
                  ))}
                </ul>
              );
            })}
          </div>
        </details>
      </section>

      <section className="rounded-lg border border-line bg-panel p-3 space-y-1">
        <SectionTitle>세부 지시</SectionTitle>
        <ul className="space-y-0.5 text-[10.5px] text-slate-400">
          <li className="break-keep">
            <span className="font-bold text-slate-300">볼 잃은 뒤</span> 한 단계마다 역압박 ±
            {STYLE_TRANSITION_WINDOW_SEC_PER_LEVEL.toFixed(2)}초 · 체력 소모 ±{(STYLE_TRANSITION_STAMINA_PER_LEVEL * 100).toFixed(1)}%
          </li>
          <li className="break-keep">
            <span className="font-bold text-slate-300">마무리</span> 과감한 슈팅: 감아차기·얼리 크로스 증가 / 만들어 넣기: 컷백·연계 증가
          </li>
          <li className="break-keep">
            <span className="font-bold text-slate-300">코너킥</span> 박스 경합: 문전 혼전 증가 / 숏 코너: 2대1 전개 증가
          </li>
        </ul>
      </section>
    </div>
  );
}
