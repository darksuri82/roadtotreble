import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';

const MatchMotionStrip = lazy(() => import('./MatchMotionStrip'));

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v14.1.0 ~ v15.1.0';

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

type WhatsNewTabId = 'v1510' | 'v1500' | 'v1421' | 'v1420' | 'v1410';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1510', label: '발에 붙는 공·넓은 경기장', badge: '15.1.0' },
  { id: 'v1500', label: '새 선수 그림·타격감', badge: '15.0.0' },
  { id: 'v1421', label: '드림 팀 저장·퇴장 선수', badge: '14.2.1' },
  { id: 'v1420', label: '드림 매치 역할·연장 평점', badge: '14.2.0' },
  { id: 'v1410', label: '토너먼트 역할·중심축', badge: '14.1.0' },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

/** What the tournament (v14.1.0) and the Dream Match (v14.2.0) took over from the season */
const MATCH_ORDERS: ReadonlyArray<readonly [string, string, string]> = [
  ['중심축', '1명', 'border-amber-400/45 bg-amber-500/[0.07] text-amber-200'],
  ['개별 역할', '3명', 'border-sky-400/40 bg-sky-500/[0.07] text-sky-200'],
  ['키커', '3종', 'border-emerald-400/40 bg-emerald-500/[0.07] text-emerald-200'],
  ['팀 스타일', '8가지', 'border-line bg-raised text-white'],
  ['교체 정책', '빈도·보호', 'border-line bg-raised text-white'],
  ['격려', '팀 3·선수 3', 'border-line bg-raised text-white'],
];

/** v14.2.1 what the two bugs did, and what happens now */
const DRAFTED_TEAM: ReadonlyArray<readonly [string, string, string]> = [
  ['새로 만든 골키퍼', '팀이 사라짐', '그대로'],
  ['이미 사라진 팀', '없음', '골키퍼만 다시'],
];
const SENT_OFF: ReadonlyArray<readonly [string, string, string]> = [
  ['연장 시작', '11명', '10명'],
  ['퇴장 선수 교체', '가능', '불가'],
];

/** v14.2.0 a watched extra time in the ratings, before and after */
const EXTRA_TIME_RATINGS: ReadonlyArray<readonly [string, string, string]> = [
  ['골이 없던 연장', '평점이 바뀜', '그대로'],
  ['연장 전반의 골', '두 번 계산', '한 번'],
];

/** v15.0.0 what is seen at each contact, in the colour its burst has on the pitch */
const CONTACTS: ReadonlyArray<readonly [string, string, string]> = [
  ['슛', '발이 닿는 순간 공이 튀어 나감', '#ffdf70'],
  ['헤딩', '이마에서 번쩍임', '#d8ecff'],
  ['태클', '몸이 밀리고 잔디가 튐', '#f7d694'],
  ['선방', '장갑에서 번쩍임', '#a9e4ff'],
  ['골대', '불꽃과 떨림', '#fff0b8'],
  ['골', '그물에서 크게 번쩍임', '#fff2c2'],
];

interface UpdateSheetProps {
  version: string;
  isLatest?: boolean;
  headline: string;
  /** v12.83 one line under the headline: the update in a sentence */
  dek?: string;
  sections: Array<{ title: string; body: ReactNode }>;
}

/**
 * One update as a magazine spread: a cover (version, headline, one-line dek and the contents), then the
 * notes as numbered columns. The first note leads across the full width.
 */
function UpdateSheet({ version, isLatest, headline, dek, sections }: UpdateSheetProps) {
  const [lead, ...rest] = sections;
  const sectionId = (idx: number) => `wn-${version.replace(/\W/g, '')}-${idx}`;
  const jumpTo = (idx: number) =>
    document.getElementById(sectionId(idx))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return (
    <article>
      <header className="rounded-lg border border-line bg-raised px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold tabular-nums">
          <span className="rounded border border-line-strong px-1.5 py-px text-slate-300">{version}</span>
          {isLatest && <span className="text-emerald-400">최신</span>}
        </div>
        <h3 className="mt-2 text-[18px] sm:text-[22px] font-extrabold leading-tight tracking-[-0.01em] text-white">
          {headline}
        </h3>
        {dek && <p className="mt-1.5 text-[12px] sm:text-[13px] leading-relaxed text-slate-400">{dek}</p>}
        <ol className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[10.5px] font-semibold text-slate-400">
          {sections.map((sec, idx) => (
            <li key={sec.title}>
              <button
                type="button"
                onClick={() => jumpTo(idx)}
                className="inline-flex min-h-6 items-center gap-1 rounded-sm text-left hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                <span className="font-mono text-[9.5px] text-emerald-400/80 tabular-nums">0{idx + 1}</span>
                {sec.title}
              </button>
            </li>
          ))}
        </ol>
      </header>
      {lead && (
        <section id={sectionId(0)} className="mt-4 scroll-mt-2 border-b border-line pb-4 text-[12px] sm:text-[13px]">
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-[22px] font-black leading-none text-emerald-400/70 tabular-nums">01</span>
            <span className="text-[14px] sm:text-[15px] font-extrabold text-white">{lead.title}</span>
          </div>
          <div className="mt-2 space-y-1.5 text-slate-300 leading-relaxed">{lead.body}</div>
        </section>
      )}
      {rest.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
          {rest.map((sec, idx) => (
            <section key={sec.title} id={sectionId(idx + 1)} className="scroll-mt-2 border-b border-line py-3.5 text-[11.5px] sm:text-xs">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[15px] font-black leading-none text-slate-500 tabular-nums">
                  0{idx + 2}
                </span>
                <span className="font-extrabold text-slate-100">{sec.title}</span>
              </div>
              <div className="mt-1.5 space-y-1 text-slate-400 leading-relaxed">{sec.body}</div>
            </section>
          ))}
        </div>
      )}
    </article>
  );
}

