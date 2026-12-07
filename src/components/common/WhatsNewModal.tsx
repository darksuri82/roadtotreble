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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.21.0 ~ v12.23.0';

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

type WhatsNewTabId = 'v12230' | 'v12222' | 'v12221' | 'v12220' | 'v12210';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12230', label: '전 구단 2,380명 실제 나이·스탯 전수 교정', badge: '12.23.0' },
  { id: 'v12222', label: '결승 트로피 48×48 대형화 & 가림 해소', badge: '12.22.2' },
  { id: 'v12221', label: '고급 라커룸·터널 비주얼 & 스페이스바 대화 확인', badge: '12.22.1' },
  { id: 'v12220', label: '모바일 2.2배 추적 · 드릴 자력/대형패드 · UCL & 터널 RPG', badge: '12.22.0' },
  { id: 'v12210', label: '클럽하우스 야외 20초 미니 드릴 · 3R 절제 보상', badge: '12.21.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12230');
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
          {activeTab === 'v12230' && (
            <UpdateSheet
              version="v12.23.0"
              isLatest
              headline="5대 리그 96개 구단 + UCL 16개 구단(2,380명) 전 구단 선수 프로필·실제 나이·세부능력치 전수 교정"
              sections={[
                {
                  title: '2026-12 실제 만 나이 1,934명 전수 교정 & 잠재력·베테랑 피지컬 정렬',
                  body: (
                    <>
                      <p>
                        • 마리오 괴체(<strong className="text-emerald-300">34세</strong>), 니코 오라일리(<strong className="text-emerald-300">21세</strong>), 맷 오라일리(<strong className="text-emerald-300">26세</strong>), 조슈아 킹(<strong className="text-emerald-300">19세</strong>), 에딘 제코(<strong className="text-amber-300">40세</strong>), 올리비에 지루(<strong className="text-amber-300">40세</strong>) 등 <strong className="text-white">전 구단·UCL 1,934명</strong>의 만 나이를 2026년 12월 실제 생년월일로 교정했습니다(폴백 0명).
                      </p>
                      <p>
                        • <strong className="text-sky-300">28세+ 잠재력 상한 === OVR</strong> 원칙을 100% 정렬하고, <strong className="text-white">32세+ 필드 베테랑</strong>의 <code className="text-amber-300">phy</code>·<code className="text-amber-300">stamina</code>를 88 미만으로 현실화했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'OVR·포지션·플레이스타일·세부능력치 1:1 정합화 & 영구 회귀 테스트',
                  body: (
                    <>
                      <p>
                        • OVR(<strong className="text-white">19건</strong>)·포지션(<strong className="text-white">20건</strong>)·플레이스타일(<strong className="text-white">31건</strong>)·세부능력치(<strong className="text-emerald-300">225건</strong>, UCL 176명 포함)를 실제 역할에 맞게 교정하고 <code className="text-sky-300">attributeOverrides.ts</code>와 1:1 동기화했습니다(5대 리그 평균 OVR 분포 ±0.015 보존).
                      </p>
                      <p>
                        • <code className="text-emerald-300">playerDbProfileIntegrity.test.ts</code> 신설로 전 선수 나이·잠재력·가중 OVR(±2)·포지션 금기/스탯 충돌 0건을 영구 검증합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12222' && (
            <UpdateSheet
              version="v12.22.2"
              headline="결승 스타디움 터널 48×48 대형 챔피언 트로피 단상 리뉴얼 & 라벨 겹침 해소"
              sections={[
                {
                  title: '3×3(48×48) 대형 포디움 & 대회별 챔피언 트로피',
                  body: (
                    <>
                      <p>
                        • 결승 터널 중앙의 우승 트로피 단상을 <strong className="text-amber-300">3×3(48×48) 2단 대리석·황동 포디움</strong>으로 대폭 확대하고, UCL(<strong className="text-sky-300">실버 빅이어</strong>)과 자국 컵·리그(<strong className="text-amber-300">황금 왕관 컵</strong>)를 구분해 광택 스윕·별빛 스파클로 웅장하게 렌더링합니다.
                      </p>
                      <p>
                        • 단상 전면 벨벳 띠와 트로피 리본에 <strong className="text-white">양 결승 팀의 구단 컬러</strong>를 함께 담고 전용 황금 스포트라이트를 비춥니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '라벨 배지 무가림 배치 & 96px 트로피 쇼케이스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">[🏆 결승 챔피언 트로피]</strong> 배지가 트로피 본체를 가리지 않도록 단상 상단 바깥으로 정확히 분리했고, 3×3 단상 어디를 클릭해도 바로 다가갑니다.
                      </p>
                      <p>
                        • 트로피 앞에서 <strong className="text-white">Space/클릭</strong> 시 <strong className="text-amber-300">96px 대형 도트 트로피 쇼케이스</strong>가 열립니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12221' && (
            <UpdateSheet
              version="v12.22.1"
              headline="구단 컬러 맞춤형 고급 매치데이 라커룸·터널 비주얼 대개편 & 스페이스바 대화 확인·넘기기"
              sections={[
                {
                  title: '유럽 명문 구단 스타일 라커룸 · 스타디움 터널 리디자인',
                  body: (
                    <>
                      <p>
                        • 다크 슬레이트 벽면과 <strong className="text-emerald-300">팀 컬러 LED 코브 · 천장/피치 스포트라이트</strong>, <strong className="text-white">듀얼 5베이 오픈 라커(10칸) · 4×2 작전판 · 3×2 앰비라이트 전술 TV · 킷 트렁크</strong>로 현장감을 극대화했습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">구단 엠블럼 중앙 카펫</strong>과 방향 셰브론 라이트가 흐르는 <strong className="text-amber-300">홈·원정·결승 터널 러너 및 프레스 미디어 월</strong>을 적용했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '스페이스바(Space) 대화 확인·넘기기 & 한글 IME 지원',
                  body: (
                    <>
                      <p>
                        • 대화창과 트로피 단상 팝업이 열리면 보행을 멈추고 <strong className="text-emerald-300">Space · Enter · E</strong>(한글 입력 상태 포함)로 바로 확인·넘기기를 지원합니다.
                      </p>
                      <p>
                        • 상호작용 거리를 넓히고 캔버스 우측 하단에 <strong className="text-white">근접 대화 프롬프트 &amp; Space 키캡 안내</strong>를 추가했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12220' && (
            <UpdateSheet
              version="v12.22.0"
              headline="모바일 2.2배 추적 카메라 · 야외 드릴 자력/대형 조이스틱 · UCL 클럽하우스 & 매치데이 터널 RPG"
              sections={[
                {
                  title: '모바일 2.2배 확대 추적 카메라 & 야외 드릴 자력·스마트 보정',
                  body: (
                    <>
                      <p>
                        • 모바일에서 <strong className="text-emerald-300">320×240 2.2배 확대 추적 &amp; 풀블리드 뷰</strong>(<code>[확대/전체]</code> 전환)로 캐릭터·말풍선을 시원하게 확대했습니다.
                      </p>
                      <p>
                        • 야외 드릴에 <strong className="text-white">34px 공 자력 포획 · 20px 발밑 부착 드리블 · 광각 패스/골대 조준 보정</strong> 및 <strong className="text-amber-300">152px 플로팅 조이스틱 + 96px 점등 킥 버튼</strong>을 탑재했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: 'UCL 클럽하우스 탭 & Phase 3 매치데이 대기실/터널 RPG',
                  body: (
                    <>
                      <p>
                        • 챔스(UCL)에도 <strong className="text-sky-300">클럽하우스 탭과 통합 라운드 3R 쿨다운</strong>이 이어지며, 전술실 프리매치 4택 승부수를 제거해 2D 터치라인 지휘에 집중합니다.
                      </p>
                      <p>
                        • <strong className="text-white">홈·원정·결승 3테마 대기실·스타디움 터널</strong>에서 선발·상대 감독을 만나 2D 피치로 입장하거나(입장 모드 선택), <strong className="text-emerald-200">[바로 2D 킥오프]</strong>로 즉시 시작합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12210' && (
            <UpdateSheet
              version="v12.21.0"
              headline="클럽하우스 야외 훈련장 20초 미니 드릴 (원터치 론도 패스 · 타깃 크로스 & 피니시) & 3라운드 절제 보상"
              sections={[
                {
                  title: '28×36 치비 2.5D 야외 20초 아케이드 드릴 2종',
                  body: (
                    <>
                      <p>
                        • 야외 훈련장 <strong className="text-emerald-300">코치 콘</strong>에서 실제 우리 팀 선수와 함께 <strong className="text-white">원터치 론도 패스</strong>(0.55초 원터치 퍼펙트 +50 · 최대 2.5x)와 <strong className="text-amber-300">타깃 크로스 &amp; 피니시</strong>(구석 골드 타깃 +200 · 골망 출렁임)를 바로 즐길 수 있습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">25ms 히트스톱 · 스파크 · 날씨/야간전 동기화 · 도트 효과음 5종</strong>과 PC 키보드·<strong className="text-white">360px 모바일 원형 조이스틱 &amp; 큰 킥 버튼</strong>을 완비했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '무제한 자유 연습 & 3라운드 쿨다운 절제 보상',
                  body: (
                    <>
                      <p>
                        • 연습 플레이와 최고 기록 갱신은 무제한 자유이며, 시즌 보상은 <strong className="text-emerald-300">B등급 이상 · 3라운드마다 1회</strong>만 적용됩니다(<strong className="text-white">C등급은 쿨다운 미소모</strong>로 즉시 재도전 가능).
                      </p>
                      <p>
                        • OVR·능력치·포텐 한계치는 일절 건드리지 않고 <strong className="text-amber-300">역할 호흡(+4~8%) · 집중 육성(+3~5%) · 연전 피로 완화 · S등급 팀 사기 +1</strong>만 절제 지급합니다.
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
