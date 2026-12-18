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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.71.0 ~ v12.75.0';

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

type WhatsNewTabId = 'v12750' | 'v12740' | 'v12730' | 'v12720' | 'v12710';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12750', label: '넓어진 보폭·강슛 팔·2배속 멈춤·굵은 스미어', badge: '12.75.0' },
  { id: 'v12740', label: '전 동작 실루엣·터치 멈춤·유니폼 명암', badge: '12.74.0' },
  { id: 'v12730', label: '선수·감독 도트 리디자인·임팩트 타이밍', badge: '12.73.0' },
  { id: 'v12720', label: '원정 다득점·별 조건 재조정', badge: '12.72.0' },
  { id: 'v12710', label: '편을 아는 관중·휘슬 없는 골킥·막판 드라마', badge: '12.71.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12750');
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
          {activeTab === 'v12750' && (
            <UpdateSheet
              version="v12.75.0"
              isLatest
              headline="보폭은 넓게, 임팩트는 길게, 스미어는 굵게"
              sections={[
                {
                  title: '보폭 · 실루엣',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">넓어진 보폭</strong>: 조깅 · 전력 질주 · 치달 · 수비 추격 · 어깨 경합의 다리를 넓게 벌리고 보폭을 다시 재, 발 미끄러짐은 그대로 0입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">펼쳐진 팔</strong>: 강슛 임팩트의 두 팔, 다이빙 캐치의 장갑, 무릎 슬라이딩의 V자 팔이 몸 밖으로 또렷이 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2배속 · 이펙트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">2배속 멈춤</strong>: 2배속 · 4배속에서는 공에 닿는 자세를 더 오래 보여 줍니다. 닿는 순간은 예전과 같습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">굵은 스미어</strong>: 킥 아크가 크고 굵어졌고, 개인기 터치 · 블록 · 강슛에 이펙트가 더해졌습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12740' && (
            <UpdateSheet
              version="v12.74.0"
              headline="실루엣만 봐도 무슨 동작인지 보입니다"
              sections={[
                {
                  title: '동작 실루엣',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">더 큰 자세</strong>: 개인기 · 볼 마스터리 · 트래핑 · 팀플레이 · 슈팅 · 수비 · 골키퍼 · 세리머니의 다리 벌림 · 몸 기울기 · 팔 흔들림을 키웠습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">옆모습의 팔</strong>: 몸에 묻히던 팔을 앞뒤로 펼쳐, 어깨 경합은 가까운 팔로 상대를 막습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '터치 타이밍 · 유니폼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">터치 멈춤</strong>: 개인기 · 트래핑 · 볼 마스터리 · 슬라이딩 · 블록은 공에 닿는 순간을 잠깐 멈춰 보여 줍니다. 닿는 순간은 예전과 같습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">3단계 명암</strong>: 상의 · 반바지 · 양말 · 팔다리에 빛 받는 쪽 밝은 선이 생겼습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12730' && (
            <UpdateSheet
              version="v12.73.0"
              headline="선수는 더 크고 또렷하게, 감독은 더 예쁘고 잘생기게"
              sections={[
                {
                  title: '선수 도트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">운동선수 체형</strong>: 키가 커지고 다리 · 팔이 길어졌으며, 턱선 · 눈썹 · 코 · 입이 보이는 얼굴로 바뀌었습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">새 헤어 3종</strong>: 컬리 하이톱 · 맨번 · 헤어밴드가 새로 생성되는 일부 선수에게 나옵니다(17종).
                      </p>
                      <p>
                        • <strong className="text-amber-300">임팩트 멈춤</strong>: 패스 · 슈팅 · 선방은 공에 닿는 순간을 잠깐 멈춰 보여 주고, 발 미끄러짐은 그대로 0입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '감독',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">여자 감독</strong>: 올리브빛 눈을 따뜻한 갈색으로 바꾸고, 속눈썹 · 갸름한 턱선 · 허리선을 더했습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">남자 감독</strong>: 눈매와 턱선을 또렷하게 다듬었습니다. 꾸미기 항목은 모두 그대로입니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12720' && (
            <UpdateSheet
              version="v12.72.0"
              headline="그 시절 UCL은 원정 골이 승부를 가릅니다"
              sections={[
                {
                  title: '스토리 UCL',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">원정 다득점</strong>: 2021-22 이전 스토리 UCL은 합산이 같으면 원정 골이 많은 팀이 올라가고, 원정 골까지 같을 때만 연장전으로 갑니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">화면 표시</strong>: 2차전 합산 배너 · 대진표 · 경기 상세에 원정 골 우위와 배지가 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '별 · 난이도',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">별 조건 재조정</strong>: 넘기기만 해도 따이던 ★2는 집중 육성과 지휘가 필요하게, 거의 불가능하던 아스널 별은 운이 따르면 닿게 맞췄습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">난이도 표기</strong>: 인테르 도전, 아스널 · 맨유 · 아틀레티코 · 레버쿠젠 어려움, 레스터 · 토트넘 극한.
                      </p>
                      <p>
                        • <strong className="text-slate-200">도감 · 결산</strong>: 딴 별 자리에 불이 들어오고, 결산에 실제 역사 비교와 UCL 없는 시나리오의 시즌 시상이 나옵니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12710' && (
            <UpdateSheet
              version="v12.71.0"
              headline="원정 골에는 원정석만 환호합니다"
              sections={[
                {
                  title: '관중',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">편을 아는 관중</strong>: 원정 골에는 원정석만 환호하고 홈 관중석은 조용해지며, 빗나간 슈팅 · 카드 · 오프사이드에도 편에 따라 반응합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">더비 · 막판</strong>: 실제 더비 16개와 빅매치는 더 크게, 80분 이후엔 스코어에 따라 휘파람이나 응원 박수가 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '휘슬 · 효과음',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">휘슬 없는 골킥</strong>: 골킥 · 스로인 · 코너킥에는 휘슬이 울리지 않고, 휘슬은 골 함성보다 작아졌습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">각성 효과음</strong>: 각성 팝업에 짧은 효과음이 나옵니다(소리가 켜져 있을 때).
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