interface WhatsNewModalProps {
  onClose: () => void;
  onOpenPatchNotes?: () => void;
  /** first visit with no saved career: the way to the tutorial sits next to the other buttons */
  onOpenTutorial?: () => void;
}

export function WhatsNewModal({
  onClose,
  onOpenPatchNotes,
  onOpenTutorial,
}: WhatsNewModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1510');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tabIds = useMemo(() => TABS.map((t) => t.id), []);
  // v12.83 the sheet slides in from the side of the tab that was picked
  const [tabDir, setTabDir] = useState<TabSlideDir>('fade');
  const changeTab = useCallback(
    (next: WhatsNewTabId) => {
      if (next === activeTab) return;
      setTabDir(tabIds.indexOf(next) > tabIds.indexOf(activeTab) ? 'right' : 'left');
      setActiveTab(next);
    },
    [activeTab, tabIds],
  );

  const handleClose = useCallback(() => {
    if (dontShowAgain) {
      dismissWhatsNewForVersion(CURRENT_APP_VERSION);
    }
    onClose();
  }, [dontShowAgain, onClose]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    panelRef.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [activeTab]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: tabIds,
    activeTab,
    onChangeTab: changeTab,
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
            <h2 id="whats-new-modal-title" className="modal-title">
              업데이트 주요 안내
            </h2>
            <p
              className="mt-0.5 pl-2.5 font-mono text-[10px] text-slate-500 truncate tabular-nums"
              title={WHATS_NEW_HIGHLIGHT_RANGE}
            >
              최근 {WHATS_NEW_MAX_UPDATES}개 업데이트
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="닫기"
            className="modal-close shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Flat broadcast tab strip */}
        <div
          role="tablist"
          aria-label="업데이트 카테고리"
          className="flex shrink-0 items-stretch overflow-x-auto border-b border-line px-2 sm:px-3 max-sm:[mask-image:linear-gradient(to_right,#000_85%,transparent)] max-sm:pr-6"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeTab(t.id)}
                className={`inline-flex shrink-0 items-baseline gap-1.5 border-b-2 px-2.5 py-2.5 text-xs cursor-pointer whitespace-nowrap transition-colors duration-150 ${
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
          data-swipe-body
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y p-4 sm:p-5 break-keep"
        >
          <div key={activeTab} className={TAB_SLIDE_CLASS[tabDir]}>
          {activeTab === 'v1510' && (
            <UpdateSheet
              version="v15.1.0"
              isLatest
              headline="공이 발에 붙고, 경기장이 넓어졌습니다"
              dek="2D 경기가 더 부드럽게 움직입니다. 헤딩과 선방과 발재간의 동작도 크게 다시 잡았습니다."
              sections={[
                {
                  title: '더 커진 동작',
                  body: (
                    <>
                      <Suspense fallback={<div className="aspect-[2/1] w-full rounded-md bg-raised" />}>
                        <MatchMotionStrip set="bodies" />
                      </Suspense>
                      <p>
                        • 헤딩은 몸을 활처럼 젖혔다가 <strong className="text-emerald-300">이마로 내리찍습니다</strong>. 골키퍼는 손과 발을 끝까지 뻗습니다.
                      </p>
                      <p>• 트래핑과 발재간에서 팔과 다리가 서로 반대로 크게 움직입니다.</p>
                    </>
                  ),
                },
                {
                  title: '발에 붙는 공',
                  body: (
                    <>
                      <p>• 드리블할 때 달리는 발 바로 앞에서 공이 구릅니다.</p>
                      <p>• 트래핑과 발재간은 공을 만지는 발에, 킥은 발끝에 공이 붙습니다.</p>
                    </>
                  ),
                },
                {
                  title: '넓어진 경기장',
                  body: (
                    <>
                      <svg viewBox="0 0 174 82" className="block h-auto w-full rounded-md bg-raised" shapeRendering="crispEdges" aria-hidden>
                        <rect x="0.5" y="0.5" width="173" height="81" fill="#24512f" stroke="#a7f3d0" />
                        <path d="M87 1v80M1 20h22v42h-22M173 20h-22v42h22" fill="none" stroke="#a7f3d0" strokeOpacity="0.55" />
                        <rect x="12.5" y="6.5" width="149" height="69" fill="none" stroke="#e2e8f0" strokeOpacity="0.7" strokeDasharray="3 3" />
                      </svg>
                      <p>
                        • 가로와 세로가 <strong className="text-emerald-300">16%</strong>씩 넓어졌습니다. 점선이 예전 크기입니다.
                      </p>
                      <p>• 화면에서만 넓어졌습니다. 경기 결과를 정하는 방식은 그대로입니다.</p>
                    </>
                  ),
                },
                {
                  title: '부드러운 움직임',
                  body: <p>• 휴대폰에서 한 장면을 그리는 시간이 40% 넘게 줄었습니다.</p>,
                },
              ]}
            />
          )}

          {activeTab === 'v1500' && (
            <UpdateSheet
              version="v15.0.0"
              headline="2D 경기의 선수를 새로 그렸습니다"
              dek="337가지 동작을 모두 더 촘촘한 도트로 바꾸고, 공과 몸이 부딪칠 때의 타격감을 키웠습니다."
              sections={[
                {
                  title: '새 선수 그림',
                  body: (
                    <>
                      <Suspense fallback={<div className="aspect-[2/1] w-full rounded-md bg-raised" />}>
                        <MatchMotionStrip />
                      </Suspense>
                      <p>
                        • 도트가 <strong className="text-emerald-300">1.5배 촘촘</strong>합니다. 머리 모양 17가지를 앞, 옆, 뒤에서 모두 새로 그렸습니다.
                      </p>
                      <p>• 킥, 발리, 태클 자세를 다시 잡았습니다. 휴대폰에서는 선수가 더 크게 보입니다.</p>
                    </>
                  ),
                },
                {
                  title: '부딪칠 때',
                  body: (
                    <ul className="grid grid-cols-2 gap-1.5">
                      {CONTACTS.map(([label, what, color]) => (
                        <li key={label} className="rounded-md bg-raised px-2 py-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-white">
                            <svg viewBox="0 0 9 9" className="h-3 w-3 shrink-0" shapeRendering="crispEdges" aria-hidden>
                              <path d="M4 0h1v2h1v1h1v1h2v1h-2v1h-1v1h-1v2h-1v-2h-1v-1h-1v-1h-2v-1h2v-1h1v-1h1z" fill={color} />
                              <path d="M4 3h1v1h1v1h-1v1h-1v-1h-1v-1h1z" fill="#ffffff" />
                            </svg>
                            {label}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">{what}</div>
                        </li>
                      ))}
                    </ul>
                  ),
                },
                {
                  title: '배속과 설정',
                  body: (
                    <>
                      <p>• 1배속에서 가장 크고, 2배속에서는 약하고, 4배속에서는 거의 없습니다.</p>
                      <p>• 기기에서 [동작 줄이기]를 켜면 화면이 멈칫하거나 흔들리지 않습니다.</p>
                      <p>• 그림만 바뀌었습니다. 경기 결과를 정하는 방식은 그대로입니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1421' && (
            <UpdateSheet
              version="v14.2.1"
              headline="뽑은 드림 팀이 사라지지 않습니다"
              dek="드림 매치의 저장 문제와, 퇴장당한 선수가 연장전에 다시 뛰던 문제를 고쳤습니다."
              sections={[
                {
                  title: '드림 매치에서 뽑은 팀',
                  body: (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 text-center">
                        {DRAFTED_TEAM.map(([label, before, after]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[11px] whitespace-nowrap">
                              <span className="text-slate-500">{before}</span>
                              <span className="px-0.5 text-slate-600">→</span>
                              <span className="font-extrabold text-emerald-300">{after}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 사라진 팀은 그 뒤에 새 팀을 뽑지 않았다면 돌아옵니다. 빈 골키퍼 자리는 <strong className="text-emerald-300">[이어 뽑기]</strong>로 채웁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '퇴장당한 선수',
                  body: (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 text-center">
                        {SENT_OFF.map(([label, before, after]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[11px] whitespace-nowrap">
                              <span className="text-slate-500">{before}</span>
                              <span className="px-0.5 text-slate-600">→</span>
                              <span className="font-extrabold text-emerald-300">{after}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>• 시즌, 드림 매치, 토너먼트, 멀티플레이에 모두 적용됩니다. 선발끼리 자리를 바꾸는 것은 됩니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1420' && (
            <UpdateSheet
              version="v14.2.0"
              headline="드림 매치에서도 역할과 중심축을 맡깁니다"
              dek="드림 매치에서 시즌의 전술 메뉴를 모두 쓰고, 연장전 뒤에 틀리던 평점을 고쳤습니다."
              sections={[
                {
                  title: '드림 매치의 새 메뉴',
                  body: (
                    <>
                      <ul className="grid grid-cols-3 gap-1.5 text-center">
                        {MATCH_ORDERS.map(([label, count, tone]) => (
                          <li key={label} className={`rounded-md border px-1 py-2 ${tone}`}>
                            <div className="text-[12px] font-extrabold whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[10px] tabular-nums text-slate-400 whitespace-nowrap">{count}</div>
                          </li>
                        ))}
                      </ul>
                      <p>
                        • 전술실의 <strong className="text-emerald-300">[역할·키커·교체 설정]</strong>에서 정하고, 2D 경기의 [역할] 탭과 라커룸에서 바꿉니다.
                      </p>
                      <p>• 이번 시즌 팀은 시즌의 설정과 호흡을 가져옵니다. 다른 팀은 빈 상태로 시작합니다.</p>
                    </>
                  ),
                },
                {
                  title: '연장전 평점',
                  body: (
                    <>
                      <div className="grid grid-cols-2 gap-1.5 text-center">
                        {EXTRA_TIME_RATINGS.map(([label, before, after]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[11px] whitespace-nowrap">
                              <span className="text-slate-500">{before}</span>
                              <span className="px-0.5 text-slate-600">→</span>
                              <span className="font-extrabold text-emerald-300">{after}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>• 시즌, 드림 매치, 토너먼트의 새 경기부터입니다. 끝난 경기의 평점은 그대로 둡니다.</p>
                    </>
                  ),
                },
                {
                  title: '드림 매치 교체',
                  body: <p>• 하프타임에 네 번째 선수부터 바꿀 수 없던 문제를 고쳤습니다. 한 경기에 5명, 연장에 가면 한 명 더입니다.</p>,
                },
              ]}
            />
          )}

          {activeTab === 'v1410' && (
            <UpdateSheet
              version="v14.1.0"
              headline="토너먼트에서도 역할과 중심축을 맡깁니다"
              dek="16강 토너먼트의 전술실과 2D 경기에서 시즌의 전술 메뉴를 모두 씁니다."
              sections={[
                {
                  title: '시즌과 같은 메뉴',
                  body: (
                    <>
                      <ul className="grid grid-cols-3 gap-1.5 text-center">
                        {MATCH_ORDERS.map(([label, count, tone]) => (
                          <li key={label} className={`rounded-md border px-1 py-2 ${tone}`}>
                            <div className="text-[12px] font-extrabold whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[10px] tabular-nums text-slate-400 whitespace-nowrap">{count}</div>
                          </li>
                        ))}
                      </ul>
                      <p>
                        • 전술실의 <strong className="text-emerald-300">[역할·키커·교체 설정]</strong>에서 정합니다. 건너뛴 경기에도 들어갑니다.
                      </p>
                      <p>• [상대 선수별 역할]에서 상대의 역할을 보고 맞설 선수를 고릅니다.</p>
                    </>
                  ),
                },
                {
                  title: '경기 도중',
                  body: (
                    <p>• 2D 경기의 [역할] 탭과 하프타임 라커룸에서 바꿉니다. 연장과 승부차기까지 이어집니다.</p>
                  ),
                },
                {
                  title: '설정의 시작과 끝',
                  body: (
                    <>
                      <p>• 지금 커리어의 팀은 시즌의 설정과 호흡을 가져옵니다. 다른 팀은 빈 상태로 시작합니다.</p>
                      <p>• 대회가 끝날 때까지 남고, 시즌의 설정은 바뀌지 않습니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer flex-wrap justify-between sm:px-5">
          <label className="inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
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

          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            {onOpenTutorial && (
              <button
                id="whats-new-tutorial-btn"
                type="button"
                onClick={() => {
                  if (dontShowAgain) {
                    dismissWhatsNewForVersion(CURRENT_APP_VERSION);
                  }
                  onOpenTutorial();
                }}
                className="btn-ghost px-3 py-2 text-xs text-emerald-200"
              >
                입문 튜토리얼
              </button>
            )}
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
