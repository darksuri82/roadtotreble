import { ALL_MANAGER_EVENTS, assembleManagerEvent } from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import type { ClubBusinessEvent, ClubBusinessEventKind } from '../types/clubBusiness';
import type {
  ActiveManagerEvent,
  ManagerEventResolution,
  ManagerEventTemplate,
  PlayerConditionMap,
} from '../types/condition';
import type { MatchCompetition } from '../types/managerMoment';
import type {
  ManagerInboxItem,
  ManagerInboxState,
  PhoneChannelId,
  PhoneMood,
} from '../types/managerPhone';
import type { Player } from '../types/player';
import { pickSeededIndex } from '../utils/uiRandom';

/** Newest texts kept in the save. */
export const INBOX_LIMIT = 24;
/** An unanswered question lapses after this many matches. */
export const INBOX_ANSWER_WINDOW = 4;
/** How much of the thread follows the club into the next season. */
export const INBOX_CARRY_LIMIT = 16;

export function createInboxState(): ManagerInboxState {
  // the first question may come from the third match on
  return { items: [], serial: 0, matchesSinceQuestion: 2 };
}

/** Saves from a newer or a broken version fall back to an empty phone instead of breaking the load. */
export function sanitizeInboxState(raw: unknown): ManagerInboxState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<ManagerInboxState>;
  if (!Array.isArray(r.items)) return undefined;
  const items = r.items.filter(
    (it): it is ManagerInboxItem =>
      Boolean(it) && typeof it === 'object' && typeof it.id === 'string' && typeof it.senderName === 'string',
  );
  return {
    items: items.slice(0, INBOX_LIMIT),
    serial: Number.isFinite(r.serial) ? Number(r.serial) : items.length,
    matchesSinceQuestion: Number.isFinite(r.matchesSinceQuestion) ? Number(r.matchesSinceQuestion) : 0,
    ...(Number.isFinite(r.matchIndex) ? { matchIndex: Number(r.matchIndex) } : {}),
  };
}

const TEMPLATE_BY_ID = new Map<string, ManagerEventTemplate>(
  [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS].map((t) => [t.id, t]),
);

export function getInboxTemplate(item: Pick<ManagerInboxItem, 'templateId'>): ManagerEventTemplate | undefined {
  return item.templateId ? TEMPLATE_BY_ID.get(item.templateId) : undefined;
}

function channelOf(template: ManagerEventTemplate): { channel: PhoneChannelId; name: string } {
  if (template.category === 'commercial') return { channel: 'club', name: '사업팀' };
  if (template.category === 'press_conference') return { channel: 'media_office', name: '홍보팀' };
  if (template.targetScope === 'player') return { channel: 'player', name: '' };
  return template.targetScope === 'position_group'
    ? { channel: 'staff', name: '수석코치' }
    : { channel: 'captain', name: '주장' };
}

const HEAVY_TRIGGERS = new Set(['lose_streak', 'heavy_loss', 'conceded_many', 'player_poor_rating']);
const GOOD_TRIGGERS = new Set([
  'big_win',
  'comeback_win',
  'win_streak',
  'unbeaten_run',
  'clean_sheet_streak',
  'player_mom_or_hattrick',
]);

export function moodOfTemplate(template: ManagerEventTemplate): PhoneMood {
  if (template.trigger === 'player_bench_unhappy') return 'angry';
  if (HEAVY_TRIGGERS.has(template.trigger)) return 'troubled';
  if (GOOD_TRIGGERS.has(template.trigger)) return 'pleased';
  if (template.category === 'commercial') return 'hopeful';
  return 'neutral';
}

function push(state: ManagerInboxState, item: Omit<ManagerInboxItem, 'id'>): ManagerInboxState {
  const serial = state.serial + 1;
  return {
    ...state,
    serial,
    items: [{ ...item, id: `msg-${item.seasonNumber}-${serial}` }, ...state.items].slice(0, INBOX_LIMIT),
  };
}

