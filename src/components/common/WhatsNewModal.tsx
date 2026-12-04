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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.6.3 ~ v12.9.1';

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

type WhatsNewTabId = 'v1291' | 'v1290' | 'v1280' | 'v1270' | 'v1263';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1291', label: '각성 3박자 균형 · 매각 스캔 · 스크롤 수정', badge: '12.9.1' },
  { id: 'v1290', label: '단일·왕조 역대 랭킹 TOP 30 신설', badge: '12.9.0' },
  { id: 'v1280', label: '이적시장 리얼리즘 · 협상/역제안 · 급매 · NFS', badge: '12.8.0' },
  { id: 'v1270', label: '성골 유대 백금선 · 유스 75~80 · ? 가이드', badge: '12.7.0' },
  { id: 'v1263', label: '시장 4탭 스크롤 · 벤치 프리뷰 · FA 커스텀 UI', badge: '12.6.3' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1291');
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
          {activeTab === 'v1291' && (
            <UpdateSheet
              version="v12.9.1"
              isLatest
              headline="각성 3박자 균형화 & 템포 미세 튜닝 · 매각 오퍼 타진 스캔 연출 복구 · 이적시장 데스크톱 스크롤 고정 수정"
              sections={[
                {
                  title: '각성 3박자(시너지 4선+ · OVR 84↓ · 감독 궁합) 체급 통일',
                  body: (
                    <>
                      <p>
                        • 시너지 2~3선 구간의 급락 절벽을 완화하고 <strong className="text-amber-300">감독 궁합 비중을 상향</strong>해 3가지 조건이 대등한 비중을 갖도록 보정했습니다.
                      </p>
                      <p>
                        • 3가지 중 <strong className="text-slate-100">어느 2가지만 맞아도 균형 있게</strong> 전조(100%) 개방 및 시즌 후반 각성(<strong className="text-sky-300">약 22~32경기</strong>)이 가능합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '각성 템포 소폭 감속 & 성골 유스 우위 보존',
                  body: (
                    <>
                      <p>
                        • 3박자 일반 선수의 10경기 미만 조기 각성을 막고 <strong className="text-emerald-300">약 13~18경기</strong> 구간에서 안정적으로 각성이 터지도록 조율했습니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-200">성골 유스 +30% 가속 우위</strong>는 그대로 유지되며(약 12~13경기), 1박자 이하는 95% 대기 · 장기 육성으로 구분됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '이적시장 매각 [오퍼 타진] 레이더 스캔 연출 복구',
                  body: (
                    <>
                      <p>
                        • 첫 <strong className="text-emerald-300">[오퍼 타진]</strong> 클릭 시 0→100% 스캔 로딩 바와 오퍼 카드 순차 등장 연출이 건너뛰어지던 문제를 수정했습니다.
                      </p>
                      <p>
                        • 이미 타진한 선수 재확인 시에는 기존처럼 즉시 결과를 확인할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '오프시즌 이적시장 데스크톱 스크롤 고정 버그 수정',
                  body: (
                    <>
                      <p>
                        • 데스크톱(`1024px+`)에서 보이지 않는 모바일 시트가 열리며 화면 스크롤이 잠기던 버그를 해결해 오프시즌 Step 4에서도 위아래 스크롤이 항상 자유롭습니다.
                      </p>
                      <p>
                        • 시스템 가이드북 · 훈련장 가이드 · 입문 튜토리얼도 최신 각성 3박자 규칙에 맞춰 동기화했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1290' && (
            <UpdateSheet
              version="v12.9.0"
              headline="단일 시즌 & 3시즌 왕조 역대 랭킹 TOP 30 신설 — 기존 일일·주간 랭킹 100% 유지 + 기존 기록 무손실 이관"
              sections={[
                {
                  title: '단일 시즌 역대 TOP 30 신설 (영구 누적)',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">글로벌 랭킹</strong> 탭에 주간 초기화와 무관하게 영구 보존되는 <strong className="text-slate-100">역대 TOP 30</strong> 탭을 추가했습니다.
                      </p>
                      <p>
                        • 기존 <strong className="text-sky-300">주간 TOP 10 · 오늘 TOP 20 · 지난 날짜 TOP 3</strong>는 그대로 유지되며, 역대 랭킹 팀도 스쿼드 열람 및 1대1 드림 매치 도전이 가능합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '3시즌 왕조 역대 TOP 30 신설',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">👑 왕조 랭킹</strong>에 기존 <strong className="text-sky-300">주간 왕조 TOP 30</strong>과 나란히 <strong className="text-amber-200">역대 왕조 TOP 30</strong> 탭을 신설했습니다.
                      </p>
                      <p>
                        • 3시즌 왕조 완주·수동 제출 시 주간 왕조 랭킹과 역대 왕조 랭킹에 동시 반영되며 두 순위를 함께 안내합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '기존 기록 무손실 이관 & 영구 격리 보존',
                  body: (
                    <>
                      <p>
                        • 전용 영구 테이블에 현재 등록된 단일·왕조 기록을 손실 없이 이관하며, 매주 월요일 00:00(KST) 주간 리셋 시에도 역대 기록은 절대 초기화되지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '드림 매치 배지 & 가이드북 동기화',
                  body: (
                    <>
                      <p>
                        • 역대 단일/왕조 랭킹 팀으로 1대1 드림 매치 도전 시 <strong className="text-amber-200">역대 TOP 30 · 역대 왕조 TOP 30</strong> 전용 배지를 표시하고 가이드·튜토리얼을 현행화했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1280' && (
            <UpdateSheet
              version="v12.8.0"
              headline="이적시장 리얼리즘 & 밸런스 고도화 — 현실적 매각 수요 · 구단 협상/역제안 · 인기 매물 하이재킹 · 유동 NFS"
              sections={[
                {
                  title: '실제 수요 기반 매각 & OVR 77+ 1회 할인 급매(-30%)',
                  body: (
                    <>
                      <p>
                        • 타 5대 리그 구단의 포지션 수요·재정력·순위 경쟁을 평가해 현실적인 <strong className="text-amber-300">관심 구단 없음(0건)</strong>이 발생합니다(시장당 선수별 1회 타진).
                      </p>
                      <p>
                        • 무응찰 시 <strong className="text-emerald-300">OVR 77 이상</strong> 선수는 딱 1회 <strong className="text-amber-200">[할인 급매 처분 (-30%)]</strong>로 빠르게 현금화할 수 있습니다(OVR 76↓는 잔류 또는 €0 FA 방출).
                      </p>
                    </>
                  ),
                },
                {
                  title: '구단 간 영입 협상 · 역제안(+8~20%) · 결렬',
                  body: (
                    <>
                      <p>
                        • 5대 리그 탐색 카드에 구단 태도(<strong className="text-emerald-300">협상 가능</strong> · <strong className="text-amber-300">까다로움</strong> · <strong className="text-rose-300">매우 완강</strong>)가 표시되며, 1~2클릭 인라인 제안으로 수락·역제안·결렬이 즉시 갈립니다.
                      </p>
                      <p>
                        • 바겐세일·6개월 임대·바이아웃·상시 FA·유스 콜업은 기존처럼 빠른 템포로 유지됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '인기 매물 하이재킹 강화 & 이중 바가지 원천 차단',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">역제안 수락 시 하이재킹 확률 0%</strong>를 강제해 이중 바가지를 원천 차단했습니다.
                      </p>
                      <p>
                        • 1차 수락·바겐세일 시 인기 매물(24세↓ 84+ · 86+ · 평점 7.3+ · 바겐세일)은 25~42% 확률로 라이벌 구단이 +8~15% 하이재킹을 걸어오며, 포기 시 속보 기사가 발행됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '프랜차이즈 핵심 유동 NFS (판매 불가) & [NFS 제외] 필터',
                  body: (
                    <>
                      <p>
                        • 각 구단 최상위 아이콘 1~2명에 상황별 <strong className="text-rose-300">🔒 NFS · 판매 불가</strong>가 적용됩니다(겨울 상위권 45~55% · 여름 20~30% · 부진 구단 5~10%).
                      </p>
                      <p>
                        • 탐색 필터 바에 <strong className="text-slate-100">[NFS 제외]</strong> 원클릭 토글을 추가했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1270' && (
            <UpdateSheet
              version="v12.7.0"
              headline="성골 유스 실전 기용 완성 — 플래티넘 백금선 '성골 유대' · 초기 OVR 75~80 & 스쿼드 국적 연동 · ? 유스 가이드"
              sections={[
                {
                  title: '신규 시너지 "성골 유대 (플래티넘 백금선)"',
                  body: (
                    <>
                      <p>
                        • 성골 유스가 ① <strong className="text-slate-100">아카데미 동기</strong> ② <strong className="text-amber-200">감독 철학(★) 동조</strong> ③ <strong className="text-sky-300">베테랑 멘토(29세+ &amp; OVR 86+)</strong> 중 1개 이상을 만족하는 옆 동료와 만나면 구단 시너지급 <strong className="text-white">백금색 실선</strong>이 연결됩니다.
                      </p>
                      <p>
                        • 초록 구단선과 중복 없이 단독 적용되며, 국적·스타일·엘리트 시너지와 정상 중첩됩니다(진행 중인 세이브 즉시 적용).
                      </p>
                    </>
                  ),
                },
                {
                  title: '유스 초기 OVR 75~80 현실화 & 스쿼드 국적 연동',
                  body: (
                    <>
                      <p>
                        • 매 기수 3명이 일반 2명 <strong className="text-slate-100">OVR 75~78</strong>(잠재 85~90) + 핵심 원석 1명 <strong className="text-emerald-300">OVR 78~80</strong>(잠재 88~92)으로 합류해 초반 로테이션 투입이 한결 수월해집니다.
                      </p>
                      <p>
                        • 개막·오프시즌 생성 시 현재 우리 스쿼드의 다수 국적을 우선 반영해 <strong className="text-sky-300">3명 중 1~2명</strong>이 보유 국적으로 생성됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '아카데미 `? 유스 가이드` 신설 (빠른 각성 안내 포함)',
                  body: (
                    <>
                      <p>
                        • 아카데미 탭 상단에 <strong className="text-slate-100">[스카우트 보드] ↔ [? 유스 가이드]</strong> 전환 탭을 신설했습니다.
                      </p>
                      <p>
                        • 무료 콜업 · 4대 특전 · 백금선 발동 조건 · 실전 확정 성장(`4.0 EXP → OVR +1`) &amp; <strong className="text-violet-300">훈련장 +30% 빠른 포텐 각성</strong> 조건을 4개 카드로 한눈에 확인할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '피치·이적시장 프리뷰·개막 브리핑 전수 통일',
                  body: (
                    <>
                      <p>
                        • 본편 <strong className="text-emerald-300">PitchBoard</strong>와 이적시장·FA 피치 프리뷰의 SVG 백금선·범례(<strong className="text-slate-100">● 성골</strong>)·툴팁을 완벽히 통일했습니다.
                      </p>
                      <p>
                        • 개막 브리핑 탭 2와 아카데미 배너 특전 바에도 성골 유대 및 빠른 각성 안내를 일관 반영했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1263' && (
            <UpdateSheet
              version="v12.6.3"
              headline="겨울·여름 이적시장 4탭 스크롤 완전 수정 · 우측 피치 벤치 상시 노출/방출·프리뷰 연동 · FA 커스텀 다크 방출 UI"
              sections={[
                {
                  title: '겨울·여름 이적시장 4탭 & FA 스크롤 트랩 전수 제거',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">탭 4 [스쿼드·전술]</strong> PC 스크롤 잠김과 <strong className="text-sky-300">탭 3 [매각·오퍼]</strong> 빈 영역 스크롤 멈춤을 단일 본문 스크롤(<strong className="text-slate-100">flex-1 min-h-0</strong>)로 전면 교정했습니다.
                      </p>
                      <p>
                        • 탭 1·2 및 FA 좌/우 독립 스크롤과 오프시즌 임베디드 스크롤 체이닝·하단 여백을 보강해 720px~1080px+ 전 해상도에서 쾌적하게 움직입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '벤치 5인 스트립 상시 노출 & 클릭 방출·선발 프리뷰 동시 연동',
                  body: (
                    <>
                      <p>
                        • 프리뷰를 켜도 <strong className="text-emerald-300">벤치 5인 스트립</strong>이 사라지지 않고 항상 표시되며, 방출 지정 벤치 칩은 로즈 테두리 + <strong className="text-rose-300">OUT</strong> 배지로 선명히 강조됩니다.
                      </p>
                      <p>
                        • 벤치 선수 클릭 즉시 방출 대상이 확정되는 동시에 상단 피치에 최적 동포지션 선발 투입 시너지·스탯 프리뷰가 표시되고, 재클릭이나 <strong className="text-slate-100">[원본 포메이션으로 돌아가기]</strong>로 바로 복귀합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상시 FA 커스텀 다크 방출 선택기 — 기본 드롭다운 퇴출',
                  body: (
                    <>
                      <p>
                        • 브라우저 기본 선택 창을 완전히 제거하고 <strong className="text-amber-300">다크 스포츠 방출 바 + 위로 열리는 그룹형 팝오버</strong>(벤치 추천 방출 / 선발 분리 · 성골 배지 · 유일 GK 잠금)로 교체했습니다.
                      </p>
                      <p>
                        • 벤치 방출(OUT)을 찍어둔 상태에서 피치 선발을 눌러 프리뷰를 옮겨도 기존 벤치 방출이 풀리지 않으며, 원클릭 <strong className="text-slate-100">[이 선수로 방출 변경]</strong>으로 안전하게 전환할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '코어 밸런스 · 전역 무결성 100% 보존',
                  body: (
                    <>
                      <p>
                        • 경기 엔진·이적 밸런스·유일 GK 보호·16명 정원 게이트·당해 시장 되팔이 차단·전역 중복 0% 무결성은 <strong className="text-emerald-300">100% 무변경</strong>으로 유지됩니다.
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
