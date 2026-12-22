import type { MatchEvent, MatchPlayerRating, PenaltyKickLog } from '../types/league';
import { formatPlayerRecordName, splitRecordNameTag } from '../types/player';
import type { Player } from '../types/player';
import { josa } from '../utils/josa';
import type { JosaPair } from '../utils/josa';

/**
 * v12.91 every line of the record names a man who was on the pitch at that minute. The result engine picks
 * its subjects from one line-up per half, so a man who came on at 72' could be booked at 60', and a club's
 * unused substitute could score. This pass runs after the events are drawn and before the ratings: it moves
 * the line to the man who really stood there. It draws no random number and never changes a goal, a card
 * count, a side or a score (a red may move to a minute the man was on, a second yellow of a man already
 * taken off becomes a plain booking for his replacement).
 */
export interface SubjectSide {
  teamId: string;
  /** the eleven at the start of the window (subs already made may be in it) */
  lineup: readonly (Player | null | undefined)[];
  /** everyone else who can come on or has gone off (bench, half-time line-up, earlier eleven) */
  squad?: readonly (Player | null | undefined)[];
}

interface Man {
  id: string;
  name: string;
  label: string;
  position: string;
  ovr: number;
  foul: number;
}

interface Swap {
  minute: number;
  out: Man;
  in: Man;
}

interface SideState {
  teamId: string;
  start: Man[];
  known: Man[];
  swaps: Swap[];
  /** id → minute of the first booking / of the sending-off already on record */
  booked: Map<string, number>;
  sentOff: Map<string, number>;
  /** sendings-off drawn just now (one still moves behind the man's own later touch) */
  freshOff: Map<string, number>;
}

const JOSA_PAIRS: readonly JosaPair[] = ['으로/로', '이/가', '을/를', '은/는', '과/와'];

function toMan(p: Player): Man {
  const sub = p.mainPositions?.[0];
  const foul =
    p.position === 'GK'
      ? 0.05
      : (sub === 'CDM' ? 1.55 : sub === 'CB' ? 1.3 : p.position === 'DF' ? 1.12 : p.position === 'MF' ? 1.05 : 0.55) *
        (p.playstyles?.includes('ball_winner') ? 1.4 : 1);
  return { id: p.id, name: p.name, label: formatPlayerRecordName(p), position: p.position, ovr: p.ovr, foul };
}

function buildSide(
  side: SubjectSide,
  told: readonly MatchEvent[],
  ratings: readonly MatchPlayerRating[],
): SideState {
  const start: Man[] = [];
  for (const p of side.lineup.slice(0, 11)) if (p) start.push(toMan(p));
  const known = [...start];
  const ids = new Set(known.map((m) => m.id));
  const add = (m: Man) => {
    if (!ids.has(m.id)) {
      ids.add(m.id);
      known.push(m);
    }
  };
  for (const p of [...side.lineup.slice(11), ...(side.squad ?? [])]) if (p) add(toMan(p));
  for (const r of ratings) {
    if (r.teamId !== side.teamId) continue;
    add({ id: r.playerId, name: splitRecordNameTag(r.playerName).base, label: r.playerName, position: r.position, ovr: 75, foul: 1 });
  }

  const swaps: Swap[] = [];
  const cur = [...start];
  const subLines = told
    .filter((ev) => ev.type === 'sub' && ev.teamId === side.teamId && ev.subOutName && ev.subInName)
    .sort((a, b) => a.minute - b.minute);
  const named = (m: Man, name: string) => m.name === name || m.label === name;
  for (const ev of subLines) {
    const outIdx = cur.findIndex((m) => named(m, ev.subOutName ?? ''));
    // already part of the starting eleven handed in
    if (outIdx < 0) continue;
    const onNow = new Set(cur.map((m) => m.id));
    const inMan = known.find((m) => !onNow.has(m.id) && named(m, ev.subInName ?? ''));
    if (!inMan) continue;
    swaps.push({ minute: ev.minute, out: cur[outIdx], in: inMan });
    cur[outIdx] = inMan;
  }

  const booked = new Map<string, number>();
  const sentOff = new Map<string, number>();
  for (const ev of told) {
    if (ev.teamId !== side.teamId || !ev.scorerId) continue;
    if (ev.type === 'yellow' && !booked.has(ev.scorerId)) booked.set(ev.scorerId, ev.minute);
    if (ev.type === 'red' && !sentOff.has(ev.scorerId)) sentOff.set(ev.scorerId, ev.minute);
  }
  return { teamId: side.teamId, start, known, swaps, booked, sentOff, freshOff: new Map() };
}

