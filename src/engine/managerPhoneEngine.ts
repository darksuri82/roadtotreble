import {
  ALL_MANAGER_EVENTS,
  applyManagerEventVariant,
  assembleManagerEvent,
  interpolateEventText,
  isRightBeforeKickoff,
  resolveManagerEventSceneId,
} from '../data/managerEvents';
import { COMMERCIAL_MANAGER_EVENTS } from '../data/managerEventsCommercial';
import { mentionsNextOpponent } from '../data/managerEventGuards';
import { PHONE_SCRIPT_CHANNEL, PHONE_SCRIPT_TEMPLATES } from '../data/phoneScripts';
import type { ClubBusinessEvent, ClubBusinessEventKind } from '../types/clubBusiness';
import type {
  ActiveManagerEvent,
  ManagerEventResolution,
  ManagerEventSceneId,
  ManagerEventTemplate,
  ManagerEventTriggerType,
  PlayerConditionMap,
} from '../types/condition';
import type { MatchCompetition } from '../types/managerMoment';
import type {
  ManagerInboxItem,
  ManagerInboxState,
  PhoneChannelId,
  PhoneMood,
} from '../types/managerPhone';
import type { StaffCoachId } from '../types/game';
import type { Player } from '../types/player';
import { pickSeededIndex } from '../utils/uiRandom';
import { getPlayerCondition, isPlayerRecoveringRust } from './conditionEngine';
import { getStaffCoachById } from './staffCoachEngine';

/** Newest texts kept in the save (24 until v13.1.0: rivals, old pupils and reporters write too). */
export const INBOX_LIMIT = 32;
/** An unanswered question lapses after this many matches, unless it is about the last or the next one. */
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
  const now = Number.isFinite(r.matchIndex) ? Number(r.matchIndex) : null;
  const count = (channel: 'rival_manager' | 'former_player' | 'press') => {
    const value = Number(r.storyCount?.[channel]);
    return Number.isFinite(value) && value > 0 ? { [channel]: Math.floor(value) } : {};
  };
  const pledge = r.pledge;
  return {
    // questions about a match played long ago were still open in older saves
    items: items.slice(0, INBOX_LIMIT).map((it) => (now !== null && hasLapsed(it, now) ? expire(it) : it)),
    serial: Number.isFinite(r.serial) ? Number(r.serial) : items.length,
    matchesSinceQuestion: Number.isFinite(r.matchesSinceQuestion) ? Number(r.matchesSinceQuestion) : 0,
    ...(Number.isFinite(r.matchIndex) ? { matchIndex: Number(r.matchIndex) } : {}),
    ...(r.storyCount && typeof r.storyCount === 'object'
      ? { storyCount: { ...count('rival_manager'), ...count('former_player'), ...count('press') } }
      : {}),
    ...(Number.isFinite(r.lastStoryAt) ? { lastStoryAt: Number(r.lastStoryAt) } : {}),
    ...(Array.isArray(r.toldStories) ? { toldStories: r.toldStories.filter((s) => typeof s === 'string') } : {}),
    ...(pledge && typeof pledge === 'object' && typeof pledge.clubId === 'string' && Number.isFinite(pledge.season)
      && ['calm', 'bold', 'silent'].includes(pledge.stance)
      ? { pledge }
      : {}),
    ...(r.exMoods && typeof r.exMoods === 'object'
      ? {
          exMoods: Object.fromEntries(
            Object.entries(r.exMoods).filter(([, mood]) => mood === 'warm' || mood === 'edgy'),
          ),
        }
      : {}),
  };
}

const TEMPLATE_BY_ID = new Map<string, ManagerEventTemplate>(
  // the scripts live only here: they never enter the pools the regular questions are drawn from
  [...ALL_MANAGER_EVENTS, ...COMMERCIAL_MANAGER_EVENTS, ...PHONE_SCRIPT_TEMPLATES].map((t) => [t.id, t]),
);

export function getInboxTemplate(item: Pick<ManagerInboxItem, 'templateId'>): ManagerEventTemplate | undefined {
  return item.templateId ? TEMPLATE_BY_ID.get(item.templateId) : undefined;
}

/** Who can write for the team: the armband as it was that day, and the coach the club had hired by then. */
interface TeamWriters {
  captainName: string | null;
  captainId?: string | null;
  coachId?: StaffCoachId | null;
}

