import { Check, ChevronRight, X } from 'lucide-react';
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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v15.3.0 ~ v15.7.0';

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

/** v15.6 whether any version's popup was ever put away on this device (a newcomer's has not been). */
export function hasWhatsNewEverBeenDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(WHATS_NEW_DISMISSED_STORAGE_KEY) !== null;
  } catch {
    return true;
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

type WhatsNewTabId = 'v1570' | 'v1560' | 'v1550' | 'v1540' | 'v1530';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1570', label: '골의 이유·순위 변화', badge: '15.7.0' },
  { id: 'v1560', label: '지금 할 일·경기 종료', badge: '15.6.0' },
  { id: 'v1550', label: '진짜 1대1·원터치 연계', badge: '15.5.0' },
  { id: 'v1540', label: '멀티 대기·퇴장 정지', badge: '15.4.0' },
  { id: 'v1530', label: '새 감독·감독 옷', badge: '15.3.0' },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

/** v15.7 two goal banners as the pitch draws them, and what each tactic is counted by, with made-up names */
const GOAL_SAMPLE: ReadonlyArray<readonly [string, string, string]> = [
  ["역전골 · 우리 팀 71' · 역습", '공격수', '도움 윙어'],
  ["동점골 · 우리 팀 58' · 코너킥 헤더", '수비수', '도움 미드필더'],
];
const TACTIC_MARK_SAMPLE: ReadonlyArray<readonly [string, string, number, number]> = [
  ['점유율', '원터치 패스', 18, 9],
  ['역습', '뒷공간 공격', 6, 4],
  ['압박', '상대 진영에서 뺏은 공', 4, 2],
  ['측면', '측면 공격', 12, 8],
];

/** v15.6 the season line and the full-time card as the game draws them, with made-up names */
const TODO_SAMPLE = ['선발과 전술 보기', '훈련장에 선수 보내기'] as const;
const WORD_CHANGES: ReadonlyArray<readonly [string, string]> = [
  ['A · M · D', '공격 · 중원 · 수비'],
  ['POTM', '이달의 선수'],
  ['STEP 1', '1단계'],
];

/** v15.5 a move as the pitch draws it: where each ball was played first time, and the finish */
const COMBO_MOVE: ReadonlyArray<readonly [number, number]> = [
  [34, 44],
  [66, 22],
  [92, 50],
  [124, 26],
  [150, 42],
];

/** v15.5 a one-touch move on the grass: the line it leaves, and the last ball in behind. */
function ComboSketch() {
  const legs = COMBO_MOVE.slice(1).map(([x, y], i) => ({ x0: COMBO_MOVE[i][0], y0: COMBO_MOVE[i][1], x, y }));
  return (
    <svg viewBox="0 0 200 68" className="block h-auto w-full rounded-md border border-line bg-[#24512f]" role="img" aria-label="네 번의 원터치 패스가 골문 앞까지 이어진 길">
      <path d="M0 0h25v68H0zM50 0h25v68H50zM100 0h25v68h-25zM150 0h25v68h-25z" fill="#2a5c36" />
      <path d="M200 10h-40v48h40M200 22h-16v24h16" fill="none" stroke="#e2f3e6" strokeOpacity="0.7" />
      {legs.map((l) => (
        <line key={l.x} x1={l.x0} y1={l.y0} x2={l.x} y2={l.y} stroke="#f8fafc" strokeWidth="1.6" strokeDasharray="1.6 2.6" />
      ))}
      <line x1="150" y1="42" x2="195" y2="32" stroke="#fbbf24" strokeWidth="1.8" />
      {[
        [78, 42],
        [110, 40],
        [136, 30],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3" fill="#e2e8f0" />
      ))}
      {COMBO_MOVE.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3.4" fill="#dc2626" stroke="#f8fafc" strokeWidth="1" />
      ))}
      <circle cx="195" cy="32" r="2.2" fill="#ffffff" />
    </svg>
  );
}

