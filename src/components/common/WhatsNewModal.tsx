import {
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  Clapperboard,
  Coins,
  Crown,
  Flame,
  Globe,
  Palette,
  ScrollText,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  TrendingDown,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import legendPlayersRaw from '../../data/legendPlayers.json';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { getPlayerAttributes } from '../../engine/attributeEngine';
import {
  CASH_LEGEND_CHANCE_MAX_BONUS,
  CASH_LEGEND_CHANCE_PER_10M,
  DRAFT_BUDGET_CAP_M,
} from '../../engine/budgetEngine';
import { BIG_CLUB_RANDOM_DRAFT_MIN_AVG } from '../../engine/draftEngine';
import { STORY_SCENARIOS } from '../../data/story/storyRegistry';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  GLOBAL_DAILY_TOP_LIMIT,
  GLOBAL_PAST_DAY_ARCHIVE_LIMIT,
  GLOBAL_WEEKLY_TOP_LIMIT,
} from '../../services/globalRankingService';
import type { Player } from '../../types/player';
import { loadActiveUserProfile } from '../../utils/clubPresets';
import { RoadToTrebleHeroSvg } from '../setup/RoadToTrebleHeroSvg';
import { StoryPixelSceneSvg } from '../story/StoryPixelSceneSvg';
import { DynastyHeroBannerSvg } from './DynastyHeroBannerSvg';
import { JerseySvg } from './JerseySvg';
import { PixelEventSceneBanner } from './PixelEventSceneBanner';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { PlayerCard } from './PlayerCard';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v9.7.0 ~ v11.5.0';

export function isWhatsNewDismissed(
  version: string = CURRENT_APP_VERSION,
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(WHATS_NEW_DISMISSED_STORAGE_KEY) === version
    );
  } catch {
    return false;
  }
}

