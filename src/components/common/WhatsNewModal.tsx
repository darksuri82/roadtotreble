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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.31.0 ~ v12.35.0';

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

type WhatsNewTabId = 'v12350' | 'v12340' | 'v12330' | 'v12320' | 'v12310';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12350', label: '진짜 공 물리·자율 판단·내 팀 하늘색 링·중계 리본', badge: '12.35.0' },
  { id: 'v12340', label: '손맛 2D 도트·실존 수염·보폭 싱크·16×16 공', badge: '12.34.0' },
  { id: 'v12330', label: '내 팀 표시·SD 얼굴/발리·50:50·실제 위치 세트피스', badge: '12.33.0' },
  { id: 'v12320', label: '킷 충돌 방지·접촉 선방/차단·세트피스·스로인', badge: '12.32.0' },
  { id: 'v12310', label: '52×52 SD 도트·실제 공 물리·햇살 경기장', badge: '12.31.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12350');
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
          {activeTab === 'v12350' && (
            <UpdateSheet
              version="v12.35.0"
              isLatest
              headline="진짜 물리로 구르는 공 · 스스로 판단하는 22명 · 세트피스 소유권 정리 · 하늘색 내 팀 표시 · 중계 리본 & 옐로카드 · 골 세리머니"
              sections={[
                {
                  title: '진짜 물리로 움직이는 공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">한 번의 킥, 그다음은 물리</strong>: 패스·크로스·스루패스·클리어링이 정해진 곡선을 따라가지 않습니다. 킥으로 받은 속도에서 중력·공기 저항·잔디 마찰·회전·바운스(탄성 <code className="text-sky-300">0.50</code>)만으로 구르고 날아갑니다.
                      </p>
                      <p>
                        • <strong className="text-white">발에 닿아야 움직이는 드리블</strong>: 공이 발에 끌려오지 않습니다. 발이 닿을 때만 방향이 바뀌고, 멀어지면 그대로 루즈볼이 됩니다. 골대에 맞으면 튕겨 나오고, 낮은 패스는 상대 몸을 통과하지 못합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '스스로 판단하는 22명',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">슈팅 · 치고 달리기 · 1대1 · 패스</strong>: 공을 잡은 선수가 네 가지를 같은 저울에서 고릅니다. 스트라이커는 슈팅, 윙백과 윙어는 긴 전진 드리블(<code className="text-sky-300">0.18~0.28</code>), 1대1 에이스는 돌파, 레지스타와 점유 전술은 패스 쪽으로 기웁니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">먼저 뛰고 받는 스루패스</strong>: 공격수가 최종 수비 뒤로 먼저 달린 다음, 이미 달리고 있는 동료에게만 스루패스가 나갑니다. 슈팅은 골문 구석을 노리고, 골키퍼와 수비수는 몸이 실제로 닿았을 때만 막아냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '세트피스 소유권 · 하늘색 내 팀 표시',
                  body: (
                    <>
                      <p>
                        • <strong className="text-white">마지막 터치 한 가지 기준</strong>: 공격 팀이 마지막에 건드려 엔드라인을 넘으면 수비 팀 골킥, 수비수나 골키퍼가 건드렸으면 코너킥, 터치라인을 넘으면 반대 팀 스로인으로만 판정합니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">하늘색 이중 링과 큰 ▼</strong>: 내 팀 발밑에 하늘색 이중 링이 깔리고, 공을 가진 내 선수 위에는 <code className="text-amber-300">10×7</code> 크기 ▼가, 패스를 받을 선수에게는 ▽가 뜹니다. 밝은 유니폼끼리 만나면 원정팀이 짙은 색 세트로 갈아입습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '중계 리본 · 옐로카드 · 골 세리머니',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">리본과 휘슬 호흡</strong>: 스로인·골킥·코너킥·프리킥·파울·카드를 리본 한 줄(<code className="text-sky-300">1.1~1.6초</code>)로 알리고, 휘슬이 울리면 <code className="text-sky-300">0.20~0.55초</code> 동안 경기가 잠시 멈춥니다. 떠다니던 전술 문구는 개인기와 시그니처 슛만 남겼습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">옐로카드와 세리머니</strong>: 경기 기록의 옐로카드가 그 시각에 태클 장면·휘슬·카드 순서로 재현되고 프리킥으로 이어집니다. 골이 들어가면 <code className="text-amber-300">2.35초</code> 동안 득점자와 동료 2명이 함께 기뻐합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12340' && (
            <UpdateSheet
              version="v12.34.0"
              headline="손으로 찍은 2D 도트 SD · 실존 선수 수염 · 보폭-속도 1:1 & 24Hz · 개인기 8종 박자 · 16×16 8프레임 축구공"
              sections={[
                {
                  title: '2D 도트 SD 캐릭터 · 실존 선수 수염',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">손맛 2D 도트</strong>: 경기장 선수를 클럽하우스 캐릭터와 같은 결의 2D 도트로 새로 그렸습니다. 큰 머리(<code className="text-sky-300">18×16</code>)에 흰자·눈동자·반짝이 하이라이트가 또렷한 눈매 5종, 앞·옆·뒤에서 모두 구분되는 헤어 14종, 차가운 그림자·따뜻한 하이라이트 3톤 명암과 1px 외곽선으로 마감했습니다.
                      </p>
                      <p>
                        • <strong className="text-white">실존 선수 수염</strong>: 살라·알리송·지루·라모스·벤제마는 풍성한 턱수염, 메시·브루노 페르난데스는 염소수염, 케인·로드리는 짧은 수염 자국으로 나오고, 손흥민·이강인·김민재·야말·벨링엄·홀란은 깔끔한 맨턱입니다(등록 <code className="text-amber-300">161</code>명). 만 20세 미만 선수는 수염이 없습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '보폭-속도 1:1 · 2배속 24Hz · 킥 스미어',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">미끄러지지 않는 발</strong>: 조깅·전력질주·드리블·수비 스텝의 걸음이 실제로 움직인 거리에 맞춰 넘어갑니다. 천천히 걸으면 천천히, 빨리 달리면 빨리 발을 딛고, 2배속은 최대 <code className="text-sky-300">24Hz</code>(4배속 <code className="text-sky-300">12Hz</code>)로 8프레임 달리기가 부드럽게 이어집니다.
                      </p>
                      <p>
                        • <strong className="text-white">킥 스미어</strong>: 패스·파워 킥·발리의 임팩트 직전 프레임에 발끝 궤적이 한 번 번져, 백스윙에서 팔로우스루까지 한 호흡으로 읽힙니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '개인기 8종 박자 · 16×16 축구공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">개인기 박자</strong>: 8종 모두 <code className="text-sky-300">0.56~0.72초</code>로 맞췄습니다. 엘라스티코는 바깥으로 크게 밀었다 안쪽으로 꺾고, 스텝오버는 긴 넉온으로 치고 나가며, 넛메그는 가랑이 사이로 더 깊게, 솜브레로는 머리 위 <code className="text-amber-300">0.85</code>까지 띄웁니다. 속은 수비수는 <code className="text-amber-300">0.78초</code> 동안 반대로 쏠렸다가 흙먼지를 내며 멈춥니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">16×16 8프레임 공</strong>: 진한 외곽선·순백 바탕·검은 오각형이 8단계로 구르는 공을 정배율로 그립니다. 뜨면 최대 <code className="text-sky-300">1.38배</code>까지 커지고, 빠르게 날아갈 때는 뒤로 2~3단 잔상이 붙습니다. 50:50 경합에 들어갈 때 공이 순간 이동하던 현상도 없앴습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12330' && (
            <UpdateSheet
              version="v12.33.0"
              headline="피날레 폴리싱 · 채도 기반 킷 충돌 & 내 팀 4중 표시 · SD 얼굴·수염·바운스·발리 · 정통 개인기 & 50:50 경합 · 실제 위치 세트피스 · 능력치가 결정하는 실행"
              sections={[
                {
                  title: '내 팀 4중 표시 · SD 얼굴/수염/바운스 · 발리 킥',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">무채색 킷 충돌 &amp; 내 팀 표시</strong>: 두 상의가 모두 무채색(채도 <code className="text-sky-300">0.24</code> 미만)이면 원정팀이 선명한 대체 킷으로 갈아입습니다. 내 팀은 에메랄드 발밑 오라·공 소유 시 ▼·에메랄드 이름 알약·상단 <code className="text-emerald-300">내 팀</code> 배지(상의/반바지 견본)로 구분됩니다.
                      </p>
                      <p>
                        • <strong className="text-white">SD 얼굴 · 동작</strong>: 얼굴형 3종·속눈썹/홍채 눈매·수염 4종, 달리기 바운스와 상체 비틀림이 더해졌고, 새 <code className="text-amber-300">volley_kick</code>과 6프레임 헤딩·슬라이딩·파워 킥·GK 다이빙으로 20종 <code className="text-sky-300">115</code>프레임이 되었습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '정통 개인기 · 50:50 경합 · 임팩트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">개인기 8종</strong>: 크루이프·엘라스티코·마르세유·라 크로케타·넛메그·사포가 실제 기술 궤적대로 공을 움직이고, 속은 수비수는 <code className="text-amber-300">0.68초</code> 동안 반대쪽으로 넘어갔다 제동합니다.
                      </p>
                      <p>
                        • <strong className="text-white">스루패스 링 · 50:50</strong>: 스루패스 도착 지점에 링이 깜빡이고, 받는 선수와 상대가 함께 도착하면 <code className="text-sky-300">0.36~0.50초</code> 몸싸움·헤딩 경합이 벌어집니다. 모든 슈팅에 킥 아크·스파크·충격파가 붙고 2배속에서도 빠지지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실제 위치 세트피스 · 능력치가 결정하는 실행',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">세트피스</strong>: 박스 밖 거친 태클은 반칙 지점 프리킥(벽 2~3명 <code className="text-sky-300">0.09</code>, 공격 3선이면 박스로 크로스)으로, 비행 중 골라인 이탈은 마지막 터치에 따라 코너킥/골킥으로, 스로인은 공이 나간 위치에서 손을 따라 던집니다. 페널티킥은 박스 안 반칙일 때만 선언됩니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">성향은 시도, 능력치는 성공</strong>: 패스 오차·첫 터치·몸싸움·골키퍼 캐치·슈팅 정확도·골킥이 능력치와 체력으로 정해집니다(대조 시뮬레이션 경합 승률 92 팀 약 70% · 60 팀 약 38%).
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12320' && (
            <UpdateSheet
              version="v12.32.0"
              headline="정밀 안정화 · 킷 충돌 방지 & 내 팀 표시 · 몸이 닿아야 성립하는 선방·블록·패스 차단 · 경기 중 얻어내는 세트피스 · 스로인/골킥"
              sections={[
                {
                  title: '킷 충돌 방지 · 내 팀 표시 · 몸이 닿아야 성립하는 선방/차단',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">킷 충돌 가드 &amp; 내 팀 표시</strong>: 두 팀 상의가 비슷하면(색 거리 <code className="text-sky-300">125</code> 미만, 둘 다 밝음/어두움) 원정 킷과 반바지를 자동으로 바꿉니다. 내 팀은 발밑 링·▼ 표시·이름 알약 킷 바·<code className="text-amber-300">MY</code> 배지로 한눈에 구분되고, 14종 헤어도 모두 다른 실루엣으로 보입니다.
                      </p>
                      <p>
                        • <strong className="text-white">접촉 선방 · 블록 · 패스 차단</strong>: 슈팅은 실제 골문(y <code className="text-sky-300">0.41~0.59</code>)을 향하고, 골키퍼·수비수의 몸이 공에 닿을 때만 선방·블록이 됩니다. 가짜 확률 인터셉트를 없애 패스 경로에 발(<code className="text-emerald-300">0.028</code>)이 닿을 때만 차단되며, 공이 발로 되돌아 붙거나 헛발 킥으로 날아가지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 중 얻어내는 세트피스 · 스로인/골킥/코너킥 · 6야드 정리',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">세트피스 얻어내기</strong>: 코너킥·페널티킥·프리킥은 <code className="text-amber-300">1.1~1.7초</code> 동안 굴절·반칙 장면을 거쳐 휘슬과 <code className="text-white">코너킥!</code> / <code className="text-white">페널티킥 선언!</code> / <code className="text-white">프리킥!</code> 알림 뒤에 배치됩니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">라인 아웃 재개</strong>: 사이드라인을 넘으면 머리 위로 던지는 스로인, 골라인은 마지막 터치에 따라 골킥(<code className="text-emerald-300">0.6초</code>)·코너킥으로 이어집니다. 6야드 박스 안 수비는 2~3명으로 정리됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12310' && (
            <UpdateSheet
              version="v12.31.0"
              headline="52×52 황금비 2.2등신 SD 도트 · 3D-lite 관절 리그 102프레임 · 자석 없는 실제 공 물리 · 햇살 경기장 & 라이브 관중"
              sections={[
                {
                  title: '자석 없는 실제 공 물리 (터치 드리블 · 발끝 수신 · 쿠션 첫 터치)',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">터치-임펄스 드리블</strong>: 공을 발에 붙이던 보간을 없앴습니다. 공은 잔디 위를 스스로 구르고, 선수는 발 터치(속도 <code className="text-sky-300">×1.2</code>, 전력질주 <code className="text-sky-300">×1.27</code>)로만 밀어냅니다. 멈추면 앞발 <code className="text-emerald-300">0.013</code> 안에 공을 세웁니다.
                      </p>
                      <p>
                        • <strong className="text-white">발끝 수신 · 쿠션 · 반발</strong>: 수신 반경 <code className="text-sky-300">0.052 → 0.026</code>, 첫 터치 쿠션(<code className="text-amber-300">들어온 속도×0.24 + 선수×0.65</code>), 놓친 공은 실제 속도로 계속 굴러갑니다. 공중볼은 반발 <code className="text-emerald-300">0.52</code>로 튀고, 경합·개인기 실패 때 공이 순간이동하지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '52×52 SD 캐릭터 · 18동작 102프레임 · 햇살 경기장 & 라이브 관중',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">2.2등신 SD &amp; 캡슐 관절 리그</strong>: 신장 <code className="text-emerald-300">S/M/L</code>(머리 위치 <code className="text-white">L &lt; M &lt; S</code>)·6피부·5눈매·14헤어·8머리색, 둥근 캡슐 팔다리, 8방향 회전 개인기. <code className="text-white">2x 18Hz</code> / <code className="text-white">4x 10Hz</code>.
                      </p>
                      <p>
                        • <strong className="text-amber-300">햇살 잔디 &amp; 살아있는 경기장</strong>: 일반 경기는 밝은 에메랄드 잔디(결승은 야간 조명 유지). 득점·선방에 반응하는 관중 응원 파도와 플래시, 4프레임 코너 깃발, LED 반짝임, 출렁이는 골망, 킥 먼지·회전 호·잔디 튐 이펙트가 추가됐습니다.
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
