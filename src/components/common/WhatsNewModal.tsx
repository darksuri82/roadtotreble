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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.43.0 ~ v12.47.0';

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

type WhatsNewTabId = 'v12470' | 'v12460' | 'v12450' | 'v12440' | 'v12430';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12470', label: '약팀의 버티기·반칙 장면·골킥과 골키퍼 배급·세트피스 루틴', badge: '12.47.0' },
  { id: 'v12460', label: '빌드업 +1·압박 탈출 6원리·맨투맨과 지역 블록', badge: '12.46.0' },
  { id: 'v12450', label: '하나의 물리로 움직이는 공·멈추지 않는 루즈볼·새 동작 35종', badge: '12.45.0' },
  { id: 'v12440', label: '전술 문법·다섯 전술 색깔·원터치 연계·새 동작 9종', badge: '12.44.0' },
  { id: 'v12430', label: '성장 기록·상대 선수별 역할·차분한 육성 속도·한층 단단한 상대', badge: '12.43.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12470');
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
          {activeTab === 'v12470' && (
            <UpdateSheet
              version="v12.47.0"
              isLatest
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

          {activeTab === 'v12450' && (
            <UpdateSheet
              version="v12.45.0"
              headline="하나의 물리로 움직이는 공 · 멈추지 않는 루즈볼과 살아 있는 수비 · 골키퍼 12동작 · 트래핑 · 걸음 · 턴 · 개인기 새 동작 35종"
              sections={[
                {
                  title: '하나의 물리로 움직이는 공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">모든 공이 같은 물리</strong>: 드리블 · 패스 · 크로스 · 슈팅 · 튕김이 모두 같은 물리(1/60초 단위)로 움직이고, 발이 닿는 순간의 힘으로만 방향이 바뀝니다. 화면의 공은 물리 위치 그대로 그려져 공이 순간이동하듯 튀는 장면이 사라졌습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">몸에 맞으면 튕겨 나감</strong>: 낮게 굴러온 공이 선수 몸에 닿으면 그 자리에서 튕겨 나갑니다. 개인기도 발이 공을 건드리는 박자에만 공을 밀어 줍니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '멈추지 않는 루즈볼 · 살아 있는 수비',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">골키퍼</strong>: 손이 닿는 루즈볼은 바로 잡고, 공격수가 바짝 붙어 있으면 그 자리에서 걷어냅니다. 박스 안의 느린 공에는 수비수보다 확실히 가깝거나 수비수가 등을 지고 있으면 먼저 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">튀는 공도 바로</strong>: 튀어 오른 공도 가슴 · 허벅지로 받아 내고, 양 팀에서 가장 가까운 1~2명이 공이 떨어질 자리로 곧바로 달려갑니다. 루즈볼 주변에서 서로 간격만 벌리며 멈춰 서는 장면도 없어졌습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">득점 장면에서도</strong>: 골로 이어지는 장면에서도 수비와 골키퍼가 압박하고 각을 좁힙니다. 기록된 스코어와 시간은 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '골키퍼 12동작',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">다듬은 동작</strong>: 준비 자세 · 10프레임 다이빙 · 스위핑 클리어가 더 또렷해졌습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">새 동작 9종</strong>: 좌우 스텝 · 낮은 공 걷어 올리기 · 가슴 높이 캐치 · 공중볼 잡기 · 펀칭 · 주저앉으며 막기 · 1대1 몸 펼치기 · 굴려 던지기 · 펀트킥.
                      </p>
                    </>
                  ),
                },
                {
                  title: '트래핑 · 걸음 · 턴 · 개인기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">첫 터치 6종</strong>: 안쪽으로 방향 바꾸기 · 바깥발로 치고 나가기 · 발바닥으로 멈추기 · 허벅지 · 공중볼 죽이기(드리블 84 이상) · 머리로 받아 내리기. 받기 · 가슴 트래핑도 8프레임이 되었습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">걸음 6종</strong>: 둘러보며 걷기 · 템포 조절 걸음 · 천천히 노리는 드리블 · 멈췄다 치고 나가기 · 디딤 후 꺾기 · 뒷걸음 추적. 달린 거리에 맞춰 보폭이 재생됩니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">턴 3종 · 개인기 6종</strong>: 훅 턴 · 발바닥 끌어 돌기 · 앞으로 띄워 돌기 · V 드래그 · 베르바토프 턴 · 맥기디 스핀 · 호날두 찹 · 스쿱 턴 · 슈팅 페인트 후 멈춤.
                      </p>
                      <p>
                        • <strong className="text-rose-300">패스 · 슈팅</strong>: 트리벨라 · 라보나(드리블 87 · 크로스 82 이상, 드물게) · 슬라이딩으로 살려 주는 패스 · 시저스 발리(10프레임) · 다이빙 헤더.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">능력치에 맞는 동작</strong>: 화려한 기술은 드리블 85 이상의 기술자 스타일 선수가 쓰고, 드리블 75 미만 선수는 발바닥 멈춤 · 발바닥 턴 · 기본 패스로 침착하게 처리합니다. 전체 74종 590프레임이며, 새 동작은 처음 쓰일 때만 그려져 킥오프는 그대로 빠릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '절제된 이펙트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">동작에 맞춘 작은 효과</strong>: 급정거 먼지 · 속도선 · 잔디 튐 · 감아 차기 궤적 · 회전 호 · 페인트 순간 섬광 · 발리와 헤더 임팩트(화면만 0.036초 멈춤) · 펀칭 별폭발 · 장갑 스파크 · 공중볼 잡기 반짝임. 4배속은 가볍게 유지됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12440' && (
            <UpdateSheet
              version="v12.44.0"
              headline="22명이 함께 쓰는 전술 문법 · 점유·게겐프레싱·역습·측면·균형 다섯 가지 색깔 · 받기 전에 읽는 원터치 연계 · 새 동작 9종"
              sections={[
                {
                  title: '하나의 전술 문법',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">5레인 × 깊이 = 24구역</strong>: 양쪽 측면·하프스페이스·중앙 5개 레인을 깊이로 나눠 읽습니다. 같은 레인 같은 높이에 두 명이 서지 않고, 대각선으로 엇갈려 패스 각을 만듭니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">빈 공간 채우기</strong>: 비어 있는 레인은 가장 가까운 선수가 채우며, IQ가 높을수록 더 과감하게 들어갑니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">세 가지 우위</strong>: 압박받는 동료 곁에 세 번째 선수가 붙어 3대2를 만들고(수적), 반대편 에이스는 넓게 남아 1대1을 노리며(질적), 공 뒤에는 늘 3~4명이 남아 역습에 대비합니다(위치).
                      </p>
                    </>
                  ),
                },
                {
                  title: '다섯 가지 전술 색깔',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">점유</strong>: 수비형 미드필더가 센터백 사이로 내려오고(라 볼피아나) 반대편 풀백이 안으로 좁혀 5레인을 채웁니다. 잃으면 2.2초 동안 좁게 되찾으러 갑니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">게겐프레싱 · 역습</strong>: 게겐프레싱은 가장 높은 라인에서 3초 동안 2~3명이 몰아붙이고, 되찾으면 바로 세로로 찌릅니다. 역습은 촘촘한 블록에 공격수 1~2명을 하프라인 근처에 남겨 4.5초 안에 끝냅니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">측면 · 균형</strong>: 측면 전술은 터치라인까지 넓게 서고 세 명이 측면 자리를 돌아가며 바꾸며, 이른 크로스와 컷백을 노립니다. 균형 전술은 상대가 높게 누르면 탈압박, 깊게 내려앉으면 공략 모드로 기어를 바꿉니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '받기 전에 읽는 원터치 연계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">미리 보기</strong>: 공이 오는 동안 받는 선수가 주변을 살피고, 한 번에 처리하는 편이 더 낫다고 판단하면 원터치로 2~4번 이어 갑니다. IQ · 패스 · 시너지 · 조직력이 높을수록 자주 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">기술 8가지</strong>: 원터치 · 백힐 · 플릭 · 흘리기(공을 건드리지 않고 뒤 동료에게 흘려 수비를 속임) · 헤더로 떨궈주기 · 발리 · 칩샷 · 다이빙 마무리. 모든 터치는 오프사이드 판정을 그대로 따릅니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">하이라이트에도</strong>: 조직력 72 이상이거나 선수들의 IQ가 높으면 골 장면도 그 팀 색깔의 연계로 그려집니다. 기록된 스코어는 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '새 동작 9종',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">연계 동작 6종</strong>: 백힐 · 플릭 · 흘리기 · 칩샷 · 다이빙 마무리 · 헤더 떨궈주기가 64×64 도트로 새로 그려졌습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">질주 4종</strong>: 기본 질주에 공을 길게 치고 달리기 · 드리블 질주 · 추격 질주가 더해져, 상황에 맞는 질주가 보폭에 맞춰 재생됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12430' && (
            <UpdateSheet
              version="v12.43.0"
              headline="📈 성장 기록 탭 · 상대 선수별 역할 미리보기 · 한 박자 차분해진 육성 속도 · 역할과 조직력이 단단해진 상대 감독"
              sections={[
                {
                  title: '📈 성장 기록',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">스쿼드 [성장 기록] 탭</strong>: 선수 전술·훈련장·아카데미 옆에 새 탭이 생겼습니다. 상단에 누적 스탯 성장 · 해금 스타일 · 포텐 각성 수를 보여 주고, 새 기록이 생기면 탭에 작은 숫자가 붙습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">4가지 보기</strong>: 전체(최신순 타임라인) · 능력치 성장(초기 → 현재 OVR, 스탯 칩, 시즌 n/3 · 통산 n/6) · 스타일 해금(해금 카드와 3관문 진행) · 포텐 각성(원래 → 각성 OVR, ⚡꿈틀 · 집중 육성 진행).
                      </p>
                      <p>
                        • <strong className="text-white">선수 상세에도</strong>: 선수 상세 창의 [성장 기록]에서 그 선수의 OVR 변화와 기록 전체를 볼 수 있습니다. 이전 세이브도 각성·역할 성장·유스 기록에서 자동으로 복원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상대 선수별 역할',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">매치 프리뷰 새 탭</strong>: 선수 전술 · 대면 매치업에서 [상대 선수별 역할]을 누르면 상대 감독이 경기에 실제로 쓰는 역할(GK 포함 최대 3개)과 중심축을 선수별로 보여 줍니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">카운터 한눈에</strong>: 이미 막고 있으면 초록 ✓, 비어 있으면 주의와 추천 카운터가 나오고, [카운터 설정]을 누르면 추천 선수의 역할 선택 창이 바로 열립니다. 1대1 블라인드 경기에서는 숨겨집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '차분해진 육성 속도',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">약 15~22% 느리게</strong>: 모든 선수의 기준 속도가 함께 느려지고 성골 유스 +30% 가속은 그대로입니다. 집중 육성 3박자는 일반 약 26~33경기 · 성골 유스 약 20~26경기, 2박자는 약 56~76경기 · 40~55경기가 걸립니다. 역할 스탯 +1은 진척 5.5마다, 스타일 해금은 11경기 · 품질 13.5(유망주 11.25)가 필요합니다.
                      </p>
                      <p>
                        • <strong className="text-white">유스 실전 성장</strong>: 6.5 EXP마다 OVR +1, 시즌 최대 +4 그대로입니다. 스토리 공명 속도와 각성 확률·OVR 보상은 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '한층 단단한 상대',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">역할과 조직력</strong>: 상대 감독의 선수 역할 효과가 감독 OVR에 따라 0.10~0.24로 커졌고, 상위권 팀일수록 조직력 보정이 조금 더 붙습니다. 하프타임 수정도 더 자주, 더 크게 합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">20시즌 측정</strong>: 같은 조건 60시즌 평균으로 OVR 90 팀은 1.8위 → 2.2위, 85 팀은 5.1위 → 5.6위, 79 팀은 13.9위 → 14.3위로 한 걸음씩 밀렸습니다.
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
