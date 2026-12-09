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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.38.1 ~ v12.42.0';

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

type WhatsNewTabId = 'v12420' | 'v12410' | 'v12400' | 'v12390' | 'v12381';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12420', label: '오프사이드·VAR·여유 있는 세트피스·앞발 드리블·능동형 GK·넓은 경기장', badge: '12.42.0' },
  { id: 'v12410', label: '감독 옆모습·스킨헤드·GK 역할·역할 상성·역할 가이드', badge: '12.41.0' },
  { id: 'v12400', label: '미소 짓는 감독·줌 카메라 2배 밀도·IQ 능력치·관계형 연계', badge: '12.40.0' },
  { id: 'v12390', label: '내 팀 식별·첫 터치 드리블·남녀 감독·진짜 세트피스·팀 블록', badge: '12.39.0' },
  { id: 'v12381', label: '더 큰 동작·프레임 맞춤 이펙트·렉 개선', badge: '12.38.1' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12420');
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
          {activeTab === 'v12420' && (
            <UpdateSheet
              version="v12.42.0"
              isLatest
              headline="FIFA 오프사이드 규칙과 VAR 판독 · 22명이 읽는 라인 · 여유 있는 세트피스 · 앞발 드리블과 볼 터치 모션 4종 · 능동형 골키퍼 · 1600×780 경기장"
              sections={[
                {
                  title: '오프사이드 · VAR · 간접 프리킥',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">FIFA 규칙 11</strong>: 골키퍼 포함 뒤에서 두 번째 수비수 · 공 · 하프라인 중 골문에 가까운 선이 라인입니다. 패스 순간의 위치로 판정하고, 스로인·골킥·코너킥·페널티킥은 오프사이드가 없습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">간접 프리킥</strong>: 오프사이드는 반칙 지점에서 수비 팀의 간접 프리킥으로 다시 시작합니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">VAR 판독</strong>: 결승 지역의 아슬아슬한 판정은 1.8~2.2초 동안 진홍·하늘색 판독 라인과 함께 <strong className="text-white">VAR CHECK</strong> 배너로 확인합니다. 기록의 VAR 취소 골은 <strong className="text-white">NO GOAL</strong>로 끝납니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '라인 읽기 · 세트피스 · 드리블',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">22명이 라인을 읽는다</strong>: 공격수는 라인 바로 안쪽에서 기다렸다 패스와 함께 출발합니다. IQ가 낮거나 급한 역습 러너는 가끔 일찍 나가 깃발에 걸립니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">여유 있는 세트피스</strong>: 휘슬 → 준비 → 킥이 차례로 흐릅니다(코너킥 1.55초 · 프리킥 1.50초 · 골킥 1.05~1.35초 · 스로인 0.95초). 빠른 재개는 그대로 빠릅니다.
                      </p>
                      <p>
                        • <strong className="text-violet-200">앞발 드리블</strong>: 공이 선수 뒤에 떠 있지 않고 진행 방향 앞발 앞에 붙습니다. 드리블 컷 · 솔 롤 턴 · 가슴 트래핑 · GK 스위핑 클리어 모션이 추가됐습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '능동형 골키퍼 · 넓은 경기장 · 간격',
                  body: (
                    <>
                      <p>
                        • <strong className="text-cyan-200">능동형 골키퍼</strong>: 뒷공간으로 굴러오는 공을 먼저 걷어내고, 골문 앞 크로스를 잡고, 1대1에서 각을 좁히며 나옵니다. 기록된 골·선방 연출 중에도 공을 따라 움직입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">1600×780 경기장</strong>: 경기장이 넓어졌고 화면 속 선수 크기는 그대로입니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">볼 주변 간격</strong>: 동료는 거리를 벌려 패스 길을 열고 수비는 블록을 지켜, 공 주변에 우르르 몰리는 장면이 절반 아래로 줄었습니다. 역압박 시간은 전술마다 다릅니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12410' && (
            <UpdateSheet
              version="v12.41.0"
              headline="둥근 뒤통수의 감독 옆모습 · 스킨헤드 · 가짜 구단 시너지 수정 · GK 개별 역할 2종 · 역할 상성과 상대 감독의 역할 운용 · 📖 역할·상성 가이드"
              sections={[
                {
                  title: '감독 옆모습 · 스킨헤드 · 구단 시너지',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">16비트 옆모습</strong>: 작은 코끝, 안으로 들어간 입술, 둥근 턱과 둥근 뒤통수로 다시 그렸고 옆모습 눈은 하나만 또렷하게 보입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">스킨헤드 (삭발)</strong>: 남성 감독 헤어에 옆머리가 남는 대머리와 별도로 완전 삭발을 추가했습니다(남성 10종).
                      </p>
                      <p>
                        • <strong className="text-emerald-300">가짜 구단 시너지 수정</strong>: 성골 유스는 백금선(성골 유대)으로만, 영입생은 실제 같은 구단 출신끼리만 구단 시너지가 이어집니다. 시너지 보너스는 IQ에도 함께 붙습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'GK 역할 · 역할 상성 · 상대 감독',
                  body: (
                    <>
                      <p>
                        • <strong className="text-violet-200">GK 개별 역할</strong>: <strong className="text-cyan-200">스위퍼 키퍼</strong>(KIC·POS·IQ)는 박스 앞까지 올라와 뒷공간을 쓸고, <strong className="text-indigo-200">라인 샷스토퍼</strong>(REF·DIV·HAN)는 골라인에서 선방합니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">역할 상성 18쌍</strong>: 상대 감독도 선발에 개별 역할과 중심축을 씁니다. 커버링 CB ▶ 배후 침투 ST, 홀딩 앵커 ▶ 프리롤 10번처럼 상성으로 맞서면 경기 후 <strong className="text-white">전술 승부처</strong>에 남습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">명장의 견제</strong>: 같은 중심축을 4경기 연속 쓰면 OVR 82+ 감독이 동선을 읽고(효과 −35~65%), OVR 83+ 감독은 중심축을 전담 마크합니다. 대신 2옵션 공격수에게 기회가 열립니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2D 역할 움직임 · 역할·상성 가이드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">14종 역할의 2D 움직임</strong>: 레지스타의 대각 전환, 빌드업 CB의 전진 드리블, 인사이드 FW의 컷인 감아차기, 앵커의 Zone 14 그림자 마크, 스위퍼 키퍼의 박스 앞 쓸기를 양 팀 모두 2D 경기에서 볼 수 있습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">📖 역할·상성 가이드</strong>: 선수 중심 전술과 역할 배정 창 상단 버튼으로 역할 도감(전체/GK/DF/MF/FW), 상대 유형별 카운터, 중심축·성장 단계 카드를 바로 엽니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12400' && (
            <UpdateSheet
              version="v12.40.0"
              headline="미소 짓는 감독 · 따라가는 줌 카메라와 2배 밀도 클럽하우스 · 고밀도 타이틀 배너 · 8번째 능력치 IQ(판단·침착) · 동료와 빈 공간을 읽는 연계"
              sections={[
                {
                  title: '미소 짓는 감독 · 2배 밀도 클럽하우스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">따뜻한 미소</strong>: 남녀 감독의 기본 표정이 입꼬리가 올라간 미소로 바뀌었습니다. 여성 감독은 아치형 눈매·캐치라이트·복숭앗빛 볼터치, 남성 감독은 따뜻한 눈빛으로 웃습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">줌 카메라 기본</strong>: PC(<code className="text-sky-300">360×192</code>)와 모바일(<code className="text-sky-300">320×240</code>) 모두 감독을 따라가는 줌 카메라로 시작하고, [🗺️ 전체 보기]로 전체 캠퍼스를 볼 수 있습니다. 캐릭터는 약 <code className="text-sky-300">1.19배</code> 크게 섭니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">2배 밀도 타일</strong>: 4개 구역의 바닥·벽·소품을 <code className="text-emerald-300">32×32</code> 타일로 다시 칠했고, 타이틀 배너도 같은 도트 밀도의 트레블 길 디오라마로 새로 그렸습니다. 지도와 이동 경로는 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '8번째 능력치 IQ (판단·침착)',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">8대 · 6대 레이더</strong>: 필드 선수는 정8각 레이더와 <code className="text-sky-300">4×2</code> 칸, 골키퍼는 정6각 레이더와 <code className="text-sky-300">3×2</code> 칸으로 보입니다. OVR은 전 DB에서 <code className="text-sky-300">±2</code> 안으로 유지되고 기존 저장도 그대로 열립니다.
                      </p>
                      <p>
                        • <strong className="text-white">나이와 천재</strong>: IQ는 나이가 들수록 오르지만, 야말·쿠바르시·페드리 같은 조숙한 천재는 예외입니다. 로드리·모드리치·부스케츠·피를로 같은 축구 도사는 <code className="text-amber-300">90~98</code>이며, 유스에서도 드물게 축구 도사가 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">성장 · 각성</strong>: 31세 이후 몸이 떨어져도 IQ는 유지되거나 오르고, 판단형 역할과 각성에서도 IQ가 함께 자랍니다. 같은 OVR이라면 IQ가 높은 선발진이 아주 조금 더 많은 기회를 만듭니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '동료와 빈 공간을 읽는 연계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">공격</strong>: 공 가진 동료가 압박받으면 가까운 선수가 패스길이 열리는 각으로 다가와 숨통을 틔우고, 다른 선수는 마커를 끌고 반대로 벌립니다. 드리블러가 1:1이면 주변 동료가 비켜 줍니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">수비</strong>: 압박하러 나간 동료의 빈자리를 옆 선수가 메우고, Zone 14·하프스페이스·먼 포스트를 막으며, 엇갈려 뛰는 공격수의 마크를 넘겨받습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">IQ가 빠를수록</strong>: IQ가 높을수록 더 빨리, 더 정확하게 움직이고 낮을수록 반 박자 늦습니다. 같은 경기는 <code className="text-sky-300">1x·2x·4x</code>에서 같은 결과로 이어집니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12390' && (
            <UpdateSheet
              version="v12.39.0"
              headline="내 팀이 한눈에 · 공 가진 선수 강조 · 받는 순간의 첫 터치와 2박자 드리블 · 64px 남녀 감독 · 진짜 세트피스 · 간격을 지키는 팀 블록"
              sections={[
                {
                  title: '내 팀 식별 · 공 가진 선수 강조',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">밝은 링과 작은 ▼</strong>: 내 팀 11명은 <code className="text-sky-300">1.2px</code> 어두운 테두리 위 <code className="text-sky-300">2.8px</code> 밝은 링과 진한 오라, 머리 위 <code className="text-sky-300">5×3</code> ▼로 어떤 잔디에서도 먼저 보입니다. 하늘색 유니폼이면 금빛-흰색으로 바뀌고, 상대 링은 투명도 <code className="text-sky-300">0.175</code>로 물러납니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">공 가진 선수</strong>: 양 팀 모두 링 <code className="text-amber-300">1.48배</code> 맥박 링과 방향 화살표가 붙습니다. 내 팀은 금색 ▼, 상대는 흰색-장밋빛 ▼이고 이름표 왼쪽에는 <code className="text-amber-300">3px</code> 팀 색 막대가 붙습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '받는 순간의 첫 터치 · 2박자 드리블',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">첫 터치</strong>: 패스가 발 가까이 오면 6프레임 받는 동작으로 공 속도의 <code className="text-sky-300">88~94%</code>를 죽이고 몸 앞에 놓습니다. 받은 뒤 흘리는 공이 크게 줄었습니다.
                      </p>
                      <p>
                        • <strong className="text-white">발끝 드리블</strong>: 달리는 동안 두 걸음마다 한 번(<code className="text-sky-300">0.22~0.34초</code>) 발이 닿을 때만 공을 밀어 놓고, 반대로 돌 때는 끌어 돌립니다. 구르는 공 아래에는 잔디 그림자가 깔립니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '64×64 남녀 감독',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">새 감독 도트</strong>: 선수와 같은 <code className="text-sky-300">64×64</code> 도트로 어깨 넓은 정장 체형의 남성 감독과 허리선이 들어간 슬림한 여성 감독을 그렸습니다. 헤어·의상 각 <code className="text-sky-300">17</code>종, 표정 4종과 팔 동작을 가집니다.
                      </p>
                      <p>
                        • <strong className="text-white">아바타 · 터널</strong>: 아바타는 크기 <code className="text-sky-300">48</code> 이상에서 전신, 작으면 상반신으로 나옵니다. 터널의 상대 감독은 의상이 다양하지만 실제 감독들처럼 남성입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '진짜 세트피스 · 팀 블록 · 기대 가치 판단',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">세트피스</strong>: 코너킥은 4개 지역으로 뛰어드는 공격과 대인 4명·지역 5명·역습 대기 1명 수비가 맞서고, 약 <code className="text-amber-300">80%</code>는 감아 차는 크로스입니다. 프리킥은 직접(벽 3~4명)·크로스 대형(러너 4명)·빌드업 3단계로 나뉘고, 공격 진영 스로인은 앞으로 던집니다. 킥 직전 중계 와이프·준비 알약·<code className="text-amber-300">9.15m</code> 스프레이 아크가 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">팀 블록과 판단</strong>: 공 위치에 맞춰 수비 라인·미드필드 간격을 지키고 전술별 압박 시작선에서 압박합니다. 공을 가진 선수는 슈팅·드리블·돌파·패스를 성공 확률 × 다음 가치 − 실패 비용 하나의 기준으로 고르고, 축구 지능과 침착성이 판단의 정확도를 정합니다. 득점은 여전히 경기 기록만 바꿉니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12381' && (
            <UpdateSheet
              version="v12.38.1"
              headline="더 크고 시원한 동작 · 디딤·임팩트·착지 프레임에 맞춘 이펙트 · 킥오프와 대기실 렉 개선 · 부상 선수와 유스 초상화도 경기장 도트"
              sections={[
                {
                  title: '더 크고 시원한 동작',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">강슛</strong>: 백스윙 <code className="text-sky-300">-74°</code>·무릎 <code className="text-sky-300">122°</code>, 팔로스루 <code className="text-sky-300">+94°</code>로 v12.37보다 크게 휘두르고, 차고 나서 디딤발로 한 번 튀어 나갑니다.
                      </p>
                      <p>
                        • <strong className="text-white">점프 동작</strong>: 헤더는 활처럼 젖혔다 이마를 내리찍고, 발리는 몸을 눕혀 가위차기로, 세리머니는 무릎을 끌어올린 만세 점프로 바꿨습니다. 체공 프레임은 화면에서 한 번 더 떠오르고 발밑 링은 땅에 남아, 가장 높은 순간이 키의 <code className="text-amber-300">19~26%</code>(v12.37 <code className="text-amber-300">10~14%</code>)입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">수비 스텝·몸싸움·스로인</strong>: 다리와 팔을 더 넓게 벌리고, 수비 스텝은 교차할 때마다 통통 튑니다. 모든 동작의 가장 넓은 프레임이 v12.37보다 넓습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '프레임에 맞춘 동작 이펙트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">스프린트·킥</strong>: 발이 땅에 닿을 때 흙먼지, 전력 질주에는 옅은 스피드 라인이 붙습니다. 패스·강슛·발리는 디딤발 먼지 → 임팩트 킥 아크 → 팔로스루 바람 선 → 착지 먼지 순서로 나옵니다.
                      </p>
                      <p>
                        • <strong className="text-white">헤더·태클·다이빙</strong>: 헤더는 도약 링과 머리 높이의 충격파, 슬라이딩은 미끄러지는 내내 잔디가 튀고, 골키퍼 다이빙은 쭉 뻗는 순간의 바람 선과 착지 먼지, 몸싸움은 어깨가 닿는 순간 스파크가 한 번 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '렉 개선 · 부상 선수와 유스 초상화',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">렉 개선</strong>: 킥오프 직전 도트 준비가 약 <code className="text-sky-300">150ms</code>에서 <code className="text-sky-300">13~25ms</code>로, 대기실 진입 지연이 약 <code className="text-sky-300">250ms</code>에서 <code className="text-sky-300">75~95ms</code>로 줄었습니다. 한 프레임에 굽는 도트는 <code className="text-sky-300">4ms</code>까지이고 첫 화면은 검은 프레임 없이 바로 그립니다.
                      </p>
                      <p>
                        • <strong className="text-white">경기장 도트로 통일</strong>: 치료실에 누운 부상 선수와 유스 아카데미 초상화가 경기장과 같은 얼굴·헤어 도트로 나옵니다. 감독은 모습 그대로 앞모습 걸음만 다듬었습니다.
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
