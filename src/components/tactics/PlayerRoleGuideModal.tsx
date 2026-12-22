import { ArrowRight, BookOpen, Repeat, Shield, Sparkles, Swords, TrendingUp, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  AI_ACE_MARK_MIN_OVR,
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
} from '../../engine/aiPlayerTacticsEngine';
import {
  DEFENSIVE_FOCAL_STAMINA_MULT,
  FOCAL_POINT_STAMINA_MULT,
  ROLE_COUNTER_PAIRS,
} from '../../engine/playerRoleTacticsEngine';
import { ROLE_MASTERY_MIN_AVG_RATING, ROLE_MASTERY_MIN_MATCHES } from '../../engine/roleDevelopmentEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import {
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_DEFINITIONS,
  PLAYER_ROLE_IDS,
  type PlayerRoleId,
  type PlayerRoleLineGroup,
} from '../../types/tactics';
import {
  getRoleCounterEdges,
  getRoleCounterThreats,
  ROLE_COUNTER_CHEAT_SHEET,
  ROLE_GUIDE_COMBOS,
  ROLE_GUIDE_FILTERS,
  ROLE_GUIDE_USE_CASE,
  roleTradeoffLine,
  type RoleGuideFilter,
} from './playerRoleGuideData';
import {
  ATTR_SHORT_CODE,
  FOCAL_MODE_OPTIONS,
  ROLE_CHIP_SHORT_LABELS,
  ROLE_PITCH_CHIP_CLS,
} from './playerTacticsUiMeta';

export type PlayerRoleGuideTab = 'catalog' | 'counters' | 'steps';

interface PlayerRoleGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: PlayerRoleGuideTab;
}

const GUIDE_TABS: readonly { id: PlayerRoleGuideTab; label: string }[] = [
  { id: 'catalog', label: '역할 도감' },
  { id: 'counters', label: '상성 카운터' },
  { id: 'steps', label: '중심축·성장' },
];

const LINE_ORDER: readonly PlayerRoleLineGroup[] = ['GK', 'DF', 'MF', 'FW'];

const ORDERED_ROLE_IDS: readonly PlayerRoleId[] = [...PLAYER_ROLE_IDS].sort(
  (a, b) =>
    LINE_ORDER.indexOf(PLAYER_ROLE_DEFINITIONS[a].lineGroup) -
    LINE_ORDER.indexOf(PLAYER_ROLE_DEFINITIONS[b].lineGroup),
);

