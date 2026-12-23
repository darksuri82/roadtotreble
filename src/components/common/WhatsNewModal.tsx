import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { CLUB_TIER_ORDER, CLUB_TIER_PROFILES } from '../../engine/clubTierEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.88.0 ~ v13.0.0';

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

type WhatsNewTabId = 'v1300' | 'v12910' | 'v12900' | 'v12890' | 'v12880';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1300', label: '2D 경기 새 움직임·새 동작', badge: '13.0.0' },
  { id: 'v12910', label: '감독 핸드폰·큰 경기의 감독 장면', badge: '12.91.0' },
  { id: 'v12900', label: '명예의 전당 스몰클럽 탭', badge: '12.90.0' },
  { id: 'v12890', label: '구단 체급·구단 업무·스몰클럽 랭킹', badge: '12.89.0' },
  { id: 'v12880', label: '모든 화면 정리·경기 기록·오버래핑', badge: '12.88.0' },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1300');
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
          {activeTab === 'v1300' && (
            <UpdateSheet
              version="v13.0.0"
              isLatest
              headline="2D 경기의 움직임이 새로워졌습니다"
              dek="발이 잔디를 딛는 만큼만 몸이 나아갑니다. 새 동작 115종과 또렷한 도트, 새 화면 효과와 경기 소리가 들어왔습니다."
              sections={[
                {
                  title: '미끄러지지 않는 발',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          ['전체', '58.0%', '18.2%'],
                          ['전력 질주', '49.3%', '10.7%'],
                          ['골키퍼 옆걸음', '102.0%', '10.6%'],
                        ].map(([label, before, after]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                              <span className="text-slate-500">{before}</span>
                              <span className="px-0.5 text-slate-600">→</span>
                              <span className="font-extrabold text-emerald-300">{after}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 디딘 발이 잔디 위에서 밀리던 비율입니다. 가속, 방향 전환, 옆걸음, 지친 걸음까지 <strong className="text-emerald-300">걸음 12가지</strong>가 새로 생겼습니다.
                      </p>
                      <p>
                        • 헤더와 다이빙에서는 몸만 떠오르고 그림자는 잔디에 남습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '새 동작 115종',
                  body: (
                    <>
                      <div className="grid grid-cols-4 gap-1.5 text-center max-sm:grid-cols-3">
                        {[
                          ['퍼스트 터치', 15],
                          ['드리블', 19],
                          ['패스·세트피스', 17],
                          ['슈팅·공중볼', 19],
                          ['수비', 15],
                          ['골키퍼', 13],
                          ['감정·이야기', 17],
                        ].map(([label, count]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-1.5">
                            <div className="font-mono text-[12px] font-extrabold text-white tabular-nums">+{count}</div>
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 압박 거리, 공 높이, 시간과 점수에 맞는 동작이 나옵니다. 종료 직전 결승골에는 무릎으로 미끄러지고, 골대를 맞히면 머리를 감쌉니다.
                      </p>
                      <p>
                        • 페널티킥 동작은 멀티 리그 경기에서만 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '도트와 화면 효과',
                  body: (
                    <>
                      <p>
                        • 선수 그림을 화면 픽셀에 꼭 맞춰 흐려지지 않습니다. PC에서 약 10%, 휴대폰에서 약 18% 커졌습니다.
                      </p>
                      <p>
                        • 슈팅 종류마다 궤적이 다르고, 공이 닿은 자리부터 골망이 출렁입니다. 득점자 카드는 위쪽에 떠서 세리머니를 가리지 않습니다.
                      </p>
                      <p>
                        • 배속을 올리면 효과가 줄고, 기기에서 동작 줄이기를 켜면 흔들림이 빠집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 소리',
                  body: (
                    <p>
                      • 패스, 강슛, 헤더, 골대, 장갑, 슬라이딩 소리를 다시 만들었습니다. 난 자리에 따라 왼쪽과 오른쪽에서 들립니다.
                    </p>
                  ),
                },
                {
                  title: '바로잡은 장면',
                  body: (
                    <>
                      <p>
                        • 공과 선수가 순간 이동하던 장면, 골대를 등지고 강슛을 때리던 장면을 거의 없앴습니다.
                      </p>
                      <p>
                        • 프리킥에서 상대가 <strong className="text-emerald-300">9.15m</strong> 물러납니다. 경기당 골과 슈팅 수는 예전과 같은 수준입니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12910' && (
            <UpdateSheet
              version="v12.91.0"
              headline="감독 핸드폰이 생겼습니다"
              dek="큰 경기에는 감독 장면이, 평소에는 문자가 옵니다. 게임 안의 문장도 전부 다시 썼습니다."
              sections={[
                {
                  title: '감독 핸드폰',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          ['메시지', '홍보팀·주장·스폰서'],
                          ['구단 업무', '협상·친선·유스'],
                          ['구단 현황', '목표·자금·계약'],
                        ].map(([label, sub]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-2">
                            <div className="text-[12px] font-extrabold text-white whitespace-nowrap">{label}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400 break-keep">{sub}</div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 시즌 화면의 [핸드폰] 버튼으로 엽니다. 문자는 답하지 않아도 불이익이 없습니다.
                      </p>
                      <p>
                        • 체급이 생기기 전에 시작한 커리어에는 메시지와 구단 현황만 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '큰 경기의 감독 장면',
                  body: (
                    <>
                      <p>
                        • 경기마다 뜨던 팝업이 연패, 대패, 토너먼트 전날, 막판 우승·강등 싸움 같은 때만 나옵니다. <strong className="text-emerald-300">한 시즌에 많아야 열 번</strong>입니다.
                      </p>
                      <p>
                        • 배경 8장을 새로 그렸습니다. 사기가 상한을 넘어 오르던 문제도 고쳤습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '문장',
                  body: (
                    <p>
                      • 기자회견, 뉴스, 중계, 코치 조언, 스토리, 선수 한 줄 평을 다시 썼습니다. 가이드북과 튜토리얼은 규칙과 수치만 남겼습니다.
                    </p>
                  ),
                },
                {
                  title: '화면과 소리',
                  body: (
                    <>
                      <p>
                        • 버튼과 문자에 짧은 소리가 납니다. 위쪽 <strong className="text-emerald-300">스피커 버튼</strong>으로 끕니다.
                      </p>
                      <p>
                        • 불러오지 못한 화면은 그 자리에서 다시 시도합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '시즌과 이적',
                  body: (
                    <>
                      <p>
                        • 시즌 막판 뉴스가 예고한 선수를 여름 이적시장 <strong className="text-emerald-300">[할인 매물]</strong>에서 그 할인율로 삽니다.
                      </p>
                      <p>
                        • 경기 전에 본 상대 11명이 실제로 뜁니다. 드림 매치는 저장된 커리어의 선수단으로 바로 시작합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '그림과 배치',
                  body: (
                    <>
                      <p>
                        • 뉴스, 라커룸, 훈련장의 선수가 2D 경기와 <strong className="text-emerald-300">같은 얼굴</strong>로 나옵니다.
                      </p>
                      <p>
                        • 포메이션 카드가 겹치지 않고, 휴대폰에서 잘리던 글과 작은 버튼을 고쳤습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '바로잡은 문제',
                  body: (
                    <>
                      <p>
                        • 결장 중인 선수가 경기에 뛰던 문제를 고쳤습니다. 선발에 두면 그 경기만 벤치 선수가 대신 나섭니다.
                      </p>
                      <p>
                        • 컵과 챔피언스리그 결승을 <strong className="text-emerald-300">중립 구장</strong>으로 계산합니다.
                      </p>
                      <p>
                        • 연속 스킵 중 팝업이 뜨면 화면이 멈추던 문제를 고쳤습니다.
                      </p>
                      <p>
                        • 다시 켜면 경기 스코어, 임대 표시, 영입 경로가 사라지던 문제를 고쳤습니다.
                      </p>
                      <p>
                        • 1대1에서 경기 끝에 연결이 끊겨도 결과가 남습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12900' && (
            <UpdateSheet
              version="v12.90.0"
              headline="스몰클럽 기록만 모아 봅니다"
              dek="명예의 전당에 스몰클럽 탭이 생겼습니다. 글로벌 랭킹은 스몰클럽 기록으로 새로 시작합니다."
              sections={[
                {
                  title: '스몰클럽 탭',
                  body: (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {['전체 랭킹', '유저 기록만', '스몰클럽'].map((label) => (
                          <span
                            key={label}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                              label === '스몰클럽'
                                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                                : 'border-line bg-canvas text-slate-400'
                            }`}
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                      <p>
                        • 내 스몰클럽 시즌만 모아 1위부터 순위를 매깁니다. 스코어순과 최신순으로 볼 수 있습니다.
                      </p>
                      <p>
                        • 3시즌 왕조는 <strong className="text-emerald-300">[내 왕조 아카이브]</strong>에서 스몰클럽만 골라 봅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '글로벌 랭킹',
                  body: (
                    <p>
                      • 체급 규정이 생기기 전에 오른 글로벌 기록을 정리했습니다. <strong className="text-amber-200">내 명예의 전당 기록은 그대로입니다.</strong>
                    </p>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12890' && (
            <UpdateSheet
              version="v12.89.0"
              headline="스몰클럽으로 시작해 직접 벌어 우승하세요"
              dek="새 커리어는 세 체급 중 하나로 시작합니다. 자금은 스폰서 협상과 발품으로 벌고, 글로벌 랭킹은 스몰클럽끼리 겨룹니다."
              sections={[
                {
                  title: '구단 체급',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                        {CLUB_TIER_ORDER.map((id) => {
                          const p = CLUB_TIER_PROFILES[id];
                          return (
                            <div key={id} className="rounded-md border border-line bg-canvas px-1 py-2">
                              <div className="text-[11px] font-extrabold text-white whitespace-nowrap">{p.label}</div>
                              <div className="font-display text-base font-black text-emerald-300">€{p.draftCapM}M</div>
                              <div className="text-[10px] text-slate-400 break-keep">{p.boardTargetSummary}</div>
                            </div>
                          );
                        })}
                      </div>
                      <p>
                        • 드래프트 예산, 스폰서, 재정 여유, 이사회 목표가 체급마다 다릅니다. <strong className="text-emerald-300">상대 구단의 전력은 모두 같습니다.</strong>
                      </p>
                      <p>
                        • 진행 중인 커리어는 예전 규칙 그대로 이어지며, 글로벌 랭킹에는 오르지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '구단 업무',
                  body: (
                    <>
                      <p>
                        • 감독 핸드폰의 <strong className="text-emerald-300">[구단 업무]</strong>에서 스폰서와 조건을 맞추고, 친선 경기를 잡고, 유스를 찾아 키우거나 팝니다. 행동은 구간마다 두 번입니다.
                      </p>
                      <p>
                        • 성과형 계약은 보너스가 크지만 목표를 놓치면 <strong className="text-rose-300">위약금</strong>을 냅니다. 친선 경기에 주전을 보내면 두 경기 동안 피로가 남습니다.
                      </p>
                      <p>
                        • 매각 이적료와 재계약 요구액도 밀고 당길 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '글로벌 랭킹',
                  body: (
                    <>
                      <p>
                        • 단일 시즌 · 3시즌 왕조 랭킹에는 <strong className="text-amber-200">스몰클럽 기록만</strong> 오릅니다. 다른 체급의 기록은 내 명예의 전당에 체급 배지와 함께 남습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '떠난 선수',
                  body: (
                    <>
                      <p>
                        • 방출 · 매각 · 계약 만료로 떠난 선수가 자유 계약 시장에 다시 나오던 문제를 고쳤습니다. 다음 시즌이 끝날 때까지 나오지 않습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12880' && (
            <UpdateSheet
              version="v12.88.0"
              headline="모든 모드의 화면을 다시 정리했습니다"
              dek="휴대폰 폭에서 잘리던 이름 · 탭 · 칩을 바로잡고, 경기 기록과 평점이 실제로 뛴 선수만큼 남습니다. 측면 수비의 오버래핑도 끝까지 달립니다."
              sections={[
                {
                  title: '화면',
                  body: (
                    <>
                      <p>
                        • 싱글 · 챔피언스리그 · 스토리 · 드림 매치 · 멀티플레이의 모든 화면을 휴대폰 폭과 PC 폭에서 다시 확인했습니다. 잘리던 구단 · 선수 이름은 <strong className="text-emerald-300">줄을 바꿔 다 보이고</strong>, 좁은 화면의 탭 · 칩은 짧은 이름으로 바뀝니다.
                      </p>
                      <p>
                        • 입문 튜토리얼은 긴 설명 대신 도식으로, 가이드북은 짧은 카드로 정리했습니다. 「감독 감독」처럼 겹치던 직함과 조사를 바로잡았습니다.
                      </p>
                      <p>
                        • 리그 · 챔피언스리그가 시작되기 전에는 순위 대신 「개막 전」이 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 기록 · 평점',
                  body: (
                    <>
                      <p>
                        • 상대 팀 평점은 <strong className="text-emerald-300">실제로 뛴 선발과 교체 선수</strong>만 받습니다. 전에는 벤치 선수까지 90분 뛴 것으로 남았습니다.
                      </p>
                      <p>
                        • 하프타임 교체가 두 번 기록되던 문제, 선방이 상대 팀 기록으로 남던 문제, 추가 시간 중에 「전반 종료」가 먼저 뜨던 문제를 고쳤습니다.
                      </p>
                      <p>
                        • 하프타임 조언이 지금 쓰는 전술을 다시 권하던 문제를 고쳤습니다. 연장 전 브리핑은 한 줄 요약과 승부차기 키커 후보를 보여 줍니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2D 경기장',
                  body: (
                    <>
                      <p>
                        • 측면 수비가 오버래핑을 시작하면 공과 나란해지거나 윙어가 안쪽으로 파고들어도 <strong className="text-sky-300">끝까지 달려</strong> 패스를 받을 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '시즌 · 멀티플레이',
                  body: (
                    <>
                      <p>
                        • 내가 방출한 선수가 다른 구단과 계약합니다. 득점자 목록이 선수별로 묶이고, 베스트 11 · 우승 확률 표시를 바로잡았습니다.
                      </p>
                      <p>
                        • 멀티플레이에서 상대 감독의 팀 능력치가 미리 보이지 않고, 챔피언스리그 토너먼트 결과가 중계 전에 먼저 나오지 않습니다.
                      </p>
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
