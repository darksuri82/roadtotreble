import {
  Newspaper,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Coins,
  Crown,
  Eye,
  Flame,
  HelpCircle,
  House,
  Pause,
  Play,
  ShieldCheck,
  SkipForward,
  Smartphone,
  X,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  DRAFT_BUDGET_CAP_M,
  FFP_TIER1_MAX_EXCESS_RATIO,
  LEGEND_FLAT_DRAFT_COST_M,
} from '../../engine/budgetEngine';
import {
  AWAKENING_FULL_SYNERGY_MIN_LINES,
  AWAKENING_PACE_MATCHES,
  FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR,
  HOMEGROWN_FOCUSED_DEV_ACCEL_PCT,
} from '../../engine/awakeningEngine';
import { CLUB_TIER_ORDER, CLUB_TIER_PROFILES } from '../../engine/clubTierEngine';
import { ELITE_PAIR_MIN_OVR } from '../../engine/chemistryEngine';
import { MASTERY_DEFINITIONS } from '../../data/masteryCodex';
import { MANAGER_TRAITS, PHILOSOPHY_TARGET_MAX, PHILOSOPHY_TARGET_MIN } from '../../data/managerTraits';
import { DEFAULT_ROULETTE_LEGEND_RATE } from '../../engine/draftEngine';
import {
  ADAPTATION_HISTORY_WINDOW,
  EXPOSURE_DANGER_THRESHOLD,
} from '../../engine/tacticalAdaptationEngine';
import type { ClubTier } from '../../types/clubBusiness';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { josa } from '../../utils/josa';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { ChronicleVignette } from '../dynasty/chronicle/ChronicleVignette';
import { openSystemGuide } from './guideNavigation';
import { formatSignedEuroM } from '../../utils/numberFormat';

const TRAIT_COUNT = Object.keys(MANAGER_TRAITS).length;
const BUILDER_TRAIT_COUNT = Object.values(MANAGER_TRAITS).filter((t) => t.category === 'builder').length;

export const SOLO_TUTORIAL_STORAGE_KEY = 'rtt_solo_tutorial_dismissed_v1';