export function dismissWhatsNewForVersion(
  version: string = CURRENT_APP_VERSION,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WHATS_NEW_DISMISSED_STORAGE_KEY, version);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function clearWhatsNewDismissal(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(WHATS_NEW_DISMISSED_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

type WhatsNewTabId =
  | 'v1140'
  | 'v1130'
  | 'v1120'
  | 'v1110'
  | 'v1100'
  | 'v1030'
  | 'v1020'
  | 'v1018'
  | 'v100'
  | 'v910'
  | 'v99'
  | 'v98'
  | 'v97'
  | 'story'
  | 'ranking'
  | 'classics';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
  icon: typeof Crown;
}> = [
  { id: 'v1140', label: '💼 구단 재정 · 컵/UCL 뉴스 · 완성도 정비', badge: '11.5.0', icon: Briefcase },
  { id: 'v1130', label: '🎨 고밀도 도트 · 라이벌 필터 · 에필로그', badge: '11.3.3', icon: Clapperboard },
  { id: 'v1120', label: '✍️ 재계약 · FA · 이적 뉴스', badge: '11.2', icon: ArrowLeftRight },
  { id: 'v1110', label: '🏆 왕조 완성 · 보관함', badge: '11.1', icon: Crown },
  { id: 'v1100', label: '🔥 3시즌 왕조 도전!', badge: '11.0', icon: Crown },
  { id: 'v1030', label: '각성·훈련장 · 예산 €850M', badge: '10.3.6', icon: Sparkles },
  { id: 'v1020', label: 'QA 안정화 · 모바일 최적화', badge: '10.2.0', icon: Shield },
  { id: 'v1018', label: '감독·유니폼 커스텀 · 빠른선발', badge: '10.1.9', icon: Palette },
  { id: 'v100', label: '스토리 모드 7종 · 시대 룰렛!', badge: '10.1.9', icon: BookOpen },
  { id: 'v910', label: '난이도 상승!', badge: '9.10', icon: Flame },
  { id: 'v99', label: '타이틀 도트 · 빠른 시작', badge: '9.9', icon: SlidersHorizontal },
  { id: 'v98', label: '멀티리그 대규모 정비', badge: '9.8', icon: Users },
  { id: 'v97', label: '이적 프리뷰 · 각성', badge: '9.7', icon: ArrowLeftRight },
  { id: 'story', label: '팀 소개 · 위기 서사', badge: '9.7', icon: ScrollText },
  { id: 'ranking', label: '일일 랭킹 · 공정성', badge: '9.5~9.6', icon: Globe },
  { id: 'classics', label: '3-2-4-1 · 클래식', badge: '9.4~9.5', icon: Crown },
];

const LEGEND_PLAYERS = legendPlayersRaw as Player[];

interface WhatsNewModalProps {
  onClose: () => void;
  onOpenPatchNotes?: () => void;
}

export function WhatsNewModal({
  onClose,
  onOpenPatchNotes,
}: WhatsNewModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1140');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const activeProfile = useMemo(() => loadActiveUserProfile(), []);

  const previewPlayers = useMemo(() => {
    const busquets = LEGEND_PLAYERS.find((p) => p.id === 'cls-10s-cdm-01');
    const vanDijk = LEGEND_PLAYERS.find((p) => p.id === 'cls-10s-cb-01');
    return {
      busquets: busquets
        ? { ...busquets, attrs: getPlayerAttributes(busquets) }
        : null,
      vanDijk: vanDijk
        ? { ...vanDijk, attrs: getPlayerAttributes(vanDijk) }
        : null,
    };
  }, []);

  const formation3241 = FORMATIONS['3-2-4-1'];

  const handleClose = () => {
    if (dontShowAgain) {
      dismissWhatsNewForVersion(CURRENT_APP_VERSION);
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[92] flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0b111b] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-[#0f1724] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="whats-new-modal-title"
                  className="text-sm sm:text-base font-black text-white truncate"
                >
                  업데이트 주요 안내
                </h2>
                <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
                  {CURRENT_APP_VERSION}
                </span>
                <span className="hidden sm:inline font-mono text-[10px] text-slate-400 whitespace-nowrap">
                  {WHATS_NEW_HIGHLIGHT_RANGE} 핵심 요약
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                최근 대규모 개편과 이번 패치의 핵심 변경점을 한눈에 확인하세요.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="업데이트 안내 닫기"
            className="rounded-lg border border-slate-700 bg-slate-900/90 p-1.5 text-slate-400 transition hover:border-slate-500 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Tab Bar */}
        <div
          role="tablist"
          aria-label="업데이트 카테고리"
          className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-800/90 bg-[#090e17] px-3.5 py-2 sm:px-5"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200 shadow-sm shadow-emerald-500/10'
                    : 'border-slate-800 bg-[#0d1420] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-black ${
                    active
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-slate-900 text-slate-500'
                  }`}
                >
                  {t.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Single Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4 break-keep">
          {activeTab === 'v1140' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border-2 border-emerald-400/65 bg-gradient-to-b from-emerald-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-emerald-950/25 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/18 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.5.0 선수 중복 근본 차단 · 감독 특성 밸런스 · 윙백 풀 확충
                  </span>
                  <span className="rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    NEW v11.5.0
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300 leading-relaxed">
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-rose-200">• 선수 1인 1구단:</strong> 매각한 선수가 원소속 구단에 다시 생기던 복제 버그 근본 수정 + 기존 세이브 자동 정리
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-sky-200">• 이적 뉴스 시점:</strong> 오프시즌 이적 기사는 개막 2라운드까지 한 번만, 시즌 중반 재등장 차단
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-amber-200">• 각성은 우리 팀 전용:</strong> 붉은 불꽃은 내가 키운 선수만, 타 구단은 드문 <strong className="text-white">폭풍 성장</strong>(시즌 최대 4명)
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-cyan-200">• 토탈 풋볼 개편:</strong> 전술 노출 -38% · 파훼 피해 -40% · 포지션 페널티 0 / -1 / -4, 중원 지배자·하프타임 마법사·언더독 킬러 상향
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-emerald-200">• 윙백·측면 미드필더 확충:</strong> LWB·RWB·LM·RM 주포지션 선수 약 2배, 96구단 전부 보유
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-violet-200">• 교체 카드의 귀재:</strong> 스킵·자동진행에서도 55&apos;부터 조기 투입, 교체 선수 득점·도움 관여 강화
                  </div>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border-2 border-emerald-400/65 bg-gradient-to-b from-emerald-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-emerald-950/25 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/18 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.4.3 2D 시뮬레이션 GOAL 표시 · 득점 동기화 완전 수정
                  </span>
                  <span className="rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    v11.4.3
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  2D 라이브 중계 중 터치라인 지시(잠그기/올인/1:1 마크)·라이브 교체나 막판 극장골 구간에서 <strong className="text-amber-200">GOAL 표시가 뜨고도 점수가 안 오르던 동기화 버그</strong>를 안정 이벤트 키·진행 중 하이라이트 보호·유령 디렉터 차단으로 근본 해결했습니다.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border-2 border-amber-400/55 bg-gradient-to-b from-amber-950/30 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-amber-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/18 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Sparkles className="h-3 w-3 text-amber-300 shrink-0" />
                    v11.4.2 에이스 기준 · 선수 중복 차단 · 컵/UCL 뉴스 &amp; 재정 테두리
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.4.2
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300 leading-relaxed">
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-emerald-200">• 결산 에이스 판정 개편:</strong> 1~2경기 반짝 평점 제외, 출전 경기수·누적 스탯(골·도움·클린시트·MOM)·평점을 종합 선정
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-rose-200">• 하이재킹·다중이적 중복 차단:</strong> 포기 시 원 구단·역제안·UCL 로스터에서 즉시 제거 + 구 세이브 중복 자동 치유
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-sky-200">• 컵·UCL 결승 &amp; 시기 적합 뉴스:</strong> UCL 토너먼트/결승·컵 강호 격파 집중 보도, 시기별 문구 정리 + 깔끔한 경영/매진 도트 2씬
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-amber-200">• 재정(돈) 팝업 테두리 구분:</strong> 구단 경영·FFP·현금 맞불 팝업을 골드/앰버 테두리로 기자회견·라커룸과 명확히 분리
                  </div>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-emerald-400/45 bg-gradient-to-b from-emerald-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-emerald-950/20 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Shield className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.4.1 세이브 용량 대폭 경량화 &amp; 새로고침 롤백 방지 강화
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.4.1
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  시즌 후반·UCL·2~3시즌 왕조에서 브라우저 저장 용량 한도(5MB) 초과로 저장이 누락되어 새로고침 시 직전 라운드로 되돌아가던 오류를 수정했습니다. 타 구단 중복 통계·타 리그 컵 데이터를 대폭 압축하고 <strong className="text-emerald-200">3단계 초경량 긴급 폴백</strong>을 추가해 명예의 전당·스토리 세이브와 공존해도 안정적으로 즉시 저장됩니다.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-950/30 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Briefcase className="h-3 w-3 text-amber-300 shrink-0" />
                    v11.4.0 구단 재정 경제 대개편 · 티켓 흥행 · 스폰서 경영 15종
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.4.0
                  </span>
                </div>
                <PixelEventSceneBanner
                  sceneId="commercial_boardroom"
                  userClub={activeProfile.clubProfile}
                  managerAvatar={activeProfile.managerAvatar}
                  managerName={activeProfile.managerName}
                />
                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  3시즌 왕조 오프시즌에서 재계약·매각·여름 영입을 전략적으로 고민할 수 있도록 <strong className="text-amber-200">대회 상금 상향</strong>, <strong className="text-emerald-200">티켓·관중 흥행 수익</strong>, <strong className="text-sky-200">스폰서·경영 선택지 15종(시즌 종료 후 이연 정산)</strong>의 3대 수익 축을 구축했습니다.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-slate-300 leading-relaxed">
                <div className="rounded-xl border border-emerald-500/30 bg-[#0d1420] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-200">
                    <Coins className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>1. 대회 상금 &amp; 정산 균형</span>
                  </div>
                  <p>
                    리그 우승(€218M)·자국 컵(€48M)·UCL 리그 페이즈 승/무/순위 보너스 + 우승(€105M) 상금을 현실화해 성적 보상이 확실히 체감되도록 조정했습니다.
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-[#0d1420] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                    <Ticket className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>2. 티켓·관중 수익 &amp; 팬심</span>
                  </div>
                  <p>
                    빅매치·컵/UCL 홈 경기·화끈한 다득점·슈퍼스타·각성 활약에 따라 €10~40M 차등 정산! 단 과도한 이적 회전이나 원년·핵심 라인 해체 시 팬 이탈 뉴스와 함께 소폭 감액됩니다.
                  </p>
                </div>
                <div className="rounded-xl border border-sky-500/30 bg-[#0d1420] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-sky-200">
                    <Briefcase className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span>3. 경영 팝업 15종 &amp; 도트 8씬</span>
                  </div>
                  <p>
                    기존 이벤트 비율 일부(시즌당 2~4회)를 대체해 피로도 없이 등장하며, 손익은 시즌 중 이적시장에 섞이지 않고 오프시즌 Step 2에 일괄 정산됩니다.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0d131d] p-3 text-[11px] text-slate-300 leading-relaxed space-y-1">
                <div className="font-extrabold text-white">📰 뉴스·해축 커뮤·팀 스토리 문장 대폭 다양화</div>
                <p>
                  매진 행렬·암표 폭등·관중석 빈자리·스폰서 대박/적자·&ldquo;철의 포백 수비라인 붕괴&rdquo;·&ldquo;환상의 공격 라인 해체&rdquo; 등 실제 축구 커뮤니티·스포츠지 어투의 신규 기사와 대승·패배·일반 경기·팀 스토리 문장 풀을 대폭 확장했습니다. (스토리 모드·멀티플레이 완전 격리)
                </p>
              </div>
            </div>
          )}

          {activeTab === 'v1130' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/45 bg-gradient-to-b from-emerald-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-emerald-950/20 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Globe className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.3.3 시즌 2·3 왕조 결산 일일 랭킹 UI 정리
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.3.3
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  일일 TOP 20 · 주간 TOP 10 랭킹이 시즌 1 전용으로 격리되어 있음에도 시즌 2·3 왕조 결산 화면에 일일 랭킹 상태 바가 표시되던 UI 어긋남을 수정했습니다.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-sky-400/45 bg-gradient-to-b from-sky-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-sky-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 text-[10px] font-black text-sky-200">
                    <Palette className="h-3 w-3 text-sky-300 shrink-0" />
                    v11.3.2 고밀도 도트 리뉴얼 · 라이벌 이적 엄격화 · 문장 다양화
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.3.2
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-300 leading-relaxed">
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-sky-200">• 고밀도 미세 도트 고급화:</strong> 뉴스(`360×144`)·스토리·시즌 전환·에필로그(`560×236`)의 소수점 깨짐과 겹치는 글자를 없애고 1px 아웃라인·디더링·하단 자막 바로 리뉴얼
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-rose-200">• 라이벌 배신 이적 엄격화:</strong> 중하위권 구단 제외, 진정한 우승 경쟁 라이벌·핵심 출신 스타(OVR 85+/실전 활약)만 보도 + 6R 쿨다운 적용
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-amber-200">• 문장 다양성 대폭 확장:</strong> 뉴스/커뮤 22종 추가·배신 기사 5종 변주·에필로그 12챕터·시즌 전환·팀 소개 문장 풀 및 반복 방지 이력 확대
                  </div>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-emerald-400/45 bg-gradient-to-b from-emerald-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-emerald-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.3.1 오프시즌 정산 · 재계약/매각 · 성장·케미 버그 수정
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.3.1
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300 leading-relaxed">
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-emerald-200">• 재계약 ↔ 매각 오퍼 자동 정리:</strong> 겹치는 선수 재계약 시 매각 오퍼 자동 제거, 매각 수락 시 재계약 목록 자동 제거
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-sky-200">• 리로드 시 성장 능력치 보존:</strong> 새로고침해도 오프시즌 성장 OVR·나이 유지 + 되돌아간 세이브 자동 복구
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-amber-200">• 이적 후 전 소속팀 케미 유지:</strong> 영입/타 구단 이적 시 원래 구단이 `formerClubs`에 보존되어 구단 연결(초록선) 정상 발동
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0a1019]/90 p-2.5">
                    <strong className="text-violet-200">• 오프시즌 정산 기준 정립:</strong> 직전 시즌 스쿼드 기준 유지비 18%·컵 8강 상금 €5M·이월 잔금/재계약 변동 전체 표시
                  </div>
                </div>
              </div>
              <div className="overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Clapperboard className="h-3 w-3 text-amber-300 shrink-0" />
                    v11.3.0 왕조 에필로그 · 컵/우승 레이스 · 각성 정리
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.3.0
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  3년의 왕조를 도트 시네마로 회고! 컵대회·우승 레이스 기사와 매 시즌 다른 팀 스토리
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-amber-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-amber-200">1. 3시즌 왕조 도트 에필로그</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 시즌 3 완주 시 지난 3년의 결정적 장면을 <strong className="text-white">12종 도트 씬 중 4~5막</strong>으로 회고<br />
                      • 실제 각성 선수·유스·라이벌·컵/챔스 결승·트로피 수로 매번 다른 구성<br />
                      • 왕조 결산·명예의 전당 왕조 아카이브에서 <strong className="text-white">🎬 다시 보기</strong>
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">2. 컵대회 · 우승 레이스 뉴스 &amp; 커뮤</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 자이언트 킬링·4강 빅매치·결승 프리뷰·연장/승부차기·컵 우승/탈락 기사<br />
                      • 우승 경쟁팀 맞대결 프리뷰·결과, 선두 탈환·독주·매직넘버·최종 라운드 드라마<br />
                      • 기사마다 열혈 팬·라이벌 팬·분석가·드립 댓글, 3시즌 내내 같은 문구 반복 방지
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">3. 시즌마다 다른 팀 스토리</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 시즌 1·2·3, 왕조 방어 여부, 연승·슬럼프·컵·영입생·유스에 따라 도입·전환·결말 문장 대폭 확장<br />
                      • 이전 시즌 각성 선수는 <strong className="text-white">이미 팀의 기둥이 된 에이스</strong>로 서술
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-rose-200">4. 이전 시즌 각성 선수 표시 버그 수정</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 시즌 2·3에 1시즌 각성 선수가 훈련장·결산·이번 시즌의 수확·팀 스토리에 다시 나오던 문제 수정<br />
                      • 상승한 능력치와 불꽃 카드 테두리는 그대로 유지
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1120' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-rose-400/45 bg-gradient-to-b from-rose-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-rose-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-rose-200">
                    <ArrowLeftRight className="h-3 w-3 text-rose-300 shrink-0" />
                    v11.2.0 재계약 · FA · 이적 뉴스 · 보관함 개편
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.2.0
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  우승팀도 매 여름 뼈아픈 선택을! 재계약·FA 이탈 · 보스만/바이아웃 · 라이벌행 헤드라인
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-amber-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-amber-200">1. 계약 만료 · FA 이탈 &amp; 상금 상향</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 리그·컵·UCL 성적 상금 대폭 상향(트레블 시 약 <strong className="text-white">€100M+</strong>)<br />
                      • 오프시즌 Step 2에 이적생·에이스·출전 불만·베테랑 등 <strong className="text-white">3~5명 계약 만료</strong> (직접 각성시킨 선수 충성도 -30%, 출전 불만 +20%)<br />
                      • 떠나보낸 선수는 실제 경쟁 빅클럽에 입단해 다음 시즌 적으로 등장
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">2. 여름 이적시장 3대 신규 영입</div>
                    <p className="text-slate-300 leading-relaxed">
                      • <strong className="text-white">자유계약 FA</strong> 탭: 이적료 €0, 계약금만으로 베테랑·원석·보스만 대어(빅클럽 입찰 전쟁) 영입<br />
                      • <strong className="text-white">🎯 포지션 스카우팅 (€8M)</strong>: GK/DF/MF/FW 집중 룰렛<br />
                      • <strong className="text-white">🔥 강등·추락 구단 바이아웃</strong>: 정가 지불 시 협상 100% 통과, 대신 하이재킹 경쟁 치열
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">3. 타 구단 대형 이적 &amp; 라이벌행 헤드라인</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 이적창 종료마다 5대 리그 타 구단 간 대형 이적이 실제 로스터에 반영되고 뉴스로 보도<br />
                      • 우리 팀 출신 선수가 라이벌로 향하면 <strong className="text-white">⚡ SHOCK RIVAL MOVE</strong> 메인 헤드라인으로 승격
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-violet-200">4. 뉴스 도트 일러스트 13종 · 트로피함 시인성 강화</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 메인 뉴스 도트 씬 13종 고급화 + 막판 역전·유스 데뷔·전술 등 기사·커뮤니티 반응 대폭 확충<br />
                      • 대시보드에 황금 <strong className="text-white">트로피함</strong> 버튼(개수·NEW 배지), 고대비 진열장과 시즌 필터<br />
                      • 시즌 사이 화면 전환 시 스크롤이 잠기던 문제 수정
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1110' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                    <Crown className="h-3 w-3 text-amber-400 shrink-0" />
                    v11.1.0 왕조 완성도 · 연출 · UX 9대 개편
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    NEW UPDATE
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  픽셀 트로피 보관함 · 시즌 전환 도트 스토리 · 시즌별 피치/변화 Diff &amp; 오프시즌 완전 통합
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-amber-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-amber-200">
                      1. 픽셀 아트 트로피 보관함 &amp; 개인상 5종 도트 신설
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      • 리그·컵·UCL·발롱도르 + <strong className="text-white">MVP · 최우수 수비수 · 득점왕 · 도움왕 · 골든 글러브</strong> 도트 5종 신설<br />
                      • 마호가니 원목·스포트라이트 2단 진열장을 리그/UCL·결산·왕조 아카이브/랭킹에서 열람
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">
                      2. 시즌 전환 도트 스토리 &amp; 이번 시즌의 수확
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      • <strong className="text-white">[다음 시즌 왕조 이어가기]</strong> 클릭 시 커스텀 감독 아바타·구단 컬러가 반영된 5종 성적 분기 도트 씬과 수확 쇼케이스를 거쳐 오프시즌 진입
                    </p>
                  </div>

                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">
                      3. 오프시즌 유스 피치 연동 &amp; 여름 이적시장 100% 통합
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      • Step 3 유스 콜업에 공용 <strong className="text-white">PitchBoard</strong> 실시간 시너지 프리뷰·직접 클릭 방출 적용<br />
                      • Step 4 여름 이적시장을 정규 시즌 이적시장 UI로 완전 통일(빈자리 현금 단독 영입 → 16명 시 즉시 트레이드 전환)
                    </p>
                  </div>

                  <div className="rounded-xl border border-violet-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-violet-200">
                      4. 왕조 3년 연대기 · 시즌 1|2|3 스냅샷 &amp; 변화 Diff
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      • 왕조 결산/아카이브/랭킹 전 화면에 <strong className="text-white">커스텀 감독 아바타</strong> + 3년 연대기 스토리<br />
                      • 시즌 1·2·3 종료 당시 OVR/나이 피치 스냅샷과 은퇴·영입·유스·성장·노화 변화 리포트 제공
                    </p>
                  </div>

                  <div className="rounded-xl border border-rose-500/30 bg-[#0a1019]/90 p-3 space-y-1 sm:col-span-2">
                    <div className="font-black text-rose-200">
                      5. 결산 [📰 뉴스·여론] 탭 · 시즌별 각성 분리 · 나이 415건 교정 · 기본 탭 [훈련장]
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      • 리그·UCL 종료 후에도 <strong className="text-white">[뉴스·여론]</strong> 탭에서 트레블·발롱도르·영입 평가·베테랑 작별 기사 및 팬 반응 열람<br />
                      • 2·3시즌 이전 각성 잔존 및 OVR 증가폭 불일치 해결 · 인게임 메타 용어 전면 정리 · 성인 선수 나이 오기재 415건 교정 · 스쿼드 기본 탭 <strong className="text-emerald-300">[훈련장]</strong> 우선 노출
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1100' && (
            <div className="space-y-3.5">
              {/* Hero Announcement Card with Pixel-Art Dynasty Illustration */}
              <div className="overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-950/35 via-[#0c121e] to-[#0a0f18] shadow-lg shadow-amber-950/20">
                {/* Top Pixel-Art Dynasty Banner */}
                <div className="relative border-b border-amber-500/25 bg-[#070a12]">
                  <DynastyHeroBannerSvg
                    managerAvatar={activeProfile.managerAvatar}
                    clubPrimaryColor={activeProfile.clubProfile.primaryColor}
                    clubSecondaryColor={activeProfile.clubProfile.secondaryColor}
                  />
                  {/* Compact Corner Badges */}
                  <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-[#090d16]/85 px-2 py-0.5 text-[10px] font-black tracking-wide text-amber-200 backdrop-blur-xs whitespace-nowrap">
                      <Crown className="h-3 w-3 text-amber-400 shrink-0" />
                      3-SEASON DYNASTY UPDATE
                    </span>
                    <span className="rounded-md border border-rose-400/50 bg-rose-950/85 px-2 py-0.5 font-mono text-[10px] font-black text-rose-200 whitespace-nowrap">
                      v11.0 MAJOR
                    </span>
                  </div>
                  {/* 3-Season Progression Caption Strip */}
                  <div className="flex items-center justify-between gap-1 bg-[#0a0f18]/95 px-3 py-1.5 text-[10px] font-extrabold border-t border-amber-500/20">
                    <span className="text-emerald-300 whitespace-nowrap">
                      S1 · 첫 정상 제패
                    </span>
                    <span className="text-slate-600">→</span>
                    <span className="text-sky-300 whitespace-nowrap">
                      S2 · 세대교체·수성전
                    </span>
                    <span className="text-slate-600">→</span>
                    <span className="text-amber-300 whitespace-nowrap">
                      S3 · 전설의 쓰리핏 왕조 👑
                    </span>
                  </div>
                </div>

                {/* Stirring Dynasty Call-to-Arms Copy */}
                <div className="p-4 space-y-3">
                  <div className="space-y-1.5">
                    <h3 className="text-base sm:text-lg font-black leading-snug tracking-tight text-white">
                      “한 시즌의 기적은 누구나 꿈꾼다.
                      <br className="hidden sm:inline" />{' '}
                      <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-orange-300 bg-clip-text text-transparent">
                        세 시즌을 지배해야 비로소 ‘왕조’다.”
                      </span>
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-300">
                      에이스는 나이를 먹고, 라이벌 구단은 유망주 폭풍 성장과 빅딜로 칼을 갑니다.
                      숨 막히는 유지비 압박과 빅클럽의 기습 하이재킹을 뚫어내고 — 당신의 전술과
                      육성으로 <strong className="text-amber-200">3시즌 연속 유럽 제패(THREE-PEAT)</strong>에
                      도전하세요. 이제 진짜 명장의 시대,{' '}
                      <strong className="text-white">3시즌 왕조 커리어</strong>가 개막합니다!
                    </p>
                  </div>

                  {/* 4 Key Update Pillars */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px]">
                    <div className="rounded-xl border border-amber-500/25 bg-[#0a1019]/90 p-3 space-y-1">
                      <div className="font-black text-amber-200">
                        1. 3시즌 왕조 &amp; 4단계 오프시즌 위저드
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        • <strong>Step 1 에이징/성장</strong>: 전 선수(2,380명) 실존 나이·직전 시즌 성적 연동 성장/노화/은퇴 + <span className="text-violet-300">⚡꿈틀 미각성 +2~+3 스텝업 보장</span><br />
                        • <strong>Step 2 재정/클래식/코치</strong>: 상금 vs 유지비(<span className="text-emerald-300">각성 OVR 유지비 50% 감면</span>) · 클래식 1시즌 재계약 · 빅클럽 매각 오퍼 · 수석 코치 시즌별 교체<br />
                        • <strong>Step 3 유스 · Step 4 여름 이적</strong>: OVR 66~82 광폭 성골 유스 콜업 · 빈자리 현금 단독 영입 · 프리시즌 <span className="text-sky-300">적응기 1경기</span>
                      </p>
                    </div>

                    <div className="rounded-xl border border-emerald-500/25 bg-[#0a1019]/90 p-3 space-y-1">
                      <div className="font-black text-emerald-200">
                        2. 글로벌 주간 왕조 랭킹(TOP 30) &amp; 격리
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        • 기존 <strong className="text-white">일일 TOP 20 · 주간 TOP 10</strong>은 오직 <strong>시즌 1(단판)</strong> 전용으로 완전 격리<br />
                        • 3시즌 완주 시 <strong className="text-amber-300">주간 글로벌 왕조 TOP 30</strong>(매주 월요일 00:00 KST 리셋 · 5대 리그 전체 풀 필수)에 등록, 3시즌 통산 베스트 11 &amp; 시즌 3 피치 1v1 도전
                      </p>
                    </div>

                    <div className="rounded-xl border border-rose-500/25 bg-[#0a1019]/90 p-3 space-y-1">
                      <div className="font-black text-rose-200">
                        3. 5대 리그 세대교체 · 하이재킹 · 리그 뉴스/여론
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        • 타팀 유망주 폭풍 성장·포텐 각성·유럽 5대 리그 대형 이적으로 매 시즌 리그 판도 변화<br />
                        • OVR 84+/급매 협상 시 라이벌 <strong className="text-rose-300">🚨 하이재킹</strong>(+€15~35M 맞불 vs 철수) · 올 시즌 은퇴 노장 잠금<br />
                        • 상단 <strong className="text-sky-300">📰 뉴스</strong> 버튼으로 이적 스포일러·훈련 근접·현지 언론·팬 댓글 확인
                      </p>
                    </div>

                    <div className="rounded-xl border border-sky-500/25 bg-[#0a1019]/90 p-3 space-y-1">
                      <div className="font-black text-sky-200">
                        4. 영구 감독 커리어 프로필 &amp; 셀프 드림 매치
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        • 5대 리그별 우승 뱃지 · UCL · 트레블 · 각성 배출 · 왕조 쓰리핏을 브라우저에 영구 누적<br />
                        • 드림 매치 <strong className="text-amber-200">🏆 내 명전 팀</strong> 탭에서 과거 나의 단일 시즌/왕조 시즌 3 팀과 1대1 정면 승부!
                      </p>
                    </div>
                  </div>

                  {/* Inspiring Challenge Footer Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/15 px-3 py-2 text-[11px]">
                    <span className="font-bold text-amber-100">
                      🔥 시즌 1 결산에서 <strong className="text-amber-300">[다음 시즌 왕조 이어가기]</strong>를 눌러, 지금 바로 3시즌 왕조의 첫 장을 열어보세요!
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1030' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-rose-400/35 bg-gradient-to-br from-rose-950/30 via-[#0d1420] to-emerald-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-rose-200">
                    <Sparkles className="h-4.5 w-4.5 text-orange-400 shrink-0" />
                    각성 팝업·육성 리밸런싱 &amp; 인터뷰 100종 · 도트 14씬
                  </span>
                  <span className="rounded-md border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-rose-200 whitespace-nowrap">
                    v10.3.0 ~ v10.3.6
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  영구 각성 팝업을 붉은 엠버 클라이맥스 연출로 업그레이드하고, <strong className="text-white">드래프트 예산 €850M 하향 · 시너지 4선+ 필수 기준 · 80초반(+9/+7) 성장폭 상향 · 85~89 난육성 허용 · 저OVR 드문 +10 대각성 · 훈련장 직관 안내</strong>를 적용했습니다.
                  감독 인터뷰·배경 도트·팀 설명·팀 스토리 다양성도 대폭 넓혔습니다.
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-xl border border-rose-400/35 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-rose-300">
                      1. 각성 팝업 클라이맥스 &amp; 저OVR +10 대각성
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• 붉은 엠버 색감 유지 + 용암 글로우·불티·3단계 완결 바·스탯 게이지 업그레이드</li>
                      <li>• 저OVR 원석(≤79) 각성 시 드물게 <strong className="text-white">+9~+10 초대박 대각성</strong> 가능</li>
                      <li>• 훈련장 탭 1줄 3단계 흐름 요약 + 펼치기형 시스템 안내표 추가</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-violet-400/30 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-violet-300">
                      2. 시너지 4선+ 기준 &amp; 80후반(85~89) 난육성
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• 연결 시너지 <strong className="text-white">4선+(+2↑)</strong>부터 본격 공명 · 4선 미만(0~3선) 효율 대폭 감쇠</li>
                      <li>• 집중 육성 대상 <strong className="text-white">OVR 89 이하</strong> 확대 (85~89 투입 가능 · 매우 느림/희박)</li>
                      <li>• 리그·UCL 공통 좌측 포메이션 연동 도트 훈련장 실시간 조건 표시</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-sky-400/30 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-sky-300">
                      3. 감독 인터뷰 100종 &amp; 배경 도트 14씬
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• 기자회견 50종 + 라커룸 50종 = <strong className="text-white">총 100종</strong> 상황별 이벤트</li>
                      <li>• TV 전술 스튜디오 · 우중 터치라인 · 보드진 라운지 · 원정 버스 · 비디오 분석실 · 메디컬실 6씬 신설</li>
                      <li>• 14종 도트 배경 + 전용 테이블/데스크 오버레이 자동 매칭</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-emerald-400/30 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-emerald-300">
                      4. 팀 설명 13종 정체성 &amp; 팀 스토리 확장
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• 위기 반등·로테이션·극강 시너지·다관왕 제왕 등 <strong className="text-white">13종 팀 소개</strong> 문체 다각화</li>
                      <li>• 팀 스토리에 <strong className="text-white">연속 무실점 행진 · 85분+ 극장 결승골 · 초대박 대각성</strong> 챕터 추가</li>
                      <li>• 7분기 에필로그 + 기존 코어 4대 개편(Stint·NFS·2D 터치라인) 통합 유지</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1020' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/30 via-[#0d1420] to-sky-950/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-emerald-200">
                    <Shield className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                    전 모드 안정성 QA 마감 &amp; 모바일 전면 최적화
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-200 whitespace-nowrap">
                    v10.2.0 QA RELEASE
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  스토리 모드·싱글·멀티플레이·일일/주간 랭킹·커스텀 감독 전 영역의 잠재 버그를
                  일괄 수정하고, <strong className="text-white">360px~430px 스마트폰 실사용 기준</strong>
                  으로 레이아웃·터치·모달 스크롤·2D 중계 성능을 전면 최적화했습니다.
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-xl border border-slate-800 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-amber-300">
                      전 모드 크리티컬 버그 수정
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• 스토리 UCL 16강 직행 스킵·타이틀 복귀 세이브 보호 &amp; ★ 미션 배지 전 구간 통일</li>
                      <li>• 멀티리그 방장 커밋 원자성·이탈 잠금 자동 해제·드래프트 타이머 안정화</li>
                      <li>• 드림 매치 연장 전반 이벤트·스킵 연장/PK 판정·주간 TOP 10 라벨 정합화</li>
                      <li>• 신규 모자/장발/의상 도트 표정·포즈 보정 및 포텐 각성 중복 적용 차단</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#090e17] p-3 space-y-1.5">
                    <div className="font-extrabold text-sky-300">
                      모바일(360px~430px) UI · 터치 · 성능 최적화
                    </div>
                    <ul className="space-y-1 text-slate-300 leading-relaxed">
                      <li>• ? 도움말·감독 궁합 팝오버 모바일 화면 이탈 해결 &amp; 수석 코치 터치 팝오버 전환</li>
                      <li>• 헤더·랭킹 모달·피치 벤치 3열·이적시장·실시간 스탯·순위표 가로 넘침 제거</li>
                      <li>• 전 모달 <code className="text-emerald-300">90dvh</code> 단일 스크롤 통일 &amp; 하단 버튼 잘림 해소</li>
                      <li>• 2D 피치/UCL 멀티캐스트 유휴 시 60fps 정지·캐싱·메모리 해제 경량화</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1018' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/30 via-[#0d1420] to-sky-950/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-emerald-200">
                    <Palette className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
                    나만의 감독 &amp; 구단 유니폼 커스텀 대폭 확장!
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-200 whitespace-nowrap">
                    v10.1.8 UPDATE
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  남녀 감독의 <strong className="text-white">헤어스타일 · 머리색 · 의상</strong>과
                  구단 <strong className="text-white">유니폼 패턴 · 자유 컬러 피커</strong>가 대폭
                  확장되었습니다. 타이틀 화면 상단 프로필 바에서 바로 나만의 감독과 유니폼을
                  제작해 보세요.
                </p>

                {/* Live Pixel Showcase */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-[#090e17] p-3 space-y-2">
                    <div className="text-[11px] font-extrabold text-emerald-300">
                      신규 남녀 감독 스타일 미리보기
                    </div>
                    <div className="flex items-end justify-around py-1">
                      <PixelManagerAvatar
                        avatar={{
                          gender: 'male',
                          skinTone: 'peach',
                          hairStyle: 'cap',
                          hairColor: 'brown',
                          outfit: 'team_polo',
                        }}
                        clubPrimaryColor="#10b981"
                        clubSecondaryColor="#f8fafc"
                        size={48}
                      />
                      <PixelManagerAvatar
                        avatar={{
                          gender: 'male',
                          skinTone: 'warm',
                          hairStyle: 'curly',
                          hairColor: 'auburn',
                          outfit: 'tuxedo',
                        }}
                        size={48}
                      />
                      <PixelManagerAvatar
                        avatar={{
                          gender: 'female',
                          skinTone: 'light',
                          hairStyle: 'half_up',
                          hairColor: 'ash_pink',
                          outfit: 'female_coat_scarf',
                        }}
                        size={48}
                      />
                      <PixelManagerAvatar
                        avatar={{
                          gender: 'female',
                          skinTone: 'peach',
                          hairStyle: 'braid',
                          hairColor: 'blonde',
                          outfit: 'female_team_polo',
                        }}
                        clubPrimaryColor="#2563eb"
                        clubSecondaryColor="#fbbf24"
                        size={48}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#090e17] p-3 space-y-2">
                    <div className="text-[11px] font-extrabold text-sky-300">
                      신규 유니폼 패턴 7종 (총 12종)
                    </div>
                    <div className="flex items-center justify-around py-1.5">
                      <JerseySvg
                        primaryColor="#1e3a8a"
                        secondaryColor="#fbbf24"
                        pattern="chevron"
                        label="CHV"
                        size={42}
                      />
                      <JerseySvg
                        primaryColor="#b91c1c"
                        secondaryColor="#ffffff"
                        pattern="checkered"
                        label="CHK"
                        size={42}
                      />
                      <JerseySvg
                        primaryColor="#0f172a"
                        secondaryColor="#10b981"
                        pattern="center_band"
                        label="BND"
                        size={42}
                      />
                      <JerseySvg
                        primaryColor="#7c3aed"
                        secondaryColor="#38bdf8"
                        pattern="gradient"
                        label="GRD"
                        size={42}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#0d1420] p-3.5 space-y-1.5">
                  <div className="text-xs font-extrabold text-white">
                    1. 남녀 감독 헤어 · 머리색 · 의상 확장
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                    <li>
                      <strong className="text-emerald-300">남성 헤어 9종</strong>: 컬리 펌 · 모히칸
                      페이드 · 장발 묶음머리 · 팀 컬러 연동 터치라인 캡 추가
                    </li>
                    <li>
                      <strong className="text-emerald-300">여성 헤어 8종</strong>: 숏 픽시컷 · 로우
                      트윈테일 · 반묶음 롱헤어 · 사이드 브레이드 추가
                    </li>
                    <li>
                      <strong className="text-emerald-300">머리색 9종 · 남 9 / 여 8 의상</strong>:
                      턱시도 · 니트 베스트 · 레더 재킷 · 울 코트 &amp; 머플러 · 가디건 · 팀 폴로 및
                      랜덤 외형 지원
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1420] p-3.5 space-y-1.5">
                  <div className="text-xs font-extrabold text-white">
                    2. 유니폼 12종 패턴 · 자유 컬러 피커
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                    <li>
                      <strong className="text-sky-300">신규 패턴 7종</strong>: 핀스트라이프 · V
                      쉐브론 · 쿼터 · 센터 밴드 · 체스트 밴드 · 체커보드 · 그라데이션
                    </li>
                    <li>
                      <strong className="text-sky-300">자유 컬러 피커 &amp; 스왑</strong>: 메인
                      18종 · 보조 16종 추천 팔레트 + 직접 색상 선택(HEX) + 색상 반전 · 랜덤 유니폼
                    </li>
                    <li>
                      <strong className="text-sky-300">프리셋 10슬롯</strong>: 나만의 감독·유니폼
                      조합을 최대 10개까지 보관하고 즉시 전환
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v100' && (
            <div className="space-y-3.5">
              {/* Hero Story Banner + Live Pixel Scene */}
              <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/30 via-[#0d1420] to-emerald-950/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-amber-200">
                    <BookOpen className="h-4.5 w-4.5 text-amber-400 shrink-0" />
                    「스토리 모드」 7종 · 그 시절 5대 리그 룰렛 통합 개편!
                  </span>
                  <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200 whitespace-nowrap">
                    v10.1.6 UPDATE
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  <strong className="text-white">
                    23-24 바이엘 레버쿠젠
                  </strong>
                  ·{' '}
                  <strong className="text-white">
                    09-10 인테르 밀란
                  </strong>
                  을 포함한 7종 스토리 모드와{' '}
                  <strong className="text-sky-200">
                    시나리오별 익명 도전 · 완주 · ★★★ 달성률 집계
                  </strong>
                  , 그리고{' '}
                  <strong className="text-amber-200">
                    KST 일일(오늘 TOP 20) + 주간(월~일 TOP 10) 통합 랭킹 제도
                  </strong>
                  를 함께 제공합니다.
                </p>
                <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b12]">
                  <StoryPixelSceneSvg
                    backdrop="bayarena_unbeaten"
                    accentColor="#dc2626"
                    characters={STORY_SCENARIOS[5].introSlides[1].characters}
                  />
                </div>
              </div>

              {/* 7 Scenarios Compact Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
                {STORY_SCENARIOS.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-slate-800 bg-[#090f19] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-white truncate">
                        {sc.seasonLabel} {sc.clubName}
                      </span>
                      <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-amber-300 whitespace-nowrap">
                        €{sc.cashBudgetM}M
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-300">
                      《{sc.title}》
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {sc.leagueLabel} · {sc.cupLabel}
                      {sc.uclLabel ? ` · ${sc.uclLabel}` : ''} · {sc.transferRuleLabel}
                    </div>
                  </div>
                ))}
              </div>

              {/* 3 Core Design Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 space-y-1">
                  <div className="font-extrabold text-rose-200">
                    수동 지휘 · 라이벌 밸런스
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    [빠른 선발]과 수동 배치·전술 로테이션을 모두 지원하며, 맨유·아스널 라이벌 전력 보정으로 7종 모두 팽팽한 긴장감을 제공합니다.
                  </p>
                </div>
                <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3 space-y-1">
                  <div className="font-extrabold text-sky-200">
                    그 시절 5대 리그 룰렛 (3+1회)
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    싱글플레이와 동일한 시즌 3회 + UCL 직전 1회(창당 3회) 룰렛으로 진행되며, 풀은 100% 그 시절 자국 전체 + 타 4대 리그 상위 4팀입니다.
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-1">
                  <div className="font-extrabold text-emerald-200">
                    도전과제 · 일일 랭킹 완전 분리
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    일반 커리어 세이브·레거시 도전과제 24종·일일 랭킹과 완전 격리되며 전용 ★★★ 별 도감(최대 21★)으로 기록됩니다.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v910' && (
            <div className="space-y-3.5">
              {/* Hero Difficulty Banner */}
              <div className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-950/30 via-[#0d1420] to-amber-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-rose-200">
                    <Flame className="h-4.5 w-4.5 text-rose-400 shrink-0" />
                    난이도 상승! 전략 · 시너지 · 각성 중심 밸런스 개편
                  </span>
                  <span className="rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-rose-200 whitespace-nowrap">
                    v9.10.0 BALANCE
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-300">
                  단순 오버롤 찍누 대신{' '}
                  <strong className="text-white">
                    드래프트 · 4색 케미 · 감독 궁합 · 전술 변주 · 포텐 각성
                  </strong>
                  이 모두 맞물렸을 때 역사 최강 보스(14-15 바르사 등)에 도전할 수 있도록 출발선과 클래식 유입 속도를 다듬었습니다.
                </p>
              </div>

              {/* 3 Key Balance Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] tabular-nums">
                <div className="rounded-xl border border-emerald-500/30 bg-[#090f19] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-emerald-200">
                      드래프트 예산 축소
                    </span>
                    <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-emerald-300">
                      €950M → €{DRAFT_BUDGET_CAP_M}M
                    </span>
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    초반 무페널티 슈퍼팀 구성을 억제하고 FFP 경계 압박을 높였습니다. 아낀 잔여 예산은{' '}
                    <strong className="text-slate-200">상한 없이 100% 이적 현금</strong>으로 이월됩니다.
                  </p>
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-[#090f19] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-sky-200">
                      빅클럽 균등 랜덤 룰렛
                    </span>
                    <span className="rounded bg-sky-500/15 border border-sky-400/35 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-sky-300">
                      평균 {BIG_CLUB_RANDOM_DRAFT_MIN_AVG}+ (12팀)
                    </span>
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    유럽 빅클럽 12팀은 포지션 버킷 내{' '}
                    <strong className="text-slate-200">균등 랜덤 추출</strong>(표시 3장은 OVR순 정렬)로 개편하고, 중하위권 84팀은 OVR 상위순을 유지합니다(싱글·멀티 공용).
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-[#090f19] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-amber-200">
                      클래식 FA 확률 하향
                    </span>
                    <span className="rounded bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-amber-300">
                      15~30% (우승 34%)
                    </span>
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    일반 현역 트레이드는 유지하고, 시대별 클래식 FA 성사율만 30%대 → 20%대 및 현금 가산{' '}
                    <strong className="text-slate-200">
                      €10M당 +{CASH_LEGEND_CHANCE_PER_10M}%p(최대 +{CASH_LEGEND_CHANCE_MAX_BONUS}%p)
                    </strong>
                    로 낮췄습니다.
                  </p>
                </div>
              </div>

              {/* Engine Preservation Note */}
              <div className="rounded-xl border border-slate-800 bg-[#0b111c] px-3.5 py-2.5 text-[11px] text-slate-300 flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  <strong className="text-white">경기 엔진 케미·시너지·전술 비중 현행 유지:</strong>{' '}
                  낮아진 출발선 위에서 시너지·감독 궁합·수석 코치·포텐 각성으로 만드는 역전의 가치가 더 선명해집니다.
                </span>
              </div>
            </div>
          )}

          {activeTab === 'v99' && (
            <div className="space-y-3.5">
              {/* 1. Upgraded Retro Pixel Hero Art Preview */}
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    첫 화면 고급 도트 일러스트 리디자인
                  </span>
                  <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 whitespace-nowrap">
                    280×108 픽셀 · 실시간 감독 연동
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#060b14]">
                  <RoadToTrebleHeroSvg />
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300">
                  디더링 야간 스타디움·관중석·투광등 빛줄기·잔디 스트라이프·3D 트로피 받침대·정상 빅이어 &amp; 고트(GOAT) 반짝임을 고밀도 도트 아트로 업그레이드하고, 출발선에 <strong className="text-emerald-200">내가 커스텀한 감독 도트 캐릭터와 구단 깃발</strong>이 실시간 반영됩니다.
                </p>
              </div>

              {/* 2. Compact Profile Bar + Streamlined Quick Start Flow */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] text-slate-300">
                <div className="rounded-xl border border-slate-800 bg-[#090f19] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-200">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    첫 화면 1줄 감독 · 구단 커스텀 바
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    첫 화면 슬림 프로필 바에서 감독 외형·이름·구단명·유니폼 디자인을 한 번에 커스텀하고 영구 저장합니다(싱글·멀티플레이 자동 연동 · 프리셋 6개 지원).
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#090f19] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                    <Wand2 className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    새 시즌 빠른 시작 (중복 입력 제거)
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    [새 시즌 시작] 클릭 시 구단·외형 입력을 생략하고 바로 <strong className="text-white">드래프트 풀 · 포메이션 · 전술 → 감독 특성 선택</strong>으로 진입합니다. 각 단계 상단 칩에서 언제든 모달 수정도 가능합니다.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v98' && (
            <div className="space-y-3.5">
              {/* 1. Draft Quick Lineup + UCL Preview Inline Tactics */}
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <Wand2 className="h-3.5 w-3.5" />
                    멀티리그 드래프트 [빠른 선발] &amp; UCL 프리뷰 실시간 전술 수정
                  </span>
                  <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200 whitespace-nowrap">
                    방장 · 참가자 전원 지원
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300">
                  <div className="rounded-xl border border-slate-800 bg-[#090f19] p-3 space-y-1">
                    <div className="font-extrabold text-emerald-200">
                      드래프트 원클릭 [빠른 선발]
                    </div>
                    <p className="leading-relaxed text-slate-400">
                      싱글과 동일한 최적 라인업 엔진으로 11선발·5벤치를 원클릭 자동 배치하고, 중복 픽·턴 꼬임 가드와 v9.4 룰렛 포텐/시너지 프리뷰를 통일했습니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#090f19] p-3 space-y-1">
                    <div className="font-extrabold text-sky-200">
                      UCL 1·2차전 프리뷰 직접 전술 정비
                    </div>
                    <p className="leading-relaxed text-slate-400">
                      토너먼트 매 라운드(~강) 프리뷰에서 10종 포메이션(3-2-4-1 포함)·5대 전술·공용 피치보드 라인업을 직접 수정하고 시뮬 전 호스트에 즉시 동기화합니다.
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Awakening Summary Fix & Dedup + Popup Queue & v9.x Parity */}
              <div className="rounded-2xl border border-orange-500/25 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-orange-300">
                    <Flame className="h-3.5 w-3.5" />
                    각성 결산 반영 · 중복 팝업 차단 · 싱글 v9.x 디자인/기능 통일
                  </span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>
                      <strong className="text-white">각자 팀 결산 각성 완벽 반영:</strong> 방장·참가자 전원 결산 피치·카드·표·점수에 각성 상승 OVR, 붉은 불꽃 효과, 각성 목록이 정상 표시됩니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>
                      <strong className="text-white">각성 팝업 1회 노출 가드 &amp; 단일 팝업 큐:</strong> 시즌·선수 고유 키 기반 1회 가드로 중복 노출을 차단하고, 모든 모달이 겹치지 않고 순차 표시됩니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span>
                      <strong className="text-white">싱글 v9.x 완전 동기화:</strong> FFP 케미 페널티(-8/-14) 교정, 수석 코치·전술 노출도·시대 클래식 배지·H2H 팀 스토리까지 멀티리그 전역 통일.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'v97' && (
            <div className="space-y-4">
              {/* Transfer Market Virtual Swap Preview Mockup */}
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0d1522] p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300">
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    이적시장 가상 교체(스왑) 시너지 프리뷰 → 제안 확정
                  </span>
                  <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200 whitespace-nowrap">
                    싱글 · 클래식 FA · 멀티리그 공통
                  </span>
                </div>

                {/* Compact Before -> After Delta Preview Bar */}
                <div className="rounded-xl border border-slate-800 bg-[#090f19] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-200">
                      내 포메이션 피치에 임시 교체 투입
                    </span>
                    <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-200 whitespace-nowrap">
                      제안 확정 전 무제한 비교 · 원복 가능
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
                    {[
                      { label: '시너지 연결선', val: '24 → 28', delta: '+4', tone: 'text-emerald-300' },
                      { label: '팀 케미', val: '82 → 91', delta: '+9', tone: 'text-emerald-300' },
                      { label: '감독 궁합', val: '6 → 7명', delta: '+1 ★', tone: 'text-amber-300' },
                      { label: '실효 OVR', val: '84.6 → 86.1', delta: '+1.5', tone: 'text-sky-300' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg border border-slate-800/90 bg-[#0d1421] px-2 py-1.5"
                      >
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">
                          {stat.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] font-black text-white whitespace-nowrap">
                          {stat.val}
                        </div>
                        <div className={`font-mono text-[10px] font-black ${stat.tone}`}>
                          {stat.delta}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    내 스쿼드 선수와 상대·클래식 선수를 클릭하면 즉시 거래되지 않고 피치 위 시너지선·케미·감독 궁합·포지션 적합도·A/M/D·현금 잔액 변화를 먼저 확인한 뒤{' '}
                    <strong className="text-emerald-200">제안 확정</strong>으로 최종 요청합니다.
                  </p>
                </div>
              </div>

              {/* Awakening 100-Season Diagnostic Calibration */}
              <div className="rounded-2xl border border-orange-500/25 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-orange-300">
                    <Flame className="h-3.5 w-3.5" />
                    포텐 각성 실측 진단 &amp; 저발동 병목 해소
                  </span>
                  <span className="rounded bg-orange-500/15 border border-orange-400/35 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-200 whitespace-nowrap">
                    시즌 0~3명 체감 최적화
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl border border-slate-800 bg-[#090f19] p-2.5 space-y-1">
                    <div className="font-bold text-white">저발동 병목 원인 수정</div>
                    <p className="text-[10.5px] leading-relaxed text-slate-300">
                      연속 출전 과감쇠(주전 고정 시 확률 55% 증발)를 해소하고, 윙·풀백·GK의 인접 시너지 +1↑ 공명 및 UCL 토너먼트 자동진행 각성 판정 누락을 수정했습니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#090f19] p-2.5 space-y-1">
                    <div className="font-bold text-white">인플레·남발 억제 원칙 유지</div>
                    <p className="text-[10.5px] leading-relaxed text-slate-300">
                      저활용(케미·궁합 불일치) 0% 억제, 시대별 클래식 0%, 88~89+ 극희박(×0.04 · 최대 +2), 4명+ 남발 차단은 그대로 유지됩니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'story' && (
            <div className="space-y-4">
              {/* Diverse Team Intro Preview */}
              <div className="rounded-2xl border border-slate-800 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <BookOpen className="h-3.5 w-3.5" />
                    팀 소개 표현 다양성 대폭 확장
                  </span>
                  <span className="rounded bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                    9가지 시즌 정체성 분기
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl border border-slate-800/90 bg-[#090f19] p-2.5 space-y-1">
                    <div className="text-[10px] font-black text-emerald-300">
                      선수명 없는 팀·감독 정체성 서술
                    </div>
                    <p className="leading-relaxed text-slate-200">
                      “특정 스타에 기대기보다 3-2-4-1 점유율 축구와 빈틈없는 로테이션으로 시즌 내내 균형을 지킨 팀이었다.”
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800/90 bg-[#090f19] p-2.5 space-y-1">
                    <div className="text-[10px] font-black text-sky-300">
                      듀오·트리오 · 언더독 · 각성 군단 · 신구 조화
                    </div>
                    <p className="leading-relaxed text-slate-200">
                      공격 듀오·중원 사령탑 축·철벽 수비 라인, FFP 제약 돌파, 포텐 각성 군단 등 시즌 색깔에 맞춰 매번 다른 톤으로 완성됩니다.
                    </p>
                  </div>
                </div>
              </div>

              {/* Crisis & Rebound Documentary Team Story Preview */}
              <div className="rounded-2xl border border-slate-800 bg-[#0d1522] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-rose-300">
                    <TrendingDown className="h-3.5 w-3.5" />
                    팀 스토리 — 부진·위기와 반등의 다큐멘터리 회고
                  </span>
                  <span className="rounded bg-rose-500/15 border border-rose-400/35 px-2 py-0.5 text-[10px] font-bold text-rose-200 whitespace-nowrap">
                    기승전결 흐름 연결
                  </span>
                </div>
                <div className="space-y-2 text-[11px]">
                  <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 px-3 py-2 text-slate-200 leading-relaxed">
                    <span className="mr-1.5 rounded bg-rose-500/25 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-rose-200">
                      16~19R · 슬럼프
                    </span>
                    연패·무승 늪, 강팀전 대패·역전패, 핵심 선수 부상 이탈, 전술 파훼 위기, 리그 순위 추락, 컵·UCL 조기 탈락과 준우승의 아쉬움까지 실제 시즌 로그에서 자동 포착합니다.
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    단순 사건 나열이 아니라{' '}
                    <strong className="text-slate-200">
                      위기·부진 → 수석 코치 합류·이적 보강·전술 변주·각성을 통한 반등(또는 끝내 넘지 못한 벽)
                    </strong>
                    으로 이어지는 입체적인 시즌 연대기를 완성합니다.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ranking' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-800 bg-[#0d1522] p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-sky-300">
                    <Globe className="h-3.5 w-3.5" />
                    KST 일일 TOP 20 + 주간(월~일) TOP 10 랭킹 &amp; 5대 리그 공정성 기준
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-slate-900 border border-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                    <Calendar className="h-3 w-3 text-sky-400" />
                    매주 월요일 00:00(KST) 초기화
                  </span>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {[
                    { label: '🏆 주간 (월~일)', badge: `TOP ${GLOBAL_WEEKLY_TOP_LIMIT}`, active: true },
                    { label: '오늘', badge: `TOP ${GLOBAL_DAILY_TOP_LIMIT}`, active: true },
                    { label: '어제', badge: `TOP ${GLOBAL_PAST_DAY_ARCHIVE_LIMIT}`, active: false },
                    { label: '이번 주 이전 날짜', badge: `TOP ${GLOBAL_PAST_DAY_ARCHIVE_LIMIT} 아카이브`, active: false },
                  ].map((tabItem) => (
                    <div
                      key={tabItem.label}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                        tabItem.active
                          ? 'border-sky-400/55 bg-sky-500/18 text-sky-200'
                          : 'border-slate-800 bg-[#090f19] text-slate-400'
                      }`}
                    >
                      <span>{tabItem.label}</span>
                      <span className="rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                        {tabItem.badge}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] leading-relaxed text-slate-300">
                  당일은 <strong className="text-sky-200">일일 TOP 20</strong>으로 실시간 경쟁하고, 월요일~일요일 전체 최고 기록은{' '}
                  <strong className="text-amber-300">주간 TOP 10</strong>으로 일주일 내내 유지됩니다(지난 날짜별{' '}
                  <strong className="text-slate-200">TOP 3</strong> 아카이브 병행). 공정성을 위해{' '}
                  <strong className="text-rose-300">
                    5대 리그 풀 전체 체크 + 오늘(KST) 완료 시즌
                  </strong>
                  만 제출할 수 있으며, 모든 명전 기록에 완료 날짜가 표기됩니다.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'classics' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                {/* 3-2-4-1 Mini Pitch SVG */}
                <div className="sm:col-span-5 rounded-2xl border border-slate-800 bg-[#0d1522] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-300">
                      {formation3241.name} 포메이션
                    </span>
                    <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200 whitespace-nowrap">
                      중원 밀도 96
                    </span>
                  </div>
                  <div className="pitch-surface relative mx-auto aspect-[4/3.1] w-full max-w-[260px] overflow-hidden rounded-xl border border-emerald-500/25">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-full w-full"
                      aria-label="3-2-4-1 포메이션 구조 프리뷰"
                    >
                      <rect x="4" y="4" width="92" height="92" rx="2" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.6" />
                      <line x1="4" y1="50" x2="96" y2="50" stroke="rgba(255,255,255,0.14)" strokeWidth="0.5" />
                      <circle cx="50" cy="50" r="11" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.5" />
                      <rect x="28" y="31" width="44" height="30" rx="3" fill="rgba(16,185,129,0.10)" stroke="rgba(52,211,153,0.45)" strokeDasharray="2 1.5" strokeWidth="0.6" />
                      {formation3241.links.map(([a, b]) => {
                        const sa = formation3241.slots[a];
                        const sb = formation3241.slots[b];
                        if (!sa || !sb) return null;
                        return (
                          <line key={`${a}-${b}`} x1={sa.x} y1={sa.y} x2={sb.x} y2={sb.y} stroke="rgba(52,211,153,0.38)" strokeWidth="0.65" />
                        );
                      })}
                      {formation3241.slots.map((s) => (
                        <g key={s.index}>
                          <circle
                            cx={s.x}
                            cy={s.y}
                            r="4.2"
                            fill="#0f172a"
                            stroke={
                              s.position === 'MF'
                                ? '#34d399'
                                : s.position === 'FW'
                                  ? '#fbbf24'
                                  : s.position === 'DF'
                                    ? '#38bdf8'
                                    : '#94a3b8'
                            }
                            strokeWidth="1"
                          />
                          <text x={s.x} y={s.y + 1.3} textAnchor="middle" fontSize="2.7" fontWeight="800" fill="#f8fafc">
                            {s.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>

                {/* Era Classics Sub-Attribute Contrast */}
                <div className="sm:col-span-7 rounded-2xl border border-slate-800 bg-[#0d1522] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300">
                      <Crown className="h-3.5 w-3.5" />
                      시대별 클래식(60s~10s) · 세부능력치 차별화
                    </span>
                    <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      동일 OVR 92
                    </span>
                  </div>
                  {previewPlayers.busquets && previewPlayers.vanDijk && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {[
                        {
                          player: previewPlayers.busquets,
                          bars: [
                            { label: 'PAS', val: previewPlayers.busquets.attrs.pas, color: 'bg-emerald-400' },
                            { label: 'PHY', val: previewPlayers.busquets.attrs.phy, color: 'bg-amber-400/80' },
                          ],
                        },
                        {
                          player: previewPlayers.vanDijk,
                          bars: [
                            { label: 'PAS', val: previewPlayers.vanDijk.attrs.pas, color: 'bg-emerald-400/80' },
                            { label: 'PHY', val: previewPlayers.vanDijk.attrs.phy, color: 'bg-rose-400' },
                          ],
                        },
                      ].map(({ player, bars }) => (
                        <div key={player.id} className="rounded-xl border border-slate-800/90 bg-[#090f19] p-2 space-y-1.5">
                          <div className="pointer-events-none">
                            <PlayerCard player={player} compact />
                          </div>
                          {bars.map((b) => (
                            <div key={b.label} className="flex items-center gap-1.5 px-1 text-[10px]">
                              <span className="w-6 font-mono font-bold text-slate-400">{b.label}</span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                                <div className={`h-full rounded-full ${b.color}`} style={{ width: `${b.val}%` }} />
                              </div>
                              <span className="w-5 text-right font-mono font-black text-slate-200 tabular-nums">{b.val}</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0d1420] px-4 py-3 sm:px-5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
            <span className="relative flex h-4 w-4 items-center justify-center">
              <input
                id="whats-new-dont-show-checkbox"
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="peer sr-only"
              />
              <span className="flex h-4 w-4 items-center justify-center rounded border border-slate-600 bg-slate-900 transition peer-checked:border-emerald-400 peer-checked:bg-emerald-500">
                {dontShowAgain && (
                  <Check className="h-3 w-3 text-slate-950 stroke-[3]" />
                )}
              </span>
            </span>
            <span className="whitespace-nowrap">
              다시 보지 않기{' '}
              <span className="text-[10px] text-slate-500">
                (다음 업데이트 시 자동 재안내)
              </span>
            </span>
          </label>

          <div className="flex items-center gap-2 ml-auto">
            {onOpenPatchNotes && (
              <button
                type="button"
                onClick={() => {
                  if (dontShowAgain) {
                    dismissWhatsNewForVersion(CURRENT_APP_VERSION);
                  }
                  onOpenPatchNotes();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 hover:border-sky-400/50 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <ScrollText className="h-3.5 w-3.5 text-sky-400" />
                <span>전체 패치노트</span>
              </button>
            )}
            <button
              id="whats-new-confirm-btn"
              type="button"
              onClick={handleClose}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
