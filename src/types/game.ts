import type {
  InjuryAlertItem,
  InjuryAutoReturnEntry,
  InjuryReturnNotification,
  ManagerEventsState,
  PlayerConditionMap,
} from './condition';
import type { DomesticCupState } from './cup';
import type {
  Club,
  Fixture,
  GlobalSeasonAwards,
  JerseyPattern,
  LeagueId,
  LiveHalftimeState,
  MatchResult,
  PlayerSeasonStats,
  SeasonAwards,
  StandingRow,
  TacticId,
} from './league';
import type {
  SeasonAchievementTrackers,
  SeasonScoreBreakdown,
} from './legacy';
import type { Phase2HandoffState, UclQualifiedLeagueEntry } from './phase2';
import type { Player, Position, SubPosition } from './player';
import type { UclTournamentState } from './ucl';

export type FormationId =
  | '4-3-3'
  | '4-4-2'
  | '4-4-2-diamond'
  | '4-2-3-1'
  | '3-5-2'
  | '3-5-2-dm'
  | '3-4-3'
  | '3-4-2-1'
  | '3-3-3-1'
  | '3-2-4-1';

export type ManagerTraitId =
  | 'tiki_taka'
  | 'gegenpress_guru'
  | 'catenaccio'
  | 'wing_bomber'
  | 'halftime_wizard'
  | 'big_game_hunter'
  | 'set_piece_master'
  | 'underdog_killer'
  | 'total_football'
  | 'galactico_manager'
  | 'direct_football'
  | 'defensive_architect'
  | 'midfield_maestro'
  | 'super_sub';

export interface AiManagerProfile {
  name: string;
  ovr: number; // 70..99
  traitId: ManagerTraitId;
  preferredFormations?: FormationId[];
  preferredTactics?: TacticId[];
}

export type GamePhase =
  | 'title'
  | 'story_hub'
  | 'story_setup'
  | 'manager_roulette'
  | 'setup'
  | 'draft'
  | 'league_select'
  | 'season'
  | 'ucl'
  | 'season_end'
  | 'offseason'
  | 'dream_match';

export interface FormationSlot {
  index: number;
  label: string;
  subPosition: SubPosition;
  alternateSubPositions?: SubPosition[];
  position: Position;
  x: number;
  y: number;
}

export interface BenchSlotDefinition {
  index: number;
  label: string;
  subPosition: SubPosition;
  position: Position;
}

export interface FormationConfig {
  id: FormationId;
  name: string;
  shortTag: string;
  description: string;
  strengthSummary: string;
  weaknessSummary: string;
  slots: FormationSlot[];
  links: [number, number][];
}

export interface UserClubProfile {
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  pattern: JerseyPattern;
}

export interface TeamRatings {
  att: number;
  mid: number;
  def: number;
  ovr: number;
  rawOvr: number;
  chemistryBonus: number; // -1.5 .. +2.5
  synergyOvrBonus?: number; // avg individual player synergy + manager OVR boost
  effectiveAtt: number;
  effectiveMid: number;
  effectiveDef: number;
  /** Manager philosophy + tactic bonuses already included in effectiveAtt/Mid/Def */
  managerAttBonus?: number;
  managerMidBonus?: number;
  managerDefBonus?: number;
  managerMatchedCount?: number;
  managerTargetCount?: number;
  managerTacticActive?: boolean;
  managerEffectSummary?: string;
  /** Assistant coach always-on / tactic-active A/M/D bonuses already included in effectiveAtt/Mid/Def */
  staffAttBonus?: number;
  staffMidBonus?: number;
  staffDefBonus?: number;
  staffCoachEffectSummary?: string;
}

export type ChemistryLinkStatus = 'none' | 'weak' | 'strong' | 'legend';

export type ChemistryLineType = 'club' | 'nation' | 'style' | 'elite';
export type PitchChemistryLineType = ChemistryLineType | 'homegrown';
export type HomegrownBondReason =
  | 'academy_peer'
  | 'manager_philosophy'
  | 'veteran_mentor';

export interface ChemistryLink {
  fromIndex: number;
  toIndex: number;
  status: ChemistryLinkStatus;
  score: number;
  reason: string;
  hasClubLink: boolean;
  hasHomegrownLink?: boolean;
  homegrownReason?: HomegrownBondReason;
  hasNationLink: boolean;
  hasStyleLink: boolean;
  hasEliteLink?: boolean;
  isFormerClubLink?: boolean;
  sharedClubName?: string;
  isLegendWildcard: boolean;
  activeLines: ChemistryLineType[];
  /** Full 5-pillar lines including `'homegrown'` platinum bond for pitch & market preview rendering */
  displayLines?: PitchChemistryLineType[];
}

export interface ChemistryBreakdown {
  club: number; // active Same Club / Former Club lines count (excludes homegrown)
  homegrown?: number; // active Homegrown Bond (성골 유대) platinum lines count
  nation: number; // active Same Nationality lines count
  tacticStyle: number; // active Complementary Playstyle lines count
  roleBalance: number; // active Elite 86+ Pair lines count
  elite?: number; // alias mirror of roleBalance
  totalLines?: number; // total active lines across all formation edges (includes homegrown)
  maxReferenceLines?: number; // formation-normalized line count for 100 chemistry
}

export interface PlayerSlotSynergy {
  slotIndex: number;
  playerId: string;
  totalBonus: number; // 0..4 (neighborBonus 0..3 + independent managerBonus 0..1)
  managerBonus: number; // 0 or 1 independent Manager Style direct player boost
  neighborBonus: number; // 0..3 strictly by connected line count (2->+1, 4->+2, 8->+3), halved during transfer adaptation
  lineCount?: number; // total active lines connected to this player
  reasons: string[];
  playerReasons?: string[];
  managerReason?: string;
  baseEffectiveOvr: number; // base OVR + position fit penalty
  effectiveOvrWithSynergy: number; // base OVR + position fit penalty + totalBonus + adaptationPenalty
  /** Remaining matches for a newly transferred player's adaptation period (0/undefined = fully adapted) */
  adaptationRemaining?: number;
  /** Temporary effective OVR adjustment (-1) while adapting */
  adaptationPenalty?: number;
}

