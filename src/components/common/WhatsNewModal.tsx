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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.13.0 ~ v12.15.1';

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

type WhatsNewTabId = 'v12151' | 'v12150' | 'v12140' | 'v12131' | 'v12130';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12151', label: '유스 세대 천재(최대 95) · 각성 한계 돌파(포텐 제외)', badge: '12.15.1' },
  { id: 'v12150', label: '성골 유스 스카우트 리포트 · 빅매치 승부수 · 이달의 POTM', badge: '12.15.0' },
  { id: 'v12140', label: '3중 전술 공명 · 역할 호흡 · 역할 성장 & 스타일 해금', badge: '12.14.0' },
  { id: 'v12131', label: '하프타임·연장 라커룸 [선수 전술] 탭 추가', badge: '12.13.1' },
  { id: 'v12130', label: '선수 중심 전술 · 대면 매치업 · 2D 역할 시각화', badge: '12.13.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12151');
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
          {activeTab === 'v12151' && (
            <UpdateSheet
              version="v12.15.1"
              isLatest
              headline="성골 유스 세대 천재(최대 95 · 야말급) 확장 & 영구 각성 한계 돌파(포텐 한계치 제외)"
              sections={[
                {
                  title: '성골 유스 초신성 잠재력 88~95 세대 천재 피라미드',
                  body: (
                    <>
                      <p>
                        • 초신성(개막 기수 30% · 최대 1명) 내부 분포를 <strong className="text-amber-300">88~95</strong>로 확장했습니다(<strong className="text-white">88:32% · 89:26% · 90:18% · 91:10% · 92:6% · 93:4% · 94:2.5% · 95:1.5%</strong>).
                      </p>
                      <p>
                        • 야말급 <strong className="text-amber-200">92~95 극희귀 세대 천재</strong> 출현 시 스카우트 리포트에서 <strong className="text-white">★★★★★ 세대급 천재 원석</strong>으로 평가됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '영구 각성 = 진정한 한계 돌파 (포텐 한계치 제외)',
                  body: (
                    <>
                      <p>
                        • 영구 각성으로 오른 OVR(<strong className="text-rose-300">awakening</strong>)은 자연 잠재력 한계치(<strong className="text-white">potentialCap</strong>) 계산에서 완전히 제외됩니다.
                      </p>
                      <p>
                        • 각성 후에도 본래 잔여 잠재력만큼 <strong className="text-emerald-300">실전 경기 EXP · 왕조 오프시즌 · 역할 성장</strong>이 그대로 누적되어 본래 한계를 뚫고 최대 99까지 도약합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12150' && (
            <UpdateSheet
              version="v12.15.0"
              headline="시즌 중반 몰입도 강화 & 성골 유스 현실화: 비공개 잠재력 스카우트 리포트 · 빅매치 승부수 · 이달의 선수/감독"
              sections={[
                {
                  title: '성골 유스 3단계 현실 분포 (기수당 88+ 30% · 최대 1명)',
                  body: (
                    <>
                      <p>
                        • 일반 원석(<strong className="text-white">OVR 74~77</strong>) · 1군 유망주(<strong className="text-sky-300">76~78</strong>) · 희귀 초신성(<strong className="text-amber-300">77~80 · 개막 30% 최대 1명</strong>)으로 현실화했습니다.
                      </p>
                      <p>
                        • 오프시즌 보충은 잔류 초신성 보유 시 0%, 미보유 시 슬롯당 12%(최대 1명)로 제한되며 실전·오프시즌 성장 모두 잠재력 상한을 엄격히 지킵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '잠재력 비공개 & 3단계 실전 검증 스카우트 리포트',
                  body: (
                    <>
                      <p>
                        • 전 화면에서 실제 잠재력 숫자를 비공개 처리하고 <strong className="text-emerald-300">별점(2.5~5.0) · 추정 구간 · 신뢰도 · 스카우트 평</strong>으로 통일했습니다.
                      </p>
                      <p>
                        • 약 20% 착시(거품/흙 속의 진주)가 1군 출전 누적(<strong className="text-white">0~4G 낮음 → 5~11G 보통 → 12G+ 높음</strong>)에 따라 수렴하며 정점 도달 시 안내 배지로 전환됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '빅매치 스포트라이트 & 친정팀 복수전 + 1택 승부수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">친정팀 복수전</strong> · <strong className="text-amber-300">6포인트 매치</strong> · <strong className="text-emerald-300">무패 저지전</strong> · <strong className="text-sky-300">토너먼트 빅매치</strong>에서 전술실 상단 스포트라이트 배너가 열립니다.
                      </p>
                      <p>
                        • 팝업 없이 1클릭으로 <strong className="text-white">전반 강압박 · 에이스 대인 마크 · 실리 역습 · 기본 유지</strong> 중 트레이드오프 승부수를 선택합니다(1경기 자동 해제).
                      </p>
                    </>
                  ),
                },
                {
                  title: '매 6라운드 이달의 선수(POTM) · 감독(MOTM) & 핫스트릭',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-200">6·12·18·24·30·36R</strong>(18팀은 30R까지) 직전 6R 구간 기록만으로 공정 시상합니다.
                      </p>
                      <p>
                        • 유저 POTM 수상 시 3경기 한정 <strong className="text-amber-300">실효 OVR +1 핫스트릭(피치 골드 POTM 배지)</strong>, MOTM 수상 시 <strong className="text-emerald-300">팀 사기 +1</strong>이 적용됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12140' && (
            <UpdateSheet
              version="v12.14.0"
              headline="선수 중심 전술 심화: 3중 공명/불협화음 · 역할 호흡 · 연령 개방형 역할 성장 · 실전 스타일 해금"
              sections={[
                {
                  title: '포메이션·팀 전술 × 역할 3중 공명 & 역할 호흡',
                  body: (
                    <>
                      <p>
                        • 팀 전술(점유/측면/역습/압박)·포메이션 구조(3백/2미들/3미들/투톱)와 역할이 맞물리면 <strong className="text-emerald-300">공명 우위</strong>가, 어긋나면 대칭 <strong className="text-rose-300">불협화음 페널티</strong>가 작동합니다.
                      </p>
                      <p>
                        • 새 역할·중심축은 <strong className="text-sky-300">호흡 75%</strong>로 시작해 선발 3경기 만에 100%에 도달합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '연령 개방형 역할 성장 & 4중 인플레 차단',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">유망주(21↓)</strong> · <strong className="text-sky-300">전성기 도약(22~26세)</strong> · <strong className="text-amber-300">늦게 핀 꽃(27~29세 OVR 84↓, 만개 폼 가속)</strong>의 역할 핵심 세부능력치가 실전으로 성장합니다.
                      </p>
                      <p>
                        • 시즌 +3(단일 +2)·왕조 통산 +6·비유스 OVR 시즌 +1 상한 및 <strong className="text-white">OVR 88+/30세+ 제외</strong>로 인플레를 원천 차단했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '중압감 성장통 & 3중 게이트 스타일 해금',
                  body: (
                    <>
                      <p>
                        • 강팀전 핵심 역할 돌파(평점 7.0+) 시 <strong className="text-emerald-300">경험치 +45%</strong>, 부진(6.0↓) 시 사기 -1(베테랑/앵커 동반 시 리스크 50% 완화).
                      </p>
                      <p>
                        • <strong className="text-amber-200">10G+ · 품질 숙련 12.0(유망주 10.0) · 평균 7.10+ · 역할군 임팩트</strong> 3중 게이트 통과 시 스타일 1개를 영구 해금합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '전술 진단 배너 & 경기 후 전술·육성 성적표',
                  body: (
                    <>
                      <p>
                        • 전술 탭·전술실에서 3중 공명 진단·호흡 %·성장 구간·스타일 해금 현황을 확인하고, 경기 결과 모달에서 <strong className="text-white">전술 역할 &amp; 육성 리포트</strong>를 바로 확인합니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12131' && (
            <UpdateSheet
              version="v12.13.1"
              headline="하프타임 · 연장전 라커룸 [선수 전술] 탭 추가: 후반·연장 승부처 개별 역할·중심축·PK 키커 실시간 조정"
              sections={[
                {
                  title: '하프타임 · 연장전(90\'/105\') 라커룸 2탭 전환',
                  body: (
                    <>
                      <p>
                        • 라커룸 좌측 전술 영역에 <strong className="text-emerald-300">[팀 전술 · 수석코치] ↔ [선수 전술 n/3]</strong> 탭을 추가해 경기 중에도 개별 역할·공격 중심축·세트피스·교체 정책·대면 매치업을 즉시 변경할 수 있습니다.
                      </p>
                      <p>
                        • 연장전(90&apos;/105&apos;) 브레이크에서는 승부차기 대비 <strong className="text-amber-300">[중심축·세트피스]</strong> 섹션을 우선 열어 PK 키커 교체가 빠릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '피치 역할 칩 원클릭 & 벤치 교체 아웃 슬롯 정리',
                  body: (
                    <>
                      <p>
                        • 하프타임 피치 위 역할 칩(<strong className="text-sky-300">조율 · 오버랩 · 타겟</strong> 등)을 클릭하면 즉시 해당 선수의 역할 피커가 열립니다.
                      </p>
                      <p>
                        • 교체 아웃으로 벤치에 내려간 기존 역할·중심축 보유 선수를 <strong className="text-white">[교체 아웃 · 벤치] + [슬롯 해제]</strong>로 표시해 후반 전술 재편이 매끄럽게 이어집니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12130' && (
            <UpdateSheet
              version="v12.13.0"
              headline="선수 중심 전술 시스템 완전 개편: 개별 역할 3명 · 공격 중심축 · 세트피스 키커 · 교체 정책 · 대면 매치업"
              sections={[
                {
                  title: '개별 역할 지시 (최대 3명) & 피치 역할 칩',
                  body: (
                    <>
                      <p>
                        • 스쿼드 전술 탭·전술실에서 12종 개별 역할을 <strong className="text-emerald-300">S~D 적합도 순</strong>으로 배정하고, 핵심 능력치 결함 경고·스타일 친화·IP/OOP 트레이드오프·조합 시너지 진단을 실시간 확인합니다.
                      </p>
                      <p>
                        • 피치 보드 선발 노드 옆에 <strong className="text-sky-300">조율 · 오버랩 · 타겟</strong> 등 컴팩트 역할 칩을 표시합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '공격 중심축 · 세트피스 TOP 3 · 교체 정책',
                  body: (
                    <>
                      <p>
                        • 선발 1명 <strong className="text-amber-300">공격 중심축</strong>(피니시/플레이메이킹/측면 크랙) 및 <strong className="text-white">PK · 직접 FK · 코너킥</strong> TOP 3 추천 키커 1클릭 지정을 지원합니다.
                      </p>
                      <p>
                        • 교체 빈도 3단·우선순위 3단·<strong className="text-emerald-300">교체 보호 잠금(최대 2명 · 42%↓ 해제)</strong>을 설정할 수 있습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상대 대면 매치업 실시간 브리핑',
                  body: (
                    <>
                      <p>
                        • 다음 경기 <strong className="text-white">실제 상대 선발 11명·전술</strong>과 내 역할·중심축을 실시간 대조해 우세/호각/경계 판정과 즉각적인 변경·해제 버튼을 제공합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2D 중계 시각화 & 도감 동기화',
                  body: (
                    <>
                      <p>
                        • 2D 캔버스에서 공격 중심축 발밑 은은한 골드 링과 <strong className="text-amber-200">조율사 반대전환 · 오버래핑 크로스</strong> 등 역할 페이즈 라벨을 자연스럽게 반영했습니다.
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
