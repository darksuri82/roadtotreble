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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.17.0 ~ v12.21.0';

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

type WhatsNewTabId = 'v12210' | 'v12200' | 'v12190' | 'v12180' | 'v12170';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12210', label: '클럽하우스 야외 20초 미니 드릴 · 3R 절제 보상', badge: '12.21.0' },
  { id: 'v12200', label: '빅매치 6~8경기 엄선 · MVP 맞대결 · 강제 2D 지휘', badge: '12.20.0' },
  { id: 'v12190', label: '클럽하우스 뒷·옆모습 도트 고급화 · 선택지 키보드 조작', badge: '12.19.0' },
  { id: 'v12180', label: '클럽하우스 측면 보행 · 출입구 정합성 · 분기 선택지 대화', badge: '12.18.0' },
  { id: 'v12170', label: '클럽하우스 28×34 치비 통일 · 실내/야외 2맵 · 중앙 팝업', badge: '12.17.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12210');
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
          {activeTab === 'v12210' && (
            <UpdateSheet
              version="v12.21.0"
              isLatest
              headline="클럽하우스 야외 훈련장 20초 미니 드릴 (원터치 론도 패스 · 타깃 크로스 & 피니시) & 3라운드 절제 보상"
              sections={[
                {
                  title: '28×36 치비 2.5D 야외 20초 아케이드 드릴 2종',
                  body: (
                    <>
                      <p>
                        • 야외 훈련장 <strong className="text-emerald-300">코치 콘</strong>에서 실제 우리 팀 선수와 함께 <strong className="text-white">원터치 론도 패스</strong>(0.55초 원터치 퍼펙트 +50 · 최대 2.5x)와 <strong className="text-amber-300">타깃 크로스 &amp; 피니시</strong>(구석 골드 타깃 +200 · 골망 출렁임)를 바로 즐길 수 있습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">25ms 히트스톱 · 스파크 · 날씨/야간전 동기화 · 도트 효과음 5종</strong>과 PC 키보드·<strong className="text-white">360px 모바일 원형 조이스틱 &amp; 큰 킥 버튼</strong>을 완비했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '무제한 자유 연습 & 3라운드 쿨다운 절제 보상',
                  body: (
                    <>
                      <p>
                        • 연습 플레이와 최고 기록 갱신은 무제한 자유이며, 시즌 보상은 <strong className="text-emerald-300">B등급 이상 · 3라운드마다 1회</strong>만 적용됩니다(<strong className="text-white">C등급은 쿨다운 미소모</strong>로 즉시 재도전 가능).
                      </p>
                      <p>
                        • OVR·능력치·포텐 한계치는 일절 건드리지 않고 <strong className="text-amber-300">역할 호흡(+4~8%) · 집중 육성(+3~5%) · 연전 피로 완화 · S등급 팀 사기 +1</strong>만 절제 지급합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12200' && (
            <UpdateSheet
              version="v12.20.0"
              headline="빅매치 스포트라이트 6~8경기 엄선 · 리그 MVP 맞대결 신설 & 강제 2D 직접 지휘"
              sections={[
                {
                  title: '시즌 6~8경기 엄선 5대 조건 & 상한·쿨다운 제어',
                  body: (
                    <>
                      <p>
                        • 리그 최대 <strong className="text-amber-300">5회</strong> · 시즌 전체 <strong className="text-amber-300">8회 상한</strong>(컵/UCL 결승 예외)과 <strong className="text-white">3라운드 쿨다운</strong>으로 평범한 리그전 스포트라이트를 걷어내고 진짜 빅매치만 엄선했습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">월드클래스(OVR 88+/레전드) 복수전</strong> · <strong className="text-violet-300">리그 MVP TOP 5 후보 맞대결(신설)</strong> · <strong className="text-emerald-300">강호(5위↓/평균 84+) 한정 무패 저지전</strong> · <strong className="text-sky-300">컵 4강/결승 · UCL 4강 2차전/결승</strong> 5대 기준으로 재편했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '빅매치 강제 2D 생중계 잠금 & 연속 스킵 자동 정지',
                  body: (
                    <>
                      <p>
                        • 빅매치 스포트라이트 경기에서는 <strong className="text-amber-300">스킵·자동진행이 잠금(🔒 2D 직접 지휘 필수)</strong>되어 반드시 2D 피치 생중계로 직접 지휘하게 됩니다(1x/2x/4x 배속 · 하프타임 지휘 정상 지원).
                      </p>
                      <p>
                        • 연속 스킵·라이브 자동진행 중 빅매치에 도달하면 <strong className="text-emerald-300">경기를 시뮬레이션하지 않고 직전에 즉시 멈춰</strong> 상단 알림 배너로 안내합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12190' && (
            <UpdateSheet
              version="v12.19.0"
              headline="클럽하우스 뒷모습·옆모습 도트 아트워크 고급화 & 대화 선택지 풀 키보드 조작"
              sections={[
                {
                  title: '정면과 1:1 통일된 둥근 치비 뒷모습·옆모습 아트워크',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">1px 자동 외곽선 & 곡선 치비 스팬 조각</strong>으로 각진 느낌을 없애고, 정면과 동일한 두상 비율·눈동자·볼터치·헤어 광택을 측면과 후면에 구현했습니다.
                      </p>
                      <p>
                        • 웨이브 롱헤어 3가닥 음영·포니테일 리본·모히칸 페이드 등 <strong className="text-white">17종 헤어와 여성 플리츠 스커트·머플러 디테일</strong>을 모든 방향에서 유지합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '마우스 없이 즐기는 대화 선택지 풀 키보드 조작',
                  body: (
                    <>
                      <p>
                        • 선수 대화 중 <strong className="text-sky-300">W/S 또는 ↑/↓</strong>로 대답 선택지(<strong className="text-white">▶ 커서</strong>)를 이동하고 <strong className="text-amber-300">Space/Enter</strong>(또는 <strong className="text-white">1·2·3</strong>)로 바로 확정할 수 있습니다.
                      </p>
                      <p>
                        • 선수 반응을 읽은 뒤 다시 <strong className="text-emerald-300">Space</strong>를 누르면 대화창이 즉시 닫혀 키보드만으로 쾌적하게 캠퍼스를 탐험합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12180' && (
            <UpdateSheet
              version="v12.18.0"
              headline="클럽하우스 측면 4프레임 보행 · 출입구 겹침 해결 · 인터랙티브 분기 선택지 대화"
              sections={[
                {
                  title: '출입구 겹침 완전 해소 & 진짜 측면 4프레임 보행 모션',
                  body: (
                    <>
                      <p>
                        • 실내 통로·남쪽 출입구에서 캐릭터를 가리던 <strong className="text-emerald-300">오버헤드 아치 겹침 현상을 완전 제거</strong>했습니다.
                      </p>
                      <p>
                        • 17종 헤어스타일 전부에 대응하는 <strong className="text-white">진짜 좌/우 측면 프로필과 뚜렷한 4프레임 팔다리 보행 모션</strong>을 구현했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '티어·성장 정직 대사 & 매번 달라지는 감독 선택지 대화',
                  body: (
                    <>
                      <p>
                        • 개막 전·유망주의 과장된 성장/자만 문구를 차단하고, 고정 페이징 대신 <strong className="text-sky-300">말을 걸 때마다 새로운 일상 잡담·개인 서사(25종+)</strong>가 자연스럽게 전개됩니다.
                      </p>
                      <p>
                        • 모든 대화에 <strong className="text-amber-300">감독의 대답 선택지(2~3지선다)</strong>가 제시되며, 선택한 대답에 따라 선수가 서로 다른 맞춤 반응을 보입니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12170' && (
            <UpdateSheet
              version="v12.17.0"
              headline="클럽하우스 캠퍼스 비주얼·UX 대개편 — 28×34 기존 감독 스타일 치비 통일 · 실내/야외 2맵 통로 전환 · 중앙 팝업"
              sections={[
                {
                  title: '기존 감독 스타일 28×34 치비 통일 & 고급 도트 배경',
                  body: (
                    <>
                      <p>
                        • 감독과 모든 선수·유스 NPC를 기존 <strong className="text-emerald-300">PixelManagerAvatar와 동일한 28×34 치비 화풍</strong>으로 통일했습니다.
                      </p>
                      <p>
                        • 격자 이음새 없는 <strong className="text-white">일체형 금테 우븐 카펫 · 고급 원목 · LED 라커 · 아이스 배스 · 야외 본관 파사드</strong>로 배경 퀄리티를 끌어올렸습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '원스크린 2맵 통로 전환 · 초선명 이름표 · 중앙 팝업 & 맞춤 대사',
                  body: (
                    <>
                      <p>
                        • 위아래 스크롤 없이 한 화면에 들어오는 <strong className="text-sky-300">실내(본관) ↔ 야외(훈련장) 2맵 페이드 전환</strong>과 흐림 없는 <strong className="text-white">네이티브 HTML 이름표</strong>를 적용했습니다.
                      </p>
                      <p>
                        • 선수·시설 상호작용을 화면 이탈 없는 <strong className="text-amber-300">클럽하우스 중앙 팝업</strong>으로 개편하고, 전 구단·국적 동포·포지션 최고 능력치·시즌 기록을 반영한 다중 맞춤 대사(<strong className="text-white">다른 이야기</strong>)를 추가했습니다.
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