function RoleChip({ roleId, full = false }: { roleId: PlayerRoleId; full?: boolean }) {
  const def = PLAYER_ROLE_DEFINITIONS[roleId];
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap ${ROLE_PITCH_CHIP_CLS[def.lineGroup]}`}
    >
      {full ? def.shortName : ROLE_CHIP_SHORT_LABELS[roleId]}
    </span>
  );
}

function RowLabel({ children }: { children: string }) {
  return (
    <span className="w-11 shrink-0 pt-0.5 text-[10px] font-bold text-slate-500">{children}</span>
  );
}

function RoleCatalogCard({ roleId }: { roleId: PlayerRoleId }) {
  const def = PLAYER_ROLE_DEFINITIONS[roleId];
  const staminaPct = Math.round((def.staminaMult - 1) * 100);
  const staminaCls =
    staminaPct >= 10
      ? 'border-rose-400/40 bg-rose-500/10 text-rose-200'
      : staminaPct <= -5
        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
        : 'border-line bg-panel text-slate-300';
  const threats = getRoleCounterThreats(roleId);
  const edges = getRoleCounterEdges(roleId);
  const combos = ROLE_GUIDE_COMBOS[roleId];

  return (
    <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5 text-[11px]">
      {/* ① name · chip · position · stamina */}
      <div className="flex items-center gap-1.5 min-w-0">
        <RoleChip roleId={roleId} />
        <span className="min-w-0 break-keep font-extrabold leading-tight text-white">{def.name}</span>
        <span className="shrink-0 font-mono text-[10px] text-slate-500">
          {def.allowedSubPositions.join('·')}
        </span>
        <span
          className={`ml-auto shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${staminaCls}`}
        >
          체력 ×{def.staminaMult.toFixed(2)}
        </span>
      </div>

      {/* ② key stats · synergy styles */}
      <div className="flex items-start gap-1.5">
        <RowLabel>핵심</RowLabel>
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {def.keyStats.map((k) => (
            <span
              key={`k-${k}`}
              className="rounded border border-sky-400/40 bg-sky-500/12 px-1 py-0.5 font-mono text-[10px] font-bold text-sky-200"
            >
              {ATTR_SHORT_CODE[k]}
            </span>
          ))}
          {def.prefStats.map((k) => (
            <span
              key={`p-${k}`}
              className="rounded border border-line px-1 py-0.5 font-mono text-[10px] text-slate-400"
            >
              {ATTR_SHORT_CODE[k]}
            </span>
          ))}
          {def.affinityPlaystyles.map((ps) => (
            <span
              key={`s-${ps}`}
              className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 whitespace-nowrap"
            >
              {PLAYSTYLES[ps]?.shortName ?? ps}
            </span>
          ))}
        </div>
      </div>

      {/* ③ when to use */}
      <div className="flex items-start gap-1.5">
        <RowLabel>언제</RowLabel>
        <p className="min-w-0 leading-snug text-slate-300">{ROLE_GUIDE_USE_CASE[roleId]}</p>
      </div>

      {/* ④ counter risk */}
      <div className="flex items-start gap-1.5">
        <RowLabel>상성</RowLabel>
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {threats.map((t) => (
            <span
              key={`t-${t.winner}`}
              title={t.reason}
              className="inline-flex items-center gap-0.5 rounded border border-rose-400/40 bg-rose-500/10 px-1 py-0.5 text-[10px] font-bold text-rose-200 whitespace-nowrap"
            >
              ▼ {ROLE_CHIP_SHORT_LABELS[t.winner]}
            </span>
          ))}
          {edges.map((e) => (
            <span
              key={`e-${e.loser}`}
              title={e.reason}
              className="inline-flex items-center gap-0.5 rounded border border-emerald-400/40 bg-emerald-500/10 px-1 py-0.5 text-[10px] font-bold text-emerald-200 whitespace-nowrap"
            >
              ▲ {ROLE_CHIP_SHORT_LABELS[e.loser]}
            </span>
          ))}
          {threats.length === 0 && edges.length === 0 && (
            <span className="text-[10px] text-slate-500">물고 물리는 역할 없음</span>
          )}
        </div>
      </div>
      <p className="pl-[3.125rem] text-[10px] leading-snug text-slate-500">대가: {roleTradeoffLine(def.oopTradeoff)}</p>

      {/* ⑤ recommended combos */}
      <div className="flex items-start gap-1.5">
        <RowLabel>조합</RowLabel>
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {combos.map((c) => (
            <RoleChip key={`c-${c}`} roleId={c} full />
          ))}
        </div>
      </div>
    </div>
  );
}

function CatalogTab() {
  const [filter, setFilter] = useState<RoleGuideFilter>('ALL');
  const roles = useMemo(
    () =>
      filter === 'ALL'
        ? ORDERED_ROLE_IDS
        : ORDERED_ROLE_IDS.filter((id) => PLAYER_ROLE_DEFINITIONS[id].lineGroup === filter),
    [filter],
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1">
        {ROLE_GUIDE_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-9 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
              filter === f.id
                ? 'border-sky-400/55 bg-sky-500/15 text-sky-100'
                : 'border-line bg-canvas text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.label}
            {f.id !== 'ALL' && (
              <span className="ml-1 font-mono text-[10px] text-slate-500">
                {PLAYER_ROLE_IDS.filter((id) => PLAYER_ROLE_DEFINITIONS[id].lineGroup === f.id).length}
              </span>
            )}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-slate-500 whitespace-nowrap">
          <span className="text-rose-300">▼</span> 불리 · <span className="text-emerald-300">▲</span> 유리
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {roles.map((id) => (
          <RoleCatalogCard key={id} roleId={id} />
        ))}
      </div>
    </div>
  );
}

function CountersTab() {
  const pairs = useMemo(
    () => [...ROLE_COUNTER_PAIRS].sort((a, b) => b.delta - a.delta),
    [],
  );
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {ROLE_COUNTER_CHEAT_SHEET.map((entry) => (
          <div
            key={entry.id}
            className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5 text-[11px]"
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5 rounded bg-rose-500/10 px-2 py-1.5 font-extrabold text-rose-200">
                <Swords className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                <span className="min-w-0 leading-snug">{entry.threat}</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <div className="flex min-w-0 flex-wrap items-center gap-1 rounded bg-emerald-500/8 px-2 py-1.5">
                {entry.answer.map((r) => (
                  <RoleChip key={r} roleId={r} full />
                ))}
              </div>
            </div>
            <p className="leading-snug text-slate-400">{entry.why}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-white">
          <Shield className="w-3.5 h-3.5 text-sky-300" />
          전체 상성표 · {pairs.length}쌍
        </div>
        <ul className="divide-y divide-line">
          {pairs.map((p) => (
            <li key={`${p.winner}>${p.loser}`} className="py-1.5 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <RoleChip roleId={p.winner} full />
                <span className="text-[10px] font-bold text-emerald-300">▶</span>
                <RoleChip roleId={p.loser} full />
                <span className="ml-auto shrink-0 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                  +{Math.round(p.delta * 100)}
                </span>
              </div>
              <p className="text-[10px] leading-snug text-slate-500">{p.reason}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StepCard({
  step,
  icon,
  title,
  children,
}: {
  step: number;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-canvas p-2.5 space-y-1.5 text-[11px]">
      <div className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-sky-400/45 bg-sky-500/12 font-mono text-[10px] font-bold text-sky-200">
          {step}
        </span>
        {icon}
        <span className="font-extrabold text-white">{title}</span>
      </div>
      {children}
    </div>
  );
}

function StepsTab() {
  const focalStaminaPct = Math.round((FOCAL_POINT_STAMINA_MULT - 1) * 100);
  const lineStaminaPct = Math.round((DEFENSIVE_FOCAL_STAMINA_MULT.line_marshal - 1) * 100);
  const breakStaminaPct = Math.round((DEFENSIVE_FOCAL_STAMINA_MULT.breakwater - 1) * 100);
  return (
    <div className="space-y-2">
      <StepCard
        step={1}
        icon={<Sparkles className="w-3.5 h-3.5 text-amber-300" />}
        title="팀 중심축 한 명 (공격 3 · 수비 2)"
      >
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
          {FOCAL_MODE_OPTIONS.map((m) => {
            const def = m.group === 'defense';
            return (
              <div
                key={m.id}
                className={`rounded px-2 py-1.5 ${def ? 'bg-sky-500/8' : 'bg-amber-500/8'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`inline-flex items-center gap-1 font-bold ${def ? 'text-sky-100' : 'text-amber-100'}`}>
                    {def ? (
                      <Shield className="h-3 w-3 shrink-0 text-sky-300/80" aria-hidden />
                    ) : (
                      <Swords className="h-3 w-3 shrink-0 text-amber-300/80" aria-hidden />
                    )}
                    {m.shortLabel}
                  </span>
                  <span className={`font-mono text-[10px] ${def ? 'text-sky-300/80' : 'text-amber-300/80'}`}>
                    {m.keyStatsText}
                  </span>
                </div>
                <p className="text-[10px] leading-snug text-slate-400">{m.description}</p>
              </div>
            );
          })}
        </div>
        <p className="leading-snug text-slate-400">
          체력을 더 씁니다. 공격 <strong className="text-rose-300">+{focalStaminaPct}%</strong> · 라인 지휘{' '}
          <strong className="text-rose-300">+{lineStaminaPct}%</strong> · 방파제{' '}
          <strong className="text-rose-300">+{breakStaminaPct}%</strong>. 라인 지휘는 선발 골키퍼도 맡습니다. 감독 OVR{' '}
          {AI_ACE_MARK_MIN_OVR} 이상인 팀은 공격 중심축에게{' '}
          <strong className="text-rose-300">전담 마크</strong>를 붙입니다. 그만큼 다른 공격수에게 기회가 갑니다.
        </p>
      </StepCard>

      <StepCard
        step={2}
        icon={<Shield className="w-3.5 h-3.5 text-emerald-300" />}
        title="전술과 포메이션, 역할이 맞을 때"
      >
        <p className="leading-snug text-slate-400">
          팀 전술과 포메이션에 맞는 역할이면 <strong className="text-emerald-300">보너스</strong>, 어긋나면 그만큼{' '}
          <strong className="text-rose-300">깎입니다</strong>. 역할은 {MAX_INDIVIDUAL_ROLES}명까지. 새 역할은{' '}
          <strong className="text-sky-300">호흡 75%</strong>에서 시작해 선발 3경기면 100%입니다.
        </p>
      </StepCard>

      <StepCard
        step={3}
        icon={<Repeat className="w-3.5 h-3.5 text-rose-300" />}
        title={`${FOCAL_STREAK_READ_THRESHOLD}경기 연속이면 읽힌다`}
      >
        <p className="leading-snug text-slate-400">
          같은 선수를 <strong className="text-rose-300">{FOCAL_STREAK_READ_THRESHOLD}경기 연속</strong> 중심축으로 쓰면 감독 OVR{' '}
          {FOCAL_STREAK_READ_MIN_OVR} 이상인 팀이 움직임을 읽습니다. 중심축 효과가{' '}
          <strong className="text-rose-300">35~65%</strong> 줄고, 다른 선수로 바꾸면 처음부터 다시 셉니다.
        </p>
      </StepCard>

      <StepCard
        step={4}
        icon={<TrendingUp className="w-3.5 h-3.5 text-sky-300" />}
        title="역할로 크는 능력치와 스타일"
      >
        <p className="leading-snug text-slate-400">
          맡은 역할로 뛰면 그 역할의 핵심 능력치가 오릅니다. 완성형 선수는 더 오르지 않습니다. 골키퍼 역할은{' '}
          <strong className="text-violet-200">KIC·POS·IQ</strong>나 <strong className="text-violet-200">REF·DIV·HAN</strong>이 오릅니다.{' '}
          <strong className="text-amber-200">{ROLE_MASTERY_MIN_MATCHES}경기 이상 뛰며 평균 평점 {ROLE_MASTERY_MIN_AVG_RATING.toFixed(2)}</strong>을 지키고
          활약을 쌓으면 그 역할의 플레이스타일 하나를 얻습니다.
        </p>
      </StepCard>
    </div>
  );
}

