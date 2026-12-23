import type {
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  StaffCoachId,
  UserClubProfile,
} from './game';
import type {
  Club,
  LeagueId,
  PlayerSeasonStats,
  TacticId,
} from './league';
import type { SeasonScoreBreakdown } from './legacy';
import type { Player, Position, SubPosition } from './player';

export type DynastySeasonNumber = 1 | 2 | 3;

export type OffseasonStep = 1 | 2 | 3 | 4;

export interface PlayerOffseasonChange {
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  position: Position;
  oldAge: number;
  newAge: number;
  oldOvr: number;
  newOvr: number;
  ovrDelta: number;
  oldStamina: number;
  newStamina: number;
  retired: boolean;
  /** True when the prior season's ⚡꿈틀 paid off this offseason (step-up, or for a veteran a held/raised OVR) */
  fromPremonition?: boolean;
  /** v12.81.0: a 30+ player who rose or held against the age curve (⚡꿈틀 or a standout season) */
  lateBloom?: boolean;
  /** True when an other-club prospect made a rare performance-driven big jump (v11.5.0: no `awakening` record) */
  isAiBreakout?: boolean;
  reason: string;
}

/** v11.5.0: When a transfer actually happened (strict transfer-news timing gate) */
export type TransferOccurredPhase = 'offseason' | 'mid_season';

export interface TransferNewsTiming {
  /** Season in which the transfer occurred (undefined on pre-v11.5 saves) */
  seasonNumber?: number;
  /** 'offseason' = summer market before the season, 'mid_season' = in-season window (undefined on pre-v11.5 saves) */
  occurredPhase?: TransferOccurredPhase;
  /** League round at the time of the transfer (0 for offseason) */
  occurredRound?: number;
  /** True once a news article has been published for this event (never published twice) */
  newsPublished?: boolean;
}

export interface AiOffseasonTransferLog extends TransferNewsTiming {
  playerId: string;
  playerName: string;
  ovr: number;
  age: number;
  position: Position;
  fromClubName: string;
  toClubName: string;
  leagueId: LeagueId;
  feeM: number;
  /** Round when this mid-season/hijack deal occurred (undefined or 0 for offseason deals) */
  round?: number;
}

export interface OffseasonAgingReport {
  userChanges: PlayerOffseasonChange[];
  userRetirements: PlayerOffseasonChange[];
  worldNotableRetirements: PlayerOffseasonChange[];
  worldYouthBreakouts: PlayerOffseasonChange[];
  aiTransfers: AiOffseasonTransferLog[];
  prevStarterAvgOvr: number;
  postAgingStarterAvgOvr: number;
}

export type FanSentimentTier =
  | 'euphoric'
  | 'buzzing'
  | 'steady'
  | 'restless'
  | 'boycott';

export interface CommercialDecisionLog {
  id: string;
  eventTitle: string;
  chosenLabel: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  deferredCashDeltaM: number;
  ticketRevenueDeltaM: number;
  wasRisky: boolean;
  riskSucceeded: boolean;
  tone: 'positive' | 'mixed' | 'scandal' | 'deficit';
  summary: string;
}

export interface CommercialNewsCue {
  id: string;
  eventTitle: string;
  chosenLabel: string;
  headline: string;
  reactionText: string;
  deferredCashDeltaM: number;
  ticketRevenueDeltaM: number;
  tone: 'positive' | 'mixed' | 'scandal' | 'deficit';
  round: number;
  competition: 'league' | 'cup' | 'ucl';
}

export interface DepartedCorePlayerRecord {
  playerId: string;
  name: string;
  position: Position;
  ovr: number;
  wasOriginal: boolean;
  wasAwakened: boolean;
  departureKind: 'trade' | 'fa_release' | 'big_club_sale' | 'released';
  round: number;
}

export interface MatchdayRevenueBreakdown {
  baseHomeGateM: number;
  bigMatchBonusM: number;
  attackEntertainmentBonusM: number;
  starPowerBonusM: number;
  commercialTicketDeltaM: number;
  /** Negative (€M, 0..-5) ONLY when severe franchise dismantling or heavy squad churn occurs */
  squadIdentityPenaltyM: number;
  squadIdentityPenaltyReason?: string;
  /** Position line most affected when multiple core players departed (for news headlines) */
  dismantledLine?: 'DF' | 'FW' | 'MF' | 'CORE';
  totalMatchdayRevenueM: number;
  avgAttendancePct: number;
  homeMatchesPlayed: number;
  selloutCount: number;
  currentSelloutStreak: number;
  goalsPerMatch: number;
  starPowerCount: number;
  fanSentiment: FanSentimentTier;
}

