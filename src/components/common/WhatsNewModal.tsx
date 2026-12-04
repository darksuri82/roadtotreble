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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.3.0 ~ v12.6.1';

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

type WhatsNewTabId = 'v1261' | 'v1260' | 'v1250' | 'v1240' | 'v1230';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1261', label: '배당 대칭 밸런싱 · UCL 자국 성적 개편', badge: '12.6.1' },
  { id: 'v1260', label: '배당 타임머신 · UCL/발롱도르 · 중간결산', badge: '12.6.0' },
  { id: 'v1250', label: '피치 교정 · 스쿼드탭 · 유스/불화FA', badge: '12.5.0' },
  { id: 'v1240', label: '피치 프리뷰 · 배당 · 브리핑', badge: '12.4.0' },
  { id: 'v1230', label: '케미 프리뷰 · UCL/스토리 동기화', badge: '12.3.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1261');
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
          {activeTab === 'v1261' && (
            <UpdateSheet
              version="v12.6.1"
              isLatest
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

          {activeTab === 'v1250' && (
            <UpdateSheet
              version="v12.5.0"
              headline="실전 피드백 패치 A — 피치 프리뷰 교정 · [스쿼드·전술] 탭 & 오프시즌 매각 · 유스 실전 성장 · 빅클럽 불화 FA"
              sections={[
                {
                  title: '포메이션 프리뷰 3대 교정 (원본 기본 + 클릭 프리뷰)',
                  body: (
                    <>
                      <p>
                        • 프리뷰 시너지 연결선 굵기·간격을 본편 <strong className="text-slate-100">PitchBoard와 동일 규격</strong>으로 정돈했습니다.
                      </p>
                      <p>
                        • 기본으로 <strong className="text-sky-300">현재 내 원본 포메이션</strong>을 먼저 표시하고, 교체할 내 선수를 클릭하면 프리뷰가 열리며 <strong className="text-emerald-300">[원본 포메이션으로 돌아가기]</strong>로 즉시 복귀합니다. PC 모달 폭도 <strong className="text-slate-100">48:52</strong> 비율로 대폭 확장했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '당해 시장 되팔이 차단 · 겨울 마감 확인 · [스쿼드 · 전술] 탭',
                  body: (
                    <>
                      <p>
                        • 당해 이적시장·상시 FA에서 새로 영입한 선수의 즉시 현금 재매각을 차단(<strong className="text-amber-300">이번 시장 영입 · 재매각 불가</strong>)하되, 16명 정원용 €0 방출은 허용합니다.
                      </p>
                      <p>
                        • 겨울 마감 시 <strong className="text-slate-100">2차 확인 모달</strong>을 추가했고, 겨울/오프시즌 공통 4번째 탭 <strong className="text-violet-300">[스쿼드 · 전술]</strong>과 <strong className="text-emerald-300">오프시즌 여름 현금 매각 전면 개방</strong>을 지원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '성골 유스 감독 궁합 · 멀티 포지션 · 실전 출전 확정 성장',
                  body: (
                    <>
                      <p>
                        • 유스 생성 시 <strong className="text-amber-200">감독 궁합(~70%)</strong>과 <strong className="text-emerald-300">자연 멀티 포지션(~75%)</strong> 확률을 대폭 상향해 개막 3명부터 즉시 로테이션에 투입할 수 있습니다.
                      </p>
                      <p>
                        • 각성과 별개로 1군 경기 출전 경험치(선발 +1.0 · 교체 +0.6 · 맹활약 +0.4)가 <strong className="text-emerald-300">4.0 쌓일 때마다 즉시 OVR +1</strong>(시즌 최대 +5) 확정 성장합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상시 FA 빅클럽 주전 라커룸 불화 계약 해지 + 뉴스 사전 예고',
                  body: (
                    <>
                      <p>
                        • 시즌 중 전반기·후반기 각 1회, 타 5대 리그 빅클럽 주전(OVR 83~87)의 <strong className="text-rose-300">라커룸 불화 계약 해지</strong>가 2~3R 전 뉴스·커뮤에 예고된 뒤 상시 FA 최상단에 등장합니다.
                      </p>
                      <p>
                        • 이적료 <strong className="text-emerald-300">€0</strong> + 계약금 €14M~€24M · 초기 사기 -2 조건으로 4~5R 한정 영입 가능하며, 미영입 시 타 빅클럽이 채갑니다(전역 중복 0%).
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1240' && (
            <UpdateSheet
              version="v12.4.0"
              headline="포메이션 피치 시너지선 프리뷰 · 실시간 우승/MVP 배당 · 개막/중간점검 브리핑 & 이적 떡밥 뉴스 연동"
              sections={[
                {
                  title: '본편 PitchBoard 양식 피치 & 실시간 시너지 연결선 프리뷰',
                  body: (
                    <>
                      <p>
                        • 이적시장(탭1·탭2)과 상시 FA 시장 우측에서 <strong className="text-emerald-300">선발 11명 피치 + 벤치 5인 스트립</strong>과 신규(에메랄드/골드 실선)·유지·해제(붉은 점선) 시너지 연결선을 실시간 확인합니다.
                      </p>
                      <p>
                        • 피치·벤치 슬롯을 클릭해 가상 교체 대상을 즉시 바꿀 수 있으며, 전역 <strong className="text-slate-100">부동소수점 표시 오류</strong>(`+2.29999…`, `-0.0`)를 완전 근절했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실시간 라운드별 리그 우승 · MVP 배당 그래프',
                  body: (
                    <>
                      <p>
                        • 0R 개막부터 매 라운드 종료 시 승점·잔여 경기·폼·평점·공격포인트를 반영한 <strong className="text-amber-300">우승 배당 &amp; 리그 MVP 배당</strong>이 누적됩니다.
                      </p>
                      <p>
                        • 대시보드 <strong className="text-slate-100">[실시간 배당]</strong>과 중간점검에서 커스텀 SVG 추이 그래프(배당률/확률 토글 · 라운드 툴팁 · 스와이프/키 전환)를 확인하세요.
                      </p>
                    </>
                  ),
                },
                {
                  title: '드래프트 직후 3탭 개막 브리핑 & 전반기 중간점검',
                  body: (
                    <>
                      <p>
                        • 드래프트 완료 직후 최우선으로 열리는 <strong className="text-emerald-300">3탭 개막 브리핑</strong>에서 구단·이월 예산(`기본 €20M + 드래프트 이월`)·0R 배당과 <strong className="text-slate-100">신입 성골 유스 3명</strong>을 바로 확인합니다.
                      </p>
                      <p>
                        • 반환점(19R/17R) <strong className="text-sky-300">전반기 중간점검</strong>에서 S~D 성적표·배당 추이·아카데미 잔류 유스 급부상 리포트·겨울 이적 프리뷰를 한눈에 점검합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '사전 시드 이적시장 떡밥 뉴스 100% 일치 연동',
                  body: (
                    <>
                      <p>
                        • 겨울 개장 전(14~18R / 12~16R)과 시즌 막판(33~37R / 29~33R)에 실제 <strong className="text-amber-200">바겐세일 후보 &amp; 빅클럽 거액 오퍼 대상</strong>이 📰 뉴스·해축 커뮤에 사전 보도되며 실제 시장 매물과 100% 일치합니다.
                      </p>
                      <p>
                        • 아카데미 초신성 급부상·성골 1군 데뷔·6개월 임대·대형 현금 매각 보도와 가이드북/튜토리얼 전수 동기화를 마쳤습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1230' && (
            <UpdateSheet
              version="v12.3.0"
              headline="이적·FA 고정 App-Shell & 실시간 스쿼드·케미 프리뷰 · UCL/스토리 모드 전면 동기화"
              sections={[
                {
                  title: '이중 스크롤·지직거림 원천 제거 (고정 App-Shell)',
                  body: (
                    <>
                      <p>
                        • PC 모달 높이를 <strong className="text-slate-100">고정 App-Shell(`88dvh`)</strong>로 잠그고 상단 HUD·경고 배너·탭·필터 바를 완벽 고정해 예산과 탭이 밀리거나 잘리지 않습니다.
                      </p>
                      <p>
                        • 좌측 목록과 우측 인스펙터만 <strong className="text-emerald-300">독립 스크롤</strong>되도록 분리해 이중 스크롤바를 0개로 제거했고, 모바일은 단일 스크롤 + 바텀시트를 유지합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실시간 [내 스쿼드 · 케미 프리뷰]',
                  body: (
                    <>
                      <p>
                        • 우측 인스펙터를 <strong className="text-sky-300">[선수 분석 · 1:1 비교] ↔ [내 스쿼드 · 케미 프리뷰]</strong> 2모드로 전환하며 예상 선발 OVR·팀 케미·감독 궁합 변화를 즉시 확인합니다.
                      </p>
                      <p>
                        • 프리뷰 보드에서 교체할 선발·벤치 슬롯을 클릭하면 <strong className="text-emerald-300">새로 연결/상실되는 시너지</strong>를 영입 전에 실시간 시뮬레이션합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '스마트 퀵 필터 · 키보드 탐색 · 원클릭 이동',
                  body: (
                    <>
                      <p>
                        • 5대 리그 탐색·FA 시장에 <strong className="text-slate-100">[내 예산 내] · [★ 감독 궁합] · [케미 상승]</strong> 원클릭 토글과 행 내 <strong className="text-emerald-300">케미 +N</strong> 배지를 추가했습니다.
                      </p>
                      <p>
                        • PC <strong className="text-slate-100">↑/↓ 화살표 탐색</strong>, 1:1 비교 대상 드롭다운/칩 전환, 인원 경고 배너 <strong className="text-amber-300">[매각/방출 탭 이동 →]</strong> 퀵 버튼을 지원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'UCL 특별 시장 완전 삭제 & UCL·스토리 아카데미/FA 동기화',
                  body: (
                    <>
                      <p>
                        • UCL 특별 이적시장 잔재를 완전 삭제하고(구버전 세이브는 본선 안전 전환 유지) <strong className="text-sky-300">UCL 대시보드에도 [아카데미] 탭과 [FA 영입]</strong>을 100% 연동했습니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">스토리 모드 7종 시나리오</strong>에서도 개막 성골 유스 3명·상시 €0 콜업·상시 FA 시장을 중복 0건으로 동일하게 이용할 수 있습니다.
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