/** v15.4 how long the room waits at each step */
const WAITS: ReadonlyArray<readonly [string, string]> = [
  ['이적시장', '5분'],
  ['시즌 결산', '2분'],
  ['이벤트', '90초'],
];
/** v15.4 the match after a red card */
const BAN: ReadonlyArray<readonly [string, string, boolean]> = [
  ['5라운드', '퇴장', true],
  ['다음 경기', '출전 정지', true],
  ['그다음 경기', '복귀', false],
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1570');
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
          {activeTab === 'v1570' && (
            <UpdateSheet
              version="v15.7.0"
              isLatest
              headline="골마다 이유가 있습니다"
              dek="어떻게 들어간 골인지, 순위가 어떻게 바뀌었는지 바로 보입니다."
              sections={[
                {
                  title: '골 표시',
                  body: (
                    <>
                      <div className="grid gap-1.5 rounded-md border border-line bg-[#24512f] p-2.5 text-center sm:grid-cols-2" aria-hidden>
                        {GOAL_SAMPLE.map(([line, scorer, assist]) => (
                          <div key={line} className="rounded-lg border-2 border-amber-400 bg-canvas px-2 py-1 leading-tight">
                            <div className="text-[11px] font-extrabold text-amber-300">{line}</div>
                            <div className="text-[12px] font-extrabold text-white">
                              {scorer} <span className="text-[10.5px] font-semibold text-slate-400">{assist}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 역습, 전방 압박, 프리킥, 흘러나온 공처럼 <strong className="text-emerald-300">어떻게 들어간 골인지</strong> 나옵니다.
                      </p>
                      <p>• 선제골, 동점골, 역전골을 나눠 부릅니다. 표시는 골 넣은 선수를 피해 위나 아래에 나옵니다.</p>
                    </>
                  ),
                },
                {
                  title: '순위 변화',
                  body: (
                    <>
                      <div className="rounded-md bg-canvas px-2.5 py-2 text-center text-[12px] text-slate-300 tabular-nums" aria-hidden>
                        <strong className="text-emerald-300">5위 → 4위</strong> · 3위와 2점 차
                      </div>
                      <p>• 리그 경기를 건너뛰거나 [즉시 결과 보기]로 끝내면 결과 창에 나옵니다.</p>
                      <p>• 시즌 화면의 순위 옆에도 오르내린 만큼 표시됩니다.</p>
                    </>
                  ),
                },
                {
                  title: '내 전술이 한 일',
                  body: (
                    <>
                      <dl className="space-y-1 rounded-md bg-canvas px-2.5 py-2 text-[11px]">
                        {TACTIC_MARK_SAMPLE.map(([tactic, label, mine, theirs]) => (
                          <div key={tactic} className="flex items-baseline gap-2">
                            <dt className="w-10 shrink-0 font-semibold text-slate-400">{tactic}</dt>
                            <dd className="text-slate-200">
                              {label} <strong className="font-display text-emerald-300 tabular-nums">{mine}번</strong>{' '}
                              <span className="text-slate-400 tabular-nums">상대 {theirs}번</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <p>• 경기가 끝난 화면에서 상대와 나란히 봅니다. 결승골에도 표시가 붙습니다.</p>
                    </>
                  ),
                },
                {
                  title: '휴대폰의 [결과 확정]',
                  body: <p>• 경기가 끝나면 화면 맨 아래에 큰 버튼으로 나옵니다.</p>,
                },
                {
                  title: '끊긴 경기',
                  body: <p>• 경기 도중에 새로고침해도 이미 본 골은 그대로입니다. 남은 시간의 결과가 창으로 나옵니다.</p>,
                },
              ]}
            />
          )}

          {activeTab === 'v1560' && (
            <UpdateSheet
              version="v15.6.0"
              headline="다음에 뭘 할지 화면이 알려 줍니다"
              dek="처음 온 감독에게는 튜토리얼이 먼저 나옵니다. 경기가 끝나면 결과를 한곳에서 봅니다."
              sections={[
                {
                  title: '지금 할 일',
                  body: (
                    <>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-md bg-canvas px-2.5 py-2 text-[11px]" aria-hidden>
                        <span className="font-semibold text-slate-400 whitespace-nowrap">지금 할 일</span>
                        {TODO_SAMPLE.map((label) => (
                          <span key={label} className="inline-flex items-center gap-0.5 rounded-md bg-raised px-2 py-1.5 font-bold text-slate-100 whitespace-nowrap">
                            {label}
                            <ChevronRight className="h-3.5 w-3.5 text-emerald-300" />
                          </span>
                        ))}
                      </div>
                      <p>
                        • 시즌 메뉴 아래에 <strong className="text-emerald-300">급한 일부터</strong> 나옵니다. 누르면 그 화면으로 갑니다.
                      </p>
                      <p>• 첫 경기 준비, 빈 선발 자리, 못 뛰는 선발, 훈련, 핸드폰 답장이 있을 때만 보입니다.</p>
                    </>
                  ),
                },
                {
                  title: '경기 종료',
                  body: (
                    <>
                      <div className="space-y-1.5 rounded-md bg-canvas px-2.5 py-2 text-[11px]" aria-hidden>
                        <div className="flex items-center justify-between">
                          <span className="text-[15px] font-black leading-none text-emerald-300">승리</span>
                          <span className="font-bold text-amber-200">★ MOM 9번 · 8.4</span>
                        </div>
                        <div className="grid grid-cols-[1fr_1px_1fr] gap-2.5 text-[10.5px] text-slate-200">
                          <span className="text-right">9번 28', 71'</span>
                          <span className="bg-line" />
                          <span>11번 55'</span>
                        </div>
                      </div>
                      <p>• 승패, 골 넣은 선수, MOM, 내 팀에서 평점이 높은 세 명이 한곳에 나옵니다.</p>
                    </>
                  ),
                },
                {
                  title: '줄임말',
                  body: (
                    <>
                      <dl className="space-y-1 rounded-md bg-canvas px-2.5 py-2 text-[11px]">
                        {WORD_CHANGES.map(([before, after]) => (
                          <div key={before} className="flex items-center gap-2">
                            <dt className="w-14 shrink-0 font-display text-slate-500 line-through">{before}</dt>
                            <dd className="font-bold text-slate-100">{after}</dd>
                          </div>
                        ))}
                      </dl>
                      <p>• OVR, FFP, xG처럼 남긴 말의 뜻은 가이드북에 모아 두었습니다.</p>
                    </>
                  ),
                },
                {
                  title: '처음 하는 감독',
                  body: <p>• 게임을 처음 열면 튜토리얼이 먼저 나옵니다. 첫 화면에서 언제든 다시 봅니다.</p>,
                },
                {
                  title: '휴대폰 화면',
                  body: <p>• 시즌 화면의 위쪽과 클럽하우스의 단추를 줄이고, 전술 화면에서 겹친 상자를 걷어 냈습니다.</p>,
                },
              ]}
            />
          )}

          {activeTab === 'v1550' && (
            <UpdateSheet
              version="v15.5.0"
              headline="1대1이 진짜 1대1이 됐습니다"
              dek="직접 보는 경기의 마무리와 패스가 달라졌습니다. 혼자 하는 모든 모드에 적용됩니다."
              sections={[
                {
                  title: '골키퍼와 1대1',
                  body: (
                    <>
                      <Suspense fallback={<div className="aspect-[4/1] w-full rounded-md bg-raised" />}>
                        <MatchMotionStrip set="finishes" />
                      </Suspense>
                      <p>
                        • 앞을 막는 수비가 없을 때만 <strong className="text-amber-200">1대1 찬스</strong>가 뜹니다.
                      </p>
                      <p>• 박스 앞에서 급하게 때리지 않고 키퍼 앞까지 몰고 갑니다. 구석에 넣거나, 띄우거나, 키퍼를 제칩니다.</p>
                      <p>• 열에 한 번 들어가던 1대1이 이제 세 번에 한 번쯤 골이 됩니다.</p>
                    </>
                  ),
                },
                {
                  title: '원터치 연계',
                  body: (
                    <>
                      <ComboSketch />
                      <p>• 동료 둘이 다가와 받아 주고, 짧은 패스를 주고받다 마지막 패스를 찌릅니다.</p>
                      <p>• 점유율 전술에서 가장 많습니다. 역습은 곧장 앞으로 찌릅니다.</p>
                    </>
                  ),
                },
                {
                  title: '개인기',
                  body: <p>• 드리블이 좋은 선수는 앞에 한 명만 있으면 제치고 들어갑니다. 개인기가 두 배쯤 자주 나옵니다.</p>,
                },
                {
                  title: '중계',
                  body: (
                    <>
                      <p>• 골이 어떻게 들어갔는지 문장과 골 표시에 나옵니다. 칩슛, 헤더, 원터치 2번 연계처럼요.</p>
                      <p>• 경고, 선방, 교체 문장이 여러 가지로 늘었습니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}
          {activeTab === 'v1540' && (
            <UpdateSheet
              version="v15.4.0"
              headline="친구가 자리를 비워도 경기가 이어집니다"
              dek="멀티플레이의 끝없는 대기를 없앴습니다. 퇴장 정지와 저장 파일 불러오기가 새로 생겼습니다."
              sections={[
                {
                  title: '멀티플레이의 기다리는 시간',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {WAITS.map(([label, limit]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 font-mono text-[14px] font-extrabold text-amber-200 tabular-nums">{limit}</div>
                          </div>
                        ))}
                      </div>
                      <p>• 시간이 다 지나면 지금 설정대로 이어집니다. 남은 시간은 화면에 나옵니다.</p>
                      <p>
                        • 멀티 리그 방장은 30초 뒤부터 <strong className="text-emerald-300">[기다리지 않고 진행]</strong>을 누를 수 있습니다.
                      </p>
                      <p>• 1대1 대전은 결과를 보내다 끊기면 저절로 다시 보내고, 상대가 떠난 방에서 바로 나갈 수 있습니다.</p>
                    </>
                  ),
                },
                {
                  title: '퇴장 정지',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {BAN.map(([when, what, isOut]) => (
                          <div key={when} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{when}</div>
                            <div className={`mt-0.5 text-[12px] font-extrabold whitespace-nowrap ${isOut ? 'text-rose-300' : 'text-emerald-300'}`}>
                              {what}
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>• 레드카드를 받으면 어느 대회든 다음 1경기를 쉽니다. 나와 붙은 상대 선수도 같습니다.</p>
                    </>
                  ),
                },
                {
                  title: '저장 파일 불러오기',
                  body: <p>• 첫 화면 맨 아래에서 저장 파일을 내보내고, 다른 기기에서 불러옵니다.</p>,
                },
                {
                  title: '바로잡은 것',
                  body: (
                    <>
                      <p>• 무료로 승격한 유스를 바로 팔던 문제, 골키퍼 없이 뛰던 구단, 새로고침하면 바뀌던 소속을 고쳤습니다.</p>
                      <p>• 선수 17명의 포지션을 EA FC 27 기준으로 맞추고, 실제 규칙과 다르던 안내문을 고쳤습니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1530' && (
            <UpdateSheet
              version="v15.3.0"
              headline="감독과 감독 옷을 새로 그렸습니다"
              dek="얼굴과 몸매, 머리 모양 18가지, 옷 25벌이 모두 바뀌었고 새 옷 10벌이 들어왔습니다."
              sections={[
                {
                  title: '새 감독',
                  body: (
                    <>
                      <Suspense fallback={<div className="aspect-[4/3] w-full rounded-md bg-raised" />}>
                        <MatchMotionStrip set="managers" />
                      </Suspense>
                      <p>
                        • 얼굴이 작아지고 다리가 길어졌습니다. 남자 감독은 어깨가 넓은 <strong className="text-emerald-300">선수 출신의 체형</strong>이고, 여자 감독은 허리가 잘록합니다. 옆모습도 앞모습과 같은 얼굴입니다.
                      </p>
                      <p>• 옷은 모두 몸에 붙게 다시 재단했습니다. 코트는 앞을 열어 입고, 치마와 재킷은 짧아졌습니다.</p>
                      <p>• 여자 감독의 옷 <strong className="text-emerald-300">10벌</strong>이 새로 들어왔습니다. 크롭 티와 청바지, 홀터넥, 트위드 셋업, 랩 원피스, 이브닝 드레스를 바로 입을 수 있습니다.</p>
                      <p>• 손을 내밀거나 가리킬 때 길게 늘어나던 팔을 고쳤습니다.</p>
                    </>
                  ),
                },
                {
                  title: '모든 화면의 감독',
                  body: <p>• 클럽하우스, 뉴스, 이벤트, 스토리, 타이틀, 멀티플레이의 감독과 코치가 새 그림입니다.</p>,
                },
                {
                  title: '휴대폰의 얼굴',
                  body: <p>• 구단주, 에이전트, 코치, 기자의 얼굴이 새 그림입니다. 표정 6가지가 더 잘 구분됩니다.</p>,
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
