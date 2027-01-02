/**
 * v12.56 discipline on the pitch: a card is the referee's answer to a foul that really happened.
 *
 * A live-resolved half books nobody from the result engine's sheet. Every booking comes from a foul the
 * pitch whistled, judged on what the foul was (Law 12): a reckless challenge, a tactical foul that stops
 * a promising attack, denying an obvious goal-scoring chance, persistent infringement. A man already on
 * a yellow is booked again only where the result engine also allows a sending-off (the second half from
 * `DISCIPLINE_RED_MIN_MINUTE`); before that the referee has a word with him instead.
 *
 * Pure helpers: the engine passes the picture of the foul and one roll of the match's own generator.
 */
import type { MatchEvent } from '../types/league';
import { DISCIPLINE_RED_MIN_MINUTE } from './matchEngine';
import { pickLine } from './matchLineBank';
import type { PitchBookingReason, PitchDisciplineState, PitchFoulStyle } from './pitchSimTypes';

/** The discipline state a half starts from: the bookings and reds already on the record before it. */
export function createPitchDisciplineState(
  events: readonly { event: MatchEvent }[],
  beforeMinute: number,
): PitchDisciplineState {
  const yellows: Record<string, number> = {};
  const sentOffIds: Record<string, true> = {};
  for (const { event } of events) {
    if (!event.scorerId || event.minute >= beforeMinute) continue;
    if (event.type === 'yellow') yellows[event.scorerId] = (yellows[event.scorerId] ?? 0) + 1;
    if (event.type === 'red') sentOffIds[event.scorerId] = true;
  }
  return { yellows, sentOffIds, fouls: {}, teamFoulsHome: 0, teamFoulsAway: 0, warnings: 0 };
}

/** What the referee saw. */
export interface FoulBookingContext {
  style: PitchFoulStyle;
  /** 0..1 how far behind the fouled man's running line the challenge came from */
  fromBehind: number;
  /** the fouled man had got past the fouler / was breaking away from him */
  defenderBeaten: boolean;
  /** the fouled side's attack depth at the spot (0 own goal line .. 1 opponents' goal line) */
  attackDepth: number;
  /** |y - 0.5| at the spot (0 = central) */
  centrality: number;
  /** the fouler's outfield team-mates still goal-side of the fouled man */
  goalSideDefenders: number;
  /** the fouled man was running at goal */
  breakingAway: boolean;
  /** fouls the fouler had already committed this half */
  priorFouls: number;
  /** bookings the fouler already has on the record */
  yellowsBefore: number;
  minute: number;
  half: 1 | 2;
  /** 0..1 how hard the fouler goes in (tactic, a clumsy or tired defender) */
  aggression: number;
  /** one roll of the match's generator (0..1) */
  roll: number;
}

export interface FoulBookingVerdict {
  card: 'none' | 'yellow' | 'red';
  reason: PitchBookingReason | null;
  isSecondYellow?: boolean;
  /** a booked man got away with a word (his second booking would come before the reds window) */
  warning?: boolean;
}

/** v12.56 a red (second yellow or straight) only where the result engine plays one: 2nd half from 55'. */
export function isPitchRedAllowed(half: 1 | 2, minute: number): boolean {
  return half === 2 && minute >= DISCIPLINE_RED_MIN_MINUTE;
}

/** v12.56 base chance a careless foul of this kind is booked at all. */
export const CARELESS_BOOKING_CHANCE: Readonly<Record<PitchFoulStyle, number>> = {
  tackle: 0.1,
  push: 0.06,
  slide: 0.22,
  trip: 0.16,
  hold: 0.08,
  shove: 0.06,
  obstruction: 0.05,
  high_foot: 0.4,
  handball: 0.1,
};
/** v12.56 a reckless challenge (through the man from behind, a boot up) is booked this often ... */
export const RECKLESS_BOOKING_CHANCE = 0.66;
/** ... a tactical foul that stops a promising attack this often (Law 12: always a caution) ... */
export const TACTICAL_BOOKING_CHANCE = 0.82;
/** ... and the third foul of the half by one man (persistent infringement). */
export const PERSISTENT_BOOKING_CHANCE = 0.72;
/** v12.56 share of serious foul play (a lunge from behind at full stretch) that is a straight red. */
export const SERIOUS_FOUL_RED_SHARE = 0.16;

