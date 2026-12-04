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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.10.1 ~ v12.11.1';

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

type WhatsNewTabId = 'v12111' | 'v12110' | 'v12103' | 'v12102' | 'v12101';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12111', label: '왕조 베스트 XI 최적 매칭 · 클래식 이름 수정', badge: '12.11.1' },
  { id: 'v12110', label: '3시즌 왕조 명예의 전당 대개편', badge: '12.11.0' },
  { id: 'v12103', label: '배너 스와이프 · 명전 감독 랜덤 출전', badge: '12.10.3' },
  { id: 'v12102', label: '모바일 미니게임 휴대용 아케이드 패드', badge: '12.10.2' },
  { id: 'v12101', label: '미니게임 HUD · 무테 배너 · 한글 선명화', badge: '12.10.1' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12111');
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
          {activeTab === 'v12111' && (
            <UpdateSheet
              version="v12.11.1"
              isLatest
              headline="왕조 베스트 XI 0경기 선수 혼입 차단(헝가리안 전역 최적 매칭) · 클래식 피치 이름 잘림 수정"
              sections={[
                {
                  title: '0경기 선수 원천 차단 & 헝가리안 전역 최적 매칭',
                  body: (
                    <>
                      <p>
                        • 공식전 1경기 이상 출전 선수가 11명 이상일 때 <strong className="text-emerald-300">0경기(★0.00)</strong> 선수가 베스트 XI나 프랜차이즈 스타에 섞이는 현상을 원천 차단했습니다.
                      </p>
                      <p>
                        • 멀티 포지션 선수가 타 라인 슬롯을 먼저 잠식하던 그리디 배정을 <strong className="text-amber-300">헝가리안 1:1 전역 최적 매칭</strong> + 전 포메이션 탐색으로 교체했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '클래식 선수 피치 이름 `(80s)/(90s)` 잘림 & 스탯 가독성 수정',
                  body: (
                    <>
                      <p>
                        • 피치 카드에서 시대별 클래식 선수가 <strong className="text-slate-100">(80s) · (90s)</strong>로만 표시되던 이름 축약 버그를 수정해 실제 선수명과 시대 마이크로 태그를 함께 표시합니다.
                      </p>
                      <p>
                        • 카드 폭과 스탯 표기를 정제해 3자리 누적 득점·도움도 말줄임 없이 깔끔하게 보여줍니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12110' && (
            <UpdateSheet
              version="v12.11.0"
              headline="3시즌 왕조 최종 결산 대개편 — '왕조 명예의 전당' (누적 장부 · 퍼포먼스 TOP 3 · 4대 기록상 · 프랜차이즈 · 금테 베스트 XI)"
              sections={[
                {
                  title: '전 선수 3년 공식전 누적 기록 장부 (이탈 선수 보존)',
                  body: (
                    <>
                      <p>
                        • 시즌 1~3 동안 구단을 거쳐 간 <strong className="text-emerald-300">현역 + 도중 이적·방출·임대 종료·은퇴</strong> 선수 전원의 공식전(리그+컵+UCL) 누적 스탯을 멱등 구조(`bySeason`)로 기록합니다.
                      </p>
                      <p>
                        • 구버전 세이브도 크래시 없이 기존 기록에서 안전하게 백필 복원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'OVR 가점 0% · 실전 퍼포먼스 TOP 3 & 언더독 서사',
                  body: (
                    <>
                      <p>
                        • 소표본 차단(`volumeFactor` + 최소 출전 컷)으로 반짝 출전 역전을 막고, <strong className="text-amber-300">OVR 81↓ · 성골 유스 폭풍 성장(+4 이상 · 40경기+)</strong> 주역에게 서사 보너스(+8~15%)와 배지를 부여합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '4대 개인 기록상 & 엄격 프랜차이즈 스타',
                  body: (
                    <>
                      <p>
                        • 3년 최다 득점 · 최고 평점(<strong className="text-sky-300">50경기+ 기준</strong>) · 최다 어시스트 · 최다 클린시트(GK 우선)와 <strong className="text-amber-200">3시즌 개근 + 무이탈</strong> 프랜차이즈 스타를 선정합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '도트 아트 피날레 & 금테 왕조 베스트 XI 피치',
                  body: (
                    <>
                      <p>
                        • 커스텀 감독·트로피 진열대 배너, 픽셀 TOP 3 포디움, 클릭형 S1~S3 궤적을 지원하는 <strong className="text-amber-300">금테 베스트 XI</strong>, <strong className="text-slate-100">전체 누적 기록실</strong>로 3년 대서사를 완성합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12103' && (
            <UpdateSheet
              version="v12.10.3"
              headline="타이틀 배너 좌우 스와이프 전환 지원 · 미니 축구장 명예의 전당(HOF) 전설 감독 랜덤 출전"
              sections={[
                {
                  title: '배너 좌우 스와이프 전환',
                  body: (
                    <>
                      <p>
                        • 메인 배너를 손가락이나 마우스로 <strong className="text-emerald-300">좌우 스와이프</strong>해 1페이지와 2페이지 미니 축구장을 자연스럽게 넘길 수 있습니다(세로 스크롤 · 하단 썸스틱 간섭 차단).
                      </p>
                    </>
                  ),
                },
                {
                  title: '명예의 전당(HOF) 감독 랜덤 매치업',
                  body: (
                    <>
                      <p>
                        • 고정 라이벌 대신 <strong className="text-amber-300">알렉스 퍼거슨 · 펩 과르디올라 · 조제 무리뉴 · 위르겐 클롭 · 지네딘 지단</strong> 등 명예의 전당 감독들이 실제 도트 외형과 구단 컬러로 랜덤 출전합니다.
                      </p>
                      <p>
                        • 2페이지 진입 및 <strong className="text-slate-100">[점수 리셋]</strong>마다 새로운 명전 감독으로 자동 교체됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12102' && (
            <UpdateSheet
              version="v12.10.2"
              headline="모바일 미니 축구장 일체형 휴대용 아케이드 컨트롤러 덱 리디자인"
              sections={[
                {
                  title: '배너 일체형 휴대용 콘솔 디자인',
                  body: (
                    <>
                      <p>
                        • 별도 분리 박스와 안내 문구를 없애고 스타디움 카드 하단에 하나로 결합해 <strong className="text-slate-100">휴대용 게임기 감성</strong>의 깔끔한 일체형 덱으로 정제했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '입체 썸스틱 · GOAL TRACK · 대칭 원형 KICK',
                  body: (
                    <>
                      <p>
                        • 방향 하이라이트가 반응하는 <strong className="text-emerald-300">입체 8방향 썸스틱</strong>, 중앙 <strong className="text-amber-300">100골 진행 게이지 &amp; 스피커 그릴</strong>, 대칭 원형 <strong className="text-emerald-200">KICK / SHOOT</strong> 액션 버튼을 배치했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12101' && (
            <UpdateSheet
              version="v12.10.1"
              headline="타이틀 배너 오버레이 최소화 · 미니게임 게임 HUD 스트립 통일 · 경기장 한글/GOAL! 초선명 개선"
              sections={[
                {
                  title: '배너 전환 UI 무테·반투명 미니멀화',
                  body: (
                    <>
                      <p>
                        • 배너 좌/우 화살표(<strong className="text-slate-100">&lt; / &gt;</strong>), 하단 페이지 점, <strong className="text-emerald-300">⚽ 미니게임 ›</strong> 힌트에서 검은 테두리 박스를 제거해 기존 도트 배너 일러스트를 가리지 않도록 다듬었습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2페이지 하단 조작·누적 골·리셋 게임 HUD 통일',
                  body: (
                    <>
                      <p>
                        • 1페이지 스테이지 바와 같은 <strong className="text-slate-100">헤어라인 분할 게임 HUD</strong>로 키캡(<strong className="text-sky-300">WASD/↑↓←→</strong> · <strong className="text-emerald-300">SPACE</strong>), <strong className="text-emerald-300">누적 n/100</strong>, 플랫 리셋 셀을 자연스럽게 통합했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기장 내 전광판 · LED 광고판 · GOAL! 배너 초선명화',
                  body: (
                    <>
                      <p>
                        • 저해상도 캔버스 업스케일링으로 흐리던 감독 이름·<strong className="text-rose-300">라이벌</strong>·LED 티커·<strong className="text-amber-300">GOAL!</strong> 득점 배너를 고해상도 네이티브 레이어로 분리해 또렷하게 개선했습니다.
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