export interface OffseasonFinanceSummary {
  leagueRank: number;
  leaguePrizeM: number;
  cupPrizeM: number;
  uclPrizeM: number;
  /** v11.4.0: Breakdown of UCL prize into League Phase performance + Knockout stage */
  uclLeaguePhaseBonusM?: number;
  uclKnockoutPrizeM?: number;
  totalPrizeM: number;
  /** v11.4.0: Season Matchday / Ticket revenue settled in Step 2 */
  matchdayRevenueM?: number;
  matchdayBreakdown?: MatchdayRevenueBreakdown;
  /** v11.4.0: Deferred commercial / sponsor / investment P&L settled in Step 2 */
  commercialRevenueM?: number;
  commercialDecisionLogs?: CommercialDecisionLog[];
  /** v11.4.0: Amount of uncovered commercial deficit deducted from carry-over cash (floored at €0M) */
  commercialDeficitDeductedFromCarryM?: number;
  rawSquadUpkeepM: number;
  awakeningUpkeepDiscountM: number;
  /** Phase 2: Upkeep waived for Homegrown Youth Academy players */
  homegrownUpkeepSavedM?: number;
  finalSquadUpkeepM: number;
  netOffseasonCashM: number;
  carryOverCashBeforeM: number;
  totalCashAfterM: number;
  wasDeficit: boolean;
  /** v12.89.0 tier careers only ↓ */
  baseSponsorM?: number;
  boardReview?: import('./clubBusiness').BoardReviewResult;
  /** upkeep paid by the owner (€M, already taken off `finalSquadUpkeepM`) */
  upkeepSupportM?: number;
  /** v12.91 unpaid deficit brought in from last season, cleared first by this settlement */
  debtBeforeM?: number;
  /** deficit nobody could pay: next season's income clears it first */
  debtCarriedM?: number;
}

export interface OffseasonClassicContractItem {
  player: Player;
  renewalCostM: number;
  decision: 'pending' | 'renewed' | 'released';
}

export type ExpiringContractReasonType =
  | 'classic_special'
  | 'midseason_signing'
  | 'core_ace'
  | 'unhappy_backup'
  | 'veteran_last_deal';

export interface OffseasonExpiringContractItem {
  player: Player;
  reasonType: ExpiringContractReasonType;
  reasonBadge: string;
  loyaltyDiscountPct: number;
  surchargePct: number;
  baseMarketValueM: number;
  renewalCostM: number;
  decision: 'pending' | 'renewed' | 'released';
  signedByClubName?: string;
  signedByLeagueId?: LeagueId;
}

export type BosmanArchetype = 'veteran_star' | 'rebound_prospect' | 'bosman_marquee';

export interface SummerBosmanTarget {
  id: string;
  player: Player;
  archetype: BosmanArchetype;
  archetypeLabel: string;
  signingBonusM: number;
  marketValueM: number;
  scoutPitch: string;
  status: 'available' | 'signed' | 'lost';
  lostToClubName?: string;
}

export interface RelegationBuyoutTarget {
  id: string;
  player: Player;
  club: Club;
  leagueId: LeagueId;
  leagueKoreanName: string;
  finalRank: number;
  leagueSize: number;
  buyoutFeeM: number;
  marketValueM: number;
  hijackChancePct: number;
  status: 'available' | 'signed' | 'lost';
  lostToClubName?: string;
}

export interface FormerUserPlayerRecord {
  playerId: string;
  playerName: string;
  position: Position;
  ovrAtDeparture: number;
  departedSeason: DynastySeasonNumber;
  departureType: 'fa_release' | 'big_club_sale' | 'trade' | 'released';
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  wonTrophyWithUser: boolean;
  wasAwakenedByUser: boolean;
  wasYouthGraduate: boolean;
  initialDestinationClubName?: string;
}

export interface RivalBetrayalTransferEvent {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  age: number;
  fromClubName: string;
  toClubName: string;
  toClubPrimaryColor?: string;
  toLeagueId: LeagueId;
  transferKind: 'fa_departure' | 'direct_sale' | 'trade' | 'subsequent_rival_move';
  feeM: number;
  formerRecord: FormerUserPlayerRecord;
  round: number;
  seasonNumber: DynastySeasonNumber;
  /** v11.5.0: explicit occurrence timing + news-consumed flag (optional for old saves) */
  occurredPhase?: TransferOccurredPhase;
  occurredRound?: number;
  newsPublished?: boolean;
}

export interface OffseasonBigClubBid {
  id: string;
  player: Player;
  buyingClub: Club;
  buyingLeagueId: LeagueId;
  offerCashM: number;
  marketValueM: number;
  pitch: string;
  status: 'pending' | 'accepted' | 'rejected';
  /** v12.80.0: set when the player's contract is up this summer (the bid was cut by this %) */
  contractExpiringDiscountPct?: number;
  /** v12.81.0: the player's contract is up, but this big club bid as if it ran on */
  contractExpirySplash?: boolean;
}