export interface ChemistryResult {
  total: number; // 0..100
  breakdown: ChemistryBreakdown;
  chemistryOvrBonus: number; // -1.5 .. +2.5
  links: ChemistryLink[];
  slotQuality: Record<number, ChemistryLinkStatus>;
  slotSynergies: Record<number, PlayerSlotSynergy>;
  matchedStyleCount: number;
}

export interface RouletteReelResult {
  reelIndex: number; // 0, 1, 2
  isLegendSlot: boolean;
  classicEra?: import('./player').ClassicEra;
  club: Club | null;
  leagueId: LeagueId | 'LEGEND';
  candidates: Player[]; // 2..3 position-compatible players per rolled club or Classic slot
}

export type ManagerGenderId = 'male' | 'female';
export type ManagerSkinToneId = 'light' | 'peach' | 'warm' | 'tan' | 'deep';
export type ManagerHairStyleId =
  | 'fluffy'
  | 'parted'
  | 'slick'
  | 'buzz'
  | 'bald'
  | 'shaved'
  | 'curly'
  | 'mohawk'
  | 'long_tied'
  | 'cap'
  | 'bob'
  | 'ponytail'
  | 'long_wave'
  | 'updo_bun'
  | 'pixie'
  | 'twintail'
  | 'half_up'
  | 'braid';
export type ManagerHairColorId =
  | 'brown'
  | 'black'
  | 'silver'
  | 'blonde'
  | 'auburn'
  | 'crimson'
  | 'navy'
  | 'ash_pink'
  | 'emerald';
export type ManagerOutfitId =
  | 'classic_suit'
  | 'navy_coat'
  | 'team_tracksuit'
  | 'casual_shirt'
  | 'puffer_jacket'
  | 'tuxedo'
  | 'sweater_vest'
  | 'leather_jacket'
  | 'team_polo'
  | 'female_blazer'
  | 'female_trench'
  | 'female_tracksuit'
  | 'female_knit_skirt'
  | 'female_coat_scarf'
  | 'female_puffer'
  | 'female_cardigan'
  | 'female_team_polo'
  | 'female_knit_dress'
  | 'female_crop_denim'
  | 'female_halter_slacks'
  | 'female_tweed_set'
  | 'female_leather_skirt'
  | 'female_evening_dress'
  | 'female_sundress'
  | 'female_tank_shorts'
  | 'female_vneck_knit'
  | 'female_wrap_dress'
  | 'champ_trench'
  | 'gold_lapel_suit'
  | 'vintage_cardigan'
  | 'heritage_scarf_coat'
  | 'female_champ_trench'
  | 'female_gold_lapel_suit'
  | 'female_vintage_cardigan'
  | 'female_heritage_scarf_coat';

export interface ManagerAvatarConfig {
  gender?: ManagerGenderId; // optional for legacy localStorage saves; defaults to 'male'
  skinTone: ManagerSkinToneId;
  hairStyle: ManagerHairStyleId;
  hairColor: ManagerHairColorId;
  outfit: ManagerOutfitId;
}

export const DEFAULT_MANAGER_NAME = '신임 감독';

export const DEFAULT_MANAGER_AVATAR: ManagerAvatarConfig = {
  gender: 'male',
  skinTone: 'peach',
  hairStyle: 'fluffy',
  hairColor: 'brown',
  outfit: 'classic_suit',
};

export interface ManagerRouletteState {
  name: string;
  avatar: ManagerAvatarConfig;
  traitId: ManagerTraitId | null;
  rerollsRemaining: number; // starts at 2
  hasSpun: boolean;
}

export interface DraftState {
  currentSlotType: 'starter' | 'bench';
  currentSlotIndex: number;
  hasSpun: boolean;
  reels: RouletteReelResult[];
  completed: boolean;
}

export interface TransferHistoryEntry {
  windowIndex: number;
  round: number;
  outPlayer: Player;
  inPlayer: Player;
  marketValueM?: number;
  successChance?: number;
}

/** 'expire' = left when his contract ran out */
export type SeasonTransferLogKind = 'buy' | 'loan' | 'free' | 'swap' | 'sell' | 'release' | 'expire';

/** One player joining or leaving the user's club (v12.91; older saves have no log) */
export interface SeasonTransferLogEntry {
  seasonNumber: number;
  /** League round of the deal: 0 = before the opener, -1 = unknown (rebuilt from an old save) */
  round: number;
  direction: 'in' | 'out';
  kind: SeasonTransferLogKind;
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  clubName?: string;
  feeM?: number;
}

export type TransferFormTrend = 'up' | 'flat' | 'down';

export interface TransferValuationBreakdown {
  baseValueM: number;
  formDeltaPct: number; // e.g. +18 or -12
  clubRankDeltaPct: number; // e.g. +10 or -8
  userPrestigeDeltaPct: number; // e.g. +10 (rank 1) .. -8 (relegation)
  baseChance: number;
  finalChance: number;
}

export interface TransferTargetPlayer {
  player: Player;
  clubName: string;
  clubShortName: string;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  leagueId: LeagueId | 'LEGEND';
  clubRank: number;
  leagueSize: number;
  marketValueM: number;
  successChance: number; // 5..95
  formTrend: TransferFormTrend;
  formRating: number;
  formGoals: number;
  formAssists: number;
  formCleanSheets: number;
  formSummary: string;
  breakdown: TransferValuationBreakdown;
  isLegendFa: boolean;
  isStarter?: boolean;
  slotLabel?: string;
  isShockBargain?: boolean;
  bargainDiscountPct?: number;
  bargainReason?: string;
  /** True when AI club's top 1~2 OVR 87+ core ace is locked as Not For Sale */
  isCoreAceNfs?: boolean;
  /** Human-readable NFS lock or unlock reason */
  nfsReason?: string;
  /** True when a core ace is unlocked solely via user top-table prestige (requires core starter package) */
  nfsUnlockedByPrestige?: boolean;
  /** True when a veteran is retiring at season's end and cannot be transferred */
  isRetiringLocked?: boolean;
}

