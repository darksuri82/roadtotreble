import {
  ArrowLeftRight,
  Briefcase,
  Check,
  Clapperboard,
  Coins,
  Crown,
  Globe,
  Palette,
  ScrollText,
  Shield,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { loadActiveUserProfile } from '../../utils/clubPresets';
import { PixelEventSceneBanner } from './PixelEventSceneBanner';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v11.1.0 ~ v11.6.0';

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

type WhatsNewTabId = 'v1160' | 'v1140' | 'v1130' | 'v1120' | 'v1110';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
  icon: typeof Crown;
}> = [
  { id: 'v1160', label: '🎯 밀착 마크 · 선수 판매 · 도트/팝업', badge: '11.6.0', icon: Shield },
  { id: 'v1140', label: '💼 구단 재정 · 1인 1구단 · 윙백', badge: '11.5.0', icon: Briefcase },
  { id: 'v1130', label: '🎨 고밀도 도트 · 라이벌 필터 · 에필로그', badge: '11.3.3', icon: Clapperboard },
  { id: 'v1120', label: '✍️ 재계약 · FA · 이적 뉴스', badge: '11.2', icon: ArrowLeftRight },
  { id: 'v1110', label: '🏆 왕조 완성 · 보관함', badge: '11.1', icon: Crown },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

interface WhatsNewModalProps {
  onClose: () => void;
  onOpenPatchNotes?: () => void;
}

export function WhatsNewModal({
  onClose,
  onOpenPatchNotes,
}: WhatsNewModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1160');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const activeProfile = useMemo(() => loadActiveUserProfile(), []);

  const handleClose = () => {
    if (dontShowAgain) {
      dismissWhatsNewForVersion(CURRENT_APP_VERSION);
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[92] flex items-center justify-center bg-black/82 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0a0f18] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0d1421] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/12 text-emerald-300">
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
                <span className="rounded-md border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
                  {CURRENT_APP_VERSION}
                </span>
                <span className="hidden sm:inline font-mono text-[10px] text-slate-400 whitespace-nowrap">
                  최근 {WHATS_NEW_MAX_UPDATES}개 업데이트 ({WHATS_NEW_HIGHLIGHT_RANGE})
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                최근 {WHATS_NEW_MAX_UPDATES}개 주요 패치의 핵심 변경점만 깔끔하게 모아 보여드립니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="업데이트 안내 닫기"
            className="rounded-lg border border-slate-700/80 bg-slate-900/90 p-1.5 text-slate-400 transition hover:border-slate-500 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Tab Bar */}
        <div
          role="tablist"
          aria-label="업데이트 카테고리"
          className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-800/90 bg-[#080c14] px-3.5 py-2 sm:px-5"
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
                    ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200'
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
          {activeTab === 'v1160' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.6.0 1:1 밀착 마크 적합도 · 오프시즌 선수 판매 · 밸런스 · 도트/팝업 고급화
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    NEW v11.6.0
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  라이브 중계 <strong className="text-white">1:1 밀착 마크</strong>에 마커의 수비·피지컬·체력 적합도를 반영하고, 오프시즌 재계약 단계에서 직접 선수를 매물로 올려 <strong className="text-amber-200">3초 대기 후 현금 러브콜</strong>을 받을 수 있습니다. 챔스 난이도·타 구단 이적 빈도·구역별 지표와 도트/팝업 완성도도 함께 정비했습니다.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] text-slate-300 leading-relaxed">
                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-200">
                    <Shield className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>1. 1:1 밀착 마크 수비·피지컬 적합도</span>
                  </div>
                  <p>
                    마커의 <strong className="text-white">DEF · PHY · 체력(STA) · 포지션 상성 · 볼위너/스토퍼 특성</strong>으로 적합도 점수를 산출합니다. 선택창 상단에 <strong className="text-emerald-300">★ 최적</strong> / <strong className="text-sky-300">✓ 추천</strong> 배지와 예상 억제력이 표시되며, 최적 마커 투입 시 상대 에이스 관여를 최대 <strong className="text-white">-74%</strong>까지 억제합니다.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-200">
                    <Coins className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>2. 오프시즌 Step 2 [선수 판매] 매물 등록</span>
                  </div>
                  <p>
                    시즌 사이 재계약 화면에서 원하는 선수를 직접 매물로 올릴 수 있습니다. 몸값·예상 판매가·관심도 표 확인 후 등록하면 <strong className="text-amber-200">3초 대기</strong> 뒤 타 구단 현금 러브콜(<strong className="text-white">0~3건</strong>, 입찰 없음 가능)이 도착합니다.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-sky-200">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span>3. 챔스(+0.4) · 타 구단 이적 축소 · 구역 지표 보정</span>
                  </div>
                  <p>
                    UCL 상대 보정을 리그보다 살짝 어려운 <strong className="text-white">+0.4</strong>로 완화하고 타 클럽 간 이적 건수를 약 절반으로 줄였습니다. 구역별 지표의 천장 포화(99 고정)와 경기 전 프리뷰 시너지 누락도 수정해 우세/열세가 정확히 드러납니다.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-violet-200">
                    <Palette className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                    <span>4. 고밀도 도트 업그레이드 &amp; 깔끔한 팝업 정돈</span>
                  </div>
                  <p>
                    훈련장 360px 고밀도 도트 배너와 뉴스·경영 씬 디테일을 보강하고, 전술 파훼·감독 이벤트·각성 팝업을 깔끔한 다크 슬레이트 프레임으로 통일했습니다. 업데이트 안내 팝업은 최신 <strong className="text-white">5개 패치</strong>만 유지해 한눈에 보기 쉽도록 정리했습니다.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1140' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-b from-emerald-950/30 via-[#0c121e] to-[#0a0f18] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.5.0 선수 중복 근본 차단 · 감독 특성 밸런스 · 윙백 풀 확충
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.5.0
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
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.1.0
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
