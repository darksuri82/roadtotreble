import {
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
  Play,
  ShieldCheck,
  SkipForward,
  Target,
  Volume2,
  X,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ERA_BEST_XI_DREAM_TEAMS } from '../../data/eraBestXiTeams';
import {
  DRAFT_BUDGET_CAP_M,
  FFP_TIER1_MAX_EXCESS_RATIO,
  LEGEND_FLAT_DRAFT_COST_M,
  SEASON1_BASE_OPENING_GRANT_M,
} from '../../engine/budgetEngine';
import { ELITE_PAIR_MIN_OVR } from '../../engine/chemistryEngine';
import { PHILOSOPHY_TARGET_MAX, PHILOSOPHY_TARGET_MIN } from '../../data/managerTraits';
import { STAFF_COACHES } from '../../engine/staffCoachEngine';
import { LIVE_FOCUS_UI, LiveFocusGlyph } from '../tactics/LiveFocusGlyph';
import { RefTagChips } from '../tactics/RefTagChips';
import { TEMPO_REFERENCE } from '../tactics/touchlineReference';
import { TeamStyleFingerprint } from '../tactics/TeamStylePanel';
import {
  ADAPTATION_HISTORY_WINDOW,
  EXPOSURE_DANGER_THRESHOLD,
} from '../../engine/tacticalAdaptationEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { resolveGkPrimaryColor } from '../../engine/pitchPixelSprites';
import { makePlayerAppearance } from '../../types/appearance';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelPlayerSpriteSvg } from '../common/PixelPlayerSpriteSvg';
import { openSystemGuide } from './guideNavigation';

export const SOLO_TUTORIAL_STORAGE_KEY = 'rtt_solo_tutorial_dismissed_v1';

/** v12.79 card: how many times a side knocks for the same chances (strong vs weak keeper, illustrative). */
/** v12.83: the same gain / cost tags the live quick reference shows for an all-out push */
const TUTORIAL_ALL_OUT_TAGS = TEMPO_REFERENCE.find((e) => e.id === 'all_out')?.tags ?? [];

