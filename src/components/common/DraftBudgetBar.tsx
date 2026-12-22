import { AlertTriangle, Coins, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  computePlayerDraftCostM,
  describeMpFfpTransferRule,
  evaluateSquadBudget,
  FFP_TIER1_CHEM_PENALTY,
  FFP_TIER1_LOSS_MORALE_EXTRA,
  FFP_TIER1_SCORE_PENALTY_PCT,
  FFP_TIER1_WINTER_MAX_ACQUISITIONS,
  FFP_TIER2_CHEM_PENALTY,
  FFP_TIER2_LOSS_MORALE_EXTRA,
  FFP_TIER2_SCORE_PENALTY_PCT,
  FFP_TIER2_WINTER_MAX_LOANS,
  LEGEND_FLAT_DRAFT_COST_M,
} from '../../engine/budgetEngine';
import {
  getTierDraftCapM,
  getTierDraftCarryRate,
  getTierFfpStage1Ratio,
} from '../../engine/clubTierEngine';
import type { ClubTier } from '../../types/clubBusiness';
import type { Player } from '../../types/player';
import { InfoHelpButton } from './InfoHelpButton';
import { formatSignedEuroM } from '../../utils/numberFormat';

interface DraftBudgetBarProps {
  /** Currently drafted squad players (starters + bench, nulls ignored) */
  players: readonly (Player | null | undefined)[];
  /** Optional candidate currently hovered/selected to preview delta */
  previewPlayer?: Player | null;
  compact?: boolean;
  /** solo careers only: the club tier sets the cap, the FFP slack and the carry-over */
  clubTier?: ClubTier;
  /** multiplayer league draft: three transfer windows, no winter market or loans */
  multiplayer?: boolean;
}