export interface OffseasonListingValuation {
  marketValueM: number;
  expectedMinM: number;
  expectedMaxM: number;
  demandTier: 'high' | 'medium' | 'low';
  demandLabel: string;
  offerChancePct: number;
  /** v12.12.0: Short-term resale depreciation percentage (0, 15, or 20) */
  depreciationPct?: number;
  depreciationReason?: string | null;
  /** v12.80.0: set when the player's contract is up this summer (the band is priced off this typical cut %) */
  contractExpiringDiscountPct?: number;
}

export interface OffseasonListingOffer {
  id: string;
  player: Player;
  buyingClub: Club;
  buyingLeagueId: LeagueId;
  leagueLabel: string;
  offerCashM: number;
  marketValueM: number;
  pitch: string;
  depreciationPct?: number;
  depreciationReason?: string | null;
  /** v12.81.0: the player's contract is up — this club cut its offer by this % */
  contractExpiringDiscountPct?: number;
  /** v12.81.0: the player's contract is up, but this club paid no attention to it */
  contractExpiryIgnored?: boolean;
}

export type YouthProspectTier = 'raw' | 'rotation' | 'prospect' | 'elite' | 'generational';

export interface YouthAcademyCandidate {
  player: Player;
  tier: YouthProspectTier;
  tierLabel: string;
  scoutHeadline: string;
  fitsManager: boolean;
  fillsTeamNeed: boolean;
}

export interface PendingTransferHijack {
  id: string;
  targetPlayer: Player;
  sellingClubName: string;
  sellingLeagueId: LeagueId | 'LEGEND';
  hijackingClub: Club;
  hijackingLeagueId: LeagueId;
  matchCashRequiredM: number;
  /** Outgoing user player IDs if this was a trade; empty for cash-only offseason signing */
  userSentPlayerIds: string[];
  originalCashOfferM: number;
  isOffseasonCashOnly: boolean;
  /** v11.2.0: Special Bosman Marquee FA signing-bonus bidding war */
  isBosmanAuction?: boolean;
  bosmanTargetId?: string;
  competingClubNames?: string[];
  /** v11.2.0: Relegation buyout clause hijack */
  isBuyoutDeal?: boolean;
  buyoutTargetId?: string;
  /** When squad is 16/16 during Bosman/Buyout signing, player ID selected for release */
  releaseUserPlayerId?: string;
  /** Phase 1 cash transfer hijack metadata */
  sellingClubId?: string;
  isCashOnlyWinter?: boolean;
  /** v12.8.0: True when triggered from Offseason Step 4 direct cash transfer */
  isOffseasonDirectCash?: boolean;
  /** v12.8.0: 1-line rival club need/motivation explanation */
  hijackReason?: string;
  bargainId?: string;
  initialMoralePenalty?: -1 | -2;
  headline: string;
  detail: string;
}

export interface SummerBargainListing {
  playerId: string;
  clubId: string;
  /** 20..30, off the market value */
  discountPct: number;
  bargainReason: string;
}

export interface OffseasonWizardState {
  targetSeasonNumber: 2 | 3;
  step: OffseasonStep;
  prevTeamAvgOvr: number;
  prevChemistry: number;
  agingReport: OffseasonAgingReport;
  finance: OffseasonFinanceSummary;
  classicContracts: OffseasonClassicContractItem[];
  /** v11.2.0: Full expiring contract list (Classics + mid-season signings + aces + unhappy/veterans) */
  expiringContracts?: OffseasonExpiringContractItem[];
  bigClubBids: OffseasonBigClubBid[];
  /** Players listed for cash sale by user during Step 2 */
  listedAttemptedPlayerIds?: string[];
  /** Players sold via user cash listing during Step 2 */
  listedSoldPlayerIds?: string[];
  offeredStaffCoachIds: StaffCoachId[];
  selectedStaffCoachId: StaffCoachId | null;
  staffCoachDecisionDone: boolean;
  youthCandidates: YouthAcademyCandidate[];
  youthDecisionDone: boolean;
  signedYouthPlayerId: string | null;
  /** Phase 2: Offseason residual growth & breakthrough events for academy youth */
  academyOffseasonEvents?: import('./game').AcademyGrowthEvent[];
  /** Phase 2: Newly recruited academy youth refilled to 3 slots at offseason entry */
  academyNewRecruits?: Player[];
  summerAttemptsRemaining: number;
  summerMaxAttempts: number;
  summerHasSpun: boolean;
  summerRolledClubs: import('./game').TransferClubOffer[];
  /** v11.2.0: Position targeted via paid €8M scouting spin */
  scoutedPosition?: Position | null;
  /** v11.2.0: Summer Bosman Free Agent pool (5~7 unique players) */
  bosmanPool?: SummerBosmanTarget[];
  /** v11.2.0: Relegated / bottom-3 clubs buyout clause targets (2~3 aces) */
  buyoutTargets?: RelegationBuyoutTarget[];
  /** v12.91.0: the players the late-season news said would be sold cheaply this summer, at the discount it named */
  summerBargains?: SummerBargainListing[];
  /** v12.91.0: winter loans that ended this summer, told once in step 1 */
  loanReturns?: Array<{ playerId: string; playerName: string; clubName: string }>;
  summerAttemptedPlayerIds: string[];
  summerSignedPlayerIds: string[];
  summerLastMessage: string | null;
  pendingHijack: PendingTransferHijack | null;
  emergencyFillCount: number;
  /** v12.8.0: Franchise core icons marked NFS (Not For Sale) for this summer window */
  nfsPlayerIds?: string[];
  /** v12.8.0: 1-line club reason for each NFS-locked player */
  nfsReasonByPlayerId?: Record<string, string>;
  /** v12.8.0: Target player IDs whose buying negotiation broke down in this summer window */
  failedNegotiationIds?: string[];
  /** v12.8.0: User squad player IDs already pitched for sale offers in this summer window */
  pitchedSalePlayerIds?: string[];
  /** v12.8.0: User squad player IDs whose 1-time -30% quick-sale option has been used */
  quickSaleUsedPlayerIds?: string[];
}