const V1279_VOLUME = [
  { label: '좋은 키퍼 상대', knocks: 7, note: '더 두드림' },
  { label: '약한 키퍼 상대', knocks: 4, note: '덜 두드림' },
] as const;
/** v12.79 card: what a player's morale does to his choices on the pitch. */
const V1279_CONFIDENCE = [
  { morale: '각성', effect: '슈팅 · 돌파', cls: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200' },
  { morale: '보통', effect: '평소대로', cls: 'border-line bg-raised text-slate-300' },
  { morale: '흔들림', effect: '안전한 패스', cls: 'border-amber-400/35 bg-amber-500/12 text-amber-200' },
] as const;
const V1279_MOMENTS = ['격려 적중', '총공세 적중', '잠그기 성공', '조커 적중'] as const;

/** v12.87 card: the match's four live periods and the shoot-out, and where each mode's result comes from. */
const V1287_PERIODS = [
  { label: "0'–90'", note: '전 · 후반', grow: 'flex-[4]' },
  { label: "91'–105'", note: '연장 전반', grow: 'flex-[3]' },
  { label: "106'–120'", note: '연장 후반', grow: 'flex-[3]' },
] as const;
const V1287_MODES = [
  { label: '싱글 · 컵 · 챔스', live: true },
  { label: '스토리', live: true },
  { label: '드림 매치', live: true },
  { label: '멀티 · 방장 기록', live: false },
] as const;
/** v12.86 card: where each mode's result comes from (the pitch, or the shared record). */
const V1286_MODES = [
  { label: '싱글', note: '경기장', live: true },
  { label: '드림 매치', note: '경기장', live: true },
  { label: '멀티', note: '방장 기록', live: false },
] as const;
/** v12.85 card: four of the new motions and one small gesture (module constants, so the sprites bake once). */
const V1285_ACTIONS = [
  { action: 'trap_half_turn_open', label: '하프 턴', position: 'MF' },
  { action: 'shot_trivela_outside', label: '아웃프런트 슛', position: 'FW' },
  { action: 'gk_fingertip_post', label: '핑거팁', position: 'GK' },
  { action: 'cb_line_push_up', label: '라인 올려', position: 'DF' },
] as const;
const V1285_LOOK = makePlayerAppearance('M', 2, 'short_neat', 'black', 'normal');
/** v12.85 card: the 52 motions by family, then the small gestures counted apart. */
const V1285_FAMILIES = [
  { label: '퍼스트 터치', n: 7 },
  { label: '드리블', n: 8 },
  { label: '몸싸움', n: 5 },
  { label: '슈팅', n: 14 },
  { label: '패스', n: 8 },
  { label: '수비', n: 5 },
  { label: '골키퍼', n: 5 },
] as const;

/** v12.76 card: the wrong-foot fall, the shoulder bump and two ways out of the press (module constants). */
/** v12.78 card: the free-kick taker and the keeper's save steps (module constants, so the sprites bake once). */
const V1278_ACTIONS = [
  { action: 'power_kick', label: '프리킥', position: 'MF' },
  { action: 'gk_sidestep_shuffle', label: '키퍼 옆걸음', position: 'GK' },
  { action: 'gk_dive', label: '다이빙', position: 'GK' },
  { action: 'gk_high_claim', label: '높은 공', position: 'GK' },
] as const;
const V1278_LOOK = makePlayerAppearance('M', 3, 'short_neat', 'black', 'normal');
/** v12.78 card: the tactic cycle (what each one beats). */
const V1278_CYCLE = ['점유율', '측면 공략', '역습', '게겐프레싱'] as const;
/** v12.78 card: a mock of the live strip (rating · morale · stamina). */
const V1278_STRIP = [
  { pos: 'ST', rating: '7.8', morale: '각성', moraleCls: 'text-emerald-300', stamina: 71, staminaCls: 'text-emerald-300' },
  { pos: 'CM', rating: '6.4', morale: '보통', moraleCls: 'text-slate-300', stamina: 48, staminaCls: 'text-amber-300' },
  { pos: 'CB', rating: '6.0', morale: '위축', moraleCls: 'text-amber-300', stamina: 63, staminaCls: 'text-emerald-300' },
] as const;

const V1276_ACTIONS = [
  { action: 'slip_sprawl_fall', label: '역동작 넘어짐', position: 'DF' },
  { action: 'shoulder_bump_impact', label: '어깨 경합', position: 'DF' },
  { action: 'escape_chip_over_tackle', label: '태클 위로', position: 'MF' },
  { action: 'escape_pass_fake', label: '패스 속임', position: 'MF' },
] as const;
const V1276_LOOK = makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal');
/** v12.76 card: home tricks per half at each freedom level (30 halves each, measured). */
const V1276_FREEDOM_BARS = [
  { level: '−2', perHalf: '1.8', width: 'w-[36%]' },
  { level: '0', perHalf: '2.2', width: 'w-[44%]' },
  { level: '+2', perHalf: '4.0', width: 'w-[80%]' },
] as const;

/** v12.75 card: the wider jog, the power-shot arms, the dive's reach and the knee-slide V (module constants). */
const V1275_ACTIONS = [
  { action: 'jog', label: '조깅 보폭', position: 'MF' },
  { action: 'power_kick', label: '강슛 팔', position: 'FW' },
  { action: 'gk_dive_catch', label: '다이빙 캐치', position: 'GK' },
  { action: 'celebrate_knee_slide', label: '무릎 슬라이딩', position: 'FW' },
] as const;
const V1275_LOOK = makePlayerAppearance('M', 4, 'short_neat', 'black', 'normal');

/** v12.74 card: four actions whose silhouettes were opened up (module constants, so the sprites bake once). */
const V1274_ACTIONS = [
  { action: 'skill_elastico', label: '엘라스티코' },
  { action: 'jostle_sprint', label: '어깨 경합' },
  { action: 'pass_trivela', label: '아웃프런트' },
  { action: 'slide_tackle', label: '슬라이딩' },
] as const;
const V1274_LOOK = makePlayerAppearance('M', 3, 'short_neat', 'dark_brown', 'normal');

/** v12.73 card: the three new cuts and a coach pair (module constants, so the sprites bake once). */
const V1273_HAIR_LOOKS = [
  { hair: 'curly_top', label: '컬리 하이톱', look: makePlayerAppearance('L', 5, 'curly_top', 'black', 'sharp') },
  { hair: 'man_bun', label: '맨번', look: makePlayerAppearance('M', 2, 'man_bun', 'dark_brown', 'normal') },
  { hair: 'headband', label: '헤어밴드', look: makePlayerAppearance('S', 3, 'headband', 'black', 'normal') },
] as const;
const V1273_COACHES = [
  { id: 'female', avatar: { gender: 'female', skinTone: 'peach', hairStyle: 'long_wave', hairColor: 'brown', outfit: 'female_blazer' } },
  { id: 'male', avatar: { gender: 'male', skinTone: 'warm', hairStyle: 'parted', hairColor: 'black', outfit: 'classic_suit' } },
] as const;

/** v12.70 card: two looks whose strands used to be cut off (module constants, so the sprites bake once). */
const V1270_HAIR_LOOKS = [
  { hair: 'braids', label: '땋은 머리', look: makePlayerAppearance('M', 5, 'braids', 'black', 'sharp') },
  { hair: 'ponytail', label: '묶은 머리', look: makePlayerAppearance('M', 2, 'ponytail', 'dark_brown', 'sharp') },
] as const;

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

function Step1Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4">
      <svg
        viewBox="0 0 560 156"
        className="w-full h-auto"
        role="img"
        aria-label="드래프트에서 리그, 자국 컵, 챔피언스리그, 명예의 전당으로 이어지는 시즌 흐름도"
      >
        <defs>
          <linearGradient id="tut-road-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <line
          x1="60"
          y1="68"
          x2="500"
          y2="68"
          stroke="url(#tut-road-grad)"
          strokeWidth="3"
          strokeDasharray="6 4"
          opacity="0.75"
        />
        <g transform="translate(22, 30)">
          <rect width="84" height="76" rx="12" fill="#0e1726" stroke="#10b981" strokeOpacity="0.65" strokeWidth="1.5" />
          <text x="42" y="24" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontWeight="700">STEP 01</text>
          <text x="42" y="45" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800">드래프트</text>
          <text x="42" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">{`16인 · €${DRAFT_BUDGET_CAP_M}M`}</text>
        </g>
        <g transform="translate(128, 30)">
          <rect width="84" height="76" rx="12" fill="#0e1726" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth="1.5" />
          <text x="42" y="24" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="700">STEP 02</text>
          <text x="42" y="45" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800">5대 리그</text>
          <text x="42" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">Top4 챔스 진출</text>
        </g>
        <g transform="translate(234, 30)">
          <rect width="84" height="76" rx="12" fill="#0e1726" stroke="#fb7185" strokeOpacity="0.55" strokeWidth="1.5" />
          <text x="42" y="24" textAnchor="middle" fill="#fda4af" fontSize="10" fontWeight="700">STEP 03</text>
          <text x="42" y="45" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800">자국 컵</text>
          <text x="42" y="62" textAnchor="middle" fill="#94a3b8" fontSize="9.5">단판 토너먼트</text>
        </g>
        <g transform="translate(340, 30)">
          <rect width="90" height="76" rx="12" fill="#0f1b2e" stroke="#38bdf8" strokeOpacity="0.85" strokeWidth="1.8" />
          <text x="45" y="24" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="700">STEP 04</text>
          <text x="45" y="45" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="800">챔피언스리그</text>
          <text x="45" y="62" textAnchor="middle" fill="#bae6fd" fontSize="9.5">36팀 스위스·토너먼트</text>
        </g>
        <g transform="translate(450, 24)">
          <rect width="92" height="88" rx="14" fill="#1f180b" stroke="#f59e0b" strokeWidth="2" />
          <text x="46" y="23" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontWeight="800">★ GOAL</text>
          <text x="46" y="44" textAnchor="middle" fill="#fef3c7" fontSize="13" fontWeight="900">트레블·왕조</text>
          <text x="46" y="62" textAnchor="middle" fill="#fbbf24" fontSize="9.5" fontWeight="700">시즌 1 → 3 왕조</text>
          <text x="46" y="78" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">단일·주간 왕조 랭킹</text>
        </g>
        <rect x="86" y="122" width="388" height="22" rx="11" fill="#0f172a" stroke="#1e293b" />
        <text x="280" y="136.5" textAnchor="middle" fill="#94a3b8" fontSize="9.8" fontWeight="600">
          리그 + 컵 + UCL 트레블 → 시즌 1 결산 후 [3시즌 왕조(S1~S3)] 도전 가능!
        </text>
      </svg>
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
                감독 특성 14종
              </span>
              <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
                ★ 추천 전술
              </span>
            </div>
            <div className="rounded-md bg-sky-500/10 px-2 py-1 text-[10.5px] flex items-center justify-between gap-2">
              <span className="font-bold text-white">빌드업·전술형 (8종)</span>
              <span className="font-mono text-[9.5px] font-bold text-sky-300 whitespace-nowrap">목표 {PHILOSOPHY_TARGET_MIN}~{PHILOSOPHY_TARGET_MAX}명</span>
            </div>
            <div className="rounded-md bg-amber-500/8 px-2 py-1 text-[10.5px] flex items-center justify-between gap-2">
              <span className="font-bold text-white">스페셜리스트 (6종)</span>
              <span className="font-mono text-[9.5px] font-bold text-amber-300 whitespace-nowrap">상황 특화</span>
            </div>
          </div>
        </div>

        {/* Synergy Result Card */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold text-slate-300">감독 궁합 일치 선수</span>
            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-black text-emerald-300 whitespace-nowrap">
              +1 <span className="text-amber-300">★</span>
            </span>
          </div>
          <div className="rounded-md bg-raised p-2 space-y-1 text-[10.5px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">개인 감독 궁합</span>
              <span className="font-mono font-bold text-amber-300">궁합 선수 ★ +1 OVR</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">철학 게이지 (★ N/목표 인원)</span>
              <span className="font-mono font-bold text-emerald-300">팀 A/M/D 상승</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">2D 경기 스타일</span>
              <span className="font-semibold text-sky-300">빌드업·압박 반영</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step3Visual() {
  const tier2CapM = Math.floor(
    DRAFT_BUDGET_CAP_M * (1 + FFP_TIER1_MAX_EXCESS_RATIO),
  );
  const sampleBaseM = 620;
  const sampleProjectedM = sampleBaseM + LEGEND_FLAT_DRAFT_COST_M;
  const sampleLeftTier1M = Math.max(0, DRAFT_BUDGET_CAP_M - sampleProjectedM);
  const sampleLeftTier2M = Math.max(0, tier2CapM - sampleProjectedM);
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
              프리뷰 클래식 +€{LEGEND_FLAT_DRAFT_COST_M}M → €{sampleProjectedM}M
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-200 whitespace-nowrap">
            <Coins className="w-3 h-3 text-emerald-300" />
            이월 €{sampleLeftTier1M}M
          </span>
        </div>
        {/* Track with base + preview segment + 100% amber & 115% rose markers */}
        <div className="relative h-2.5 w-full rounded-full bg-canvas border border-line overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-emerald-500"
            style={{ width: '61%' }}
          />
          <div
            className="absolute inset-y-0 bg-sky-400"
            style={{ left: '61%', width: '11%' }}
          />
          <div
            className="absolute inset-y-0 w-0.5 bg-amber-300"
            style={{ left: '78%' }}
          />
          <div
            className="absolute inset-y-0 w-0.5 bg-rose-400"
            style={{ left: '90%' }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 font-bold text-amber-200 whitespace-nowrap">
              1차 경계(€{DRAFT_BUDGET_CAP_M}M): €{sampleLeftTier1M}M 남음
            </span>
            <span className="rounded border border-line bg-slate-400/7 px-1.5 py-0.5 font-bold text-slate-200 whitespace-nowrap">
              2차 경계(€{tier2CapM}M): €{sampleLeftTier2M}M 남음
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-bold text-amber-300 whitespace-nowrap">
            <Crown className="w-3 h-3" />
            시대별 클래식 전원 €{LEGEND_FLAT_DRAFT_COST_M}M 균일가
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
            <span className="text-amber-300">👑 2.5%</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-md bg-raised py-1.5 px-1">
              <div className="text-[10px] font-extrabold text-white">구단 A</div>
              <div className="text-[8.5px] text-emerald-300">후보 3명</div>
            </div>
            <div className="rounded-md bg-raised py-1.5 px-1">
              <div className="text-[10px] font-extrabold text-white">구단 B</div>
              <div className="text-[8.5px] text-emerald-300">후보 3명</div>
            </div>
            <div className="rounded-md border border-amber-400/60 bg-amber-950/30 py-1.5 px-1">
              <div className="text-[10px] font-black text-amber-300">CLASSIC</div>
              <div className="text-[8.5px] text-amber-200/90">€{LEGEND_FLAT_DRAFT_COST_M}M</div>
            </div>
          </div>
        </div>
        <div className="sm:col-span-7 rounded-md bg-panel p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-emerald-300">4색 시너지 연결선</span>
            <span className="hud-chip font-mono border-emerald-400/40 bg-emerald-500/15 text-emerald-200">
              최대 +3 + 감독 ★+1 = +4
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-emerald-400" />
              구단·전소속
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-sky-400" />
              국적
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-amber-400" />
              스타일 궁합
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="h-1.5 w-3 rounded-full bg-purple-400" />
              엘리트 {ELITE_PAIR_MIN_OVR}+
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step4Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-2.5">
      {/* Real In-Game Tactical Room Exposure Strip Preview */}
      <div className="rounded-md bg-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 font-black text-rose-200 tabular-nums whitespace-nowrap">
              <Eye className="w-3 h-3" />
              전술 노출도 76/100 · 파훼 경계
            </span>
            <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
              명장 상대일수록 파훼 확률 ↑
            </span>
          </div>
          <span className="hud-chip font-mono border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
            전술 완성도 88%
          </span>
        </div>

        {/* Elite AI Counter Warning Banner (Exact In-Game Look) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-rose-500/45 bg-rose-950/35 px-2.5 py-1.5 text-[10.5px] text-rose-200">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            상대 명장 파훼 위험: 프리뷰와 다른 전반 카운터 전술 가능
          </span>
          <span className="text-[9.5px] font-bold text-rose-300/90 whitespace-nowrap">
            변주 시 즉시 해소
          </span>
        </div>

        {/* 5-Zone & Live Progress Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-raised px-2.5 py-1.5 text-[9.5px] font-bold">
            <span className="text-slate-500">5구역:</span>
            <span className="text-emerald-300 whitespace-nowrap">중원 ▲</span>
            <span className="text-emerald-300 whitespace-nowrap">측면 ▲</span>
            <span className="text-slate-400 whitespace-nowrap">전환 ▬</span>
            <span className="text-rose-300 whitespace-nowrap">압박 ▼</span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-1.5 text-[10px]">
            <span className="font-bold text-sky-300">라이브 자동진행</span>
            <span className="font-mono font-black text-white tabular-nums whitespace-nowrap">MY 2 : 1 · 68&apos;</span>
            <span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-200">2D 난입</span>
          </div>
        </div>
      </div>

      {/* v12.40.0: 8번째 능력치 IQ · 2D 관계형 연계 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 flex items-center gap-3">
        <svg
          viewBox="0 0 64 64"
          className="h-14 w-14 shrink-0"
          aria-hidden="true"
          shapeRendering="crispEdges"
        >
          <polygon
            points="32,4 51.8,12.2 60,32 51.8,51.8 32,60 12.2,51.8 4,32 12.2,12.2"
            fill="none"
            stroke="#334155"
            strokeWidth="1.5"
          />
          <polygon
            points="32,12 46,18 53,32 44,44 32,50 19,45 15,32 17,21"
            fill="rgba(56,189,248,0.22)"
            stroke="#38bdf8"
            strokeWidth="1.5"
          />
          <circle cx="17" cy="21" r="3" fill="#7dd3fc" />
        </svg>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="hud-chip border-sky-400/45 bg-sky-500/15 text-sky-200">
              IQ (판단·침착)
            </span>
            <span className="text-slate-400 whitespace-nowrap">필드 9대 · GK 6대</span>
          </div>
          <div className="flex flex-wrap gap-1 text-[9.5px] font-extrabold">
            <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-emerald-200 whitespace-nowrap">
              ↩ 숨통 트기
            </span>
            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-amber-200 whitespace-nowrap">
              ↔ 수비 끌어내기
            </span>
            <span className="rounded border border-rose-400/35 bg-rose-500/12 px-1.5 py-0.5 text-rose-200 whitespace-nowrap">
              ⛨ 빈자리 메우기
            </span>
          </div>
          <div className="flex flex-wrap gap-1 text-[9.5px] font-extrabold">
            <span className="rounded border border-yellow-400/40 bg-yellow-500/12 px-1.5 py-0.5 text-yellow-200 whitespace-nowrap">
              PAC 속도 · 질주
            </span>
            <span className="rounded border border-violet-400/40 bg-violet-500/12 px-1.5 py-0.5 text-violet-200 whitespace-nowrap">
              PHY 피지컬 · 몸싸움
            </span>
            <span className="rounded border border-sky-400/40 bg-sky-500/12 px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
              IQ · 빠른 결정
            </span>
          </div>
        </div>
      </div>

      {/* v12.41.0: 개별 역할 상성 카운터 미니 카드 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">📖 역할·상성 가이드</span>
          <span className="hud-chip border-violet-400/40 bg-violet-500/12 text-violet-200 whitespace-nowrap">
            GK 포함 18종
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 text-[9.5px] font-extrabold">
          <div className="flex items-center gap-1 rounded bg-raised px-1.5 py-1">
            <span className="rounded border border-emerald-400/50 bg-emerald-950/90 px-1 text-emerald-200">커버CB</span>
            <span className="text-emerald-300">▶</span>
            <span className="rounded border border-amber-400/50 bg-amber-950/90 px-1 text-amber-200">배후ST</span>
          </div>
          <div className="flex items-center gap-1 rounded bg-raised px-1.5 py-1">
            <span className="rounded border border-sky-400/50 bg-sky-950/90 px-1 text-sky-200">앵커</span>
            <span className="text-emerald-300">▶</span>
            <span className="rounded border border-sky-400/50 bg-sky-950/90 px-1 text-sky-200">프리10</span>
          </div>
          <div className="flex items-center gap-1 rounded bg-raised px-1.5 py-1">
            <span className="rounded border border-violet-400/50 bg-violet-950/90 px-1 text-violet-200">스위퍼</span>
            <span className="text-emerald-300">▶</span>
            <span className="rounded border border-amber-400/50 bg-amber-950/90 px-1 text-amber-200">배후ST</span>
          </div>
        </div>
      </div>

      {/* v12.83.0: 경기 중 전술 콘솔 · 빠른 참고 태그 · 작전 성과 헤드라인 (실제 화면과 같은 모양) */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">경기 중 전술 콘솔 · 작전 성과</span>
          <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
            v12.83
          </span>
        </div>
        <div className="rounded bg-canvas px-2 py-1.5 space-y-1.5" aria-hidden="true">
          <div className="grid grid-cols-4 border-b border-line text-center text-[9.5px] font-extrabold">
            <span className="border-b-2 border-emerald-400 pb-1 text-emerald-200">지시</span>
            <span className="pb-1 text-slate-400">격려</span>
            <span className="pb-1 text-slate-400">마크</span>
            <span className="pb-1 text-slate-400">역할</span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-1 text-[9px] font-bold">
            <span className="inline-flex items-center gap-1 text-slate-200 whitespace-nowrap">
              <Flame className="w-3 h-3 shrink-0 text-rose-300" />
              총공세
            </span>
          </div>
          <RefTagChips tags={TUTORIAL_ALL_OUT_TAGS} />
        </div>
        <div className="rounded bg-canvas px-2 py-1.5 space-y-1" aria-hidden="true">
          <p className="flex items-start gap-1.5 text-[10px] font-bold leading-snug text-slate-100 break-keep">
            <Target className="mt-0.5 w-3 h-3 shrink-0 text-emerald-300" />
            0-1로 끌려가던 62분, 꺼내 든 총공세가 끝내 동점을 만들었다
          </p>
          <div className="flex flex-wrap gap-1 pl-[18px] text-[8.5px] font-bold tabular-nums">
            <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1 text-emerald-200">찬스 2:3 → 5:3</span>
            <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1 text-emerald-200">이후 골 1:0</span>
          </div>
        </div>
        <p className="text-[10px] leading-snug text-slate-400 break-keep">
          경기 중 지시·격려·마크·역할은 한 콘솔에서 바꿉니다. <span className="font-bold text-slate-300">?</span>를 누르면 얻는 것과 치르는 대가가 태그로 정리됩니다.
        </p>
      </div>

      {/* v12.84.0: 팀 중심축 공격 3 + 수비 2 · 경기 후 '내 전술 흔적' 한 줄 (실제 카드와 같은 모양) */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">팀 중심축 · 공격 3 + 수비 2</span>
          <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
            v12.84
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1 text-[9.5px] font-extrabold">
          <div className="rounded bg-raised px-1.5 py-1">
            <span className="block text-amber-200">피니시 · 측면 크랙</span>
            <span className="block text-[8.5px] font-bold text-slate-400">박스 빈틈 · 측면 1대1</span>
          </div>
          <div className="rounded bg-raised px-1.5 py-1">
            <span className="block text-amber-200">플레이메이킹</span>
            <span className="block text-[8.5px] font-bold text-slate-400">공격의 시작점</span>
          </div>
          <div className="rounded border border-sky-400/25 bg-raised px-1.5 py-1">
            <span className="block text-sky-200">라인 지휘</span>
            <span className="block text-[8.5px] font-bold text-slate-400">한 줄 수비 · GK 가능</span>
          </div>
          <div className="rounded border border-sky-400/25 bg-raised px-1.5 py-1">
            <span className="block text-sky-200">방파제</span>
            <span className="block text-[8.5px] font-bold text-slate-400">상대 에이스 먼저 차단</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded bg-canvas px-2 py-1.5 text-[10px]" aria-hidden="true">
          <span className="inline-flex items-center gap-1 font-extrabold text-slate-300 whitespace-nowrap">
            <Target className="w-3 h-3 shrink-0" />
            내 전술 흔적
          </span>
          <span className="font-bold text-slate-200 whitespace-nowrap">중심축 CB · 라인 지휘</span>
          <span className="tabular-nums text-slate-400 whitespace-nowrap">
            볼 탈취 <span className="font-bold text-sky-200">3</span> · 라인 전진 <span className="font-bold text-slate-200">21</span>
          </span>
        </div>
      </div>

      {/* v12.63.0: 계단 없는 파훼 곡선 · 코치 자동 변주 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">파훼 곡선 · 코치 변주</span>
          <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
            v12.63
          </span>
        </div>
        <div className="flex h-8 items-end gap-px rounded bg-canvas px-1.5 pb-1" aria-hidden="true">
          {[0, 0, 0, 0, 0.04, 0.14, 0.3, 0.5, 0.7, 0.86, 0.96, 1, 1].map((h, i) => (
            <span
              key={i}
              className={`flex-1 rounded-t-sm ${h >= 0.7 ? 'bg-rose-400/70' : h > 0 ? 'bg-amber-400/60' : 'bg-slate-500/30'}`}
              style={{ height: `${Math.max(8, h * 100)}%` }}
            />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">노출도 36 → 74</span>
            <span className="block text-[8.5px] text-slate-400">대응이 서서히 커짐</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-rose-200">카운터 %</span>
            <span className="block text-[8.5px] text-slate-400">모든 감독 경고 띠</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-emerald-200">코치 변주</span>
            <span className="block text-[8.5px] text-slate-400">넘기는 경기만</span>
          </div>
        </div>
        <p className="text-[10px] leading-snug text-slate-400 break-keep">
          빠른 진행으로 넘기는 경기는 노출도 45부터 수석코치가 그 경기만 전술을 바꿉니다. 상대별로 직접 고르면 더 높은 순위를 노릴 수 있습니다.
        </p>
      </div>

      {/* v12.62.0: 끊기지 않는 라이브 공격 · 결과 시드 고정 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">라이브 공격 · 결과 고정</span>
          <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
            v12.62
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-sky-200">지시 변경</span>
            <span className="block text-[8.5px] text-slate-400">진행 중 공격은 끝까지</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-emerald-200">남은 찬스</span>
            <span className="block text-[8.5px] text-slate-400">지금까지 xG로 결정</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">결과 시드</span>
            <span className="block text-[8.5px] text-slate-400">다시 불러와도 같은 결과</span>
          </div>
        </div>
        <p className="text-[10px] leading-snug text-slate-400 break-keep">
          생방송 결과를 바꾸는 건 재시도가 아니라 하프타임 전술 · 교체 · 지시입니다.
        </p>
      </div>

      {/* v12.60.0: 팀 스타일 지도 · 대가는 경기장에서 · 경기 중 지시 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">팀 스타일 5축 · 경기 중 지시</span>
          <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
            v12.60
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
          <div className="rounded bg-canvas p-1.5">
            <TeamStyleFingerprint tactic="possession" tweaks={null} caption="점유율 기본" />
          </div>
          <div className="rounded bg-canvas p-1.5">
            <TeamStyleFingerprint tactic="counter" tweaks={null} caption="역습 기본" />
          </div>
          <div className="rounded bg-canvas p-1.5">
            <TeamStyleFingerprint tactic="balanced" tweaks={{ width: 2, block: 2, tempo: 2 }} caption="밸런스 + 조정" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">높은 라인</span>
            <span className="block text-[8.5px] text-slate-400">느린 수비진 → 뒷공간</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">압박 · 빠른 템포</span>
            <span className="block text-[8.5px] text-slate-400">약한 체력 → 후반 방전</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">짧은 빌드업</span>
            <span className="block text-[8.5px] text-slate-400">서툰 패스 → 턴오버</span>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          {LIVE_FOCUS_UI.map((f) => (
            <div
              key={f.id}
              className={`rounded border px-0.5 py-1 ${
                f.id === 'press' ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-300' : 'border-line bg-canvas text-slate-400'
              }`}
            >
              <span className="mx-auto block w-fit">
                <LiveFocusGlyph focus={f.id} dir={1} />
              </span>
              <span className="block whitespace-nowrap">{f.label}</span>
            </div>
          ))}
        </div>
        <p className="text-[10px] leading-snug text-slate-400 break-keep">
          스타일은 능력치를 바꾸지 않습니다. 패스 · 폭 · 템포 · 라인 · 자유도가 선수 움직임과 체력으로 나타나고, 어떤 조합이 통하는지는 스쿼드가 정합니다. 2D 중계 하단 지시 줄은 한 번 누르면 다음 장면부터 바뀌고, 다시 누르면 해제됩니다.
        </p>
      </div>

      {/* v12.59.0: 볼 마스터리 4가지 방식 · 임팩트 이펙트 · 공동 수상 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">⚽ 공을 지키는 네 가지 방식</span>
          <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
            v12.59
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-1 top-1.5 h-2.5 w-2.5 rounded-full bg-sky-300" />
              <span className="absolute left-4 top-2.5 h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
              <span className="absolute right-0.5 top-1 h-2.5 w-2.5 rounded-full bg-rose-400/80" />
            </div>
            <span className="block text-sky-200">자석 터치</span>
            <span className="block text-[8.5px] text-slate-400">메시형</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-3 top-2 h-2.5 w-3.5 rounded-full bg-amber-300" />
              <span className="absolute left-0 top-2.5 h-2 w-2 rounded-full bg-rose-400/80" />
              <span className="absolute right-2 top-3 h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="block text-amber-200">낮은 무게중심</span>
            <span className="block text-[8.5px] text-slate-400">아자르형</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-1.5 top-1 h-3 w-1 rotate-45 rounded-full bg-violet-300/80" />
              <span className="absolute left-4 top-1 h-3 w-1 -rotate-45 rounded-full bg-violet-300/80" />
              <span className="absolute left-6.5 top-1 h-3 w-1 rotate-45 rounded-full bg-violet-300/80" />
              <span className="absolute right-1 top-2 h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="block text-violet-200">리듬</span>
            <span className="block text-[8.5px] text-slate-400">네이마르형</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-2 top-0.5 h-4 w-6 rounded-full border-2 border-emerald-300/80 border-b-transparent border-l-transparent" />
              <span className="absolute right-0.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-400/80" />
              <span className="absolute left-1 top-3 h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="block text-emerald-200">압박 탈출</span>
            <span className="block text-[8.5px] text-slate-400">미드필더</span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-3.5 top-0 h-5 w-5 rounded-full border border-dashed border-amber-200/80" />
              <span className="absolute left-5.5 top-2 h-1 w-1 rounded-full bg-amber-100" />
            </div>
            <span className="text-amber-200">충격파</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-0 top-2 h-0.5 w-9 rounded-full bg-gradient-to-r from-transparent to-yellow-300" />
              <span className="absolute right-1 top-1.5 h-1.5 w-1.5 rounded-full bg-yellow-100" />
            </div>
            <span className="text-yellow-200">킬패스 궤적</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-0.5 top-1 h-6 w-10 rounded-full border-t-2 border-sky-200/80" />
              <span className="absolute right-0.5 top-2.5 h-1.5 w-1.5 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="text-sky-200">감아 차기 리본</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-1 top-3 h-0.5 w-3 rounded-full bg-emerald-300/80" />
              <span className="absolute left-4 top-1 h-0.5 w-6 rotate-[-25deg] rounded-full bg-emerald-300" />
              <span className="absolute left-5 top-2.5 h-2 w-2 rounded-full bg-rose-400/80" />
            </div>
            <span className="text-emerald-200">이중 움직임</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold">
          <span className="rounded border border-yellow-400/40 bg-yellow-950/80 px-1 text-yellow-200">공동 득점왕 · 도움왕</span>
          <span className="rounded border border-rose-400/40 bg-rose-950/80 px-1 text-rose-200">연장 골은 한 번만</span>
          <span className="rounded border border-sky-400/40 bg-sky-950/80 px-1 text-sky-200">끊기지 않는 배당 선</span>
          <span className="rounded border border-emerald-400/40 bg-emerald-950/80 px-1 text-emerald-200">후반 전술 그대로</span>
        </div>
      </div>

      {/* v12.58.0: 몸을 던지는 선수들 · 닿아야 부는 반칙 · 골킥 준비 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🧤 몸을 던지는 선수들</span>
          <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
            v12.58
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-0 top-2 h-1.5 w-8 -rotate-12 rounded-full bg-amber-300/80" />
              <span className="absolute right-0 top-0.5 h-2.5 w-2.5 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="text-amber-200">다이빙 캐치</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute left-1 top-1 h-3 w-1.5 rounded-full bg-sky-300/80" />
              <span className="absolute left-2.5 top-2.5 h-1 w-6 rounded-full bg-sky-300/80" />
              <span className="absolute right-0 top-1.5 h-2 w-2 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="text-sky-200">발 뻗어 블록</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <div className="relative mx-auto h-5 w-12">
              <span className="absolute inset-y-0 right-2 w-px bg-slate-200" />
              <span className="absolute left-0 top-3 h-1 w-7 rounded-full bg-emerald-300/80" />
              <span className="absolute right-3 top-1.5 h-2 w-2 rounded-full border border-slate-900 bg-white" />
            </div>
            <span className="text-emerald-200">라인 앞 슬라이딩</span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1.5 text-[10px] font-bold">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border border-rose-400/70" aria-hidden="true">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-300" />
            </span>
            <span className="text-rose-200">닿아야 휘슬</span>
          </span>
          <span className="text-slate-400 whitespace-nowrap">멀리서 부는 반칙 없음</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold">
          <span className="rounded border border-emerald-400/40 bg-emerald-950/80 px-1 text-emerald-200">전력 복귀</span>
          <span className="rounded border border-sky-400/40 bg-sky-950/80 px-1 text-sky-200">파포스트 크로스</span>
          <span className="rounded border border-amber-400/40 bg-amber-950/80 px-1 text-amber-200">골킥 도움닫기</span>
          <span className="rounded border border-violet-400/40 bg-violet-950/80 px-1 text-violet-200">대형 갖추고 코너킥</span>
        </div>
      </div>

      {/* v12.57.0: 경기 사운드 토글 · 구장마다 다른 잔디 무늬 · 입체 골대 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🔊 소리 · 잔디 · 골대</span>
          <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
            v12.57
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
          <div className="h-6 rounded-sm" style={{ background: 'repeating-linear-gradient(90deg, #449a46 0 6px, #3b8b3d 6px 12px)' }} />
          <div className="h-6 rounded-sm" style={{ background: 'repeating-linear-gradient(90deg, rgba(0,0,0,0.08) 0 6px, transparent 6px 12px), repeating-linear-gradient(0deg, #449a46 0 6px, #3b8b3d 6px 12px)' }} />
          <div className="h-6 rounded-sm" style={{ background: 'repeating-linear-gradient(45deg, #449a46 0 5px, #3b8b3d 5px 10px)' }} />
          <div className="h-6 rounded-sm" style={{ background: 'repeating-linear-gradient(90deg, #449a46 0 14px, #3b8b3d 14px 28px)' }} />
        </div>
        <div className="grid grid-cols-4 gap-1 text-center text-[9px] font-bold text-slate-400">
          <span>줄무늬</span>
          <span>격자</span>
          <span>다이아몬드</span>
          <span>넓은 띠</span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1.5 text-[10px] font-bold">
          <span className="inline-flex items-center gap-1 text-emerald-300 whitespace-nowrap">
            <Volume2 className="h-3.5 w-3.5" />
            중계 사운드
          </span>
          <span className="relative inline-block h-5 w-9 shrink-0" aria-hidden="true">
            <span className="absolute inset-y-0 left-1 w-px bg-slate-200" />
            <span className="absolute inset-x-1 top-0 h-px bg-slate-200" />
            <span className="absolute inset-y-0 right-0 w-px bg-slate-200" />
            <span className="absolute left-1 right-0 top-0 bottom-0 opacity-40" style={{ background: 'repeating-linear-gradient(90deg, #e2e8f0 0 1px, transparent 1px 3px)' }} />
          </span>
          <span className="text-slate-400 whitespace-nowrap">골이면 뒷그물이 출렁</span>
        </div>
      </div>

      {/* v12.56.0: 실제 반칙에서만 나오는 카드 · 추가 시간 보드 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🟨 반칙이 있어야 카드</span>
          <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
            v12.56
          </span>
        </div>
        <div className="flex items-center justify-center gap-1.5 rounded bg-emerald-950/70 px-2 py-2 text-[10px] font-extrabold" aria-hidden="true">
          <span className="rounded bg-raised px-1.5 py-1 text-rose-200 whitespace-nowrap">반칙 휘슬</span>
          <span className="text-slate-500">→</span>
          <span className="rounded bg-raised px-1.5 py-1 text-sky-200 whitespace-nowrap">쓰러졌다 일어나기</span>
          <span className="text-slate-500">→</span>
          <span className="inline-flex items-center gap-1 rounded bg-raised px-1.5 py-1 text-amber-200 whitespace-nowrap">
            <span className="inline-block h-2.5 w-2 rounded-[1px] bg-yellow-300" />
            경고
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1.5 text-[10px] font-bold tabular-nums">
          <span className="text-slate-300">
            시계 <span className="text-white">45+2&apos;</span>
          </span>
          <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-px text-[10px] font-black text-amber-200">
            +3
          </span>
          <span className="text-slate-400">공격 중엔 휘슬 대기</span>
        </div>
      </div>

      {/* v12.55.0: 플레이가 정하는 결과 · 슬로우 하이라이트 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🎬 결과는 경기장에서</span>
          <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
            v12.55
          </span>
        </div>
        <div className="relative h-12 overflow-hidden rounded bg-emerald-950/70" aria-hidden="true">
          <div className="absolute inset-x-0 top-0 h-1.5 bg-slate-950/80" />
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-950/80" />
          <div className="absolute border-y border-l border-white/25" style={{ right: 0, top: '22%', bottom: '22%', width: '16%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-200" style={{ left: '58%', top: '60%' }} />
          <div className="absolute h-px border-t border-dashed border-white/70" style={{ left: '60%', width: '22%', top: '50%' }} />
          <span className="absolute h-1.5 w-1.5 rounded-full bg-white" style={{ left: '82%', top: '44%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-rose-300" style={{ left: '72%', top: '30%' }} />
          <span className="absolute h-2.5 w-2 rounded-sm bg-amber-300/90" style={{ left: '93%', top: '40%' }} />
          <span className="absolute rounded bg-slate-950/80 px-1 text-[8.5px] font-extrabold text-amber-200 whitespace-nowrap" style={{ left: '4%', top: '18%' }}>
            SLOW · 1대1 찬스
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 text-center text-[9.5px] font-extrabold">
          <span className="rounded bg-raised px-1 py-1 text-emerald-200">골!</span>
          <span className="rounded bg-raised px-1 py-1 text-sky-200">선방</span>
          <span className="rounded bg-raised px-1 py-1 text-rose-200">블록</span>
          <span className="rounded bg-raised px-1 py-1 text-slate-300">빗나감</span>
        </div>
      </div>

      {/* v12.54.0: 새 역할 4종 미니 도식 (폴스 9 하강 · 윙어 뒷공간 · 섀도 쇄도 · 턱인 3백) */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🆕 새 역할 4종</span>
          <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
            v12.54
          </span>
        </div>
        <div className="relative h-12 overflow-hidden rounded bg-emerald-950/70" aria-hidden="true">
          <div className="absolute inset-y-1 w-px bg-white/25" style={{ left: '50%' }} />
          <div className="absolute border-y border-l border-white/25" style={{ right: 0, top: '22%', bottom: '22%', width: '13%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-200" style={{ left: '16%', top: '30%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-200" style={{ left: '16%', top: '52%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-indigo-300" style={{ left: '18%', top: '74%' }} />
          <div className="absolute h-px bg-indigo-300/70" style={{ left: '19.5%', width: '5%', top: '82%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-emerald-300" style={{ left: '56%', top: '6%' }} />
          <div className="absolute h-px bg-emerald-300/70" style={{ left: '30%', width: '25%', top: '14%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-300" style={{ left: '60%', top: '44%' }} />
          <div className="absolute h-px border-t border-dashed border-sky-300/80" style={{ left: '62%', width: '14%', top: '52%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-amber-300" style={{ left: '79%', top: '16%' }} />
          <div className="absolute h-px bg-amber-300/80" style={{ left: '81%', width: '12%', top: '24%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-amber-300" style={{ left: '79%', top: '72%' }} />
          <div className="absolute h-px bg-amber-300/80" style={{ left: '81%', width: '12%', top: '80%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-rose-300" style={{ left: '70%', top: '58%' }} />
          <div className="absolute h-px bg-rose-300/80" style={{ left: '72%', width: '17%', top: '66%' }} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-center text-[9.5px] font-extrabold">
          <span className="rounded bg-raised px-1 py-1 text-sky-200">폴스 9 ◀ 내려옴</span>
          <span className="rounded bg-raised px-1 py-1 text-amber-200">윙어 ▶ 뒷공간</span>
          <span className="rounded bg-raised px-1 py-1 text-rose-200">섀도 ST ▶ 박스</span>
          <span className="rounded bg-raised px-1 py-1 text-indigo-200">턱인 FB ▶ 3백</span>
        </div>
      </div>

      {/* v12.43.0: 매치 프리뷰 [상대 선수별 역할] 미니 카드 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="grid grid-cols-2 gap-0.5 rounded border border-line bg-canvas p-0.5 text-center text-[9.5px] font-bold">
          <span className="rounded px-1 py-0.5 text-slate-400">내 팀 전술 · 매치업</span>
          <span className="rounded bg-hover px-1 py-0.5 text-white">상대 선수별 역할</span>
        </div>
        <div className="space-y-1 text-[9.5px] font-bold">
          <div className="flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-950/15 px-1.5 py-1">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
            <span className="text-white whitespace-nowrap">배후 침투 ST</span>
            <span className="min-w-0 truncate text-emerald-200">✓ 대응 중 · 우리 커버CB</span>
          </div>
          <div className="flex items-center gap-1.5 rounded border border-amber-500/35 bg-amber-950/15 px-1.5 py-1">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
            <span className="text-white whitespace-nowrap">프리롤 10번</span>
            <span className="min-w-0 truncate text-amber-200">⚠ 주의 · 추천 앵커</span>
            <span className="ml-auto shrink-0 rounded border border-sky-400/35 bg-sky-500/10 px-1 text-sky-200">카운터 설정</span>
          </div>
        </div>
      </div>

      {/* v12.42.0: 오프사이드 라인 · VAR · 능동형 GK 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">🚩 오프사이드 · VAR</span>
          <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
            FIFA 규칙 11
          </span>
        </div>
        <div className="relative h-10 overflow-hidden rounded bg-emerald-950/70" aria-hidden="true">
          <div className="absolute inset-y-1 w-px bg-white/25" style={{ left: '50%' }} />
          <div className="absolute inset-y-0 w-0.5 bg-rose-400/80" style={{ left: '71%' }} />
          <div className="absolute inset-y-0 w-0.5 bg-sky-300/80" style={{ left: '74.5%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-200" style={{ left: '38%', top: '58%' }} />
          <span className="absolute h-1.5 w-1.5 rounded-full bg-white" style={{ left: '41%', top: '62%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-rose-300" style={{ left: '70%', top: '24%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-rose-300" style={{ left: '67%', top: '66%' }} />
          <span className="absolute h-2 w-2 rounded-full bg-sky-200" style={{ left: '73.6%', top: '42%' }} />
          <span className="absolute h-2.5 w-2 rounded-sm bg-amber-300/90" style={{ left: '93%', top: '40%' }} />
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9.5px] font-extrabold">
          <span className="rounded bg-raised px-1 py-1 text-sky-200">VAR 1.8~2.2초</span>
          <span className="rounded bg-raised px-1 py-1 text-rose-200">간접 프리킥</span>
          <span className="rounded bg-raised px-1 py-1 text-amber-200">GK 스위핑</span>
        </div>
        {/* v12.42.1: 타이밍 침투 · 패서의 지난 그림 */}
        <div className="grid grid-cols-2 gap-1 text-center text-[9.5px] font-extrabold">
          <span className="rounded bg-raised px-1 py-1 text-emerald-200">⏱ 타이밍 침투</span>
          <span className="rounded bg-raised px-1 py-1 text-rose-200">🚩 한 박자 빠르면 깃발</span>
        </div>
      </div>
    </div>
  );
}

function Step5Visual() {
  const sampleCoach = STAFF_COACHES.sys_tactical_mastery;
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
        {/* Real Staff Coach Pixel Portrait Card */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-teal-300">
              겨울 이적시장 수석 코치
            </span>
            <span className="hud-chip border-teal-400/35 bg-teal-500/15 text-teal-200">
              12종 중 3명 추천
            </span>
          </div>
          <div className="flex items-center gap-2.5 rounded-md bg-raised p-2">
            <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-canvas">
              <PixelManagerAvatar
                avatar={sampleCoach.avatar}
                clubPrimaryColor={sampleCoach.clubPrimaryColor}
                clubSecondaryColor={sampleCoach.clubSecondaryColor}
                size={38}
              />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                {sampleCoach.name}
              </div>
              <div className="text-[10px] font-bold text-teal-300 truncate">
                {sampleCoach.roleTitle}
              </div>
              <div className="text-[9.5px] text-slate-300 mt-0.5">
                {sampleCoach.shortBadge}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10px] rounded-md bg-emerald-500/8 px-2.5 py-1.5">
            <span className="font-bold text-emerald-200">이월 자금 현금 영입</span>
            <span className="font-bold text-emerald-300">
              피치 시너지선 실시간 프리뷰
            </span>
          </div>
        </div>

        {/* Real Crimson Ember Awakened Player Card Preview */}
        <div className="sm:col-span-6 rounded-md bg-panel p-3 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-rose-200">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              선수 포텐 폭발 (영구 각성)
            </span>
            <span className="hud-chip border-rose-400/40 bg-rose-500/15 text-rose-200">
              클래식 제외
            </span>
          </div>

          <div className="card-awakened-ember rounded-lg bg-panel px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-raised px-1.5 py-0.5 text-[9px] font-black text-sky-300">
                  CM
                </span>
                <span className="text-xs font-black text-white truncate">
                  유망주 에이스
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[9.5px] text-rose-200/90">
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
              <span className="mt-0.5 rounded bg-rose-500/25 border border-rose-400/50 px-1.5 py-px text-[9.5px] font-black text-rose-200">
                영구 +4
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-extrabold tabular-nums">
              <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-emerald-200 whitespace-nowrap">
                ✓ 시너지 4선+
              </span>
              <span className="rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
                ✓ OVR ≤84
              </span>
              <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-amber-200 whitespace-nowrap">
                ★ 감독 궁합
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-400 tabular-nums">
              <span>
                <strong className="text-rose-200">3박자</strong> 약 30~38G
              </span>
              <span>
                <strong className="text-sky-200">2박자</strong> 약 66~89G
              </span>
              <span>
                <strong className="text-emerald-300">성골</strong> +30%
              </span>
            </div>
          </div>
        </div>

        {/* v12.87.0: 연장전도 경기장에서 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">연장전도 경기장에서</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.87
            </span>
          </div>
          <div className="space-y-0.5 text-[9px] font-bold" aria-hidden="true">
            <div className="flex h-8 gap-0.5 overflow-hidden rounded">
              {V1287_PERIODS.map(({ label, note, grow }) => (
                <div
                  key={label}
                  className={`${grow} flex min-w-0 flex-col items-center justify-center bg-emerald-500/20 text-emerald-200 leading-tight`}
                >
                  <span className="tabular-nums whitespace-nowrap">{label}</span>
                  <span className="text-emerald-300/80 whitespace-nowrap">{note}</span>
                </div>
              ))}
              <div className="flex flex-[3] min-w-0 flex-col items-center justify-center border-l-2 border-purple-300/70 bg-purple-500/15 text-purple-200 leading-tight">
                <span className="whitespace-nowrap">PK</span>
                <span className="text-purple-300/80 whitespace-nowrap">120&apos; 동점만</span>
              </div>
            </div>
            <div className="text-slate-500">초록 = 경기장에서 정해지는 구간</div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1287_MODES.map(({ label, live }) => (
              <span
                key={label}
                className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                  live
                    ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                    : 'border-line bg-raised text-slate-400'
                }`}
              >
                {label}
              </span>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            연장 전 · 후반의 골 · 선방 · 카드도 경기장에서 정해지고, 120분 점수가 같을 때만 승부차기로 갑니다.
          </p>
        </div>

        {/* v12.86.0: 결과는 경기장에서 · 중간 합류 · 드림 매치 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">결과는 경기장에서 · 중간 합류 · 드림 매치</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.86
            </span>
          </div>
          <div className="space-y-0.5 text-[9px] font-bold" aria-hidden="true">
            <div className="flex h-5 overflow-hidden rounded">
              <div className="flex w-[62%] items-center justify-center bg-raised text-slate-300 whitespace-nowrap">
                문자 중계 0&apos;–28&apos; · 본 기록
              </div>
              <div className="flex flex-1 items-center justify-center border-l-2 border-amber-300 bg-emerald-500/25 text-emerald-200 whitespace-nowrap">
                2D 28&apos;– · 경기장
              </div>
            </div>
            <div className="text-slate-500">중간에 2D로 들어온 하프</div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1286_MODES.map(({ label, note, live }) => (
              <span
                key={label}
                className={`rounded border px-1.5 py-0.5 whitespace-nowrap ${
                  live
                    ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                    : 'border-line bg-raised text-slate-400'
                }`}
              >
                {label} <span className="text-slate-300">· {note}</span>
              </span>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            골 · 선방 · 카드는 경기장에서 정해집니다. 공격을 만드는 빈도는 양 팀 전력에서만 나오고, 그 하프에 이미 만든 찬스로 늘거나 줄지 않습니다.
          </p>
        </div>

        {/* v12.85.0: 실축 동작 52종 · 작은 몸짓 · 오버래핑 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">실축 동작 52종 · 작은 몸짓 · 오버래핑</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.85
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1285_FAMILIES.map(({ label, n }) => (
              <span key={label} className="rounded bg-canvas px-1.5 py-0.5 text-slate-300 whitespace-nowrap">
                {label} <span className="tabular-nums text-emerald-300">{n}</span>
              </span>
            ))}
            <span className="rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
              + 작은 몸짓 <span className="tabular-nums">18</span>
            </span>
          </div>
          <div className="flex flex-wrap items-end gap-1.5" aria-hidden="true">
            {V1285_ACTIONS.map(({ action, label, position }) => (
              <div key={action} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-v1285-${action}`}
                  nationalityCode="KR"
                  position={position}
                  kitPrimary={position === 'GK' ? '#15803d' : '#1d4ed8'}
                  kitSecondary="#f8fafc"
                  action={action}
                  scale={1}
                  frameMs={120}
                  appearance={V1285_LOOK}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
            <svg
              viewBox="0 0 96 52"
              className="h-[52px] w-[96px] shrink-0 rounded bg-canvas"
              aria-hidden="true"
            >
              <rect x="0" y="0" width="96" height="52" fill="#14532d" opacity="0.55" />
              <line x1="0" y1="6" x2="96" y2="6" stroke="#e2e8f0" strokeOpacity="0.55" strokeWidth="1" />
              <path d="M18 34 C 34 10, 56 8, 82 14" fill="none" stroke="#7dd3fc" strokeWidth="1.5" strokeDasharray="3 2" />
              <path d="M79 11 L84 14 L79 17" fill="none" stroke="#7dd3fc" strokeWidth="1.5" />
              <circle cx="52" cy="26" r="4" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="1" />
              <circle cx="57" cy="29" r="1.8" fill="#f8fafc" />
              <circle cx="18" cy="36" r="4" fill="#1d4ed8" stroke="#7dd3fc" strokeWidth="1" />
              <circle cx="66" cy="24" r="4" fill="#b91c1c" stroke="#f8fafc" strokeWidth="1" />
              <text x="47" y="44" fill="#cbd5e1" fontSize="7" fontWeight="700">W</text>
              <text x="12" y="49" fill="#7dd3fc" fontSize="7" fontWeight="700">FB</text>
            </svg>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            동작은 상황이 맞을 때만 나옵니다. 측면에서 앞이 막힌 윙어는 공을 지키며 풀백이 바깥으로 겹쳐 뛸 시간을 벌어 줍니다.
          </p>
        </div>

        {/* v12.79.0: 2D 결정력 맞춤 · 선수 자신감 · 지휘 연결 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">결정력 맞춤 · 선수 자신감 · 지휘 연결</span>
            <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
              v12.79
            </span>
          </div>
          <div className="space-y-1 text-[9px] font-bold" aria-hidden="true">
            {V1279_VOLUME.map((row) => (
              <div key={row.label} className="flex items-center gap-1.5">
                <span className="w-[4.5rem] shrink-0 text-slate-400 whitespace-nowrap">{row.label}</span>
                <span className="flex flex-1 items-center gap-0.5">
                  {Array.from({ length: row.knocks }, (_, i) => (
                    <span key={i} className="h-2 w-2.5 rounded-sm bg-sky-400/60" />
                  ))}
                </span>
                <span className="shrink-0 text-slate-200 whitespace-nowrap">{row.note}</span>
              </div>
            ))}
            <div className="text-slate-500">같은 찬스(xG) · 같은 승점</div>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1279_CONFIDENCE.map((c) => (
              <div key={c.morale} className={`rounded border px-1.5 py-1 ${c.cls}`}>
                <div>{c.morale}</div>
                <div className="text-slate-400">{c.effect}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1279_MOMENTS.map((m) => (
              <span key={m} className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-emerald-200 whitespace-nowrap">
                {m}
              </span>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            2D와 경기 결과가 같은 수준의 승점을 냅니다. 사기가 오른 선수는 과감해지고, 지시가 통한 순간은 중계에 남습니다.
          </p>
        </div>

        {/* v12.78.0: 전술 상성 · 감독 지휘 · 격려와 사기 · 2탭 벤치 · 키퍼 다이빙 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">상성 순환 · 격려 · 2탭 벤치 · 키퍼 다이빙</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.78
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {V1278_CYCLE.map((t, i) => (
              <span key={t} className="inline-flex items-center gap-1">
                <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200 whitespace-nowrap">{t}</span>
                <span className="text-emerald-300">&gt;</span>
                {i === V1278_CYCLE.length - 1 && (
                  <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-400 whitespace-nowrap">점유율</span>
                )}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1" aria-hidden="true">
            {V1278_STRIP.map((c) => (
              <div key={c.pos} className="rounded border border-line bg-canvas px-1.5 py-1 text-[9px] font-bold tabular-nums">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-400">{c.pos}</span>
                  <span className="text-white">{c.rating}</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className={c.moraleCls}>{c.morale}</span>
                  <span className={c.staminaCls}>{c.stamina}%</span>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 text-emerald-200 whitespace-nowrap">
              격려 · 투지 요구 · 침착 유지 <span className="text-slate-400">12분 · 3회</span>
            </span>
            <span className="rounded border border-sky-400/35 bg-sky-500/12 px-1.5 py-0.5 text-sky-200 whitespace-nowrap">
              코치 제안 <span className="text-slate-400">62~82&apos;</span>
            </span>
            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-amber-200 whitespace-nowrap">
              75&apos; 정지
            </span>
          </div>
          <div className="flex items-end gap-1.5" aria-hidden="true">
            {V1278_ACTIONS.map(({ action, label, position }) => (
              <div key={action} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-v1278-${action}`}
                  nationalityCode="KR"
                  position={position}
                  kitPrimary={position === 'GK' ? '#15803d' : '#b91c1c'}
                  kitSecondary="#f8fafc"
                  action={action}
                  scale={1}
                  frameMs={120}
                  appearance={V1278_LOOK}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            전술은 얻는 만큼 내주고, 하단 카드를 누르면 평점 · 사기 · 체력과 벤치 후보가 보여 한 번 더 눌러 교체합니다. 키퍼는 옆걸음으로 따라붙어 공이 닿는 순간 몸을 가장 길게 뻗습니다.
          </p>
        </div>

        {/* v12.76.0: 전술 질서 · 끝까지 붙는 수비 · 이니에스타 탈압박 · 전체화면 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">자유도 · 끝까지 붙는 수비 · 탈압박</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.76
            </span>
          </div>
          <div className="flex items-end gap-1.5" aria-hidden="true">
            {V1276_ACTIONS.map(({ action, label, position }) => (
              <div key={action} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-v1276-${action}`}
                  nationalityCode="ES"
                  position={position}
                  kitPrimary="#1d4ed8"
                  kitSecondary="#f8fafc"
                  action={action}
                  scale={1}
                  frameMs={120}
                  appearance={V1276_LOOK}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-[9px] font-bold" aria-hidden="true">
            <div className="text-slate-400">자유도별 개인기(하프당)</div>
            {V1276_FREEDOM_BARS.map((row) => (
              <div key={row.level} className="flex items-center gap-1">
                <span className="w-6 shrink-0 text-slate-400 tabular-nums whitespace-nowrap">{row.level}</span>
                <span className="flex-1 rounded bg-canvas">
                  <span className={`block h-2 rounded ${row.width} ${row.level === '+2' ? 'bg-amber-400/70' : 'bg-emerald-400/60'}`} />
                </span>
                <span className="w-6 shrink-0 text-right text-slate-200 tabular-nums">{row.perHalf}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              마지막 수비수 추격 <span className="text-emerald-300">7.2 → 9.8m/s</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              슬로모션 <span className="text-sky-300">위력 있는 슈팅만</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              전체화면 <span className="text-slate-400">ESC로 나가기</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            기본 자유도에서는 팀 전술 · 스타일 · 포지션이 먼저이고, 최대 단계에서 개인 플레이가 크게 늘어납니다. 뚫린 수비는 끝까지 쫓아 어깨를 부딪치고, 압박을 받은 선수는 상황에 맞는 동작으로 벗겨 냅니다.
          </p>
        </div>

        {/* v12.75.0: 넓어진 보폭 · 강슛 팔 · 2배속 멈춤 · 굵은 스미어 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">보폭 · 펼친 팔 · 2배속 멈춤</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.75
            </span>
          </div>
          <div className="flex items-end gap-1.5" aria-hidden="true">
            {V1275_ACTIONS.map(({ action, label, position }) => (
              <div key={action} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-v1275-${action}`}
                  nationalityCode="ES"
                  position={position}
                  kitPrimary="#1d4ed8"
                  kitSecondary="#f8fafc"
                  action={action}
                  scale={1}
                  frameMs={110}
                  appearance={V1275_LOOK}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { speed: '1배속', hold: 'flex-[2]', rest: 'flex-[3]' },
              { speed: '2배속', hold: 'flex-[3]', rest: 'flex-[2]' },
            ].map((row) => (
              <div key={row.speed} className="flex items-center gap-1">
                <span className="w-9 shrink-0 text-slate-400 whitespace-nowrap">{row.speed}</span>
                <span className="flex-[3] rounded border border-line bg-raised px-1 py-0.5 text-center text-slate-300 whitespace-nowrap">준비</span>
                <span className={`${row.hold} rounded border border-amber-400/40 bg-amber-500/12 px-1 py-0.5 text-center text-amber-200 whitespace-nowrap`}>임팩트</span>
                <span className={`${row.rest} rounded border border-line bg-raised px-1 py-0.5 text-center text-slate-400 whitespace-nowrap`}>회복</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              조깅 보폭 <span className="text-emerald-300">+21%</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              2배속 임팩트 <span className="text-emerald-300">48 → 73ms</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              발 미끄러짐 <span className="text-sky-300">0</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            달리는 다리와 강슛 · 다이빙 · 세리머니의 팔이 더 크게 펼쳐집니다. 2배속에서는 공에 닿는 자세를 더 오래 보여 주고, 닿는 순간은 예전과 같습니다.
          </p>
        </div>

        {/* v12.74.0: 전 동작 실루엣 · 터치 멈춤 · 유니폼 명암 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">동작 실루엣 · 터치 멈춤</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.74
            </span>
          </div>
          <div className="flex items-end gap-1.5" aria-hidden="true">
            {V1274_ACTIONS.map(({ action, label }) => (
              <div key={action} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-${action}`}
                  nationalityCode="ES"
                  position="MF"
                  kitPrimary="#c8102e"
                  kitSecondary="#f8fafc"
                  action={action}
                  scale={1}
                  frameMs={110}
                  appearance={V1274_LOOK}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { step: '준비', tone: 'text-slate-300', grow: 'flex-[2]' },
              { step: '터치 멈춤', tone: 'text-amber-200', grow: 'flex-[3]' },
              { step: '빠르게', tone: 'text-slate-400', grow: 'flex-[1]' },
              { step: '터치 멈춤', tone: 'text-amber-200', grow: 'flex-[3]' },
              { step: '회복', tone: 'text-slate-300', grow: 'flex-[2]' },
            ].map((row, i) => (
              <span key={`${row.step}-${i}`} className={`${row.grow} rounded border border-line bg-raised px-1 py-0.5 text-center whitespace-nowrap ${row.tone}`}>
                {row.step}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              개인기 <span className="text-emerald-300">13종</span> + 접촉 <span className="text-emerald-300">37종</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              명암 <span className="text-emerald-300">3단계</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              경기 결과 <span className="text-sky-300">영향 없음</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            다리 벌림 · 몸 기울기 · 팔 흔들림을 키워 실루엣만 봐도 동작이 구분됩니다. 공에 닿는 순간은 예전과 같은 프레임에서 잠깐 멈춥니다.
          </p>
        </div>

        {/* v12.73.0: 선수 · 감독 도트 리디자인 · 동작 타이밍 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">선수 · 감독 도트</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.73
            </span>
          </div>
          <div className="flex items-end gap-1.5" aria-hidden="true">
            {V1273_HAIR_LOOKS.map(({ hair, label, look }) => (
              <div key={hair} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-${hair}`}
                  nationalityCode="BR"
                  position="MF"
                  kitPrimary="#1e3a8a"
                  kitSecondary="#f8fafc"
                  action="idle"
                  scale={1}
                  frameMs={140}
                  appearance={look}
                  className="pixel-crisp h-auto max-h-[48px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{label}</span>
              </div>
            ))}
            {V1273_COACHES.map(({ id, avatar }) => (
              <div key={id} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1 pt-1 pb-0.5">
                <PixelManagerAvatar avatar={avatar} clubPrimaryColor="#1e3a8a" clubSecondaryColor="#f8fafc" size={44} />
                <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">{id === 'female' ? '여자 감독' : '남자 감독'}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { step: '준비', tone: 'text-slate-300', grow: 'flex-[2]' },
              { step: '임팩트 멈춤', tone: 'text-amber-200', grow: 'flex-[3]' },
              { step: '회복', tone: 'text-slate-300', grow: 'flex-[2]' },
            ].map((row) => (
              <span key={row.step} className={`${row.grow} rounded border border-line bg-raised px-1.5 py-0.5 text-center ${row.tone}`}>
                {row.step}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              헤어 <span className="text-emerald-300">17종</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              발 미끄러짐 <span className="text-emerald-300">0</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              경기 결과 <span className="text-sky-300">영향 없음</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            선수는 다리가 길어진 체형과 턱선이 보이는 얼굴로, 감독은 더 또렷한 눈매와 체형으로 다시 그렸습니다. 패스 · 슈팅 · 선방은 공에 닿는 순간을 잠깐 멈춰 보여 줍니다.
          </p>
        </div>

        {/* v12.72.0: 원정 다득점 · 별 조건 재조정 · 스토리 난이도 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">스토리 · 원정 다득점 · 별</span>
            <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
              v12.72
            </span>
          </div>
          <div className="rounded bg-canvas px-2 py-1.5 text-[9px] font-bold space-y-1" aria-hidden="true">
            <div className="flex items-center justify-between text-slate-400">
              <span>18-19 UCL 8강</span>
              <span className="rounded border border-amber-400/40 bg-amber-500/12 px-1 text-amber-200">원정 다득점</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-200">
              <span className="w-10 shrink-0 text-slate-400">1차전</span>
              <span className="flex-1">토트넘 <span className="tabular-nums text-white">1 - 0</span> 맨시티</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-200">
              <span className="w-10 shrink-0 text-slate-400">2차전</span>
              <span className="flex-1">맨시티 <span className="tabular-nums text-white">4 - 3</span> 토트넘</span>
            </div>
            <div className="flex items-center gap-1.5 border-t border-line pt-1 text-slate-200">
              <span className="w-10 shrink-0 text-slate-400">합산</span>
              <span className="flex-1 tabular-nums">4 - 4 · 원정골 <span className="text-emerald-300">3</span> : 0</span>
              <span className="text-emerald-300">토트넘 진출</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { level: '도전', clubs: '인테르', tone: 'border-emerald-400/40 text-emerald-200' },
              { level: '어려움', clubs: '아스널 · 맨유 · AT · 레버쿠젠', tone: 'border-amber-400/40 text-amber-200' },
              { level: '극한', clubs: '레스터 · 토트넘', tone: 'border-rose-400/40 text-rose-200' },
            ].map((row) => (
              <div key={row.level} className={`rounded border bg-raised px-1.5 py-1 ${row.tone}`}>
                <div>{row.level}</div>
                <div className="mt-0.5 font-semibold text-slate-400 break-keep">{row.clubs}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              레스터 ★2 <span className="text-amber-300">3인방 중 2명 각성</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              아스널 ★2 <span className="text-emerald-300">3패 이하 우승</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            2021-22 이전 시즌의 스토리 UCL은 합산이 같으면 원정 골이 많은 팀이 올라갑니다. 별은 누구를 집중 육성하고 어떻게 지휘하느냐에 따라 갈립니다.
          </p>
        </div>

        {/* v12.71.0: 편을 아는 관중 · 휘슬 없는 골킥 · 막판 드라마 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">2D 경기 · 관중 · 휘슬</span>
            <span className="hud-chip border-amber-400/40 bg-amber-500/12 text-amber-200 whitespace-nowrap">
              v12.71
            </span>
          </div>
          <div className="flex gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="flex-[3] rounded bg-sky-500/[0.12] px-1.5 py-0.5 text-center text-sky-200">홈 관중석</span>
            <span className="flex-1 rounded bg-rose-500/[0.12] px-1.5 py-0.5 text-center text-rose-200">원정석</span>
          </div>
          <div className="space-y-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { moment: '우리 골', home: 100, away: 6, sound: '함성 → 박수' },
              { moment: '상대 골', home: 4, away: 62, sound: '원정석만 환호' },
              { moment: '빗나간 슈팅', home: 55, away: 0, sound: '아…!' },
              { moment: '상대 카드', home: 40, away: 0, sound: '환호' },
            ].map((row) => (
              <div key={row.moment} className="flex items-center gap-1.5 rounded bg-canvas px-1.5 py-1">
                <span className="w-14 shrink-0 text-slate-300">{row.moment}</span>
                <span className="flex h-1.5 flex-[3] items-center rounded-full bg-raised">
                  <span className="h-1.5 rounded-full bg-sky-400" style={{ width: `${row.home}%` }} />
                </span>
                <span className="flex h-1.5 flex-1 items-center rounded-full bg-raised">
                  <span className="h-1.5 rounded-full bg-rose-400" style={{ width: `${row.away}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right text-slate-400">{row.sound}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              골킥 · 스로인 <span className="text-emerald-300">휘슬 없음</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              더비 · 결승 <span className="text-amber-300">더 크게</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              80분 이후 <span className="text-amber-300">막판 함성</span>
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            관중은 홈 팀 편이라 원정 골에는 원정석만 환호하고, 아쉬운 슈팅 · 카드 · 오프사이드에도 편에 따라 반응합니다. 원정 경기에서는 상대 관중의 침묵을 만들어 보세요.
          </p>
        </div>

        {/* v12.70.0: 잘리지 않는 머리카락 · 구단마다 다른 골키퍼 · 각성 순간의 주인공 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">2D 경기 · 선수 도트</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.70
            </span>
          </div>
          <div className="flex items-end gap-2" aria-hidden="true">
            {V1270_HAIR_LOOKS.map(({ hair, label, look }) => (
              <div key={hair} className="flex flex-col items-center gap-0.5 rounded bg-canvas px-1.5 pt-1 pb-0.5">
                <PixelPlayerSpriteSvg
                  playerId={`tutorial-${hair}`}
                  nationalityCode="FR"
                  position="FW"
                  kitPrimary="#9f1239"
                  kitSecondary="#f8fafc"
                  action="jog"
                  scale={1}
                  frameMs={110}
                  appearance={look}
                  className="pixel-crisp h-auto max-h-[44px] w-auto"
                />
                <span className="text-[9px] font-bold text-slate-400">{label}</span>
              </div>
            ))}
            <div className="min-w-0 flex-1 space-y-1 text-[9px] font-bold">
              {[
                { club: '빨강 홈', shirt: '#c8102e' },
                { club: '하늘 홈', shirt: '#6cabdd' },
                { club: '하양 홈', shirt: '#ffffff' },
                { club: '노랑 홈', shirt: '#fde100' },
              ].map((row) => (
                <div key={row.club} className="flex items-center gap-1 rounded bg-canvas px-1.5 py-0.5">
                  <span className="h-2 w-2 shrink-0 rounded-sm border border-line" style={{ background: row.shirt }} />
                  <span className="text-slate-300">{row.club}</span>
                  <span className="ml-auto text-slate-500">골키퍼</span>
                  <span className="h-2 w-2 shrink-0 rounded-sm border border-line" style={{ background: resolveGkPrimaryColor(row.shirt) }} />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              머리끝 잘림 <span className="text-emerald-300">0px</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              축구화 · 양말과 <span className="text-amber-300">다른 색</span>
            </span>
            <span className="rounded border border-sky-500/35 bg-sky-500/[0.08] px-1.5 py-0.5 text-sky-200">
              각성 팝업 · 조명 아래 실루엣
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            땋은 머리 · 묶은 머리 · 레게 머리가 달리거나 몸을 돌려도 더 이상 잘리지 않습니다. 골키퍼 유니폼은 구단 색에 따라 달라지고, 각성 팝업에는 각성한 선수 본인이 조명 아래 역광 실루엣으로 나타납니다.
          </p>
        </div>

        {/* v12.69.0: 개인기 뒤에도 이어지는 질주 · 능력만큼 붙는 볼 터치 · 빠른 선수의 치달 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">2D 경기 · 드리블</span>
            <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
              v12.69
            </span>
          </div>
          <div className="space-y-1 text-[9px] font-bold tabular-nums" aria-hidden="true">
            {[
              { label: '이전', bars: [100, 78, 50], tone: 'bg-slate-500' },
              { label: '지금', bars: [100, 96, 88], tone: 'bg-sky-400' },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-1.5 rounded bg-canvas px-1.5 py-1">
                <span className="w-7 shrink-0 text-slate-300">{row.label}</span>
                {row.bars.map((w, i) => (
                  <span key={i} className="flex h-1.5 flex-1 items-center rounded-full bg-raised">
                    <span className={`h-1.5 rounded-full ${row.tone}`} style={{ width: `${w}%` }} />
                  </span>
                ))}
              </div>
            ))}
            <div className="flex justify-between px-1.5 text-slate-500">
              <span className="w-7 shrink-0" />
              <span className="flex-1 text-center">제친 순간</span>
              <span className="flex-1 text-center">0.75초 뒤</span>
              <span className="flex-1 text-center">1.5초 뒤</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              드리블 92 · 공이 발에 <span className="text-emerald-300">딱 붙음</span>
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-200">
              드리블 70 · 터치가 <span className="text-amber-300">조금 큼</span>
            </span>
            <span className="rounded border border-sky-500/35 bg-sky-500/[0.08] px-1.5 py-0.5 text-sky-200">
              치달 · 빈 공간 + 속도 우위
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            개인기로 수비를 제치면 멈칫하지 않고 자기 속도로 계속 달립니다. 같은 터치라도 잘하는 선수일수록 공이 가깝게 붙고 더 날카롭게 꺾이며, 앞이 비어 있고 상대보다 빠르면 공을 길게 치고 달려 나갑니다.
          </p>
        </div>

        {/* v12.68.0: 역제안까지 계산한 예산 필터 · 한 가지 금액 표기 · 작은 파훼 칩 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">이적 · 중계 화면</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.68
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1 text-[9px] font-bold tabular-nums sm:grid-cols-2" aria-hidden="true">
            {[
              { name: '기준가 €50M', worst: '역제안 최대 €60M', ok: true },
              { name: '기준가 €59M', worst: '역제안 최대 €71M', ok: false },
            ].map((row) => (
              <div key={row.name} className="flex items-center gap-1 rounded bg-canvas px-1.5 py-1.5">
                <span className="text-slate-200">{row.name}</span>
                <span className="ml-auto text-slate-400">{row.worst}</span>
                <span className={row.ok ? 'text-emerald-300' : 'text-rose-300'}>{row.ok ? '예산 €62M 안' : '제외'}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 tabular-nums">
              <span className="text-slate-500 line-through">€-32M</span>{' '}
              <span className="text-rose-300">{'\u2212'}€32M</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/[0.08] px-1.5 py-0.5 text-rose-200">
              파훼 · 점유 → 압박
            </span>
            <span className="rounded border border-line bg-raised px-1.5 py-0.5 text-slate-300">
              Esc 닫기 · Tab 이동
            </span>
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            '내 예산 내'는 상대 구단의 최대 역제안(+20%)까지 감당할 수 있는 선수만 남깁니다. 금액은 한 가지 표기로 보이고, 라이브의 파훼 알림은 눌러서 펼치는 작은 칩입니다.
          </p>
        </div>

        {/* v12.67.0: 실제 소속 그대로 · 이적 반영 · 표기 교정 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">선수 데이터</span>
            <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
              v12.67
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1 text-[9px] font-bold sm:grid-cols-2" aria-hidden="true">
            {[
              { name: '엔소 페르난데스', from: '맨체스터 시티', to: '첼시' },
              { name: '브래들리 바르콜라', from: '리버풀', to: '파리 생제르맹' },
            ].map((row) => (
              <div key={row.name} className="flex items-center gap-1 rounded bg-canvas px-1.5 py-1.5">
                <span className="text-slate-200">{row.name}</span>
                <span className="ml-auto text-slate-500 line-through">{row.from}</span>
                <span className="text-slate-500">→</span>
                <span className="text-emerald-300">{row.to}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold" aria-hidden="true">
            {[
              { before: '펠난데스', after: '페르난데스' },
              { before: '갈시아', after: '가르시아' },
              { before: '자메스', after: '제임스' },
            ].map((row) => (
              <span key={row.after} className="rounded border border-line bg-raised px-1.5 py-0.5">
                <span className="text-slate-500 line-through">{row.before}</span>{' '}
                <span className="text-sky-200">{row.after}</span>
              </span>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            룰렛 선수는 EA SPORTS FC 27 공식 스쿼드의 현재 소속을 따릅니다. 112개 구단 밖에서 뛰는 선수는 빠지고, 얇아진 구단은 그 구단의 실제 선수로 채웠습니다.
          </p>
        </div>

        {/* v12.66.0: 읽기 쉬운 기록 · 결과를 따르는 뉴스 · 칼럼 간격 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">뉴스 · 게시판 · 도움말</span>
            <span className="hud-chip border-emerald-400/40 bg-emerald-500/12 text-emerald-200 whitespace-nowrap">
              v12.66
            </span>
          </div>
          <div className="rounded bg-canvas px-2 py-1.5 text-[10px] font-bold text-slate-200" aria-hidden="true">
            맨시티<span className="text-emerald-300">를</span> 2-0<span className="text-emerald-300">으로</span> 꺾고 리버풀
            <span className="text-emerald-300">과</span> 승점 동률
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
            {[
              { result: '1-1 무', tag: '꾸역승', ok: false },
              { result: '2-0 · 88\'', tag: '극장골', ok: false },
              { result: '2-1 · 90\'', tag: '극장골', ok: true },
            ].map((row) => (
              <div key={row.result} className="rounded bg-canvas px-1 py-1.5 space-y-0.5">
                <span className="block tabular-nums text-slate-300">{row.result}</span>
                <span className={row.ok ? 'block text-emerald-300' : 'block text-slate-500 line-through'}>{row.tag}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1 text-[9px] font-bold tabular-nums" aria-hidden="true">
            <span className="text-slate-400">전술 칼럼</span>
            {['R5', 'R6', 'R7', 'R8', 'R9'].map((r, i) => (
              <span
                key={r}
                className={
                  i === 0 || i === 4
                    ? 'rounded border border-amber-400/35 bg-amber-500/10 px-1 py-0.5 text-amber-200'
                    : 'rounded border border-line bg-raised px-1 py-0.5 text-slate-500'
                }
              >
                {r}
              </span>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            기사와 팬 글은 실제 스코어 · 홈/원정을 따르고, 같은 전술 경고는 몇 라운드 간격으로만 나옵니다. 도움말 숫자는 게임 설정값 그대로입니다.
          </p>
        </div>

        {/* v12.65.0: 멈추지 않는 방 · 중립 1대1 · 맞대결 점수 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">멀티 리그 · 1대1</span>
            <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
              v12.65
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[9px] font-bold tabular-nums" aria-hidden="true">
            <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">
              전술 수정 중 · 1:24
            </span>
            <span className="rounded border border-line-strong bg-raised px-1.5 py-0.5 text-slate-300">NEUTRAL</span>
            <span className="rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 text-sky-200">● 내 차례</span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold tabular-nums" aria-hidden="true">
            {[
              { label: '2경기 0승', pct: 25 },
              { label: '2경기 1승', pct: 50 },
              { label: '2경기 2승', pct: 75 },
            ].map((row) => (
              <div key={row.label} className="rounded bg-canvas px-1 py-1.5 space-y-1">
                <span className="block text-sky-200">{row.label}</span>
                <span className="mx-1 block h-1.5 rounded-full bg-slate-500/25">
                  <span className="block h-full rounded-full bg-sky-400/70" style={{ width: `${row.pct}%` }} />
                </span>
                <span className="block text-[8.5px] text-slate-400">맞대결 {row.pct}%</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            자리를 비운 친구가 있어도 잠시 뒤 이어서 진행됩니다. 1대1은 홈 이점이 없고, 맞대결 몇 경기로 친구 순위가 뒤집히지 않습니다.
          </p>
        </div>

        {/* v12.64.0: 한 시즌에 몰리지 않는 각성 · 이어지는 게이지 미니 도식 */}
        <div className="sm:col-span-6 rounded-md bg-panel p-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
            <span className="text-slate-300">각성 속도 · 시즌 이월</span>
            <span className="hud-chip border-rose-400/40 bg-rose-500/12 text-rose-200 whitespace-nowrap">
              v12.64
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold tabular-nums" aria-hidden="true">
            {[
              { label: '첫 각성', pct: 100 },
              { label: '두 번째', pct: 56 },
              { label: '세 번째', pct: 38 },
            ].map((row) => (
              <div key={row.label} className="rounded bg-canvas px-1 py-1.5 space-y-1">
                <span className="block text-rose-200">{row.label}</span>
                <span className="mx-1 block h-1.5 rounded-full bg-slate-500/25">
                  <span className="block h-full rounded-full bg-rose-400/70" style={{ width: `${row.pct}%` }} />
                </span>
                <span className="block text-[8.5px] text-slate-400">육성 속도 {row.pct}%</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400 break-keep">
            한 시즌에 각성이 몰리면 다음 선수는 느려집니다. 못 채운 게이지의 25%(최대 30)는 팀에 남은 선수에게 다음 시즌으로 이어집니다.
          </p>
        </div>

        {/* v12.43.0: 📈 성장 기록 탭 미리보기 */}
        <div className="sm:col-span-12 rounded-md bg-panel p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold">
            <span className="text-sky-200">📈 성장 기록</span>
            <span className="hud-chip">선수별 최근 40건</span>
          </div>
          <div className="grid grid-cols-3 gap-1 text-center text-[9.5px] font-extrabold tabular-nums">
            <span className="rounded bg-raised px-1 py-1 text-sky-200">누적 스탯 +7</span>
            <span className="rounded bg-raised px-1 py-1 text-amber-200">해금 스타일 1개</span>
            <span className="rounded bg-raised px-1 py-1 text-rose-200">포텐 각성 1명</span>
          </div>
          <div className="space-y-1 text-[9.5px] font-bold">
            <div className="flex items-center gap-1.5 rounded bg-raised px-1.5 py-1">
              <span className="hud-chip shrink-0">S1 리그 14R</span>
              <span className="shrink-0 rounded border border-sky-400/30 bg-sky-500/10 px-1 text-sky-200">능력치</span>
              <span className="min-w-0 truncate text-slate-300">레지스타 실전 · PAS 81→82</span>
            </div>
            <div className="flex items-center gap-1.5 rounded bg-raised px-1.5 py-1">
              <span className="hud-chip shrink-0">S1 리그 22R</span>
              <span className="shrink-0 rounded border border-amber-400/35 bg-amber-500/10 px-1 text-amber-200">스타일</span>
              <span className="min-w-0 truncate text-slate-300">「후방조율」 영구 해금</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step6Visual() {
  return (
    <div className="rounded-lg border border-line bg-canvas p-3.5 sm:p-4 space-y-2.5">
      {/* 3-Season Dynasty Progression Strip */}
      <div className="rounded-md bg-panel p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="hud-title hud-title--gold text-[11px]">
            시즌 1 완료 후 → 3시즌 왕조(Dynasty) 도전!
          </span>
          <span className="hud-chip font-mono border-amber-400/40 bg-amber-500/15 text-amber-200">
            주간·역대 왕조 TOP 30 (단판과 분리)
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-center text-[9.5px]">
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-emerald-300">1. 에이징</div>
            <div className="text-[8.5px] text-slate-400">성적 연동·꿈틀↑</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-amber-300">2. 재정·코치</div>
            <div className="text-[8.5px] text-slate-400">유지비·클래식</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-cyan-300">3. 유스 콜업</div>
            <div className="text-[8.5px] text-slate-400">OVR 74~80</div>
          </div>
          <div className="rounded-md bg-raised px-1.5 py-1.5">
            <div className="font-black text-sky-300">4. 여름 이적</div>
            <div className="text-[8.5px] text-slate-400">적응 1G·개막</div>
          </div>
        </div>
      </div>

      {/* v12.61.0: 자동 저장 · 이어하기 · 확인 단계 미니 도식 */}
      <div className="rounded-md bg-panel p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-bold">
          <span className="text-slate-300">자동 저장 · 이어하기</span>
          <span className="hud-chip border-sky-400/40 bg-sky-500/12 text-sky-200 whitespace-nowrap">
            v12.61
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded bg-canvas px-2 py-1.5" aria-hidden="true">
          <div className="min-w-0 leading-tight">
            <span className="block text-[10px] font-black text-white">이어하기</span>
            <span className="block truncate text-[9px] text-slate-400">내 구단 · 시즌 2 · 12R / 38R</span>
          </div>
          <span className="shrink-0 rounded border border-emerald-400/50 bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-200">
            ▶ 계속
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-bold" aria-hidden="true">
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-emerald-200">[타이틀]</span>
            <span className="block text-[8.5px] text-slate-400">세이브 그대로</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-amber-200">백업 보관</span>
            <span className="block text-[8.5px] text-slate-400">읽기 실패 → 내보내기</span>
          </div>
          <div className="rounded bg-canvas px-1 py-1.5">
            <span className="block text-rose-200">두 번 눌러 확정</span>
            <span className="block text-[8.5px] text-slate-400">삭제 · 새 커리어</span>
          </div>
        </div>
      </div>

      {/* Header Guide & ? Button Reminder */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-panel px-3 py-2">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-200">
          <span>궁금할 땐 화면 곳곳의 ? 버튼을 탭하세요</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hud-chip border-emerald-400/50 bg-emerald-500/15 text-emerald-200">
            <BookOpen className="w-3 h-3" />
            가이드북
          </span>
          <span className="hud-chip border-sky-400/50 bg-sky-500/15 text-sky-200">
            <HelpCircle className="w-3 h-3" />
            ? 도움말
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
    headline: '드래프트부터 트레블, 그리고 3시즌 왕조(Dynasty)까지',
    bullets: [
      '나만의 16인 스쿼드로 5대 리그 · 자국 컵 · 36팀 챔피언스리그 3관왕(트레블)에 도전하고, 시즌 1 결산 후 [다음 시즌 왕조 이어가기]로 딱 3시즌 왕조를 완성할 수 있습니다.',
      `시즌 1은 단일 글로벌 랭킹(역대 TOP 30 · 주간 TOP 10 · 일일 TOP 20), 3시즌 완주는 별도 글로벌 왕조 랭킹(주간·역대 각 TOP 30)으로 격리 집계되며, 드림 매치에서 역대 24팀·년도별 베스트 11(${ERA_BEST_XI_DREAM_TEAMS.length}팀)·내 명전 팀(셀프 매치)과 겨룰 수 있습니다.`,
    ],
    visual: <Step1Visual />,
  },
  {
    id: 'manager',
    shortLabel: '2. 감독',
    headline: '14종 감독 특성으로 팀의 축구 철학을 결정',
    bullets: [
      '드래프트 풀(5대 리그 전체 체크 시 글로벌 랭킹 적격)·포메이션 설정 후 14종 감독 특성 중 원하는 능력을 선택하거나 랜덤 배정받습니다.',
      '감독 궁합 선수는 ★ 보너스를 받고, 모을수록 팀 전력과 2D 경기 색깔이 뚜렷해집니다.',
    ],
    visual: <Step2Visual />,
  },
  {
    id: 'draft',
    shortLabel: '3. 예산·FFP',
    headline: `예산 €${DRAFT_BUDGET_CAP_M}M · 클래식 €${LEGEND_FLAT_DRAFT_COST_M}M · 잔액 100% 이월`,
    bullets: [
      `후보를 클릭해 피치에 프리뷰 배치하면 시너지(4선+ 권장)·예산 변화·각성 잠재(포텐↑/육성)가 즉시 계산되며, 아낀 예산은 기본 개막 지원금 €${SEASON1_BASE_OPENING_GRANT_M}M과 합산해 100% 이적 예산으로 이월됩니다.`,
      '시대별 클래식(60s~10s)·슈퍼스타를 과도하게 모아 예산을 초과하면 FFP 1·2단계 제재(겨울 영입 제한·케미/점수 감점)가 적용되니 원석 육성과 균형 있게 구성하세요.',
    ],
    visual: <Step3Visual />,
  },
  {
    id: 'tactics',
    shortLabel: '4. 전술·뉴스',
    headline: `5구역 수싸움 · 2D 터치라인 개입 · 상단 📰 뉴스 활용`,
    bullets: [
      `같은 포메이션·전술을 약 ${ADAPTATION_HISTORY_WINDOW}경기 연속 반복하면 파훼 경계(${EXPOSURE_DANGER_THRESHOLD}+)에 도달하지만, 포메이션이나 전술 하나만 바꿔도 크게 내려갑니다. 원래 조합으로 바로 돌아가면 다시 올라갑니다.`,
      '2D 중계의 전술 콘솔에서 [잠그기·균형·총공세] 템포 전환과 상대 에이스 1:1 밀착 마크(수비·속도·피지컬·체력 기반 ★최적/✓추천 표시)를 실시간 지휘하세요. 점유율·xG·슈팅 등 경기 지표는 상한 없이 전력과 전술에 따라 실축처럼 반영됩니다.',
      'IQ(판단·침착)가 높은 선수일수록 2D 경기에서 압박받는 동료 곁으로 빠르게 다가가 숨통을 틔우고, 빈 공간으로 수비를 끌어내며, 동료가 비운 자리를 먼저 메웁니다. 패스가 날아오는 동안 다음 동작을 미리 읽어 원터치·힐패스·플릭으로 바로 이어 주기도 합니다.',
      '5대 전술은 2D 경기에서 모양부터 다릅니다. 점유는 좁은 패스 길과 원터치, 게겐프레싱은 가장 높은 라인과 2~3명 동시 압박, 역습은 촘촘한 블록과 하프라인에 남는 공격수, 측면 공격은 넓은 폭과 이른 크로스, 밸런스는 경기 흐름에 맞춰 기어를 바꿉니다.',
      '새 역할 4종: 폴스 9가 내려와 센터백을 끌어내면 윙어가 그 뒤로 뛰고, 박스 투 박스는 두 박스를 오가며, 섀도 스트라이커는 늦게 박스로 들어가고, 턱인 풀백은 반대편 풀백이 올라가면 좁혀 3백을 만듭니다. 원터치 연계와 압박 탈출은 정해진 장면이 아니라 선수의 IQ·패스·호흡에서 나옵니다.',
      '팀 중심축은 2D에서 선택으로 보입니다. 피니시는 박스 빈틈으로 뛰고 동료가 마지막 패스를 넣으며, 측면 크랙은 측면에서 1대1로 부딪칩니다. 수비 중심축 라인 지휘(골키퍼도 가능)는 수비 라인을 한 줄로 세우고, 방파제는 상대 에이스를 골문 쪽에서 먼저 잡습니다. 경기 후 전술 리포트의 [내 전술 흔적]에서 확인하세요.',
      '상대 감독도 개별 역할·중심축을 씁니다. 매치 프리뷰 [상대 선수별 역할] 탭에서 선수마다 ✓ 대응 중 / ⚠ 주의를 확인하고 [카운터 설정]으로 바로 맞서세요. 같은 중심축을 4경기 연속 쓰면 상대가 동선을 읽습니다.',
      '경고 · 퇴장은 경기장에서 실제로 불린 반칙에서만 나오고 기록 · 평점과 그대로 맞습니다. 전 · 후반 끝에는 그 하프의 골 · 카드 · 반칙 · 교체만큼 추가 시간이 붙고(스코어보드 +N, 시계 45+2\'), 위험한 공격 중에는 휘슬이 울리지 않습니다. 박스 안에서 각이 열리면 바로 슈팅하고, 드리블이 뛰어난 선수는 두세 명을 연달아 제칩니다.',
      '싱글 플레이 · 드림 매치 2D 경기의 결과는 미리 정해져 있지 않습니다. 결정적인 전개는 가까이 비추고 위력 있는 슈팅에만 짧은 슬로우가 걸리며, 골 · 선방 · 블록 · 빗나감은 그 순간 경기장에서 갈려 스코어와 평점에 그대로 기록됩니다. 문자 중계에서 중간에 들어와도 그 뒤부터는 경기장에서 정해집니다. 팀 전력은 공격을 만드는 횟수로 나타납니다.',
      '2D 경기는 FIFA 오프사이드 규칙을 따릅니다. 공격수는 패스 타이밍에 맞춰 뛰어들다 한 박자 일찍 나가면 깃발에 걸리고(역습 팀일수록 자주), 박빙 판정은 VAR이 판독해 수비 팀 간접 프리킥으로 다시 시작합니다. 골키퍼도 뒷공간 공을 먼저 걷어내러 나오고, 손 닿는 루즈볼은 바로 잡거나 걷어냅니다. 라보나·베르바토프 턴 같은 화려한 동작은 드리블 85 이상 기술자만 씁니다.',
    ],
    visual: <Step4Visual />,
  },
  {
    id: 'growth',
    shortLabel: '5. 훈련·유스·FA',
    headline: '훈련장 육성 · 성골 유스 아카데미 · 피치 프리뷰 & 실시간 배당',
    bullets: [
      '[훈련장] 집중 육성은 ① 시너지 4선+ · ② OVR 84 이하 · ③ 감독 궁합 3박자가 계단식으로 반영되어 3박자 일반 약 30~38경기(성골 유스 약 24~31경기), 2박자 일반 약 66~89경기(유스 약 47~65경기) 내외로 영구 각성에 도달하며, 각성 상승분은 잠재력 한계치에서 제외되어 진정한 한계 돌파로 누적됩니다. 성골 유스 3명(OVR 74~80 · 극희귀 최대 95 세대 천재 · 비공개 잠재력 스카우트 리포트 · €0 콜업 · 훈련 +30% · 성골 유대 백금선)과 함께 키워 보세요.',
      '스쿼드 [📈 성장 기록] 탭에서 역할 실전 스탯 상승 · 스타일 해금 · 포텐 각성 · 유스 성장을 시간순으로 모아 보고, 대시보드 [실시간 배당] · 반환점 [전반기 중간결산] · 상시 [FA 영입]으로 시즌 중 라인업을 정비하세요.',
    ],
    visual: <Step5Visual />,
  },
  {
    id: 'ready',
    shortLabel: '6. 왕조·도움',
    headline: '3시즌 왕조 오프시즌 & 화면 곳곳의 ? 도움말 활용',
    bullets: [
      '시즌 1·2 종료 후 [다음 시즌 왕조 이어가기]를 누르면 에이징·재정 정산·재계약 & [선수 판매]·유스 아카데미·여름 이적시장(현실적 구단 수요 매각 · OVR 77+ 1회 할인 급매 · 구단 협상/역제안 · 유동 NFS & [스쿼드 · 전술] 탭 지원) 4단계를 거쳐 3시즌 왕조에 도전하며, 시즌 3 완주 시 [왕조 명예의 전당](전 선수 3년 누적 장부 · TOP 3 · 4대 기록상 · 프랜차이즈 스타 · 금테 베스트 XI)이 헌정됩니다.',
      '커리어는 자동 저장됩니다. 상단 [타이틀]은 커리어를 지우지 않고, 타이틀 화면의 [이어하기]로 바로 돌아옵니다. 영입은 확인 시트에서 한 번 더 확정하고, 삭제 · 새 커리어처럼 되돌릴 수 없는 버튼은 두 번 눌러야 실행됩니다.',
      '플레이 중 규칙이나 수치가 헷갈릴 땐 언제든 각 화면의 ? 버튼이나 우상단 [가이드]를 눌러 즉시 확인하세요!',
    ],
    visual: <Step6Visual />,
  },
];

interface SoloVisualTutorialModalProps {
  open: boolean;
  mode: 'onboarding' | 'replay';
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
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() =>
    isSoloTutorialDismissed(),
  );
  const touchStartXRef = useRef<number | null>(null);

  useBodyScrollLock(open);

  const finishAndExit = useCallback(
    (shouldProceed: boolean) => {
      if (mode === 'onboarding') {
        setSoloTutorialDismissed(dontShowAgain);
      } else if (dontShowAgain !== isSoloTutorialDismissed()) {
        setSoloTutorialDismissed(dontShowAgain);
      }
      onClose();
      if (shouldProceed && onProceed) {
        onProceed();
      }
    },
    [dontShowAgain, mode, onClose, onProceed],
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
  }, [open, finishAndExit, mode]);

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
            <h2 className="modal-title truncate text-[13px] sm:text-[15px]">
              Road To Treble 입문 튜토리얼
            </h2>
            <span className="hud-chip font-mono shrink-0 border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              {stepIndex + 1} / {TUTORIAL_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mode === 'onboarding' && (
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
              onClick={() => finishAndExit(mode === 'onboarding')}
              aria-label="튜토리얼 닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clickable 6-Step Indicator Bar */}
        <div className="shrink-0 px-4 sm:px-5 pt-1">
          <div className="grid grid-cols-3 sm:grid-cols-6">
            {TUTORIAL_STEPS.map((st, idx) => {
              const active = idx === stepIndex;
              const passed = idx < stepIndex;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`min-w-0 border-b-2 px-1.5 py-2 text-center text-[10.5px] sm:text-[11px] transition-colors duration-150 cursor-pointer whitespace-nowrap truncate touch-manipulation ${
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
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 sm:px-6 py-4 sm:py-5 space-y-4">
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
          <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={dontShowAgain}
              onClick={() => setDontShowAgain((v) => !v)}
              className={`flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer ${
                dontShowAgain
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-slate-600 bg-panel text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </button>
            <span>다음부터 보지 않기</span>
          </label>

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
                onClick={() => finishAndExit(mode === 'onboarding')}
                className="btn-primary px-4 py-2 text-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {mode === 'onboarding' ? '시즌 시작하기' : '닫기'}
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