type InboxSender = { channel: PhoneChannelId; name: string; id?: string };

function captainSender(from: TeamWriters): InboxSender {
  return { channel: 'captain', name: from.captainName ?? '주장', ...(from.captainId ? { id: from.captainId } : {}) };
}

/** The hired coach under his or her own name. Until the club has one, the coaching staff writes together. */
function coachSender(coachId: string | null | undefined): InboxSender {
  const coach = getStaffCoachById(coachId as StaffCoachId | null | undefined);
  return coach ? { channel: 'staff', name: `${coach.name} 수석코치`, id: coach.id } : { channel: 'staff', name: '코치진' };
}

/** Whoever says the words sends the text: a player his own, the captain for the team, the coach for a line. */
function senderOf(template: ManagerEventTemplate, playerName: string | undefined, from: TeamWriters): InboxSender {
  if (template.category === 'commercial') return { channel: 'club', name: '사업팀' };
  if (template.category === 'press_conference') return { channel: 'media_office', name: '홍보팀' };
  if (template.targetScope === 'player') return { channel: 'player', name: playerName ?? '선수' };
  return template.targetScope === 'team' ? captainSender(from) : coachSender(from.coachId);
}

/** Subjects that belong to one match: the result just played or the opponent coming up. */
const ONE_MATCH_TRIGGERS: ReadonlySet<ManagerEventTriggerType> = new Set([
  'big_match',
  'cup_or_ucl',
  'title_race',
  'player_big_game_ace',
  'lose_streak',
  'heavy_loss',
  'conceded_many',
  'xg_underperform',
  'big_win',
  'comeback_win',
  'win_streak',
  'unbeaten_run',
  'clean_sheet_streak',
  'player_mom_or_hattrick',
  'player_poor_rating',
  'player_goal_drought',
]);
/** Words that only hold on the day they are written: the result, the weather, a meeting still going on. */
const ABOUT_ONE_DAY = /오늘|어제|방금|아까|지금|아침부터|분째|시간째|비가|물에|다녀오는 길|다음 경기|이번 경기|이런 경기/;

const ANSWER_WINDOW_BY_ID = new Map<string, number>(
  [...TEMPLATE_BY_ID.values()].map((t) => [
    t.id,
    // a rival, an old pupil or a reporter writes about one match too
    ONE_MATCH_TRIGGERS.has(t.trigger) || ABOUT_ONE_DAY.test(t.prompt) || mentionsNextOpponent(t) || PHONE_SCRIPT_CHANNEL.has(t.id)
      ? 1
      : INBOX_ANSWER_WINDOW,
  ]),
);

function answerWindowOf(item: Pick<ManagerInboxItem, 'templateId'>): number {
  return (item.templateId ? ANSWER_WINDOW_BY_ID.get(item.templateId) : undefined) ?? INBOX_ANSWER_WINDOW;
}

function hasLapsed(item: ManagerInboxItem, matchIndex: number): boolean {
  return item.status === 'open' && matchIndex - item.matchIndex >= answerWindowOf(item);
}

function expire(item: ManagerInboxItem): ManagerInboxItem {
  const { unread: _unread, ...rest } = item;
  void _unread;
  return { ...rest, status: 'expired' };
}

/** The matter settled itself: the benched player started, the injured one is fit again. */
function isMatterClosed(item: ManagerInboxItem, conditions: PlayerConditionMap | undefined): boolean {
  if (item.status !== 'open' || !item.playerId || !conditions) return false;
  const trigger = getInboxTemplate(item)?.trigger;
  const condition = getPlayerCondition(conditions, item.playerId);
  if (trigger === 'player_bench_unhappy') return condition.consecutiveBenchMatches === 0;
  if (trigger === 'player_returning_injury') return !isPlayerRecoveringRust(condition);
  return false;
}

/** A text carries words only: no stage directions in brackets, no quotation marks around the whole line. */
export function toPhoneText(text: string): string {
  const spoken = text.replace(/^\s*\([^)]*\)\s*/, '').trim();
  const inner = /^"([^"]*)"$/.exec(spoken);
  return inner ? inner[1].trim() : spoken;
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
  if (template.trigger === 'player_bench_unhappy') return 'troubled';
  if (HEAVY_TRIGGERS.has(template.trigger)) return 'troubled';
  if (GOOD_TRIGGERS.has(template.trigger)) return 'pleased';
  if (template.category === 'commercial') return 'hopeful';
  return 'neutral';
}