function onPitch(side: SideState, minute: number, countFresh = true): Man[] {
  const cur = [...side.start];
  for (const s of side.swaps) {
    if (s.minute > minute) break;
    const idx = cur.findIndex((m) => m.id === s.out.id);
    if (idx >= 0) cur[idx] = s.in;
  }
  return cur.filter((m) => {
    const off = side.sentOff.get(m.id) ?? (countFresh ? side.freshOff.get(m.id) : undefined);
    return off === undefined || minute <= off;
  });
}

const entryMinute = (side: SideState, id: string): number =>
  side.start.some((m) => m.id === id) ? 0 : (side.swaps.find((s) => s.in.id === id)?.minute ?? Infinity);

/** The man standing in `man`'s place at that minute: his own replacement (or the man he will replace) first. */
function standIn(
  side: SideState,
  man: Pick<Man, 'id' | 'position' | 'ovr'>,
  minute: number,
  avoid: ReadonlySet<string>,
  countFresh = true,
): Man | null {
  const xi = onPitch(side, minute, countFresh);
  const xiIds = new Set(xi.map((m) => m.id));
  if (xiIds.has(man.id) && !avoid.has(man.id)) return xi.find((m) => m.id === man.id) ?? null;
  let id = man.id;
  for (let hop = 0; hop <= side.swaps.length; hop += 1) {
    const next =
      side.swaps.find((s) => s.out.id === id && s.minute <= minute)?.in ??
      side.swaps.find((s) => s.in.id === id && s.minute > minute)?.out;
    if (!next || next.id === man.id) break;
    if (xiIds.has(next.id)) {
      if (!avoid.has(next.id)) return next;
      break;
    }
    id = next.id;
  }
  const keeper = man.position === 'GK';
  const pool = xi.filter((m) => !avoid.has(m.id) && (m.position === 'GK') === keeper);
  if (pool.length === 0) return null;
  const score = (m: Man) => (m.position === man.position ? 0 : 100) + Math.abs(m.ovr - man.ovr);
  return pool.reduce((best, m) => (score(m) < score(best) ? m : best));
}

/** Names swapped in one sentence, each with the particle that follows it ("루이스이" never appears). */
export function swapNamesInLine(line: string, swaps: readonly (readonly [string, string])[]): string {
  const todo = swaps.filter(([from, to]) => from && to).sort((a, b) => b[0].length - a[0].length);
  if (todo.every(([from, to]) => from === to)) return line;
  let out = line;
  const slots: string[] = [];
  for (const [from, to] of todo) {
    for (const pair of JOSA_PAIRS) {
      const old = josa(from, pair);
      // only a particle that ends the word ("찬의" is not "찬" + "의 …")
      const parts = out.split(old);
      if (parts.length === 1) continue;
      out = parts.reduce((acc, part) => {
        if (/^[가-힣A-Za-z0-9]/.test(part)) return `${acc}${old}${part}`;
        slots.push(josa(to, pair));
        return `${acc}\uE000${slots.length - 1}\uE001${part}`;
      });
    }
    if (out.includes(from)) {
      slots.push(to);
      out = out.split(from).join(`\uE000${slots.length - 1}\uE001`);
    }
  }
  return out.replace(/\uE000(\d+)\uE001/g, (_, i: string) => slots[Number(i)] ?? '');
}

const isCard = (ev: MatchEvent): boolean => ev.type === 'yellow' || ev.type === 'red';

