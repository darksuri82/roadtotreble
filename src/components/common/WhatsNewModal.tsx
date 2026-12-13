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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.49.0 ~ v12.53.0';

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

type WhatsNewTabId = 'v12530' | 'v12520' | 'v12510' | 'v12500' | 'v12490';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12530', label: '속도와 피지컬 분리·실제 평가로 다시 매긴 속도와 피지컬·판단이 빠를수록 빠른 결정', badge: '12.53.0' },
  { id: 'v12520', label: '규칙대로의 라인 아웃·몸이 닿아야 하는 선방과 태클·더 빠른 선수와 패스·피지컬로 갈리는 질주', badge: '12.52.0' },
  { id: 'v12510', label: '실제 기록에 맞춘 결과·경고와 퇴장·자책골·올라서는 수비 라인·크로스에 뛰어드는 공격수', badge: '12.51.0' },
  { id: 'v12500', label: '미터 단위 공 물리·걷기와 질주·8방향 선수·반칙 종류별 장면·달려와 판정하는 주심', badge: '12.50.0' },
  { id: 'v12490', label: '지켜보지 않는 수비·다시 몸을 던지는 골키퍼·공격수 앞 리바운드·기대 가치로 고르는 연계', badge: '12.49.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12530');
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
          {activeTab === 'v12530' && (
            <UpdateSheet
              version="v12.53.0"
              isLatest
              headline="속도와 피지컬 분리 · 실제 평가로 다시 매긴 속도와 피지컬 · 판단(IQ)이 빠를수록 빠른 결정"
              sections={[
                {
                  title: '속도와 피지컬 분리',
                  body: (
                    <>
                      <p>
                        • <strong className="text-yellow-300">속도(PAC)</strong>: 새 세부 능력치입니다. 최고 속도와 첫걸음을 정하고, 피지컬(PHY)은 힘 · 몸싸움 · 균형 · 점프만 맡습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">실제처럼 다른 몸</strong>: 크고 강하지만 느린 선수는 경합에서 이기고, 빠르지만 가벼운 선수는 돌파와 뒷공간 경주에서 앞섭니다. 둘 다 뛰어난 선수도 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실제 평가로 다시 매긴 능력치',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">현역 선수</strong>: EA SPORTS FC 27 공개 능력치를 기준으로 속도와 피지컬을 매겼습니다. 예: 음바페 96 · 78, 케인 62 · 85, 홀란 87 · 90.
                      </p>
                      <p>
                        • <strong className="text-amber-300">나이로 깎지 않음</strong>: 나이가 들어도 빠르거나 강한 선수는 그대로이고, 레전드와 역대 스쿼드는 전성기 평가를 따릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '판단이 빠른 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">결정 속도</strong>: 판단(IQ)이 높을수록 공을 받고 더 빨리 결정합니다. 어떤 패스를 볼 수 있는지(시야)는 지금처럼 패스(PAS)가 맡습니다.
                      </p>
                      <p>
                        • <strong className="text-white">기존 세이브</strong>: 예전 세이브의 선수도 불러올 때 속도와 피지컬이 나뉘고, 그동안 오른 능력치는 그대로 이어집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '패스와 수비',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">드문 패스 실수</strong>: 패스는 대부분 노린 곳 근처로 가고, 크게 빗나가는 패스는 드뭅니다. 걷어내기는 닿는 거리의 동료에게, 없으면 측면으로 갑니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">수비수의 판단</strong>: 하이라이트에서 이길 수 있는 루즈볼은 다투고, 상대가 먼저 닿으면 골문 쪽에서 막아서며, 한참 늦으면 자리를 지킵니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12520' && (
            <UpdateSheet
              version="v12.52.0"
              headline="규칙대로의 라인 아웃 · 몸이 닿아야 하는 선방과 태클 · 조금 더 빠른 선수와 패스 · 피지컬로 갈리는 전력 질주"
              sections={[
                {
                  title: '규칙대로의 라인 아웃',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">공 전체가 넘어야 아웃</strong>: 공 전체가 라인을 완전히 넘어야 아웃입니다. 라인에 걸친 공은 계속 인플레이이고, 한 번 넘어간 공은 휘어 들어와도 아웃입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">보이지 않는 벽 없음</strong>: 선수는 흰 선 바로 안쪽까지 움직이고, 라인을 넘는 공은 마지막으로 닿은 선수 기준으로 스로인 · 골킥 · 코너킥이 됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '몸이 닿아야 하는 선방과 태클',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">골키퍼</strong>: 몸에서 한참 떨어진 공을 막아 내던 장면 대신, 공 쪽으로 몸을 날려 장갑이 닿는 곳에서 막습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">태클 · 몸싸움</strong>: 태클은 다리가 닿는 거리에서만 공을 뺏고, 몸싸움에서 진 선수는 튕겨 나가지 않고 비틀거립니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '더 빠르고 시원한 경기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">속도</strong>: 선수는 약 10%, 패스는 약 12% 빨라졌습니다. 슈팅 속도는 그대로입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">피지컬로 갈리는 질주</strong>: 피지컬(PHY)이 높을수록 확실히 빠릅니다. 전력 질주는 보폭이 크고 상체를 숙여 달리며, 스피드 라인과 잔상이 남습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12510' && (
            <UpdateSheet
              version="v12.51.0"
              headline="실제 기록에 맞춘 결과 엔진 · 경고와 퇴장 · 자책골 · 공 뒤로 올라서는 수비 라인 · 크로스에 뛰어드는 공격수 · 더 부지런한 볼 위닝 앵커"
              sections={[
                {
                  title: '실제 기록에 맞춘 결과',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">유효 슈팅 · 페널티킥 · 헤더</strong>: 유효 슈팅 비율 약 34%, 페널티킥 골 약 9%, 헤더 골 약 16%로 유럽 1부 리그 실제 기록 범위에 맞췄습니다. 경기당 득점과 무승부 비율은 그대로입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">자책골</strong>: 크로스 · 컷백 · 코너킥이 수비수 몸에 맞고 들어가는 골이 전체 득점의 약 2.5% 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경고와 퇴장',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">경고</strong>: 내 경기에서 경기당 약 3.7장의 경고가 나오고, 압박이 거센 전술일수록 조금 더 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">퇴장</strong>: 후반 55분 이후 드물게(약 10경기에 한 번) 나오며 대부분 경고 누적입니다. 2D 경기에서는 반칙 장면 뒤 레드카드가 나오고, 퇴장당한 선수는 터치라인 밖으로 걸어 나갑니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전술이 보이는 2D 경기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">올라서는 라인</strong>: 공을 가지면 수비 라인이 공 뒤로 올라서고, 공이 자기 바이라인까지 오면 깊은 블록은 박스 안까지 내려갑니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">박스로 뛰어드는 공격</strong>: 최전방 공격수는 마지막 수비수 어깨에 서고, 크로스가 뜨면 니어포스트 · 파포스트 · 페널티 스폿으로 뛰어듭니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">전술과 역할</strong>: 점유 전술은 가장 많이 패스하고, 측면 전술은 크로스를, 역습 전술은 공을 뺏은 직후 앞을 봅니다. 볼 위닝 앵커는 중앙의 공을 먼저 압박해 빼앗습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12500' && (
            <UpdateSheet
              version="v12.50.0"
              headline="미터 단위 공 물리 · 걷기 · 조깅 · 달리기 · 전력 질주 · 8방향 선수 · 반칙 종류별 장면 · 달려와 판정하는 주심"
              sections={[
                {
                  title: '실제 속도로 구르는 공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">잔디에서 느려지는 공</strong>: 공이 실제 거리와 속도로 움직이고, 구르는 동안 잔디에서 자연스럽게 느려집니다. 터치 없이 혼자 빨라지거나 휘지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">빠른 연계는 그대로</strong>: 땅볼 패스는 전력 질주의 약 두 배 속도로 나가 받는 선수에게 힘 있게 도착합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '걷기 · 조깅 · 달리기 · 전력 질주',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">의도에 맞는 속도</strong>: 급하지 않으면 걷거나 조깅하고, 공을 쫓거나 침투할 때만 전력 질주합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">멈추고 도는 몸</strong>: 멈출 때는 미리 속도를 줄이고, 크게 방향을 틀 때는 디딤발을 딛고 다시 가속합니다. 공을 보며 물러날 때는 뒷걸음, 더 빨라야 하면 돌아서 뜁니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">8방향</strong>: 선수가 위 · 아래 · 대각선까지 8방향을 바라보며 움직입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '반칙과 주심',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">반칙 종류별 장면</strong>: 뒤에서 걸기 · 하이킥 · 진로 방해 · 핸드볼이 더해졌고, 자막이 반칙 이름을 알려 줍니다. 걸려 넘어진 선수는 잠시 쓰러져 있고, 반칙한 선수는 두 팔을 들어 항의합니다.
                      </p>
                      <p>
                        • <strong className="text-white">주심</strong>: 공 뒤쪽 대각선을 따라 뛰다가 휘슬이 울리면 반칙 지점으로 달려와 판정합니다. 유니폼은 두 팀과 골키퍼 색을 피해 정해집니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">휘슬 순간</strong>: 1배속에서는 휘슬 직후 화면이 잠깐 느려지고, 카메라가 반칙 지점을 조금 당겨 보여 줍니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12490' && (
            <UpdateSheet
              version="v12.49.0"
              headline="지켜보지 않는 수비 · 다시 몸을 던지는 골키퍼 · 공격수 앞으로 흐르는 리바운드 · 기대 가치로 고르는 연계 · 걸어서 돌아오는 오프사이드"
              sections={[
                {
                  title: '먼저 닿는 길로 가는 패스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">패스 길 읽기</strong>: 하이라이트의 마지막 패스는 수비수와 골키퍼보다 공격수가 먼저 닿는 곳으로 갑니다. 그런 길이 없으면 패서가 잠깐 더 공을 갖고 기다립니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">짧은 연결</strong>: 공이 이미 깊이 올라와 있으면 공 가진 선수가 몸으로 지키며 동료를 기다렸다 짧게 내줍니다. 25m짜리 백패스가 크게 줄었습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '지켜보지 않는 수비 · 골키퍼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">먼저 닿으면 처리</strong>: 가까운 공을 멍하니 보던 수비수 · 골키퍼가 직접 걷어내거나 잡으러 들어갑니다. 골이 기록된 장면에서는 빗맞은 걷어내기나 손에서 빠진 공이 공격수 앞으로 흐릅니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">한 발 늦은 태클</strong>: 패스 길의 수비수는 뻗어 막기 · 슬라이딩으로, 골키퍼는 다이빙으로 공에 몸을 던집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '리바운드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">공격수 쪽으로</strong>: 키퍼 · 몸 · 골대에 맞은 공은 키퍼에서 떨어진, 따라 들어오는 공격수 쪽으로 낮고 빠르게 흐릅니다.
                      </p>
                      <p>
                        • <strong className="text-white">다시 몸을 던지는 키퍼</strong>: 선방 뒤 쓰러진 키퍼는 일어나 다시 다이빙하고, 더 가까운 수비수는 공을 쫓아갑니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '공격 판단',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">같은 기준의 연계</strong>: 리턴 패스 · 3자 연결도 다른 패스와 같은 기대 가치로 경쟁합니다. 레지스타 · 10번 · 타깃맨에게 돌려주는 패스는 그대로 자주 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">걸어서 돌아오는 오프사이드</strong>: 오프사이드 위치의 공격수가 전력 질주 대신 천천히 돌아오고, 공격 3지역에서 공격수는 마지막 라인 근처에 남습니다.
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