export function isSoloTutorialDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOLO_TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoloTutorialDismissed(dismissed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (dismissed) {
      window.localStorage.setItem(SOLO_TUTORIAL_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SOLO_TUTORIAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

interface TutorialStepSpec {
  id: string;
  shortLabel: string;
  headline: string;
  bullets: string[];
  visual: ReactNode;
}

const STEP1_FLOW: Array<{ step: string; title: string; sub: string; tone: string; label: string }> = [
  { step: '1단계', title: '드래프트', sub: `16인 · €${CLUB_TIER_PROFILES.small.draftCapM}~${DRAFT_BUDGET_CAP_M}M`, tone: 'border-emerald-500/50', label: 'text-emerald-300' },
  { step: '2단계', title: '5대 리그', sub: '4위까지 UCL 진출', tone: 'border-sky-400/45', label: 'text-sky-300' },
  { step: '3단계', title: '자국 컵', sub: '단판 토너먼트', tone: 'border-rose-400/45', label: 'text-rose-300' },
  { step: '4단계', title: '챔피언스리그', sub: '36팀 리그 페이즈 · 토너먼트', tone: 'border-sky-400/70', label: 'text-sky-300' },
];

function Step1Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3 sm:p-4">
      <ol
        className="grid grid-cols-2 gap-2 sm:grid-cols-5"
        aria-label="드래프트에서 리그, 자국 컵, 챔피언스리그, 트레블과 왕조로 이어지는 시즌 흐름"
      >
        {STEP1_FLOW.map((item) => (
          <li key={item.step} className={`rounded-md border bg-panel px-2 py-2.5 text-center ${item.tone}`}>
            <div className={`text-[10px] font-bold ${item.label}`}>{item.step}</div>
            <div className="mt-1 text-[13px] font-extrabold leading-tight text-white break-keep">{item.title}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-slate-400 break-keep">{item.sub}</div>
          </li>
        ))}
        <li className="col-span-2 rounded-md border border-amber-400/70 bg-amber-500/[0.07] px-2 py-2.5 text-center sm:col-span-1">
          <div className="text-[10px] font-extrabold text-amber-300">★ 목표</div>
          <div className="mt-1 text-[13px] font-black leading-tight text-amber-100 break-keep">트레블</div>
          <div className="mt-0.5 text-[11px] leading-snug text-amber-200/90 break-keep">세 대회 모두 우승</div>
        </li>
      </ol>
      <p className="mt-2.5 text-center text-[11px] font-semibold text-slate-400 break-keep">
        시즌 1을 마치면 같은 팀으로 시즌 3까지 이어 갑니다
      </p>

      {/* v14.0.0: 커리어 밖의 16강 토너먼트와 마스터리 도감 */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2.5 rounded-md bg-panel px-2.5 py-2">
          <PixelRelicSvg id="mixed_cup_trophy" size={24} className="shrink-0" />
          <div className="min-w-0">
            <div className="text-[12px] font-extrabold text-white break-keep">16강 토너먼트</div>
            <div className="text-[11px] leading-snug text-slate-400 break-keep">네 번 이기면 우승</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-md bg-panel px-2.5 py-2">
          <PixelRelicSvg id="story_book" size={24} className="shrink-0" />
          <div className="min-w-0">
            <div className="text-[12px] font-extrabold text-white break-keep">마스터리 도감</div>
            <div className="text-[11px] leading-snug text-slate-400 break-keep">목표 {MASTERY_DEFINITIONS.length}가지와 꾸미기</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step2Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        {/* Real Pixel Manager Portrait + Traits */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 flex items-center gap-3">
          <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-md bg-raised">
            <PixelManagerAvatar
              clubPrimaryColor="#10b981"
              clubSecondaryColor="#ecfdf5"
              size={48}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="hud-chip border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                감독 특성 {TRAIT_COUNT}종
              </span>
              <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
                ★ 추천 전술
              </span>
            </div>
            <div className="rounded-md bg-sky-500/10 px-2 py-1 text-[11px] flex items-center justify-between gap-2">
              <span className="font-bold text-white">전술형 ({BUILDER_TRAIT_COUNT}종)</span>
              <span className="font-mono text-[10px] font-bold text-sky-300 whitespace-nowrap">목표 {PHILOSOPHY_TARGET_MIN}~{PHILOSOPHY_TARGET_MAX}명</span>
            </div>
            <div className="rounded-md bg-amber-500/8 px-2 py-1 text-[11px] flex items-center justify-between gap-2">
              <span className="font-bold text-white">스페셜리스트 ({TRAIT_COUNT - BUILDER_TRAIT_COUNT}종)</span>
              <span className="font-mono text-[10px] font-bold text-amber-300 whitespace-nowrap">정해진 상황</span>
            </div>
          </div>
        </div>

        {/* Synergy Result Card */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-300">감독과 맞는 선수</span>
            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
              +1 <span className="text-amber-300">★</span>
            </span>
          </div>
          <div className="rounded-md bg-raised p-2 space-y-1 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">선수 한 명마다</span>
              <span className="font-bold text-amber-300">★ OVR +1</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">목표 인원에 가까울수록</span>
              <span className="font-bold text-emerald-300">팀 전력 상승</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">2D 경기</span>
              <span className="font-semibold text-sky-300">감독 색깔대로 움직임</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const TIER_CARD_TONE: Record<ClubTier, string> = {
  small: 'border-amber-400/50',
  mid: 'border-sky-400/40',
  big: 'border-line-strong',
};

/** v12.89: the pick on the first screen. v12.91: the manager's phone — a text with its answers, and the club desk */
function ClubTierVisual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3 sm:p-4 space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center tabular-nums">
        {CLUB_TIER_ORDER.map((id) => {
          const p = CLUB_TIER_PROFILES[id];
          return (
            <div key={id} className={`rounded-md border bg-panel px-1 py-2 ${TIER_CARD_TONE[id]}`}>
              <div className="text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap">{p.label}</div>
              <div className="mt-0.5 font-display text-base sm:text-lg font-black text-emerald-300">€{p.draftCapM}M</div>
              <div className="text-[10px] text-slate-400 break-keep">{p.boardTargetSummary}</div>
              {p.rankingEligible && (
                <span className="mt-1 inline-block rounded border border-amber-400/50 bg-amber-500/12 px-1 py-px text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                  글로벌 랭킹
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="rounded-md bg-panel p-2.5" aria-hidden="true">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-white">
            <Smartphone className="h-3.5 w-3.5 text-slate-300" />
            감독 핸드폰
          </span>
          <span className="rounded-full bg-rose-600 px-1.5 text-[11px] font-black leading-4 text-white">1</span>
        </div>
        <div className="mt-2 grid grid-cols-3 border-b border-line text-center text-[11px]">
          <span className="border-b-2 border-emerald-500 pb-1 font-extrabold text-white">메시지</span>
          <span className="pb-1 font-semibold text-slate-400">구단 업무</span>
          <span className="pb-1 font-semibold text-slate-400">구단 현황</span>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-bold text-slate-200">주장</span>
              <span className="text-slate-500">다음 경기 전까지 답장</span>
            </div>
            <p className="rounded-lg rounded-tl-sm bg-raised px-2.5 py-1.5 text-slate-200 break-keep">
              4연승 하더니 훈련 시작이 3분씩 늦어집니다. 인사하고 장난치느라요. 사실 저도 그랬습니다.
            </p>
            <div className="flex justify-between gap-2 rounded-md border border-line-strong px-2.5 py-1.5 text-slate-200">
              <span className="font-bold">다시 0-0부터</span>
              <span className="text-slate-400">방심 경계</span>
            </div>
          </div>
          <div className="space-y-1 text-[11px]">
            <div className="font-bold text-slate-200">구단 업무</div>
            {[
              ['스폰서', '선급금 · 보너스 협상'],
              ['친선', '경기 수입, 선발은 피로'],
              ['유스', '스카우트하고 팔기'],
            ].map(([name, note]) => (
              <div key={name} className="flex items-baseline justify-between gap-2 rounded bg-raised px-2.5 py-1.5">
                <span className="font-bold text-emerald-300">{name}</span>
                <span className="text-slate-400">{note}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Step3Visual() {
  const tier2CapM = Math.round(
    DRAFT_BUDGET_CAP_M * (1 + FFP_TIER1_MAX_EXCESS_RATIO),
  );
  const sampleBaseM = 620;
  const sampleProjectedM = sampleBaseM + LEGEND_FLAT_DRAFT_COST_M;
  const sampleLeftTier1M = Math.max(0, DRAFT_BUDGET_CAP_M - sampleProjectedM);
  const sampleLeftTier2M = Math.max(0, tier2CapM - sampleProjectedM);
  // same track scale as the real draft bar, so the marks line up with the numbers
  const trackPct = (m: number) => `${((m / (DRAFT_BUDGET_CAP_M * 1.28)) * 100).toFixed(1)}%`;
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-3">
      {/* Real-Styled In-Game Draft Budget Slider Preview */}
      <div className="rounded-md border border-sky-400/35 bg-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-extrabold text-white">드래프트 예산</span>
            <span className="font-black text-white">
              €{sampleBaseM}M <span className="text-slate-400 font-bold">/ €{DRAFT_BUDGET_CAP_M}M</span>
            </span>
            <span className="rounded border border-sky-400/45 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 whitespace-nowrap">
              미리 본 클래식 {formatSignedEuroM(LEGEND_FLAT_DRAFT_COST_M)} → €{sampleProjectedM}M
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-200 whitespace-nowrap">
            <Coins className="w-3 h-3 text-emerald-300" />
            이월 €{Math.round(sampleLeftTier1M * CLUB_TIER_PROFILES.big.draftCarryRate)}M
          </span>
        </div>
        {/* Track with base + preview segment + 100% amber & 115% rose markers */}
        <div className="relative h-2.5 w-full rounded-full bg-canvas border border-line overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-emerald-500"
            style={{ width: trackPct(sampleBaseM) }}
          />
          <div
            className="absolute inset-y-0 bg-sky-400"
            style={{ left: trackPct(sampleBaseM), width: trackPct(LEGEND_FLAT_DRAFT_COST_M) }}
          />
          <div
            className="absolute inset-y-0 w-0.5 bg-amber-300"
            style={{ left: trackPct(DRAFT_BUDGET_CAP_M) }}
          />
          <div
            className="absolute inset-y-0 w-0.5 bg-rose-400"
            style={{ left: trackPct(tier2CapM) }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 font-bold text-amber-200 whitespace-nowrap">
              예산(€{DRAFT_BUDGET_CAP_M}M)까지 €{sampleLeftTier1M}M
            </span>
            <span className="rounded border border-line bg-slate-400/7 px-1.5 py-0.5 font-bold text-slate-200 whitespace-nowrap">
              FFP 2단계(€{tier2CapM}M)까지 €{sampleLeftTier2M}M
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-bold text-amber-300 whitespace-nowrap">
            <Crown className="w-3 h-3" />
            클래식(시대별 스타)은 €{LEGEND_FLAT_DRAFT_COST_M}M
          </span>
        </div>
      </div>

      {/* Bottom Compact Row: 3-Club Roulette + 4-Color Synergy Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-5 rounded-md bg-panel p-2.5">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 mb-1.5">
            <span className="inline-flex items-center gap-1">
              3구단 룰렛
            </span>
            <span className="text-amber-300">클래식 {DEFAULT_ROULETTE_LEGEND_RATE * 100}%</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-md bg-raised py-1.5 px-1">
              <div className="text-[10px] font-extrabold text-white">구단 A</div>
              <div className="text-[10px] text-emerald-300">후보 3명</div>
            </div>
            <div className="rounded-md bg-raised py-1.5 px-1">
              <div className="text-[10px] font-extrabold text-white">구단 B</div>
              <div className="text-[10px] text-emerald-300">후보 3명</div>
            </div>
            <div className="rounded-md border border-amber-400/50 bg-amber-500/8 py-1.5 px-1">
              <div className="text-[10px] font-black text-amber-300">CLASSIC</div>
              <div className="text-[10px] text-amber-200/90">€{LEGEND_FLAT_DRAFT_COST_M}M</div>
            </div>
          </div>
        </div>
        <div className="sm:col-span-7 rounded-md bg-panel p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-emerald-300">시너지 선 다섯 가지</span>
            <span className="hud-chip font-mono border-emerald-400/40 bg-emerald-500/15 text-emerald-200">
              최대 +3 + 감독 ★+1 = +4
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-emerald-400" />
              구단
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-slate-100" />
              성골(우리 유스)
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-sky-400" />
              국적
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-amber-400" />
              스타일
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-purple-400" />
              {ELITE_PAIR_MIN_OVR}+
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Trail colours of the 2D pitch. */
const SHOT_TRAIL_KEYS = [
  ['낮게 깔린 슛', 'bg-sky-300'],
  ['강슛', 'bg-orange-500'],
  ['무회전', 'bg-purple-400'],
  ['발리', 'bg-yellow-300'],
  ['칩슛', 'bg-slate-100'],
] as const;

function Step4Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-2.5">
      {/* Real In-Game Tactical Room Exposure Strip Preview */}
      <div className="rounded-md bg-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 font-black text-rose-200 tabular-nums whitespace-nowrap">
              <Eye className="w-3 h-3" />
              전술 노출도 76/100 · 파훼 경계
            </span>
            <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
              감독 OVR이 높을수록 잘 읽습니다
            </span>
          </div>
          <span className="hud-chip font-mono border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
            전술 완성도 88%
          </span>
        </div>

        {/* Elite AI Counter Warning Banner (Exact In-Game Look) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-rose-500/45 bg-rose-500/12 px-2.5 py-1.5 text-[11px] text-rose-200">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            상대가 우리 전술을 읽었습니다
          </span>
          <span className="text-[10px] font-bold text-rose-300/90 whitespace-nowrap">
            하나만 바꿔도 내려감
          </span>
        </div>

        {/* 5-Zone & Live Progress Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-raised px-2.5 py-1.5 text-[10px] font-bold">
            <span className="text-slate-500">5구역:</span>
            <span className="text-emerald-300 whitespace-nowrap">중원 ▲</span>
            <span className="text-emerald-300 whitespace-nowrap">측면 ▲</span>
            <span className="text-slate-400 whitespace-nowrap">전환 ▬</span>
            <span className="text-slate-400 whitespace-nowrap">박스 ▬</span>
            <span className="text-rose-300 whitespace-nowrap">압박 ▼</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-1.5 text-[10px]">
            <span className="font-bold text-sky-300">자동진행</span>
            <span className="font-mono font-black text-white tabular-nums whitespace-nowrap">내 팀 2 : 1 · 68&apos;</span>
            <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-200">2D로 지휘</span>
          </div>
        </div>

        {/* The live match controls: pause and speed, then the tempo */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-raised px-2.5 py-1.5 text-[10px] font-bold text-slate-300">
          <span className="text-slate-500">2D 지휘:</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-amber-400/70 bg-amber-500/20 px-1.5 py-0.5 text-amber-100">
            <Pause aria-hidden="true" className="h-3 w-3" />
            일시정지
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-display text-slate-400">
            1x 2x 4x
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="rounded bg-canvas px-1.5 py-0.5">잠그기</span>
            <span className="rounded bg-hover px-1.5 py-0.5 text-white">균형</span>
            <span className="rounded bg-canvas px-1.5 py-0.5">총공세</span>
          </span>
        </div>

        {/* Shot trails on the 2D pitch */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-raised px-2.5 py-1.5 text-[10px] font-bold text-slate-300">
          <span className="text-slate-500">슈팅 궤적:</span>
          {SHOT_TRAIL_KEYS.map(([label, tone]) => (
            <span key={label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden="true" className="inline-flex items-center gap-0.5">
                <span className={`h-1 w-1 ${tone} opacity-40`} />
                <span className={`h-1 w-2 ${tone} opacity-70`} />
                <span className={`h-1.5 w-2.5 ${tone}`} />
                <span className="h-2 w-2 rounded-full border border-slate-500 bg-white" />
              </span>
              {label}
            </span>
          ))}
        </div>

        {/* The goal banner on the 2D pitch */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-raised px-2.5 py-1.5 text-[10px] font-bold text-slate-300">
          <span className="text-slate-500">골 표시:</span>
          <span className="rounded-md border border-amber-400 bg-canvas px-2 py-0.5 text-amber-300 whitespace-nowrap">
            역전골 · 71&apos; · 역습
          </span>
          <span className="rounded-md border border-amber-400 bg-canvas px-2 py-0.5 text-amber-300 whitespace-nowrap">
            동점골 · 58&apos; · 크로스
          </span>
        </div>
      </div>

    </div>
  );
}

function Step5Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
        {/* Real Crimson Ember Awakened Player Card Preview */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-200">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              각성
            </span>
            <span className="hud-chip border-rose-400/40 bg-rose-500/15 text-rose-200">
              클래식 제외
            </span>
          </div>

          <div className="card-awakened-ember rounded-lg bg-panel px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-black text-sky-300">
                  CM
                </span>
                <span className="text-xs font-black text-white truncate">
                  유망주 에이스
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[10px] text-rose-200/90">
                <span>패스 +4</span>
                <span>·</span>
                <span>드리블 +4</span>
                <span>·</span>
                <span>슈팅 +3</span>
              </div>
            </div>
            <div className="flex flex-col items-end shrink-0 tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="text-[10px] font-bold text-slate-400 line-through">
                  83
                </span>
                <span className="font-display text-xl font-black text-white leading-none">
                  87
                </span>
              </div>
              <span className="mt-0.5 rounded bg-rose-500/25 border border-rose-400/50 px-1.5 py-px text-[10px] font-black text-rose-200">
                +4
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-extrabold tabular-nums">
              <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-emerald-200 whitespace-nowrap">
                ✓ 시너지 {AWAKENING_FULL_SYNERGY_MIN_LINES}선+
              </span>
              <span className="rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
                ✓ OVR ≤{FOCUSED_DEVELOPMENT_STANDARD_MAX_OVR}
              </span>
              <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-amber-200 whitespace-nowrap">
                ★ 감독 궁합
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 tabular-nums">
              <span>
                <strong className="text-rose-200">세 가지 다</strong> {AWAKENING_PACE_MATCHES.full}경기
              </span>
              <span>
                <strong className="text-sky-200">두 가지</strong> {AWAKENING_PACE_MATCHES.pair}경기
              </span>
              <span>
                <strong className="text-emerald-300">유스</strong> +{HOMEGROWN_FOCUSED_DEV_ACCEL_PCT}%
              </span>
            </div>
          </div>
        </div>

        {/* News feed mock: results and transfer rumours follow the season */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-sky-200"><Newspaper className="h-3 w-3" aria-hidden="true" />뉴스</span>
            <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-200">상단 메뉴</span>
          </div>
          <div className="space-y-1.5 text-[10px] font-bold" aria-hidden="true">
            <div className="flex items-center gap-1.5 rounded bg-raised px-2 py-1.5">
              <span className="shrink-0 rounded border border-emerald-400/35 bg-emerald-500/10 px-1 text-emerald-200">경기</span>
              <span className="min-w-0 truncate text-slate-200">2-1 역전승으로 3연승 · 선두와 승점 동률</span>
            </div>
            <div className="flex items-center gap-1.5 rounded bg-raised px-2 py-1.5">
              <span className="shrink-0 rounded border border-rose-400/35 bg-rose-500/10 px-1 text-rose-200">숙적전</span>
              <span className="min-w-0 truncate text-slate-200">89분 결승골 · 상대 전적 3승 1무 3패</span>
            </div>
            <div className="flex items-center gap-1.5 rounded bg-raised px-2 py-1.5">
              <span className="shrink-0 rounded border border-amber-400/35 bg-amber-500/10 px-1 text-amber-200">이적</span>
              <span className="min-w-0 truncate text-slate-200">겨울 시장 앞두고 빅클럽 주전 방출설</span>
            </div>
            <div className="flex items-center gap-1.5 rounded bg-raised px-2 py-1.5">
              <span className="shrink-0 rounded border border-rose-400/35 bg-rose-500/10 px-1 text-rose-200">전술</span>
              <span className="min-w-0 truncate text-slate-200">같은 전술 반복 · 상대가 읽기 시작</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const CHRONICLE_SAMPLES = [
  ['rival', 'stuck_lift', '숙적'],
  ['classic', 'manager_toss', '최고의 경기'],
  ['ex_player', 'boomerang_ride', '옛 제자'],
] as const;

const SHORT_WORDS: readonly (readonly [string, string])[] = [
  ['OVR', '선수 종합 능력'],
  ['케미', '선수끼리 호흡'],
  ['FA', '소속 팀 없는 선수'],
  ['FFP', '구단 재정 규정'],
  ['xG', '기대 득점'],
  ['MOM', '그 경기 최고 선수'],
];

function Step6Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-2.5">
      {/* 3-Season Dynasty Progression Strip */}
      <div className="rounded-md bg-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="hud-title hud-title--gold text-[11px]">
            시즌 사이에 하는 일
          </span>
          <span className="hud-chip font-mono border-amber-400/40 bg-amber-500/15 text-amber-200">
            시즌 3까지
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-emerald-300">1. 나이와 성장</div>
            <div className="text-[10px] text-slate-400">지난 시즌 성적대로</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-amber-300">2. 재정·코치</div>
            <div className="text-[10px] text-slate-400">상금, 유지비, 재계약</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-cyan-300">3. 유스</div>
            <div className="text-[10px] text-slate-400">€0로 1군에 올리기</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-sky-300">4. 여름 이적시장</div>
            <div className="text-[10px] text-slate-400">사고팔고 개막</div>
          </div>
        </div>
      </div>

      {/* v13.1.0: 왕조 기행록 카드 예시 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">왕조 기행록</span>
          <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-200 whitespace-nowrap">시즌 3을 마치면</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {CHRONICLE_SAMPLES.map(([id, picture, label]) => (
            <div key={id} className="overflow-hidden rounded bg-canvas">
              <ChronicleVignette id={id} picture={picture} clubPrimary="#10b981" clubSecondary="#0f172a" rivalPrimary="#e11d48" rivalSecondary="#ffffff" />
              <div className="px-1 py-1 text-center text-[10px] font-bold text-slate-200">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* v15.6.0: 화면에 자주 나오는 줄임말 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="text-[10px] font-bold text-slate-300">자주 나오는 줄임말</div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
          {SHORT_WORDS.map(([word, meaning]) => (
            <div key={word} className="flex min-w-0 items-baseline gap-1.5">
              <dt className="w-9 shrink-0 font-display font-bold text-emerald-300">{word}</dt>
              <dd className="min-w-0 text-slate-300 break-keep">{meaning}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* v12.61.0: 자동 저장 · 이어하기 · 확인 단계 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">자동 저장 · 이어하기</span>
          <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
            저절로 저장
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1.5" aria-hidden="true">
          <div className="min-w-0 leading-tight">
            <span className="block text-[10px] font-black text-white">이어하기</span>
            <span className="block truncate text-[10px] text-slate-400">내 팀 · 시즌 2 · 12R / 38R</span>
          </div>
          <span className="shrink-0 rounded border border-emerald-400/50 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
            ▶ 계속
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="flex items-center justify-center gap-1 text-emerald-200">
              <House className="h-3 w-3" />
              타이틀로
            </span>
            <span className="block text-[10px] text-slate-400">커리어 그대로</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">못 읽은 저장</span>
            <span className="block text-[10px] text-slate-400">파일로 내보내기</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-rose-200">두 번 눌러 확정</span>
            <span className="block text-[10px] text-slate-400">삭제 · 새 커리어</span>
          </div>
        </div>
      </div>

      {/* Header Guide & ? Button Reminder */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-panel px-3 py-2">
        <div className="text-[11px] font-bold text-slate-200">맨 위 버튼 줄에서 엽니다</div>
        <div className="flex items-center gap-1.5">
          <span className="hud-chip border-emerald-400/50 bg-emerald-500/15 text-emerald-200">
            <BookOpen className="w-3 h-3" />
            전술 도감
          </span>
          <span className="hud-chip border-sky-400/50 bg-sky-500/15 text-sky-200">
            <HelpCircle className="w-3 h-3" />
            가이드북
          </span>
        </div>
      </div>
    </div>
  );
}

const TUTORIAL_STEPS: TutorialStepSpec[] = [
  {
    id: 'overview',
    shortLabel: '1. 목표',
    headline: '드래프트부터 트레블까지',
    bullets: [
      '16명을 뽑아 리그, 자국 컵, 챔피언스리그 우승에 도전합니다. 시즌 1을 마치면 3시즌 왕조로 이어 갑니다.',
      '스몰클럽으로 5대 리그를 모두 골라 시작하면 글로벌 랭킹에 오릅니다.',
      '드림 매치에서는 역대 강팀이나 예전 내 팀과 겨룹니다. 16강 토너먼트에서는 지금의 팀과 역대 강팀이 한 대진에 섞입니다.',
    ],
    visual: <Step1Visual />,
  },
  {
    id: 'tier',
    shortLabel: '2. 체급·업무',
    headline: '스몰, 중위권, 빅클럽 중 하나로 시작',
    bullets: [
      '체급마다 드래프트 예산, 스폰서, 이사회 목표가 다릅니다. 상대 구단의 전력은 같습니다.',
      '[핸드폰]으로 홍보팀, 주장, 선수, 코치진, 사업팀, 기자, 상대 감독이 묻고 이사회, 스폰서, 에이전트, 옛 제자가 소식을 전합니다. 답하지 않아도 불이익은 없습니다.',
      '핸드폰의 [구단 업무]에서 이적 자금을 더 법니다. 스폰서와 조건을 맞추고, 친선 경기를 잡고, 유스를 찾아 키우거나 팝니다.',
    ],
    visual: <ClubTierVisual />,
  },
  {
    id: 'manager',
    shortLabel: '3. 감독',
    headline: `감독 특성 ${TRAIT_COUNT}종이 팀 색깔을 정합니다`,
    bullets: [
      '선수를 뽑을 리그와 포메이션을 정한 뒤 감독 특성을 고릅니다. 무작위로 받아도 됩니다.',
      '감독과 맞는 선수에게는 ★이 붙습니다. 모을수록 팀 전력이 오르고 경기 모습도 달라집니다.',
    ],
    visual: <Step2Visual />,
  },
  {
    id: 'draft',
    shortLabel: '4. 예산·FFP',
    headline: '아낀 드래프트 예산은 절반이 이적 자금',
    bullets: [
      '후보를 눌러 자리에 올려 보면 시너지와 예산이 바로 바뀝니다. 각성할 만한 선수에게는 포텐↑ 표시가 뜹니다.',
      '클래식과 스타만 모으다 예산을 넘기면 FFP에 걸립니다. 겨울 영입이 줄고 팀 케미와 점수가 깎입니다.',
    ],
    visual: <Step3Visual />,
  },
  {
    id: 'tactics',
    shortLabel: '5. 전술·경기',
    headline: '전술을 바꿔 가며 직접 지휘합니다',
    bullets: [
      `같은 포메이션과 전술을 ${ADAPTATION_HISTORY_WINDOW}경기쯤 이어 쓰면 노출도가 ${josa(String(EXPOSURE_DANGER_THRESHOLD), '을/를')} 넘고 상대가 읽습니다. 하나만 바꿔도 크게 내려가지만, 바로 되돌리면 다시 올라갑니다.`,
      '2D 중계는 [일시정지]로 언제든 멈춥니다. [잠그기], [균형], [총공세]로 흐름을 바꾸고 상대 에이스에게 1:1 마크를 붙입니다.',
      '골 · 선방 · 카드는 미리 정해져 있지 않고 경기장에서 갈립니다. 골 표시에는 어떻게 들어간 골인지 나옵니다.',
      '공이 남기는 색으로 어떤 슈팅인지 알 수 있습니다. 지친 선수는 걸음이 무거워지니 교체할 때를 살핍니다.',
    ],
    visual: <Step4Visual />,
  },
  {
    id: 'growth',
    shortLabel: '6. 육성·뉴스',
    headline: '훈련장에서 키우고 뉴스에서 흐름을 봅니다',
    bullets: [
      '[훈련장]에 보낸 선수는 시너지 4선, OVR 84 이하, 감독 궁합이 맞을수록 빨리 각성합니다. 각성으로 오른 OVR은 그대로 남습니다.',
      '유스는 언제든 €0로 1군에 올립니다. 숨은 잠재력은 뛰면서 드러납니다.',
      '[뉴스]에 나온 방출설은 이적시장에서 실제 매물이 됩니다. 급하면 [FA 영입]으로 채웁니다.',
      '큰 경기를 치를수록 라이벌이 생깁니다. 떠나보낸 선수가 상대 팀으로 돌아오기도 합니다.',
    ],
    visual: <Step5Visual />,
  },
  {
    id: 'ready',
    shortLabel: '7. 왕조·도움',
    headline: '3시즌 왕조와 ? 도움말',
    bullets: [
      '시즌이 끝나면 나이, 재정, 유스, 여름 이적시장 순서로 정리하고 다음 시즌을 엽니다. 시즌 3을 마치면 세 시즌 기록과 커리어의 장면을 모은 [기행록]이 열립니다.',
      '커리어는 저절로 저장됩니다. 타이틀 화면의 [이어하기]로 돌아옵니다.',
      '시즌 화면의 [지금 할 일]은 다음에 할 일을 알려 줍니다. 누르면 그 화면으로 갑니다.',
      '헷갈리면 화면 곳곳의 물음표를 누르세요. 맨 위 물음표는 가이드북, 책은 전술 도감입니다.',
    ],
    visual: <Step6Visual />,
  },
];

interface SoloVisualTutorialModalProps {
  open: boolean;
  /** v15.6 'welcome': the very first visit, before anything else; its box starts ticked so it comes once */
  mode: 'welcome' | 'onboarding' | 'replay';
  onClose: () => void;
  onProceed?: () => void;
}

export function SoloVisualTutorialModal({
  open,
  mode,
  onClose,
  onProceed,
}: SoloVisualTutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  // v12.88 the step slides in from the side it was asked from, and opens at its top (fresh scroll body)
  const [shownStep, setShownStep] = useState(0);
  const [stepDir, setStepDir] = useState<'right' | 'left' | 'fade'>('fade');
  if (shownStep !== stepIndex) {
    setShownStep(stepIndex);
    setStepDir(stepIndex > shownStep ? 'right' : 'left');
  }
  const canStart = mode !== 'replay';
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() =>
    mode === 'welcome' || isSoloTutorialDismissed(),
  );
  const touchStartXRef = useRef<number | null>(null);

  useBodyScrollLock(open);

  const finishAndExit = useCallback(
    (shouldProceed: boolean) => {
      if (canStart) {
        setSoloTutorialDismissed(dontShowAgain);
      } else if (dontShowAgain !== isSoloTutorialDismissed()) {
        setSoloTutorialDismissed(dontShowAgain);
      }
      onClose();
      if (shouldProceed && onProceed) {
        onProceed();
      }
    },
    [canStart, dontShowAgain, onClose, onProceed],
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // v12.61: ESC only closes — starting a career always takes an explicit tap
        finishAndExit(false);
      } else if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, finishAndExit]);

  if (!open) return null;

  const current = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const diff = startX - endX;
    if (Math.abs(diff) < 44) return;
    if (diff > 0 && !isLast) {
      setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
    } else if (diff < 0 && !isFirst) {
      setStepIndex((i) => Math.max(0, i - 1));
    }
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[96] flex items-center justify-center p-3 sm:p-5"
      onClick={() => finishAndExit(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Road To Treble 입문 튜토리얼"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden break-keep"
      >
        {/* Header */}
        <div className="modal-header shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="modal-title text-[13px] sm:text-[15px]">
              <span className="hidden sm:inline">Road To Treble </span>입문 튜토리얼
            </h2>
            <span className="hud-chip font-mono shrink-0 border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              {stepIndex + 1} / {TUTORIAL_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canStart && (
              <button
                type="button"
                onClick={() => finishAndExit(true)}
                className="btn-ghost px-2.5 py-1.5 text-[11px] hover:border-emerald-400/50 hover:text-emerald-200"
              >
                <SkipForward className="w-3 h-3 shrink-0" />
                바로 시작
              </button>
            )}
            <button
              type="button"
              onClick={() => finishAndExit(false)}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clickable step indicator bar */}
        <div className="shrink-0 px-4 sm:px-5 pt-1">
          <div className="grid grid-cols-4 sm:grid-cols-7">
            {TUTORIAL_STEPS.map((st, idx) => {
              const active = idx === stepIndex;
              const passed = idx < stepIndex;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`min-h-9 min-w-0 border-b-2 px-1.5 py-2 text-center text-[11px] transition-colors duration-150 cursor-pointer whitespace-nowrap truncate touch-manipulation ${
                    active
                      ? 'border-emerald-500 font-black text-white'
                      : passed
                        ? 'border-line-strong font-semibold text-slate-300 hover:text-white'
                        : 'border-line font-semibold text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {st.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Slide Body */}
        <div
          key={stepIndex}
          className={`modal-scroll tab-in-${stepDir} flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 sm:px-6 py-4 sm:py-5 space-y-4`}
        >
          <div className="text-center space-y-1">
            <h3 className="text-base sm:text-lg font-black text-white">
              {current.headline}
            </h3>
          </div>

          {current.visual}

          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
            {current.bullets.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Controls */}
        <div className="modal-footer shrink-0 flex-wrap justify-between gap-2.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={dontShowAgain}
            onClick={() => setDontShowAgain((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-2 rounded pr-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
          >
            <span
              aria-hidden="true"
              className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                dontShowAgain
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-slate-600 bg-panel text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span>다음부터 보지 않기</span>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {isLast && (
              <button
                type="button"
                onClick={() => {
                  finishAndExit(false);
                  openSystemGuide('budget');
                }}
                className="btn-ghost hidden sm:inline-flex px-3 py-2 text-xs hover:border-sky-400/50 hover:text-sky-200"
              >
                <BookOpen className="w-3.5 h-3.5" />
                상세 가이드북
              </button>
            )}

            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="btn-ghost px-3 py-2 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              이전
            </button>

            {isLast ? (
              <button
                id="tutorial-start-career-btn"
                type="button"
                onClick={() => finishAndExit(canStart)}
                className="btn-primary px-4 py-2 text-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {canStart ? '시즌 시작하기' : '닫기'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))
                }
                className="btn-primary px-4 py-2 text-xs"
              >
                다음
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
