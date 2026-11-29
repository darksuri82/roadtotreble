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
  /** True when player received guaranteed +2~+3 step-up from prior season premonition */
  fromPremonition?: boolean;
  /** True when AI youngster experienced a major breakout awakening */
  isAiBreakout?: boolean;
  reason: string;
}

export interface AiOffseasonTransferLog {
  playerId: string;
  playerName: string;
  ovr: number;
  age: number;
  position: Position;
  fromClubName: string;
  toClubName: string;
  leagueId: LeagueId;
  feeM: number;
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

export interface OffseasonFinanceSummary {
  leagueRank: number;
  leaguePrizeM: number;
  cupPrizeM: number;
  uclPrizeM: number;
  totalPrizeM: number;
  rawSquadUpkeepM: number;
  awakeningUpkeepDiscountM: number;
  finalSquadUpkeepM: number;
  netOffseasonCashM: number;
  carryOverCashBeforeM: number;
  totalCashAfterM: number;
  wasDeficit: boolean;
}

export interface OffseasonClassicContractItem {
  player: Player;
  renewalCostM: number;
  decision: 'pending' | 'renewed' | 'released';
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
  headline: string;
  detail: string;
}

export interface OffseasonWizardState {
  targetSeasonNumber: 2 | 3;
  step: OffseasonStep;
  prevTeamAvgOvr: number;
  prevChemistry: number;
  agingReport: OffseasonAgingReport;
  finance: OffseasonFinanceSummary;
  classicContracts: OffseasonClassicContractItem[];
  bigClubBids: OffseasonBigClubBid[];
  offeredStaffCoachIds: StaffCoachId[];
  selectedStaffCoachId: StaffCoachId | null;
  staffCoachDecisionDone: boolean;
  youthCandidates: YouthAcademyCandidate[];
  youthDecisionDone: boolean;
  signedYouthPlayerId: string | null;
  summerAttemptsRemaining: number;
  summerMaxAttempts: number;
  summerHasSpun: boolean;
  summerRolledClubs: import('./game').TransferClubOffer[];
  summerAttemptedPlayerIds: string[];
  summerSignedPlayerIds: string[];
  summerLastMessage: string | null;
  pendingHijack: PendingTransferHijack | null;
  emergencyFillCount: number;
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
}

export type NewsItemCategory = 'media' | 'transfer_spoiler' | 'training' | 'tactics' | 'community';

export type NewsHeroVisualKind =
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
}

export interface SeasonNewsFeedState {
  items: SeasonNewsItem[];
  /** Dedicated FMKorea / DC Football Gallery style community hot posts */
  communityPosts?: CommunityBoardPost[];
  lastGeneratedKey: string;
  unreadCount: number;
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
}

export interface GlobalDynastyRankingEntry {
  id: string;
  dynastyRunId: string;
  ruleEra: string;
  rankingWeekStart: string;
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