export interface DynastyCareerPlayerStats {
  playerId: string;
  playerName: string;
  position: Position;
  mainPositions: SubPosition[];
  latestOvr: number;
  isLegend: boolean;
  classicEra?: import('./player').ClassicEra;
  isYouthAcademy?: boolean;
  seasonsPlayed: number;
  appearances: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  momCount: number;
  ratingSum: number;
  avgRating: number;
  awakenedOvrGain?: number;
}

export type TrophyCabinetCategory = 'club' | 'individual';

export type TrophyCabinetVariant =
  | 'league'
  | 'epl_league'
  | 'laliga_league'
  | 'seriea_league'
  | 'bundesliga_league'
  | 'ligue1_league'
  | 'cup'
  | 'fa_cup'
  | 'copa_del_rey'
  | 'coppa_italia'
  | 'dfb_pokal'
  | 'coupe_de_france'
  | 'ucl'
  | 'ballon_dor'
  | 'league_mvp'
  | 'best_defender'
  | 'golden_boot'
  | 'playmaker'
  | 'golden_glove';

export interface TrophyCabinetItem {
  id: string;
  seasonNumber: DynastySeasonNumber;
  category: TrophyCabinetCategory;
  variant: TrophyCabinetVariant;
  title: string;
  recipientName: string;
  recordSummary: string;
  competitionLabel: string;
}

export interface DynastyChronicleStory {
  /** 1~3 sentence editorial Dynasty summary spanning Seasons 1..3 */
  intro: string;
  /** Chronological 3-season narrative chapters */
  chapters: import('./legacy').TeamStoryHighlight[];
}

export interface DynastySquadDiffEntry {
  playerId: string;
  playerName: string;
  position: Position;
  oldOvr?: number;
  newOvr?: number;
  ovrDelta?: number;
  age?: number;
  awakened?: boolean;
  isYouthAcademy?: boolean;
}

export interface DynastySquadDiffReport {
  fromSeason: 1 | 2;
  toSeason: 2 | 3;
  retired: DynastySquadDiffEntry[];
  joined: DynastySquadDiffEntry[];
  youthPromoted: DynastySquadDiffEntry[];
  departed: DynastySquadDiffEntry[];
  improved: DynastySquadDiffEntry[];
  declined: DynastySquadDiffEntry[];
}

/**
 * v11.3.0: Optional cinematic epilogue facts captured when each season completes.
 * Older snapshots omit this entirely; every field is optional.
 */
export interface DynastySeasonEpilogueFacts {
  /** Best-placed other club in the user's league (champion if user missed out, else runner-up) */
  titleRivalName?: string;
  titleRivalPrimaryColor?: string;
  titleRivalRank?: number;
  titleRivalPoints?: number;
  /** User-first league head-to-head scores vs the title rival (e.g. "2-1") */
  rivalH2HScores?: string[];
  cupFinalOpponentName?: string;
  /** User-first final score including extra time (e.g. "2-1") */
  cupFinalScore?: string;
  cupFinalDecidedBy?: 'regular' | 'et' | 'penalties';
  /** User-first shootout score (e.g. "4-3") */
  cupFinalPenaltyScore?: string;
  uclFinalOpponentName?: string;
  uclFinalScore?: string;
  uclFinalDecidedBy?: 'regular' | 'et' | 'penalties';
  uclFinalPenaltyScore?: string;
}

/** v11.3.0: Compact former-player-to-rival move persisted for the dynasty epilogue */
export interface DynastyEpilogueBetrayalFact {
  playerName: string;
  position: Position;
  ovr: number;
  toClubName: string;
  toClubPrimaryColor?: string;
  seasonNumber: DynastySeasonNumber;
  appearancesWithUser: number;
  goalsWithUser: number;
  wonTrophyWithUser: boolean;
}

