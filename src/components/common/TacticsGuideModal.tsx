import { Compass, HeartPulse, Radar, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import { HISTORICAL_BENCHMARK_TEAMS } from '../../data/historicalTeams';
import { getPhilosophyTargetSummary } from '../../data/managerTraits';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
} from '../../engine/aiPlayerTacticsEngine';
import {
  COMPLEMENTARY_STYLE_PAIRS,
  ELITE_PAIR_MIN_OVR,
} from '../../engine/chemistryEngine';
import { ALL_CLUBS_WITH_LEAGUE } from '../../engine/dataLoader';
import {
  BOTTLENECK_THRESHOLD,
  PLAYSTYLE_AFFINITY_BONUS,
  PLAYSTYLE_CONFLICT_PENALTY,
} from '../../engine/playerRoleTacticsEngine';
import { ZONE_OPP_XG_PENALTY_MAX, ZONE_XG_BONUS_MAX } from '../../engine/unifiedTacticsEngine';
import { UCL_EXTERNAL_TEAMS } from '../../engine/uclEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import {
  MAX_INDIVIDUAL_ROLES,
  MAX_PROTECTED_PLAYERS,
  PLAYER_ROLE_IDS,
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
} from '../../types/tactics';
import { AttributeRoutesGuideContent } from '../guide/AttributeRoutesGuideContent';
import { InjuryMoraleGuideContent } from '../guide/InjuryMoraleGuideContent';

type TacticsGuideTab = 'tactics' | 'condition' | 'attributes';
const TACTICS_GUIDE_TABS: readonly TacticsGuideTab[] = [
  'tactics',
  'condition',
  'attributes',
];

interface TacticsGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: TacticsGuideTab;
}

