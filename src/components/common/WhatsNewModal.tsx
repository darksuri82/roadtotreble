import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { CURRENT_APP_VERSION } from '../../data/patchNotes';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export const WHATS_NEW_DISMISSED_STORAGE_KEY =
  'rtt_whats_new_dismissed_version_v1';

/** Rolling cap: What's New keeps only the latest 5 updates (older entries live in full Patch Notes). */
export const WHATS_NEW_MAX_UPDATES = 5;

/** Version range highlighted in the current What's New popup. */
export const WHATS_NEW_HIGHLIGHT_RANGE = 'v11.6.3 ~ v11.8.0';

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

type WhatsNewTabId = 'v1180' | 'v1172' | 'v1171' | 'v1170' | 'v1163';

const TABS: Array<{
  id: WhatsNewTabId;
  label: string;
  badge: string;
}> = [
  { id: 'v1180', label: '전 화면 UI 새 단장', badge: '11.8.0' },
  { id: 'v1172', label: '멀티 2배속 · 전담 마크 · 체력 수정', badge: '11.7.2' },
  { id: 'v1171', label: '멀티 · 스토리 UX 마감', badge: '11.7.1' },
  { id: 'v1170', label: '멀티리그 훈련장 · 적응기', badge: '11.7.0' },
  { id: 'v1163', label: '스토리 훈련장 공명', badge: '11.6.3' },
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
    <div className="fade-up">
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
  const [activeTab, setActiveTab] = useState<WhatsNewTabId>('v1180');
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);

  const handleClose = () => {
    if (dontShowAgain) {
      dismissWhatsNewForVersion(CURRENT_APP_VERSION);
    }
    onClose();
  };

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
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden">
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
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 break-keep">
          {activeTab === 'v1180' && (
            <UpdateSheet
              version="v11.8.0"
              isLatest
              headline="전 화면 UI 새 단장 — 매트 차콜 중계 HUD · 통일된 팝업 프레임 · 절제된 모션"
              sections={[
                {
                  title: '색감 · 테두리 · 곡률 정리',
                  body: (
                    <>
                      <p>
                        • 푸른빛 배경을 <strong className="text-slate-100">매트 차콜 톤</strong>으로 바꿔 잔디·도트·유니폼 색이 더 또렷하게 보입니다.
                      </p>
                      <p>
                        • 포인트 색은 <strong className="text-emerald-300">피치 그린</strong>(주요 버튼·활성 탭)과{' '}
                        <strong className="text-amber-300">챔피언십 골드</strong>(트로피·랭킹) 두 가지로 줄이고, 나머지 보조 버튼·배지는 무채색으로 통일했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '상단 바 · 제목 · 버튼 위계',
                  body: (
                    <>
                      <p>
                        • 상단 메뉴를 <strong className="text-slate-100">플랫 중계 툴바</strong>로 바꾸고, 진행 단계는 현재 단계만 밝게 표시합니다.
                      </p>
                      <p>
                        • 장식용 영문 라벨과 아이콘을 걷어내고, 화면마다 <strong className="text-slate-100">꼭 눌러야 할 버튼 하나</strong>만 채워진 색으로 강조했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '팝업 프레임 · 모션 통일',
                  body: (
                    <>
                      <p>
                        • 모든 팝업이 같은 테두리·그림자·닫기 버튼·헤더/하단 버튼 배치를 씁니다(팝업별 크기는 그대로).
                      </p>
                      <p>
                        • 우승·각성·에필로그 팝업은 상단 <strong className="text-slate-100">골드/크림슨 라인</strong>으로 구분하고, 등장 모션은 짧고 부드럽게 맞췄습니다. 기기의 &lsquo;동작 줄이기&rsquo; 설정도 따릅니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '모바일 360px · 빈 화면 마감',
                  body: (
                    <>
                      <p>
                        • 싱글·왕조·UCL·스토리·멀티·드림 매치·랭킹·가이드 전 화면의 좁은 폭 줄바꿈과 가로 넘침을 정리했습니다.
                      </p>
                      <p>
                        • 트로피·기록·랭킹이 비어 있거나 불러오는 중일 때도 정돈된 안내 상태로 보입니다. <strong className="text-slate-100">게임 규칙·밸런스는 변경 없음.</strong>
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1172' && (
            <UpdateSheet
              version="v11.7.2"
              headline="로비 0ms 즉시 반응 · 1대1 기본 2배속 & 동기화 템포·1:1 밀착 마크 · 드래프트 빠른 선발 · 체력 소모 버그 수정"
              sections={[
                {
                  title: '로비 즉시 반응 · 1대1 2배속 & 전담 마크',
                  body: (
                    <>
                      <p>
                        • 멀티리그·1대1 로비 설정에 <strong className="text-slate-100">0ms 낙관적 반영</strong>과 직렬 저장 큐를 적용해 연속 클릭에도 즉시 전환됩니다.
                      </p>
                      <p>
                        • 1대1 블라인드 중계 기본 배속을 <strong className="text-slate-100">2x 동기화</strong>로 상향하고, 킥오프 공개·하프타임·연장 라커룸에서 <strong className="text-slate-100">잠그기/균형/총공세</strong>와 <strong className="text-slate-100">1:1 밀착 마크</strong>를 디싱크 없이 지원합니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '드래프트 빠른 선발 · 하프타임 체력 누적 수정',
                  body: (
                    <>
                      <p>
                        • 1대1 블라인드 드래프트와 멀티리그 스네이크 드래프트 내 팀 헤더에 원클릭 <strong className="text-slate-100">[빠른 선발]</strong>을 탑재했습니다.
                      </p>
                      <p>
                        • 싱글·스토리·드림 매치에서 하프타임(<strong className="text-slate-100">45&apos;</strong>)·연장(<strong className="text-slate-100">90&apos;/105&apos;</strong>) 전술 변경 시 이미 소모된 체력이 되살아나던 버그를 수정해 이후 구간만 정확히 반영됩니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1171' && (
            <UpdateSheet
              version="v11.7.1"
              headline="멀티리그 훈련장 즉시 진입 · 모달 & 360px 모바일 마감 · 스토리 7종 도트/트래커 완성"
              sections={[
                {
                  title: '멀티리그 훈련장 즉시 진입 & 모달/결산 통일',
                  body: (
                    <>
                      <p>
                        • 대시보드 <strong className="text-slate-100">[스쿼드·전술]</strong> 옆에 집중 육성(<strong className="text-slate-100">N/2</strong>) · <strong className="text-cyan-200">⚡꿈틀</strong> 즉시 진입 버튼을 추가해 훈련장 탭으로 바로 이동합니다.
                      </p>
                      <p>
                        • 결산·시상대·맞대결·UCL 프리뷰를 같은 프레임 + <strong className="text-amber-200">도트 트로피</strong>로 통일하고 결산에 <strong className="text-slate-100">이적생(clubStints)</strong> 구분을 표기했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '360px 모바일 마감 & 스토리 7종 도트·트래커',
                  body: (
                    <>
                      <p>
                        • 멀티리그·1대1 아레나 전 화면의 360px 좁은 폭 줄바꿈·배지 겹침과 단일 스크롤 컨테이너를 전수 정비했습니다.
                      </p>
                      <p>
                        • 스토리 7종 허브·인트로·엔딩 카드 통일, <strong className="text-slate-100">7개 상징 구장 도트 디테일</strong> 보강, 미션 트래커 <strong className="text-slate-100">훈련장·전조·각성</strong> 배지를 추가했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1170' && (
            <UpdateSheet
              version="v11.7.0"
              headline="2~4인 공유 멀티리그에도 훈련장 2슬롯 · ⚡꿈틀 · 적응기 · 구단별 스탯 분리 · 🔒 NFS UI 완전 적용"
              sections={[
                {
                  title: '멀티리그 훈련장 2슬롯 & ⚡꿈틀 전조',
                  body: (
                    <>
                      <p>
                        • 스쿼드·전술 모달에 <strong className="text-slate-100">[피치·전술 ↔ 훈련장]</strong> 탭을 추가해 OVR 89 이하 현역 최대 2명을 집중 육성할 수 있습니다.
                      </p>
                      <p>
                        • 숙련도 100% 도달 시 <strong className="text-cyan-200">⚡꿈틀 전조 팝업</strong>이 열리고, 결정적 활약 시 영구 각성이 호스트·게스트 전원에게 동기화됩니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '신규 영입 적응기 · 🔒 NFS UI · 구단별 스탯 분리',
                  body: (
                    <>
                      <p>
                        • 시즌 중 영입 선수는 <strong className="text-slate-100">리그 3경기 / UCL 2경기</strong> 적응기가 적용되어 리그·컵·UCL·친구 맞대결 케미에 반영됩니다.
                      </p>
                      <p>
                        • 이적시장 상대 에이스에 <strong className="text-rose-200">🔒 판매불가(NFS)</strong> 잠금 UI를 표시하고, 이적 시 이전 구단 기록을 <strong className="text-slate-100">clubStints</strong>로 엄격 분리했습니다.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          )}

          {activeTab === 'v1163' && (
            <UpdateSheet
              version="v11.6.3"
              headline="스토리 7종 핵심 스타 개막 즉시 훈련장 자동 투입 · OVR 85~89·시너지 2선+ 공명 각성 정상화"
              sections={[
                {
                  title: '개막 훈련장 핵심 선수 자동 배치',
                  body: (
                    <>
                      <p>
                        • 7종 시나리오 시작 시 <strong className="text-slate-100">박지성 · 바디 · 마레즈 · 비르츠 · 손흥민 · 밀리토</strong> 등 핵심 육성 선수(최대 2명)가 훈련장에 자동 투입됩니다.
                      </p>
                      <p>
                        • 리그·UCL 훈련장에 <strong className="text-amber-200">★ 미션</strong>·<strong className="text-slate-100">📖 공명</strong> 배지와 우선 정렬을 추가했습니다.
                      </p>
                    </>
                  ),
                },
                {
                  title: '스토리 공명(OVR 85~89 · 2선+) & 이적 도움말',
                  body: (
                    <>
                      <p>
                        • 스토리 공명 선수가 <strong className="text-slate-100">OVR 85~89 난육성·4선 미만 95% 정체</strong>에 막히지 않도록 완화해 주포지션·2선+만으로 정상 속도로 ⚡꿈틀·각성됩니다(싱글 커리어 무변동).
                      </p>
                      <p>
                        • 스토리 이적시장 `?` 도움말에서 미적용 항목(하이재킹·클래식 FA)을 정리했습니다.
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