export interface DynastySeasonSnapshot {
  seasonNumber: DynastySeasonNumber;
  leagueId: LeagueId;
  leagueKoreanName: string;
  finalLeagueRank: number;
  leaguePoints: number;
  leagueTotalRounds: number;
  leagueRecord: string;
  cupName: string;
  cupResultLabel: string;
  cupWon: boolean;
  uclResultLabel: string;
  uclWon: boolean;
  isLeagueChampion: boolean;
  isTreble: boolean;
  trophies: string[];
  teamAvgOvr: number;
  chemistry: number;
  seasonScore: SeasonScoreBreakdown;
  awakenedCountThisSeason: number;
  topScorerSummary: string;
  completedAt: string;
  /** v11.1.0: Frozen end-of-season squad & tactical metadata (never overwritten by later seasons) */
  formation?: FormationId;
  defaultTactic?: TacticId;
  staffCoachId?: StaffCoachId | null;
  startersSnapshot?: import('./legacy').GlobalSquadSnapshotPlayer[];
  benchSnapshot?: import('./legacy').GlobalSquadSnapshotPlayer[];
  /** Individual & club trophy cabinet items earned specifically in this season */
  trophyItems?: TrophyCabinetItem[];
  /** IDs of players retired immediately following this season */
  retiredAfterSeasonIds?: string[];
  /** v11.3.0: Rival / final-opponent facts for the cinematic dynasty epilogue */
  epilogueFacts?: DynastySeasonEpilogueFacts;
  /** v13.1.0: what the chronicle cards are built from */
  chronicleFacts?: import('./chronicle').SeasonChronicleFacts;
  /** v12.11.0: All-competition (league + cup + UCL) record summary for 3-season Dynasty Hall of Fame header */
  allCompRecord?: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
  };
}

export type DynastyPlayerEndStatus =
  | 'active'
  | 'sold'
  | 'released'
  | 'loan_ended'
  | 'retired';

export type DynastyGrowthBadge = '성골 신화' | '언더독의 반란' | '폭풍 성장';

export interface DynastyPlayerSeasonBreakdown {
  season: DynastySeasonNumber;
  apps: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  ratingSum: number;
  ratedApps: number;
  avgRating: number;
  motm: number;
  ovrStart: number;
  ovrEnd: number;
  /** v12.11.4: Big-match / knockout clutch impact points earned in this season (UCL KO & Cup SF/Final) */
  clutchPoints?: number;
  /** v12.11.4: Iconic big-match highlight tags from this season (e.g. 'S2 UCL 4강 역전 멀티골') */
  clutchHighlights?: string[];
}

export interface DynastyPlayerCareerRecord {
  playerId: string;
  name: string;
  position: Position;
  primaryPosition: SubPosition;
  positions: SubPosition[];
  mainPositions: SubPosition[];
  secondaryPositions?: SubPosition[];
  nationality: string;
  nationalityCode: string;
  isHomegrownYouth: boolean;
  isLegend?: boolean;
  classicEra?: import('./player').ClassicEra;
  ageAtStart: number;
  ageAtEnd: number;
  seasonsPresent: DynastySeasonNumber[];
  joinedSeason: DynastySeasonNumber;
  /** Strictly true if the player ever left before dynasty end (even if re-signed later) */
  leftBeforeEnd: boolean;
  statusAtEnd: DynastyPlayerEndStatus;
  initialOvr: number;
  peakOvr: number;
  finalOvr: number;
  ovrGrowth: number;
  wasAwakened?: boolean;
  awakenedOvrGain?: number;
  /** Idempotent per-season official match record store (league + cup + UCL combined) */
  bySeason: Partial<Record<DynastySeasonNumber, DynastyPlayerSeasonBreakdown>>;
  /** Derived 3-season totals always recomputed from `bySeason` */
  apps: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  ratingSum: number;
  ratedApps: number;
  avgRating: number;
  motm: number;
  seasonBreakdown: DynastyPlayerSeasonBreakdown[];
  /** v12.11.3: Matches played per actual formation slot sub-position (e.g. Hakimi at RW under Total Football) */
  positionApps?: Partial<Record<SubPosition, number>>;
  /** v12.11.4: Derived 3-season cumulative big-match clutch impact points */
  clutchPoints?: number;
  /** v12.11.4: Top iconic big-match highlight moments across the 3 seasons */
  clutchHighlights?: string[];
}

