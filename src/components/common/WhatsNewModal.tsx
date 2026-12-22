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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.85.0 ~ v12.89.0';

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

type WhatsNewTabId = 'v12890' | 'v12880' | 'v12870' | 'v12860' | 'v12850';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12890', label: '구단 체급·구단 업무·스몰클럽 랭킹', badge: '12.89.0' },
  { id: 'v12880', label: '모든 화면 정리·경기 기록·오버래핑', badge: '12.88.0' },
  { id: 'v12870', label: '연장전도 경기장에서', badge: '12.87.0' },
  { id: 'v12860', label: '결과는 경기장에서·중간 합류·드림 매치', badge: '12.86.0' },
  { id: 'v12850', label: '실축 동작 52종·작은 몸짓·오버래핑', badge: '12.85.0' },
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
                className="inline-flex min-h-6 items-baseline gap-1 rounded-sm text-left hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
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
}

export function WhatsNewModal({
  onClose,
  onOpenPatchNotes,
}: WhatsNewModalProps) {
  useBodyScrollLock(true);
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12890');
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
            <h2 id="whats-new-modal-title" className="modal-title truncate">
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
          {activeTab === 'v12890' && (
            <UpdateSheet
              version="v12.89.0"
              isLatest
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
                        • 시즌 화면의 <strong className="text-emerald-300">[구단 업무]</strong>에서 스폰서와 조건을 맞추고, 친선 경기를 잡고, 유스를 찾아 키우거나 팝니다. 행동은 구간마다 두 번입니다.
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
                      <p>
                        • 전에 오른 기록은 지우지 않고 「이전 규정」으로 표시합니다.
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

          {activeTab === 'v12870' && (
            <UpdateSheet
              version="v12.87.0"
              headline="연장전도 경기장에서 정해집니다"
              dek="연장 전 · 후반의 골 · 선방 · 카드도 2D 경기장에서 일어난 대로 결과가 됩니다. 120분 점수가 같을 때만 승부차기로 갑니다."
              sections={[
                {
                  title: '연장 전 · 후반',
                  body: (
                    <>
                      <p>
                        • 91 ~ 105분, 106 ~ 120분도 <strong className="text-emerald-300">경기장에서 일어난 대로</strong> 정해집니다. 연장 전반은 90분의 점수 · 슈팅 · xG에서, 연장 후반은 105분 기록에서 이어 갑니다.
                      </p>
                      <p>
                        • 경기장의 120분 점수(두 경기 합산 포함)가 같을 때만 승부차기로 갑니다. 차는 순서와 결과는 지금처럼 키커 · 골키퍼 능력으로 정해지고, 퇴장당한 선수는 차지 않습니다.
                      </p>
                      <p>
                        • 연장 중에 바로 종료하면 본 구간은 경기장 결과, 남은 시간은 기존 계산입니다. 문자 중계로 보다가 연장 중에 2D로 들어와도 들어온 뒤부터 경기장에서 정해집니다.
                      </p>
                      <p>
                        • 승부차기를 한 명씩 공개하는 동안 경기 기록에 승부차기 점수가 먼저 나오던 문제를 고쳤습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '모드별',
                  body: (
                    <>
                      <p>
                        • 싱글 시즌의 리그 · 컵 · 챔피언스리그, 스토리 모드, 드림 매치가 모두 같습니다.
                      </p>
                      <p>
                        • 멀티플레이는 두 화면이 같은 경기를 보도록 <strong className="text-sky-300">방장 기록</strong>을 함께 보는 방식을 그대로 둡니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '짧은 구간의 공격',
                  body: (
                    <>
                      <p>
                        • 연장처럼 짧은 구간이나 늦게 2D로 들어온 구간에서 약팀도 평균 팀만큼 공격하던 문제를 고쳤습니다. 최소 공격량이 구간 길이에 비례합니다.
                      </p>
                      <p>
                        • 120분까지 비겨 승부차기로 가는 빈도는 예전과 같습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12860' && (
            <UpdateSheet
              version="v12.86.0"
              headline="중간에 들어와도, 드림 매치도 결과는 경기장에서"
              dek="문자 중계에서 2D로 들어오면 그 뒤부터 골 · 선방 · 카드가 경기장에서 정해집니다. 드림 매치도 싱글 경기처럼 경기장에서 결과가 납니다."
              sections={[
                {
                  title: '중간 합류',
                  body: (
                    <>
                      <p>
                        • 들어온 분까지는 문자 중계에서 본 기록이 남고, 그 뒤는 <strong className="text-emerald-300">경기장에서 일어난 대로</strong> 정해집니다. 2D는 그 시점의 점수 · 슈팅 · xG에서 이어 갑니다.
                      </p>
                      <p>
                        • 들어온 뒤의 경고 · 퇴장은 경기장에서 실제로 불린 반칙에서만 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '드림 매치',
                  body: (
                    <>
                      <p>
                        • 전 · 후반의 골 · 선방 · 찬스 · 카드 · 평점이 싱글 경기처럼 경기장에서 정해집니다.
                      </p>
                      <p>
                        • 멀티플레이는 두 화면이 같은 경기를 보도록 방장 기록을 함께 보고, 연장전 · 승부차기는 지금처럼 경기 결과 계산을 따릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '공격 빈도',
                  body: (
                    <>
                      <p>
                        • 공격을 만드는 빈도는 <strong className="text-sky-300">양 팀 전력</strong>에서만 나오고, 그 하프에 이미 만든 찬스가 많든 적든 늘거나 줄지 않습니다. 공을 앞쪽에서 오래 가진 팀일수록 자주 공격합니다.
                      </p>
                      <p>
                        • 경기당 골과 강팀 · 약팀 격차는 예전과 같고, 슈팅은 조금 늘었습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12850' && (
            <UpdateSheet
              version="v12.85.0"
              headline="경기장에서 진짜 축구 몸짓이 보입니다"
              dek="실축 동작 52종이 상황에 맞게 나오고, 파울 · 수비 성공 · 지시 같은 작은 몸짓이 가끔 보입니다. 측면에서는 풀백이 겹쳐 뛰고, 박스 안 침투는 수비가 짝지어 막습니다."
              sections={[
                {
                  title: '실축 동작 52종',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">퍼스트 터치 7 · 드리블 8 · 몸싸움 5 · 슈팅 14 · 패스 8 · 수비 5 · 골키퍼 5</strong>. 등지고 받기 · 하프 턴, 감아차기 · 아웃프런트 · 칩샷 · 토킥, 얼리 크로스 · 컷백, 스탠딩 태클 · 몸 막기, 핑거팁 · 양손 펀칭 등이 거리 · 각도 · 압박 · 몸 방향에 맞을 때만 나옵니다.
                      </p>
                      <p>
                        • 동작이 늘어도 킥오프는 예전처럼 바로 시작됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '작은 몸짓 · 표정',
                  body: (
                    <>
                      <p>
                        • 파울을 당하면 얼굴을 찡그리고, 파울한 선수는 두 손을 펴 보이며 억울해합니다. 태클에 성공하면 주먹을 쥐고, 큰 기회를 놓치면 머리를 감쌉니다.
                      </p>
                      <p>
                        • 골키퍼가 손짓으로 지시하고, 공 없는 쪽 센터백이 라인을 올리거나 마크를 짚어 줍니다. 동료끼리 엄지 · 박수 · 미안 손짓을 주고받습니다. 경기당 25번 안팎, 공을 가진 선수는 하지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '오버래핑 · 박스 침투',
                  body: (
                    <>
                      <p>
                        • 측면에서 공을 잡은 윙어가 풀백이 겹쳐 올라올 시간을 잠깐 벌어 줍니다(패스 · 시야가 좋을수록 자주). 풀백이 겹쳐 뛰는 시간이 약 3배입니다.
                      </p>
                      <p>
                        • 측면 크로스 상황에서 스트라이커가 박스로 들어가고, 수비는 박스 안 침투자를 한 명씩 짝지어 잡습니다. 슈팅 블록 16% → 28%이고, 골 · 슈팅 수는 비슷합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '라인 밖으로 끌고 나가기',
                  body: (
                    <>
                      <p>
                        • 아무도 붙지 않았는데 드리블하던 선수가 공을 끌고 터치라인 · 골라인 밖으로 나가던 장면을 없앴습니다. 라인 앞에서는 꺾거나 공을 세웁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기장',
                  body: (
                    <>
                      <p>
                        • 광고판이 8초마다 다음 광고로 넘어가고, 골이 나면 6초 동안 득점 팀 색으로 물듭니다. 닫기 버튼을 스크린 리더로도 찾을 수 있습니다.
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
