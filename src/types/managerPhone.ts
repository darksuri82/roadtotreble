import type { MatchCompetition } from './managerMoment';
import type { RivalStance } from './rivalry';
import type { StoryQuote } from './storyContext';

/**
 * v12.91 the manager's phone.
 * The last three write since v13.1.0 (an unknown channel from a newer save falls back to 'staff').
 */
export type PhoneChannelId =
  | 'board'
  | 'sponsor'
  | 'agent'
  | 'club'
  | 'staff'
  | 'captain'
  | 'player'
  | 'media_office'
  | 'rival_manager'
  | 'former_player'
  | 'press';

export type PhoneMood = 'neutral' | 'hopeful' | 'pleased' | 'troubled' | 'stern' | 'angry';

export type ManagerInboxStatus = 'open' | 'answered' | 'expired' | 'info';

export interface ManagerInboxOutcome {
  label: string;
  delta: number;
  /** what to show for a morale that did not move */
  note?: string;
  /** why it moved less than the card said */
  limit?: string;
}

/** One text on the phone. A question keeps its template id and names; the choices are rebuilt when it is opened. */
export interface ManagerInboxItem {
  id: string;
  seasonNumber: number;
  round: number;
  competition: MatchCompetition;
  /** v12.91 the Champions League stage it was sent in ("UCL 8강"); the round there is only an internal step */
  roundLabel?: string;
  /** user matches played when it arrived; an open question lapses a few matches later */
  matchIndex: number;
  channel: PhoneChannelId;
  senderName: string;
  /** who wrote it when the text is not about him: the captain's player id or the hired coach's id (missing in older saves) */
  senderId?: string;
  status: ManagerInboxStatus;
  unread?: boolean;
  mood?: PhoneMood;
  /** question */
  templateId?: string;
  /** which wording of the template was sent (none: the default text) */
  variantId?: string;
  playerId?: string;
  playerName?: string;
  opponentName?: string;
  rank?: number;
  streak?: number;
  /** plain text (follow-ups) */
  text?: string;
  /** after an answer */
  chosenLabel?: string;
  chosenQuote?: string;
  reactionText?: string;
  outcomes?: ManagerInboxOutcome[];
  /** settlement and tickets together */
  cashDeltaM?: number;
  /** the ticket part of cashDeltaM */
  ticketDeltaM?: number;
  /** v13.1.0 what an answer to a reporter did to the club's reputation (tier careers) */
  reputationDelta?: number;
  /** v13.1.0 what a scripted text names, frozen when it was sent (a score, a season, how many goals) */
  facts?: Record<string, string | number>;
  /** v13.1.0 the club it is about: the rival manager's own, an old pupil's new one, a reporter's next opponent */
  clubId?: string;
}

/** v13.1.0 an answer on its way to the papers; `StoryQuote` is what the texts read */
export interface PhoneNewsCue {
  /** the item id of the phone message */
  id: string;
  season: number;
  competition: MatchCompetition;
  round: number;
  channel: StoryQuote['channel'];
  stance: StoryQuote['stance'];
  quote: string;
  who: string;
  /** the rival's or the old pupil's club */
  clubId?: string;
  clubName?: string;
  playerId?: string;
  topic?: StoryQuote['topic'];
  /** he answered with a joke */
  light?: true;
}

/** v13.1.0 what our manager told a rival before their match; settled by that match */
export interface PhonePledge {
  clubId: string;
  stance: RivalStance;
  season: number;
  /** given to a reporter, in these words */
  press?: string;
  /** set once the match has been played: the report of that match still quotes it */
  settled?: { competition: MatchCompetition; round: number };
}

export interface ManagerInboxState {
  items: ManagerInboxItem[];
  /** last serial used in an item id */
  serial: number;
  /** matches since the last question arrived */
  matchesSinceQuestion: number;
  /** user matches played so far (how long an open question still waits) */
  matchIndex?: number;
  /** v13.1.0 texts of rivals, old pupils and reporters: this season's count and the match of the last one */
  storyCount?: Partial<Record<'rival_manager' | 'former_player' | 'press', number>>;
  lastStoryAt?: number;
  /** what was already told, over the whole run (script id, plus the club or player it was about) */
  toldStories?: string[];
  pledge?: PhonePledge;
  /** how the last talk with an old pupil ended (player id) */
  exMoods?: Record<string, 'warm' | 'edgy'>;
}