export interface DynastyCareerState {
  dynastyRunId: string;
  currentSeasonNumber: DynastySeasonNumber;
  /** True once the user commits to continuing past Season 1 into a 3-season Dynasty */
  isDynastyContinuation: boolean;
  /** Captures whether Season 1 started with all 5 European leagues enabled */
  season1FullFiveLeaguePool: boolean;
  seasonSnapshots: DynastySeasonSnapshot[];
  /** Strictly user-club stint stats accumulated across Seasons 1..3 for Dynasty Best XI */
  cumulativeUserClubStats: Record<string, DynastyCareerPlayerStats>;
  /** v12.11.0: Complete 3-season idempotent player career ledger (active + departed/sold/retired/loaned) */
  dynastyPlayerLedger?: Record<string, DynastyPlayerCareerRecord>;
  /** v12.11.3: Official match count per formation across Seasons 1..3 for Best XI formation selection */
  formationUsage?: Partial<Record<FormationId, number>>;
  /** All player IDs awakened across the entire 3-season dynasty (enforces lifetime once-per-player rule) */
  lifetimeAwakenedPlayerIds: string[];
  /** Player IDs recruited through Youth Academy across Seasons 2..3 */
  youthGraduateIds: string[];
  /** Globally retired player IDs excluded from all rosters & markets */
  retiredPlayerIds: string[];
  /** Evolved external 16 UCL teams carried across seasons */
  uclExternalRosters?: Record<string, Player[]>;
  /** Active 4-step offseason wizard state when phase === 'offseason' */
  offseason?: OffseasonWizardState | null;
  /** True once completed 3-season Dynasty has been archived locally */
  dynastyArchived?: boolean;
  /** v11.2.0: Former user-club players tracked across Seasons 1..3 for rival betrayal headlines */
  formerUserPlayers?: Record<string, FormerUserPlayerRecord>;
  /** v11.2.0: Recent inter-club big transfers carried from offseason & mid-season windows */
  recentWorldTransfers?: AiOffseasonTransferLog[];
  /** v11.2.0: Pending/recent former-user-player moves to rival clubs (promoted to Main Headline) */
  rivalBetrayalEvents?: RivalBetrayalTransferEvent[];
  /** v11.2.0: Dynasty-wide used news/community template IDs to suppress repetition across 3 seasons */
  usedNewsTemplateIds?: string[];
  /** v11.4.0: Season 1 opening 16-player IDs for franchise continuity & fan loyalty tracking */
  originalSquadIds?: string[];
  /** v11.4.0: Metadata of Season 1 original players preserved even after transfers/FA departures */
  originalCoreMetaById?: Record<
    string,
    { name: string; position: Position; ovr: number }
  >;
  /** v11.4.0: Dynasty-wide used commercial/sponsor event template IDs */
  usedCommercialEventIds?: string[];
  /** Phase 1: Persistent FA pool carried across Seasons 1..3 */
  freeAgentPool?: Player[];
  /** Phase 1: Persistent released-to-FA player IDs across Seasons 1..3 */
  releasedToFaIds?: string[];
  /** Phase 2: Persistent recently-released FA IDs for [최근 방출] badge across seasons */
  userReleasedFaIds?: string[];
  /** Phase 2: Persistent Homegrown Youth Academy roster across Seasons 1..3 */
  academyYouth?: Player[];
  /** Phase 2: Persistent academy growth & breakthrough events across Seasons 1..3 */
  academyGrowthEvents?: import('./game').AcademyGrowthEvent[];
  /** v12.6.2: Cumulative list of every youth name ever generated across all seasons in this save */
  usedYouthNames?: string[];
  /** v13.1.0: what happened between us and every club we met on this run (missing in older saves) */
  rivalries?: import('./rivalry').DynastyRivalryState;
  /** v13.1.0: players who wore our shirt on this run and left it, by player id */
  alumni?: Record<string, import('./rivalry').AlumniRecord>;
  /** v13.1.0: which lines of the news banks were printed on this run, by bank: two base-36 digits each, oldest first */
  newsDeck?: Record<string, string>;
}

export type NewsItemCategory = 'media' | 'transfer_spoiler' | 'training' | 'tactics' | 'community';

export type NewsHeroVisualKind =
  // v11.2.0 13 dedicated high-density pixel scenes
  | 'transfer_here_we_go'
  | 'rival_betrayal'
  | 'transfer_war_hijack'
  | 'fa_contract_drama'
  | 'training_awakening'
  | 'tactical_bigmatch'
  | 'title_parade'
  | 'awards_gala'
  | 'crisis_press'
  | 'veteran_farewell'
  | 'wonderkid_rising'
  | 'summer_bosman'
  | 'dramatic_comeback'
  // v11.4.2 dedicated club economy & packed-stadium scenes
  | 'commercial_deal'
  | 'stadium_sellout'
  // v11.8.4 (1-B-2) 9 new high-density football situation scenes (24 canonical total)
  | 'derby_clash'
  | 'hattrick_blitz'
  | 'gk_heroics'
  | 'cup_giant_killing'
  | 'title_race_magic'
  | 'youth_debut_tunnel'
  | 'medical_injury_blow'
  | 'tactical_pressure'
  | 'ucl_knockout_night'
  // v13.1.0 rivals, old pupils and late nights
  | 'rivalry_tunnel'
  | 'derby_flares'
  | 'ex_player_goal'
  | 'ex_player_wall'
  | 'rain_late_goal'
  | 'touchline_feud'
  | 'press_night'
  // Backward-compatible v11.0/v11.1 scene kinds
  | 'transfer_deal'
  | 'big_match'
  | 'big_win'
  | 'shock_defeat'
  | 'training_boom'
  | 'tactics_alert'
  | 'rising_star'
  | 'last_dance'
  | 'golden_race';

