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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.26.0 ~ v12.29.0';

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

type WhatsNewTabId = 'v12290' | 'v12281' | 'v12280' | 'v12270' | 'v12260';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12290', label: '44×52 등신대 도트·18동작·경기장 조명', badge: '12.29.0' },
  { id: 'v12281', label: '수비 시선·2.14:1 피치·루즈볼 핫픽스', badge: '12.28.1' },
  { id: 'v12280', label: '실축 지공·광각 TV·3박자 개인기', badge: '12.28.0' },
  { id: 'v12270', label: '2D 액션·타격감·몸싸움 경합 대수술', badge: '12.27.0' },
  { id: 'v12260', label: '2D 도트 중계 & TV 줌인 카메라', badge: '12.26.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12290');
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
          {activeTab === 'v12290' && (
            <UpdateSheet
              version="v12.29.0"
              isLatest
              headline="등신대 고퀄 픽셀 아트(44×52) · 18종 동작 전면 개별 애니메이션 · 실루엣 잔상 & 개인기 궤적 · 1280×624 경기장 멀티패스 조명"
              sections={[
                {
                  title: '44×52 등신대 픽셀 · 18종 45프레임 전용 애니메이션 & 14×14 회전 공',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">3.2~3.5등신 44×52 &amp; 4톤 휴시프트 명암</strong>: 42° 좌상단 광원 휴시프트와 관절이 꺾이는 팔/다리·GK 패딩 장갑으로 재설계하고 1,775명 외형(<code className="text-sky-300">S/M/L</code>·6피부·14헤어·5눈매)을 완비했습니다.
                      </p>
                      <p>
                        • <strong className="text-white">18종 전면 개별 45프레임(1980×104) · 실루엣 잔상 &amp; 개인기 궤적</strong>: 임시 공유 포즈를 제거해 조깅/전력질주/드리블/등지기 스캔/수비 조키/패스 요구/3단 슛/360° 스핀이 뚜렷이 구별되며, <code className="text-amber-300">14×14</code> 회전 축구공·통합 실루엣 잔상·<code className="text-sky-300">1x</code> 개인기 궤적 가이드를 적용했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '1280×624 경기장 멀티패스 조명 · Bayer 4×4 잔디 마모 & 2레이어 골대',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">Bayer 4×4 잔디 마모 &amp; 42° 방향성 그림자</strong>: 골문 앞/스팟/터치라인의 잔디 흙 마모, LED 보드·덕아웃·코너 플래그를 프리베이킹하고 접촉 AO + 42° 방향성 캐스트 그림자 + 공 높이 그림자를 통일 합성합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">2레이어 입체 골대 &amp; multiply/screen 조명탑</strong>: 뒷그물과 앞포스트 사이에 Y-Sorting 선수를 배치해 골문 안 가림을 자연스럽게 구현하고, 주간 햇빛/결승전 4코너 조명탑 파이프라인과 <code className="text-emerald-300">4x</code> 자동 경량화를 지원합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12281' && (
            <UpdateSheet
              version="v12.28.1"
              headline="수비 시선·백라인 콤팩트니스 · 2.14:1 TV 피치 비율 · 루즈볼·레지스타·중계 UI 통합 핫픽스"
              sections={[
                {
                  title: 'GK·수비수 실축 시선(Facing) & 백라인 콤팩트니스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">뒤돌아보기 버그 제거</strong>: 골키퍼는 항상 경기장 전방 반구를 주시하며, 수비 시(<code className="text-sky-300">postSpeed &lt; 0.145</code>) 및 정지 대기 선수 전원이 거리 제한 없이 공을 향해 시선·자세를 고정합니다.
                      </p>
                      <p>
                        • <strong className="text-white">공격/수비 분리 차등 & 4백·5백 동기화</strong>: 수비 분리 반경 축소(<code className="text-amber-300">0.056</code>)와 풀백 포함 백라인 동기화·볼 사이드 셔틀로 2줄 블록을 탄탄히 유지합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2.14:1 피치 확장 · 루즈볼 즉시 회수 · 레지스타 & UI 정비',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">1280×624 (2.14:1) FIFA 비례 피치</strong>: 16줄 잔디와 2.5D 타원 센터서클·아크 및 <code className="text-emerald-300">cover-fit</code> 광각 TV 구도로 중원 공간감이 크게 넓어졌습니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">루즈볼·레지스타·후반 점유율·중계 UI</strong>: 2.8초 유령 자석 패스를 삭제해 0.45초 경합 회수로 개선했고, 레지스타 CB 전방 전개 고정·후반 점유율 시딩·하단 중앙 슬림 레이더(공 근접 자동 페이드)·상단 스코어/배속 버튼 대비를 적용했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12280' && (
            <UpdateSheet
              version="v12.28.0"
              headline="실축 지공 전개 · 3층 지연 수비 · 11v11 광각 TV 카메라 & 3박자 개인기 안무 전면 개편"
              sections={[
                {
                  title: '공 순간이동 근절 · 960×624 광각 피치 & 3단 중계 카메라',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">공 순간이동·원거리 흡입 제거</strong>: 하이라이트 진입·패스·슈팅·루즈볼 회수 시 강제 스냅을 없애고 실제 압박 탈취와 비행 패스·직접 터치로 자연스럽게 이어집니다.
                      </p>
                      <p>
                        • <strong className="text-white">3단 카메라 (📺 광각 TV · 🎥 액션 줌 · ⚪ 전술 바둑알)</strong>: <code className="text-sky-300">960×624</code> 넓어진 11v11 피치에서 기본 <code className="text-emerald-300">광각 TV</code>로 빌드업 대형과 반대편 전환을 한눈에 조망하세요.
                      </p>
                    </>
                  ),
                },
                {
                  title: '개미떼 방지 3층 지연 수비 · 등지기 스캔 지공 & 3박자 개인기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">5레인 공간 배분 & Delay–Cover–Balance</strong>: 아군 분리 간격 확대와 원칙 1인 압박+대각선 커버+패스 길목 차단으로 전술 대형이 선명해집니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">등지고 스캔 U자 지공 & 0.56~0.76초 3박자 개인기</strong>: 막히면 몸으로 등져 <code className="text-emerald-300">0.45~0.85초</code> 스캔 후 빈 곳으로 순환하며, 1x 돌파 슬로우모션·역동작 스키드까지 18종 동작 계약으로 구현했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12270' && (
            <UpdateSheet
              version="v12.27.0"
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
