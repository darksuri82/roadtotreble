import type { ManagerOutfitId } from './game';
import type { LeagueId, TacticId } from './league';

/** v14.0 mastery codex: collection and looks only. Nothing in here may reach ratings, odds or money. */
export type MasteryCategoryId = 'career' | 'tactics' | 'tourney' | 'collection';

export type MasteryId =
  // career & dynasty
  | 'three_nations'
  | 'five_nations'
  | 'small_club_title'
  | 'small_club_treble'
  | 'dynasty_complete'
  | 'threepeat'
  // tactics & youth
  | 'three_tactics'
  | 'five_tactics'
  | 'unbeaten_title'
  | 'academy_awakening'
  | 'ten_awakenings'
  | 'sponsor_goals'
  // 16-team tournament
  | 'cup_first_title'
  | 'cup_weekly_title'
  | 'cup_four_themes'
  | 'cup_final_drama'
  | 'cup_five_legends'
  | 'cup_shared_draw'
  // collection & history
  | 'story_twelve_stars'
  | 'story_all_stars'
  | 'achievements_ten'
  | 'achievements_twenty'
  | 'legends_ten'
  | 'legends_all';

/** The male-side id names the reward; the paired female outfit unlocks with it. */
export type MasteryOutfitId =
  | 'champ_trench'
  | 'gold_lapel_suit'
  | 'vintage_cardigan'
  | 'heritage_scarf_coat';

export type MasteryMowId = 'checker_fine' | 'chevron_royal' | 'rings_arena';

export type CabinetThemeId =
  | 'mahogany'
  | 'obsidian_marble'
  | 'royal_navy_brass'
  | 'champions_gold_gallery';

export type RelicId =
  | 'mixed_cup_trophy'
  | 'golden_whistle'
  | 'tactics_plaque'
  | 'unbeaten_laurel'
  | 'first_boots'
  | 'story_book';

export type MasteryReward =
  | { kind: 'outfit'; id: MasteryOutfitId; femaleId: ManagerOutfitId; label: string }
  | { kind: 'mow'; id: MasteryMowId; label: string }
  | { kind: 'cabinet'; id: Exclude<CabinetThemeId, 'mahogany'>; label: string }
  | { kind: 'relic'; id: RelicId; label: string };

export interface MasteryDefinition {
  id: MasteryId;
  category: MasteryCategoryId;
  title: string;
  /** the exact condition, shown on the card */
  condition: string;
  target: number;
  /** the counting word behind the progress number ('개국', '팀', '회' …) */
  unit: string;
  reward?: MasteryReward;
}

/** What the player has done, only ever growing: union for lists, max for numbers, or for flags. */
export interface MasteryFacts {
  leagues: LeagueId[];
  smallClubTitle: boolean;
  /** most of the league / cup / Champions League won in one small-club season (3 = treble) */
  smallClubBestTrophies: number;
  dynasties: number;
  /** longest run of league or Champions League titles in a row inside one dynasty (0..3) */
  bestTitleStreak: number;
  titleTactics: TacticId[];
  unbeatenTitle: boolean;
  /** academy players who awakened, by id ('record' stands for one known only from a count) */
  academyAwakened: string[];
  awakenedTotal: number;
  /** sponsor goals met in the career being played now, and the best career so far */
  sponsorRunId: string | null;
  sponsorMetIds: string[];
  bestSponsorGoals: number;
  storyStars: number;
  achievements: number;
  /** distinct historical teams ('hist-*') beaten in a dream match or in the tournament */
  legendsBeaten: string[];
  cup: MasteryCupFacts;
}

export interface MasteryCupFacts {
  titles: number;
  /** week keys (Monday, KST) whose weekly draw was won */
  weeklyTitleWeeks: string[];
  titleThemes: string[];
  /** a final won with a clean sheet or on penalties */
  finalDrama: boolean;
  /** distinct historical or era teams beaten in the tournament */
  legendsBeaten: string[];
  /** draws opened from a link or a typed code and played to the end */
  sharedFinished: number;
  /** finished runs already counted (newest first, capped) */
  recordedRunIds: string[];
}

export interface MasteryEquipped {
  /** null = the ground's own cut, exactly as without the codex */
  mow: MasteryMowId | null;
  cabinet: CabinetThemeId;
  /** relics taken off the shelf (earned ones show by default) */
  hiddenRelics: RelicId[];
}

export interface MasteryStorageState {
  version: 1;
  facts: MasteryFacts;
  /** ISO time per unlocked mastery; an unlock is never taken back */
  unlockedAt: Partial<Record<MasteryId, string>>;
  equipped: MasteryEquipped;
  /** the first quiet pass over older records is done, so later unlocks may show a toast */
  backfilled: boolean;
}
