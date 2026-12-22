import type { MatchCompetition } from './managerMoment';

/**
 * v12.91 the manager's phone.
 * Channels the game writes to today come first; the last three only reserve their place
 * (nothing sends to them yet, and an unknown channel from a newer save falls back to 'staff').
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
}

export interface ManagerInboxState {
  items: ManagerInboxItem[];
  /** last serial used in an item id */
  serial: number;
  /** matches since the last question arrived */
  matchesSinceQuestion: number;
  /** user matches played so far (how long an open question still waits) */
  matchIndex?: number;
}