function TacticsGuideModalInner({
  onClose,
  initialTab,
}: {
  onClose: () => void;
  initialTab: TacticsGuideTab;
}) {
  const [activeTab, setActiveTab] = useState<TacticsGuideTab>(initialTab);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const clubCount = ALL_CLUBS_WITH_LEAGUE.length;
  const uclExtCount = UCL_EXTERNAL_TEAMS.length;
  const historicalCount = HISTORICAL_BENCHMARK_TEAMS.length;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [activeTab]);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: TACTICS_GUIDE_TABS,
    activeTab,
    onChangeTab: setActiveTab,
    isModal: true,
    containerRef: panelRef,
    scrollContainerRef: scrollRef,
    onEscape: onClose,
  });

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        {...swipeHandlers}
        className="modal-panel flex w-full max-w-4xl max-h-[90dvh] flex-col overflow-hidden break-keep"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header shrink-0 sm:px-5">
          <div className="min-w-0">
            <h2 className="modal-title">
              통합 전술 · 시너지 · 부상/사기 · 세부 능력치 도감
            </h2>
            <p className="hidden sm:block mt-1 text-[11px] text-slate-400">
              통합 전술 수싸움 원리, {FORMATION_LIST.length}종 포메이션, 4원칙
              시너지 &amp; 감독 궁합, 하프타임 상대 감독 대응을 안내합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="modal-close shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Tab Switcher */}
        <div className="shrink-0 border-b border-line px-3 sm:px-5 py-2">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-canvas p-1">
            <button
              type="button"
              onClick={() => setActiveTab('tactics')}
              className={`flex min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                activeTab === 'tactics'
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass className="hidden sm:block h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">전술·시너지</span>
                <span className="hidden sm:inline">통합 전술 &amp; 시너지</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('condition')}
              className={`flex min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                activeTab === 'condition'
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <HeartPulse className="hidden sm:block h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">부상·사기</span>
                <span className="hidden sm:inline">부상 · 체력 · 사기</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('attributes')}
              className={`flex min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                activeTab === 'attributes'
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radar className="hidden sm:block h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">능력치·루트</span>
                <span className="hidden sm:inline">세부 능력치 &amp; 득점 루트</span>
              </span>
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          data-swipe-body
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 pb-8 sm:pb-9 space-y-5"
        >
          {activeTab === 'condition' ? (
            <InjuryMoraleGuideContent />
          ) : activeTab === 'attributes' ? (
            <AttributeRoutesGuideContent />
          ) : (
            <>
              {/* Section 1: Unified 2-Stage Tactical Matchup */}
              <section className="space-y-2.5">
                <div className="hud-title text-[13px]">
                  1. 현실 축구형 통합 전술 수싸움 (2단계 평가)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      1단계 · 내부 전술 완성도 (0~100%)
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      선택한 전술을 현재{' '}
                      <strong className="text-slate-200">
                        포메이션×전술 구조(35%) · 선발 11인 세부 능력치/스타일(45%) ·
                        감독 스타일/OVR(20%)
                      </strong>
                      로 얼마나 구현할 수 있는지 평가합니다. 스쿼드와 맞지 않는
                      억지 전술은 수행력이 하락합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      2단계 · 5대 경기 구역 맞대결
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      양 팀의 전체 라인업이{' '}
                      <strong className="text-slate-200">
                        중원 주도권 · 측면 공간 · 뒷공간·전환 · 박스·공중볼 · 압박·탈압박
                      </strong>{' '}
                      5개 구역에서 부딪혀 A/M/D(각 ±2.9), 임계치 xG(최대 +{ZONE_XG_BONUS_MAX}),
                      상대 xG 억제(최대 -{ZONE_OPP_XG_PENALTY_MAX}), 점유율(구역 우세만큼)에 직접 반영됩니다.
                    </p>
                  </div>
                </div>
              </section>

              {/* Section 2: 9 Formations Overview */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--sky text-[13px] tabular-nums">
                  2. {FORMATION_LIST.length}종 포메이션 전술 특성
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                  {FORMATION_LIST.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-lg border border-line bg-canvas p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="min-w-0 font-extrabold text-white">
                          {f.name}
                        </span>
                        <span className="hud-chip shrink-0 text-emerald-300">
                          {f.shortTag}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-400 leading-snug">
                        {f.strengthSummary}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Section 3: Strict 4-Pillar Synergy & Separated Manager Compatibility */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--gold text-[13px]">
                  3. 선수 시너지 4원칙 (2/4/8선 → +1/+2/+3) &amp; 감독 궁합 ★+1
                </div>
                <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-3 text-[11px]">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-md bg-panel p-2.5 space-y-1">
                      <div className="font-bold text-emerald-300">
                        ① 같은 팀 · 전 소속팀 (1선)
                      </div>
                      <p className="text-slate-400">
                        현재 동일 소속 구단 또는 과거 공식 1군 커리어상 같은 구단
                        인연 시 연결됩니다.
                      </p>
                    </div>
                    <div className="rounded-md bg-panel p-2.5 space-y-1">
                      <div className="font-bold text-sky-300">
                        ② 같은 국적 (1선)
                      </div>
                      <p className="text-slate-400">
                        인접 슬롯에 동일 국적 선수를 배치하면 국적 케미선이
                        연결됩니다.
                      </p>
                    </div>
                    <div className="rounded-md bg-panel p-2.5 space-y-1">
                      <div className="font-bold text-amber-300">
                        ③ 스타일 궁합 (1선)
                      </div>
                      <p className="text-slate-400">
                        {COMPLEMENTARY_STYLE_PAIRS.slice(0, 2)
                          .map(([s1, s2]) => `${PLAYSTYLES[s1]?.shortName ?? s1}↔${PLAYSTYLES[s2]?.shortName ?? s2}`)
                          .join(', ')}{' '}
                        등 서로 보완하는 스타일이 붙으면 연결됩니다.
                      </p>
                    </div>
                    <div className="rounded-md bg-panel p-2.5 space-y-1">
                      <div className="font-bold text-purple-300">
                        ④ 엘리트 페어 OVR {ELITE_PAIR_MIN_OVR}+ (1선)
                      </div>
                      <p className="text-slate-400">
                        인접한 두 선수 모두 기본 OVR {ELITE_PAIR_MIN_OVR} 이상일
                        때 엘리트 시너지선이 연결됩니다.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-line pt-3 leading-relaxed text-slate-300">
                    <strong className="text-amber-300">
                      ★ 감독 궁합 &amp; 철학 (독립 보정):
                    </strong>{' '}
                    선수 시너지(2/4/8선 → 최대 +3)와 별개로 감독 궁합 일치 선수
                    모두 <strong className="text-emerald-300">+1</strong>(개인
                    최대 총 +4 · 노란 별 ★ 표시)을 받습니다. 전술형 감독은 그룹별
                    목표 인원({getPhilosophyTargetSummary('builder')})과 ★추천 전술에 따라 팀 A/M/D가 실시간 상승하며,
                    스페셜리스트 감독은 포지션·하프타임·교체·빅매치·언더독·세트피스에서
                    고유 특색을 발휘합니다.
                  </div>

                  <div className="border-t border-line pt-3">
                    <div className="mb-1.5 text-[11px] font-bold tabular-nums text-slate-300">
                      스타일 궁합 전체 조합 ({COMPLEMENTARY_STYLE_PAIRS.length}쌍)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {COMPLEMENTARY_STYLE_PAIRS.map(([s1, s2], i) => (
                        <span
                          key={i}
                          className="hud-chip"
                        >
                          <span className="text-emerald-300">
                            {PLAYSTYLES[s1]?.shortName ?? s1}
                          </span>
                          <span className="text-slate-500">+</span>
                          <span className="text-sky-300">
                            {PLAYSTYLES[s2]?.shortName ?? s2}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 4: AI Managers & Halftime Mind-Games */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--crimson text-[13px]">
                  4. 상대 감독 역량(OVR) &amp; 하프타임 실시간 수싸움
                </div>
                <div className="rounded-lg border border-line bg-canvas p-3 text-[11px] text-slate-400 space-y-1.5 leading-relaxed">
                  <p>
                    • 유럽 5대 리그 {clubCount}구단, UCL {uclExtCount}구단, 명예의
                    전당 {historicalCount}팀 전부에 실제 감독의{' '}
                    <strong className="text-slate-200">
                      지휘력 OVR(70~99)
                    </strong>
                    과 <strong className="text-slate-200">전술 스타일</strong>이
                    적용됩니다.
                  </p>
                  <p>
                    • 하프타임에 상대 감독도 전반 스코어·xG·5대 구역 열세를
                    읽고{' '}
                    <strong className="text-slate-200">
                      포메이션 전환 · 전술 변경 · 벤치 교체(최대 2명)
                    </strong>
                    를 능동적으로 시도합니다. 명장(OVR 88+)일수록 날카롭고 적극적인
                    카운터를 날립니다.
                  </p>
                  <p>
                    • 수석코치의 하프타임 조언은{' '}
                    <strong className="text-slate-200">
                      전반 데이터 기준의 유력한 관점
                    </strong>
                    이며, 상대 감독이 후반에 역으로 전술을 비틀 수 있으므로 100%
                    확정 정답이 아닙니다.
                  </p>
                </div>
              </section>

              {/* Section 5: Player-Centric Tactics */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--sky text-[13px] tabular-nums">
                  5. 선수 중심 전술 ({PLAYER_ROLE_IDS.length}종 개별 역할 · 중심축 · 세트피스 · 교체 정책)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      개별 역할 (최대 {MAX_INDIVIDUAL_ROLES}명) &amp; 2단계 적합도
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      핵심 능력치(65%) + 보조 능력치(35%)로 <strong className="text-slate-200">S~D 등급</strong>을 산출하며, 핵심 스탯이{' '}
                      <strong className="text-rose-300">{BOTTLENECK_THRESHOLD} 미만</strong>이면 결함 페널티가 적용됩니다. 플레이스타일 친화(
                      <strong className="text-emerald-300">+{PLAYSTYLE_AFFINITY_BONUS}</strong>)·상충(
                      <strong className="text-rose-300">{PLAYSTYLE_CONFLICT_PENALTY}</strong>)과 포지션 적합도가 함께 반영됩니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      IP/OOP 트레이드오프 &amp; 조합 시너지
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      모든 역할은 공격(IP) 이득과 수비·체력(OOP) 부담이 공존합니다.{' '}
                      <strong className="text-emerald-300">오버래핑 WB + 홀딩 앵커/커버링 CB</strong>는 뒷공간 노출을 60% 상쇄하지만, 커버 없이 양쪽 오버래핑을 동시에 쓰면 역습 경고가 발동합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      상대 대면 매치업 &amp; 팀 중심축 (최대 1명)
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      경기 전 <strong className="text-slate-200">실제 상대 선발 11명</strong>과 내 역할·중심축을 실시간 대조합니다. 공격 중심축(피니시/플레이메이킹/측면 크랙)은 체력 소모가 +15% 늘어나며 상대 명장의 집중 마크 대상이 될 수 있습니다. 수비 중심축 <strong className="text-sky-300">라인 지휘</strong>(골키퍼도 가능 · +6%)와 <strong className="text-sky-300">방파제</strong>(+12%)는 덜 지치고 전담 마크를 받지 않습니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      세트피스 전담 키커 &amp; 교체 운용 정책
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      <strong className="text-slate-200">PK · 직접 FK · 코너킥</strong> TOP 3 추천 키커를 한 번에 지정할 수 있습니다. 교체 정책은 빈도(보수적/밸런스/적극)·우선순위(체력/승부수/유스) 및{' '}
                      <strong className="text-emerald-300">보호 잠금(최대 {MAX_PROTECTED_PLAYERS}명 · 체력 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}%↓ 시 자동 해제)</strong>을 지원합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      전술 · 포메이션 · 역할 3중 공명 &amp; 역할 호흡
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      팀 전술·포메이션 구조와 역할이 맞물리면 <strong className="text-emerald-300">공명 보너스</strong>가, 어긋나면(예: 측면 공략에 인버티드 FB+인사이드 FW, 3백 단독 WB 인버티드) 대칭 <strong className="text-rose-300">불협화음 페널티</strong>가 적용됩니다. 새 역할은 <strong className="text-sky-300">호흡 75%</strong>로 시작해 선발 3경기 만에 100%에 도달합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      연령 개방형 역할 성장 &amp; 실전 스타일 해금
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      유망주(21↓)·전성기 도약(22~26세)·늦게 핀 꽃(27~29세 OVR 84↓)이 역할을 맡아 뛰면 핵심 세부능력치가 성장합니다(시즌 +3·단일 +2·통산 +6·비유스 OVR 시즌 +1 상한, OVR 88+/30세+ 제외).{' '}
                      <strong className="text-amber-200">11G+ · 품질 숙련 13.5(유망주 11.25) · 평균 7.10+ · 역할군 임팩트</strong> 3중 게이트 통과 시 역할 고유 플레이스타일 1개를 해금합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      GK 개별 역할 2종 (스위퍼 키퍼 · 라인 샷스토퍼)
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      <strong className="text-cyan-200">스위퍼 키퍼</strong>(KIC·POS·IQ)는 높은 위치에서 뒷공간을 먼저 걷어내고 짧은 빌드업에 가담합니다.{' '}
                      <strong className="text-indigo-200">라인 샷스토퍼</strong>(REF·DIV·HAN)는 골라인을 지키며 반사 선방·안전한 롱 클리어를 맡습니다. GK 역할은 골키퍼 능력치로 성장합니다.
                    </p>
                  </div>
                  <div className="rounded-lg border border-line bg-canvas p-3 space-y-1.5">
                    <div className="font-extrabold text-white">
                      역할 상성 카운터 &amp; {FOCAL_STREAK_READ_THRESHOLD}연속 중심축 견제
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      상대 감독도 선발에 개별 역할·중심축을 씁니다. <strong className="text-emerald-300">상성 우위</strong> 역할(예: 커버링 CB ▶ 배후 침투 ST, 홀딩 앵커 ▶ 프리롤 10번)로 맞서면 승부처를 잡습니다. 같은 중심축을{' '}
                      <strong className="text-rose-300">{FOCAL_STREAK_READ_THRESHOLD}경기 연속</strong> 쓰면 OVR {FOCAL_STREAK_READ_MIN_OVR}+ 감독이 동선을 읽어 중심축 효과가 35~65% 줄어듭니다. 전체 상성표는 선수 중심 전술의 <strong className="text-sky-300">📖 역할·상성 가이드</strong>에 있습니다.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function TacticsGuideModal({
  open,
  onClose,
  initialTab = 'tactics',
}: TacticsGuideModalProps) {
  useBodyScrollLock(open);
  if (!open) return null;
  return (
    <TacticsGuideModalInner
      key={initialTab}
      onClose={onClose}
      initialTab={initialTab}
    />
  );
}