export function pushInboxItem(state: ManagerInboxState, item: Omit<ManagerInboxItem, 'id'>): ManagerInboxState {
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
    variantId?: string;
    target?: Player;
    streak: number;
    opponentName: string;
    rank: number;
    captainName: string | null;
    captainId?: string | null;
    coachId?: StaffCoachId | null;
    seasonNumber: number;
    round: number;
    competition: MatchCompetition;
    roundLabel?: string;
    matchIndex: number;
  },
): ManagerInboxState {
  const { template, target } = params;
  const from = senderOf(template, target?.name, params);
  const next = pushInboxItem(state, {
    seasonNumber: params.seasonNumber,
    round: params.round,
    competition: params.competition,
    ...(params.roundLabel ? { roundLabel: params.roundLabel } : {}),
    matchIndex: params.matchIndex,
    channel: from.channel,
    senderName: from.name,
    ...(from.id ? { senderId: from.id } : {}),
    status: 'open',
    unread: true,
    mood: moodOfTemplate(template),
    templateId: template.id,
    ...(params.variantId ? { variantId: params.variantId } : {}),
    ...(target ? { playerId: target.id, playerName: target.name } : {}),
    opponentName: params.opponentName,
    rank: params.rank,
    streak: params.streak,
  });
  return { ...next, matchesSinceQuestion: 0 };
}

/** One match later: open questions get closer to lapsing, and the ones that settled themselves close. */
export function tickInbox(
  state: ManagerInboxState,
  matchIndex: number,
  conditions?: PlayerConditionMap,
): ManagerInboxState {
  let changed = false;
  const items = state.items.map((it) => {
    if (!hasLapsed(it, matchIndex) && !isMatterClosed(it, conditions)) return it;
    changed = true;
    return expire(it);
  });
  return {
    ...state,
    items: changed ? items : state.items,
    matchesSinceQuestion: state.matchesSinceQuestion + 1,
    matchIndex,
  };
}

export function matchesLeftToAnswer(item: ManagerInboxItem, matchIndex: number): number {
  return Math.max(0, answerWindowOf(item) - (matchIndex - item.matchIndex));
}

/** The picture a proposal came with. Only the club's business team sends one: it shows what the deal is about. */
export function getInboxAttachmentScene(item: ManagerInboxItem): ManagerEventSceneId | undefined {
  const template = getInboxTemplate(item);
  return template?.category === 'commercial' ? resolveManagerEventSceneId({ template }) : undefined;
}

/** Whom an answer to the coach is for: he asks about a line of the team, and the reply is spoken to them. */
export function getInboxAnswerAudience(item: ManagerInboxItem): string | undefined {
  const template = getInboxTemplate(item);
  if (template?.category !== 'locker_room' || template.targetScope !== 'position_group') return undefined;
  return { FW: '공격수들에게', MF: '미드필더들에게', DF_GK: '수비수들에게' }[template.positionGroup ?? 'FW'];
}

const hasBlank = (text: string): boolean => /\{\w+\}/.test(text);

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
  const event = assembleManagerEvent({
    template,
    variantId: item.variantId,
    targetPlayer: target ?? undefined,
    streak: item.streak ?? 2,
    starters: squad.starters,
    bench: squad.bench,
    conditionMap: squad.conditionMap,
    teamName: squad.teamName,
    managerName: squad.managerName,
    nextOpponentName: item.opponentName,
    userRank: item.rank ?? 1,
    ...(item.facts ? { facts: item.facts } : {}),
  });
  // a script whose facts did not survive the save says nothing rather than "{score}"
  if (PHONE_SCRIPT_CHANNEL.has(template.id) && [event.prompt, ...event.choices.map((c) => c.quote)].some(hasBlank)) return null;
  return {
    ...event,
    prompt: toPhoneText(event.prompt),
    choices: event.choices.map((c) => ({ ...c, quote: toPhoneText(c.quote) })),
  };
}

