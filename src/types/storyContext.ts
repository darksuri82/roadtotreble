import type { CommunityBoardTag } from './dynasty';
import type { LeagueId, MatchCompetitionType } from './league';
import type { AlumniExit, RivalryDuelKind, RivalryMomentKind, RivalryStage, RivalStance } from './rivalry';

/**
 * v13.1.0 what the papers and the fan board may say, already checked against the save. A template reads these
 * values and nothing else; a field that is missing means "it did not happen" or "nobody knows", so a guard on an
 * optional field asks for the value itself (`c.late !== undefined`), never for its absence of doubt.
 */
export type StoryVenue = 'home' | 'away' | 'neutral';

export interface StoryGoal {
  name: string;
  /** stays 45 / 90 in added time */
  minute: number;
  penalty?: true;
  /** put into his own net by `name` of the other side */
  ownGoal?: true;
}

export interface StoryMan {
  name: string;
  minute: number;
}

/** The manager's club and one opponent over the whole run (every competition; a shoot-out counts as a draw) */
export interface StoryRivalry {
  clubId: string;
  name: string;
  /** '미켈 아르테타 감독', or '셀틱 감독' when nobody knows his name: never add 감독 after it */
  manager: string;
  /** `manager` is a real person's name */
  managerKnown: boolean;
  /** 0 just another club, 1 신경전, 2 라이벌, 3 숙적 */
  stage: RivalryStage;
  /** '' · '신경전' · '라이벌' · '숙적' */
  label: string;
  /** meetings so far (from season `since` on). In a match report the match just played is included */
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  /** wins in a row (+) / defeats in a row (-) against them, the last meeting included */
  streak: number;
  /** set when earlier seasons were not recorded: no text may then call the numbers all-time */
  since?: 1 | 2 | 3;
  duels: Record<RivalryDuelKind, number>;
  koWon: number;
  koLost: number;
  /** the meeting before the one the text is about; never the first leg of the same tie */
  prev?: StoryMeeting;
  /** the strongest memory from before that match */
  memory?: StoryMemory;
}

export interface StoryMeeting {
  /** '이번 시즌' · '지난 시즌' · '두 시즌 전' */
  when: string;
  /** '12라운드' · 'FA컵 8강' · 'UCL 16강 2차전' */
  stage: string;
  /** our goals first, '2 - 1' */
  score: string;
  result: 'W' | 'D' | 'L';
  comp: MatchCompetitionType;
  /** it settled a knockout tie: we went through (or won the final) / they did. A level score then says nothing */
  settled?: 'won' | 'lost';
  /** the shoot-out that settled it, ours first ('4 - 5') */
  pens?: string;
}

export interface StoryMemory {
  kind: RivalryMomentKind;
  when: string;
  /** missing for a transfer story */
  stage?: string;
  score?: string;
  minute?: number;
  /** scorer, the man sent off, or the player who moved */
  player?: string;
  /**
   * How often we / they have come out on top between that day and the match the text is about (that match itself is not
   * counted). Missing when nobody counted. "Still not beaten", "now paid back" need `sinceW === 0`.
   */
  sinceW?: number;
  sinceL?: number;
  /** meetings of any result in between: 0 means "the last time they met" */
  met?: number;
  /** final_loss only: we have lifted that same cup since */
  cupHome?: true;
}

/** A former player of ours on the other side */
export interface StoryExPlayer {
  playerId: string;
  name: string;
  /** '공격수' · '미드필더' · '수비수' · '골키퍼' */
  positionWord: string;
  isGk: boolean;
  /** matches and goals for us, every competition (career ledger) */
  apps: number;
  goals: number;
  assists: number;
  /** seasons he played for us (1..3) */
  seasons: number;
  via: AlumniExit;
  feeM?: number;
  /** '지난여름' · '이번 시즌 도중' · '지난 시즌' · '두 시즌 전' … (never more exact than the record) */
  leftWhen: string;
  /** came through our academy */
  homegrown: boolean;
  /** he was here when we lifted a trophy */
  wonWithUs: boolean;
  /** against us so far, the match just played included */
  vsApps: number;
  vsGoals: number;
  /** he may have met us in a match nobody recorded (a save from before v13.1.0): the two numbers above are not whole */
  vsUnknown?: true;
  /** only in a match report: his line in that match (he came on or started) */
  match?: { goals: number; assists: number; rating: number; minutes: number; isMom: boolean };
  /** how his last talk with our manager on the phone ended */
  mood?: 'warm' | 'edgy';
  /** how he carries himself towards us: worked out from the way he left and that talk */
  attitude: 'respect' | 'provoke';
}