export function addInboxQuestion(
  state: ManagerInboxState,
  params: {
    template: ManagerEventTemplate;
    target?: Player;
    streak: number;
    opponentName: string;
    rank: number;
    captainName: string | null;
    seasonNumber: number;
    round: number;
    competition: MatchCompetition;
    matchIndex: number;
  },
): ManagerInboxState {
  const { template, target } = params;
  const from = channelOf(template);
  const senderName =
    from.channel === 'player' ? (target?.name ?? '선수단') : from.channel === 'captain' ? (params.captainName ?? '주장') : from.name;
  const next = push(state, {
    seasonNumber: params.seasonNumber,
    round: params.round,
    competition: params.competition,
    matchIndex: params.matchIndex,
    channel: from.channel,
    senderName,
    status: 'open',
    unread: true,
    mood: moodOfTemplate(template),
    templateId: template.id,
    ...(target ? { playerId: target.id, playerName: target.name } : {}),
    opponentName: params.opponentName,
    rank: params.rank,
    streak: params.streak,
  });
  return { ...next, matchesSinceQuestion: 0 };
}

/** One match later: open questions get closer to lapsing. */
export function tickInbox(state: ManagerInboxState, matchIndex: number): ManagerInboxState {
  let changed = false;
  const items = state.items.map((it) => {
    if (it.status !== 'open' || matchIndex - it.matchIndex < INBOX_ANSWER_WINDOW) return it;
    changed = true;
    const { unread: _unread, ...rest } = it;
    void _unread;
    return { ...rest, status: 'expired' as const };
  });
  return {
    ...state,
    items: changed ? items : state.items,
    matchesSinceQuestion: state.matchesSinceQuestion + 1,
    matchIndex,
  };
}

export function matchesLeftToAnswer(item: ManagerInboxItem, matchIndex: number): number {
  return Math.max(0, INBOX_ANSWER_WINDOW - (matchIndex - item.matchIndex));
}

/** Rebuilds the question and its choices from the template. Null when the player has left or the text is gone. */
export function rebuildInboxEvent(
  item: ManagerInboxItem,
  squad: {
    starters: (Player | null)[];
    bench: (Player | null)[];
    conditionMap: PlayerConditionMap;
    teamName: string;
    managerName: string;
  },
): ActiveManagerEvent | null {
  const template = getInboxTemplate(item);
  if (!template) return null;
  const target = item.playerId
    ? [...squad.starters, ...squad.bench].find((p) => p?.id === item.playerId)
    : undefined;
  if (template.targetScope === 'player' && !target) return null;
  return assembleManagerEvent({
    template,
    targetPlayer: target ?? undefined,
    streak: item.streak ?? 2,
    starters: squad.starters,
    bench: squad.bench,
    conditionMap: squad.conditionMap,
    teamName: squad.teamName,
    managerName: squad.managerName,
    nextOpponentName: item.opponentName,
    userRank: item.rank ?? 1,
  });
}

export function recordInboxAnswer(
  state: ManagerInboxState,
  itemId: string,
  resolution: ManagerEventResolution,
): ManagerInboxState {
  return {
    ...state,
    items: state.items.map((it) =>
      it.id === itemId
        ? {
            ...it,
            status: 'answered' as const,
            unread: undefined,
            mood: resolution.riskSucceeded ? ('pleased' as const) : ('troubled' as const),
            chosenLabel: resolution.chosenLabel,
            chosenQuote: resolution.chosenQuote,
            reactionText: resolution.reactionText,
            outcomes: resolution.outcomes.map((o) => ({ label: o.label, delta: o.delta })),
            ...((resolution.deferredCashDeltaM ?? 0) + (resolution.ticketRevenueDeltaM ?? 0) !== 0
              ? { cashDeltaM: (resolution.deferredCashDeltaM ?? 0) + (resolution.ticketRevenueDeltaM ?? 0) }
              : {}),
          }
        : it,
    ),
  };
}

// ── Follow-up after a face-to-face scene ────────────────────────────────────

const FOLLOW_UPS = {
  captain: {
    good: [
      '회복조까지 남아서 한참 떠들다 갔습니다. 분위기 괜찮습니다.',
      '방금 단체방에 다음 경기 영상 올라왔습니다. 시키지도 않았는데요.',
      '내일 훈련 30분 먼저 나오기로 했습니다. 다들 그러자네요.',
    ],
    bad: [
      '몇 명은 말없이 먼저 들어갔습니다. 내일 제가 따로 얘기해 보겠습니다.',
      '솔직히 라커룸이 좀 조용합니다. 하루만 지켜봐 주세요.',
      '벤치 쪽에서 불만이 조금 나옵니다. 심각한 건 아닙니다.',
    ],
  },
  coach: {
    good: [
      '오후 훈련 강도 데이터가 이번 주 최고입니다. 오늘 얘기가 먹힌 것 같습니다.',
      '세트피스 연습까지 자청해서 더 했습니다. 내일은 회복 위주로 가겠습니다.',
    ],
    bad: [
      '오후 훈련 집중도가 떨어집니다. 내일은 짧게 끊어 가시죠.',
      '훈련 기록이 평소보다 낮습니다. 전술 미팅은 하루 미루는 게 낫겠습니다.',
    ],
  },
  player: {
    good: ['아까 해주신 말씀 잘 들었습니다. 경기장에서 보여드리겠습니다.', '집에 와서도 계속 생각났습니다. 준비하고 있겠습니다.'],
    bad: ['조금 서운했습니다. 그래도 훈련은 빠지지 않겠습니다.', '제 생각은 좀 다릅니다. 다음에 다시 말씀드릴게요.'],
  },
} as const;

