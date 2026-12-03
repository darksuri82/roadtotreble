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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v11.8.3 ~ v12.1.0';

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

type WhatsNewTabId = 'v1210' | 'v1200' | 'v1185' | 'v1184' | 'v1183';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1210', label: '성골 유스 · 상시 FA 시장', badge: '12.1.0' },
  { id: 'v1200', label: '현금 이적 · 95구단 탐색', badge: '12.0.0' },
  { id: 'v1185', label: '슬라이드 · 스와이프 · UX', badge: '11.8.5' },
  { id: 'v1184', label: '도트 +23종 · 전 14종 통일', badge: '11.8.4' },
  { id: 'v1183', label: '각성 · 훈련장 마감', badge: '11.8.3' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1210');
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
          {activeTab === 'v1210' && (
            <UpdateSheet
              version="v12.1.0"
              isLatest
              headline="대형 개편 2단계 — 성골 유스 아카데미(개막 3명 · 3대 특전 · 급부상) & 실존 선수 상시 FA 시장"
              sections={[
                {
                  title: '개막 유스 3명 · 상시 €0 콜업 · 3대 특전',
                  body: (
                    <>
                      <p>
                        • 시즌 1 개막 시 17~19세 OVR 70~75 성골 유스 3명(공격·미드·수비 균형)이 입단하며, <strong className="text-slate-100">시즌 중 언제든 €0으로 콜업</strong>할 수 있습니다(교체 방출 선수는 즉시 FA 시장 이동).
                      </p>
                      <p>
                        • 성골 유스는 <strong className="text-emerald-300">적응기 0 · 훈련 가속 +30% · 유지비/재계약 면제</strong> 3대 특전을 받습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '1군 폭풍 성장 & 잔류 유스 희박한 초신성 급부상',
                  body: (
                    <>
                      <p>
                        • 1군 콜업 유스는 오프시즌마다 주전·훈련 <strong className="text-emerald-300">+5~+8 OVR</strong>, 로테이션 +3~+5, 벤치 +2~+3 폭풍 성장을 기록합니다.
                      </p>
                      <p>
                        • 미콜업 잔류 유스도 19R/오프시즌마다 자체 성장하며, 희박한 확률로 <strong className="text-amber-300">유스 리그 폭주(+3~+4) · 역대급 폭발(+4~+6)</strong>이 발동합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '유스 아카데미 전용 스카우트 보드 UI',
                  body: (
                    <>
                      <p>
                        • 스쿼드 우측 <strong className="text-slate-100">아카데미 탭</strong>에 누적 성장 델타(`73→77 ▲+4`), 초신성 골드 하이라이트, 핵심 4스탯 미니 바와 성장 리포트를 깔끔하게 배치했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실존 선수 상시 FA 시장 & [최근 방출] 연동',
                  body: (
                    <>
                      <p>
                        • 미할당 실존 선수 6~8명(GK 1명+ · <strong className="text-emerald-300">비상 €0 자원</strong> 보장 · 5~6R 로테이션)을 대시보드/스쿼드 <strong className="text-slate-100">[FA 영입]</strong>으로 상시 영입(시즌 최대 2명 · FFP 2단계 허용)합니다.
                      </p>
                      <p>
                        • 우리 팀에서 방출된 선수는 <strong className="text-amber-200">[최근 방출]</strong> 배지와 함께 FA 시장 최상단에 즉시 노출됩니다(중복 0%).
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1200' && (
            <UpdateSheet
              version="v12.0.0"
              headline="대형 개편 1단계 — 현금 중심 이적시장 · 드래프트 잔액 이월 · 겨울 1회 집중(95구단) · 전역 선수 무결성"
              sections={[
                {
                  title: '현금 영입·매각 분리 & 14~18인 유동 게이트',
                  body: (
                    <>
                      <p>
                        • 1:1 트레이드를 폐지하고 <strong className="text-slate-100">현금 영입(Buy)과 현금 매각(Sell)</strong>을 완전 분리했습니다(겨울·오프시즌 여름 공통).
                      </p>
                      <p>
                        • 시장 중 <strong className="text-slate-100">14~18명 유동</strong>을 허용하며, 15명 이하 예산 부족 시 <strong className="text-emerald-300">€0 긴급 자유계약(FA) 영입</strong>이 자동 활성화됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '드래프트 잔액 100% 이월 · 겨울 1회 집중',
                  body: (
                    <>
                      <p>
                        • 드래프트 규칙·예산은 그대로 유지되며, 잔여 예산은 <strong className="text-emerald-300">개막 지원금 €20M + 100% 이월</strong>로 합산됩니다.
                      </p>
                      <p>
                        • 시즌 중 시장을 <strong className="text-slate-100">겨울 1회(19R/17R)</strong>로 통합하고 <strong className="text-sky-300">UCL 특별 시장을 삭제</strong>해 곧바로 본선에 진입합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '겨울 4대 특집 & 5대 리그 95구단 탐색',
                  body: (
                    <>
                      <p>
                        • <strong className="text-slate-100">탭 1 특집</strong>: 바겐세일(20~30% 할인), 6개월 단기 임대(최대 2명·임대 배지), 약점 포지션 스카우트 추천.
                      </p>
                      <p>
                        • <strong className="text-slate-100">탭 2~3</strong>: 5대 리그 95구단 전수 탐색(OVR 84+ 라이벌 하이재킹)과 빅클럽 깜짝 거액 오퍼(+25~40%)·즉시 매각·FA 방출.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전역 선수 중복 0% & 방출→FA 파이프라인',
                  body: (
                    <>
                      <p>
                        • 방출·재계약 결렬 선수는 삭제되지 않고 <strong className="text-slate-100">자유계약(FA) 풀</strong>에 등록되며, 5대 리그 전 구단이 16인 규격을 유지합니다.
                      </p>
                      <p>
                        • 임대 선수는 오프시즌 자동 복귀하고 유일 GK는 보호되며, 구버전 세이브와 100% 호환됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1185' && (
            <UpdateSheet
              version="v11.8.5"
              headline="모바일 슬라이드 · 탭 스와이프 · 화살표 키 · 애니메이션 다이어트 · UX 고도화"
              sections={[
                {
                  title: '포메이션 · 감독 특성 모바일 슬라이드',
                  body: (
                    <>
                      <p>
                        • 모바일 포메이션 선택을 <strong className="text-slate-100">2×2 3페이지 슬라이드</strong> + 하단 강점/약점 요약 바로, 감독 특성을 <strong className="text-slate-100">2×3 슬라이드</strong>(필터 시 1p 리셋)로 개편했습니다.
                      </p>
                      <p>
                        • 설정·리그 선택 모바일 하단 진행 버튼을 <strong className="text-slate-100">고정 바</strong>로 정돈했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전 화면 스와이프 · PC ←/→ · ESC 보강',
                  body: (
                    <>
                      <p>
                        • 뉴스·커뮤, 가이드북, 전술 도감, 명예의 전당, 업데이트 안내, 결산, 스쿼드/훈련장, 전술실, 에필로그·스토리 인트로에 <strong className="text-slate-100">좌/우 스와이프 + PC ←/→ 키</strong>를 통일 적용했습니다.
                      </p>
                      <p>
                        • 세로 스크롤·피치 드래그·가로 대진표 충돌을 차단하고 주요 팝업 <strong className="text-slate-100">ESC 닫기</strong>를 보강했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '일상 팝업 애니메이션 다이어트',
                  body: (
                    <>
                      <p>
                        • 선수·경기 상세, 구단 스쿼드, 이적시장, 뉴스, 가이드, 매각 등 자주 여는 팝업의 튕김 모션을 없애고 <strong className="text-slate-100">90ms 순수 페이드</strong>로 즉각 반응하게 정리했습니다.
                      </p>
                      <p>
                        • 각성·꿈틀·우승·에필로그·시즌 브릿지 등 <strong className="text-slate-100">클라이맥스 연출만 선별 유지</strong>했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'UCL 특별 이적시장 수동 진입 전환',
                  body: (
                    <>
                      <p>
                        • 리그 종료 결산과 UCL 진입 직후 이적시장이 자동으로 덮어 뜨지 않도록 차단했습니다.
                      </p>
                      <p>
                        • UCL 대시보드 상단에서 대진표를 먼저 확인한 뒤 <strong className="text-slate-100">[특별 이적시장 열기]</strong> 또는 <strong className="text-slate-100">[건너뛰고 UCL 시작]</strong>을 직접 선택할 수 있습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1184' && (
            <UpdateSheet
              version="v11.8.4"
              headline="도트 일러스트 +23종 대폭 확충 · 전 14종 고밀도 규격 통일 · 타이틀 한 줄 로고 재정비"
              sections={[
                {
                  title: '뉴스 · 이벤트 · 에필로그 도트 +23종',
                  body: (
                    <>
                      <p>
                        • 뉴스 <strong className="text-slate-100">15 → 24종(+9)</strong>, 기자회견·라커룸·경영 <strong className="text-slate-100">22 → 30종(+8)</strong>, 3시즌 왕조 에필로그 <strong className="text-slate-100">12 → 18종(+6)</strong>으로 상황별 전용 장면을 대폭 확충했습니다.
                      </p>
                      <p>
                        • 더비 격돌·해트트릭·GK 슈퍼세이브·야간 기자실·침묵 라커룸·추가시간 극장골·명예의 벽 등 모든 신작 씬이 실제 경기/기록과 1:1 연동됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '프로젝트 전 도트(14종) 1px 고밀도 통일',
                  body: (
                    <>
                      <p>
                        • 구버전 저밀도 160px 씬·진열장·FFP 청문실·승부차기·트로피·스토리 7구장·시즌 브릿지를 전부 <strong className="text-slate-100">1px crispEdges 정수 격자 + Bayer 디더링</strong>으로 승격했습니다.
                      </p>
                      <p>
                        • 도트 위 겹치던 글자/배지를 깔끔한 HTML 캡션 바로 분리하고, 어두운/밝은 구단 컬러 대비 1px 윤곽선 가드를 전수 적용했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '타이틀 ROAD TO TREBLE 한 줄 재정비',
                  body: (
                    <>
                      <p>
                        • 복잡한 2단 장식을 덜어내고 <strong className="text-slate-100">ROAD TO</strong>와 <strong className="text-amber-200">샴페인 골드 TREBLE</strong>(골드 언더라인 포인트)을 간결한 한 줄 구도로 정돈했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '코어 밸런스 · 세이브 100% 보존',
                  body: (
                    <>
                      <p>
                        • 경기 엔진·성장·경제 수식과 기존 세이브 데이터는 변경 없이 100% 호환됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1183' && (
            <UpdateSheet
              version="v11.8.3"
              headline="타이틀 로고 · 꿈틀/각성 모달 대격상 · 도트 훈련장 디오라마 · 실무 팝업 정돈"
              sections={[
                {
                  title: '타이틀 ROAD TO TREBLE 로고 고도화',
                  body: (
                    <>
                      <p>
                        • 상단 <strong className="text-slate-100">실버 메탈릭 ROAD TO</strong>와 하단 <strong className="text-amber-200">샴페인 골드 TREBLE</strong> 2단 엠블럼 락업, 정교한 입체 음영과 3트레블 픽셀 다이아몬드 디바이더를 적용했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '꿈틀 · 각성 모달 대격상 & 3단계 연결 트랙',
                  body: (
                    <>
                      <p>
                        • 포텐 각성은 <strong className="text-rose-300">깊은 크림슨-로즈 화염</strong> 톤(버튼·게이지 포함)으로, 잠재력 꿈틀은 <strong className="text-cyan-200">딥 인디고-바이올렛 × 시안 프리즘</strong> 톤으로 전면 통일했습니다.
                      </p>
                      <p>
                        • 3개 사각 박스를 폐지하고 <strong className="text-slate-100">훈련 축적 — 잠재력 꿈틀 — 각성 폭발</strong> 단일 수평 에너지 연결 트랙으로 개편했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '도트 훈련장 1px 디오라마 강화',
                  body: (
                    <>
                      <p>
                        • Bayer 디더링 하늘·구단 클럽하우스와 깃발·3D 미니 골대·프리킥 마네킹·공 바구니·전술보드 위에 <strong className="text-slate-100">커스텀 도트 감독</strong>과 역동적 훈련 선수를 직접 배치했습니다.
                      </p>
                      <p>
                        • <strong className="text-cyan-200">⚡꿈틀</strong> 시 바이올렛-시안 오라·스파크, 0명 시 고요한 저녁 훈련장 분위기와 1px 대비 윤곽선 가드를 지원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실무·거래 팝업 헤더 정돈',
                  body: (
                    <>
                      <p>
                        • 오프시즌 <strong className="text-slate-100">현금 매각(도착한 현금 러브콜)</strong> 팝업 헤더의 겹치던 배경 도트를 제거하고 깔끔한 다크 네이비 브로드캐스트 헤더로 정돈했습니다.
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