export interface StoryKnockout {
  /** 'UCL 16강' · 'UCL 결승' */
  round: string;
  stage: 'playoff' | 'r16' | 'qf' | 'sf' | 'final';
  /** 0: a one-off final */
  leg: 0 | 1 | 2;
  /** 'won1' 'lost1' 'draw1' after a first leg, 'adv' / 'out' once it is settled ('out' after a lost final too) */
  state: 'won1' | 'lost1' | 'draw1' | 'adv' | 'out';
  /** both legs together, ours first ('4 - 3'); only when it is settled over two legs */
  agg?: string;
  /** shoot-out, ours first ('5 - 4') */
  pens?: string;
  extraTime: boolean;
  /** '16강' '8강' '4강' '결승': where the winner goes; '' after a final */
  next: string;
}

/** One match of ours, as the papers may tell it the day after */
export interface StoryContext {
  club: string;
  /** '김민수 감독' (never add 감독); '{club} 감독' from season 2 on when he never gave his name */
  manager: string;
  leagueId: LeagueId;
  /** '프리미어리그' */
  leagueName: string;
  /** club size of a tier career; missing in older careers */
  tier?: 'small' | 'mid' | 'big';
  season: 1 | 2 | 3;

  comp: MatchCompetitionType;
  /** '12라운드' · 'UCL 리그 페이즈 3차전' · 'UCL 8강 2차전' */
  stage: string;
  round: number;
  /** league rounds (or league-phase matches) still to play after this one */
  left: number;
  opp: string;
  /** our goals first, '2 - 1' */
  score: string;
  us: number;
  them: number;
  result: 'W' | 'D' | 'L';
  venue: StoryVenue;
  /** a cup or Champions League night against a club of our own league: no foreign trip, no strangers */
  sameLeague?: true;

  /** table after the match; missing in a knockout match */
  rank?: number;
  points?: number;
  size: number;
  oppRank?: number;
  /** points to the leader (0 = we lead) and, when we lead, points to second place */
  topGap?: number;
  leadBy?: number;
  /** points clear of fifth (in the top four) or behind fourth (negative) */
  top4Gap?: number;
  /** Champions League table: our points minus those of 24th place, the last one that leads on */
  playoffGap?: number;
  /** points above the last three places; negative inside them */
  dropGap?: number;
  /** places won (+) or lost (-) with this round */
  climbed?: number;
  /** the league is settled for us / still open / gone (league only) */
  title?: 'won' | 'open' | 'gone';
  /** league: our points minus theirs before kick-off (`points` and `oppRank` are after the match) */
  gapBefore?: number;
  /** a match between two clubs in the same race, five points or fewer apart before it (from round 10 on) */
  duel?: RivalryDuelKind;
  ko?: StoryKnockout;

  /**
   * LEAGUE runs after the match, only from two on: a text says 리그. 0 when a cup tie inside the run went the other
   * way, so no text calls a side unbeaten a week after its cup exit.
   */
  winRun: number;
  unbeatenRun: number;
  lossRun: number;
  winlessRun: number;
  /** the LEAGUE runs of this season that this match has ended, only from two on; cup nights do not count, so a text says 리그 */
  ended?: { wins?: number; unbeaten?: number; losses?: number; winless?: number };

  goals: readonly StoryGoal[];
  oppGoals: readonly StoryGoal[];
  halfLead: number;
  /** the biggest lead / deficit we had */
  ledBy: number;
  trailedBy: number;
  /** we won and the deciding goal came at 85' or later from one of ours */
  late?: StoryMan;
  /** we lost to a goal at 85' or later (`name` missing for an own goal) */
  lateLoss?: { name?: string; minute: number };
  /** a draw: our / their equaliser came at 85' or later */
  lateLevel?: StoryMan;
  lateLevelled?: { name?: string; minute: number };
  hat?: { name: string; goals: number; minutes: readonly number[] };
  brace?: { name: string; minutes: readonly number[] };
  /** two of ours within three minutes */
  quick?: readonly [number, number];
  redUs: readonly StoryMan[];
  redThem: readonly StoryMan[];
  /** our keeper, when he made five saves or more */
  keeper?: { name: string; saves: number; rating: number };
  /** share of the ball and shots, ours first */
  ball: number;
  shots: number;
  oppShots: number;
  onTarget: number;
  oppOnTarget: number;
  /** our best man of the match; `isMom`: the official award was his */
  hero?: {
    name: string;
    rating: number;
    goals: number;
    assists: number;
    isGk: boolean;
    positionWord: string;
    age: number;
    homegrown: boolean;
    isMom: boolean;
  };
  /** his first goal for us on this run */
  firstGoal?: { name: string; minute: number; age: number; homegrown: boolean };
  /** first match for us of an academy player */
  debut?: { name: string; age: number; rating: number };
  /** we beat a club far above us / lost to one far below us (squad strength, and never to a side with as many points) */
  upset?: 'for' | 'against';
  /** the league meeting earlier this season */
  before?: StoryMeeting;
  /** the very next match, which is the next league round; missing when a cup tie comes first */
  nextUp?: { opp: string; venue: StoryVenue; rank?: number };

