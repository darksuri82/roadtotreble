import { Compass, HeartPulse, Radar, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import { HISTORICAL_BENCHMARK_TEAMS } from '../../data/historicalTeams';
import { getPhilosophyTargetSummary } from '../../data/managerTraits';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  AI_ACE_MARK_MIN_OVR,
  FOCAL_STREAK_READ_MIN_OVR,
  FOCAL_STREAK_READ_THRESHOLD,
} from '../../engine/aiPlayerTacticsEngine';
import {
  COMPLEMENTARY_STYLE_PAIRS,
  ELITE_PAIR_MIN_OVR,
  HOMEGROWN_MENTOR_MIN_AGE,
  HOMEGROWN_MENTOR_MIN_OVR,
} from '../../engine/chemistryEngine';
import { ALL_CLUBS_WITH_LEAGUE } from '../../engine/dataLoader';
import {
  BOTTLENECK_THRESHOLD,
  DEFENSIVE_FOCAL_STAMINA_MULT,
  FOCAL_POINT_STAMINA_MULT,
  PLAYSTYLE_AFFINITY_BONUS,
  PLAYSTYLE_CONFLICT_PENALTY,
} from '../../engine/playerRoleTacticsEngine';
import {
  ROLE_DEV_MAX_ELIGIBLE_AGE,
  ROLE_DEV_MAX_ELIGIBLE_OVR,
  ROLE_DEV_SEASON_STAT_CAP,
  ROLE_MASTERY_MIN_AVG_RATING,
  ROLE_MASTERY_MIN_MATCHES,
} from '../../engine/roleDevelopmentEngine';
import { ZONE_OPP_XG_PENALTY_MAX, ZONE_XG_BONUS_MAX } from '../../engine/unifiedTacticsEngine';
import { UCL_EXTERNAL_TEAMS } from '../../engine/uclEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useTabSwipeAndKeys } from '../../hooks/useTabSwipeAndKeys';
import {
  MAX_INDIVIDUAL_ROLES,
  PLAYER_ROLE_IDS,
  PROTECTED_STAMINA_OVERRIDE_THRESHOLD,
} from '../../types/tactics';
import { AttributeRoutesGuideContent } from '../guide/AttributeRoutesGuideContent';
import { GuideRule, GuideRules } from '../guide/GuideRules';
import { InjuryMoraleGuideContent } from '../guide/InjuryMoraleGuideContent';
import { keepScoreTogether } from '../../utils/numberFormat';

type TacticsGuideTab = 'tactics' | 'condition' | 'attributes';
const TACTICS_GUIDE_TABS: readonly TacticsGuideTab[] = [
  'tactics',
  'condition',
  'attributes',
];

