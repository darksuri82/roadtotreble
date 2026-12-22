import type { BoardReviewResult, ClubTier } from '../types/clubBusiness';
import type { SeasonBudgetState } from '../types/game';
import type { LeagueId } from '../types/league';
import type { Player } from '../types/player';
import {
  createOpeningSeasonBudgetState,
  DRAFT_BUDGET_CAP_M,
  FFP_TIER1_MAX_EXCESS_RATIO,
  SEASON1_BASE_OPENING_GRANT_M,
} from './budgetEngine';

/**
 * v12.89.0 Club tiers (빅클럽 / 중위권 / 스몰클럽) for solo careers.
 *
 * A tier changes only the user's own club: draft money, how much of it survives the draft, FFP slack,
 * wage support, the base sponsor and what the board expects. Opponents are never touched.
 * Careers saved before v12.89 have no tier and keep the old economy in full (`resolveTierProfile` → null).
 */
export interface ClubTierProfile {
  id: ClubTier;
  label: string;
  difficultyLabel: string;
  tagline: string;
  draftCapM: number;
  /** share of unspent draft money that stays in the transfer pot */
  draftCarryRate: number;
  openingGrantM: number;
  /** FFP stage 1 covers overspending up to this ratio; beyond it is stage 2 */
  ffpStage1Ratio: number;
  /** squad upkeep the owner picks up (0 = the club pays all of it) */
  upkeepSupportRate: number;
  /** season-long base sponsor at reputation 50 */
  baseSponsorM: number;
  /** size of one active sponsor deal at reputation 50 */
  dealScaleM: number;
  /** board money paid at the end of the season when the target rank is hit */
  boardGrantM: number;
  /** league rank the board expects; leagues differ in depth, so the same club is asked for more in a thinner one */
  boardTargetRanks: Record<LeagueId, number>;
  /** the target before a league is picked */
  boardTargetSummary: string;
  startingReputation: number;
  /** official global ranking entry */
  rankingEligible: boolean;
}

export const CLUB_TIER_PROFILES: Record<ClubTier, ClubTierProfile> = {
  small: {
    id: 'small',
    label: '스몰클럽',
    difficultyLabel: '하드',
    tagline: '빠듯한 살림으로 강호를 넘는 도전',
    draftCapM: 500,
    draftCarryRate: 0.5,
    openingGrantM: 8,
    ffpStage1Ratio: 0.08,
    upkeepSupportRate: 0,
    baseSponsorM: 8,
    dealScaleM: 9,
    boardGrantM: 10,
    boardTargetRanks: { epl: 10, laliga: 7, seriea: 7, bundesliga: 6, ligue1: 5 },
    boardTargetSummary: '리그 중상위권',
    startingReputation: 35,
    rankingEligible: true,
  },
  mid: {
    id: 'mid',
    label: '중위권 클럽',
    difficultyLabel: '노멀',
    tagline: '균형 잡힌 예산으로 유럽 무대에 도전',
    draftCapM: 650,
    draftCarryRate: 0.5,
    openingGrantM: 14,
    ffpStage1Ratio: 0.12,
    upkeepSupportRate: 0.2,
    baseSponsorM: 26,
    dealScaleM: 12,
    boardGrantM: 16,
    boardTargetRanks: { epl: 6, laliga: 4, seriea: 4, bundesliga: 4, ligue1: 4 },
    boardTargetSummary: '유럽 대항전 진출',
    startingReputation: 50,
    rankingEligible: false,
  },
  big: {
    id: 'big',
    label: '빅클럽',
    difficultyLabel: '이지',
    tagline: '넉넉한 자금, 우승이 아니면 실패',
    draftCapM: DRAFT_BUDGET_CAP_M,
    draftCarryRate: 0.5,
    openingGrantM: 24,
    ffpStage1Ratio: FFP_TIER1_MAX_EXCESS_RATIO,
    upkeepSupportRate: 0.4,
    baseSponsorM: 52,
    dealScaleM: 16,
    boardGrantM: 30,
    boardTargetRanks: { epl: 1, laliga: 1, seriea: 1, bundesliga: 1, ligue1: 1 },
    boardTargetSummary: '리그 우승 · 트레블 도전',
    startingReputation: 70,
    rankingEligible: false,
  },
};

/** Easiest → hardest is the wrong reading order here: the official challenge comes first. */
export const CLUB_TIER_ORDER: readonly ClubTier[] = ['small', 'mid', 'big'];

export function isClubTier(value: unknown): value is ClubTier {
  return value === 'small' || value === 'mid' || value === 'big';
}

/** Null means "saved before v12.89": the caller must keep the old economy. */
export function resolveTierProfile(
  tier: ClubTier | null | undefined,
): ClubTierProfile | null {
  return isClubTier(tier) ? CLUB_TIER_PROFILES[tier] : null;
}

