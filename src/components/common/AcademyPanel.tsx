import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Flame,
  GraduationCap,
  HelpCircle,
  Lock,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../../data/managerTraits';
import { getPlayerAge } from '../../engine/dynastyAgingEngine';
import { countSquadGoalkeepers, countSquadPlayers } from '../../engine/offseasonEngine';
import {
  ACADEMY_MAX_SLOTS,
  filterInSeasonAcademyEvents,
  formatYouthAllPositions,
  getYouthScoutReport,
} from '../../engine/youthAcademyEngine';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import { useGame } from '../../store/GameContext';
import type { AcademyGrowthEvent } from '../../types/game';
import type { Player, Position } from '../../types/player';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PixelAcademyBannerSvg } from './PixelAcademyBannerSvg';
import { PixelYouthPortraitSvg } from './PixelYouthPortraitSvg';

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

function CompactStatChip({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  const pct = Math.max(14, Math.min(100, Math.round(((value - 30) / 69) * 100)));
  return (
    <div className="rounded border border-line bg-canvas px-2 py-1.5 space-y-1">
      <div className="flex items-baseline justify-between gap-1 tabular-nums">
        <span className="text-[9.5px] font-bold tracking-wide text-slate-400">
          {label}
        </span>
        <span
          className={`text-[11.5px] font-black leading-none ${
            highlight ? 'text-emerald-300' : 'text-slate-100'
          }`}
        >
          {value}
        </span>
      </div>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-400/15">
        <div
          className={`h-full rounded-full ${
            highlight ? 'bg-emerald-400' : 'bg-slate-400/55'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

type AcademySubView = 'board' | 'guide';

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
  const { state } = useGame();
  const [activeView, setActiveView] = useState<AcademySubView>('board');
  const [swapTargetYouth, setSwapTargetYouth] = useState<Player | null>(null);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  useModalEscape(() => {
    setSwapTargetYouth(null);
    setSelectedReleaseId(null);
  }, Boolean(swapTargetYouth));

  const clubPrimaryColor = state.userClub?.primaryColor || '#10b981';
  const clubSecondaryColor = state.userClub?.secondaryColor || '#f8fafc';
  const managerAvatar = state.manager?.avatar;
  const winterRound = state.season?.totalRounds === 34 ? 17 : 19;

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
      if (a.isStarter !== b.isStarter) return a.isStarter ? 1 : -1;
      return a.player.ovr - b.player.ovr;
    });
  }, [starters, bench]);

  const latestReportEvent = useMemo(() => {
    const currentSeasonNumber = state.season?.seasonNumber ?? 1;
    const inSeasonEvents = filterInSeasonAcademyEvents(
      academyGrowthEvents,
      currentSeasonNumber,
    );
    if (inSeasonEvents.length === 0) return null;
    const breakthrough = inSeasonEvents.find((e) => e.isBreakthrough);
    return breakthrough ?? inSeasonEvents[0] ?? null;
  }, [academyGrowthEvents, state.season?.seasonNumber]);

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
    <div className="space-y-2.5 break-keep">
      {/* Compact Sub-View Toggle: Scout Board vs ? Complete Youth Guide */}
      <div
        role="tablist"
        aria-label="아카데미 보기 전환"
        className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-canvas p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'board'}
          onClick={() => setActiveView('board')}
          className={`flex min-h-8 items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
            activeView === 'board'
              ? 'border-emerald-400/40 bg-raised text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>스카우트 보드</span>
          <span className="rounded bg-emerald-500/18 px-1 py-px text-[9.5px] font-black text-emerald-300 tabular-nums">
            {academyYouth.length}/{ACADEMY_MAX_SLOTS}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeView === 'guide'}
          onClick={() => setActiveView('guide')}
          className={`flex min-h-8 items-center justify-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
            activeView === 'guide'
              ? 'border-slate-200/45 bg-raised text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5 text-slate-200 shrink-0" />
          <span>? 유스 가이드</span>
        </button>
      </div>

      {activeView === 'guide' ? (
        <div className="space-y-2.5">
          {/* Guide Top Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel px-3 py-2">
            <div className="min-w-0">
              <h3 className="text-xs sm:text-[13px] font-black text-white">
                성골 유스 시스템 완전 가이드
              </h3>
              <p className="mt-0.5 text-[10.5px] text-slate-400">
                입단 · 특전 · 백금선 시너지 · 실전/빠른 각성 성장 규칙 요약
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('board')}
              className="btn-ghost min-h-8 px-2.5 text-[11px] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              스카우트 보드
            </button>
          </div>

          {/* 4 Apple-Grade Scannable Guide Cards */}
          <div className="@container">
            <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-2.5">
              {/* Card 1: 입단 & 무료 콜업 */}
              <section className="relative overflow-hidden rounded-lg border border-line bg-panel p-3 space-y-2.5">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-emerald-400/75" />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-black text-emerald-300 tabular-nums shrink-0">
                      01
                    </span>
                    <h4 className="text-xs font-black text-white truncate">
                      입단 &amp; 상시 무료 콜업
                    </h4>
                  </div>
                  <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-px text-[9.5px] font-black text-emerald-200 whitespace-nowrap shrink-0">
                    €0 콜업
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] leading-snug text-slate-300 tabular-nums">
                  <div className="rounded-md border border-line bg-canvas px-2.5 py-2">
                    <div className="font-extrabold text-slate-100">
                      매 시즌 개막 3명 입단 (17~19세 · FW/MF/DF)
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400">
                      초기 <strong className="text-slate-200">OVR 74~80</strong> 원석 입단(극희귀 세대급 천재 포함) · 진짜 잠재력 상한은 비공개이며,{' '}
                      <strong className="text-emerald-300">1군 실전 출전(0→5→12경기)</strong>이 쌓일수록 스카우트 추정 범위가 정밀해집니다. 영구 각성은 잠재력 한계치에서 제외되어 <strong className="text-rose-300">한계 돌파</strong>로 누적됩니다.
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-canvas px-2.5 py-2">
                    <div className="font-extrabold text-slate-100">
                      전술 맞춤 &amp; 우리 스쿼드 국적 연동
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400">
                      감독 궁합 <strong className="text-amber-200">약 70%</strong>(1~2명+ 확정) · 멀티 포지션{' '}
                      <strong className="text-sky-200">약 75%</strong>(2명+ 확정) · 우리 팀 다수 국적 1~2명 자동 반영.
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-canvas px-2.5 py-2">
                    <div className="font-extrabold text-slate-100">
                      언제든 €0 즉시 1군 콜업
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-400">
                      15명 이하면 무방출 즉시 합류, 16명 정원 시 1군 1명 교체 방출(FA 시장 이동 · 유일 GK/임대 보호). 오프시즌마다 빈 슬롯 자동 3명 보충.
                    </p>
                  </div>
                </div>
              </section>

              {/* Card 2: 성골 유스 핵심 특전 */}
              <section className="relative overflow-hidden rounded-lg border border-line bg-panel p-3 space-y-2.5">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-sky-400/75" />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-black text-sky-300 tabular-nums shrink-0">
                      02
                    </span>
                    <h4 className="text-xs font-black text-white truncate">
                      성골 유스 4대 핵심 특전
                    </h4>
                  </div>
                  <span className="rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-px text-[9.5px] font-black text-sky-200 whitespace-nowrap shrink-0">
                    상시 적용
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px] leading-snug">
                  <div className="rounded-md border border-line bg-canvas p-2">
                    <div className="font-black text-emerald-300">① 즉시 적응 (0경기)</div>
                    <p className="mt-0.5 text-slate-400">
                      외부 영입 3경기 적응기 페널티(-1 OVR · 시너지 절반) 100% 면제.
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-canvas p-2">
                    <div className="font-black text-sky-300">② 훈련장 +30% · 빠른 각성</div>
                    <p className="mt-0.5 text-slate-400">
                      집중 육성 진행 <strong className="text-sky-200">+30%</strong> 가속(3박자 약 24~31경기 · 2박자 약 47~65경기, 육성 코치 +15% 중첩).
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-canvas p-2">
                    <div className="font-black text-amber-300">③ 유지비 · 재계약 면제 (84↓ 무료 · 85+ 50% 우대)</div>
                    <p className="mt-0.5 text-slate-400">
                      <strong className="text-amber-200">OVR 84 이하 무료(€0)</strong> · <strong className="text-emerald-200">OVR 85+ 월드클래스 도약 시 성골 50% 우대</strong> 적용.
                    </p>
                  </div>
                  <div className="rounded-md border border-slate-200/25 bg-canvas p-2">
                    <div className="font-black text-slate-100">④ 전용 성골 유대 (백금선)</div>
                    <p className="mt-0.5 text-slate-400">
                      전략적 3조건 중 1개 충족 시 구단 시너지급 플래티넘 백금선 연결.
                    </p>
                  </div>
                </div>
              </section>

              {/* Card 3: 성골 유대 (백금선) 발동 조건 */}
              <section className="relative overflow-hidden rounded-lg border border-slate-200/30 bg-panel p-3 space-y-2.5">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-slate-300 via-white to-slate-300" />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-black text-slate-200 tabular-nums shrink-0">
                      03
                    </span>
                    <h4 className="text-xs font-black text-white truncate">
                      성골 유대 (플래티넘 백금선)
                    </h4>
                  </div>
                  {/* Platinum Line Live Preview Chip */}
                  <span className="inline-flex items-center gap-1.5 rounded border border-slate-200/40 bg-[#141d2b] px-2 py-0.5 text-[9.5px] font-black text-slate-100 whitespace-nowrap shrink-0">
                    <span className="relative inline-flex items-center">
                      <span className="h-[4px] w-5 rounded-full bg-[#E2E8F0]/35" />
                      <span className="absolute inset-x-0 h-[2px] rounded-full bg-[#F1F5F9]" />
                    </span>
                    ● 성골 · 구단급
                  </span>
                </div>

                <p className="text-[10.5px] leading-relaxed text-slate-300">
                  전 구단이 없는 대신, 아래 <strong className="text-white">3가지 중 1개 이상</strong>을 만족하는 옆 동료와 백금색{' '}
                  <strong className="text-slate-100">성골 유대</strong> 선(구단 시너지급)이 연결됩니다.
                </p>

                <div className="space-y-1.5 text-[10.5px] leading-snug tabular-nums">
                  <div className="flex items-start gap-2 rounded-md border border-line bg-canvas px-2.5 py-1.5">
                    <Users className="w-3.5 h-3.5 text-slate-100 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-slate-100">① 아카데미 동기</span>
                      <span className="text-slate-400">
                        {' '}— 인접한 두 선수 모두 성골 유스 (초록 구단선과 중복 없이 백금선 단독 적용)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-md border border-line bg-canvas px-2.5 py-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-amber-200">② 감독 철학 동조</span>
                      <span className="text-slate-400">
                        {' '}— 유스와 인접 동료 <strong className="text-slate-200">둘 다</strong> 현재 감독과 <strong className="text-amber-200">★ 감독 궁합</strong> 일치
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-md border border-line bg-canvas px-2.5 py-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-sky-200">③ 베테랑 멘토링</span>
                      <span className="text-slate-400">
                        {' '}— 인접 동료가 <strong className="text-white">만 29세 이상 &amp; OVR 86 이상</strong> 월드클래스 베테랑 (두 조건 모두 충족 필수)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded border border-slate-200/15 bg-canvas/80 px-2.5 py-1.5 text-[10px] text-slate-300">
                  국적 · 스타일 · 엘리트 시너지와 별도로 중첩되어 고케미 배치가 가능합니다.
                </div>
              </section>

              {/* Card 4: 2트랙 성장 & 빠른 각성 가이드 */}
              <section className="relative overflow-hidden rounded-lg border border-line bg-panel p-3 space-y-2.5">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-violet-400 to-cyan-400" />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-black text-amber-300 tabular-nums shrink-0">
                      04
                    </span>
                    <h4 className="text-xs font-black text-white truncate">
                      2트랙 성장 &amp; 빠른 각성 가이드
                    </h4>
                  </div>
                  <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-px text-[9.5px] font-black text-violet-200 whitespace-nowrap shrink-0">
                    실전 + 각성
                  </span>
                </div>

                <div className="space-y-1.5 text-[10.5px] leading-snug tabular-nums">
                  <div className="rounded-md border border-emerald-500/25 bg-canvas px-2.5 py-2">
                    <div className="font-black text-emerald-300">
                      트랙 A · 1군 실전 확정 성장 (각성과 별개)
                    </div>
                    <p className="mt-0.5 text-slate-300">
                      선발 <strong className="text-white">+1.0</strong> · 교체 <strong className="text-white">+0.6</strong> · 평점 7.2+/공격포인트{' '}
                      <strong className="text-white">+0.4</strong> 누적{' '}
                      <strong className="text-emerald-300">6.5 EXP마다 즉시 OVR +1</strong> (시즌 최대 +4) + 오프시즌 주전·훈련{' '}
                      <strong className="text-emerald-200">+5~+8</strong>(로테이션 +3~+5 · 벤치 +2~+3).
                    </p>
                  </div>

                  <div className="rounded-md border border-violet-400/30 bg-canvas px-2.5 py-2">
                    <div className="flex items-center gap-1 font-black text-violet-200">
                      <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                      빠른 포텐 각성 (훈련장 &amp; 실전)
                    </div>
                    <p className="mt-0.5 text-slate-300">
                      훈련장 배치 시 <strong className="text-sky-200">일반 대비 +30% 가속</strong>(육성 코치 +15% 중첩).{' '}
                      <strong className="text-white">주 포지션 + 인접 4선+(백금선 활용) + ★감독 궁합 + 65분+ 출전</strong> 3박자 충족 시 약 <strong className="text-orange-300">24~31경기</strong> 만에{' '}
                      <strong className="text-orange-300">⚡꿈틀 → 영구 각성(+2~+10)</strong> 도달!
                    </p>
                  </div>

                  <div className="rounded-md border border-amber-400/25 bg-canvas px-2.5 py-2">
                    <div className="font-black text-amber-200">
                      트랙 B · 아카데미 잔류 자동 성장
                    </div>
                    <p className="mt-0.5 text-slate-300">
                      1군 자리가 없어도 <strong className="text-white">{winterRound}R 반환점(+0~+1 · 9% 폭주 +3~+4)</strong> &amp;{' '}
                      <strong className="text-white">오프시즌(+1~+2 · 11% 역대급 폭발 +4~+6)</strong> 자동 성장 및 초신성 급부상 발동.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* 1px Crisp Pixel Youth Academy Campus Diorama + Slot & Perks Bar */}
          <PixelAcademyBannerSvg
            clubName={clubName}
            clubPrimaryColor={clubPrimaryColor}
            clubSecondaryColor={clubSecondaryColor}
            managerAvatar={managerAvatar}
            academyYouth={academyYouth}
            totalSquadCount={totalSquadCount}
            needsRelease={needsRelease}
          />

          {/* Latest Midseason / Offseason Growth & Breakthrough Report Strip */}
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
                <span className="min-w-0 font-semibold line-clamp-2 break-keep">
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

          {/* Youth Prospect Cards Grid (Container-Query Responsive: sleek dossiers in split panel, 2~3 cols when wide) */}
          {academyYouth.length === 0 ? (
            <div className="empty-state rounded-lg border border-line bg-canvas py-7 px-4 text-center">
              <div className="text-xs font-extrabold text-slate-200">
                현재 아카데미 대기 유망주를 모두 1군으로 콜업했습니다
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                다음 오프시즌 진입 시 신규 17~19세 성골 유망주 3명이 자동으로 입단합니다.
              </p>
            </div>
          ) : (
        <div className="@container">
          <div className="grid grid-cols-1 @2xl:grid-cols-2 @4xl:grid-cols-3 gap-2.5">
            {academyYouth.map((youth) => {
              const initialOvr = youth.academyInitialOvr ?? youth.ovr;
              const totalGrowth = youth.ovr - initialOvr;
              const isBreakthrough = Boolean(youth.academyBreakthroughTag);
              const age = getPlayerAge(youth);
              const allPositionsLabel = formatYouthAllPositions(youth);
              const managerFitEval = evaluateManagerPlayerSynergy(
                youth,
                state.manager.traitId,
              );
              const traitName = state.manager.traitId
                ? (MANAGER_TRAITS[state.manager.traitId]?.name ?? '감독 궁합')
                : null;

              const scout = getYouthScoutReport(youth);
              const scoutConfidenceTone = scout.isPeakReached
                ? 'border-amber-400/45 bg-amber-500/12 text-amber-200'
                : scout.confidence === 'high'
                  ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200'
                  : scout.confidence === 'medium'
                    ? 'border-sky-400/40 bg-sky-500/12 text-sky-200'
                    : 'border-slate-600/60 bg-slate-800/70 text-slate-300';

              return (
                <article
                  key={youth.id}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-lg border bg-panel p-3 transition-colors duration-150 ${
                    isBreakthrough
                      ? 'border-amber-400/55 bg-gradient-to-b from-amber-500/[0.04] to-transparent'
                      : 'border-line hover:border-line-strong'
                  }`}
                >
                  {/* Top subtle hairline accent */}
                  <div
                    className={`absolute inset-x-0 top-0 h-[2px] ${
                      isBreakthrough
                        ? 'bg-gradient-to-r from-amber-400 via-emerald-400 to-amber-300'
                        : 'bg-emerald-500/45'
                    }`}
                  />

                  <div className="space-y-2.5 pt-0.5">
                    {/* Card Top: Pixel Portrait + Scouting Identity + Heavy OVR / Delta */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectPlayer?.(youth)}
                          aria-label={`${youth.name} 상세 정보`}
                          className={`shrink-0 overflow-hidden rounded-md border bg-[#070d18] p-0.5 transition-colors duration-150 cursor-pointer ${
                            isBreakthrough
                              ? 'border-amber-400/60 hover:border-amber-300'
                              : 'border-line-strong/80 hover:border-emerald-400/50'
                          }`}
                        >
                          <PixelYouthPortraitSvg
                            playerId={youth.id}
                            nationalityCode={youth.nationalityCode}
                            position={youth.position}
                            clubPrimaryColor={clubPrimaryColor}
                            clubSecondaryColor={clubSecondaryColor}
                            isBreakthrough={isBreakthrough}
                            size={56}
                            className="rounded-[3px]"
                          />
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded border px-1.5 py-px text-[9.5px] font-black whitespace-nowrap ${POS_BADGE_CLASS[youth.position]}`}
                            >
                              {allPositionsLabel}
                            </span>
                            <CountryFlagSvg
                              code={youth.nationalityCode}
                              nationality={youth.nationality}
                              size="xs"
                            />
                            <span className="text-[10.5px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                              {age}세
                            </span>
                            {managerFitEval.isMatch && (
                              <span
                                title={
                                  traitName
                                    ? `${traitName} 감독 궁합 일치 (+1 OVR)`
                                    : '감독 궁합 일치 (+1 OVR)'
                                }
                                className="rounded border border-amber-400/45 bg-amber-500/[0.14] px-1.5 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap"
                              >
                                ★ 감독 궁합
                              </span>
                            )}
                            {youth.youthIqProdigy && (
                              <span
                                title="축구 도사 잠재: 어린 나이부터 판단·침착(IQ)이 높게 출발"
                                className="rounded border border-sky-400/45 bg-sky-500/[0.12] px-1.5 py-px text-[9.5px] font-black text-sky-200 whitespace-nowrap"
                              >
                                IQ 축구 도사
                              </span>
                            )}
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

                          {isBreakthrough ? (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                              <Sparkles className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                              {youth.academyBreakthroughTag}
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold whitespace-nowrap">
                              <span className="text-amber-300 tracking-tight">
                                {scout.starsText}
                              </span>
                              <span className="text-slate-400">
                                {scout.tierLabel}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Heavy Current OVR + Growth Delta */}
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
                            className={`mt-1 inline-flex items-center justify-end gap-0.5 text-[10px] font-black whitespace-nowrap ${
                              isBreakthrough ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            <span>{initialOvr}</span>
                            <ArrowRight className="w-2.5 h-2.5 opacity-70" />
                            <span>{youth.ovr}</span>
                            <span>▲+{totalGrowth}</span>
                          </div>
                        ) : (
                          <div className="mt-1 text-[9.5px] font-bold text-slate-500 whitespace-nowrap">
                            OVR
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Scout Estimate & Confidence Badge Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums whitespace-nowrap ${scoutConfidenceTone}`}
                      >
                        {scout.badgeText}
                      </span>
                      <span className="text-[9.5px] font-semibold text-slate-500 whitespace-nowrap tabular-nums">
                        {scout.stageLabel}
                      </span>
                    </div>

                    {/* Card Middle: High-Density 4-Column Compact Stat Chips */}
                    <div className="grid grid-cols-4 gap-1.5">
                      <CompactStatChip
                        label="ATT"
                        value={youth.att}
                        highlight={youth.position === 'FW'}
                      />
                      <CompactStatChip
                        label="MID"
                        value={youth.mid}
                        highlight={youth.position === 'MF'}
                      />
                      <CompactStatChip
                        label="DEF"
                        value={youth.def}
                        highlight={youth.position === 'DF' || youth.position === 'GK'}
                      />
                      <CompactStatChip label="STA" value={youth.stamina} />
                    </div>

                    {/* 1-Line Scouting / Growth Quote */}
                    <div
                      className={`rounded border border-line/70 border-l-2 bg-canvas/85 px-2.5 py-1.5 text-[10.5px] leading-snug text-slate-300 break-keep ${
                        isBreakthrough
                          ? 'border-l-amber-400/75'
                          : 'border-l-emerald-500/55'
                      }`}
                    >
                      &ldquo;{scout.comment}&rdquo;
                    </div>
                  </div>

                  {/* Card Footer: Perk Summary Left + Refined Dark Emerald Line Button Right */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/80 pt-2.5">
                    <span className="text-[10.5px] font-semibold text-slate-400 truncate">
                      무료 콜업 · 즉시 적응
                    </span>
                    <button
                      type="button"
                      disabled={editLocked}
                      onClick={() => handleCallUpClick(youth)}
                      className={`inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-extrabold transition-colors duration-150 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isBreakthrough
                          ? 'border-amber-400/45 bg-amber-500/12 text-amber-200 hover:border-amber-300/70 hover:bg-amber-500/20 hover:text-amber-100'
                          : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:border-emerald-400/65 hover:bg-emerald-500/20 hover:text-emerald-200'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      1군 콜업 €0
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
          )}
        </>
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
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="shrink-0 overflow-hidden rounded-md border border-emerald-500/35 bg-[#070d18] p-0.5">
                  <PixelYouthPortraitSvg
                    playerId={swapTargetYouth.id}
                    nationalityCode={swapTargetYouth.nationalityCode}
                    position={swapTargetYouth.position}
                    clubPrimaryColor={clubPrimaryColor}
                    clubSecondaryColor={clubSecondaryColor}
                    isBreakthrough={Boolean(swapTargetYouth.academyBreakthroughTag)}
                    size={48}
                    className="rounded-[3px]"
                  />
                </div>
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
