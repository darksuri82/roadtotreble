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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.62.0 ~ v12.66.0';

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

type WhatsNewTabId = 'v12660' | 'v12650' | 'v12640' | 'v12630' | 'v12620';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12660', label: '이름에 맞는 조사·결과를 따르는 기사·쉬어 가는 전술 칼럼·게임 값 그대로의 도움말·읽기 쉬운 패치노트', badge: '12.66.0' },
  { id: 'v12650', label: '멈추지 않는 방·다시 굴릴 수 없는 방장 진행·중립 1대1·실제 전력의 맞대결·같은 포지션 트레이드', badge: '12.65.0' },
  { id: 'v12640', label: '한 시즌에 몰리지 않는 각성·이어지는 육성 게이지·계단 없는 재계약비', badge: '12.64.0' },
  { id: 'v12630', label: '계단 없는 파훼 곡선·모든 감독의 카운터 확률·빠른 진행 코치 변주·이벤트 성공 확률', badge: '12.63.0' },
  { id: 'v12620', label: '끊기지 않는 라이브 공격·결과를 따라가는 찬스 흐름·다시 굴릴 수 없는 생방송 결과·선방 기록 배지', badge: '12.62.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12660');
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
          {activeTab === 'v12660' && (
            <UpdateSheet
              version="v12.66.0"
              isLatest
              headline="기사와 도움말이 실제 경기 · 실제 숫자를 그대로 말합니다"
              sections={[
                {
                  title: '뉴스 · 게시판',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">조사 자동 선택</strong>: '맨시티를 2-0으로'처럼 이름 · 스코어에 맞게 붙습니다. 구단명을 바꿔도 따라갑니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">결과를 따르는 글</strong>: 무승부에 '꾸역승', 홈 경기에 '원정 선방', 2-0 추가골에 '극장골'이 붙지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">쉬어 가는 전술 칼럼</strong>: 같은 경고는 3라운드 간격으로, 단계가 오르면 바로 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '도움말 · 기록',
                  body: (
                    <>
                      <p>
                        • <strong className="text-slate-200">게임 값 그대로</strong>: 엘리트 86+ · 갈락티코 88+ · 철학 목표 인원 · 멀티 각성 4선+ · 개막 지원금 €14M.
                      </p>
                      <p>
                        • <strong className="text-rose-300">읽기 쉬운 패치노트</strong>: 최근 12개만 먼저, 파일 이름 대신 하는 일로 보여 줍니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">자동 드래프트</strong> 예산 초과를 막았습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12650' && (
            <UpdateSheet
              version="v12.65.0"
              headline="여럿이 해도 막히지 않게, 누구에게도 유리하지 않게"
              sections={[
                {
                  title: '멈추지 않는 방',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">잠금 시간 제한</strong>: 전술 2분 · 인터뷰 1분 30초 · 부상 1분이 지나면 이어서 진행되고, 남은 시간이 보입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">방장 연결 대기</strong> 줄과 내 차례 탭 표시(●)가 생겼습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '공정한 맞대결',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">결과 고정</strong>: 방장이 새로고침해도 같은 결과가 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">중립 1대1</strong>: 1대1은 홈 이점 없이 치릅니다. 맞대결 전술실은 친구 팀의 실제 전력을 보여 줍니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">맞대결 점수 보정</strong>: 경기 수가 적으면 50%로 당겨 두 경기로 순위가 뒤집히지 않습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12640' && (
            <UpdateSheet
              version="v12.64.0"
              headline="공들여 키운 만큼 강해지게"
              sections={[
                {
                  title: '각성 · 육성',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">한 시즌에 몰리지 않게</strong>: 이미 각성한 선수가 늘수록 다음 선수의 육성 속도가 느려집니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">이어지는 게이지</strong>: 못 채운 게이지의 25%(최대 30)가 다음 시즌으로 이어집니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">저절로 강해지지 않음</strong>: 손대지 않은 팀은 시즌이 지나도 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '재계약',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">계단 없는 재계약비</strong>: OVR 1 차이로 비용이 크게 뛰지 않습니다. 시대 클래식도 OVR에 따라 이어서 오릅니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">가벼워진 저장</strong>: 시즌 마감 뒤 저장이 빠듯한 브라우저에서도 실패하지 않습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12630' && (
            <UpdateSheet
              version="v12.63.0"
              headline="읽히면 서서히, 넘겨도 무너지지 않게"
              sections={[
                {
                  title: '파훼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">계단 없는 곡선</strong>: 노출도 36부터 서서히 붙어 74 부근에서 최대. 감독 OVR · 고정 기간도 끊김 없이 이어집니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">모든 감독에게 경고 띠</strong>가 뜨고, 카운터 전술을 꺼낼 가능성을 %로 보여 줍니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '빠른 진행 · 이벤트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">코치 자동 변주</strong>: 넘기는 경기는 노출도 45부터 수석코치가 그 경기만 전술을 바꿉니다. 빠른 진행 창에서 끌 수 있습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">다음 경기 전술</strong>은 빠른 진행에서도 그대로 들어갑니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">이벤트 성공 확률</strong>이 승부수 · 고위험 답변 옆에 붙습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12620' && (
            <UpdateSheet
              version="v12.62.0"
              headline="직접 보는 경기가 결과와 정직하게"
              sections={[
                {
                  title: '라이브 공격',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">공격 장면이 끊기지 않음</strong>: 경기 중 전술 · 교체 · 지시를 바꿔도 진행 중인 공격이 사라지지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">찬스 흐름</strong>이 지금까지의 기대 득점을 보고 남은 찬스 수를 정합니다. 지시를 바꾸면 남은 찬스 양도 바뀝니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">끝까지 밀어붙이기</strong>: 라이브 공격이 시작되면 템포와 침투를 마무리까지 유지합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '결과 고정 · 기록',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">생방송 결과 고정</strong>: 경기 시드를 저장해, 다시 불러와도 같은 결과가 나옵니다. 결과를 바꾸는 건 하프타임 결정입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">선방 줄 배지</strong>는 슈팅한 팀으로 붙습니다.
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