function PlayerRoleGuideModalInner({
  onClose,
  initialTab = 'catalog',
}: Omit<PlayerRoleGuideModalProps, 'open'>) {
  useModalEscape(onClose);
  const [tab, setTab] = useState<PlayerRoleGuideTab>(initialTab);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[94] flex items-center justify-center p-2.5 sm:p-4"
      onClick={(e) => {
        // stacked over other modals: never let the click reach a host backdrop
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="modal-panel flex w-full max-w-2xl h-[min(90dvh,760px)] flex-col overflow-hidden break-keep"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <BookOpen className="w-4 h-4 shrink-0 text-sky-300" />
            <h2 className="modal-title truncate">역할·상성 가이드</h2>
            <span className="hud-chip border-sky-400/35 bg-sky-500/12 text-sky-200 tabular-nums whitespace-nowrap">
              {PLAYER_ROLE_IDS.length}종
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="modal-close shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="shrink-0 border-b border-line bg-canvas px-3 py-2">
          <div className="grid grid-cols-3 gap-1 rounded-md bg-panel p-1 text-[11px]">
            {GUIDE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-9 min-w-0 truncate rounded px-1.5 py-1 font-bold transition-colors cursor-pointer ${
                  tab === t.id ? 'bg-hover text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div key={tab} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 tab-in-fade">
          {tab === 'catalog' && <CatalogTab />}
          {tab === 'counters' && <CountersTab />}
          {tab === 'steps' && <StepsTab />}
        </div>

      </div>
    </div>
  );
}

export function PlayerRoleGuideModal(props: PlayerRoleGuideModalProps) {
  useBodyScrollLock(props.open);
  if (!props.open) return null;
  return <PlayerRoleGuideModalInner onClose={props.onClose} initialTab={props.initialTab} />;
}
