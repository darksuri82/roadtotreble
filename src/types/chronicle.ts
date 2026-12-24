import type { LeagueId, MatchCompetitionType } from './league';
import type { AlumniExit, RivalryMoment, RivalryStage } from './rivalry';

/**
 * v13.1.0 「기행록」: what is kept of a season so that its stories can still be proven years later. Every field is
 * optional and a missing one means "not known"; the cards are built from this when the screen opens and are never saved.
 */
export type ChronicleCardId =
  | 'bargain'
  | 'flop'
  | 'late_hero'
  | 'big_game'
  | 'rival'
  | 'ex_player'
  | 'homegrown'
  | 'one_club'
  | 'uncrowned'
  | 'classic'
  | 'nightmare'
  | 'small_miracle';

/** One match, our goals first */
export interface ChronicleMatchFact {
  c: MatchCompetitionType;
  /** round, or the phone-book name of a cup / Champions League stage ('FA컵 8강') */
  r: number;
  stage?: string;
  opp: string;
  oppId: string;
  color?: string;
  gf: number;
  ga: number;
  home?: boolean;
  /** our deciding or best man */
  hero?: string;
  /** minute of the deciding goal, from 85' on */
  late?: number;
  /** the biggest lead / deficit we had */
  led?: number;
  trailed?: number;
  /** a shoot-out decided it: our kicks and theirs */
  pf?: number;
  pa?: number;
  final?: true;
  /** goals of `hero`, from two on */
  hg?: number;
  /** half-time score, our goals first (only when the leader changed after it) */
  ht?: [number, number];
  /** the next match of that season */
  next?: { opp: string; gf: number; ga: number };
}

export interface ChronicleRivalFact {
  id: string;
  name: string;
  color?: string;
  color2?: string;
  manager?: string;
  stage: RivalryStage;
  /** whole run up to the end of this season */
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  duels?: number;
  ko?: { w: number; l: number };
  moments?: RivalryMoment[];
  /** this season alone: won, drawn, lost */
  now?: [number, number, number];
}

export interface ChronicleExFact {
  id: string;
  name: string;
  club: string;
  color?: string;
  via: AlumniExit;
  feeM?: number;
  /** season he left, and his line for us */
  left: number;
  /** he left while that season was running, not in the summer before it */
  mid?: true;
  apps: number;
  goals: number;
  homegrown?: true;
  /** a meeting of his with us may be missing below: no text counts them or says never */
  open?: true;
  /** against us, whole run up to the end of this season */
  vsP: number;
  vsG: number;
  vsA: number;
  /** the match of this season in which he hurt us most (`g` of their goals were his) */
  hit?: { c: MatchCompetitionType; r: number; stage?: string; gf: number; ga: number; g: number; away?: true };
}

export interface ChronicleSigningFact {
  id: string;
  name: string;
  kind: 'buy' | 'free';
  feeM?: number;
  from?: string;
  ovr: number;
  /** round of the season he came in (0: summer) */
  r: number;
}

/** The match a late goal decided: minute, opponent, our goals first */
export interface ChronicleLateFact {
  c: MatchCompetitionType;
  r: number;
  stage?: string;
  m: number;
  opp: string;
  gf: number;
  ga: number;
  /** played on their ground */
  away?: true;
}

export interface SeasonChronicleFacts {
  leagueId?: LeagueId;
  best?: ChronicleMatchFact;
  worst?: ChronicleMatchFact;
  /** top three by weight */
  rivals?: ChronicleRivalFact[];
  exes?: ChronicleExFact[];
  signings?: ChronicleSigningFact[];
  /** goals at 85' or later that won or saved the match, by player (only when every goal of the season is known) */
  late?: Array<{ id: string; name: string; won: number; saved: number; top?: ChronicleLateFact }>;
  /** goals against the top four, title rivals and in knockout matches, by player */
  big?: Array<{ id: string; name: string; goals: number; ko?: number; fin?: number; vs?: [string, number] }>;
  money?: { spentM: number; soldM: number };
  boardTarget?: number;
}

/** What the picture of a card must agree with; every field is a fact of the record */
export interface ChronicleSceneFacts {
  /** the match of the card was played on their ground (nightmare, late_hero, classic, ex_player) */
  away?: true;
  /** a final: neither side's ground */
  neutral?: true;
  /** late_hero: the minute on the stadium clock */
  minute?: number;
  /** big_game: he scored in a final we won; small_miracle: that season brought a trophy; one_club: the run did */
  won?: true;
  /** flop: he did play (20 matches or more), so his boots are worn */
  worn?: true;
  /** the real score of the match of the card, our goals first: '3 - 1' */
  score?: string;
  /** big_game: he scored in a final */
  final?: true;
  /** bargain: no fee was paid */
  free?: true;
  /** bargain: worth his price, but the price was no small one */
  dear?: true;
  /** flop: he was sold or released before the end */
  gone?: true;
  /** flop: he sat out most of the matches he was here for */
  bench?: true;
  /** late_hero: the goal of the card saved a draw */
  level?: true;
  /** rival: who has won more of the meetings; missing when nobody has */
  edge?: 'ours' | 'theirs';
  /** ex_player: he has scored against us; `silent`: he met us and never did */
  scored?: true;
  silent?: true;
  /** one_club: not one match missed; `changed`: hardly anybody else stayed for all three seasons */
  everpresent?: true;
  changed?: true;
  /** uncrowned: a final was lost while he was here; `near`: that, or second in the league; `bare`: no trophy in the whole run */
  runnerUp?: true;
  near?: true;
  bare?: true;
  /** classic: we came from behind; nightmare: we had been ahead */
  turned?: true;
  shootout?: true;
  /** classic, nightmare: four goals between the teams or more (three in a defeat) */
  rout?: true;
  /** small_miracle: no fee was paid that season; `beaten`: champions, or three places and more above the board's target */
  thrift?: true;
  beaten?: true;
}

/** A person a card is about; the picture draws the real look when it is known */
export interface ChroniclePerson {
  id?: string;
  name: string;
  /** he wears the other club's shirt in the picture */
  away?: true;
}

export interface ChronicleCard {
  id: ChronicleCardId;
  /** '최고의 가성비 영입' */
  label: string;
  /** the name or the club the card is about */
  headline: string;
  /** two or three sentences, facts only */
  body: string;
  /** the evidence: '이적료 €12M' · '28경기 11골' (2 to 4) */
  chips: Array<{ label: string; value: string }>;
  person?: ChroniclePerson;
  /** the other club in the story */
  rival?: { name: string; primary?: string; secondary?: string; manager?: string };
  scene?: ChronicleSceneFacts;
}

/** Props of the vignette: everything it needs, nothing it has to look up in the save */
export interface ChronicleVignetteProps {
  id: ChronicleCardId;
  clubPrimary: string;
  clubSecondary: string;
  rivalPrimary?: string;
  rivalSecondary?: string;
  rivalManager?: string;
  scene?: ChronicleSceneFacts;
}