export function DraftBudgetBar({
  players,
  previewPlayer = null,
  compact = false,
  clubTier,
  multiplayer = false,
}: DraftBudgetBarProps) {
  const stage1Ratio = getTierFfpStage1Ratio(clubTier);
  const stage1Pct = Math.round(stage1Ratio * 100);
  const carryRate = getTierDraftCarryRate(clubTier);
  const budgetOptions = { capM: getTierDraftCapM(clubTier), ffpStage1Ratio: stage1Ratio };
  const summary = evaluateSquadBudget(players, budgetOptions);
  const projected = evaluateSquadBudget(players, { ...budgetOptions, previewPlayer });
  const previewCost = previewPlayer
    ? computePlayerDraftCostM(previewPlayer)
    : 0;
  const hasPreview = previewCost > 0;

  const tier1LimitM = summary.capM;
  const tier2LimitM = Math.floor(summary.capM * (1 + stage1Ratio));
  const trackMaxM = Math.round(summary.capM * 1.28); // Visual track max

  const baseFillPct = Math.min(100, (summary.spentM / trackMaxM) * 100);
  const projectedFillPct = Math.min(100, (projected.spentM / trackMaxM) * 100);
  const previewSegPct = Math.max(0, projectedFillPct - baseFillPct);
  const capMarkerPct = (tier1LimitM / trackMaxM) * 100;
  const tier2MarkerPct = (tier2LimitM / trackMaxM) * 100;

  // Remaining amounts to Tier 1 (budget cap) and Tier 2 (+15%) based on live projected total
  const activeSpentM = hasPreview ? projected.spentM : summary.spentM;
  const activeTier = hasPreview ? projected.ffpTier : summary.ffpTier;
  const toTier1M = tier1LimitM - activeSpentM; // >0 remaining, <0 exceeded
  const toTier2M = tier2LimitM - activeSpentM; // >0 remaining, <0 exceeded

  const isOverCap = activeTier >= 1;
  const isTier2 = activeTier === 2;

  // Solo careers have one winter window; the multiplayer league opens three short ones
  const stage1Market = multiplayer
    ? describeMpFfpTransferRule(1)
    : `겨울 영입은 임대까지 합쳐 ${FFP_TIER1_WINTER_MAX_ACQUISITIONS}건`;
  const stage2Market = multiplayer
    ? describeMpFfpTransferRule(2)
    : `겨울 현금 영입 불가(임대 ${FFP_TIER2_WINTER_MAX_LOANS}건과 FA만)`;

  const containerStyle = isTier2
    ? 'border-rose-500/70 bg-rose-500/[0.07]'
    : isOverCap
      ? 'border-rose-500/45 bg-rose-500/[0.04]'
      : hasPreview
        ? 'border-sky-400/45 bg-panel'
        : 'border-emerald-500/30 bg-panel';

  const baseBarClass =
    summary.ffpTier === 2
      ? 'bg-rose-500'
      : summary.ffpTier === 1
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const previewSegClass =
    projected.ffpTier >= 1
      ? 'bg-rose-400/80'
      : 'bg-sky-400/70';

  const tierTone =
    activeTier === 2
      ? {
          badge: 'bg-rose-500/15 text-rose-200 border-rose-400/50',
          label: `FFP 2단계 (+${projected.excessPct}%)`,
          icon: <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />,
        }
      : activeTier === 1
        ? {
            badge: 'bg-rose-500/10 text-rose-200 border-rose-400/40',
            label: `FFP 1단계 (+${projected.excessPct}%)`,
            icon: <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />,
          }
        : {
            badge: 'bg-emerald-500/10 text-emerald-200 border-emerald-500/35',
            label: '예산 안',
            icon: <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />,
          };

  return (
    <div
      className={`rounded-lg border transition-colors duration-150 ${containerStyle} ${
        compact ? 'px-3 py-2.5 sm:px-4 sm:py-3' : 'px-4 py-3'
      }`}
    >
      {/* Top Row: Spent / Cap + Live Preview + Status Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {tierTone.icon}
          <span className="text-xs font-extrabold tracking-tight text-slate-100 whitespace-nowrap">
            드래프트 예산
          </span>
          <span
            className={`text-sm sm:text-base font-black tabular-nums whitespace-nowrap ${
              isOverCap ? 'text-rose-300' : 'text-white'
            }`}
          >
            €{summary.spentM}M
            <span className="text-slate-400 font-bold text-xs sm:text-sm">
              {' '}/ €{summary.capM}M
            </span>
          </span>

          {hasPreview && previewPlayer && (
            <span
              className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                projected.ffpTier >= 1
                  ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                  : 'border-sky-400/45 bg-sky-500/12 text-sky-200'
              }`}
            >
              {previewPlayer.name} {formatSignedEuroM(previewCost)} → €{projected.spentM}M
              {projected.ffpTier >= 1 ? ' (초과)' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {projected.remainingM > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-200 tabular-nums whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
              이월 €{Math.round(projected.remainingM * carryRate)}M
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-black whitespace-nowrap ${tierTone.badge}`}
            >
              {tierTone.label}
            </span>
          )}
          <InfoHelpButton
            title="드래프트 예산과 FFP"
            align="right"
            guideTab="budget"
            guideSection="guide-budget-ffp"
            items={[
              carryRate >= 1
                ? `16명을 €${summary.capM}M 안에서 뽑습니다. 남은 돈은 모두 이적 자금이 됩니다.`
                : `16명을 €${summary.capM}M 안에서 뽑습니다. 남은 돈의 ${Math.round(carryRate * 100)}%는 이적 자금이 됩니다.`,
              `시대별 클래식은 누구나 €${LEGEND_FLAT_DRAFT_COST_M}M입니다. 여럿 모으면 예산을 넘기기 쉽습니다.`,
              `FFP 1단계 (${stage1Pct}%까지 초과): 이월 없음, ${stage1Market}, 팀 케미 -${FFP_TIER1_CHEM_PENALTY}. 지면 사기가 ${FFP_TIER1_LOSS_MORALE_EXTRA}단계 더 떨어지고 점수는 ${FFP_TIER1_SCORE_PENALTY_PCT}% 깎입니다.`,
              `FFP 2단계 (${stage1Pct}% 넘게 초과): 이월 없음, ${stage2Market}, 팀 케미 -${FFP_TIER2_CHEM_PENALTY}. 지면 사기가 ${FFP_TIER2_LOSS_MORALE_EXTRA}단계 더 떨어지고 점수는 ${FFP_TIER2_SCORE_PENALTY_PCT}% 깎입니다.`,
            ]}
          />
        </div>
      </div>

      {/* High-Visibility Progress Slider with Live Preview Extension & Tier 1 / Tier 2 Threshold Markers */}
      <div className="relative mt-2.5">
        <div className="relative h-2.5 w-full rounded-full bg-canvas border border-line overflow-hidden">
          {/* Confirmed Spent Bar */}
          <div
            className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${baseBarClass}`}
            style={{ width: `${baseFillPct}%` }}
          />
          {/* Live Preview Candidate Extension Bar */}
          {previewSegPct > 0 && (
            <div
              className={`absolute inset-y-0 transition-[width,left] duration-200 ${previewSegClass}`}
              style={{
                left: `${baseFillPct}%`,
                width: `${previewSegPct}%`,
              }}
            />
          )}
          {/* 100% Cap Marker (Tier 1 Boundary) */}
          <div
            className="absolute inset-y-0 w-0.5 bg-amber-300 z-10"
            style={{ left: `${capMarkerPct}%` }}
            title={`예산 한도 €${tier1LimitM}M`}
          />
          {/* Stage 2 Boundary Marker */}
          <div
            className="absolute inset-y-0 w-0.5 bg-rose-400 z-10"
            style={{ left: `${tier2MarkerPct}%` }}
            title={`FFP 2단계 €${tier2LimitM}M`}
          />
        </div>

        {/* Explicit Remaining Amounts to 1st & 2nd Boundaries */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold whitespace-nowrap ${
                toTier1M >= 0
                  ? 'bg-amber-500/12 text-amber-200 border border-amber-400/30'
                  : 'bg-rose-500/15 text-rose-200 border border-rose-400/45'
              }`}
            >
              {toTier1M >= 0
                ? `한도까지 €${toTier1M}M`
                : `한도보다 €${Math.abs(toTier1M)}M 초과`}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold whitespace-nowrap ${
                toTier2M >= 0
                  ? 'bg-slate-400/7 text-slate-200 border border-line'
                  : 'bg-rose-500/15 text-rose-200 border border-rose-400/45'
              }`}
            >
              {toTier2M >= 0
                ? `FFP 2단계까지 €${toTier2M}M`
                : `FFP 2단계 기준보다 €${Math.abs(toTier2M)}M 초과`}
            </span>
          </div>

          {activeTier > 0 && (
            <span className="text-[11px] font-bold text-rose-300 break-keep">
              {activeTier === 1
                ? `${stage1Market}, 케미 -${FFP_TIER1_CHEM_PENALTY}, 점수 -${FFP_TIER1_SCORE_PENALTY_PCT}%`
                : `${stage2Market}, 케미 -${FFP_TIER2_CHEM_PENALTY}, 점수 -${FFP_TIER2_SCORE_PENALTY_PCT}%`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