  rivalry?: StoryRivalry;
  /** only those who really played in this match */
  exPlayers: readonly StoryExPlayer[];
  /** what our manager had said about this opponent on the phone beforehand */
  pledge?: RivalStance;
  /** a bold word about this match he had given a reporter on the phone, without quotation marks */
  pressWord?: string;
}

/** The next league match, written the round before */
export interface StoryPreview {
  club: string;
  manager: string;
  leagueName: string;
  tier?: 'small' | 'mid' | 'big';
  season: 1 | 2 | 3;
  /** round of the coming match, and how many come after it */
  round: number;
  left: number;
  opp: string;
  venue: 'home' | 'away';
  rank: number;
  points: number;
  oppRank: number;
  oppPoints: number;
  size: number;
  duel?: RivalryDuelKind;
  winRun: number;
  lossRun: number;
  before?: StoryMeeting;
  rivalry?: StoryRivalry;
  /** in their squad now; `match` is never set */
  exPlayers: readonly StoryExPlayer[];
}

/** An answer our manager gave on the phone, printed the round after */
export interface StoryQuote {
  club: string;
  manager: string;
  season: 1 | 2 | 3;
  channel: 'rival_manager' | 'former_player' | 'press';
  stance: 'calm' | 'bold' | 'silent' | 'warm' | 'edgy';
  /** he answered with a joke and the room laughed */
  light?: true;
  /** the words he sent, without quotation marks */
  quote: string;
  /** rival manager's title form, the player's name or the paper */
  who: string;
  /** the club it is about, if there is one */
  opp?: string;
  /** press: what he was asked about */
  topic?: 'win_run' | 'slump' | 'window' | 'rival_eve' | 'small_club' | 'youth' | 'title' | 'knockout';
  rank?: number;
}

/** What a match gives a writer to write about; `src/data/news/cues.ts` holds the test behind each */
export type StoryCue =
  | 'win'
  | 'narrow'
  | 'two_up'
  | 'rout'
  | 'clean'
  | 'draw'
  | 'goalless'
  | 'score_draw'
  | 'goal_fest'
  | 'loss'
  | 'close_loss'
  | 'heavy_loss'
  | 'late'
  | 'late_loss'
  | 'late_level'
  | 'late_levelled'
  | 'comeback'
  | 'thrown'
  | 'hat'
  | 'brace'
  | 'quick'
  | 'red_us'
  | 'red_them'
  | 'keeper'
  | 'first_goal'
  | 'debut'
  | 'upset_for'
  | 'upset_against'
  | 'win_run'
  | 'unbeaten'
  | 'loss_run'
  | 'winless'
  | 'duel'
  | 'europe'
  | 'ko_first'
  | 'ko_through'
  | 'ko_out'
  | 'cup_tie'
  /** he had told the rival manager that he would win */
  | 'pledge'
  /** he had told a reporter so, and now the score is there */
  | 'press_word'
  /** a long run of the league season ended tonight */
  | 'run_end'
  | 'heated'
  | 'rival'
  | 'ex_goal'
  | 'ex_assist'
  | 'ex_wall'
  | 'ex_quiet'
  | 'any';

export type StoryVoice = 'fan' | 'rival' | 'analyst' | 'meme';

/** An article about a match: `on` is what it is about, `fits` whatever else it claims */
export interface MatchArticle {
  /** stable for ever: the save remembers positions, so entries are only ever added at the end of a bank */
  id: string;
  on: StoryCue;
  fits?: (c: StoryContext) => boolean;
  headline: (c: StoryContext) => string;
  body: (c: StoryContext) => string;
}

/** One closing sentence for a match article: the table, the next match, the history */
export interface MatchCloser {
  id: string;
  on: StoryCue;
  fits?: (c: StoryContext) => boolean;
  text: (c: StoryContext) => string;
}

export interface MatchComment extends MatchCloser {
  voice: StoryVoice;
  /** written as an answer to the comment above it (the text starts with 'ㄴ ') */
  reply?: true;
  /** ids of the comments it can answer; without them it fits under any comment on the same subject */
  answers?: readonly string[];
}

/** A post on the fan board about the last match */
export interface MatchPost {
  id: string;
  on: StoryCue;
  boardTag: CommunityBoardTag;
  fits?: (c: StoryContext) => boolean;
  title: (c: StoryContext) => string;
  body: (c: StoryContext) => string;
  comments: (c: StoryContext) => Array<{ text: string; isReply?: boolean }>;
  hotWeight?: number;
}

/** Everything that is not a match report: previews, quotes, side stories */
export interface StoryArticle<C> {
  id: string;
  fits?: (c: C) => boolean;
  headline: (c: C) => string;
  body: (c: C) => string;
  comments?: (c: C) => Array<{ text: string; isReply?: boolean }>;
}