function settlePlayLine(ev: MatchEvent, atk: SideState, def: SideState): void {
  const swaps: [string, string][] = [];
  const nobody = new Set<string>();
  const named = (side: SideState, name: string | undefined) =>
    name ? side.known.find((m) => m.name === name || m.label === name) : undefined;
  const byId = (side: SideState, id: string | undefined) =>
    id ? side.known.find((m) => m.id === id) : undefined;

  // the attacking side: shooter, then the pass, then a first shot that came back out
  const isSave = ev.type === 'save';
  const shooter = isSave ? named(atk, ev.scorerName) : byId(atk, ev.scorerId);
  let shooterNow = shooter ?? null;
  if (shooter) {
    // (a goal or a chance pushes the man's own red behind it; a saved shot carries only his name)
    shooterNow = standIn(atk, shooter, ev.minute, nobody, isSave) ?? shooter;
    swaps.push([shooter.label, shooterNow.label]);
    if (shooterNow.id !== shooter.id) {
      ev.scorerName = shooterNow.label;
      if (!isSave) ev.scorerId = shooterNow.id;
    }
  }
  const taken = new Set(shooterNow ? [shooterNow.id] : []);
  const helper = byId(atk, ev.assistId);
  if (helper) {
    const now = standIn(atk, helper, ev.minute, taken, false) ?? helper;
    swaps.push([helper.label, now.label]);
    if (now.id !== helper.id) {
      ev.assistId = now.id;
      ev.assistName = now.label;
    }
  }
  const first = named(atk, ev.secondaryShooterName);
  if (first && first.id !== shooter?.id) {
    const now = standIn(atk, first, ev.minute, taken) ?? first;
    swaps.push([first.label, now.label]);
    if (now.id !== first.id) ev.secondaryShooterName = now.name;
  }

  // the defending side: the man beaten, the unlucky one, the goalkeeper of a save
  if (ev.isOwnGoal) {
    const unlucky = byId(def, ev.ownGoalPlayerId);
    if (unlucky) {
      const now = standIn(def, unlucky, ev.minute, nobody, false) ?? unlucky;
      swaps.push([unlucky.label, now.label]);
      if (now.id !== unlucky.id) {
        ev.ownGoalPlayerId = now.id;
        ev.ownGoalPlayerName = now.label;
        ev.scorerName = `${now.label} (자책골)`;
        ev.contestDefenderName = now.name;
      }
    }
    // the delivery's man is only in the sentence
    const deliverer = atk.known
      .filter((m) => ev.description.startsWith(`${m.label}의 `))
      .sort((a, b) => b.label.length - a.label.length)[0];
    if (deliverer) {
      const now = standIn(atk, deliverer, ev.minute, nobody) ?? deliverer;
      swaps.push([deliverer.label, now.label]);
    }
  } else {
    const beaten = named(def, ev.contestDefenderName);
    if (beaten) {
      const now = standIn(def, beaten, ev.minute, nobody) ?? beaten;
      swaps.push([beaten.label, now.label]);
      if (now.id !== beaten.id) {
        ev.contestDefenderName = ev.contestDefenderName === beaten.label ? now.label : now.name;
      }
    }
    if (isSave && ev.scorerId) {
      const keeper = byId(def, ev.scorerId);
      if (keeper) {
        const now = standIn(def, keeper, ev.minute, nobody) ?? keeper;
        swaps.push([keeper.label, now.label]);
        if (now.id !== keeper.id) ev.scorerId = now.id;
      }
    }
  }
  ev.description = swapNamesInLine(ev.description, swaps);
}

function handCardTo(ev: MatchEvent, from: Man, to: Man): void {
  if (from.id === to.id) return;
  ev.scorerId = to.id;
  ev.scorerName = to.label;
  ev.description = swapNamesInLine(ev.description, [[from.label, to.label]]);
}

const LAST_MINUTE = 90;

function settleCards(side: SideState, cards: MatchEvent[]): void {
  const man = (id: string | undefined) => side.known.find((m) => m.id === id);
  const ownYellow = (id: string) => cards.find((c) => c.type === 'yellow' && c.scorerId === id);
  const settled = new Set<MatchEvent>();

  for (const red of cards.filter((c) => c.type === 'red')) {
    const p = man(red.scorerId);
    if (!p) continue;
    const entry = entryMinute(side, p.id);
    const exit = side.swaps.find((s) => s.out.id === p.id)?.minute ?? Infinity;
    const first = red.isSecondYellow ? ownYellow(p.id) : undefined;
    if (exit <= red.minute || entry > LAST_MINUTE - 2) {
      // he had gone off (or never came on): the foul was his replacement's, and that man was on no booking
      const taken = new Set([...side.booked.keys(), ...cards.flatMap((c) => (c === red || !c.scorerId ? [] : [c.scorerId]))]);
      const to = standIn(side, p, red.minute, taken);
      if (!to) continue;
      handCardTo(red, p, to);
      if (red.isSecondYellow) {
        red.type = 'yellow';
        delete red.isSecondYellow;
        red.description = `${to.label}, 거친 태클로 경고를 받습니다.`;
      } else {
        side.freshOff.set(to.id, red.minute);
      }
      settled.add(red);
      continue;
    }
    if (entry >= red.minute) red.minute = Math.min(LAST_MINUTE, entry + Math.ceil((LAST_MINUTE - entry) / 2));
    if (first && first.minute < entry) {
      first.minute = Math.min(red.minute - 1, entry + Math.floor((red.minute - entry) / 2));
    }
    settled.add(red);
    if (first) settled.add(first);
    side.freshOff.set(p.id, red.minute);
  }

  // a booking of a man who was not on goes to whoever stood there; nobody collects two by accident
  const holders = new Set(side.booked.keys());
  for (const c of cards) if (settled.has(c) && c.scorerId) holders.add(c.scorerId);
  const open = cards.filter((c) => c.type === 'yellow' && !settled.has(c)).sort((a, b) => a.minute - b.minute);
  const misplaced: MatchEvent[] = [];
  for (const c of open) {
    const p = man(c.scorerId);
    if (!p) continue;
    if (onPitch(side, c.minute).some((m) => m.id === p.id) && !holders.has(p.id)) holders.add(p.id);
    else misplaced.push(c);
  }
  for (const c of misplaced) {
    const p = man(c.scorerId);
    if (!p) continue;
    const xi = onPitch(side, c.minute);
    const replaced = standIn(side, p, c.minute, holders);
    const chain = replaced && side.swaps.some((s) => s.in.id === p.id || s.out.id === p.id) ? replaced : null;
    const free = xi.filter((m) => !holders.has(m.id) && m.position !== 'GK');
    const to = chain ?? (free.length > 0 ? free.reduce((best, m) => (m.foul > best.foul ? m : best)) : replaced);
    if (!to) continue;
    handCardTo(c, p, to);
    holders.add(to.id);
  }
}

