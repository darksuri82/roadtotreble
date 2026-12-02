import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  Briefcase,
  Check,
  Coins,
  Palette,
  ScrollText,
  Shield,
  ShieldCheck,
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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v11.4 ~ v11.6.3';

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

type WhatsNewTabId = 'v1163' | 'v1162' | 'v1161' | 'v1160' | 'v1140';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
  icon: typeof Shield;
}> = [
  { id: 'v1163', label: '📖 스토리 훈련장 공명 · 이적 가이드', badge: '11.6.3', icon: BookOpen },
  { id: 'v1162', label: '🛡️ 멀티·스토리 격리 & 핵심 핫픽스', badge: '11.6.2', icon: ShieldCheck },
  { id: 'v1161', label: '📊 점유율·xG 상한 제거 · 실축 곡선', badge: '11.6.1', icon: Activity },
  { id: 'v1160', label: '🎯 밀착 마크 · 선수 판매 · 도트/팝업', badge: '11.6.0', icon: Shield },
  { id: 'v1140', label: '💼 구단 재정 · 1인 1구단 · 윙백', badge: '11.5.0', icon: Briefcase },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1163');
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
          {activeTab === 'v1163' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 text-[10px] font-black text-sky-200">
                    <BookOpen className="h-3 w-3 text-sky-300 shrink-0" />
                    v11.6.3 스토리 모드 훈련장 공명 조화 &amp; 이적 가이드 정합화
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    NEW v11.6.3
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  스토리 7종 핵심 스타 개막 즉시 훈련장 자동 투입! OVR 85~89·시너지 2선+ 공명 각성 정상화
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">1. 개막 훈련장 핵심 선수 자동 배치</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 7종 시나리오 시작 시 <strong className="text-white">박지성 · 바디 · 마레즈 · 비르츠 · 손흥민 · 밀리토</strong> 등 핵심 육성 선수(최대 2명)가 훈련장에 자동 투입됩니다.<br />
                      • 리그·UCL 훈련장에 <strong className="text-amber-200">★ 미션</strong>·<strong className="text-sky-200">📖 공명</strong> 배지와 우선 정렬을 추가했습니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">2. 스토리 공명(OVR 85~89 · 2선+) &amp; 이적 도움말</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 스토리 공명 선수가 <strong className="text-white">OVR 85~89 난육성·4선 미만 95% 정체</strong>에 막히지 않도록 완화해 주포지션·2선+만으로 정상 속도로 ⚡꿈틀·각성됩니다(싱글 커리어 무변동).<br />
                      • 스토리 이적시장 `?` 도움말에서 미적용 항목(하이재킹·클래식 FA)을 정리했습니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1162' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <ShieldCheck className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.6.2 멀티플레이·스토리 모드 격리 &amp; 핵심 핫픽스
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.6.2
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  멀티플레이·스토리 모드에 흘러들던 싱글 세이브 오혼입 전면 차단 &amp; 긴급 버그 일괄 수정!
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">1. 멀티플레이 공용 UI 싱글 격리</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 드래프트·전술실·이적시장·중계·결산에서 <strong className="text-white">싱글 컨디션·집중 육성·⚡꿈틀·적응기·수석 코치</strong>가 역류하던 현상 전면 차단<br />
                      • 멀티 리그 중계·전술실에 해당 멀티 시즌 고유 컨디션·수석 코치·FFP 페널티 정확 반영
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">2. 멀티 핵심 버그 4건 수정</div>
                    <p className="text-slate-300 leading-relaxed">
                      • <strong className="text-white">1대1 아레나</strong> 게스트 승부차기(PK) 스코어 반전 표기 수정<br />
                      • <strong className="text-white">4인 1차전 자동 맞대결</strong> 각성·코치·FFP·전술 노출·양면 자동 교체 정상화<br />
                      • UCL 전원 탈락 시 전 인간 16인 중복 차단 &amp; <strong className="text-white">FFP 2단계 동결</strong> 안내 모달 정상 진입
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-[#0a1019]/90 p-3 space-y-1 sm:col-span-2">
                    <div className="font-black text-amber-200">3. 스토리 모드 7종 격리 &amp; 시대 로스터 원형 보존</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 스토리 결산에서 2026 싱글 <strong className="text-white">뉴스·여론 탭</strong> 숨김 · 2026 친정팀 메타 역참조 제거(레버쿠젠 구단명 중복 해소)<br />
                      • 스토리 세이브 저장/복원 시 AI/UCL 구단 선수의 <strong className="text-white">시대 전용 세부 능력치·스카우트 노트</strong> 원형 그대로 보존
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1161' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.6.1 경기 지표 인위적 상·하한 제거 · 실축형 자연 곡선화
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.6.1
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  점유율이 <strong className="text-white">69%</strong>에서 멈추던 하드 캡과 2D 중계 <strong className="text-white">20~80%</strong> 제한, 기대득점(xG <strong className="text-white">4.10/3.85</strong>)·슈팅·포아송 득점(<strong className="text-white">14골</strong>)의 인위적 상·하한을 모두 제거했습니다. 강제 제한은 없애되 실축처럼 완만하게 수렴하는 자연 곡선을 적용했습니다.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] text-slate-300 leading-relaxed">
                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-200">
                    <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span>1. 점유율 69% 천장 제거 &amp; 실축 로지스틱 곡선</span>
                  </div>
                  <p>
                    매치 엔진(<strong className="text-white">31~69%</strong>)과 2D 피치 중계(<strong className="text-white">20~80%</strong>), 전술·패스 점유 보정의 상·하한을 전면 해제했습니다. 양 팀 중원·패스·전술 상성에 따라 압도 경기에서는 <strong className="text-emerald-300">72~85%</strong>까지 자연스럽게 올라가되, 비현실적 90:10은 남발되지 않습니다.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0d1421] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-sky-200">
                    <Sparkles className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span>2. xG · 슈팅 · 유효슈팅 · 득점 상한 해제</span>
                  </div>
                  <p>
                    기대득점(xG) <strong className="text-white">4.10 / 3.85</strong> 상한과 <strong className="text-white">0.18 / 0.16</strong> 하한, 포아송 <strong className="text-white">14골</strong> 샘플링 캡을 제거했습니다. 일반 경기 밸런스는 유지하면서 압도적 전력차나 수비 봉쇄 경기의 xG·슈팅·득점이 실축처럼 자연스럽게 반영됩니다.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1160' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Sparkles className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.6.0 1:1 밀착 마크 적합도 · 오프시즌 선수 판매 · 밸런스 · 도트/팝업 고급화
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.6.0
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
