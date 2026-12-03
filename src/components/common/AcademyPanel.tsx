import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Lock,
  Sparkles,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from '../../engine/offseasonEngine';
import { ACADEMY_MAX_SLOTS } from '../../engine/youthAcademyEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { AcademyGrowthEvent } from '../../types/game';
import type { Player, Position } from '../../types/player';
import { CountryFlagSvg } from './CountryFlagSvg';

interface AcademyPanelProps {
  clubName: string;
  academyYouth: readonly Player[];
  academyGrowthEvents?: readonly AcademyGrowthEvent[];
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  editLocked?: boolean;
  onCallUpYouth: (youthPlayerId: string, releasePlayerId?: string) => void;
  onInspectPlayer?: (player: Player) => void;
}

const POS_BADGE_CLASS: Record<Position, string> = {
  FW: 'border-rose-400/40 bg-rose-500/12 text-rose-200',
  MF: 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200',
  DF: 'border-sky-400/40 bg-sky-500/12 text-sky-200',
  GK: 'border-amber-400/40 bg-amber-500/12 text-amber-200',
};

function StatMiniBar({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  const pct = Math.max(12, Math.min(100, Math.round(((value - 30) / 69) * 100)));
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px] tabular-nums">
        <span className="font-bold text-slate-400">{label}</span>
        <span
          className={`font-black ${
            highlight ? 'text-emerald-300' : 'text-slate-200'
          }`}
        >
          {value}
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-400/15">
        <div
          className={`h-full rounded-full ${
            highlight ? 'bg-emerald-400' : 'bg-slate-400/60'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function AcademyPanel({
  clubName,
  academyYouth,
  academyGrowthEvents = [],
  starters,
  bench,
  editLocked = false,
  onCallUpYouth,
  onInspectPlayer,
}: AcademyPanelProps) {
  const [swapTargetYouth, setSwapTargetYouth] = useState<Player | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  useModalEscape(() => {
    setSwapTargetYouth(null);
    setSelectedReleaseId(null);
  }, Boolean(swapTargetYouth));

  const totalSquadCount = useMemo(
    () => countSquadPlayers(starters, bench),
    [starters, bench],
  );
  const gkCount = useMemo(
    () => countSquadGoalkeepers(starters, bench),
    [starters, bench],
  );
  const needsRelease = totalSquadCount >= 16;

  const squadList = useMemo(() => {
    const items: Array<{ player: Player; roleLabel: string; isStarter: boolean }> = [];
    starters.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `선발 #${idx + 1}`, isStarter: true });
    });
    bench.forEach((p, idx) => {
      if (p) items.push({ player: p, roleLabel: `벤치 #${idx + 1}`, isStarter: false });
    });
    return items.sort((a, b) => {
      if (a.isStarter !== b.isStarter) return a.isStarter ? 1 : -1; // Bench candidates first
      return a.player.ovr - b.player.ovr;
    });
  }, [starters, bench]);

  const latestReportEvent = useMemo(() => {
    if (academyGrowthEvents.length === 0) return null;
    const breakthrough = academyGrowthEvents.find((e) => e.isBreakthrough);
    return breakthrough ?? academyGrowthEvents[0] ?? null;
  }, [academyGrowthEvents]);

  const handleCallUpClick = (youth: Player) => {
    if (editLocked) return;
    if (!needsRelease) {
      onCallUpYouth(youth.id);
      setNoticeText(`${youth.name} 선수가 무료(€0)로 1군 스쿼드에 합류했습니다.`);
      return;
    }
    setSwapTargetYouth(youth);
    setSelectedReleaseId(null);
  };

  const handleConfirmSwapCallUp = () => {
    if (!swapTargetYouth || !selectedReleaseId) return;
    const rel = squadList.find((x) => x.player.id === selectedReleaseId)?.player;
    onCallUpYouth(swapTargetYouth.id, selectedReleaseId);
    setNoticeText(
      `${swapTargetYouth.name} 콜업 완료 (€0)${rel ? ` · ${rel.name} 선수 FA 시장 이동` : ''}`,
    );
    setSwapTargetYouth(null);
    setSelectedReleaseId(null);
  };

  return (
    <div className="space-y-3 break-keep">
      {/* Top Academy Scout Board Header Bar */}
      <div className="rounded-lg border border-line bg-canvas p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="hud-title text-xs sm:text-[13px] whitespace-nowrap">
              {clubName} 성골 유스 아카데미
            </h3>
            <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 text-emerald-200 tabular-nums whitespace-nowrap">
              {academyYouth.length} / {ACADEMY_MAX_SLOTS}명 대기
            </span>
          </div>
          <span className="text-[10.5px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
            {needsRelease
              ? '현재 16명 · 콜업 시 1군 1명 교체 방출'
              : `빈자리 ${16 - totalSquadCount}석 · 방출 없이 즉시 합류`}
          </span>
        </div>

        {/* 3 Core Homegrown Perks Summary Strip */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-[10.5px]">
          <span className="font-bold text-slate-400 whitespace-nowrap">
            성골 3대 특전
          </span>
          <span className="inline-flex items-center gap-1 font-bold text-emerald-300 whitespace-nowrap">
            <Check className="w-3 h-3 shrink-0" />
            적응기 0 (첫 경기 시너지 100%)
          </span>
          <span className="text-slate-700 hidden sm:inline">·</span>
          <span className="inline-flex items-center gap-1 font-bold text-emerald-300 whitespace-nowrap">
            <TrendingUp className="w-3 h-3 shrink-0" />
            훈련 가속 +30%
          </span>
          <span className="text-slate-700 hidden sm:inline">·</span>
          <span className="inline-flex items-center gap-1 font-bold text-amber-200 whitespace-nowrap">
            <Sparkles className="w-3 h-3 shrink-0" />
            유지비·재계약 면제
          </span>
        </div>

        {/* Latest Midseason / Offseason Growth & Breakthrough Report Banner */}
        {latestReportEvent && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-[11px] ${
              latestReportEvent.isBreakthrough
                ? 'border-amber-400/45 bg-amber-500/[0.08] text-amber-100'
                : 'border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap shrink-0 ${
                  latestReportEvent.isBreakthrough
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                }`}
              >
                {latestReportEvent.isBreakthrough
                  ? `★ ${latestReportEvent.breakthroughTag ?? '초신성 급부상'}`
                  : '아카데미 성장 리포트'}
              </span>
              <span className="font-semibold truncate">
                {latestReportEvent.headline}
              </span>
            </div>
            <span className="font-mono text-[10.5px] font-black tabular-nums whitespace-nowrap shrink-0">
              {latestReportEvent.oldOvr} → {latestReportEvent.newOvr}{' '}
              <span
                className={
                  latestReportEvent.isBreakthrough
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }
              >
                ▲+{latestReportEvent.ovrDelta}
              </span>
            </span>
          </div>
        )}

        {noticeText && (
          <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200">
            {noticeText}
          </div>
        )}
      </div>

      {/* 3-Card Prospect Scout Board Grid */}
      {academyYouth.length === 0 ? (
        <div className="empty-state rounded-lg border border-line bg-canvas py-8 px-4 text-center">
          <div className="text-xs font-extrabold text-slate-200">
            현재 아카데미 대기 유망주를 모두 1군으로 콜업했습니다
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            다음 오프시즌 진입 시 신규 17~19세 성골 유망주 3명이 자동으로 입단합니다.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {academyYouth.map((youth) => {
            const initialOvr = youth.academyInitialOvr ?? youth.ovr;
            const totalGrowth = youth.ovr - initialOvr;
            const isBreakthrough = Boolean(youth.academyBreakthroughTag);
            const age = getPlayerAge(youth);
            const primarySub = youth.mainPositions[0] ?? youth.position;

            return (
              <div
                key={youth.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-lg border bg-panel p-3.5 transition-colors duration-150 ${
                  isBreakthrough
                    ? 'border-amber-400/55'
                    : 'border-line hover:border-emerald-400/40'
                }`}
              >
                {/* Top subtle hairline accent for Breakthrough vs Standard Youth */}
                <div
                  className={`absolute inset-x-0 top-0 h-[2px] ${
                    isBreakthrough
                      ? 'bg-gradient-to-r from-amber-400 via-emerald-400 to-amber-300'
                      : 'bg-emerald-500/45'
                  }`}
                />

                <div className="space-y-3">
                  {/* Card Top: Position, Name, Flag, Age, Breakthrough Tag */}
                  <div className="flex items-start justify-between gap-2 pt-0.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded border px-1.5 py-px text-[10px] font-black whitespace-nowrap ${POS_BADGE_CLASS[youth.position]}`}
                        >
                          {primarySub}
                        </span>
                        <CountryFlagSvg code={youth.nationalityCode} size="xs" />
                        <span className="text-[10.5px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                          {age}세
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectPlayer?.(youth)}
                        className="block max-w-full text-left cursor-pointer group"
                      >
                        <div className="text-sm font-black text-white truncate underline-offset-2 group-hover:underline">
                          {youth.name}
                        </div>
                      </button>

                      {isBreakthrough && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                          <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                          {youth.academyBreakthroughTag}
                        </span>
                      )}
                    </div>

                    {/* OVR + Cumulative Growth Delta */}
                    <div className="shrink-0 text-right tabular-nums">
                      <div
                        className={`font-display text-2xl font-black leading-none ${
                          isBreakthrough ? 'text-amber-200' : 'text-white'
                        }`}
                      >
                        {youth.ovr}
                      </div>
                      {totalGrowth > 0 ? (
                        <div
                          className={`mt-1 inline-flex items-center gap-0.5 text-[10px] font-black whitespace-nowrap ${
                            isBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          <span>{initialOvr}</span>
                          <ArrowRight className="w-2.5 h-2.5 opacity-70" />
                          <span>{youth.ovr}</span>
                          <span>▲+{totalGrowth}</span>
                        </div>
                      ) : (
                        <div className="mt-1 text-[10px] font-bold text-slate-400 whitespace-nowrap">
                          잠재 ~{youth.potentialCap ?? 88}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4 Core Stat Mini Bars (ATT / MID / DEF / STA) */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-md border border-line bg-canvas p-2.5">
                    <StatMiniBar
                      label="ATT"
                      value={youth.att}
                      highlight={youth.position === 'FW'}
                    />
                    <StatMiniBar
                      label="MID"
                      value={youth.mid}
                      highlight={youth.position === 'MF'}
                    />
                    <StatMiniBar
                      label="DEF"
                      value={youth.def}
                      highlight={youth.position === 'DF' || youth.position === 'GK'}
                    />
                    <StatMiniBar label="STA" value={youth.stamina} />
                  </div>

                  {/* 1-Line Academy Scouting / Growth Report */}
                  <div className="rounded-md bg-raised px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-300">
                    &ldquo;
                    {youth.academyReportLine ??
                      '아카데미 자체 훈련 및 유스 리그 출전으로 꾸준히 성장 중'}
                    &rdquo;
                  </div>
                </div>

                {/* Bottom Clean CTA */}
                <div className="mt-3 pt-2.5 border-t border-line">
                  <button
                    type="button"
                    disabled={editLocked}
                    onClick={() => handleCallUpClick(youth)}
                    className="btn-primary w-full min-h-9 gap-1.5 text-xs whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    1군 콜업 (€0)
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Call-Up Swap Modal (Shown when squad is at 16 players) */}
      {swapTargetYouth && (
        <div
          className="modal-backdrop fixed inset-0 z-[88] flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="academy-swap-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSwapTargetYouth(null);
              setSelectedReleaseId(null);
            }
          }}
        >
          <ModalBodyLock active />
          <div className="modal-panel flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden break-keep">
            <div className="modal-header">
              <div className="min-w-0">
                <h3 id="academy-swap-modal-title" className="modal-title text-sm sm:text-base">
                  1군 콜업 교체 대상 선택
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  <strong className="text-emerald-300">
                    {swapTargetYouth.name} ({swapTargetYouth.mainPositions[0] ?? swapTargetYouth.position} · OVR {swapTargetYouth.ovr})
                  </strong>{' '}
                  선수를 €0으로 콜업합니다. 교체할 1군 선수 1명을 선택하세요.
                </p>
              </div>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => {
                  setSwapTargetYouth(null);
                  setSelectedReleaseId(null);
                }}
                className="modal-close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="modal-scroll flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-4 space-y-1.5">
              {squadList.map(({ player, roleLabel, isStarter }) => {
                const isSoleGkLocked =
                  player.position === 'GK' &&
                  gkCount <= 1 &&
                  swapTargetYouth.position !== 'GK';
                const isLoanLocked = Boolean(player.isLoanedIn);
                const disabled = isSoleGkLocked || isLoanLocked;
                const selected = selectedReleaseId === player.id;

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setSelectedReleaseId((prev) =>
                        prev === player.id ? null : player.id,
                      )
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors duration-150 ${
                      disabled
                        ? 'border-line bg-canvas/60 opacity-50 cursor-not-allowed'
                        : selected
                          ? 'border-rose-400/70 bg-rose-500/12 cursor-pointer'
                          : 'border-line bg-canvas hover:border-line-strong hover:bg-hover cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${
                          isStarter
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-line text-slate-400'
                        }`}
                      >
                        {roleLabel}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${POS_BADGE_CLASS[player.position]}`}
                      >
                        {player.mainPositions[0] ?? player.position}
                      </span>
                      <span className="text-xs font-extrabold text-white truncate">
                        {player.name}
                      </span>
                      <span className="text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap">
                        {player.isLegend ? (player.classicEra ?? '클래식') : `${getPlayerAge(player)}세`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {isSoleGkLocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300 whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          유일 GK
                        </span>
                      )}
                      {isLoanLocked && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-300 whitespace-nowrap">
                          <Lock className="w-3 h-3" />
                          임대
                        </span>
                      )}
                      <span className="font-display text-sm font-black text-slate-100">
                        {player.ovr}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="modal-footer flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] font-semibold text-amber-200/90">
                방출되는 선수는 즉시 FA 시장으로 이동합니다.
              </p>
              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSwapTargetYouth(null);
                    setSelectedReleaseId(null);
                  }}
                  className="btn-ghost min-h-9 px-3.5 text-xs whitespace-nowrap"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={!selectedReleaseId}
                  onClick={handleConfirmSwapCallUp}
                  className="btn-primary min-h-9 px-4 text-xs whitespace-nowrap"
                >
                  교체 콜업 확정 (€0)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