function isRecklessFoul(ctx: FoulBookingContext): boolean {
  if (ctx.style === 'high_foot') return true;
  if (ctx.style === 'slide' || ctx.style === 'trip') return ctx.fromBehind >= 0.5;
  return ctx.style === 'tackle' && ctx.fromBehind >= 0.7;
}

/**
 * v12.56 the referee's call on a whistled foul. DOGSO (beaten, central, deep, nobody goal-side) is a red
 * where a red can be shown, a yellow before that; a reckless challenge, a tactical foul on a break and
 * persistent infringement are cautions; a careless foul is rarely booked.
 */
export function judgeFoulBooking(ctx: FoulBookingContext): FoulBookingVerdict {
  const redsAllowed = isPitchRedAllowed(ctx.half, ctx.minute);
  const aggr = Math.max(0, Math.min(1, ctx.aggression));
  const dogso =
    ctx.defenderBeaten &&
    ctx.breakingAway &&
    ctx.attackDepth >= 0.68 &&
    ctx.centrality <= 0.24 &&
    ctx.goalSideDefenders === 0;
  if (dogso) {
    if (redsAllowed) return { card: 'red', reason: 'dogso' };
    return secondYellowGate(ctx, redsAllowed, { card: 'yellow', reason: 'tactical' });
  }
  const reckless = isRecklessFoul(ctx);
  if (reckless && redsAllowed && ctx.style !== 'trip' && ctx.fromBehind >= 0.8 && ctx.roll < SERIOUS_FOUL_RED_SHARE * aggr) {
    return { card: 'red', reason: 'serious' };
  }
  let chance = CARELESS_BOOKING_CHANCE[ctx.style] * (0.75 + aggr * 0.5);
  let reason: PitchBookingReason = 'careless';
  if (reckless) {
    const c = RECKLESS_BOOKING_CHANCE + aggr * 0.18;
    if (c > chance) {
      chance = c;
      reason = 'reckless';
    }
  }
  const tactical =
    ctx.defenderBeaten && ctx.breakingAway && ctx.attackDepth >= 0.4 && ctx.goalSideDefenders <= 2;
  if (tactical && TACTICAL_BOOKING_CHANCE > chance) {
    chance = TACTICAL_BOOKING_CHANCE - Math.max(0, ctx.goalSideDefenders - 1) * 0.12;
    reason = 'tactical';
  }
  if (ctx.priorFouls >= 2 && PERSISTENT_BOOKING_CHANCE > chance) {
    chance = PERSISTENT_BOOKING_CHANCE;
    reason = 'persistent';
  } else if (ctx.priorFouls === 1) {
    chance = Math.min(0.95, chance + 0.12);
  }
  if (ctx.roll >= Math.min(0.95, chance)) return { card: 'none', reason: null };
  return secondYellowGate(ctx, redsAllowed, { card: 'yellow', reason });
}

function secondYellowGate(
  ctx: FoulBookingContext,
  redsAllowed: boolean,
  verdict: FoulBookingVerdict,
): FoulBookingVerdict {
  if (verdict.card !== 'yellow' || ctx.yellowsBefore < 1) return verdict;
  if (!redsAllowed) return { card: 'none', reason: null, warning: true };
  return { card: 'red', reason: 'second_yellow', isSecondYellow: true };
}

