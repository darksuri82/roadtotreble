import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.12.0 ~ v12.13.0';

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

type WhatsNewTabId = 'v12130' | 'v12123' | 'v12122' | 'v12121' | 'v12120';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12130', label: '선수 중심 전술 · 대면 매치업 · 2D 역할 시각화', badge: '12.13.0' },
  { id: 'v12123', label: '드래프트 예산 소프트 캡 하향 (€800M)', badge: '12.12.3' },
  { id: 'v12122', label: '오프시즌 누진 유지비 조정 (16~30%)', badge: '12.12.2' },
  { id: 'v12121', label: '오프시즌 누진 유지비 부담 완화 (12~30%)', badge: '12.12.1' },
  { id: 'v12120', label: '3대 코어 밸런스: 각성 감속 · 감독 14인 · 경제 개편', badge: '12.12.0' },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

interface UpdateSheetProps {
  version: string;
  isLatest?: boolean;
  headline: string;
  sections: Array<{ title: string; body: ReactNode }>;
}

/** One update = headline + hairline-divided numbered notes (no card-in-card boxes). */
function UpdateSheet({ version, isLatest, headline, sections }: UpdateSheetProps) {
  return (
    <div>
      <div className="flex items-center gap-2 font-mono text-[10px] font-bold tabular-nums">
        <span className="text-slate-400">{version}</span>
        {isLatest && <span className="text-emerald-400">최신</span>}
      </div>
      <h3 className="hud-title mt-1.5 text-[15px] sm:text-lg leading-snug">
        {headline}
      </h3>
      <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 border-t border-line">
        {sections.map((sec, idx) => (
          <div
            key={sec.title}
            className="border-b border-line py-3 text-[11.5px] sm:text-xs"
          >
            <div className="flex items-baseline gap-2 font-extrabold text-slate-100">
              <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                0{idx + 1}
              </span>
              <span>{sec.title}</span>
            </div>
            <div className="mt-1.5 space-y-1 pl-[1.375rem] text-slate-400 leading-relaxed">
              {sec.body}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface WhatsNewModalProps {
  onClose: () => void;
  onOpenPatchNotes?: () => void;
}

export function WhatsNewModal({
  onClose,
  onOpenPatchNotes,
}: WhatsNewModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12130');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tabIds = useMemo(() => TABS.map((t) => t.id), []);

  const handleClose = useCallback(() => {
    if (dontShowAgain) {
      dismissWhatsNewForVersion(CURRENT_APP_VERSION);
    }
    onClose();
  }, [dontShowAgain, onClose]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeTab]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: tabIds,
    activeTab,
    onChangeTab: setActiveTab,
    isModal: true,
    containerRef: panelRef,
    scrollContainerRef: scrollRef,
    onEscape: handleClose,
  });

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[92] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        className="modal-panel flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="modal-header sm:px-5">
          <div className="min-w-0">
            <h2 id="whats-new-modal-title" className="modal-title truncate">
              업데이트 주요 안내
            </h2>
            <p className="mt-0.5 pl-2.5 font-mono text-[10px] text-slate-500 truncate tabular-nums">
              {CURRENT_APP_VERSION} · 최근 {WHATS_NEW_MAX_UPDATES}개 업데이트 ({WHATS_NEW_HIGHLIGHT_RANGE})
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="업데이트 안내 닫기"
            className="modal-close shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Flat broadcast tab strip */}
        <div
          role="tablist"
          aria-label="업데이트 카테고리"
          className="flex shrink-0 items-stretch overflow-x-auto border-b border-line px-2 sm:px-3"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex shrink-0 items-baseline gap-1.5 border-b-2 px-2.5 py-2.5 text-xs cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-emerald-500 font-bold text-white'
                    : 'border-transparent font-semibold text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{t.label}</span>
                <span className="font-mono text-[9.5px] text-slate-500 tabular-nums">
                  {t.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Single Scrollable Content */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 break-keep"
        >
          {activeTab === 'v12130' && (
            <UpdateSheet
              version="v12.13.0"
              isLatest
              headline="선수 중심 전술 시스템 완전 개편: 개별 역할 3명 · 공격 중심축 · 세트피스 키커 · 교체 정책 · 대면 매치업"
              sections={[
                {
                  title: '개별 역할 지시 (최대 3명) & 피치 역할 칩',
                  body: (
                    <>
                      <p>
                        • 스쿼드 전술 탭·전술실에서 12종 개별 역할을 <strong className="text-emerald-300">S~D 적합도 순</strong>으로 배정하고, 핵심 능력치 결함 경고·스타일 친화·IP/OOP 트레이드오프·조합 시너지 진단을 실시간 확인합니다.
                      </p>
                      <p>
                        • 피치 보드 선발 노드 옆에 <strong className="text-sky-300">조율 · 오버랩 · 타겟</strong> 등 컴팩트 역할 칩을 표시합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '공격 중심축 · 세트피스 TOP 3 · 교체 정책',
                  body: (
                    <>
                      <p>
                        • 선발 1명 <strong className="text-amber-300">공격 중심축</strong>(피니시/플레이메이킹/측면 크랙) 및 <strong className="text-white">PK · 직접 FK · 코너킥</strong> TOP 3 추천 키커 1클릭 지정을 지원합니다.
                      </p>
                      <p>
                        • 교체 빈도 3단·우선순위 3단·<strong className="text-emerald-300">교체 보호 잠금(최대 2명 · 42%↓ 해제)</strong>을 설정할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상대 대면 매치업 실시간 브리핑',
                  body: (
                    <>
                      <p>
                        • 다음 경기 <strong className="text-white">실제 상대 선발 11명·전술</strong>과 내 역할·중심축을 실시간 대조해 우세/호각/경계 판정과 즉각적인 변경·해제 버튼을 제공합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2D 중계 시각화 & 도감 동기화',
                  body: (
                    <>
                      <p>
                        • 2D 캔버스에서 공격 중심축 발밑 은은한 골드 링과 <strong className="text-amber-200">조율사 반대전환 · 오버래핑 크로스</strong> 등 역할 페이즈 라벨을 자연스럽게 반영했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12123' && (
            <UpdateSheet
              version="v12.12.3"
              headline="시즌 1 드래프트 출발 전력 1차 미세 조정: 드래프트 예산 소프트 캡 €850M → €800M"
              sections={[
                {
                  title: '드래프트 예산 소프트 캡 €800M & FFP 경계 조정',
                  body: (
                    <>
                      <p>
                        • 16인 드래프트 예산 소프트 캡을 <strong className="text-emerald-300">€850M → €800M(-€50M)</strong>으로 하향했습니다.
                      </p>
                      <p>
                        • 예산 준수 <strong className="text-white">€800M 이하</strong> · FFP 1단계(+1~15%) <strong className="text-amber-300">€801~920M</strong> · FFP 2단계(+15% 초과) <strong className="text-rose-300">€921M+</strong>.
                      </p>
                    </>
                  ),
                },
                {
                  title: '핵심 규칙 & 진행 중 세이브 하위 호환 유지',
                  body: (
                    <>
                      <p>
                        • 시대별 클래식 균일가(<strong className="text-amber-200">€130M</strong>)·개막 지원금(<strong className="text-white">€14M</strong>)·잔여 예산 <strong className="text-emerald-300">100% 이월</strong>·FFP 1·2단계 페널티 수치 및 기존 세이브의 예산 캡은 그대로 보존됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12122' && (
            <UpdateSheet
              version="v12.12.2"
              headline="오프시즌 스쿼드 누진 유지비 구간 조정 (12~30% → 16~30%)"
              sections={[
                {
                  title: '구간별 누진 유지비 16~30% 균일화',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">OVR 84 이하 16%</strong> · 85~86 <strong className="text-white">19%</strong> · 87~88 <strong className="text-white">22%</strong> · 89 <strong className="text-amber-300">25%</strong> · 90 <strong className="text-amber-300">28%</strong> · 91+ <strong className="text-rose-300">30%</strong> · 클래식 <strong className="text-amber-200">25%</strong>로 조정했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '하한 긴장감 & 상한 억제 균형',
                  body: (
                    <>
                      <p>
                        • 일반 구단의 적정 유지비 긴장감(16%)을 유지하면서도 90+ 슈퍼스타 구간의 급등을 30% 상한으로 제어하며, 성골 유스 우대(84↓ 무료 · 85+ 50%) 및 직접 각성 50% 감면은 그대로 유지됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12121' && (
            <UpdateSheet
              version="v12.12.1"
              headline="오프시즌 스쿼드 누진 유지비 부담 완화 (16~38% → 12~30%)"
              sections={[
                {
                  title: '구간별 누진 유지비 전반 경감',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">OVR 84 이하 12%</strong> · 85~86 <strong className="text-white">15%</strong> · 87~88 <strong className="text-white">19%</strong> · 89 <strong className="text-amber-300">23%</strong> · 90 <strong className="text-amber-300">27%</strong> · 91+ <strong className="text-rose-300">30%</strong> · 클래식 <strong className="text-amber-200">24%</strong>로 완화했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '우승·육성 구단 숨통 확보 & 슈퍼스타 누진 유지',
                  body: (
                    <>
                      <p>
                        • 상금 현실화 이후 일반·우승 스쿼드의 오프시즌 현금 여력을 확보하면서도, 90+ 슈퍼스타 대거 보유 시의 연봉 압박과 성골 유스 우대(84↓ 무료 · 85+ 50%)는 그대로 유지됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12120' && (
            <UpdateSheet
              version="v12.12.0"
              headline="3대 코어 밸런스 통합 패치: 각성 계단식 감속 · 14인 감독 전수 재조정 · 경제 인플레이션 차단"
              sections={[
                {
                  title: '각성 육성 속도 감속 & 3/2/1박자 2배+ 계단식 격차',
                  body: (
                    <>
                      <p>
                        • 각성 확률은 유지한 채 숙련도 축적을 감속해 <strong className="text-emerald-300">3박자 일반 약 22~28G(성골 유스 약 16~21G)</strong>, <strong className="text-sky-300">2박자 일반 약 48~65G(유스 약 34~45G)</strong>, 1박자 이하는 120G+로 격차를 극대화했습니다.
                      </p>
                      <p>
                        • 유스 실전 확정 성장도 <strong className="text-white">5.5 EXP마다 OVR +1(시즌 최대 +4)</strong>로 조율했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '토탈풋볼·갈락티코 하향 & 14인 감독 전수 균형화',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">토탈풋볼</strong>(6명 기준 최대 <strong className="text-white">+2.1</strong>)과 <strong className="text-amber-300">갈락티코</strong>(OVR 88+ × 5명 최대 <strong className="text-white">+2.1</strong>) 최대 상승폭을 약 35% 하향했습니다.
                      </p>
                      <p>
                        • 티키타카·게겐프레싱·카테나치오 최대 인원을 9명으로 완화하고, 측면 폭격·세트피스 장인을 상향했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '매각 수수료 15%(실수령 85%) & 단기 플리핑 감가',
                  body: (
                    <>
                      <p>
                        • 모든 현금 매각에 <strong className="text-rose-300">이적 수수료 15%</strong>를 투명 정산(합의가·수수료·실수령 표시)하며, FA/할인 영입 1시즌 내 재매각 시 <strong className="text-amber-200">단기 감가(-15~20%)</strong>가 적용됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상금 현실화 · OVR 85+ 누진 유지비 · 성골 유스 50% 우대',
                  body: (
                    <>
                      <p>
                        • 개막 자금(€14M)·상금·이월 상한(€320M)을 타이트하게 조이고, <strong className="text-rose-200">OVR 85+ 슈퍼스타 누진 유지비·재계약(48~90%)</strong>을 강화했습니다.
                      </p>
                      <p>
                        • 성골 유스는 <strong className="text-emerald-300">OVR 84↓ 완전 무료(€0) · OVR 85+ 성골 50% 우대</strong>로 현실화했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

        </div>

        {/* Footer */}
        <div className="modal-footer flex-wrap justify-between sm:px-5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
            <span className="relative flex h-4 w-4 items-center justify-center">
              <input
                id="whats-new-dont-show-checkbox"
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="peer sr-only"
              />
              <span className="flex h-4 w-4 items-center justify-center rounded-[3px] border border-slate-600 bg-canvas peer-checked:border-emerald-500 peer-checked:bg-emerald-500">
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
                className="btn-ghost px-3 py-2 text-xs"
              >
                전체 패치노트
              </button>
            )}
            <button
              id="whats-new-confirm-btn"
              type="button"
              onClick={handleClose}
              className="btn-primary px-4 py-2 text-xs"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