export interface ClubPositionNeeds {
  neededPositions: ('GK' | 'DF' | 'MF' | 'FW')[];
  saturatedPositions: ('GK' | 'DF' | 'MF' | 'FW')[];
  avgOvrByPos: Record<'GK' | 'DF' | 'MF' | 'FW', number>;
  countByPos: Record<'GK' | 'DF' | 'MF' | 'FW', number>;
  summaryText: string;
}

export interface TradeAssetValuation {
  playerId: string;
  baseTp: number;
  ageModPct: number;
  formModPct: number;
  injuryModPct: number;
  moraleModPct: number;
  needModPct: number;
  bargainModPct?: number;
  isShockBargain?: boolean;
  effectiveTp: number;
}

export interface TradePackageEvaluation {
  userRawTp: number;
  userEffectiveTp: number;
  aiEffectiveTp: number;
  ratio: number;
  acceptanceChance: number;
  blockedReason: string | null;
  gmReaction: string;
  gmTone: 'eager' | 'considering' | 'hesitant' | 'offended';
  userValuations: TradeAssetValuation[];
  aiValuations: TradeAssetValuation[];
  requiredAutoFillers: number;
  requiredUserReleaseCount: number;
  cashOfferM?: number;
  cashTp?: number;
}

export interface IncomingTradeOffer {
  id: string;
  club: Club;
  leagueId: LeagueId;
  clubRank: number;
  leagueSize: number;
  clubNeeds: ClubPositionNeeds;
  aiOffersPlayers: Player[];
  userRequestedPlayers: Player[];
  aiPitch: string;
  status: 'pending' | 'accepted' | 'rejected';
  isBlockbusterBargain?: boolean;
  bargainHeadline?: string;
}

export interface TradeHistoryRecord {
  windowIndex: number;
  round: number;
  partnerClubName: string;
  sentPlayers: Player[];
  receivedPlayers: Player[];
  acceptanceChance: number;
  isIncomingOffer?: boolean;
  cashOfferM?: number;
}

export interface TransferClubOffer {
  reelIndex: number; // 0, 1, 2
  isLegendSlot: boolean;
  classicEra?: import('./player').ClassicEra;
  club: Club | null;
  leagueId: LeagueId | 'LEGEND';
  clubRank: number;
  leagueSize: number;
  squad: TransferTargetPlayer[];
  clubNeeds?: ClubPositionNeeds;
}

export interface TransferAttemptResult {
  success: boolean;
  targetPlayer: Player;
  outPlayer: Player;
  probability: number;
  marketValueM: number;
  message: string;
  isTrade?: boolean;
  sentPlayers?: Player[];
  receivedPlayers?: Player[];
  gmReaction?: string;
}

export interface LoanedPlayerRecord {
  playerId: string;
  playerName: string;
  originClubId: string;
  originClubName: string;
  originLeagueId: LeagueId;
  loanFeeM: number;
  loanedRound: number;
}

export type YouthGrowthPhase = 'first_half' | 'second_half' | 'offseason';

export interface AcademyGrowthEvent {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  /** v12.6.2: Exact season number (1..3) in which this growth occurred (offseason belongs to the just-finished season) */
  season: number;
  /** Legacy alias synchronized with `season` for backward compatibility */
  seasonNumber: number;
  /** v12.6.2: Strict period stamp preventing cross-season/offseason contamination */
  phase: YouthGrowthPhase;
  checkpoint: 'midseason' | 'offseason';
  round: number;
  oldOvr: number;
  newOvr: number;
  ovrDelta: number;
  isBreakthrough: boolean;
  breakthroughTag?: string;
  headline: string;
  reportLine: string;
}

export interface FaDramaShockActiveMeta {
  eventId: string;
  originClubId: string;
  originClubName: string;
  signingBonusM: number;
  enteredRound: number;
  expiresRound: number;
  reason: string;
}

export interface FaDramaShockEvent {
  id: string;
  half: 'first' | 'second';
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  originClubId: string;
  originClubName: string;
  originLeagueId: LeagueId;
  rumorRound: number;
  releaseRound: number;
  expiresRound: number;
  signingBonusM: number;
  reason: string;
  status: 'scheduled' | 'rumored' | 'released' | 'signed_by_user' | 'signed_by_other';
  signedByClubName?: string;
}

export interface YouthMatchGrowthEvent {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  /** v12.6.2: Exact season number (1..3) in which this match growth occurred */
  season: number;
  /** v12.6.2: Strict period stamp ('first_half' | 'second_half') */
  phase: YouthGrowthPhase;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  oldOvr: number;
  newOvr: number;
  ovrDelta: number;
  headline: string;
}

export interface AlwaysFaMarketState {
  /** Player IDs currently featured in the general unallocated FA showcase (6..8 total incl. released) */
  generalFeaturedIds: string[];
  /** Signing bonus (€M) per FA player ID (0 for emergency free <=76, 2..8 normal, 6..12 vet 32+, 16..26 drama shock, 14+ high-OVR released) */
  signingBonusById: Record<string, number>;
  /** Guaranteed €0 anti-bankruptcy emergency FA player ID (strictly OVR 72..76) */
  emergencyFreePlayerId: string | null;
  /** v12.6.2: Up to 1~2 €0 emergency free slots (strictly OVR 72..76 only; OVR 77+ NEVER free) */
  emergencyFreePlayerIds?: string[];
  /** Round when the general FA showcase last rotated */
  lastRotationRound: number;
  /** Next league round when uncontracted general FA listings auto-rotate (every 5..6R) */
  nextRotationRound: number;
  /** v12.5.0: Active big-club locker-room fallout contract-termination FA stars (max 1 concurrent) */
  dramaShockById?: Record<string, FaDramaShockActiveMeta>;
}

export interface WinterBargainTarget {
  id: string;
  player: Player;
  sellingClub: Club;
  sellingLeagueId: LeagueId;
  marketValueM: number;
  discountPct: number; // 20..30
  askingPriceM: number;
  initialMoralePenalty: -1 | -2;
  bargainReason: string;
  status: 'available' | 'signed';
}

