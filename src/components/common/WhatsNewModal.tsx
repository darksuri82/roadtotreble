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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.6.0 ~ v12.7.0';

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

type WhatsNewTabId = 'v1270' | 'v1263' | 'v1262' | 'v1261' | 'v1260';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1270', label: '성골 유대 백금선 · 유스 75~80 · ? 가이드', badge: '12.7.0' },
  { id: 'v1263', label: '시장 4탭 스크롤 · 벤치 프리뷰 · FA 커스텀 UI', badge: '12.6.3' },
  { id: 'v1262', label: '유스 중복/시너지/기간 교정 · FA 밸런스', badge: '12.6.2' },
  { id: 'v1261', label: '배당 대칭 밸런싱 · UCL 자국 성적 개편', badge: '12.6.1' },
  { id: 'v1260', label: '배당 타임머신 · UCL/발롱도르 · 중간결산', badge: '12.6.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1270');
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
          {activeTab === 'v1270' && (
            <UpdateSheet
              version="v12.7.0"
              isLatest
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

          {activeTab === 'v1262' && (
            <UpdateSheet
              version="v12.6.2"
              headline="유스 이름 중복 0건 & 18개국 확장 · 국적/구단 시너지 교정 · 성장 기간 격리 · FA 80중반 남발 원천 차단"
              sections={[
                {
                  title: '유스 이름 중복 0건 & 18개국 풀 확장',
                  body: (
                    <>
                      <p>
                        • 유럽·남미·아시아 <strong className="text-emerald-300">18개국 4,000+ 조합</strong>으로 이름 풀을 대폭 확장해 3시즌 왕조를 반복해도 신선한 유망주가 등장합니다.
                      </p>
                      <p>
                        • 세이브 전 시즌 누적 레지스트리(<strong className="text-slate-100">usedYouthNames</strong>)와 96개 구단·실존 선수 전체 대조로 동명이인 0건을 강제합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '유스 국적·구단·스타일 시너지 전수 교정',
                  body: (
                    <>
                      <p>
                        • 잉글랜드(<strong className="text-sky-300">GB</strong>) 국적 코드 및 구단명 불일치를 실존 선수와 100% 통일해 국기 아이콘과 국적·구단·스타일 시너지가 정상 작동합니다.
                      </p>
                      <p>
                        • 기존 세이브의 구버전 유스도 로드 및 콜업 시 자동으로 <strong className="text-slate-100">현행 시너지 규격</strong>으로 보정됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '유스 성장 기록 시즌/구간 오염 차단',
                  body: (
                    <>
                      <p>
                        • 모든 성장 로그에 <strong className="text-emerald-300">시즌·구간(전반기/후반기/오프시즌)</strong> 스탬프를 강제해 지난 시즌·오프시즌 성장이 다음 시즌 중간결산에 재노출되지 않습니다.
                      </p>
                      <p>
                        • 새 시즌 개막 시 직전 성장 델타와 기준 OVR을 초기화해 결산·아카데미 화면 기간을 100% 분리합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '겨울·상시 FA 80중반 남발 원천 차단',
                  body: (
                    <>
                      <p>
                        • 일반 FA <strong className="text-slate-100">OVR 72~79(€2~8M)</strong> · 32세+ 노장 최대 2명 <strong className="text-sky-300">OVR 80~81(€6~12M)</strong> · <strong className="text-emerald-300">€0 비상 슬롯은 OVR 72~76</strong>만 허용합니다.
                      </p>
                      <p>
                        • 겨울 `FA 풀`의 무조건 €0 우회를 폐지하고 단일 FA 엔진과 연동했으며, OVR 82+는 <strong className="text-rose-300">라커룸 불화(최대 1명 · €16~26M)</strong>와 <strong className="text-amber-300">최근 방출(시장가 35~45%)</strong>만 허용합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1261' && (
            <UpdateSheet
              version="v12.6.1"
              headline="실시간 배당 엔진 완전 대칭 밸런싱 · 0R 현실 분산 · 챔스(UCL) 우승 배당 자국 리그 성적 기반 전면 개편"
              sections={[
                {
                  title: '우리 구단 vs 타 구단 100% 대칭 평가',
                  body: (
                    <>
                      <p>
                        • 우리 구단에만 케미·감독 궁합·전술 보정이 합산되던 OVR 비대칭을 완전 제거해 모든 구단이 동일한 <strong className="text-emerald-300">베스트 11 기준 OVR</strong>로 공정 평가됩니다.
                      </p>
                      <p>
                        • 동일한 스쿼드·성적이라면 우리 구단과 타 구단의 우승 확률과 배당률이 <strong className="text-slate-100">소수점까지 100% 동일</strong>하게 산출됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '현실적 0R 배당 분산 & 초반 과잉 반응 억제',
                  body: (
                    <>
                      <p>
                        • 개막 전(0R) 1순위 우승 후보가 <strong className="text-emerald-300">약 2.50배 ~ 4.20배(22%~36%)</strong>, 경쟁팀 4.50배~10.00배 수준으로 팽팽하게 형성됩니다.
                      </p>
                      <p>
                        • <strong className="text-slate-100">진행률 기반 블렌딩</strong>으로 1~10R 연승만으로 배당이 1.3배대로 급락하지 않고 후반부 실제 승점 격차가 결정적으로 반영됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'UCL 우승 배당 — 자국 5대 리그 성적 기반 개편',
                  body: (
                    <>
                      <p>
                        • 34R(18팀)과 38R(20팀)을 <strong className="text-sky-300">경기당 승점(PPG) · 경기당 득실(GD/G) · 순위 티어</strong>로 공정 정규화해 MD0를 <strong className="text-slate-100">자국 성적 60% + 전력 40%</strong>로 산출합니다.
                      </p>
                      <p>
                        • MD1~MD8에서는 UCL 성적 비중이 <strong className="text-emerald-300">15% → 55%</strong>로 자연 상승하고, 토너먼트에서는 <strong className="text-sky-300">대진 상대 난이도</strong>까지 반영합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '배당 카드 자국 성적 근거 표시 & 하위 호환',
                  body: (
                    <>
                      <p>
                        • UCL 배당 카드에 <strong className="text-sky-300">EPL 1위 · PPG 2.39 · +53</strong> 형식의 자국 리그 성적 요약이 표시되어 우승 후보 선정 근거를 한눈에 확인할 수 있습니다.
                      </p>
                      <p>
                        • 기존 세이브에 자국 성적 스냅샷이 없더라도 크래시 없이 안전 폴백으로 동작합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1260' && (
            <UpdateSheet
              version="v12.6.0"
              headline="실전 피드백 패치 B — 배당 과거 시점 타임머신 · 결산 배당 그래프 · UCL/발롱도르 배당 · 전반기 중간결산 4탭 풀 리뉴얼"
              sections={[
                {
                  title: '배당 그래프: 과거 라운드 클릭 시 당시 실제 기록 타임머신',
                  body: (
                    <>
                      <p>
                        • 매 라운드 스냅샷에 <strong className="text-emerald-300">당시 순위·승/무/패·승점·득실</strong> 및 <strong className="text-amber-300">출전·득점·도움·평점</strong>을 함께 영구 저장합니다.
                      </p>
                      <p>
                        • 그래프 포인트 클릭·슬라이더로 <strong className="text-slate-100">과거 라운드(예: 16R)를 고정</strong>하면 아래 배당 카드 전체가 정확히 그 시점 기록과 직전 라운드 대비 등락으로 전환됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '리그 최종 결산 [배당 추이] 탭 신설 (0R → 38R/34R)',
                  body: (
                    <>
                      <p>
                        • 시즌 종료 후 <strong className="text-slate-100">SeasonSummary</strong>에 <strong className="text-emerald-300">[배당 추이]</strong> 탭을 추가해 개막부터 최종전까지 우승·MVP 배당 역전 서사를 라운드별로 복기할 수 있습니다.
                      </p>
                      <p>
                        • 38R/34R 풀 시즌 X축 눈금을 모바일·PC 모두 겹침 없이 자동 최적화했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '챔스(UCL) 우승 배당 & 발롱도르 예측 배당 신설',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">UCL 우승 배당</strong>(리그 페이즈 MD1~8 → 토너먼트 → 결승, 탈락 팀 0%·탈락 표기)과 <strong className="text-amber-300">발롱도르 예측 배당</strong>(리그+컵+UCL 통합 스탯+생존 가중치)을 매 라운드 누적합니다.
                      </p>
                      <p>
                        • UCL 대시보드 상단 <strong className="text-sky-200">[UCL · 발롱도르 배당]</strong> 버튼과 최종 결산·발롱도르 화면에서 바로 복기할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전반기 중간결산 4탭 브로드캐스트 스페셜 리뉴얼',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">탭 1 총평·리포트</strong>(S~D 등급·홈/원정·최근 5경기·구단주 기대치·팀 4관왕 미니 어워드 &amp; 유스 도트 초상화) · <strong className="text-emerald-300">탭 2 배당 타임라인</strong>(개막 대비 변화 배너 + 풀사이즈 그래프).
                      </p>
                      <p>
                        • <strong className="text-sky-300">탭 3 리그 판도·화제</strong>(우승/TOP 4/강등권·개인 타이틀 TOP 3·화제 스토리 3선) · <strong className="text-slate-100">탭 4 겨울 시장 프리뷰</strong>(포지션 진단 + 바겐세일/거액 오퍼/불화 FA 브리핑).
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
