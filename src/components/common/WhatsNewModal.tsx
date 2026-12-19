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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.75.0 ~ v12.79.0';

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

type WhatsNewTabId = 'v12790' | 'v12780' | 'v12770' | 'v12760' | 'v12750';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12790', label: '2D 결정력 맞춤·전술 색깔·선수 자신감·지휘 연결', badge: '12.79.0' },
  { id: 'v12780', label: '전술 상성·감독 지휘·격려와 사기·2탭 벤치·키퍼 다이빙', badge: '12.78.0' },
  { id: 'v12770', label: '멀티 개인역할·실시간 지시·조용한 자동 진행·스토리', badge: '12.77.0' },
  { id: 'v12760', label: '전술 질서·끝까지 붙는 수비·탈압박·전체화면', badge: '12.76.0' },
  { id: 'v12750', label: '넓어진 보폭·강슛 팔·2배속 멈춤·굵은 스미어', badge: '12.75.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12790');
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
          {activeTab === 'v12790' && (
            <UpdateSheet
              version="v12.79.0"
              isLatest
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

          {activeTab === 'v12770' && (
            <UpdateSheet
              version="v12.77.0"
              headline="친구와의 경기에도 개인 역할과 실시간 지시를"
              sections={[
                {
                  title: '멀티 전술',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">개인 역할 · 세부 전술</strong>: 1:1과 멀티리그에서도 싱글처럼 개인 역할(최대 3명) · 공격 포커스 · 세트피스 · 교체 정책 · 팀 스타일을 정하면 모든 경기 결과와 2D 경기에 반영됩니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">실시간 지시</strong>: 경기 중 에이스 마크 · 잠그기 · 총공세 · 집중 지시를 바로 내리면 두 화면이 본 시점 4분 뒤부터 똑같이 반영되고, 바뀌는 건 보낸 쪽뿐입니다. [지시] · [역할] 미니 탭은 경기 화면을 가리지 않습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '멀티리그 자동 진행',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">팝업은 꼭 필요할 때만</strong>: 선발이 2경기 이상 빠지는 부상, 개막, 친구가 아닌 구단과의 챔스 토너먼트 1차전 · 결승만 화면을 멈춥니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">나머지는 칩</strong>: 가벼운 부상 · 간파 경고 · 각성 조짐 · 빅매치 · 3연패는 작은 칩으로 남고, 챔스 2차전은 10초 뒤 자동 준비됩니다(스쿼드 편집 중에는 멈춤).
                      </p>
                    </>
                  ),
                },
                {
                  title: '스토리 · 안정성',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">스토리 이어하기</strong>: 시즌 중 새로고침해도 스토리 시즌으로 돌아오고, 여러 경기 스킵은 빅매치 앞에서 멈춥니다. 허브는 저장된 시나리오를 보여 주고 덮어쓰기 전에 한 번 더 묻습니다. 다시 불러와도 선수 능력치가 바뀌지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">1:1 대기 해소</strong>: 상대가 다음 휴식에서 기다리면 바로 따라가고, 휴식 중 30초 넘게 접속이 끊긴 상대는 기존 전술로 진행됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12760' && (
            <UpdateSheet
              version="v12.76.0"
              headline="팀이 먼저, 수비는 끝까지, 압박은 벗겨 낸다"
              sections={[
                {
                  title: '전술 질서 · 수비',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">자유도가 정하는 개인 플레이</strong>: 기본 자유도에서는 팀 전술 · 스타일 · 포지션이 먼저이고, 개인 돌파 · 개인기는 자유도를 최대로 올렸을 때 크게 늘어납니다. 에이스도 자기 포지션과 스타일 안에서만 과감해집니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">끝까지 붙는 수비</strong>: 단독 돌파를 허용한 마지막 수비수는 전력으로 쫓아 골문 쪽 어깨를 막고, 나란히 달리면 어깨를 부딪칩니다. 역동작에 걸리면 아주 가끔 미끄러지거나 넘어졌다가 허둥지둥 일어나 다시 쫓습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">깔끔한 패스</strong>: 압박 없는 수비수의 어이없는 패스 실수는 줄고, 압박 속 무리한 패스의 위험은 그대로입니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '벵거볼 · 탈압박',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">상황형 원터치 연계</strong>: 압박이 들어오는 순간 빌드업과 파이널 서드에서 2~4명이 원터치로 이어 갑니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">이니에스타식 탈압박</strong>: 몸 속임 · 깊게 버티기 · 반대로 치는 첫 터치 · 홉 피벗 · 태클 위로 띄우기 · 패스 속임 · 폭발 가속으로 압박을 벗겨 냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '중계 · 조작',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">전체화면</strong>: 2D 경기 화면을 버튼 한 번으로 크게 보고, 버튼이나 ESC로 나옵니다. 위쪽 한 줄에 스코어 · 배속 · 소리 · 지시 버튼이 모입니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">슬로모션 · 스와이프 · 잔렉</strong>: 슬로모션은 진짜 큰 찬스에서만 걸리고, 탭 스와이프는 손가락을 따라오며, 도트 공간의 끊김과 터치 오작동을 줄였습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12750' && (
            <UpdateSheet
              version="v12.75.0"
              headline="보폭은 넓게, 임팩트는 길게, 스미어는 굵게"
              sections={[
                {
                  title: '보폭 · 실루엣',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">넓어진 보폭</strong>: 조깅 · 전력 질주 · 치달 · 수비 추격 · 어깨 경합의 다리를 넓게 벌리고 보폭을 다시 재, 발 미끄러짐은 그대로 0입니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">펼쳐진 팔</strong>: 강슛 임팩트의 두 팔, 다이빙 캐치의 장갑, 무릎 슬라이딩의 V자 팔이 몸 밖으로 또렷이 나옵니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '2배속 · 이펙트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">2배속 멈춤</strong>: 2배속 · 4배속에서는 공에 닿는 자세를 더 오래 보여 줍니다. 닿는 순간은 예전과 같습니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">굵은 스미어</strong>: 킥 아크가 크고 굵어졌고, 개인기 터치 · 블록 · 강슛에 이펙트가 더해졌습니다.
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
