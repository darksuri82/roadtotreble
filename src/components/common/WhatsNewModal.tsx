import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { PixelRelicSvg } from './PixelRelicSvg';
import { TunnelStill } from './tunnelPictures/TunnelScene';
import { ChronicleVignette } from '../dynasty/chronicle/ChronicleVignette';
import type { ChronicleCardId } from '../../types/chronicle';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v13.3.0 ~ v14.2.0';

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

type WhatsNewTabId = 'v1420' | 'v1410' | 'v1401' | 'v1400' | 'v1330';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1420', label: '드림 매치 역할·연장 평점', badge: '14.2.0' },
  { id: 'v1410', label: '토너먼트 역할·중심축', badge: '14.1.0' },
  { id: 'v1401', label: '2D 경기 끊김 수정', badge: '14.0.1' },
  { id: 'v1400', label: '16강 토너먼트·마스터리 도감', badge: '14.0.0' },
  { id: 'v1330', label: '기행록·입장 터널 새 그림', badge: '13.3.0' },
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

/** v14.2.0 a watched extra time in the ratings, before and after */
const EXTRA_TIME_RATINGS: ReadonlyArray<readonly [string, string, string]> = [
  ['골이 없던 연장', '평점이 바뀜', '그대로'],
  ['연장 전반의 골', '두 번 계산', '한 번'],
];

/** v14.0.1 pictures drawn per second right after the kick-off, before and after, in the test browser */
const SMOOTHNESS: ReadonlyArray<readonly [string, string, string]> = [
  ['PC 1배속', '51', '59'],
  ['PC 4배속', '49', '58'],
  ['휴대폰 화면', '37', '59'],
];

const CUP_ROAD = [
  { stage: '16강', teams: 16 },
  { stage: '8강', teams: 8 },
  { stage: '4강', teams: 4 },
  { stage: '결승', teams: 2 },
] as const;

const CODEX_SAMPLES: ReadonlyArray<{ label: string; art: ReactNode }> = [
  { label: '토너먼트 우승컵', art: <PixelRelicSvg id="mixed_cup_trophy" size={48} /> },
  { label: '황금 휘슬', art: <PixelRelicSvg id="golden_whistle" size={48} /> },
  { label: '챔피언 트렌치', art: <PixelManagerAvatar avatar={{ outfit: 'champ_trench' }} clubPrimaryColor="#b91c1c" size={48} /> },
  { label: '머플러 코트', art: <PixelManagerAvatar avatar={{ gender: 'female', hairStyle: 'bob', outfit: 'female_heritage_scarf_coat' }} clubPrimaryColor="#b91c1c" size={48} /> },
];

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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1420');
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
          {activeTab === 'v1420' && (
            <UpdateSheet
              version="v14.2.0"
              isLatest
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

          {activeTab === 'v1401' && (
            <UpdateSheet
              version="v14.0.1"
              headline="2D 경기의 끊김을 고쳤습니다"
              dek="경기 초반과 소리가 나는 순간에 화면이 잠깐씩 멈칫하던 문제를 고쳤습니다."
              sections={[
                {
                  title: '끊김 수정',
                  body: (
                    <>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {SMOOTHNESS.map(([label, before, after]) => (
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
                      <p>• 킥오프 직후 1초에 그리는 장면 수입니다. 시험용 PC에서 쟀고, 기기에 따라 다릅니다.</p>
                      <p>• 휴대폰에서 선수 크기를 맞추는 작업이 되풀이되던 문제도 고쳤습니다.</p>
                    </>
                  ),
                },
                {
                  title: '그대로인 것',
                  body: (
                    <>
                      <p>• 선수 그림, 움직임, 경기 결과는 바뀌지 않았습니다.</p>
                      <p>• 강한 슈팅이나 선방 순간의 아주 짧은 멈춤은 타격감을 위한 연출입니다.</p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1400' && (
            <UpdateSheet
              version="v14.0.0"
              headline="지금의 팀과 역대 강팀이 한 대진표에서 만납니다"
              dek="네 번 이기면 우승하는 16강 토너먼트와, 지금까지의 기록으로 채우는 마스터리 도감이 생겼습니다."
              sections={[
                {
                  title: '16강 토너먼트',
                  body: (
                    <>
                      <ol className="grid grid-cols-4 gap-1.5 text-center" aria-label="16강, 8강, 4강, 결승 순서">
                        {CUP_ROAD.map(({ stage, teams }) => (
                          <li key={stage} className={`rounded-md border px-1 py-2 ${teams === 2 ? 'border-amber-400/50 bg-amber-500/[0.07]' : 'border-line bg-raised'}`}>
                            <div className={`text-[12px] font-extrabold whitespace-nowrap ${teams === 2 ? 'text-amber-200' : 'text-white'}`}>{stage}</div>
                            <div className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">{teams}팀</div>
                          </li>
                        ))}
                      </ol>
                      <p>
                        • 중립 구장 단판입니다. 비기면 연장과 승부차기로 갑니다. 타이틀의 <strong className="text-emerald-300">[16강 토너먼트]</strong>에서 엽니다.
                      </p>
                      <p>• 명예의 전당 팀, 지금 커리어의 선수단, 새로 뽑는 16명 중에서 골라 출전합니다.</p>
                    </>
                  ),
                },
                {
                  title: '이번 주 대진과 공유',
                  body: (
                    <>
                      <p>
                        • 월요일 0시마다 테마가 바뀝니다. <strong className="text-emerald-300">10가지</strong>가 돌아갑니다.
                      </p>
                      <p>• 링크나 시드 코드를 받은 사람은 같은 15팀, 같은 자리에서 시작합니다.</p>
                    </>
                  ),
                },
                {
                  title: '마스터리 도감',
                  body: (
                    <>
                      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                        {CODEX_SAMPLES.map(({ label, art }) => (
                          <figure key={label} className="flex flex-col items-center justify-start rounded-md border border-line bg-canvas pt-2">
                            <div className="flex h-[58px] items-end">{art}</div>
                            <figcaption className="w-full px-1 py-1 text-center text-[10px] font-bold text-slate-400 break-keep">{label}</figcaption>
                          </figure>
                        ))}
                      </div>
                      <p>
                        • 목표 24가지에 꾸미기 보상 16가지가 있습니다. <strong className="text-emerald-300">예전 기록도 셉니다.</strong>
                      </p>
                      <p>• 감독 의상, 잔디 무늬, 트로피함, 장식품입니다. 경기력에는 영향이 없습니다.</p>
                    </>
                  ),
                },
                {
                  title: '바로잡은 문제',
                  body: (
                    <p>• 연장 전반을 보다가 건너뛰면 그때까지 나온 골이 사라지던 문제를 고쳤습니다. 전반 건너뛰기와 즉시 종료를 골 직후에 눌러도 그 골이 남습니다.</p>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1330' && (
            <UpdateSheet
              version="v13.3.0"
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
