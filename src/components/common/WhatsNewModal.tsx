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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.23.0 ~ v12.27.0';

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

type WhatsNewTabId = 'v12270' | 'v12260' | 'v12250' | 'v12240' | 'v12230';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12270', label: '2D 액션·타격감·몸싸움 경합 대수술', badge: '12.27.0' },
  { id: 'v12260', label: '2D 도트 중계 & TV 줌인 카메라', badge: '12.26.0' },
  { id: 'v12250', label: '5대 리그 고유 외형 1,775명 완성', badge: '12.25.0' },
  { id: 'v12240', label: '전 선수 고유 외형 & 926명 1차 큐레이션', badge: '12.24.0' },
  { id: 'v12230', label: '전 구단 2,380명 실제 나이·스탯 전수 교정', badge: '12.23.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12270');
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
          {activeTab === 'v12270' && (
            <UpdateSheet
              version="v12.27.0"
              isLatest
              headline="2D 도트 중계 액션 · 타격감 · 몸싸움 경합 · TV 줌인 프레이밍 & 3단계 단독 돌파 대수술"
              sections={[
                {
                  title: '데스크톱 9:3 넓어진 무대 · 진짜 TV 줌인 · 12×12 회전 픽셀 공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">9:3 와이드 피치 무대 & TV 줌인(`1x 2.35`)</strong>: 양 페널티박스가 동시에 잡히지 않도록 캔버스 종횡비 보정 줌인을 적용하고, 우측 하단 반투명 전술 레이더와 3D 골대 그물/득점 백색 섬광·4코너 플래그를 배치했습니다.
                      </p>
                      <p>
                        • <strong className="text-white">12×12 4프레임 회전 축구공 & 1.18× 선수 · 역할 배지</strong>: ~1.42배 확대된 클래식 오각형 축구공·분리 그림자·착지 먼지와 에이스 <code className="text-amber-300">★</code> 브리딩 링·역할 마이크로 배지를 추가했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전력질주 run · 실시간 어깨 경합 · 히트스톱/실루엣 잔상 & 3단계 단독 돌파',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">상체 15° 전방 경사 스프린트 & 0.22~0.38초 어깨 경합</strong>: 걷는 포즈를 킥백 전력질주로 전면 재설계하고, 수비 근접 시 스파크가 튀는 실시간 몸싸움 경합 후 돌파 가속 또는 슬라이딩 태클로 갈립니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">고속 슈팅 · 1x 히트스톱 · 스프라이트 실루엣 잔상 & 단독 돌파 개편</strong>: 실제 탄속 슈팅과 1x 렌더 전용 히트스톱·구질별 코멧 궤적·12슬롯 실루엣 잔상을 구현하고, <code className="text-emerald-300">solo_dribble</code> 지그재그를 제거해 중원 연계→정면 경합→개인기 돌파→컷인 슛으로 완성했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12260' && (
            <UpdateSheet
              version="v12.26.0"
              headline="2D 도트 축구 시뮬레이션 풀 업그레이드 (전술 연계 · 8개인기 · 8+1 2.5D 슈팅 · Look-Ahead TV 중계 카메라 & 듀얼 뷰 레이더)"
              sections={[
                {
                  title: 'TV 중계 줌인 카메라 · 1클릭 듀얼 뷰 · 하단 22인 레이더 (Phase C)',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">[🎨 도트 중계 ↔ ⚪ 전술 바둑알]</strong> 1클릭 무중단 전환, <strong className="text-white">Look-Ahead 공 추적 카메라</strong>(<code className="text-sky-300">640×416</code> 등방성 픽셀·경계 클램핑·텔레포트 스냅·<code className="text-amber-300">trauma²</code> 셰이크), Y-Sorting 도트 렌더링, 시그니처 콜아웃 배지, 하단 22인 전술 레이더를 탑재했습니다.
                      </p>
                      <p>
                        • <code className="text-sky-300">2x / 4x</code> 고속 중계에서는 스프라이트 프레임 상한(12Hz/10Hz)과 먼지·잔상·비네트·셰이크를 자동 간소화해 눈 피로를 줄여줍니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '실축 전술 연계 · 8개인기 · 8+1 2.5D 슈팅 & 9포즈 도트 스프라이트 (Phase A·B)',
                  body: (
                    <>
                      <p>
                        • 14스타일×12역할×5전술 IP/OOP 행동 매트릭스·8종 1v1 개인기·8+1종 2.5D 마그누스/너클 슈팅·7종 패스 연계(<code className="text-emerald-300">론도</code>/<code className="text-amber-300">라 파우사</code>/<code className="text-sky-300">삼자 연계</code>) 및 22인 충돌 분리를 구현했습니다.
                      </p>
                      <p>
                        • 1,775명+ 고유 외형을 계승한 <strong className="text-white">36×40 9포즈 15프레임 도트 스프라이트</strong>(<code className="text-emerald-300">540×80</code> 프리베이킹)와 48슬롯 FX 풀을 라이브 교체 안전 캐시로 연동했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12250' && (
            <UpdateSheet
              version="v12.25.0"
              headline="전 선수 고유 외형 2차 확장 (분데스 · 세리에 · 리그1 849명 → 총 1,775명) & 신장 경계값 교정"
              sections={[
                {
                  title: '분데스리가 · 세리에A · 리그1 849명 추가 & 5대 리그 1,775명 완성',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">분데스리가(270) · 세리에A(332) · 리그1(247)</strong> 56개 구단 <strong className="text-white">849명</strong>의 실물 기반 외형을 추가해, 1차(EPL·라리가·UCL·레전드) 포함 <strong className="text-amber-300">총 1,775명</strong>(5대 리그 OVR 78+ 100%)을 완성했습니다.
                      </p>
                      <p>
                        • <code className="text-emerald-300">activePlayers.json</code> DB 기준 6개 파일 중복·고아 0건·리그 100% 일치 검증을 완료했으며 미등록 유스·로테이션은 결정적 폴백을 유지합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '1차 신장 경계값 3건 정밀 교정 & 치비 즉시 반영',
                  body: (
                    <>
                      <p>
                        • <strong className="text-white">라민 야말</strong>(<code className="text-emerald-300">S→M</code> · 180cm), <strong className="text-white">루니 바르다지</strong>(<code className="text-amber-300">M→S</code> · 173cm), <strong className="text-white">아유브 부아디</strong>(<code className="text-sky-300">M→L</code> · 186cm) 신장 구분을 실제 프로필에 맞춰 교정했습니다.
                      </p>
                      <p>
                        • 5대 리그 대표 스타와 클럽하우스·20초 드릴·매치데이 터널 치비 높이가 즉시 정합화되었습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12240' && (
            <UpdateSheet
              version="v12.24.0"
              headline="전 선수 고유 외형 시스템 (신장 S/M/L · 피부 · 헤어 14종 · 눈매 5종) & 1차 926명 실물 큐레이션"
              sections={[
                {
                  title: '5종 고유 외형 코어 & 1차 EPL · 라리가 · UCL · 레전드 926명 큐레이션',
                  body: (
                    <>
                      <p>
                        • 신장(<strong className="text-emerald-300">S/M/L</strong>)·6단계 피부·<strong className="text-white">14종 헤어</strong>·8종 머리색·5종 눈매 코어 및 <strong className="text-sky-300">EPL(370) · 라리가(279) · UCL 16구단(176) · 레전드 전원(101)</strong> 총 <strong className="text-amber-300">926명</strong> 실물 외형을 구축했습니다.
                      </p>
                      <p>
                        • 기존 <code className="text-sky-300">activePlayers.json</code>은 100% 보존하며, 미등록·유스 선수는 국적·포지션·ID 해시로 항상 동일한 외형이 생성됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '클럽하우스 · 야외 드릴 · 매치데이 터널 치비 & 대화창 초상화 즉시 반영',
                  body: (
                    <>
                      <p>
                        • 발밑 접지점(<code className="text-emerald-300">footY</code>) 고정 + 정수 픽셀 스냅으로 <strong className="text-white">홀란·판 다이크(L)</strong>와 <strong className="text-amber-300">페드리·미토마(S)</strong>, 14종 4방향 헤어·5종 눈매가 도트 흐림 없이 뚜렷이 구분됩니다.
                      </p>
                      <p>
                        • 캠퍼스·20초 드릴·라커룸/터널·유스 스카우트 데스크·대화창 도트 초상화 전체에 동일 외형이 적용됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12230' && (
            <UpdateSheet
              version="v12.23.0"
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