/** 1.15 -> 15 */
const extraPct = (mult: number) => Math.round((mult - 1) * 100);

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
              전술 도감
            </h2>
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
              className={`flex min-h-9 min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                activeTab === 'tactics'
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass className="hidden sm:block h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">전술·시너지</span>
                <span className="hidden sm:inline">전술과 시너지</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('condition')}
              className={`flex min-h-9 min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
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
              className={`flex min-h-9 min-w-0 items-center justify-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                activeTab === 'attributes'
                  ? 'bg-emerald-500/10 text-emerald-200 border-emerald-500/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radar className="hidden sm:block h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">능력치·득점</span>
                <span className="hidden sm:inline">세부 능력치와 득점</span>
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
              {/* Section 1: how a tactic works */}
              <section className="space-y-2.5">
                <div className="hud-title text-[13px]">1. 전술이 통하는 방식</div>
                <GuideRules>
                  <GuideRule name="전술 완성도">
                    포메이션이 전술과 맞는지 35%, 선발 11명의 능력치와 스타일 45%, 감독 20%로 매깁니다. 스쿼드와 안 맞는 전술은
                    그만큼 덜 통합니다.
                  </GuideRule>
                  <GuideRule name="다섯 구역 싸움">
                    중원, 측면, 전환(뒷공간), 박스, 압박 다섯 곳에서 맞붙습니다. 앞선 구역이 많을수록 우리 전력과 점유율이 오르고 찬스가
                    늘어납니다.
                  </GuideRule>
                </GuideRules>
                <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] tabular-nums">
                  <div className="rounded-md bg-canvas px-2 py-1.5">
                    <div className="text-slate-400">공격·중원·수비</div>
                    <div className="font-mono font-bold text-slate-100">각 ±2.9</div>
                  </div>
                  <div className="rounded-md bg-canvas px-2 py-1.5">
                    <div className="text-slate-400">내 팀 xG</div>
                    <div className="font-mono font-bold text-emerald-300">최대 +{ZONE_XG_BONUS_MAX}</div>
                  </div>
                  <div className="rounded-md bg-canvas px-2 py-1.5">
                    <div className="text-slate-400">상대 xG</div>
                    <div className="font-mono font-bold text-emerald-300">최대 -{ZONE_OPP_XG_PENALTY_MAX}</div>
                  </div>
                </div>
              </section>

              {/* Section 2: Formations Overview */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--sky text-[13px] tabular-nums">
                  2. 포메이션 {FORMATION_LIST.length}종
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                  {FORMATION_LIST.map((f) => (
                    <div key={f.id} className="rounded-md bg-canvas p-2.5 space-y-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="min-w-0 font-extrabold text-white">{f.name}</span>
                        <span className="shrink-0 font-semibold text-emerald-300">{f.shortTag}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{keepScoreTogether(f.strengthSummary)}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Section 3: Synergy lines & manager fit */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--gold text-[13px]">3. 시너지 다섯 가지와 감독 궁합</div>
                <p className="text-[11px] text-slate-300">
                  붙어 선 두 선수가 아래 조건에 맞으면 선이 하나씩 이어집니다. 한 선수에게 2 / 4 / 8선이 모이면 OVR이{' '}
                  <strong className="whitespace-nowrap text-emerald-300">+1 / +2 / +3</strong> 오릅니다.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-md bg-canvas p-2.5">
                    <div className="font-bold text-emerald-300">구단</div>
                    <p className="mt-0.5 text-slate-400">지금 같은 팀이거나, 예전에 1군에서 같은 팀에 있던 사이</p>
                  </div>
                  <div className="rounded-md bg-canvas p-2.5">
                    <div className="font-bold text-slate-100">성골</div>
                    <p className="mt-0.5 text-slate-400">
                      우리 유스 출신이 같은 유스 출신, {HOMEGROWN_MENTOR_MIN_AGE}세 이상 OVR {HOMEGROWN_MENTOR_MIN_OVR}+ 선배,
                      함께 감독 궁합이 맞는 동료와 이웃할 때
                    </p>
                  </div>
                  <div className="rounded-md bg-canvas p-2.5">
                    <div className="font-bold text-sky-300">국적</div>
                    <p className="mt-0.5 text-slate-400">국적이 같은 선수끼리</p>
                  </div>
                  <div className="rounded-md bg-canvas p-2.5">
                    <div className="font-bold text-amber-300">스타일</div>
                    <p className="mt-0.5 text-slate-400">
                      {COMPLEMENTARY_STYLE_PAIRS.slice(0, 2)
                        .map(([s1, s2]) => `${PLAYSTYLES[s1]?.shortName ?? s1}↔${PLAYSTYLES[s2]?.shortName ?? s2}`)
                        .join(', ')}
                      처럼 서로 돕는 스타일 ({COMPLEMENTARY_STYLE_PAIRS.length}쌍)
                    </p>
                  </div>
                  <div className="rounded-md bg-canvas p-2.5">
                    <div className="font-bold text-purple-300">{ELITE_PAIR_MIN_OVR}+</div>
                    <p className="mt-0.5 text-slate-400">둘 다 기본 OVR {ELITE_PAIR_MIN_OVR} 이상</p>
                  </div>
                </div>

                <GuideRules>
                  <GuideRule name={<span className="text-amber-300">★ 감독 궁합</span>}>
                    감독과 맞는 선수는 OVR이 <strong className="text-emerald-300">+1</strong> 더 오릅니다. 시너지와 합치면 한 선수에
                    최대 +4입니다.
                  </GuideRule>
                  <GuideRule name="전술형 감독">
                    맞는 선수가 목표 인원({getPhilosophyTargetSummary('builder')})에 가까울수록 팀 전력이 오릅니다. ★ 추천 전술까지
                    쓰면 더 큽니다.
                  </GuideRule>
                  <GuideRule name="스페셜리스트 감독">
                    하프타임, 교체, 강팀전, 세트피스처럼 정해진 상황에서 강해집니다.
                  </GuideRule>
                </GuideRules>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold tabular-nums text-slate-300">
                    스타일 궁합 전체 ({COMPLEMENTARY_STYLE_PAIRS.length}쌍)
                  </div>
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
                    {COMPLEMENTARY_STYLE_PAIRS.map(([s1, s2], i) => (
                      <li key={i} className="min-w-0 truncate text-slate-400">
                        <span className="text-emerald-300">{PLAYSTYLES[s1]?.shortName ?? s1}</span>
                        {' + '}
                        <span className="text-sky-300">{PLAYSTYLES[s2]?.shortName ?? s2}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Section 4: Opposing managers & half time */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--crimson text-[13px]">4. 상대 감독과 하프타임</div>
                <GuideRules>
                  <GuideRule name="상대 감독">
                    5대 리그 {clubCount}구단, UCL {uclExtCount}구단, 역대 강팀 {historicalCount}팀에 실제 감독이 있습니다. 감독
                    OVR(73~99)과 즐겨 쓰는 전술이 저마다 다릅니다.
                  </GuideRule>
                  <GuideRule name="상대의 하프타임">
                    밀리는 팀은 포메이션이나 전술을 바꾸고 최대 2명을 교체합니다. 감독 OVR 88 이상이면 더 과감합니다.
                  </GuideRule>
                  <GuideRule name="수석코치 조언">
                    전반 기록만 보고 하는 말입니다. 상대가 후반에 판을 바꾸면 빗나가기도 합니다.
                  </GuideRule>
                </GuideRules>
              </section>

              {/* Section 5: Player-Centric Tactics */}
              <section className="space-y-2.5">
                <div className="hud-title hud-title--sky text-[13px] tabular-nums">
                  5. 선수 중심 전술 (역할 {PLAYER_ROLE_IDS.length}종)
                </div>
                <GuideRules>
                  <GuideRule name={`개별 역할 (최대 ${MAX_INDIVIDUAL_ROLES}명)`}>
                    핵심 능력치 65%, 보조 능력치 35%로 S~D 등급을 매깁니다. 핵심이{' '}
                    <strong className="text-rose-300">{BOTTLENECK_THRESHOLD}</strong>보다 낮으면 크게 깎이고, 플레이스타일이 맞으면{' '}
                    <strong className="text-emerald-300">+{PLAYSTYLE_AFFINITY_BONUS}</strong>, 어긋나면{' '}
                    <strong className="text-rose-300">{PLAYSTYLE_CONFLICT_PENALTY}</strong>점입니다.
                  </GuideRule>
                  <GuideRule name="역할의 대가">
                    공격에 나서면 뒤가 빕니다. 오버래핑 윙백은 홀딩 앵커나 커버링 스토퍼와 함께 쓰면 뒷공간 부담이 60% 줄어듭니다.
                  </GuideRule>
                  <GuideRule name="팀 중심축 (최대 1명)">
                    공격 중심축은 체력을 {extraPct(FOCAL_POINT_STAMINA_MULT)}% 더 쓰고, 감독 OVR {AI_ACE_MARK_MIN_OVR} 이상인 팀이
                    전담 마크를 붙입니다. 수비 중심축은 <strong className="text-sky-300">라인 지휘</strong>가{' '}
                    {extraPct(DEFENSIVE_FOCAL_STAMINA_MULT.line_marshal)}%,{' '}
                    <strong className="text-sky-300">방파제</strong>가 {extraPct(DEFENSIVE_FOCAL_STAMINA_MULT.breakwater)}%를 더 쓰고
                    전담 마크는 받지 않습니다.
                  </GuideRule>
                  <GuideRule name="키커">
                    PK, 직접 프리킥, 코너킥 키커를 추천 명단에서 고릅니다.
                  </GuideRule>
                  <GuideRule name="건너뛴 경기의 교체">
                    지친 선수부터 세 명에서 다섯 명을 바꿉니다. 훈련장에서 키우는 선수는 체력이 {PROTECTED_STAMINA_OVERRIDE_THRESHOLD}% 밑으로 떨어지지 않으면 끝까지 뜁니다.
                  </GuideRule>
                  <GuideRule name="전술과의 어울림">
                    역할이 팀 전술, 포메이션과 맞으면 이득이고 어긋나면 손해입니다. 새 역할은 75%로 시작해 선발 3경기면 몸에 뱁니다.
                  </GuideRule>
                  <GuideRule name="역할로 크는 선수">
                    {ROLE_DEV_MAX_ELIGIBLE_AGE}세 이하, OVR {ROLE_DEV_MAX_ELIGIBLE_OVR} 이하 선수는 역할을 맡아 뛰면 핵심 능력치가
                    오릅니다(한 시즌 최대 +{ROLE_DEV_SEASON_STAT_CAP}). {ROLE_MASTERY_MIN_MATCHES}경기 이상 평균 평점{' '}
                    {ROLE_MASTERY_MIN_AVG_RATING.toFixed(2)}을 지키며 활약을 쌓으면 플레이스타일도 하나 얻습니다.
                  </GuideRule>
                  <GuideRule name="골키퍼 역할">
                    <strong className="text-cyan-200">스위퍼 키퍼</strong>는 박스 밖까지 나와 뒷공간을 끊고 빌드업에 가담합니다.{' '}
                    <strong className="text-indigo-200">라인 샷스토퍼</strong>는 골라인을 지키며 반사 선방을 노립니다.
                  </GuideRule>
                  <GuideRule name="역할 상성">
                    커버링 스토퍼는 배후 침투 스트라이커를, 홀딩 앵커는 프리롤 플레이메이커를 잡습니다. 전체 상성표는 선수 중심 전술의{' '}
                    <strong className="text-sky-300">역할·상성 가이드</strong>에 있습니다.
                  </GuideRule>
                  <GuideRule name="읽히는 중심축">
                    같은 중심축을 <strong className="text-rose-300">{FOCAL_STREAK_READ_THRESHOLD}경기 연속</strong> 쓰면 감독 OVR{' '}
                    {FOCAL_STREAK_READ_MIN_OVR} 이상인 팀이 읽습니다. 효과가 35~65% 줄어듭니다.
                  </GuideRule>
                </GuideRules>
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