/**
 * Settles the subjects of the freshly drawn `events` (changed in place; never pass events already shown).
 * `told` holds what is already on record: earlier events and the sub lines. Sub lines inside `events` count too.
 */
export function settleEventSubjects(params: {
  events: MatchEvent[];
  told?: readonly MatchEvent[];
  sides: readonly SubjectSide[];
  ratings?: readonly MatchPlayerRating[];
}): void {
  const { events, told = [], sides, ratings = [] } = params;
  const known = events.filter((ev) => ev.half === 1 || ev.type === 'sub');
  const states = sides.map((s) => buildSide(s, [...told, ...known], ratings));
  // the cards first: a man sent off is off for the lines after it (`reconcileRedCardsInPlace` then settles his own goals)
  for (const side of states) {
    settleCards(side, events.filter((ev) => ev.half === 2 && isCard(ev) && ev.teamId === side.teamId));
  }
  for (const ev of events) {
    if (ev.half !== 2 || isCard(ev) || !ev.highlightPattern) continue;
    const own = states.find((s) => s.teamId === ev.teamId);
    const other = states.find((s) => s.teamId !== ev.teamId);
    if (!own || !other) continue;
    if (ev.type === 'save') settlePlayLine(ev, other, own);
    else settlePlayLine(ev, own, other);
  }
}

/**
 * Shoot-out: the kicks are taken by the men who finished extra time (a man taken off earlier hands his to his
 * replacement). Nobody kicks a second time before everyone in his team's turn has kicked once.
 */
export function settleShootoutKickers(
  kicks: readonly PenaltyKickLog[],
  told: readonly MatchEvent[],
  sides: readonly SubjectSide[],
  ratings: readonly MatchPlayerRating[] = [],
): PenaltyKickLog[] {
  const out = [...kicks];
  for (const side of sides.map((s) => buildSide(s, told, ratings))) {
    const xi = onPitch(side, 120);
    const drawn = kicks.flatMap((k, at) => {
      const man =
        k.teamId === side.teamId
          ? side.known.find((m) => m.name === k.kickerName || m.label === k.kickerName)
          : undefined;
      return man ? [{ at, man }] : [];
    });
    let named = new Set<string>(); // the drawn kickers of this turn
    let kicked = new Set<string>(); // the men who really kicked in it
    drawn.forEach(({ at, man }, i) => {
      if (named.has(man.id) || xi.every((m) => kicked.has(m.id))) {
        named = new Set();
        kicked = new Set();
      }
      named.add(man.id);
      let now = xi.find((m) => m.id === man.id && !kicked.has(m.id));
      if (!now) {
        // the men who still take their own kick later in this turn
        const due = new Set(named);
        for (const next of drawn.slice(i + 1)) {
          if (due.has(next.man.id)) break;
          due.add(next.man.id);
        }
        now =
          standIn(side, man, 120, new Set([...kicked, ...due])) ??
          standIn(side, man, 120, kicked) ??
          xi.find((m) => !kicked.has(m.id));
      }
      if (!now) return;
      kicked.add(now.id);
      if (now.id !== man.id) out[at] = { ...kicks[at], kickerName: now.name };
    });
  }
  return out;
}

/** The minute each man left the pitch (`teamId:playerId`), read from the subs and red cards on record. */
export function leaveMinutes(
  told: readonly MatchEvent[],
  ratings: readonly MatchPlayerRating[],
): Map<string, number> {
  const left = new Map<string, number>();
  for (const ev of told) {
    if (ev.type === 'red' && ev.scorerId) left.set(`${ev.teamId}:${ev.scorerId}`, ev.minute);
    if (ev.type !== 'sub' || !ev.subOutName) continue;
    const man = ratings.find(
      (r) =>
        r.teamId === ev.teamId &&
        (r.playerName === ev.subOutName || splitRecordNameTag(r.playerName).base === ev.subOutName),
    );
    if (man) left.set(`${ev.teamId}:${man.playerId}`, ev.minute);
  }
  return left;
}
