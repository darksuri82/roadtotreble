import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';
import { NewsPhotoStill } from './newsPhotos/NewsPhotoStill';
import type { NewsPhotoId } from './newsPhotos/photoDesk';
import { TunnelStill } from './tunnelPictures/TunnelScene';
import { ChronicleVignette } from '../dynasty/chronicle/ChronicleVignette';
import type { ChronicleCardId } from '../../types/chronicle';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.91.0 ~ v13.3.0';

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

type WhatsNewTabId = 'v1330' | 'v1320' | 'v1310' | 'v1300' | 'v12910';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1330', label: '기행록·입장 터널 새 그림', badge: '13.3.0' },
  { id: 'v1320', label: '새로 그린 뉴스 그림 100장', badge: '13.2.0' },
  { id: 'v1310', label: '라이벌·옛 제자·왕조 기행록', badge: '13.1.0' },
  { id: 'v1300', label: '2D 경기 새 움직임·새 동작', badge: '13.0.0' },
  { id: 'v12910', label: '감독 핸드폰·큰 경기의 감독 장면', badge: '12.91.0' },
];

export const WHATS_NEW_TAB_COUNT = TABS.length;

const SAMPLE_CARDS: ReadonlyArray<readonly [ChronicleCardId, string, string]> = [
  ['bargain', 'ice_fishing', '알짜 영입'],
  ['flop', 'baggage_belt', '아쉬운 영입'],
  ['rival', 'foreign_sock', '숙적'],
  ['one_club', 'island_goal', '끝까지 남은 선수'],
  ['classic', 'fountain_team', '최고의 경기'],
  ['nightmare', 'far_side', '가장 아픈 경기'],
];
const SAMPLE_TUNNELS: ReadonlyArray<readonly [string, string]> = [
  ['rain_curtain', '비 오는 날'],
  ['goose_leads', '눈 온 날'],
];