/** What to print for a record or save: careers without a tier played on big-club money. */
export function resolveDisplayTier(tier: ClubTier | null | undefined): ClubTier {
  return isClubTier(tier) ? tier : 'big';
}

export function getTierDraftCapM(tier: ClubTier | null | undefined): number {
  return resolveTierProfile(tier)?.draftCapM ?? DRAFT_BUDGET_CAP_M;
}

export function getTierOpeningGrantM(tier: ClubTier | null | undefined): number {
  return resolveTierProfile(tier)?.openingGrantM ?? SEASON1_BASE_OPENING_GRANT_M;
}

export function getTierFfpStage1Ratio(tier: ClubTier | null | undefined): number {
  return resolveTierProfile(tier)?.ffpStage1Ratio ?? FFP_TIER1_MAX_EXCESS_RATIO;
}

export function getTierDraftCarryRate(tier: ClubTier | null | undefined): number {
  return resolveTierProfile(tier)?.draftCarryRate ?? 1;
}

/** What the board asks for in this league. */
export function getBoardTarget(tier: ClubTier, leagueId: LeagueId): { rank: number; label: string } {
  const p = CLUB_TIER_PROFILES[tier];
  const rank = p.boardTargetRanks[leagueId] ?? p.boardTargetRanks.epl;
  return { rank, label: rank === 1 ? p.boardTargetSummary : `리그 ${rank}위 이내` };
}

/** Season 1 budget for the picked tier (or the old one when there is no tier). */
export function createTierOpeningBudgetState(
  squad: (Player | null)[],
  tier: ClubTier | null | undefined,
): SeasonBudgetState {
  const profile = resolveTierProfile(tier);
  if (!profile) return createOpeningSeasonBudgetState(squad);
  return createOpeningSeasonBudgetState(squad, profile.draftCapM, {
    openingGrantM: profile.openingGrantM,
    carryRate: profile.draftCarryRate,
    ffpStage1Ratio: profile.ffpStage1Ratio,
  });
}

/** Official global rankings (single season and 3-season dynasty) take small-club careers only. */
export function isTierRankingEligible(tier: ClubTier | null | undefined): boolean {
  return resolveTierProfile(tier)?.rankingEligible ?? false;
}

export const TIER_RANKING_NOTICE =
  '글로벌 랭킹은 스몰클럽 전용이며, 기록은 내 명예의 전당에 보관됩니다.';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Reputation 50 is the reference; 0 pays 60%, 100 pays 140%. */
export function reputationMoneyFactor(reputation: number): number {
  return 0.6 + (clamp(reputation, 0, 100) / 100) * 0.8;
}

/** Season-end base sponsor a career of this tier is heading for on day one (it moves with reputation). */
export function startingSponsorM(tier: ClubTier): number {
  const p = CLUB_TIER_PROFILES[tier];
  return Math.round(p.baseSponsorM * reputationMoneyFactor(p.startingReputation));
}

/**
 * League money for tier careers: a small fixed TV share plus a merit share that rises with every place.
 * (The old table paid €88M for finishing last; careers without a tier still use it.)
 */
export const TIER_LEAGUE_TV_SHARE_M = 44;
export const TIER_LEAGUE_MERIT_M = 116;

export function computeTierLeaguePrizeM(rank: number, leagueSize: number): number {
  const size = Math.max(2, leagueSize);
  const x = clamp((size - rank) / (size - 1), 0, 1);
  return Math.round(TIER_LEAGUE_TV_SHARE_M + TIER_LEAGUE_MERIT_M * x ** 1.3);
}

/** Every place above or below the target moves the grant by the same step. */
export const BOARD_GRANT_STEP = 0.1;

export function computeBoardReview(params: {
  tier: ClubTier;
  leagueId: LeagueId;
  finalRank: number;
  reputation: number;
  wonCup?: boolean;
  wonUcl?: boolean;
}): BoardReviewResult {
  const { tier, leagueId, finalRank, reputation, wonCup = false, wonUcl = false } = params;
  const p = CLUB_TIER_PROFILES[tier];
  const target = getBoardTarget(tier, leagueId);
  const gap = target.rank - finalRank;
  const trophyLift = (wonCup ? 0.15 : 0) + (wonUcl ? 0.35 : 0);
  const grantFactor = Math.round(clamp(1 + gap * BOARD_GRANT_STEP + trophyLift, 0, 2) * 100) / 100;
  const repDelta = clamp(gap * 1.6, -14, 14) + (finalRank === 1 ? 5 : 0) + (wonCup ? 4 : 0) + (wonUcl ? 9 : 0);
  return {
    tier,
    targetRank: target.rank,
    targetLabel: target.label,
    finalRank,
    met: finalRank <= target.rank,
    grantFactor,
    grantM: Math.round(p.boardGrantM * grantFactor),
    reputationBefore: Math.round(reputation),
    reputationAfter: Math.round(clamp(reputation + repDelta, 0, 100)),
  };
}
