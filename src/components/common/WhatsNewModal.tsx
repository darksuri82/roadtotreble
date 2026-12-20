import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import { TAB_SLIDE_CLASS, type TabSlideDir } from '../../hooks/useDirectionalTab';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.83.0 ~ v12.86.0';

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

type WhatsNewTabId = 'v12860' | 'v12850' | 'v12840' | 'v12831' | 'v12830';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12860', label: '결과는 경기장에서·중간 합류·드림 매치', badge: '12.86.0' },
  { id: 'v12850', label: '실축 동작 52종·작은 몸짓·오버래핑', badge: '12.85.0' },
  { id: 'v12840', label: '수비 중심축·떨림 없는 연출·격려 효과음', badge: '12.84.0' },
  { id: 'v12831', label: '컵·챔스 전술 리포트·챔스 감독·효과 탭', badge: '12.83.1' },
  { id: 'v12830', label: '경기 중 전술 콘솔·작전 성과 헤드라인', badge: '12.83.0' },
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
            <li key={sec.title} className="inline-flex items-baseline gap-1">
              <span className="font-mono text-[9.5px] text-emerald-400/80 tabular-nums">0{idx + 1}</span>
              {sec.title}
            </li>
          ))}
        </ol>
      </header>
      {lead && (
        <section className="mt-4 border-b border-line pb-4 text-[12px] sm:text-[13px]">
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
            <section key={sec.title} className="border-b border-line py-3.5 text-[11.5px] sm:text-xs">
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12860');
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
          {activeTab === 'v12860' && (
            <UpdateSheet
              version="v12.86.0"
              isLatest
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
                        • 멀티 플레이는 두 화면이 같은 경기를 보도록 방장 기록을 함께 보고, 연장전 · 승부차기는 지금처럼 경기 결과 계산을 따릅니다.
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
                        • 400하프 비교에서 하프당 골 1.44 → 1.42, 강팀 대 약팀 득실차 1.27 → 1.24로 같은 수준이고, 슈팅은 7.2 → 7.6으로 조금 늘었습니다.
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
                        • 동작은 처음 쓰일 때 그려 두므로 킥오프가 느려지지 않습니다.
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
                        • 아무도 붙지 않았는데 드리블하던 선수가 공을 끌고 터치라인 · 골라인 밖으로 나가던 장면을 없앴습니다(30하프 시험 0건). 라인 앞에서는 꺾거나 공을 세웁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기장',
                  body: (
                    <>
                      <p>
                        • 광고판이 8초마다 다음 광고로 넘어가고, 골이 나면 6초 동안 득점 팀 색으로 물듭니다. 닫기 버튼 몇 곳에 화면 낭독용 이름을 붙였습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12840' && (
            <UpdateSheet
              version="v12.84.0"
              headline="수비수도, 골키퍼도 팀의 중심축으로"
              dek="팀 중심축에 라인 지휘 · 방파제가 생겼고, 2D 중계의 떨림과 잦은 슬로모션을 걷어 냈습니다. 격려 지시에는 색과 소리가 따로 붙습니다."
              sections={[
                {
                  title: '수비 중심축',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">라인 지휘</strong>(수비수 · 수비형 미드필더 · 골키퍼): 수비 라인이 한 줄로 서고, 상대가 패스를 고를 때 함께 올라섭니다. 하프당 패스 직전 라인 전진 +32%, 상대 슈팅 3.3 → 2.4.
                      </p>
                      <p>
                        • <strong className="text-sky-300">방파제</strong>(수비수 · 미드필더): 상대 에이스를 골문 쪽에서 먼저 잡습니다. 에이스 슈팅 0.81 → 0.41(하프당).
                      </p>
                      <p>
                        • 체력 소모는 +6% · +12%(공격 중심축 +15%)이고, 상대의 에이스 전담 마크를 받지 않습니다. 2D에는 하늘색 링, 경기 후에는 볼 탈취 · 라인 전진 · 상대 슈팅이 남습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '떨림 · 슬로모션',
                  body: (
                    <>
                      <p>
                        • 태클 · 슈팅 순간의 빠른 화면 떨림을 낮게 한 번 밀리는 흔들림으로 바꿔 선수가 지지직거리지 않습니다.
                      </p>
                      <p>
                        • 슬로모션은 위력 있는 슈팅에만 걸립니다(하프당 16.2초 → 0.5초). 전체 화면 안내는 약 1.1초, 누르면 바로 닫힙니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '덜 흘리는 패스',
                  body: (
                    <>
                      <p>
                        • 달리는 동료에게 주는 짧은 패스가 그의 발이 닿을 자리로 갑니다. 압박 없는 짧은 패스 실패 7.4% → 2.5%.
                      </p>
                    </>
                  ),
                },
                {
                  title: '격려 색 · 소리',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">격려</strong> 초록 · 금색, <strong className="text-amber-300">투지 요구</strong> 호박 · 붉은색, <strong className="text-sky-300">침착 유지</strong> 하늘색 고리와 짧은 효과음. 개인 격려는 그 선수에게만 퍼집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '유스 · 바로잡은 것',
                  body: (
                    <>
                      <p>
                        • 유스가 여러 포지션을 들고 들어오고 골키퍼 유스도 나옵니다.
                      </p>
                      <p>
                        • 하프타임 코치가 경기장의 실제 스코어 · xG로 말하고, 종료 평점이 MOM과 맞습니다. 탭을 밀면 내용만 미끄러집니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12831' && (
            <UpdateSheet
              version="v12.83.1"
              headline="컵 · 챔스 경기에도 전술 리포트를"
              dek="컵 대회와 챔피언스리그 경기의 전술 리포트가 그 경기 기록에 남고, 챔스 스쿼드 화면에도 감독 · 효과 탭이 생겼습니다."
              sections={[
                {
                  title: '컵 · 챔스 전술 리포트',
                  body: (
                    <>
                      <p>
                        • 컵 대회와 챔피언스리그 경기가 끝나면 역할 성장 · 작전 성과 · 내 전술 흔적이 담긴 전술 리포트가 그 경기 기록에 남습니다. 직전 경기, 대진표, 경기 상세에서 볼 수 있고, 세이브에는 리그와 같이 최근 경기의 리포트가 남습니다.
                      </p>
                      <p>
                        • 챔스 1경기 스킵 결과 창에도 리포트가 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '챔스 감독 · 효과 탭',
                  body: (
                    <>
                      <p>
                        • 챔스 스쿼드 화면에도 [감독·효과] 탭이 생겼습니다. 지휘 3축 게이지와 다음 챔스 상대와의 전술 상성을 리그와 똑같이 봅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '바로잡은 것',
                  body: (
                    <>
                      <p>
                        • 리그 1경기 스킵 결과 창이 리포트가 없는 경기에 이전 경기의 리포트를 보여 주던 문제를 고쳤습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12830' && (
            <UpdateSheet
              version="v12.83.0"
              headline="경기 중 지휘는 한 콘솔로, 작전 성과는 한 문장으로"
              dek="감독 · 효과 탭, 2D 중계의 터치라인, 경기 후 작전 성과를 다시 짰습니다. 효과와 계산은 그대로입니다."
              sections={[
                {
                  title: '경기 중 전술 콘솔',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">한 곳에서</strong>: 템포(잠그기 · 균형 · 총공세)는 위 토글, 지시 · 격려 · 마크 · 역할은 아래 탭에서 바꿉니다. PC에서는 해설 옆에 붙어 스크롤 없이 보입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">전체 화면</strong>: 경기장 아래 독에서 같은 콘솔을 쓰고, 후반에는 독에서 바로 교체합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">빠른 참고</strong>: <strong className="text-slate-200">?</strong>를 누르면 지시마다 얻는 것(초록)과 치르는 대가(붉은색)가 태그로 나옵니다. PC는 경기장 옆 오른쪽 서랍, 모바일은 아래 시트로 열리고 경기는 계속 진행됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '작전 성과 헤드라인',
                  body: (
                    <>
                      <p>
                        • &ldquo;0-1로 끌려가던 62분, 꺼내 든 총공세가 끝내 동점을 만들었다&rdquo;처럼 그때의 스코어와 이후 결과에 따라 문장이 달라집니다. 찬스 · xG · 이후 골은 작은 태그로 붙습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '감독 · 효과 탭',
                  body: (
                    <>
                      <p>
                        • 지휘 3축은 게이지로, 전술 상성은 순환도로 봅니다. 세부 수치는 접어 두고 필요할 때 펼칩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '바로잡은 것',
                  body: (
                    <>
                      <p>
                        • 스코어보드와 하프타임 · 종료 기록의 스코어가 다르게 보이던 경기를 바로잡았습니다.
                      </p>
                      <p>
                        • 모바일에서 선발 체력 카드 이름과 시즌 메뉴 빠른 버튼이 잘리던 문제를 고쳤습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '화면 전환',
                  body: (
                    <>
                      <p>
                        • 탭 · 창 · 시트가 짧게 미끄러지며 바뀝니다. 기기에서 동작 줄이기를 켜면 모두 꺼집니다.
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
