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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.11.0 ~ v12.11.4';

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

type WhatsNewTabId = 'v12114' | 'v12113' | 'v12112' | 'v12111' | 'v12110';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12114', label: '베스트 XI 선발·포지션 교정 · 빅매치 클러치', badge: '12.11.4' },
  { id: 'v12113', label: '왕조 기록·유스 OVR 복구 · 토탈풋볼 베스트 XI', badge: '12.11.3' },
  { id: 'v12112', label: '주간→역대 랭킹 동기화 · 왕조 S1 기록 보존', badge: '12.11.2' },
  { id: 'v12111', label: '왕조 베스트 XI 최적 매칭 · 클래식 이름 수정', badge: '12.11.1' },
  { id: 'v12110', label: '3시즌 왕조 명예의 전당 대개편', badge: '12.11.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12114');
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
          {activeTab === 'v12114' && (
            <UpdateSheet
              version="v12.11.4"
              isLatest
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

          {activeTab === 'v12112' && (
            <UpdateSheet
              version="v12.11.2"
              headline="주간 → 역대 TOP 30 자동 반영(단일·왕조 병합) · 왕조 첫 시즌 기록 소실 방지 및 자동 자가 복구"
              sections={[
                {
                  title: '주간 → 역대 TOP 30 즉시 동기화 & 경쟁 상태 제거',
                  body: (
                    <>
                      <p>
                        • 역대 TOP 30 조회 전 주간 정리·백필을 선(先)실행하고, 영구 테이블과 주간 테이블을 <strong className="text-amber-300">중복 제거 · 통합 정렬</strong>해 신규 주간 고득점이 역대 TOP 30에 즉시 반영되도록 보강했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '왕조 시즌 1 기록 보존 & 기존 세이브 자동 복구',
                  body: (
                    <>
                      <p>
                        • 시즌 1→2 오프시즌 재접속 시 <strong className="text-emerald-300">시즌 1 누적 기록이 0경기로 초기화</strong>되던 백필 버그와 시작 나이 +1 오차를 근본 수정했습니다.
                      </p>
                      <p>
                        • 이미 시즌 1이 0으로 찍힌 진행 중 왕조 세이브도 기존 누적 기록에서 <strong className="text-sky-300">자동 자가 복구</strong>됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12111' && (
            <UpdateSheet
              version="v12.11.1"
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