/** The words of a question for the thread list, also after the player has left. */
export function getInboxPromptText(
  item: ManagerInboxItem,
  names: { teamName: string; managerName: string },
): string {
  const template = getInboxTemplate(item);
  if (!template) return '';
  const words = toPhoneText(
    interpolateEventText(applyManagerEventVariant(template, item.variantId).prompt, {
      ...names,
      opponentName: item.opponentName ?? '다음 상대',
      rank: item.rank ?? 1,
      streak: item.streak ?? 2,
      playerName: item.playerName,
      ...(item.facts ? { facts: item.facts } : {}),
    }),
  );
  return hasBlank(words) && PHONE_SCRIPT_CHANNEL.has(template.id) ? template.title : words;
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
            outcomes: resolution.outcomes.map((o) => ({
              label: o.label,
              delta: o.delta,
              ...(o.delta === 0 ? { note: o.note } : o.limit ? { limit: o.limit } : {}),
            })),
            ...((resolution.deferredCashDeltaM ?? 0) + (resolution.ticketRevenueDeltaM ?? 0) !== 0
              ? { cashDeltaM: (resolution.deferredCashDeltaM ?? 0) + (resolution.ticketRevenueDeltaM ?? 0) }
              : {}),
            ...(resolution.ticketRevenueDeltaM ? { ticketDeltaM: resolution.ticketRevenueDeltaM } : {}),
          }
        : it,
    ),
  };
}

// ── Follow-up after a face-to-face scene ────────────────────────────────────

type FollowUpWriter = 'captain' | 'coach' | 'player';

/** After a talk in the dressing room: they heard the words themselves. */
const DRESSING_ROOM_FOLLOW_UPS: Record<FollowUpWriter, Record<'good' | 'bad', readonly string[]>> = {
  captain: {
    good: [
      '회복조까지 남아서 한참 떠들다 갔습니다. 분위기 괜찮습니다.',
      '애들이 다음 경기 영상을 먼저 틀어 놨습니다. 시키지도 않았는데요.',
      '내일 훈련 30분 먼저 나오기로 했습니다. 다들 그러자네요.',
      '막내가 아까 그 말을 벽에 적어 놨습니다. 그냥 둘까요?',
      '집에 가는 길에 몇 명이 전화했습니다. 다음 경기 얘기만 하네요.',
      '아까 그 말이 벌써 유행어가 됐습니다. 밥 먹을 때도 합니다.',
      '평소 말 없던 친구가 먼저 한마디 했습니다. 다들 그걸로 한참 웃었습니다.',
    ],
    bad: [
      '몇 명은 말없이 먼저 들어갔습니다. 내일 제가 따로 얘기해 보겠습니다.',
      '솔직히 라커룸이 좀 조용합니다. 하루만 지켜봐 주세요.',
      '벤치 쪽에서 불만이 조금 나옵니다. 심각한 건 아닙니다.',
      '아까 그 말에 마음 상한 사람이 있습니다. 누군지는 제가 압니다.',
      '오늘은 다들 일찍 흩어졌습니다. 내일은 좀 나을 겁니다.',
    ],
  },
  coach: {
    good: [
      '훈련 강도가 이번 주 최고였습니다. 그 얘기가 먹힌 것 같습니다.',
      '세트피스 연습까지 자청해서 더 했습니다. 내일은 회복 위주로 가겠습니다.',
      '그 얘기 듣고 자기들끼리 모여서 움직임을 맞춰 보더군요. 저는 구경만 했습니다.',
      '훈련 끝나고도 몇 명이 남았습니다. 불을 못 끄고 있습니다.',
      '오늘은 제가 소리칠 일이 없었습니다. 자기들끼리 먼저 소리치더군요.',
    ],
    bad: [
      '훈련 집중도가 떨어집니다. 내일은 짧게 끊어 가시죠.',
      '훈련 기록이 평소보다 낮습니다. 전술 미팅은 하루 미루는 게 낫겠습니다.',
      '그 얘기 뒤로 말수가 줄었습니다. 내일은 공 가지고 노는 훈련부터 하겠습니다.',
      '몇 명이 저한테 무슨 뜻이냐고 물어봅니다. 제가 풀어서 다시 얘기하겠습니다.',
    ],
  },
  player: {
    good: [
      '아까 해 주신 말씀 잘 들었습니다. 경기장에서 보여 드리겠습니다.',
      '집에 와서도 계속 생각났습니다. 준비하고 있겠습니다.',
      '감사합니다. 오늘은 좀 일찍 자려고요.',
      '말씀 듣고 나니 마음이 편해졌습니다. 내일 훈련 먼저 나가 있겠습니다.',
    ],
    bad: [
      '조금 서운했습니다. 그래도 훈련은 빠지지 않겠습니다.',
      '제 생각은 좀 다릅니다. 다음에 다시 말씀드릴게요.',
      '무슨 말씀인지는 압니다. 오늘은 그냥 쉬겠습니다.',
      '아까는 대답을 못 했습니다. 며칠만 시간을 주세요.',
    ],
  },
};