export function addMomentFollowUp(
  state: ManagerInboxState,
  params: {
    event: ActiveManagerEvent;
    resolution: ManagerEventResolution;
    captainName: string | null;
    seasonNumber: number;
    round: number;
    competition: MatchCompetition;
    matchIndex: number;
  },
): ManagerInboxState {
  const { event, resolution, captainName } = params;
  if (event.category === 'commercial') return state;
  const moved = resolution.outcomes.reduce((sum, o) => sum + o.delta, 0);
  const good = resolution.riskSucceeded && moved >= 0;
  const who =
    event.targetScope === 'player' && event.targetPlayerName
      ? ('player' as const)
      : event.targetScope === 'position_group'
        ? ('coach' as const)
        : ('captain' as const);
  const lines = FOLLOW_UPS[who][good ? 'good' : 'bad'];
  const text = lines[pickSeededIndex(lines.length, `${event.templateId}|${resolution.chosenLabel}|${params.matchIndex}`)];
  return push(state, {
    seasonNumber: params.seasonNumber,
    round: params.round,
    competition: params.competition,
    matchIndex: params.matchIndex,
    channel: who === 'player' ? 'player' : who === 'coach' ? 'staff' : 'captain',
    senderName: who === 'player' ? (event.targetPlayerName ?? '선수단') : who === 'coach' ? '수석코치' : (captainName ?? '주장'),
    status: 'info',
    unread: true,
    mood: good ? 'pleased' : 'troubled',
    ...(who === 'player' && event.targetPlayerId
      ? { playerId: event.targetPlayerId, playerName: event.targetPlayerName }
      : {}),
    text,
  });
}

/** The phone moves into the next season with the club: recent texts stay, open questions are closed. */
export function carryInboxToNewSeason(state: ManagerInboxState | undefined): ManagerInboxState | undefined {
  if (!state) return undefined;
  return {
    items: state.items
      .slice(0, INBOX_CARRY_LIMIT)
      .map((it) => (it.status === 'open' ? { ...it, status: 'expired' as const, unread: undefined } : it)),
    serial: state.serial,
    matchesSinceQuestion: 2,
  };
}

export function markInboxRead(state: ManagerInboxState, ids: readonly string[]): ManagerInboxState {
  const wanted = new Set(ids);
  if (!state.items.some((it) => it.unread && wanted.has(it.id))) return state;
  return {
    ...state,
    items: state.items.map((it) => (it.unread && wanted.has(it.id) ? { ...it, unread: undefined } : it)),
  };
}

// ── One list out of the club desk and the texts ─────────────────────────────

const CHANNEL_BY_EVENT: Record<ClubBusinessEventKind, PhoneChannelId> = {
  sponsor_offer: 'sponsor',
  sponsor_signed: 'sponsor',
  sponsor_walked: 'sponsor',
  sponsor_goal_met: 'sponsor',
  sponsor_goal_missed: 'sponsor',
  sponsor_completed: 'sponsor',
  board_review: 'board',
  agent_counter: 'agent',
  buyer_counter: 'club',
  talks_collapsed: 'agent',
  youth_offer: 'club',
  youth_sold: 'club',
  friendly_played: 'staff',
  youth_scouted: 'staff',
  youth_signed: 'staff',
  debt_repaid: 'staff',
  actions_refreshed: 'staff',
};

