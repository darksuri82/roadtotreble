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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.11.3 ~ v12.12.1';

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

type WhatsNewTabId = 'v12121' | 'v12120' | 'v12115' | 'v12114' | 'v12113';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12121', label: '오프시즌 누진 유지비 부담 완화 (12~30%)', badge: '12.12.1' },
  { id: 'v12120', label: '3대 코어 밸런스: 각성 감속 · 감독 14인 · 경제 개편', badge: '12.12.0' },
  { id: 'v12115', label: 'TOP 3 도트 수상 배지 · 14종 레전드 헌사', badge: '12.11.5' },
  { id: 'v12114', label: '베스트 XI 선발·포지션 교정 · 빅매치 클러치', badge: '12.11.4' },
  { id: 'v12113', label: '왕조 기록·유스 OVR 복구 · 토탈풋볼 베스트 XI', badge: '12.11.3' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12121');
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
          {activeTab === 'v12121' && (
            <UpdateSheet
              version="v12.12.1"
              isLatest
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

          {activeTab === 'v12115' && (
            <UpdateSheet
              version="v12.11.5"
              headline="왕조 TOP 3 단상 대강화: 도트 개인 수상 트로피 진열대 & 14종 레전드 한 줄 헌사"
              sections={[
                {
                  title: 'TOP 3 도트 개인 수상 트로피 배지 진열',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">발롱도르 · 리그 MVP · 올해의 수비수 · 결승의 사나이</strong> 전용 16×16 도트 아이콘 4종을 신설해 득점왕 연패·도움왕·골든 글러브·왕조 최고 평점과 함께 1·2·3위 단상에 깔끔하게 진열합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '커리어 맞춤형 14종 뽕차는 한 줄 헌사',
                  body: (
                    <>
                      <p>
                        • 성골 발롱도르 신화, 득점왕 3연패 괴물, UCL 결승 역전 멀티골 해결사, 언더독 폭풍 성장, 천재 플레이메이커 등 <strong className="text-emerald-300">14가지 서사 아키타입</strong>으로 1·2·3위 각각에 중복 없는 헌사를 자동 생성합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12114' && (
            <UpdateSheet
              version="v12.11.4"
              headline="왕조 베스트 XI 선발·포지션 정합성 대수술 · 2시즌 주전 공정 경쟁 · 빅매치 클러치 임팩트"
              sections={[
                {
                  title: '선발 중심 평가 & 2시즌 주전 vs 3시즌 벤치 공정화',
                  body: (
                    <>
                      <p>
                        • 시즌별 <strong className="text-emerald-300">선발 비율 가중 클린시트</strong>와 유효 출전 체감 곡선을 적용해 2년간 벤치 교체로 뛴 선수가 2년 주전 미드필더를 밀어내던 왜곡을 제거했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '주포지션·실기용 슬롯 고정 & 타 라인 밀어내기 차단',
                  body: (
                    <>
                      <p>
                        • 토탈풋볼에서도 실제 선발 슬롯(<strong className="text-amber-300">LW·CDM 등</strong>)을 강력 고정하고 타 라인 강제 이동을 차단해 주력 윙어가 중원으로 밀리지 않도록 교정했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '빅매치 클러치 임팩트 가산 (딸깍 역전 차단 상한선)',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">UCL 토너먼트·컵 결승 역전 멀티골/극장 결승골/무실점</strong> 활약을 자동 기록해 접전에 가산(최대 +18점·9% 상한)하고 선수 카드에 하이라이트 태그를 표시합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12113' && (
            <UpdateSheet
              version="v12.11.3"
              headline="왕조 명예의 전당 종합 점검: 아카이브 전 선수 기록 복구 · 성골/시즌 간 OVR 성장 정밀화 · 실기용 & 토탈풋볼 베스트 XI"
              sections={[
                {
                  title: '아카이브 전 선수 기록 복구 & 이탈 선수 스탯 보호',
                  body: (
                    <>
                      <p>
                        • 기존 아카이브에서 베스트 XI 외 스쿼드 선수가 <strong className="text-emerald-300">0경기</strong>로 나오던 누락을 스냅샷 선발·벤치 기록 복구로 해소하고, 도중 이적·방출 선수 스탯이 압축 시 삭제되지 않도록 보호했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '성골 유스 70대 출발 & 시즌 간 오프시즌 OVR 성장 반영',
                  body: (
                    <>
                      <p>
                        • 성골 유스 출발 OVR(<strong className="text-amber-300">70대</strong>) · 시즌 1 카탈로그 OVR · 각성 전 OVR을 기준선으로 삼고, <strong className="text-sky-300">시즌 간 오프시즌 성장</strong>과 인시즌 성장을 모두 궤적에 반영합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '주력·최고 포메이션 & 실기용 포지션 · 토탈풋볼 베스트 XI',
                  body: (
                    <>
                      <p>
                        • 가장 많이 쓰고 가장 잘 나갔던 <strong className="text-emerald-300">시그니처 포메이션</strong>과 실제 기용 슬롯(예: 토탈풋볼 <strong className="text-amber-200">하키미 RW</strong>) · 멀티포지션 호환을 반영해 진짜 주역 11명을 선정합니다.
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