/** Right before kick-off (tunnel, bus, last words in the dressing room): the match is still ahead, so no training and no home. */
const KICKOFF_FOLLOW_UPS: Record<FollowUpWriter, Record<'good' | 'bad', readonly string[]>> = {
  captain: {
    good: [
      '아까 그 말, 막내가 벌써 따라 하고 다닙니다. 분위기 괜찮습니다.',
      '다들 서로 먼저 나가겠답니다. 걱정 안 하셔도 됩니다.',
      '몸 푸는 걸 보니 다들 가볍습니다. 오늘 해 보겠습니다.',
      '아까보다 훨씬 시끄러워졌습니다. 평소대로입니다.',
      '신발 끈 묶으면서 아까 그 말을 중얼거리는 애도 있습니다. 나가겠습니다.',
    ],
    bad: [
      '아직 좀 조용합니다. 경기장에서는 제가 더 떠들겠습니다.',
      '몇 명이 굳어 있습니다. 옆에서 계속 말 걸고 있겠습니다.',
      '아까 그 말에 서로 눈치를 봅니다. 공 한 번씩 잡으면 풀릴 겁니다.',
      '말수가 줄었습니다. 시작하면 제가 먼저 소리치겠습니다.',
    ],
  },
  coach: {
    good: [
      '방금 그 얘기, 자기들끼리 한 번 더 맞춰 봤습니다. 이대로 나가면 됩니다.',
      '몸 푸는 걸 보니 발이 가볍습니다. 벤치 쪽은 제가 챙기겠습니다.',
      '서로 손가락으로 자리를 짚고 있습니다. 알아들은 것 같습니다.',
      '질문 있냐고 물었더니 없답니다. 빨리 나가고 싶은 모양입니다.',
    ],
    bad: [
      '말수가 줄었습니다. 벤치에서 제가 계속 불러 주겠습니다.',
      '몇 명이 저한테 무슨 뜻이냐고 묻습니다. 나가기 전에 제가 한 번 더 짚겠습니다.',
      '조금 굳었습니다. 첫 10분은 지켜보시죠.',
      '몸이 덜 풀린 것 같습니다. 벤치도 일찍 준비시키겠습니다.',
    ],
  },
  player: {
    good: [
      '아까 해 주신 말씀 잘 들었습니다. 경기장에서 보여 드리겠습니다.',
      '이제 덜 떨립니다. 다녀오겠습니다.',
      '말씀하신 거 하나만 생각하고 뛰겠습니다.',
      '감사합니다. 끝나고 웃으면서 뵙겠습니다.',
    ],
    bad: [
      '아직 좀 떨립니다. 그래도 공은 피하지 않겠습니다.',
      '아까는 대답을 못 했습니다. 경기로 말씀드릴게요.',
      '말씀이 자꾸 생각납니다. 휘슬 불면 잊겠습니다.',
      '무슨 말씀인지는 압니다. 해 보겠습니다.',
    ],
  },
};