export interface NewsHeroVisualMeta {
  kind: NewsHeroVisualKind;
  leftLabel?: string;
  rightLabel?: string;
  leftColor?: string;
  rightColor?: string;
  playerName?: string;
  playerSeed?: string;
  playerOvr?: number;
  ovrBefore?: number;
  playerAge?: number;
  playerPosition?: Position;
  scoreText?: string;
  badgeText?: string;
  statChip?: string;
  isWin?: boolean;
  isLoss?: boolean;
  /** v13.1.0 their manager's name as in the club catalogue (his look follows from it); missing: nobody knows him */
  rivalManager?: string;
  /** v13.1.0 the old pupil's bearing after his goal */
  attitude?: 'respect' | 'provoke';
  /** v13.1.0 a second named man in the picture, in the right-hand club's shirt */
  foeName?: string;
  /** v13.1.0 where our match was played: who wore the change kit and whose stand it is. Missing: at home */
  venue?: 'home' | 'away' | 'neutral';
  /** v13.1.0 hattrick_blitz: his goals in that match, two for a brace. Missing: three */
  goalCount?: number;
  /** v13.1.0 how our manager answered on the phone (rivalry_tunnel, touchline_feud, press_night) */
  stance?: 'calm' | 'bold' | 'silent' | 'warm' | 'edgy';
  /** v13.1.0 press_night: the paper that asked ('프리미어 데일리'), so the same reporter sits there as on the phone. Missing: nobody asked, he wrote to an old pupil */
  pressName?: string;
}

export interface NewsCommunityComment {
  author: string;
  text: string;
  likes: number;
  isReply?: boolean;
}

export type CommunityBoardTag =
  | '개념글'
  | '실시간'
  | '속보'
  | '갈드컵'
  | '이적루머'
  | '경기후기';

export interface CommunityBoardPost {
  id: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl' | 'offseason';
  boardTag: CommunityBoardTag;
  title: string;
  author: string;
  body: string;
  views: number;
  upvotes: number;
  downvotes: number;
  comments: NewsCommunityComment[];
  /** Deduplication keys to prevent repeating the same topic/phrasing in recent rounds */
  topicKey?: string;
  templateId?: string;
  /** v12.91.0: round text of a Champions League entry ('UCL 16강'); `round` is only the internal step there */
  roundLabel?: string;
}

export interface SeasonNewsItem {
  id: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl' | 'offseason';
  category: NewsItemCategory;
  sourceLabel: string;
  headline: string;
  body: string;
  /** Higher priority items surface as the illustrated Main Headline at the top */
  priority?: number;
  /** Rich pixel-art / transfer-arrow banner metadata for the Main Headline */
  visualMeta?: NewsHeroVisualMeta;
  /** Concise actionable gameplay hint / spoiler tag */
  spoilerTag?: string;
  comments?: NewsCommunityComment[];
  topicKey?: string;
  templateId?: string;
  /** v12.91.0: see `CommunityBoardPost.roundLabel` */
  roundLabel?: string;
}

export interface SeasonNewsFeedState {
  items: SeasonNewsItem[];
  /** Dedicated FMKorea / DC Football Gallery style community hot posts */
  communityPosts?: CommunityBoardPost[];
  lastGeneratedKey: string;
  unreadCount: number;
  /** v11.2.0: Track used template IDs across rounds/seasons */
  usedTemplateIds?: string[];
  /** v11.5.0: Transfer / rival-move news keys already published this season (never re-published) */
  publishedTransferNewsKeys?: string[];
  /** v12.91.0: every other once-a-season story and post already told (hashed topic keys, capped) */
  toldStoryKeys?: string[];
  /** v12.91.0: fixed article lines by last use, oldest first (`slot.index`, capped) */
  recentLineKeys?: string[];
  /** v13.1.0: the most sell-outs the papers have counted this season: a sold-out match stays sold out */
  soldOut?: number;
  /** v13.1.0: our home matches at the time of that count: it cannot grow by more than were played since */
  soldOutHome?: number;
  /** v13.1.0: the final gate figures of the season have been told */
  gateClosedTold?: true;
}

export type DynastyGrade = 'S++' | 'S+' | 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';

