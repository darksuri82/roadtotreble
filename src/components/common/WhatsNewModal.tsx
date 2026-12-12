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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.46.0 ~ v12.50.0';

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

type WhatsNewTabId = 'v12500' | 'v12490' | 'v12480' | 'v12470' | 'v12460';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12500', label: '미터 단위 공 물리·걷기와 질주·8방향 선수·반칙 종류별 장면·달려와 판정하는 주심', badge: '12.50.0' },
  { id: 'v12490', label: '지켜보지 않는 수비·다시 몸을 던지는 골키퍼·공격수 앞 리바운드·기대 가치로 고르는 연계', badge: '12.49.0' },
  { id: 'v12480', label: '세부 능력치까지 오르는 성장·몸이 닿아야 부는 휘슬·반칙 종류별 동작·차분한 킥오프', badge: '12.48.0' },
  { id: 'v12470', label: '약팀의 버티기·반칙 장면·골킥과 골키퍼 배급·세트피스 루틴', badge: '12.47.0' },
  { id: 'v12460', label: '빌드업 +1·압박 탈출 6원리·맨투맨과 지역 블록', badge: '12.46.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12500');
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
          {activeTab === 'v12500' && (
            <UpdateSheet
              version="v12.50.0"
              isLatest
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

          {activeTab === 'v12480' && (
            <UpdateSheet
              version="v12.48.0"
              headline="세부 능력치까지 오르는 성장 · 각성 · 몸이 닿아야 부는 휘슬 · 반칙 종류별 동작 · 차분한 킥오프 · 멈추지 않는 하이라이트"
              sections={[
                {
                  title: '성장 · 각성',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">세부 능력치도 함께</strong>: 유망주 성장 · 각성으로 오른 OVR만큼 세부 능력치도 오르고, 다음 경기에서 예전 능력치로 덮어써지던 문제를 고쳤습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">기존 세이브 복구</strong>: 세부 능력치가 OVR보다 낮게 남은 우리 선수는 불러올 때 자동으로 맞춰집니다. 어떤 능력치도 내려가지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '몸이 닿아야 부는 휘슬',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">접촉 반칙</strong>: 멀리 떨어진 선수에게 반칙이 불리던 장면이 사라졌습니다. 경고를 받을 선수는 그 시간대에 공 가진 상대에게 직접 달려들고, 몸이 닿는 순간 휘슬이 울립니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">상황에 맞는 반칙</strong>: 뚫린 뒤 잡아채기 · 역습 끊기 반칙이 나오고, 공을 깔끔하게 따낸 태클은 거의 반칙이 되지 않습니다. 자기 박스 근처에서는 더 조심합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '반칙 종류별 동작',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">다섯 가지</strong>: 늦은 태클 · 백태클 · 홀딩(유니폼 잡아끌기) · 푸싱(두 손 밀치기) · 몸싸움. 피해자는 걸려 넘어지거나 밀려 비틀거리고, 리본에 반칙 종류가 함께 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '킥오프 · 하이라이트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">차분한 킥오프</strong>: 첫 패스는 가볍게 내주고, 선수마다 조금씩 다르게 반응한 뒤 속도를 올립니다. 킥오프 직후 하이라이트가 공을 가져가던 장면이 사라졌습니다.
                      </p>
                      <p>
                        • <strong className="text-white">득점 뒤 화면 전환</strong>: 세리머니 뒤 화면이 잠깐 어두워졌다 밝아지며 양 팀이 자기 진영에 섭니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">멈추지 않는 경기</strong>: 하이라이트 도중 공이 밖으로 나가 경기가 멈추던 문제, 골키퍼가 잡은 공이 바로 손에서 빠지던 문제를 고쳤습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12470' && (
            <UpdateSheet
              version="v12.47.0"
              headline="쉽게 무너지지 않는 약팀 · 반칙 장면 · 상대 압박을 읽는 골킥 · 공을 들고 배급하는 골키퍼 · 세트피스 루틴 · 더 또렷한 우리 팀"
              sections={[
                {
                  title: '약팀도 버틴다',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">실수 완화</strong>: 전력이 약한 팀의 판단 흔들림 · 패스 오차 · 첫 터치 실수가 줄었습니다. 약팀 패스 성공률은 70.5%에서 77.6%로 올랐습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">위험하면 길게</strong>: 자기 진영에서 몰리면 압박을 읽지 못하는 선수도 9번이나 측면으로 길게 걷어냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '반칙 장면',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">넘어지는 피해자</strong>: 반칙은 늦은 태클과 걸려 넘어지거나 밀려 비틀거리는 동작으로 보이고, 반칙 지점에 진홍 링, 피해자와 반칙 선수에게 각각 붉은 · 호박색 링이 잠시 남습니다. 휘슬 동안 카메라가 그 지점을 비춥니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '골킥과 골키퍼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">상대 압박을 읽는 골킥</strong>: 상대 전술의 압박 높이 · 맨투맨 여부를 보고 짧은 빌드업 · 측면 풀백에게 띄우는 칩 · 롱킥 중 고릅니다. 점유 팀은 주로 짧게, 역습 팀과 타깃맨이 있는 팀은 길게 찹니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">손에 든 공</strong>: 골키퍼는 잡은 공을 손에 들고 살핀 뒤(최대 6초, 그동안 태클 불가) 역습이면 오버암 스로 · 사이드 발리, 차분할 때는 굴려 주거나 발밑에 내려놓고, 지킬 때는 높은 펀트로 내보냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '세트피스 루틴',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">코너킥 6가지</strong>: 골문 앞 밀집 · 니어포스트 헤더 떨궈주기 · 스크린 · 짧은 2대1 · 박스 밖 발리 · 기습 퀵 코너. 수비는 지역 · 대인 · 혼합으로 섭니다.
                      </p>
                      <p>
                        • <strong className="text-white">프리킥 · 스로인</strong>: 벽이 함께 점프하고, 벽 넘기는 칩과 짧게 내주는 패턴이 나옵니다. 상대 진영 깊은 곳에서는 롱스로 전문가가 니어포스트로 던집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '더 또렷한 우리 팀',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">머리 위 표시</strong>: 우리 선수 머리 위 ▼가 커지고 흰 하이라이트가 더해졌습니다. 역할 · 중심축 선수의 이름 알약은 항상 보이며, 상대 중심축은 진홍 ◆로 구분됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12460' && (
            <UpdateSheet
              version="v12.46.0"
              headline="네 가지 실전 전술 원리 · 빌드업 +1 · 압박 탈출 6원리 · 맨투맨과 지역 블록 · 머리 좋은 팀이 압박을 푸는 경기"
              sections={[
                {
                  title: '빌드업 +1',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">상대보다 한 명 더</strong>: 우리 진영으로 올라온 상대 수보다 한 명 많게(최대 4명) 뒤에 남고, 발을 잘 쓰는 골키퍼는 그 한 명으로 셉니다. 나머지는 라인 사이 빈자리로 올라갑니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">상대에 맞춘 모양</strong>: 압박이 가운데로 오면 센터백이 넓게, 측면으로 오면 좁게 섭니다. 스리백 · 라 볼피아나 · 비대칭 풀백 · 스톤스 피벗(볼 플레잉 센터백이 미드필드로 올라섰다가 공을 잃으면 복귀)으로 모양이 바뀝니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">골킥과 유인</strong>: 짧은 골킥은 두 센터백이 박스 안에서 벌려 받습니다. 침착한 센터백은 발바닥으로 공을 세워 상대를 끌어낸 뒤 그 뒤로 주고, 1대1로 묶이면 내려오는 9번이나 측면으로 길게 넘깁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '압박 탈출 6원리',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">빈자리 읽기</strong>: 압박수의 곡선 달리기 뒤 빈 동료 · 상대가 뛰쳐나와 비운 자리 · 한 줄 건너 3자 연결 · 미드필더가 비운 틈 · 몸을 열고 받아 원터치 · 측면 45도 지원과 뒷공간.
                      </p>
                      <p>
                        • <strong className="text-sky-300">읽는 만큼</strong>: IQ · 패스 · 침착성 · 조직력이 높을수록 더 자주, 더 빨리 봅니다. 압박 속에서 소유를 지켜 나간 비율은 강팀 38%, 약팀 8%였습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '두 가지 압박 체계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">맨투맨</strong>: 게겐프레싱은 스위퍼 한 명을 빼고 모두 한 명씩 맡습니다. 뚫리면 공격수가 늦추고 뒤 두 줄은 중간 블록으로 돌아오며, 지친 마커는 상대를 놓칩니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">지역 블록</strong>: 나머지 전술은 최전방 공격수가 길을 막는 나침반이 되고 블록이 함께 밀립니다. 상대가 갈 곳이 없어지면 가장 가까운 선수가 달려들고 다음 선수가 뒤를 메웁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '능력치에 맞는 고급 동작',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">등 뒤의 수비</strong>: 드리블 80 · IQ 75 이상이면 수비 반대쪽으로 돌아서고, 그렇지 않으면 발바닥으로 세워 뒤로 내줍니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">1대1</strong>: IQ 78 이상의 드리블 기술자는 천천히 다가가 수비를 먼저 움직이게 한 뒤 치고 나갑니다.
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