const SAMPLE_PHOTOS: ReadonlyArray<readonly [NewsPhotoId, string]> = [
  ['bus_night', '원정 버스'],
  ['front_page', '신문 1면'],
  ['old_town', '원정 도시'],
  ['snow_training', '눈 온 날 훈련'],
  ['locker_quiet', '진 날의 라커룸'],
  ['bus_parade', '우승 퍼레이드'],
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1330');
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
          {activeTab === 'v1330' && (
            <UpdateSheet
              version="v13.3.0"
              isLatest
              headline="기행록과 입장 터널도 새로 그렸습니다"
              dek="기행록 그림은 12장에서 120장으로, 경기 전 입장 터널 그림은 1장에서 20장으로 늘었습니다."
              sections={[
                {
                  title: '기행록, 카드마다 10장',
                  body: (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5" aria-hidden="true">
                        {SAMPLE_CARDS.map(([id, picture, label]) => (
                          <figure key={picture} className="overflow-hidden rounded-md border border-line bg-canvas">
                            <ChronicleVignette id={id} picture={picture} clubPrimary="#b91c1c" clubSecondary="#f8fafc" rivalPrimary="#1d4ed8" rivalSecondary="#ffffff" />
                            <figcaption className="px-1.5 py-1 text-center text-[10px] font-bold text-slate-400 whitespace-nowrap">{label}</figcaption>
                          </figure>
                        ))}
                      </div>
                      <p>
                        • 커리어마다 <strong className="text-emerald-300">다른 그림</strong>이 나오고, 같은 기행록을 다시 열면 같은 그림입니다.
                      </p>
                      <p>• 우승컵을 차지한 그림은 우승한 커리어에만, 은메달은 결승에서 진 커리어에만 나옵니다.</p>
                    </>
                  ),
                },
                {
                  title: '입장 터널',
                  body: (
                    <>
                      <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
                        {SAMPLE_TUNNELS.map(([id, label]) => (
                          <figure key={id} className="overflow-hidden rounded-md border border-line bg-canvas">
                            <TunnelStill id={id} />
                            <figcaption className="px-1.5 py-1 text-center text-[10px] font-bold text-slate-400 whitespace-nowrap">{label}</figcaption>
                          </figure>
                        ))}
                      </div>
                      <p>• 라이벌 감독과 마주치는 그림이 10장, 우리 선수들의 이야기가 10장입니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1320' && (
            <UpdateSheet
              version="v13.2.0"
              headline="뉴스 그림을 전부 새로 그렸습니다"
              dek="실제 축구 사진 535장을 보고 구도를 잡은 100장입니다. 기사마다 장소와 카메라 위치가 다릅니다."
              sections={[
                {
                  title: '100장, 100곳',
                  body: (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {SAMPLE_PHOTOS.map(([id, label]) => (
                          <figure key={id} className="overflow-hidden rounded-md border border-line bg-canvas">
                            <NewsPhotoStill id={id} />
                            <figcaption className="px-1.5 py-1 text-center text-[10px] font-bold text-slate-400 whitespace-nowrap">{label}</figcaption>
                          </figure>
                        ))}
                      </div>
                      <p>
                        • 밤 경기장 하나로 돌려 쓰던 배경 대신 <strong className="text-emerald-300">구단 버스, 공항, 신문 1면, 라커룸, 펍, 눈 덮인 훈련장</strong>이 나옵니다.
                      </p>
                      <p>• 사람은 경기장에서 뛰는 그 선수 도트 그대로입니다.</p>
                    </>
                  ),
                },
                {
                  title: '이어서 봐도 다른 그림',
                  body: (
                    <>
                      <p>• 기사 종류마다 그림이 여러 장이고, 최근 뉴스에 나온 그림은 건너뜁니다.</p>
                      <p>• 같은 기사를 다시 열면 같은 그림입니다.</p>
                    </>
                  ),
                },
                {
                  title: '경기와 맞는 그림',
                  body: (
                    <>
                      <p>• 전광판에는 그 경기의 실제 스코어가 나오고, 관중석은 홈 팀 색입니다.</p>
                      <p>• 진 경기에 우리 선수가 환호하는 그림은 나오지 않습니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1310' && (
            <UpdateSheet
              version="v13.1.0"
              headline="라이벌이 생기고, 옛 제자가 돌아옵니다"
              dek="맞붙은 기록으로 라이벌이 정해집니다. 뉴스와 커뮤니티를 새로 썼고, 커리어의 끝에는 왕조 기행록이 열립니다."
              sections={[
                {
                  title: '라이벌과 옛 제자',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          ['신경전', '한 번 크게 부딪친 상대', 'text-slate-200'],
                          ['라이벌', '만날 때마다 일이 생기는 상대', 'text-amber-300'],
                          ['숙적', '몇 번이고 맞붙은 앙숙', 'text-rose-300'],
                        ].map(([label, note, tone]) => (
                          <div key={label} className="rounded-md bg-raised px-1.5 py-2">
                            <div className={`text-[12px] font-extrabold ${tone}`}>{label}</div>
                            <div className="mt-0.5 text-[10px] leading-snug text-slate-400">{note}</div>
                          </div>
                        ))}
                      </div>
                      <p>
                        • 정해진 라이벌은 없습니다. 극장골, 역전, 컵 탈락, 순위 싸움이 쌓이면 <strong className="text-emerald-300">커리어마다 다른 라이벌</strong>이 생깁니다.
                      </p>
                      <p>
                        • 떠나보낸 선수가 상대 팀에서 골을 넣으면 기사와 댓글이 그 이야기를 합니다. 전술 화면에서 상대 전적을 미리 봅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '새로 쓴 뉴스와 커뮤니티',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {[
                          ['기사', '967'],
                          ['커뮤니티 글', '524'],
                          ['댓글', '2,448'],
                        ].map(([label, count]) => (
                          <div key={label} className="rounded-md bg-raised px-1 py-1.5">
                            <div className="font-mono text-[12px] font-extrabold text-white tabular-nums">{count}</div>
                            <div className="text-[10px] text-slate-400 whitespace-nowrap">{label}</div>
                          </div>
                        ))}
                      </div>
                      <p>• 시간, 득점자, 순위, 승점 차는 그 경기의 기록 그대로입니다.</p>
                      <p>• 세 시즌 동안 같은 댓글이 다시 나오는 비율이 52% → 4%로 줄었습니다.</p>
                    </>
                  ),
                },
                {
                  title: '핸드폰에 온 새 사람들',
                  body: (
                    <>
                      <p>• <strong className="text-emerald-300">상대 감독, 옛 제자, 기자</strong>가 연락합니다. 답한 말은 바로 기사가 됩니다.</p>
                      <p>• 상대 감독에게 큰소리를 쳤다면 이겨야 합니다. 이기면 팀 사기가 오르고 지면 떨어집니다.</p>
                      <p>• 한 시즌에 여섯 번까지이고, 답하지 않아도 불이익은 없습니다.</p>
                    </>
                  ),
                },
                {
                  title: '왕조 기행록',
                  body: (
                    <>
                      <p>
                        • 시즌 3이 끝나면 숙적, 최고의 경기, 알짜 영입 같은 <strong className="text-emerald-300">커리어의 장면 6~10장</strong>을 도트 삽화와 기록으로 봅니다.
                      </p>
                      <p>• 왕조 명예의 전당의 [기행록]에 있습니다. 예전에 끝낸 왕조에서도 기록이 남은 장면은 볼 수 있습니다.</p>
                    </>
                  ),
                },
                {
                  title: '바로잡은 문제',
                  body: (
                    <p>• 자유계약이나 바이아웃 영입 때 내보낸 선수가 게임에서 없어지던 문제를 고쳤습니다. 다른 구단이나 FA 시장에서 다시 만납니다.</p>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1300' && (
            <UpdateSheet
              version="v13.0.0"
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
