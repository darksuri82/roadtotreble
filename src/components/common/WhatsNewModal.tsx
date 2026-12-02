import {
  Activity,
  BookOpen,
  Check,
  Dumbbell,
  Palette,
  ScrollText,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v11.6.2 ~ v11.7.2';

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

type WhatsNewTabId = 'v1172' | 'v1171' | 'v1170' | 'v1163' | 'v1162';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
  icon: typeof Palette;
}> = [
  { id: 'v1172', label: '⚡ 멀티 2배속·전담 마크·빠른선발 · 체력수정', badge: '11.7.2', icon: Activity },
  { id: 'v1171', label: '🎨 멀티·스토리 UX · 도트 · 모달 마감', badge: '11.7.1', icon: Palette },
  { id: 'v1170', label: '🏋️ 멀티리그 훈련장 · 적응기 · NFS', badge: '11.7.0', icon: Dumbbell },
  { id: 'v1163', label: '📖 스토리 훈련장 공명 · 이적 가이드', badge: '11.6.3', icon: BookOpen },
  { id: 'v1162', label: '🛡️ 멀티·스토리 격리 & 핵심 핫픽스', badge: '11.6.2', icon: ShieldCheck },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1172');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);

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
          {activeTab === 'v1172' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Activity className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.7.2 멀티 UX·1대1 전담 마크·2배속 · 싱글 체력 누적 수정
                  </span>
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-emerald-300">
                    NEW v11.7.2
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  로비 0ms 즉시 반응 · 1대1 기본 2배속 &amp; 동기화 템포·1:1 밀착 마크 · 드래프트 빠른 선발 · 체력 소모 버그 수정!
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-cyan-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-cyan-200">1. 로비 즉시 반응 · 1대1 2배속 &amp; 전담 마크</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 멀티리그·1대1 로비 설정에 <strong className="text-white">0ms 낙관적 반영</strong>과 직렬 저장 큐를 적용해 연속 클릭에도 즉시 전환됩니다.<br />
                      • 1대1 블라인드 중계 기본 배속을 <strong className="text-cyan-200">2x 동기화</strong>로 상향하고, 킥오프 공개·하프타임·연장 라커룸에서 <strong className="text-white">잠그기/균형/총공세</strong>와 <strong className="text-amber-200">1:1 밀착 마크</strong>를 디싱크 없이 지원합니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-emerald-200">2. 드래프트 빠른 선발 · 하프타임 체력 누적 수정</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 1대1 블라인드 드래프트와 멀티리그 스네이크 드래프트 내 팀 헤더에 원클릭 <strong className="text-white">[빠른 선발]</strong>을 탑재했습니다.<br />
                      • 싱글·스토리·드림 매치에서 하프타임(<strong className="text-white">45&apos;</strong>)·연장(<strong className="text-white">90&apos;/105&apos;</strong>) 전술 변경 시 이미 소모된 체력이 되살아나던 버그를 수정해 이후 구간만 정확히 반영됩니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1171' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    <Palette className="h-3 w-3 text-emerald-300 shrink-0" />
                    v11.7.1 멀티리그 · 스토리 모드 UX · 도트 · 모달 최종 마감
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.7.1
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  멀티리그 훈련장 즉시 진입 · 다크 슬레이트 모달 &amp; 360px 모바일 마감 · 스토리 7종 도트/트래커 완성!
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-teal-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-teal-200">1. 멀티리그 훈련장 즉시 진입 &amp; 모달/결산 통일</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 대시보드 <strong className="text-white">[스쿼드·전술]</strong> 옆에 집중 육성(<strong className="text-teal-200">N/2</strong>) · <strong className="text-cyan-200">⚡꿈틀</strong> 즉시 진입 버튼을 추가해 훈련장 탭으로 바로 이동합니다.<br />
                      • 결산·시상대·맞대결·UCL 프리뷰를 다크 슬레이트 프레임 + <strong className="text-amber-200">도트 트로피</strong>로 통일하고 결산에 <strong className="text-white">이적생(clubStints)</strong> 구분을 표기했습니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-amber-200">2. 360px 모바일 마감 &amp; 스토리 7종 도트·트래커</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 멀티리그·1대1 아레나 전 화면의 360px 좁은 폭 줄바꿈·배지 겹침과 단일 스크롤 컨테이너를 전수 정비했습니다.<br />
                      • 스토리 7종 허브·인트로·엔딩 카드의 다크 슬레이트 통일, <strong className="text-white">7개 상징 구장 도트 디테일</strong> 보강, 미션 트래커 <strong className="text-teal-200">훈련장·전조·각성</strong> 배지를 추가했습니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1170' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-teal-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-400/35 bg-teal-500/12 px-2 py-0.5 text-[10px] font-black text-teal-200">
                    <Dumbbell className="h-3 w-3 text-teal-300 shrink-0" />
                    v11.7.0 멀티리그 핵심 코어 시스템 포팅
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.7.0
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  2~4인 공유 멀티리그에도 훈련장 2슬롯 · ⚡꿈틀 · 적응기 · 구단별 스탯 분리 · 🔒 NFS UI 완전 적용!
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="rounded-xl border border-teal-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-teal-200">1. 멀티리그 훈련장 2슬롯 &amp; ⚡꿈틀 전조</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 스쿼드·전술 모달에 <strong className="text-white">[피치·전술 ↔ 훈련장]</strong> 탭을 추가해 OVR 89 이하 현역 최대 2명을 집중 육성할 수 있습니다.<br />
                      • 숙련도 100% 도달 시 <strong className="text-cyan-200">⚡꿈틀 전조 팝업</strong>이 열리고, 결정적 활약 시 영구 각성이 호스트·게스트 전원에게 동기화됩니다.
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/30 bg-[#0a1019]/90 p-3 space-y-1">
                    <div className="font-black text-sky-200">2. 신규 영입 적응기 · 🔒 NFS UI · 구단별 스탯 분리</div>
                    <p className="text-slate-300 leading-relaxed">
                      • 시즌 중 영입 선수는 <strong className="text-white">리그 3경기 / UCL 2경기</strong> 적응기가 적용되어 리그·컵·UCL·친구 맞대결 케미에 반영됩니다.<br />
                      • 이적시장 상대 에이스에 <strong className="text-rose-200">🔒 판매불가(NFS)</strong> 잠금 UI를 표시하고, 이적 시 이전 구단 기록을 <strong className="text-white">clubStints</strong>로 엄격 분리했습니다.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'v1163' && (
            <div className="space-y-3.5">
              <div className="overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0d1421] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/35 bg-sky-500/12 px-2 py-0.5 text-[10px] font-black text-sky-200">
                    <BookOpen className="h-3 w-3 text-sky-300 shrink-0" />
                    v11.6.3 스토리 모드 훈련장 공명 조화 &amp; 이적 가이드 정합화
                  </span>
                  <span className="rounded-md border border-slate-600/60 bg-slate-800/60 px-2 py-0.5 font-mono text-[10px] font-black text-slate-300">
                    v11.6.3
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
