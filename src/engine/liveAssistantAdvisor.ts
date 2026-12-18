import type { ManagerTraitId } from '../types/game';
import type { Player, PositionFitLevel, SubPosition } from '../types/player';
import { josa } from '../utils/josa';
import { evaluatePositionFit } from './positionEngine';

/**
 * v12.78 the assistant on the bench: one substitution idea at a time in the decisive stretch of the
 * second half, never a pause. Pure and deterministic (the broadcast shows it; the user applies or waves
 * it off).
 */

export const ADVISOR_WINDOW_FROM = 62;
export const ADVISOR_WINDOW_TO = 82;
/** after an idea (applied or waved off) the assistant waits this long */
export const ADVISOR_COOLDOWN_MIN = 8;
/** a player the manager kept on is left alone until his legs drop this far */
export const ADVISOR_PROTECTED_UNLOCK_PCT = 42;
/** a booked player in poor form (live rating below this, or a low head) is a red-card risk */
export const ADVISOR_BOOKED_POOR_RATING = 6.2;
export const ADVISOR_BOOKED_POOR_MORALE = -0.5;
/** the joker: level or behind from this minute, an attacker off the boil and a fresh one on the bench */
export const ADVISOR_JOKER_FROM = 68;
export const ADVISOR_JOKER_POOR_RATING = 6.4;

export type AdvisorReason = 'stamina' | 'booking' | 'joker';

export interface AdvisorStarterRow {
  player: Player;
  slotIndex: number;
  subPosition: SubPosition;
  staminaPct: number;
  rating: number;
  morale: number;
  booked: boolean;
}

export interface AdvisorBenchRow {
  player: Player;
  staminaPct: number;
}

export interface AdvisorIdea {
  reason: AdvisorReason;
  slotIndex: number;
  outPlayer: Player;
  inPlayer: Player;
  /** one line for the bar */
  line: string;
}

const FIT_ORDER: Readonly<Record<PositionFitLevel, number>> = { main: 0, secondary: 1, out_of_pos: 2, severe: 3 };

function fitRank(player: Player, sub: SubPosition, traitId?: ManagerTraitId | null): number {
  return FIT_ORDER[evaluatePositionFit(player, sub, traitId).fit];
}

/** Bench options for a slot: position fit first, then fresh legs, then OVR (ties by id, so it is stable). */
export function rankBenchForSlot(
  bench: readonly AdvisorBenchRow[],
  sub: SubPosition,
  traitId?: ManagerTraitId | null,
): AdvisorBenchRow[] {
  return [...bench]
    .filter((b) => (sub === 'GK') === (b.player.position === 'GK'))
    .map((b) => ({ b, fit: fitRank(b.player, sub, traitId) }))
    .sort(
      (x, y) =>
        x.fit - y.fit ||
        y.b.staminaPct - x.b.staminaPct ||
        y.b.player.ovr - x.b.player.ovr ||
        (x.b.player.id < y.b.player.id ? -1 : 1),
    )
    .map((x) => x.b);
}

export function resolveAssistantIdea(params: {
  minute: number;
  starters: readonly AdvisorStarterRow[];
  bench: readonly AdvisorBenchRow[];
  subsRemaining: number;
  /** my goals minus theirs */
  goalDiff: number;
  /** stamina line the assistant flags at (the manager's crisis handling moves it) */
  staminaFlagPct: number;
  /** minute the last idea was shown (applied or waved off), or null */
  lastIdeaMinute: number | null;
  /** players the manager chose to keep on */
  protectedIds: ReadonlySet<string>;
  managerTraitId?: ManagerTraitId | null;
}): AdvisorIdea | null {
  const { minute, starters, bench, subsRemaining, goalDiff, staminaFlagPct, lastIdeaMinute, protectedIds } = params;
  if (minute < ADVISOR_WINDOW_FROM || minute > ADVISOR_WINDOW_TO) return null;
  if (subsRemaining <= 0 || bench.length === 0) return null;
  if (lastIdeaMinute !== null && minute - lastIdeaMinute < ADVISOR_COOLDOWN_MIN) return null;

  const open = starters.filter(
    (r) =>
      r.subPosition !== 'GK' &&
      (!protectedIds.has(r.player.id) || r.staminaPct <= ADVISOR_PROTECTED_UNLOCK_PCT),
  );
  const pickIn = (row: AdvisorStarterRow, needFresh: boolean): Player | null => {
    const ranked = rankBenchForSlot(bench, row.subPosition, params.managerTraitId);
    const best = ranked.find((b) => fitRank(b.player, row.subPosition, params.managerTraitId) <= 1);
    if (!best) return null;
    if (needFresh && best.staminaPct < row.staminaPct + 20) return null;
    return best.player;
  };

  // 1) tired legs: the lowest stamina under the line
  const tired = open
    .filter((r) => r.staminaPct < staminaFlagPct)
    .sort((a, b) => a.staminaPct - b.staminaPct || a.slotIndex - b.slotIndex);
  for (const row of tired) {
    const inP = pickIn(row, true);
    if (inP) {
      return {
        reason: 'stamina',
        slotIndex: row.slotIndex,
        outPlayer: row.player,
        inPlayer: inP,
        line: `${row.player.name} 체력 ${row.staminaPct}% · ${josa(inP.name, '을/를')} 넣을까요?`,
      };
    }
  }

  // 2) booked and struggling: a second yellow waiting to happen
  const risky = open
    .filter((r) => r.booked && (r.rating < ADVISOR_BOOKED_POOR_RATING || r.morale <= ADVISOR_BOOKED_POOR_MORALE))
    .sort((a, b) => a.rating - b.rating || a.slotIndex - b.slotIndex);
  for (const row of risky) {
    const inP = pickIn(row, false);
    if (inP) {
      return {
        reason: 'booking',
        slotIndex: row.slotIndex,
        outPlayer: row.player,
        inPlayer: inP,
        line: `${josa(row.player.name, '이/가')} 경고 뒤 흔들립니다 · ${inP.name} 투입?`,
      };
    }
  }

  // 3) the joker: chasing (or level) late, the quietest attacker off for a fresh one
  if (goalDiff <= 0 && minute >= ADVISOR_JOKER_FROM) {
    const attackers = open
      .filter((r) => r.player.position === 'FW' && r.rating < ADVISOR_JOKER_POOR_RATING)
      .sort((a, b) => a.rating - b.rating || a.slotIndex - b.slotIndex);
    for (const row of attackers) {
      const inP = pickIn(row, false);
      if (inP && inP.position === 'FW' && inP.ovr >= row.player.ovr - 3) {
        return {
          reason: 'joker',
          slotIndex: row.slotIndex,
          outPlayer: row.player,
          inPlayer: inP,
          line: `${goalDiff < 0 ? '추격' : '결승골'} 카드 · ${josa(inP.name, '을/를')} ${row.player.name} 대신?`,
        };
      }
    }
  }
  return null;
}