/** After an interview: nobody spoke to them, they read it or saw it. */
const PRESS_FOLLOW_UPS: Record<FollowUpWriter, Record<'good' | 'bad', readonly string[]>> = {
  captain: {
    good: [
      '인터뷰 봤습니다. 식당에서 다들 그 얘기만 합니다.',
      '기사 제목을 누가 라커룸에 붙여 놨습니다. 분위기 좋습니다.',
      '회견 보고 애들이 웃었습니다. 오늘 훈련은 시끄러웠어요.',
      '기사 봤습니다. 저희 대신 말씀해 주셔서 감사합니다.',
      '인터뷰 봤습니다. 다들 안 본 척하는데 대사는 다 외우고 있네요.',
      '회견 영상이 단톡방에 세 번 올라왔습니다. 두 번은 제가 올렸습니다.',
      '기사 읽었습니다. 벤치에 있는 애들이 더 좋아하던데요.',
    ],
    bad: [
      '인터뷰 얘기로 라커룸이 좀 어수선합니다. 제가 정리하겠습니다.',
      '기사 제목만 보고 오해한 친구들이 있습니다. 내일 한마디 해 주시면 좋겠습니다.',
      '기자들이 저한테도 전화합니다. 저는 아무 말 안 했습니다.',
      '회견 보고 몇 명이 조용해졌습니다. 하루 이틀이면 풀릴 겁니다.',
    ],
  },
  coach: {
    good: [
      '인터뷰 나간 뒤로 훈련 분위기가 좋습니다. 본인들 얘기인 줄 압니다.',
      '기사를 접어서 주머니에 넣고 훈련하는 선수도 있습니다.',
      '회견 보고 다들 한 바퀴씩 더 뛰었습니다. 시킨 적은 없습니다.',
      '그 인터뷰, 전술 미팅 때 한 번 더 틀어 달라고 합니다.',
      '인터뷰 봤습니다. 덕분에 오늘은 잔소리를 반만 했습니다.',
      '회견 뒤로 선수들이 먼저 와서 물어봅니다. 훈련이 길어졌습니다.',
    ],
    bad: [
      '기사 읽고 온 선수들 표정이 굳어 있습니다. 오늘은 가볍게만 했습니다.',
      '인터뷰 얘기를 자꾸 물어봅니다. 훈련이 두 번 끊겼습니다.',
      '기사 제목이 세게 나갔습니다. 해당 선수들은 제가 따로 챙기겠습니다.',
      '회견 뒤로 서로 눈치를 봅니다. 내일은 미니 게임으로 풀어 보겠습니다.',
    ],
  },
  player: {
    good: [
      '기사 봤습니다. 부모님이 먼저 보내 주셨어요.',
      '인터뷰 봤습니다. 그렇게 말씀해 주실 줄 몰랐습니다.',
      '기사 봤습니다. 다음 경기에서 갚겠습니다.',
      '회견 다시 돌려 봤습니다. 내일 훈련 일찍 나가겠습니다.',
      '기사 봤습니다. 캡처해서 저장해 뒀어요.',
      '인터뷰 봤습니다. 다음 훈련 때 제가 먼저 인사드리겠습니다.',
    ],
    bad: [
      '기사 봤습니다. 저한테 먼저 말씀해 주셨으면 좋았을 텐데요.',
      '인터뷰 봤습니다. 오늘은 휴대폰을 꺼 두려고요.',
      '기사 제목 때문에 연락이 많이 옵니다. 훈련에서 뵙겠습니다.',
      '회견 봤습니다. 드릴 말씀은 있는데 내일 하겠습니다.',
    ],
  },
};

/** The line not heard for the longest time: over a run nobody sends a text again while others are left */
function pickFreshLine(told: readonly string[], key: string, count: number, seed: string): number {
  const lastTold = Array.from({ length: count }, (_, i) => told.lastIndexOf(`${key}${i}`));
  const oldest = Math.min(...lastTold);
  const open = lastTold.flatMap((at, i) => (at === oldest ? [i] : []));
  return open[pickSeededIndex(open.length, seed)];
}

