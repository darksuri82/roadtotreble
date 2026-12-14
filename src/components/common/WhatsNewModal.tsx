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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.53.0 ~ v12.57.0';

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

type WhatsNewTabId = 'v12570' | 'v12560' | 'v12550' | 'v12540' | 'v12530';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12570', label: '곡선으로 고르는 선수·제대로 센 패스 성공률·경기 사운드·통통 튀는 도트·오버헤드킥과 무릎 슬라이딩·구장마다 다른 잔디·입체 골대', badge: '12.57.0' },
  { id: 'v12560', label: '실제 반칙에서만 나오는 카드·쓰러졌다 일어나는 선수·실제로 나간 공만 코너킥·과감한 슈팅과 연속 돌파·통통 튀는 옆걸음·실제 추가 시간', badge: '12.56.0' },
  { id: 'v12550', label: '결과를 미리 정하지 않는 경기·좋은 장면에 걸리는 슬로우·몸을 던지는 선수·박스 안 연계·두 손으로 잡는 골키퍼', badge: '12.55.0' },
  { id: 'v12540', label: '박스 안에서만 주는 페널티킥·쫓아가는 수비·선수 판단으로 나오는 연계·새 역할 4종·침착한 골키퍼', badge: '12.54.0' },
  { id: 'v12530', label: '속도와 피지컬 분리·실제 평가로 다시 매긴 속도와 피지컬·판단이 빠를수록 빠른 결정', badge: '12.53.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12570');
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
          {activeTab === 'v12570' && (
            <UpdateSheet
              version="v12.57.0"
              isLatest
              headline="선 대신 곡선으로 고르는 선수 · 제대로 센 패스 성공률 · 경기 사운드 · 통통 튀는 도트 모션 · 오버헤드킥과 무릎 슬라이딩 · 구장마다 다른 잔디 · 입체 골대"
              sections={[
                {
                  title: '선 대신 곡선으로 고르는 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">정해진 선 없이</strong>: 각도 14° · 드리블 84 · 최대 3명 같은 고정 조건을 걷어내고, 슈팅과 연속 돌파를 능력치 · 판단(IQ) · 성향 · 체력 · 더 좋은 자리의 동료를 함께 보는 확률로 고릅니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">제대로 센 패스 성공률</strong>: 95.7%는 집계 오류였고, 공을 직접 보고 세면 오픈 플레이 약 <code className="text-sky-200">77%</code>입니다. 짧은 패스 <code className="text-sky-200">89%</code> · 스루패스 <code className="text-sky-200">54%</code> · 크로스 <code className="text-sky-200">57%</code>처럼 종류마다 어려움이 다릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 사운드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">툭 · 톡 · 쾅</strong>: 터치 · 패스 · 슈팅 · 골대 · 선방 · 골망 · 휘슬 · 골 함성이 들리고, 같은 소리가 연달아 나지 않습니다. 4배속에서는 큰 장면만 들립니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">끄기</strong>: 중계 바의 스피커 버튼으로 끄고 켭니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '통통 튀는 도트 모션',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">살아 있는 몸</strong>: 머리와 척추가 한 박자 늦게 따라오고, 디딤발이 미끄러지지 않습니다(미끄러짐 <code className="text-emerald-200">1.07 → 0.43px</code>).
                      </p>
                      <p>
                        • <strong className="text-yellow-300">오버헤드킥 · 무릎 슬라이딩</strong>: 머리 위로 뜬 공을 뒤로 넘어가며 차는 오버헤드킥과, 골을 넣고 무릎으로 미끄러지는 세리머니가 생겼습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '구장과 카메라',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">구장마다 다른 잔디</strong>: 줄무늬 · 격자 · 다이아몬드 · 넓은 띠 중 홈 구장의 무늬로 깎여 있고, 야간에는 조명탑 네 개의 옅은 그림자가 생깁니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">입체 골대</strong>: 서 있는 금속 기둥과 크로스바, 옆 · 지붕 · 뒷그물이 생겼고 골이 들어가면 뒷그물이 부풉니다. 카메라는 날아가는 패스의 도착 지점을 미리 비춥니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12560' && (
            <UpdateSheet
              version="v12.56.0"
              headline="실제 반칙에서만 나오는 카드 · 쓰러졌다 일어나는 선수 · 실제로 나간 공만 코너킥 · 과감한 슈팅과 연속 돌파 · 통통 튀는 옆걸음 · 실제 추가 시간"
              sections={[
                {
                  title: '실제 반칙에서만 나오는 카드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">보이는 반칙에만</strong>: 경고 · 퇴장은 경기장에서 실제로 불린 반칙에서만 나오고, 경기 기록 · 타임라인 · 평점과 정확히 맞습니다. 경기와 상관없는 경고 알림은 뜨지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">주심의 판단</strong>: 득점 기회를 막은 반칙은 퇴장, 무모한 태클 · 역습을 끊는 반칙 · 반복된 반칙은 경고입니다. 카드는 공이 멈췄을 때 꺼냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '쓰러졌다 일어나는 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">멈추지 않는 22명</strong>: 반칙을 당한 선수는 쓰러졌다가 일어나고, 그동안 다른 선수들은 그 자리에 굳지 않고 걸음을 늦추며 동료에게 다가가거나 프리킥 자리로 움직입니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">실제로 나간 공만 코너킥</strong>: 골라인을 넘지 않은 공으로 주던 코너킥이 없어졌고, 라인 앞에서 멈추는 공은 끝까지 쫓아갑니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '과감한 슈팅과 연속 돌파',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">열리면 바로</strong>: 박스 안이나 박스 앞에서 골문이 보이고 각이 있으면 망설이지 않고 때립니다. 각도가 없는 곳에서는 무리하지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-yellow-300">두세 명을 연달아</strong>: 드리블이 뛰어난 선수는 한 명을 제친 뒤 다음 수비수에게 바로 다시 도전합니다. 두 명이 붙거나 지치면 그만큼 어렵습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '통통 튀는 옆걸음과 추가 시간',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">옆으로 지나가는 공</strong>: 통통 튀는 옆걸음 · 짧은 홉 · 옆으로 뻗는 발로 반응하는 새 동작 5종이 생겼습니다. 민첩하고 판단이 빠른 선수일수록 더 자주 반응합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">실제 추가 시간</strong>: 골 · 카드 · 반칙 · VAR · 교체만큼 추가 시간이 붙고 스코어보드에 <code className="text-amber-200">+N</code>, 시계에 <code className="text-amber-200">45+2&apos;</code>가 표시됩니다. 위험한 공격 중에는 휘슬이 울리지 않습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12550' && (
            <UpdateSheet
              version="v12.55.0"
              headline="결과를 미리 정하지 않는 경기 · 좋은 장면에 걸리는 슬로우 · 지나가는 공에 몸을 던지는 선수 · 박스 안 연계 · 두 손으로 잡는 골키퍼"
              sections={[
                {
                  title: '결과를 미리 정하지 않는 경기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">실제로 일어난 대로</strong>: 싱글 플레이 경기의 골 · 선방 · 블록은 미리 정해 두지 않고 경기장에서 일어난 대로 정해지며, 스코어 · 득점자 · 평점도 그대로 기록됩니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">전력은 기회의 양으로</strong>: 강한 팀은 공격을 더 자주 만들지만, 골이 될지는 슈팅 · 수비 · 골키퍼가 정합니다. 멀티 리그는 기존 방식 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '좋은 장면에 걸리는 슬로우',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">슬로우 하이라이트</strong>: 결정적인 슈팅 · 1대1 · 침투 패스 · 컷백이 시작되면 화면이 느려지고, 결과는 그동안 실제로 갈립니다. 4배속에서는 걸리지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '몸을 던지는 선수와 박스 안 연계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">반사 동작</strong>: 옆으로 지나가는 패스에 가까운 선수가 다리를 뻗거나 슬라이딩으로 몸을 던지고, 닿으면 실제로 끊습니다. 빠른 동작에는 짧은 잔상이 남습니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">박스 안 연계</strong>: 점유 팀의 삼각 패스 · 침투 패스 · 컷백으로 박스 안까지 들어가 마무리하는 장면이 늘었습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '두 손으로 잡는 골키퍼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-yellow-300">장갑 사이의 공</strong>: 캐치 · 다이빙 · 공 들고 걷기 동작에서 두 장갑이 공을 감싸고, 공이 몸 앞에 떠 있지 않습니다. 코너킥은 실제로 골라인을 넘은 공에만 주어집니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12540' && (
            <UpdateSheet
              version="v12.54.0"
              headline="박스 안에서만 주는 페널티킥 · 쫓아가는 수비 · 선수 판단으로 나오는 연계 · 새 역할 4종 · 침착한 골키퍼 · 다시 그린 전력 질주"
              sections={[
                {
                  title: '페널티킥과 수비',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">박스 안에서만</strong>: 페널티킥 반칙은 공 가진 선수와 반칙 지점이 모두 페널티 박스 안일 때만 불립니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">쫓아가는 수비</strong>: 빠른 드리블러를 옆걸음으로 따라가지 않고 돌아서 쫓거나 어깨를 맞대고 나란히 달립니다. 선수와 패스도 조금 더 빨라졌습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '선수 판단으로 나오는 연계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">새 원터치</strong>: 가슴으로 떨궈주기 · 떠올려 넘기는 스루패스 · 아웃프런트 스루패스 · 노룩 패스 · 마커를 돌아 뛰는 2대1이 상황과 능력치로 골라집니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">능력치가 만드는 차이</strong>: IQ · 패스 · 호흡이 높은 팀일수록 원터치와 창의적인 연계가 훨씬 자주 나옵니다. 정해진 장면이 아닙니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '새 역할 4종',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">폴스 9 · 섀도 스트라이커</strong>: 폴스 9이 내려와 센터백을 끌어내면 윙어가 그 뒤로 뛰고, 섀도 스트라이커는 늦게 박스로 들어갑니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">박스 투 박스 · 턱인 풀백</strong>: 박스 투 박스는 두 박스를 오가고, 턱인 풀백은 반대편 풀백이 올라가면 좁혀 3백을 만듭니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '골키퍼와 전력 질주',
                  body: (
                    <>
                      <p>
                        • <strong className="text-yellow-300">침착한 골키퍼</strong>: 압박이 오면 발바닥으로 세워 기다리거나 차는 척 접고, 1대1에서는 버티며, 높은 공은 크로스바 위로 쳐냅니다. 공을 든 동안 걷고 · 튕기고 · 라인을 올리라고 손짓합니다.
                      </p>
                      <p>
                        • <strong className="text-white">다시 그린 질주</strong>: 전력 질주 4종을 새로 그렸고, 발끝 잔디 · 스피드 라인 같은 이펙트는 1배속에서만 나옵니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12530' && (
            <UpdateSheet
              version="v12.53.0"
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