/** v12.56 how hard a man goes into a challenge (0..1): a clumsy, tired or combative defender more. */
export function resolveFoulAggression(params: {
  def: number;
  phy: number;
  staminaPct: number;
  ballWinner: boolean;
  tacticFoulMult: number;
}): number {
  const clumsy = Math.max(0, Math.min(1, (78 - params.def) / 30));
  const tired = Math.max(0, Math.min(1, (60 - params.staminaPct) / 45));
  const physical = Math.max(0, Math.min(1, (params.phy - 70) / 25));
  const base = 0.3 + clumsy * 0.25 + tired * 0.2 + physical * 0.12 + (params.ballWinner ? 0.12 : 0);
  return Math.max(0, Math.min(1, base * params.tacticFoulMult));
}

/** v12.56 the side's appetite for fouls by its tactic (the same order the result engine books by). */
export const PITCH_TACTIC_FOUL_MULT: Readonly<Record<string, number>> = {
  gegenpressing: 1.22,
  counter: 1.08,
  balanced: 1,
  wingplay: 0.96,
  possession: 0.86,
};

const BOOKING_LINES: Readonly<Record<PitchBookingReason, readonly string[]>> = {
  reckless: ['거친 태클로 경고를 받습니다.', '늦은 발이 들어가 경고를 받습니다.', '깊은 태클로 경고를 받습니다.'],
  tactical: ['역습을 끊는 반칙으로 경고를 받습니다.', '뛰어나가는 상대를 반칙으로 끊어 경고를 받습니다.', '상대의 역습을 막으려다 경고를 받습니다.'],
  dogso: ['마지막 수비수 반칙으로 곧바로 퇴장당합니다.'],
  persistent: ['반복된 반칙으로 경고를 받습니다.', '반칙이 쌓여 경고를 받습니다.'],
  careless: ['무리한 반칙으로 경고를 받습니다.', '늦게 들어갔다가 경고를 받습니다.', '공보다 사람을 먼저 건드려 경고를 받습니다.'],
  serious: ['위험한 태클로 곧바로 퇴장당합니다.'],
  second_yellow: ['두 번째 경고로 퇴장당합니다.'],
  record: ['경고를 받습니다.'],
};
/** ... and how he did it, for a careless or a reckless one. */
const BOOKING_STYLE_LINES: Partial<Record<PitchFoulStyle, readonly string[]>> = {
  hold: ['유니폼을 잡아당겨 경고를 받습니다.', '빠져나가는 선수를 붙잡아 경고를 받습니다.', '팔로 잡아채 경고를 받습니다.'],
  trip: ['뒤에서 걸어 넘어뜨려 경고를 받습니다.', '돌파하는 선수의 발을 걸어 경고를 받습니다.', '다리를 걸어 경고를 받습니다.'],
  push: ['몸으로 밀어 넘어뜨려 경고를 받습니다.', '등을 밀어 경고를 받습니다.', '무리한 몸싸움으로 경고를 받습니다.'],
};

/** v12.56 the line a live booking is recorded with (the style refines a careless / reckless one). */
export function describePitchBooking(name: string, reason: PitchBookingReason, style?: PitchFoulStyle, key = name): string {
  const styled = reason === 'careless' || reason === 'reckless' ? style && BOOKING_STYLE_LINES[style] : undefined;
  return `${name}, ${pickLine(key, styled ?? BOOKING_LINES[reason])}`;
}

/** v12.56 the record event of a booking the pitch decided (the result engine's booking shape). */
export function buildPitchBookingEvent(params: {
  minute: number;
  half: 1 | 2;
  teamId: string;
  playerId?: string;
  playerName: string;
  color: 'yellow' | 'red';
  reason: PitchBookingReason;
  isSecondYellow?: boolean;
  style?: PitchFoulStyle;
  addedMinute?: number;
}): MatchEvent {
  return {
    minute: params.minute,
    half: params.half,
    type: params.color,
    teamId: params.teamId,
    scorerId: params.playerId,
    scorerName: params.playerName,
    ...(params.isSecondYellow ? { isSecondYellow: true } : {}),
    ...(params.addedMinute && params.addedMinute > 0 ? { addedMinute: params.addedMinute } : {}),
    description: describePitchBooking(params.playerName, params.reason, params.style, `${params.teamId}|${params.half}|${params.minute}|${params.playerName}`),
  };
}
