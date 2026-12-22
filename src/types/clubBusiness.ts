import type { Position } from './player';

/** v12.89.0 Club size picked at the start of a solo career. Saves from before v12.89 carry none. */
export type ClubTier = 'small' | 'mid' | 'big';

/** How willing the other side of a negotiation is to move. */
export type NegotiationStance = 'warm' | 'firm' | 'tough';

// ── Sponsors ────────────────────────────────────────────────────────────────

export type SponsorDealKind = 'advance' | 'balanced' | 'performance';

export type SponsorPersonality = 'publicity' | 'stability' | 'local' | 'corporate';

export type SponsorGoalKind = 'points' | 'wins' | 'goals' | 'clean_sheets' | 'rank';

export interface SponsorGoal {
  kind: SponsorGoalKind;
  /** points / wins / goals / clean sheets to reach, or the league rank to hold when the deal ends */
  target: number;
}

export interface SponsorTerms {
  /** paid the moment the contract is signed (€M) */
  advanceM: number;
  /** paid when the goal is met (€M) */
  bonusM: number;
  /** most the club can owe when the goal is missed; the bill follows the shortfall (€M) */
  penaltyM: number;
  goal: SponsorGoal | null;
}

export type SponsorLever = 'advance_up' | 'bonus_up' | 'penalty_down' | 'goal_down';

/** What the sponsor wants back for the lever it just refused. */
export interface SponsorCounterOffer {
  lever: SponsorLever;
  cost: 'penalty_up' | 'goal_up' | 'bonus_down' | 'advance_down';
}

export interface SponsorOffer {
  id: string;
  sponsorId: string;
  sponsorName: string;
  sponsorField: string;
  personality: SponsorPersonality;
  kind: SponsorDealKind;
  matches: number;
  terms: SponsorTerms;
  patience: number;
  maxPatience: number;
  /** levers the sponsor already agreed to (each one makes the next ask harder) */
  concessions: number;
  counter: SponsorCounterOffer | null;
  withdrawn?: boolean;
  lastReply?: string;
}

export interface SponsorDeal {
  id: string;
  sponsorId: string;
  sponsorName: string;
  kind: SponsorDealKind;
  terms: SponsorTerms;
  /** league rounds the deal covers: startRound + 1 … endRound */
  startRound: number;
  endRound: number;
  status: 'active' | 'met' | 'missed' | 'completed';
  /** cash that finally came in or went out at settlement (€M, signed; the advance is separate) */
  settledCashM?: number;
  finalValue?: number;
}

// ── Friendly / commercial days, youth scouting, sale talks ──────────────────

export type FriendlyLineup = 'first_team' | 'rotation' | 'reserves';

export type ScoutRegion = 'home' | 'europe' | 'south_america' | 'asia';

export interface ClubSaleTalk {
  /** offer id, bid id or contract player id this talk belongs to */
  id: string;
  kind: 'sale' | 'renewal' | 'youth_sale';
  playerId: string;
  stance: NegotiationStance;
  basePriceM: number;
  priceM: number;
  patience: number;
  maxPatience: number;
  /** % moved in the club's favour so far */
  agreedPct: number;
  /** lowest % the other side already refused (tells the player where the ceiling is) */
  refusedPct: number | null;
  /** % the other side offered instead of the refused ask */
  counterPct: number | null;
  /** talks are over: the price is final, or the other side walked away */
  closed?: 'final' | 'walked';
  lastReply?: string;
}

export interface YouthSaleOffer {
  id: string;
  playerId: string;
  buyerClubId: string;
  buyerClubName: string;
  buyerLeagueLabel: string;
  priceM: number;
  stance: NegotiationStance;
}

// ── Structured events (the inbox the Phase 2 manager phone reads) ───────────

export type ClubBusinessEventKind =
  | 'sponsor_offer'
  | 'sponsor_signed'
  | 'sponsor_walked'
  | 'sponsor_goal_met'
  | 'sponsor_goal_missed'
  | 'sponsor_completed'
  | 'friendly_played'
  | 'youth_scouted'
  | 'youth_signed'
  | 'youth_offer'
  | 'youth_sold'
  | 'agent_counter'
  | 'buyer_counter'
  | 'talks_collapsed'
  | 'debt_repaid'
  | 'board_review'
  | 'actions_refreshed';

export interface ClubBusinessEvent {
  id: string;
  kind: ClubBusinessEventKind;
  seasonNumber: number;
  round: number;
  /** who the message comes from (sponsor, club, agent, board) */
  sender: string;
  title: string;
  body: string;
  /** signed cash effect in €M (0 when money did not move) */
  cashDeltaM: number;
  tone: 'positive' | 'neutral' | 'negative';
  /** v12.91 not opened on the phone yet */
  unread?: boolean;
  refs?: {
    sponsorId?: string;
    dealId?: string;
    playerId?: string;
    clubId?: string;
    position?: Position;
  };
}

// ── Saved state ─────────────────────────────────────────────────────────────

export interface ClubBusinessLedger {
  sponsorM: number;
  friendlyM: number;
  youthSaleM: number;
  penaltyM: number;
  scoutingM: number;
}

export interface ClubBusinessState {
  seasonNumber: number;
  /** actions left in the current stretch of the season */
  actionsLeft: number;
  /** last season stretch that handed out actions (0-based) */
  lastStretch: number;
  /** 0–100, moves sponsor sizes and carries over between seasons */
  reputation: number;
  /** counts seeded rolls so a reloaded save repeats the same answers */
  rollCursor: number;
  offers: SponsorOffer[];
  offersRound: number | null;
  activeDeal: SponsorDeal | null;
  pastDeals: SponsorDeal[];
  friendliesPlayed: number;
  scoutProspects: import('./player').Player[];
  /** where the current prospects were found (their fee depends on it) */
  scoutRegion?: ScoutRegion;
  youthOffers: YouthSaleOffer[];
  talks: Record<string, ClubSaleTalk>;
  ledger: ClubBusinessLedger;
  events: ClubBusinessEvent[];
  unreadCount: number;
  /** unpaid deficit from last season (€M); incoming cash pays it off first */
  debtM: number;
}

// ── Board review ────────────────────────────────────────────────────────────

export interface BoardReviewResult {
  tier: ClubTier;
  targetRank: number;
  targetLabel: string;
  finalRank: number;
  met: boolean;
  /** multiplies the board grant for the next season */
  grantFactor: number;
  grantM: number;
  reputationBefore: number;
  reputationAfter: number;
}
