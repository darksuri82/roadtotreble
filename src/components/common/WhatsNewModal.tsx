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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.78.0 ~ v12.81.0';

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

type WhatsNewTabId = 'v12810' | 'v12800' | 'v12791' | 'v12790' | 'v12780';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12810', label: '늦게 핀 꽃·은퇴 연기·만료 선수 협상', badge: '12.81.0' },
  { id: 'v12800', label: '첫 시즌 구단 전력·만료 선수 판매·꿈틀 베테랑', badge: '12.80.0' },
  { id: 'v12791', label: '감독의 순간 정리', badge: '12.79.1' },
  { id: 'v12790', label: '2D 결정력 맞춤·전술 색깔·선수 자신감·지휘 연결', badge: '12.79.0' },
  { id: 'v12780', label: '전술 상성·감독 지휘·격려와 사기·2탭 벤치·키퍼 다이빙', badge: '12.78.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12810');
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
          {activeTab === 'v12810' && (
            <UpdateSheet
              version="v12.81.0"
              isLatest
              headline="30대도 피어나고, 빅클럽은 가끔 크게 지른다"
              sections={[
                {
                  title: '⚡꿈틀 베테랑',
                  body: (
                    <>
                      <p>
                        • <strong className="text-violet-300">30세부터는 확률</strong>: 새 시즌 나이 30~31세 +1~+2 또는 유지, 32~34세 +1 30% · 유지 45%, 35세 이상 +1 12% · 유지 43%. 꿈틀 베테랑은 은퇴 확률도 절반입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '늦게 핀 꽃',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">활약이 나이를 이긴다</strong>: 맹활약한 32~34세는 8% 확률로 +1, 35세 이상도 35% 확률로 기량을 지킵니다. 37~38세도 좋은 시즌을 보내면 마지막 시즌 예고 없이 한 시즌 더 뜁니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '만료 선수 협상',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">구단마다 다른 판단</strong>: 빅클럽은 25% 확률로 만료를 신경 쓰지 않고 거액을 던지고, 나머지는 20~40%를 깎습니다. 판매 목록 제안은 15~45% 할인, 10%는 만료 무시입니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12800' && (
            <UpdateSheet
              version="v12.80.0"
              headline="첫 시즌부터 같은 잣대, 성장은 운영으로"
              sections={[
                {
                  title: '첫 시즌 구단 전력',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">선수단으로 매기는 전력</strong>: 첫 시즌 상대 구단도 2 · 3시즌처럼 실제 선발 11명으로 전력을 매깁니다. 프리미어리그 상위 네 팀이 83~84 → 85~87이 되고, 리그 전체가 2~3씩 올라갑니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '만료 선수 판매',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">계약 만료 -30%</strong>: 재계약을 기다리는 만료 선수를 판매 목록이나 빅클럽 제안으로 팔면 시세의 70%를 기준으로 값이 매겨집니다. 남은 계약이 없는 선수를 시세대로 받던 판매가 사라졌습니다(v12.81.0부터 구단마다 다른 확률).
                      </p>
                    </>
                  ),
                },
                {
                  title: '⚡꿈틀 스텝업',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">베테랑은 줄어든다</strong>: 미각성 ⚡꿈틀의 오프시즌 스텝업은 새 시즌 나이 29세까지 +2~+3, 30~31세 +1이고, 32세 이상은 일반 노화와 은퇴 판정을 받습니다(v12.81.0부터 30세 이상은 확률).
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12791' && (
            <UpdateSheet
              version="v12.79.1"
              headline="감독의 순간은 지시만 짧게"
              sections={[
                {
                  title: '중계',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">등급 표시 정리</strong>: 격려 · 개인 격려 · 총공세 · 잠그기 줄 뒤에 붙던 지휘 등급을 뺐습니다. 등급은 경기 중 바뀌지 않으니 감독·효과 탭에서 봅니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12790' && (
            <UpdateSheet
              version="v12.79.0"
              headline="2D와 결과가 같은 경기를 하고, 선수는 기세를 탄다"
              sections={[
                {
                  title: '2D 경기 밸런스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">결정력 맞춤</strong>: 경기 결과의 찬스에는 이미 슈터 · 키퍼 수준이 들어 있어, 2D는 그 찬스를 양 팀 슈팅과 상대 키퍼 선방으로 다시 나눕니다. 강팀이 2D에서만 너무 쉽게 이기던 흐름이 결과와 같아졌습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">전술 색깔</strong>: 점유율 전술은 2D에서도 더 오래 공을 돌리고(약 56%), 과감한 슈팅 · 만들어 넣기와 역압박 · 재정비가 눈에 띄게 갈립니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '선수 자신감 · 감독 지휘',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">자신감</strong>: 골 · 선방으로 사기가 오른 선수는 슈팅 · 돌파를 더 고르고, 흔들린 선수는 패스로 풉니다. 후반에도 이어집니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">지휘 연결</strong>: 경기 중 역할 변경과 역할 공명은 전술 지휘, 75분 이후 추격은 동기 부여 등급을 따릅니다. 중계에 격려 적중 · 총공세 적중 · 잠그기 성공 · 조커 적중이 남습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '편의',
                  body: (
                    <>
                      <p>
                        • <strong className="text-slate-200">연장 2탭 교체 · 1:1 비교</strong>: 연장전에도 하단 카드로 교체하고, 시즌 · 챔스 화면의 선수 상세에서도 1:1 비교를 엽니다. 작전 성과에는 지시 앞뒤 xG와 조커 줄이 붙습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12780' && (
            <UpdateSheet
              version="v12.78.0"
              headline="전술은 대가를 치르고, 감독은 벤치에서 경기를 바꾼다"
              sections={[
                {
                  title: '전술 · 감독',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">상성 순환</strong>: 점유율 &gt; 측면 공략 &gt; 역습 &gt; 게겐프레싱 &gt; 점유율. 전술마다 얻는 만큼 내주고, 밸런스는 어느 쪽에도 크게 밀리지 않습니다. 팀 스타일에 볼 잃은 뒤 · 마무리 · 코너킥 세부 지시가 생겼습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">감독 지휘력</strong>: 특성과 수석코치가 전술 지휘 · 동기 부여 · 위기 관리 등급을 정하고, 지시가 먹히는 정도만 바꿉니다. 스쿼드 관리의 [감독·효과] 탭에서 경기 엔진 수치 그대로 확인합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '격려 · 중계 지휘',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">격려와 사기</strong>: 격려 · 투지 요구 · 침착 유지(12분 유지, 경기당 3번)와 개인 격려(경기당 3번)로 선수 사기를 끌어올립니다. 사기는 각성부터 흔들림까지 배지로 보입니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">2탭 벤치 · 코치 제안</strong>: 하단 카드를 누르면 평점 · 사기 · 체력과 벤치 후보가 나오고, 한 번 더 누르면 교체됩니다. 후반 62~82분에는 코치가 교체를 한 줄로 제안하고, [75&apos; 정지]를 켜면 75분에 한 번 멈춥니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">작전 성과 · 1:1 비교</strong>: 경기 후 리포트에 흐름을 바꾼 지시 최대 3개가 앞뒤 15분 찬스와 함께 나오고, 선수 상세의 [1:1 비교]로 동료와 능력치를 겹쳐 봅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2D 경기',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">프리킥 · 키퍼</strong>: 프리키커는 물러설 때부터 골문을 보고 찹니다. 키퍼는 옆걸음으로 따라붙고, 공이 닿는 순간 몸을 가장 길게 뻗어 골라인을 따라 몸을 날린 뒤 착지합니다. 선방 판정 규칙은 그대로입니다.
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