export function addMomentFollowUp(
  state: ManagerInboxState,
  params: {
    event: ActiveManagerEvent;
    resolution: ManagerEventResolution;
    captainName: string | null;
    captainId?: string | null;
    coachId?: StaffCoachId | null;
    seasonNumber: number;
    round: number;
    competition: MatchCompetition;
    roundLabel?: string;
    matchIndex: number;
  },
): ManagerInboxState {
  const { event, resolution } = params;
  if (event.category === 'commercial') return state;
  const moved = resolution.outcomes.reduce((sum, o) => sum + o.delta, 0);
  const good = resolution.riskSucceeded && moved >= 0;
  const who =
    event.targetScope === 'player' && event.targetPlayerName
      ? ('player' as const)
      : event.targetScope === 'position_group'
        ? ('coach' as const)
        : ('captain' as const);
  const [bookId, book] = isRightBeforeKickoff(event)
    ? (['k', KICKOFF_FOLLOW_UPS] as const)
    : event.category === 'press_conference'
      ? (['p', PRESS_FOLLOW_UPS] as const)
      : (['d', DRESSING_ROOM_FOLLOW_UPS] as const);
  const lines = book[who][good ? 'good' : 'bad'];
  const toldBefore = state.toldStories ?? [];
  // kept short: the list lives in the save
  const lineKey = `${bookId}${{ captain: 'c', coach: 's', player: 'p' }[who]}${good ? 'g' : 'b'}`;
  const line = pickFreshLine(toldBefore, lineKey, lines.length, `${event.templateId}|${resolution.chosenLabel}|${params.matchIndex}`);
  const toldStories = [...toldBefore.filter((k) => k !== `${lineKey}${line}`), `${lineKey}${line}`];
  const from: InboxSender =
    who === 'player'
      ? { channel: 'player', name: event.targetPlayerName ?? '선수단' }
      : who === 'coach'
        ? coachSender(params.coachId)
        : captainSender(params);
  return pushInboxItem({ ...state, toldStories }, {
    seasonNumber: params.seasonNumber,
    round: params.round,
    competition: params.competition,
    ...(params.roundLabel ? { roundLabel: params.roundLabel } : {}),
    matchIndex: params.matchIndex,
    channel: from.channel,
    senderName: from.name,
    ...(from.id ? { senderId: from.id } : {}),
    status: 'info',
    unread: true,
    mood: good ? 'pleased' : 'troubled',
    ...(who === 'player' && event.targetPlayerId
      ? { playerId: event.targetPlayerId, playerName: event.targetPlayerName }
      : {}),
    text: lines[line],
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
    // what was told and how old pupils took it lasts the whole run; the counts and the word given to a rival do not
    ...(state.toldStories ? { toldStories: state.toldStories } : {}),
    ...(state.exMoods ? { exMoods: state.exMoods } : {}),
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
  roundLabel?: string;
  unread: boolean;
  mood: PhoneMood;
  title?: string;
  body?: string;
  cashDeltaM: number;
  playerId?: string;
  /** the hired coach who wrote it */
  coachId?: string;
  /** the club a rival manager or an old pupil wears */
  clubId?: string;
  desk?: ClubBusinessEvent;
  item?: ManagerInboxItem;
}

export interface PhoneThread {
  key: string;
  channel: PhoneChannelId;
  senderName: string;
  playerId?: string;
  coachId?: string;
  clubId?: string;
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

/** The sender by today's rules: older saves put the words of a player under the coach's name. */
function inboxSender(it: ManagerInboxItem): InboxSender {
  const template = getInboxTemplate(it);
  if (template?.category === 'locker_room' && template.targetScope === 'player' && it.playerName) {
    return { channel: 'player', name: it.playerName };
  }
  // no coach on record: a head coach without a name was the coaching staff
  if (it.channel === 'staff') return coachSender(it.senderId);
  return { channel: it.channel, name: it.senderName, ...(it.senderId ? { id: it.senderId } : {}) };
}

function inboxMessage(it: ManagerInboxItem): PhoneMessage {
  const from = inboxSender(it);
  // the captain is a player too: one man, one thread
  const isPlayer = from.channel === 'player' || from.channel === 'captain';
  const playerId = from.channel === 'captain' ? from.id : it.playerId;
  return {
    id: it.id,
    source: 'inbox',
    channel: from.channel,
    threadKey: `${isPlayer ? 'player' : from.channel}:${from.name}`,
    senderName: from.name,
    seasonNumber: it.seasonNumber,
    round: it.round,
    competition: it.competition,
    ...(it.roundLabel ? { roundLabel: it.roundLabel } : {}),
    unread: it.unread === true,
    mood: it.mood ?? 'neutral',
    cashDeltaM: it.cashDeltaM ?? 0,
    ...(playerId ? { playerId } : {}),
    ...(from.channel === 'staff' && from.id ? { coachId: from.id } : {}),
    ...(it.clubId && (from.channel === 'rival_manager' || from.channel === 'former_player') ? { clubId: it.clubId } : {}),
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
  // the UCL starts its own count of rounds once the league is over
  const when = (m: PhoneMessage) => m.seasonNumber * 1000 + (m.competition === 'ucl' ? 500 : 0) + m.round;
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
      if (m.channel === 'captain') t.channel = 'captain';
      if (!t.playerId && m.playerId) t.playerId = m.playerId;
    } else {
      byKey.set(m.threadKey, {
        key: m.threadKey,
        channel: m.channel,
        senderName: m.senderName,
        ...(m.playerId ? { playerId: m.playerId } : {}),
        ...(m.coachId ? { coachId: m.coachId } : {}),
        ...(m.clubId ? { clubId: m.clubId } : {}),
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