export interface WinterLoanTarget {
  id: string;
  player: Player;
  originClub: Club;
  originLeagueId: LeagueId;
  marketValueM: number;
  loanPct: number; // 12..15
  loanFeeM: number; // 6..14
  status: 'available' | 'signed';
}

export interface WinterMegaOffer {
  id: string;
  player: Player;
  buyingClub: Club;
  buyingLeagueId: LeagueId;
  marketValueM: number;
  premiumPct: number; // 25..40
  offerCashM: number;
  headline: string;
  pitch: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface WinterSellOffer {
  id: string;
  playerId: string;
  buyingClub: Club;
  buyingLeagueId: LeagueId;
  leagueLabel: string;
  marketValueM: number;
  offerCashM: number;
  deltaPct: number;
  pitch: string;
  /** v12.8.0: True when generated via the 1-time OVR 77+ -30% quick-sale safety valve */
  isQuickSale?: boolean;
  /** v12.8.0: Compact club need/context badge (e.g. '우승 경쟁', '강등권 보강', '급매 인수') */
  demandTag?: string;
  /** v12.12.0: Short-term resale (flipping) depreciation percentage applied (0, 15, or 20) */
  depreciationPct?: number;
  depreciationReason?: string | null;
}

export interface TransferMarketState {
  isOpen: boolean;
  windowIndex: number; // 1 (Winter window at 19R/17R)
  triggerRound: number;
  attemptsRemaining: number; // Winter max acquisitions remaining (4 normal, 2 FFP T1, 1 loan-only FFP T2)
  maxAttempts: number; // 4 (normal), 2 (FFP T1), 1 (FFP T2 loan-only)
  legendBonusActive: boolean; // Legacy field
  isUclSpecial?: boolean;
  championBonusActive?: boolean;
  userRankAtOpen: number;
  hasSpunClubs: boolean;
  rolledClubs: TransferClubOffer[];
  incomingOffers?: IncomingTradeOffer[];
  attemptedPlayerIds: string[];
  signedPlayerIds: string[];
  lastOfferResult: TransferAttemptResult | null;
  history: TransferHistoryEntry[];
  tradeHistory?: TradeHistoryRecord[];
  completedWindows: number[];
  /** FFP Tier 2 cash-buy embargo active for winter window (low-cost 6-month loan max 1 still allowed) */
  ffpEmbargoActive?: boolean;
  /** Pending rival big-club hijacking bid when user buys in winter */
  pendingHijack?: import('./dynasty').PendingTransferHijack | null;
  /** Phase 1 Winter Specials: 2~3 dissatisfied bargain stars (20~30% off, -1/-2 initial morale) */
  winterBargainPool?: WinterBargainTarget[];
  /** Phase 1 Winter Specials: OVR 82~86 6-month loan pool (12~15% fee, €6~14M, max 2 loans) */
  winterLoanPool?: WinterLoanTarget[];
  /** Phase 1 Winter Specials: Scout recommended targets for our weakest position(s) */
  winterScoutTargets?: TransferTargetPlayer[];
  /** Phase 1 Winter Specials: 1 surprise mega cash offer (+25~40%) for our top first-half starter */
  winterMegaOffer?: WinterMegaOffer | null;
  /** Number of 6-month loans completed in this winter window (max 2, FFP T2 max 1) */
  winterLoansSignedCount?: number;
  /** Player IDs sold during this open market (prevents duplicate sales) */
  soldPlayerIds?: string[];
  /** v12.8.0: Franchise core icons marked NFS (Not For Sale) for this winter window */
  nfsPlayerIds?: string[];
  /** v12.8.0: 1-line club reason for each NFS-locked player */
  nfsReasonByPlayerId?: Record<string, string>;
  /** v12.8.0: Target player IDs whose buying negotiation broke down in this window */
  failedNegotiationIds?: string[];
  /** v12.8.0: User squad player IDs already pitched for sale offers in this window (1x limit) */
  pitchedSalePlayerIds?: string[];
  /** v12.8.0: User squad player IDs whose 1-time -30% quick-sale option has been used */
  quickSaleUsedPlayerIds?: string[];
  /** User-facing status message for last cash buy/sell/loan/release action */
  lastActionMessage?: string | null;
}

// =============================================================================
// v9.0 Season Depth Systems (Budget/FFP · AI Tactical Adaptation · Staff Coach · Awakening)
// =============================================================================

export type FfpTier = 0 | 1 | 2;

export interface SeasonBudgetState {
  capM: number;
  initialSpentM: number;
  excessM: number;
  excessPct: number; // 0..100+
  ffpTier: FfpTier;
  transferCashM: number; // Remaining cash (€M) available for transfer negotiations
  /** Phase 1: Base opening grant (€20M for Season 1) */
  openingGrantM?: number;
  /** v12.91 Transfer cash (€M) on opening day of seasons without an opening grant (season 2+, story) */
  openingCashM?: number;
  /** Draft money (€M) carried into Season 1 (all of it before v12.89, a tier-set share since) */
  draftBudgetCarryover?: number;
  /** Phase 1: Accumulated in-season matchday / win / cup cash revenue (€M) */
  inSeasonMatchRevenueM?: number;
  chemPenalty: number; // 0 (tier 0), -8 (tier 1), -14 (tier 2)
  window1MaxAttempts?: number; // legacy/mpLeague field
  window2MaxAttempts: number; // legacy/mpLeague field
  window3MaxAttempts?: number; // legacy/mpLeague field
  scoreMultiplier: number; // 1.0 (tier 0), 0.94 (tier 1), 0.88 (tier 2)
  extraLossMoraleDrop: number; // 0 (tier 0), 1 (tier 1), 2 (tier 2)
}

export type TacticalExposureTier = 'low' | 'warning' | 'danger';

export interface TacticalHistoryEntry {
  formation: FormationId;
  tactic: TacticId;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  /** v12.41.0: focal point player used in that match (optional for old saves) */
  focalPointPlayerId?: string | null;
}

export interface TacticalAdaptationAlert {
  id: string;
  tier: 'warning' | 'danger';
  exposureScore: number;
  repeatedFormation: FormationId;
  repeatedTactic: TacticId;
  consecutiveCount: number;
  triggeredAtRound?: number;
  headline?: string;
  detail?: string;
}

export interface TacticalAdaptationState {
  history: TacticalHistoryEntry[]; // up to last 5 matches
  highestAlertedTier: TacticalExposureTier;
  pendingAlert: TacticalAdaptationAlert | null;
}

export type StaffCoachCategory = 'tactic' | 'line' | 'system';

export type StaffCoachId =
  | 'tactic_possession'
  | 'tactic_gegenpressing'
  | 'tactic_counter'
  | 'tactic_wingplay'
  | 'tactic_balanced'
  | 'line_attack'
  | 'line_midfield'
  | 'line_defense'
  | 'sys_tactical_mastery'
  | 'sys_locker_room'
  | 'sys_supersub_phys'
  | 'sys_potential_dev';

export interface StaffCoachState {
  hiredCoachId: StaffCoachId | null;
  offeredCoachIds: StaffCoachId[];
  pendingSelection: boolean;
  completed: boolean;
  /** v12.91.0: league round the coach was hired after; 0 = hired in the summer. Missing in older saves. */
  hiredRound?: number;
}

export interface AwakeningAlertItem {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  mainPosition: SubPosition;
  /** his age that day: with the main position it decides a generated player's look (older saves have none) */
  age?: number;
  nationality: string;
  nationalityCode: string;
  originalOvr: number;
  newOvr: number;
  ovrGain: number;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  statDeltas: { key: string; label: string; before: number; after: number }[];
  reason?: string;
}

export interface AwakeningPremonitionRecord {
  playerId: string;
  playerName: string;
  triggeredRound: number;
  competition: 'league' | 'cup' | 'ucl';
  progressScore: number;
  hintText: string;
}

export interface AwakeningPremonitionAlertItem {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  mainPosition: SubPosition;
  nationality: string;
  nationalityCode: string;
  ovr: number;
  expectedGainText: string;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  hintText: string;
}

export interface OtherLeagueSeasonState {
  leagueId: LeagueId;
  clubs: Club[];
  fixtures: Fixture[];
  currentRound: number;
  totalRounds: number;
  standings: StandingRow[];
  aiRosters?: Record<string, Player[]>;
  playerStats?: Record<string, PlayerSeasonStats>;
  cup?: DomesticCupState | null;
  cupPlayerStats?: Record<string, PlayerSeasonStats>;
}

export interface SeasonState {
  runId?: string;
  leagueId: LeagueId;
  replacedClubName: string;
  defaultTactic: TacticId;
  nextMatchTactic: TacticId | null;
  /** v12.63.0: assistant varies the tactic on skipped / instant matches once exposure hits the warning band (undefined = on) */
  skipAutoVariation?: boolean;
  clubs: Club[];
  aiRosters: Record<string, Player[]>; // 11 starters per AI club for individual stats
  fixtures: Fixture[];
  currentRound: number;
  totalRounds: number;
  transferWindows: number[];
  standings: StandingRow[];
  otherLeagues: Partial<Record<LeagueId, OtherLeagueSeasonState>>;
  lastUserMatch: MatchResult | null;
  /** v15.7 my place in the table before my last league match (null: it was the first one) */
  lastLeagueRankMove?: { round: number; from: number | null } | null;
  liveHalftime: LiveHalftimeState | null;
  userMatchHistory: MatchResult[];
  allPlayerStats: Record<string, PlayerSeasonStats>;
  transferMarket: TransferMarketState;
  awards: SeasonAwards | null;
  globalAwards?: GlobalSeasonAwards | null;
  uclQualifiedSummary?: UclQualifiedLeagueEntry[];
  // Phase 2: Domestic Cup + 36-Team UCL + Legacy Trackers
  cup: DomesticCupState | null;
  cupChampionCelebrated?: boolean;
  cupPlayerStats: Record<string, PlayerSeasonStats>;
  userCupMatchHistory: MatchResult[];
  ucl: UclTournamentState | null;
  uclPlayerStats: Record<string, PlayerSeasonStats>;
  userUclMatchHistory: MatchResult[];
  achievementTrackers: SeasonAchievementTrackers;
  seasonScore: SeasonScoreBreakdown | null;
  legacyArchived?: boolean;
  departedPlayerIds?: string[];
  // Phase 1 Cash Transfer & Global Roster Integrity fields
  /** Phase 1: Globally unique pool of released / contract-expired / evicted surplus + curated FA players */
  freeAgentPool?: Player[];
  /** IDs of players who entered the FA pool via release/eviction (excluded from catalog regeneration) */
  releasedToFaIds?: string[];
  /** Phase 2: IDs of players directly released by user or other clubs to highlight with [최근 방출] badge */
  userReleasedFaIds?: string[];
  /** v12.91.0: round in which each player reached the FA pool, so '최근 방출' wears off after a few rounds */
  faReleasedRoundById?: Record<string, number>;
  /**
   * v12.89: season number in which each player left the user's club (release, sale, trade, expiry,
   * loan return). Kept out of the user's free-agent and discount markets through the next season.
   */
  userDepartedSeasonById?: Record<string, number>;
  /** v12.89.0: sponsor deals, club errands and their events (tier careers only) */
  clubBusiness?: import('./clubBusiness').ClubBusinessState;
  /** Active 6-month winter loans to be returned to origin clubs at offseason entry */
  loanedIn?: LoanedPlayerRecord[];
  /** Phase 2: Homegrown Youth Academy roster (up to 3 prospects available for anytime €0 call-up) */
  academyYouth?: Player[];
  /** Phase 2: Midseason & offseason growth / supernova breakthrough log for academy youth (consumed by UI & Phase 3 news) */
  academyGrowthEvents?: AcademyGrowthEvent[];
  /** Phase 2: True once the first-half midpoint (19R/17R) academy residual growth check has executed */
  academyMidseasonCheckDone?: boolean;
  /** v12.6.2: Cumulative list of every youth name ever generated across all seasons in this save */
  usedYouthNames?: string[];
  /** Phase 2: Number of Always-On FA Market signings used this season (max 2/season) */
  faSigningsUsed?: number;
  /** Phase 2: Always-On Free Agent Market state (curated 6..8 listings + 5..6R rotation schedule + signing bonuses) */
  alwaysFaMarket?: AlwaysFaMarketState;
  /** Season 1 draft remaining budget (€M) carried over 100% into opening cash */
  draftBudgetCarryover?: number;
  // v3.0 / v3.1: 3-tier injuries, morale, press/locker room events & injury auto-return
  playerConditions?: PlayerConditionMap;
  managerEvents?: ManagerEventsState;
  /** v12.91 texts on the manager's phone (solo careers; never in story mode) */
  managerInbox?: import('./managerPhone').ManagerInboxState;
  pendingInjuryAlerts?: InjuryAlertItem[];
  injuryAutoReturns?: InjuryAutoReturnEntry[];
  injuryReturnToasts?: InjuryReturnNotification[];
  // v9.0: Budget/FFP, AI Tactical Adaptation, Mid-season Assistant Coach, Permanent Awakening
  budgetState?: SeasonBudgetState;
  pendingFfpOpeningNotice?: boolean;
  tacticalAdaptation?: TacticalAdaptationState;
  staffCoach?: StaffCoachState;
  awakenedPlayers?: Record<string, import('./player').PlayerAwakeningRecord>;
  pendingAwakeningAlerts?: AwakeningAlertItem[];
  // v10.3.0: Focused Development (max 2), Premonition -> Awakening trigger, Transfer Adaptation Period
  focusedDevelopmentPlayerIds?: string[];
  awakeningProgressByPlayerId?: Record<string, number>;
  awakeningPremonitions?: Record<string, AwakeningPremonitionRecord>;
  pendingPremonitionAlerts?: AwakeningPremonitionAlertItem[];
  playerAdaptationMatches?: Record<string, number>;
  // v9.7: Compact chronological adversity log for documentary season storytelling
  storyCrisisLog?: SeasonStoryCrisisLog;
  /** Optional Story Mode mission development focus player IDs */
  storyFocusPlayerIds?: string[];
  /** v11.0.0: Current Dynasty season number (1..3) */
  seasonNumber?: import('./dynasty').DynastySeasonNumber;
  /** v11.0.0: True when defending the league title (starts with mild tactical exposure) */
  defendingChampionLeague?: boolean;
  /** v11.0.0: Rolling 3-round news & community reaction feed */
  newsFeed?: import('./dynasty').SeasonNewsFeedState;
  /** v11.2.0: Inter-club transfers completed during this season's transfer windows & prior offseason */
  worldTransferLogs?: import('./dynasty').AiOffseasonTransferLog[];
  /** v11.2.0: Former user-club players who transferred to rival clubs (promoted to Main Headline) */
  rivalBetrayalEvents?: import('./dynasty').RivalBetrayalTransferEvent[];
  /** v11.4.0: Deferred commercial / sponsor / investment cash P&L (NEVER added to mid-season transferCashM) */
  pendingCommercialRevenueM?: number;
  /** v11.4.0: Accumulated commercial event impact on season matchday/ticket revenue (€M, signed) */
  commercialTicketDeltaM?: number;
  /** v11.4.0: History of club commercial/sponsor/investment choices in this season */
  commercialDecisionLogs?: import('./dynasty').CommercialDecisionLog[];
  /** v11.4.0: Number of commercial events triggered this season (capped at 4) */
  commercialEventsTriggeredCount?: number;
  /** v11.4.0: Matches elapsed since the last commercial event (spacing guard) */
  matchesSinceLastCommercialEvent?: number;
  /** v11.4.0: Pending commercial outcome cues consumed by newsEngine */
  pendingCommercialNews?: import('./dynasty').CommercialNewsCue[];
  /** v13.1.0: answers given on the phone, printed with the next round (newest 3) */
  pendingPhoneNews?: import('./managerPhone').PhoneNewsCue[];
  /** v11.4.0: Opening 16-player IDs for this season (tracks heavy mid-season churn) */
  seasonOriginalSquadIds?: string[];
  /** v11.4.0: Total outgoing transfers/sales/releases in this season */
  seasonTurnoverCount?: number;
  /** v11.4.0: Core/original players who departed this season (for severe fan-exodus ticket penalty & news) */
  departedCorePlayers?: import('./dynasty').DepartedCorePlayerRecord[];
  /** v11.8.2: Synchronously flagged when regular season completes to season_end (prevents 1-frame modal overlap) */
  pendingLeagueFinaleBanner?: boolean;
  /** v12.4.0: Round-by-round League Title Odds history (0R..totalRounds) */
  titleOddsHistory?: TitleOddsSnapshot[];
  /** v12.4.0: Round-by-round League MVP Odds history (0R..totalRounds) */
  mvpOddsHistory?: MvpOddsSnapshot[];
  /** v12.6.0: Stage-by-stage UCL Title Odds history (opening -> MD1..MD8 -> KO -> final) */
  uclTitleOddsHistory?: TitleOddsSnapshot[];
  /** v12.6.0: Stage-by-stage Ballon d'Or Predictive Odds history across UCL stages */
  ballonDorOddsHistory?: MvpOddsSnapshot[];
  /** v12.4.0: Pre-seeded upcoming transfer market bargain & big-club mega offer hints (100% synced with market listings) */
  /** v12.91.0: contracts that run out this summer, settled late in the season so the news and the offseason name the same players */
  expiringContractIds?: string[];
  upcomingTransferHints?: UpcomingTransferHintState | null;
  /** v12.4.0: Season opening 3-tab briefing modal pending flag (auto-shown once at 0R) */
  pendingKickoffBriefing?: boolean;
  /** v12.4.0: Mid-season halfway review modal pending flag (19R/17R right before winter transfer window) */
  pendingMidSeasonReview?: boolean;
  /** v12.4.0: True once mid-season halfway review modal has been shown/dismissed */
  midSeasonReviewShown?: boolean;
  /** v12.4.0: Recent market/academy action cues (youth call-up, 6-month loan, big cash sale) for news & community */
  recentMarketNewsCues?: RecentMarketNewsCue[];
  /** v12.91.0: Every player who joined or left the user's club, in order (see seasonTransferLog.ts) */
  transferLog?: SeasonTransferLogEntry[];
  /** v12.5.0: Player IDs newly acquired in the current transfer window/half (blocked from immediate cash flip; €0 release allowed) */
  acquiredInCurrentWindowIds?: string[];
  /** v12.5.0: Pre-seeded big-club locker-room fallout FA shock schedule (1~2 per season, 100% synced with news & FA pool) */
  faDramaShockHints?: FaDramaShockEvent[];
  /** v12.5.0: Real-time in-season homegrown youth match-exp OVR growth log */
  youthMatchGrowthEvents?: YouthMatchGrowthEvent[];
  /** v12.5.0: Sync map of homegrown youth real-match exp & stat progressions to apply onto starter/bench slots */
  youthMatchUpdatedById?: Record<
    string,
    Pick<
      Player,
      | 'ovr'
      | 'att'
      | 'mid'
      | 'def'
      | 'stamina'
      | 'attrs'
      | 'youthMatchExp'
      | 'youthInSeasonOvrGain'
      | 'youthScout'
      | 'growthLog'
    >
  >;
  /** v12.14.0: Tactical role familiarity (0..100%) per player-role/focal pair (defaults to 75% when newly assigned) */
  roleFamiliarity?: import('./tactics').RoleFamiliarityMap;
  /** v12.14.0: Sync map of role-specialized sub-stat/playstyle/roleDev progressions to apply onto cloned starter/bench slots */
  roleDevUpdatedById?: Record<
    string,
    Pick<
      Player,
      'ovr' | 'att' | 'mid' | 'def' | 'attrs' | 'playstyles' | 'roleDev' | 'growthLog'
    >
  >;
  /** v12.14.0: Most recent post-match tactics resonance & role growth summary report */
  lastPostMatchTacticsReport?: import('./tactics').PostMatchTacticsGrowthReport | null;
  /** v12.14.0: Celebration toast queue for newly unlocked performance-gated playstyles */
  pendingRolePlaystyleToasts?: import('./tactics').PostMatchPlaystyleUnlockItem[];
  /** v12.15.0: 1-match pre-match spotlight gambit (auto-resets to null after match finishes) */
  nextMatchGambit?: PreMatchGambitId | null;
  /** v12.15.0: Player IDs lost via rival transfer hijacking (triggers revenge spotlight when facing their club) */
  hijackedOutPlayerIds?: string[];
  /** v12.15.0: Every-6-round Monthly POTM/MOTM award state, interval snapshots, history & 3-match hot streaks */
  monthlyAwards?: MonthlyAwardsState;
  /** v12.16.0: Clubhouse & Training Campus RPG state (1:1 encouragement cap per round, backward compatible) */
  clubhouseState?: import('./clubhouse').ClubhouseState;
  /** v12.20.0: Spotlight rarity & cap tracking (optional for 100% legacy save compatibility) */
  spotlightLeagueCount?: number;
  spotlightTotalCount?: number;
  lastLeagueSpotlightRound?: number | null;
  spotlightRevengeTriggeredIds?: string[];
  spotlightMvpDuelTriggeredClubIds?: string[];
}

export type BigMatchSpotlightTag =
  | 'revenge'
  | 'six_pointer'
  | 'unbeaten_clash'
  | 'knockout'
  | 'mvp_duel';

export type PreMatchGambitId =
  | 'none'
  | 'high_press_h1'
  | 'mark_ace'
  | 'pragmatic_counter';

export interface RevengeTargetPlayerInfo {
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  reason: 'sold' | 'released' | 'hijacked';
}

export interface BigMatchSpotlightMvpDuelPlayer {
  playerId: string;
  playerName: string;
  position: Position;
  mvpRank: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface BigMatchSpotlightInfo {
  tag: BigMatchSpotlightTag;
  icon: string;
  badgeLabel: string;
  headline: string;
  subtext: string;
  opponentClubId: string;
  opponentClubName: string;
  competition: 'league' | 'cup' | 'ucl';
  round: number;
  mandatoryLive2D: boolean;
  revengePlayers?: RevengeTargetPlayerInfo[];
  opponentAce?: {
    playerId: string;
    playerName: string;
    position: Position;
    ovr: number;
  } | null;
  streakSummary?: string;
  mvpDuel?: {
    userPlayer: BigMatchSpotlightMvpDuelPlayer;
    opponentPlayer: BigMatchSpotlightMvpDuelPlayer;
  };
}

export interface MonthlyPlayerStatSnapshot {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  momCount: number;
  ratingSum: number;
}

export interface MonthlyStandingSnapshot {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface MonthlyPotmCandidate {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  position: Position;
  isUserPlayer: boolean;
  intervalApps: number;
  intervalGoals: number;
  intervalAssists: number;
  intervalCleanSheets: number;
  intervalMom: number;
  intervalAvgRating: number;
  score: number;
}

export interface MonthlyMotmWinner {
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  managerName: string;
  isUserTeam: boolean;
  intervalPlayed: number;
  intervalWins: number;
  intervalDraws: number;
  intervalLosses: number;
  intervalPoints: number;
  intervalGoalDiff: number;
  intervalGoalsFor: number;
}

export interface MonthlyAwardRecord {
  id: string;
  monthIndex: number;
  fromRound: number;
  toRound: number;
  monthLabel: string;
  potm: MonthlyPotmCandidate;
  potmNominees: MonthlyPotmCandidate[];
  motm: MonthlyMotmWinner;
}

export interface PotmHotStreakEntry {
  playerId: string;
  playerName: string;
  awardedRound: number;
  matchesRemaining: number;
}

export interface MonthlyAwardsState {
  lastPlayerSnapshot: Record<string, MonthlyPlayerStatSnapshot>;
  lastStandingsSnapshot: Record<string, MonthlyStandingSnapshot>;
  lastEvaluatedRound: number;
  history: MonthlyAwardRecord[];
  pendingAwardModal: MonthlyAwardRecord | null;
  activeHotStreaks: PotmHotStreakEntry[];
}

export interface TitleOddsEntry {
  teamId: string;
  teamName: string;
  shortName: string;
  primaryColor: string;
  isUser: boolean;
  rank: number;
  /** v12.91 my club only: place in the title odds among all clubs (the list keeps the top few) */
  oddsRank?: number;
  points: number;
  /** v12.6.0: Exact snapshot record at this round (optional for legacy save compatibility) */
  played?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  goalDiff?: number;
  clubOvr?: number;
  /** v12.6.0: UCL elimination indicator (probabilityPct = 0 when eliminated) */
  isEliminated?: boolean;
  /** v12.88: the title is mathematically won (the odds read "확정" in place of a price) */
  isClinched?: boolean;
  /** v12.6.0: Contextual stage/record summary (e.g. 'MD5 · 4승 1무 0패 · 2위', '8강 진출') */
  stageLabel?: string;
  /** v12.6.1: Domestic league qualification basis summary for UCL odds cards (e.g. 'EPL 1위 · PPG 2.34 · +52') */
  domesticSummary?: string;
  probabilityPct: number;
  decimalOdds: number;
  deltaProbPct: number;
  deltaOdds: number;
}

export interface TitleOddsSnapshot {
  round: number;
  /** Optional stage/round display label (e.g. '개막', '16R', 'MD5', '8강', '결승') */
  label?: string;
  entries: TitleOddsEntry[];
  /**
   * v12.59.0: contenders kept on the odds graph from the previous snapshot (outside this round's top
   * list) so every line runs on without holes. Graph only; lists and cards read `entries`.
   */
  trackedEntries?: TitleOddsEntry[];
}

export interface MvpOddsEntry {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamPrimaryColor: string;
  position: Position;
  isUserPlayer: boolean;
  /** v12.6.0: Exact snapshot stats at this round (optional for legacy save compatibility) */
  matches?: number;
  avgRating: number;
  goals: number;
  assists: number;
  momCount: number;
  cleanSheets?: number;
  teamRank?: number;
  ovr?: number;
  /** v12.6.0: Contextual summary (e.g. Ballon d'Or '시즌 44경기 · 31골 12도움 · UCL 4강') */
  stageLabel?: string;
  probabilityPct: number;
  decimalOdds: number;
  deltaProbPct: number;
  deltaOdds: number;
  /** v12.91 my best player only: place among every candidate (the list keeps the top few) */
  oddsRank?: number;
}

export interface MvpOddsSnapshot {
  round: number;
  /** Optional stage/round display label (e.g. '개막', '16R', 'MD5', '8강', '결승') */
  label?: string;
  entries: MvpOddsEntry[];
  /** v12.59.0: see `TitleOddsSnapshot.trackedEntries` (graph only). */
  trackedEntries?: MvpOddsEntry[];
}

export interface SeededBargainHint {
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  clubId: string;
  clubName: string;
  leagueId: LeagueId;
  hintKind: 'unhappy_playtime' | 'slump_fire_sale';
  discountPct: number;
  bargainReason: string;
  seededAtRound: number;
}

export interface SeededMegaOfferHint {
  targetPlayerId: string;
  targetPlayerName: string;
  targetPosition: Position;
  targetOvr: number;
  buyingClubId: string;
  buyingClubName: string;
  buyingLeagueId: LeagueId;
  premiumPct: number;
  seededAtRound: number;
}

export interface UpcomingTransferHintState {
  windowType: 'winter' | 'summer';
  targetWindowRound: number;
  seededBargains: SeededBargainHint[];
  seededMegaOffer: SeededMegaOfferHint | null;
  publishedHintKeys: string[];
}

export interface RecentMarketNewsCue {
  id: string;
  kind:
    | 'youth_callup'
    | 'loan_in'
    | 'big_cash_sale'
    | 'youth_match_growth'
    | 'fa_drama_released'
    | 'hijack_stolen'
    | 'role_playstyle_unlock'
    | 'monthly_potm'
    | 'monthly_motm'
    | 'big_match_spotlight';
  round: number;
  playerId: string;
  playerName: string;
  position: Position;
  ovr: number;
  oldOvr?: number;
  clubName?: string;
  feeM?: number;
  reason?: string;
}

export interface SeasonStoryInjuryLogEntry {
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  playerId: string;
  playerName: string;
  ovr: number;
  severity: 'minor' | 'moderate' | 'severe';
  /** The diagnosis at the time of the injury (how long he was expected to be out). */
  matchesMissed: number;
  /** v12.91.0: matches he really sat out with it. Missing in older saves. */
  actualMissed?: number;
}

export interface SeasonStoryTacticalCrisisEntry {
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  formation: FormationId;
  tactic: TacticId;
  exposureScore: number;
}

export interface SeasonStoryCrisisLog {
  keyInjuries: SeasonStoryInjuryLogEntry[];
  tacticalCrises: SeasonStoryTacticalCrisisEntry[];
}

export interface GameState {
  phase: GamePhase;
  userClub: UserClubProfile;
  manager: ManagerRouletteState;
  draftLeaguePool: LeagueId[];
  formation: FormationId;
  defaultTactic: TacticId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  draft: DraftState;
  season: SeasonState | null;
  phase2Handoff: Phase2HandoffState | null;
  storyMode?: import('./storyMode').StoryModeRuntimeState | null;
  /** v12.89.0: club size of this solo career. Missing on careers started before v12.89 (old economy). */
  clubTier?: import('./clubBusiness').ClubTier;
  /** v11.0.0: 3-Season Dynasty Career state (null/undefined for legacy or Story Mode runs) */
  dynasty?: import('./dynasty').DynastyCareerState | null;
  /** v12.6.2: Save-wide cumulative registry of every generated youth name (zero duplicates across all seasons) */
  usedYouthNames?: string[];
  /** v12.13.0: Player-centric individual role, focal point, set-piece takers & substitution policy config */
  playerTactics?: import('./tactics').PlayerTacticsConfig;
  /**
   * v12.60.0 team style (세부 전술): offsets from the default tactic's preset on the five style axes.
   * Missing (old saves) = the preset, i.e. exactly the previous behaviour.
   */
  teamStyle?: import('./tactics').TeamStyleTweaks;
}