export interface DynastyScoreBreakdown {
  season1Score: number;
  season2Score: number;
  season3Score: number;
  seasonsTotal: number;
  leagueStreakBonus: number;
  uclStreakBonus: number;
  trebleStreakBonus: number;
  trophiesBonus: number;
  developmentBonus: number;
  bonusDetails: string[];
  totalScore: number;
  grade: DynastyGrade;
}

export interface DynastyBestXiSlot {
  slotIndex: number;
  slotLabel: SubPosition;
  stats: DynastyCareerPlayerStats;
}

export interface DynastyHallOfFameEntry {
  id: string;
  dynastyRunId: string;
  ruleEra: string;
  completedAt: string;
  fullFiveLeaguePool: boolean;
  /** v12.89.0: club tier of the career (absent on older records) */
  clubTier?: import('./clubBusiness').ClubTier;
  userClub: UserClubProfile;
  managerName: string;
  managerAvatar: ManagerAvatarConfig;
  managerTraitId: ManagerTraitId | null;
  managerRating: number;
  leagueId: LeagueId;
  leagueKoreanName: string;
  formation: FormationId;
  defaultTactic: TacticId;
  seasonSnapshots: DynastySeasonSnapshot[];
  totalTrophies: number;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  trebleCount: number;
  hasLeagueThreepeat: boolean;
  hasUclThreepeat: boolean;
  awakenedCount: number;
  youthAwakenedCount: number;
  dynastyScore: DynastyScoreBreakdown;
  dynastyBestXi: DynastyBestXiSlot[];
  /** Season 3 final squad for pitch inspection & Dream Match replay */
  finalTeamAvgOvr: number;
  finalChemistry: number;
  finalStarters: Player[];
  finalBench: Player[];
  /** v11.1.0: 3-season narrative intro & chronological Dynasty story */
  dynastyStory?: DynastyChronicleStory;
  /** v11.1.0: Cumulative club + individual trophy cabinet across Seasons 1..3 */
  trophyCabinet?: TrophyCabinetItem[];
  /** v11.3.0: Former user players who moved to rival clubs (for the cinematic epilogue) */
  epilogueBetrayals?: DynastyEpilogueBetrayalFact[];
  /** v12.11.0: Full 3-season player career ledger for Dynasty Hall of Fame */
  dynastyPlayerLedger?: Record<string, DynastyPlayerCareerRecord>;
}

export interface GlobalDynastyRankingEntry {
  id: string;
  dynastyRunId: string;
  ruleEra: string;
  rankingWeekStart: string;
  boardSource?: 'weekly' | 'all_time';
  rank: number;
  dynastyScore: number;
  grade: DynastyGrade;
  clubName: string;
  managerName: string;
  leagueId: LeagueId;
  leagueKoreanName: string;
  totalTrophies: number;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  trebleCount: number;
  hasLeagueThreepeat: boolean;
  hasUclThreepeat: boolean;
  awakenedCount: number;
  youthAwakenedCount: number;
  formation: FormationId;
  defaultTactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  managerRating: number;
  teamAvgOvr: number;
  chemistry: number;
  clubProfile: UserClubProfile;
  managerAvatar: ManagerAvatarConfig;
  seasonSummaries: DynastySeasonSnapshot[];
  dynastyBestXi: DynastyBestXiSlot[];
  scoreBreakdown: DynastyScoreBreakdown;
  finalSquadSnapshot: import('./legacy').GlobalSquadSnapshot;
  /** v11.1.0: 3-season narrative intro & story (reconstructed from snapshot or synthesized) */
  dynastyStory?: DynastyChronicleStory;
  /** v11.1.0: Cumulative club + individual trophy cabinet */
  trophyCabinet?: TrophyCabinetItem[];
  /** v12.11.0: Full 3-season player career ledger persisted inside JSONB */
  dynastyPlayerLedger?: Record<string, DynastyPlayerCareerRecord>;
  achievedAt: string;
}

export interface GlobalDynastySubmitResult {
  ok: boolean;
  entered: boolean;
  rank: number | null;
  alreadyExists: boolean;
  cutoffScore: number | null;
  totalCount: number;
  prunedCount: number;
  weekStartKey?: string;
  allTimeEntered?: boolean;
  allTimeRank?: number | null;
  allTimeCutoffScore?: number | null;
  allTimeTotalCount?: number;
  error?: string;
}

export interface ManagerCareerProfile {
  totalSeasonsManaged: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  leagueTitlesByLeague: Partial<Record<LeagueId, number>>;
  totalCupTitles: number;
  totalUclTitles: number;
  totalTrebles: number;
  totalAwakenedPlayers: number;
  totalDynastiesCompleted: number;
  bestSingleSeasonScore: number;
  bestDynastyScore: number;
  recordedRunIds: string[];
  recordedDynastyIds: string[];
}

export type PlayerStatsMapRef = Record<string, PlayerSeasonStats>;