function moodOfBusinessEvent(e: ClubBusinessEvent): PhoneMood {
  switch (e.kind) {
    case 'sponsor_offer':
    case 'youth_offer':
      return 'hopeful';
    case 'sponsor_walked':
    case 'talks_collapsed':
      return 'angry';
    case 'sponsor_goal_missed':
      return 'stern';
    case 'agent_counter':
    case 'buyer_counter':
      return e.tone === 'negative' ? 'stern' : 'hopeful';
    case 'board_review':
      return e.tone === 'positive' ? 'pleased' : 'stern';
    default:
      return e.tone === 'positive' ? 'pleased' : e.tone === 'negative' ? 'troubled' : 'neutral';
  }
}

export interface PhoneMessage {
  id: string;
  source: 'desk' | 'inbox';
  channel: PhoneChannelId;
  threadKey: string;
  senderName: string;
  seasonNumber: number;
  round: number;
  competition: MatchCompetition;
  unread: boolean;
  mood: PhoneMood;
  title?: string;
  body?: string;
  cashDeltaM: number;
  playerId?: string;
  desk?: ClubBusinessEvent;
  item?: ManagerInboxItem;
}

export interface PhoneThread {
  key: string;
  channel: PhoneChannelId;
  senderName: string;
  playerId?: string;
  mood: PhoneMood;
  unread: number;
  /** newest first */
  messages: PhoneMessage[];
}

function deskMessage(e: ClubBusinessEvent): PhoneMessage {
  // a collapsed sale is the buying club's text, a collapsed renewal is the agent's
  const channel = e.kind === 'talks_collapsed' && e.refs?.clubId ? 'club' : (CHANNEL_BY_EVENT[e.kind] ?? 'staff');
  const subject =
    channel === 'sponsor' ? e.refs?.sponsorId : channel === 'agent' ? e.refs?.playerId : channel === 'club' ? e.refs?.clubId : undefined;
  return {
    id: e.id,
    source: 'desk',
    channel,
    threadKey: `${channel}:${subject ?? e.sender}`,
    senderName: e.sender,
    seasonNumber: e.seasonNumber,
    round: e.round,
    competition: 'league',
    unread: e.unread === true,
    mood: moodOfBusinessEvent(e),
    title: e.title,
    body: e.body,
    cashDeltaM: e.cashDeltaM,
    ...(e.refs?.playerId ? { playerId: e.refs.playerId } : {}),
    desk: e,
  };
}

function inboxMessage(it: ManagerInboxItem): PhoneMessage {
  return {
    id: it.id,
    source: 'inbox',
    channel: it.channel,
    threadKey: `${it.channel}:${it.playerId && it.channel === 'player' ? it.playerId : it.senderName}`,
    senderName: it.senderName,
    seasonNumber: it.seasonNumber,
    round: it.round,
    competition: it.competition,
    unread: it.unread === true,
    mood: it.mood ?? 'neutral',
    cashDeltaM: it.cashDeltaM ?? 0,
    ...(it.playerId ? { playerId: it.playerId } : {}),
    ...(it.text ? { body: it.text } : {}),
    item: it,
  };
}

/** Both sources in one list, newest first (a season's rounds only go up, and each source is already in order). */
export function buildPhoneMessages(
  desk: readonly ClubBusinessEvent[] | undefined,
  inbox: ManagerInboxState | undefined,
): PhoneMessage[] {
  const a = (desk ?? []).map(deskMessage);
  const b = (inbox?.items ?? []).map(inboxMessage);
  const out: PhoneMessage[] = [];
  const when = (m: PhoneMessage) => m.seasonNumber * 1000 + m.round;
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (j >= b.length || (i < a.length && when(a[i]) >= when(b[j]))) out.push(a[i++]);
    else out.push(b[j++]);
  }
  return out;
}

export function buildPhoneThreads(messages: readonly PhoneMessage[]): PhoneThread[] {
  const byKey = new Map<string, PhoneThread>();
  for (const m of messages) {
    const t = byKey.get(m.threadKey);
    if (t) {
      t.messages.push(m);
      if (m.unread) t.unread += 1;
    } else {
      byKey.set(m.threadKey, {
        key: m.threadKey,
        channel: m.channel,
        senderName: m.senderName,
        ...(m.playerId ? { playerId: m.playerId } : {}),
        mood: m.mood,
        unread: m.unread ? 1 : 0,
        messages: [m],
      });
    }
  }
  return [...byKey.values()];
}

export function countUnreadMessages(
  desk: readonly ClubBusinessEvent[] | undefined,
  inbox: ManagerInboxState | undefined,
): number {
  return (
    (desk ?? []).filter((e) => e.unread === true).length + (inbox?.items ?? []).filter((it) => it.unread === true).length
  );
}
