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
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v12.56.0 ~ v12.60.0';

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

type WhatsNewTabId = 'v12600' | 'v12590' | 'v12580' | 'v12570' | 'v12560';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v12600', label: '팀 스타일 5축·스타일 지도·경기 중 한 번에 주는 지시·체력과 공간이 정하는 대가·상대 팀 컬러', badge: '12.60.0' },
  { id: 'v12590', label: '상시 볼 마스터리·압박 탈출·임팩트 충격파·킬패스 궤적·감아 차기 리본·이중 움직임·공동 수상·끊기지 않는 배당 그래프', badge: '12.59.0' },
  { id: 'v12580', label: '닿아야 부는 반칙·몸을 던지는 선수·다이빙 캐치·도움닫기 골킥·대형 갖춘 세트피스·그린 선 그대로의 오프사이드·조금 더 긴 경기', badge: '12.58.0' },
  { id: 'v12570', label: '곡선으로 고르는 선수·제대로 센 패스 성공률·경기 사운드·통통 튀는 도트·오버헤드킥과 무릎 슬라이딩·구장마다 다른 잔디·입체 골대', badge: '12.57.0' },
  { id: 'v12560', label: '실제 반칙에서만 나오는 카드·쓰러졌다 일어나는 선수·실제로 나간 공만 코너킥·과감한 슈팅과 연속 돌파·통통 튀는 옆걸음·실제 추가 시간', badge: '12.56.0' },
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v12600');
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
          {activeTab === 'v12600' && (
            <UpdateSheet
              version="v12.60.0"
              isLatest
              headline="팀 스타일 5축 · 스타일 지도 · 경기 중 한 번에 주는 지시 · 체력과 공간이 정하는 대가 · 상대 팀 컬러"
              sections={[
                {
                  title: '팀 스타일',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">5개 축</strong>: 기본 전술 위에 패스(짧게 ↔ 길게) · 공격 폭 · 템포 · 라인과 압박 · 자유도를 5단계로 조정합니다. 전술마다 자연스러운 기본값이 있고, 스쿼드/전술 탭과 경기 전 전술실에서 바꿉니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">스타일 지도</strong>: 고른 조합이 미니 피치 한 장으로 그려집니다(폭 · 수비 라인 · 압박선 · 패스 길 · 템포). 장점과 위험만 짧게 보여 주고, 적합도 점수는 없습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '대가는 경기장에서',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">능력치 보너스 없음</strong>: 스타일은 선수 능력치를 올리거나 내리지 않습니다. 높은 라인은 뒷공간을, 빠른 템포와 압박은 체력을, 짧은 빌드업은 패스 실수를 대가로 치릅니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">스쿼드가 답을 정합니다</strong>: 느리고 체력이 약한 선수들로 극단적인 압박을 하면 후반에 지치고 뒷공간이 열립니다. 정말 무리한 조합에만 한 줄 주의가 뜹니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 중 지시',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">한 번 누르면 끝</strong>: 2D 중계 하단의 지시 줄에서 점유 · 위 측면 · 아래 측면 · 뒷공간 · 전방 압박 중 하나를 누르면 다음 장면부터 선수 움직임이 바뀝니다. 다시 누르면 해제됩니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">체력과 함께</strong>: 전방 압박은 체력을 더 쓰고, 점유는 아낍니다. 지시는 남은 경기 계산과 체력에도 그대로 이어집니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상대 팀 컬러',
                  body: (
                    <>
                      <p>
                        • <strong className="text-yellow-300">감독과 스쿼드에 따라</strong>: 상대 구단도 감독 성향과 선수 구성에 맞춘 자기 스타일로 뜁니다. 경기 전 전술실에서 두 팀의 스타일 지도를 나란히 볼 수 있습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12590' && (
            <UpdateSheet
              version="v12.59.0"
              headline="상시 볼 마스터리 · 압박 탈출 · 임팩트 충격파 · 킬패스 궤적 · 감아 차기 리본 · 박스 안 이중 움직임 · 공동 수상 · 끊기지 않는 배당 그래프"
              sections={[
                {
                  title: '상시 볼 마스터리',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">평소 터치부터 다르게</strong>: 드리블이 좋은 선수는 수비수가 붙을수록 발에 붙는 터치 · 어깨 속임 · 엉덩이로 버티기 · 발바닥 끌기 · 헛다리로 공을 지킵니다. 능력치와 플레이스타일에 따라 섞여 나오고, 서툰 수비수는 그냥 찹니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">압박 탈출</strong>: 앞이 막힌 미드필더는 아웃사이드 훅 · 발바닥 피벗 · 회전 턴으로 빠져나가고, 달려드는 압박은 공을 세워 흘려보냅니다(라 파우사). 새 동작 <code className="text-sky-200">12종</code>이 생겼습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '임팩트 이펙트',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">충격파 · 궤적 · 리본</strong>: 강슛 · 발리 · 오버헤드킥에 충격파가 퍼지고, 킬패스는 금빛 궤적, 원터치 패스는 은빛 궤적과 불꽃, 감아 차기는 휘는 리본을 남깁니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">배속별</strong>: 1배속은 전부, 2배속은 핵심만 선명하게, 4배속은 지금처럼 가볍게 그립니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '박스 안 공격',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">컷인 감아 차기</strong>: 안으로 파고드는 측면 선수가 감아 차기 지점을 더 자주 찾고, 휘는 공은 골키퍼가 한 박자 늦게 읽습니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">이중 움직임</strong>: 크로스가 나올 때 공격수가 공 쪽으로 나오는 척하다 마커 등 뒤로 파고듭니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '기록과 시상',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">연장 골은 한 번만</strong>: 경기 기록에 연장 골이 두 번 나오던 문제와, 교체 선수처럼 평점 표에 없던 내 선수의 골 · 도움 · 평점이 빠지던 문제를 고쳤습니다.
                      </p>
                      <p>
                        • <strong className="text-yellow-300">공동 수상 · 이어지는 선</strong>: 득점 · 도움 · 무실점이 같으면 공동 수상합니다. 배당 그래프 선은 끊기지 않고, 하프타임에 바꾼 전술이 후반 교체 화면에 그대로 보입니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12580' && (
            <UpdateSheet
              version="v12.58.0"
              headline="닿아야 부는 반칙 · 몸을 던지는 선수 · 다이빙 캐치 · 도움닫기 골킥 · 대형 갖춘 세트피스 · 그린 선 그대로의 오프사이드 · 조금 더 긴 경기"
              sections={[
                {
                  title: '닿아야 부는 반칙',
                  body: (
                    <>
                      <p>
                        • <strong className="text-rose-300">멀리서 부는 반칙 없음</strong>: 반칙 판정 순간 두 선수 거리가 평균 <code className="text-rose-200">3.2m</code>(최대 12m)였던 것을, 몸이 실제로 닿는 거리 안에서만 불리게 바꿨습니다(평균 <code className="text-rose-200">0.9m</code> · 최대 <code className="text-rose-200">1.3m</code>).
                      </p>
                      <p>
                        • <strong className="text-amber-300">달려드는 수비</strong>: 조금 멀면 수비수가 먼저 몸을 던지고, 그 사이에 닿지 못하면 반칙이 아닙니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '몸을 던지는 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">다이빙 캐치 · 발 뻗는 블록</strong>: 골키퍼는 몸을 날려 슈팅을 품에 안고, 수비수는 슈팅 앞에 발을 뻗어 막습니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">전력 복귀 · 끝까지 쫓기</strong>: 공이 뒤로 넘어가면 수비수가 전력으로 돌아오고, 나가려는 공은 끝까지 쫓아가 슬라이딩으로 살리기도 합니다. 파포스트의 빈 동료에게는 크로스를 더 높게 넘겨 줍니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '골키퍼와 세트피스',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">도움닫기 골킥</strong>: 노리는 쪽 골 에어리어에 공을 놓고, 차는 거리만큼 물러났다가 달려와 찹니다. 공을 잡으면 박스를 걸으며 살핀 뒤 굴려 주기 · 오버암 스로 · 사이드 발리 · 빌드업 · 펀트 중 고릅니다.
                      </p>
                      <p>
                        • <strong className="text-violet-300">대형 갖춘 세트피스</strong>: 코너킥과 박스 앞 프리킥은 핵심 선수들이 자리를 잡은 뒤에 찹니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '오프사이드와 경기 시간',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">그린 선 그대로</strong>: VAR 화면의 선과 같은 좌표로 판정하고, 슈팅이 키퍼 · 골대 · 수비수에 맞고 나온 공도 오프사이드 위치였다면 반칙입니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">조금 더 긴 경기</strong>: 1배속 하프가 약 <code className="text-sky-200">1분 50초 → 2분</code>으로 늘어 빌드업과 세트피스에 여유가 생겼습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12570' && (
            <UpdateSheet
              version="v12.57.0"
              headline="선 대신 곡선으로 고르는 선수 · 제대로 센 패스 성공률 · 경기 사운드 · 통통 튀는 도트 모션 · 오버헤드킥과 무릎 슬라이딩 · 구장마다 다른 잔디 · 입체 골대"
              sections={[
                {
                  title: '선 대신 곡선으로 고르는 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">정해진 선 없이</strong>: 각도 14° · 드리블 84 · 최대 3명 같은 고정 조건을 걷어내고, 슈팅과 연속 돌파를 능력치 · 판단(IQ) · 성향 · 체력 · 더 좋은 자리의 동료를 함께 보는 확률로 고릅니다.
                      </p>
                      <p>
                        • <strong className="text-sky-300">제대로 센 패스 성공률</strong>: 95.7%는 집계 오류였고, 공을 직접 보고 세면 오픈 플레이 약 <code className="text-sky-200">77%</code>입니다. 짧은 패스 <code className="text-sky-200">89%</code> · 스루패스 <code className="text-sky-200">54%</code> · 크로스 <code className="text-sky-200">57%</code>처럼 종류마다 어려움이 다릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '경기 사운드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">툭 · 톡 · 쾅</strong>: 터치 · 패스 · 슈팅 · 골대 · 선방 · 골망 · 휘슬 · 골 함성이 들리고, 같은 소리가 연달아 나지 않습니다. 4배속에서는 큰 장면만 들립니다.
                      </p>
                      <p>
                        • <strong className="text-slate-200">끄기</strong>: 중계 바의 스피커 버튼으로 끄고 켭니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '통통 튀는 도트 모션',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">살아 있는 몸</strong>: 머리와 척추가 한 박자 늦게 따라오고, 디딤발이 미끄러지지 않습니다(미끄러짐 <code className="text-emerald-200">1.07 → 0.43px</code>).
                      </p>
                      <p>
                        • <strong className="text-yellow-300">오버헤드킥 · 무릎 슬라이딩</strong>: 머리 위로 뜬 공을 뒤로 넘어가며 차는 오버헤드킥과, 골을 넣고 무릎으로 미끄러지는 세리머니가 생겼습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '구장과 카메라',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">구장마다 다른 잔디</strong>: 줄무늬 · 격자 · 다이아몬드 · 넓은 띠 중 홈 구장의 무늬로 깎여 있고, 야간에는 조명탑 네 개의 옅은 그림자가 생깁니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">입체 골대</strong>: 서 있는 금속 기둥과 크로스바, 옆 · 지붕 · 뒷그물이 생겼고 골이 들어가면 뒷그물이 부풉니다. 카메라는 날아가는 패스의 도착 지점을 미리 비춥니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v12560' && (
            <UpdateSheet
              version="v12.56.0"
              headline="실제 반칙에서만 나오는 카드 · 쓰러졌다 일어나는 선수 · 실제로 나간 공만 코너킥 · 과감한 슈팅과 연속 돌파 · 통통 튀는 옆걸음 · 실제 추가 시간"
              sections={[
                {
                  title: '실제 반칙에서만 나오는 카드',
                  body: (
                    <>
                      <p>
                        • <strong className="text-amber-300">보이는 반칙에만</strong>: 경고 · 퇴장은 경기장에서 실제로 불린 반칙에서만 나오고, 경기 기록 · 타임라인 · 평점과 정확히 맞습니다. 경기와 상관없는 경고 알림은 뜨지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-rose-300">주심의 판단</strong>: 득점 기회를 막은 반칙은 퇴장, 무모한 태클 · 역습을 끊는 반칙 · 반복된 반칙은 경고입니다. 카드는 공이 멈췄을 때 꺼냅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '쓰러졌다 일어나는 선수',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">멈추지 않는 22명</strong>: 반칙을 당한 선수는 쓰러졌다가 일어나고, 그동안 다른 선수들은 그 자리에 굳지 않고 걸음을 늦추며 동료에게 다가가거나 프리킥 자리로 움직입니다.
                      </p>
                      <p>
                        • <strong className="text-emerald-300">실제로 나간 공만 코너킥</strong>: 골라인을 넘지 않은 공으로 주던 코너킥이 없어졌고, 라인 앞에서 멈추는 공은 끝까지 쫓아갑니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '과감한 슈팅과 연속 돌파',
                  body: (
                    <>
                      <p>
                        • <strong className="text-emerald-300">열리면 바로</strong>: 박스 안이나 박스 앞에서 골문이 보이고 각이 있으면 망설이지 않고 때립니다. 각도가 없는 곳에서는 무리하지 않습니다.
                      </p>
                      <p>
                        • <strong className="text-yellow-300">두세 명을 연달아</strong>: 드리블이 뛰어난 선수는 한 명을 제친 뒤 다음 수비수에게 바로 다시 도전합니다. 두 명이 붙거나 지치면 그만큼 어렵습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '통통 튀는 옆걸음과 추가 시간',
                  body: (
                    <>
                      <p>
                        • <strong className="text-sky-300">옆으로 지나가는 공</strong>: 통통 튀는 옆걸음 · 짧은 홉 · 옆으로 뻗는 발로 반응하는 새 동작 5종이 생겼습니다. 민첩하고 판단이 빠른 선수일수록 더 자주 반응합니다.
                      </p>
                      <p>
                        • <strong className="text-amber-300">실제 추가 시간</strong>: 골 · 카드 · 반칙 · VAR · 교체만큼 추가 시간이 붙고 스코어보드에 <code className="text-amber-200">+N</code>, 시계에 <code className="text-amber-200">45+2&apos;</code>가 표시됩니다. 위험한 공격 중에는 휘슬이 울리지 않습니다.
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
