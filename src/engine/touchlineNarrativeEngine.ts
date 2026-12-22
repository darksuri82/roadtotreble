import type { LiveInterventionKind } from '../types/league';
import type { InterventionImpactItem } from '../types/tactics';
import { josa } from '../utils/josa';
import { INTERVENTION_WINDOW_MIN } from './interventionImpactEngine';

/**
 * v12.83 the post-match touchline moments told as headlines: what was called, in what state of the
 * game, and what came of it. Pure and deterministic (the wording is picked by a hash of the moment, so
 * the same match always reads the same). The numbers stay in small tags under the line.
 */

export type NarrativeTone = 'good' | 'bad' | 'neutral';

export type NarrativeSituation = 'trailing' | 'level' | 'leading' | 'cruising' | 'unknown';

export type NarrativeOutcome =
  | 'turned'
  | 'scored'
  | 'joker_goal'
  | 'joker_assist'
  | 'shutdown'
  | 'ace_scored'
  | 'held'
  | 'dominated'
  | 'traded'
  | 'conceded'
  | 'fizzled'
  | 'quiet';

export type NarrativeLead =
  | 'all_out'
  | 'park'
  | 'balanced'
  | 'mark'
  | 'mark_off'
  | 'sub'
  | 'focus'
  | 'focus_off'
  | 'encourage'
  | 'role';

export interface NarrativeTag {
  text: string;
  tone: 'gain' | 'cost' | 'info';
}

export interface TouchlineNarrative {
  /** the headline already names the minute (no separate minute chip needed) */
  minuteInHeadline: boolean;
  /** which call leads the line (the icon) */
  lead: NarrativeLead;
  situation: NarrativeSituation;
  outcome: NarrativeOutcome;
  tone: NarrativeTone;
  headline: string;
  tags: NarrativeTag[];
}

const GOOD: ReadonlySet<NarrativeOutcome> = new Set([
  'turned',
  'scored',
  'joker_goal',
  'joker_assist',
  'shutdown',
  'held',
  'dominated',
]);
const BAD: ReadonlySet<NarrativeOutcome> = new Set(['ace_scored', 'conceded', 'fizzled']);

/** FNV-1a over the moment, so a variant is chosen the same way every time */
function hashMoment(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length];
}

const FOCUS_PHRASE: Readonly<Record<string, string>> = {
  '측면 지시': '측면 공략',
  '뒷공간 지시': '뒷공간 침투',
  '전방 압박 지시': '전방 압박',
  '점유 지시': '점유 운영',
};

/** the call that leads the line: a joker who delivered, then the mark, the tempo, the focus, the voice */
function resolveLead(item: InterventionImpactItem): { lead: NarrativeLead; label: string } {
  const at = (kind: LiveInterventionKind) => item.kinds.indexOf(kind);
  const jokerDelivered = item.joker && item.joker.goals + item.joker.assists > 0;
  const order: LiveInterventionKind[] = jokerDelivered
    ? ['sub', 'mark', 'tempo', 'focus', 'encourage', 'role']
    : ['mark', 'tempo', 'focus', 'sub', 'encourage', 'role'];
  for (const kind of order) {
    const i = at(kind);
    if (i < 0) continue;
    const label = item.labels[i] ?? '';
    if (kind === 'tempo') {
      return { lead: label === '총공세' ? 'all_out' : label === '잠그기' ? 'park' : 'balanced', label };
    }
    if (kind === 'mark') return { lead: label === '마크 해제' ? 'mark_off' : 'mark', label };
    if (kind === 'focus') return { lead: label === '지시 해제' ? 'focus_off' : 'focus', label };
    return { lead: kind, label };
  }
  return { lead: 'role', label: item.labels[0] ?? '' };
}

function resolveSituation(item: InterventionImpactItem): NarrativeSituation {
  if (item.scoreForAt === undefined || item.scoreAgainstAt === undefined) return 'unknown';
  const diff = item.scoreForAt - item.scoreAgainstAt;
  if (diff < 0) return 'trailing';
  if (diff === 0) return 'level';
  return diff >= 2 ? 'cruising' : 'leading';
}

function resolveOutcome(item: InterventionImpactItem, lead: NarrativeLead, situation: NarrativeSituation): NarrativeOutcome {
  const joker = item.joker;
  if (lead === 'sub' && joker) {
    if (joker.goals > 0) return 'joker_goal';
    if (joker.assists > 0) return 'joker_assist';
  }
  if (lead === 'mark' && item.mark) {
    if (item.mark.targetGoalsAfter > 0) return 'ace_scored';
    if (item.goalsAgainstAfter === 0) return 'shutdown';
  }
  const gf = item.goalsForAfter;
  const ga = item.goalsAgainstAfter;
  if (gf > 0 && ga > 0) return 'traded';
  if (gf > 0) {
    if (situation === 'trailing' && item.scoreForAt !== undefined && item.scoreAgainstAt !== undefined) {
      return item.scoreForAt + gf >= item.scoreAgainstAt ? 'turned' : 'scored';
    }
    return 'scored';
  }
  if (ga > 0) return 'conceded';
  const net = item.chancesForAfter - item.chancesAgainstAfter;
  if (item.swing >= 0.5 && net >= 2) return 'dominated';
  const defensive = lead === 'park' || lead === 'mark' || lead === 'balanced';
  if (defensive || item.chancesAgainstAfter <= item.chancesAgainstBefore) {
    if (defensive || situation === 'leading' || situation === 'cruising') return 'held';
  }
  if (item.swing <= -0.5) return 'fizzled';
  return 'quiet';
}

interface Ctx {
  /** "62분" */
  m: string;
  /** "0-1로 끌려가던 62분" (or just the minute when the score is not known) */
  at: string;
  /** 동점 / 역전 */
  turn: string;
  /** the marked player, the joker, the focus phrase, the encouragement */
  who: string;
  focus: string;
  voice: string;
  situation: NarrativeSituation;
  multi: boolean;
  /** a goal from behind: 역전골 / 동점골 / 추격골 */
  chaseGoal: string;
  /** 0-0 when the call was made (the next goal is the opener) */
  firstGoal: boolean;
  /** the report knows what the marked player did (older saves do not) */
  markKnown: boolean;
  /** the 15-minute window ran to the final whistle (only then may a line speak of the rest of the match) */
  toEnd: boolean;
}

type Line = (c: Ctx) => string;

const obj = (w: string) => josa(w, '을/를');
const subj = (w: string) => josa(w, '이/가');
const topic = (w: string) => josa(w, '은/는');
const via = (w: string) => josa(w, '으로/로');

const ALL_OUT: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  turned: [
    (c) => `${c.at}, 총공세로 끝내 ${obj(c.turn)} 만들었다`,
    (c) => `${c.m}의 승부수가 통했다. 총공세 끝에 ${c.turn}`,
    (c) => `${c.m} 라인을 끌어올린 총공세, 경기를 ${c.turn === '역전' ? '뒤집었다' : '동점으로 끌고 갔다'}`,
  ],
  scored: [
    (c) =>
      c.situation === 'level'
        ? c.firstGoal
          ? `${c.at}, 총공세에 기다리던 선제골이 나왔다`
          : `${c.at}, 총공세가 균형을 깨는 골로 이어졌다`
        : c.situation === 'trailing'
          ? `${c.at}, 총공세로 따라붙기 시작했다`
          : c.situation === 'unknown'
            ? `${c.m} 꺼내 든 총공세가 골로 이어졌다`
            : `${c.m} 고삐를 늦추지 않은 총공세, 점수 차를 더 벌렸다`,
    (c) =>
      c.situation === 'level'
        ? `균형을 깨러 나선 ${c.m}의 총공세, 골로 이어졌다`
        : c.situation === 'trailing'
          ? `${c.m}부터 몰아친 총공세, 추격골이 나왔다`
          : c.situation === 'unknown'
            ? `${c.m} 라인을 끌어올린 총공세에 골망이 흔들렸다`
            : `${c.at}에도 멈추지 않았다. 총공세로 추가골`,
  ],
  traded: [
    (c) => `${c.m} 총공세, 서로 골을 주고받는 난타전이 됐다`,
    (c) => `문을 열고 나간 ${c.m}, 골도 실점도 함께 나왔다`,
  ],
  conceded: [
    (c) => `${c.m} 총공세의 대가는 실점이었다`,
    (c) => `몰아치던 ${c.m}, 정작 골문이 열린 쪽은 우리였다`,
    (c) => `${c.at}, 승부수를 던졌다가 오히려 골을 내줬다`,
  ],
  dominated: [
    (c) => `${c.m} 총공세로 상대를 박스 앞에 가둬 놓았다`,
    (c) => `${c.m}부터 계속 두드렸다. 골만 빼고 다 나왔다`,
  ],
  fizzled: [
    (c) => `${c.m} 총공세, 골문은 좀처럼 열리지 않았다`,
    (c) => `${c.at}부터 몰아쳤지만 마무리가 따라주지 않았다`,
  ],
  quiet: [(c) => `${c.m} 총공세를 걸었지만 경기는 크게 출렁이지 않았다`],
  held: [(c) => `${c.m} 총공세를 걸고도 뒤는 뚫리지 않았다`],
};

const PARK: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  held: [
    (c) =>
      c.situation === 'cruising'
        ? `${c.at}, 문을 걸어 잠그고 실점 없이 시간을 보냈다`
        : c.situation === 'level'
          ? `${c.at}, 잠그기로 버티며 실점하지 않았다`
          : c.situation === 'trailing'
            ? `${c.at}, 잠그기로 더 벌어지는 것만은 막았다`
            : `${c.at}, 잠그기 성공. ${c.toEnd ? '남은 시간을 실점 없이 보냈다' : '한동안 골을 내주지 않았다'}`,
    (c) =>
      c.situation === 'leading' || c.situation === 'cruising'
        ? `리드를 쥔 ${c.m}, 빗장을 걸고 ${c.toEnd ? '끝까지 지켰다' : '상대를 막아섰다'}`
        : `${c.m} 라인을 내려 상대에게 골을 내주지 않았다`,
    (c) => `${c.m} 내려서서 버텼다. 골문은 ${c.toEnd ? '끝까지' : '한동안'} 열리지 않았다`,
  ],
  turned: [(c) => `${c.at}, 웅크리고 버티다 ${obj(c.turn)} 만들었다`],
  scored: [
    (c) => `${c.m} 내려선 뒤에도 우리가 골을 넣었다`,
    (c) => `빗장을 건 ${c.m}, 오히려 한 방은 우리 쪽에서 나왔다`,
  ],
  conceded: [
    (c) => `${c.m} 잠그기에도 골을 내줬다`,
    (c) => `${c.at}, 빗장을 걸었지만 틈 하나를 막지 못했다`,
  ],
  traded: [(c) => `${c.m} 잠갔지만 골은 양쪽에서 다 나왔다`],
  dominated: [(c) => `${c.m} 내려선 뒤에도 찬스는 우리가 더 많았다`],
  fizzled: [(c) => `${c.m} 내려선 뒤 상대 공세에 시달렸다`],
  quiet: [(c) => `${c.m} 잠그기, 경기는 조용히 흘러갔다`],
};

const BALANCED: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  held: [(c) => `${c.m} 템포를 되돌려 흐름을 가다듬었다`],
  turned: [(c) => `${c.m} 템포를 되돌린 뒤 ${obj(c.turn)} 만들었다`],
  scored: [(c) => `${c.m} 균형으로 돌아온 뒤 골이 나왔다`],
  conceded: [(c) => `${c.m} 템포를 되돌렸는데 골을 내줬다`],
  dominated: [(c) => `${c.m} 템포를 되돌리자 주도권이 돌아왔다`],
  traded: [(c) => `${c.m} 템포를 되돌린 뒤 골이 오갔다`],
  fizzled: [(c) => `${c.m} 템포를 되돌린 뒤 오히려 밀렸다`],
  quiet: [(c) => `${c.m} 템포를 되돌렸지만 달라진 건 없었다`],
};

const MARK: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  shutdown: [
    (c) => `${c.m} ${c.who}에게 붙인 전담 마크, 끝까지 골을 허락하지 않았다`,
    (c) => `${obj(c.who)} 꽁꽁 묶은 ${c.m}의 마크 지시`,
    (c) => `${c.m} 붙인 마크가 통했다. ${c.who}의 골은 없었다`,
  ],
  ace_scored: [
    (c) => `${c.m} 전담 마크를 붙였지만 ${topic(c.who)} 끝내 골을 넣었다`,
    (c) => `${obj(c.who)} 놓쳤다. ${c.m} 붙인 마크를 뚫고 골을 넣었다`,
  ],
  conceded: [
    (c) =>
      c.markKnown
        ? `${c.m} ${obj(c.who)} 묶었지만 다른 곳에서 틈이 났다`
        : `${c.m} ${c.who} 마크를 걸었지만 실점이 나왔다`,
    (c) =>
      c.markKnown
        ? `${topic(c.who)} 묶었는데 실점은 엉뚱한 곳에서 나왔다`
        : `${c.m} ${obj(c.who)} 막는 데 힘을 쏟다가 골을 내줬다`,
  ],
  held: [(c) => `${c.m} 에이스 마크 뒤로 실점은 없었다`],
  turned: [(c) => `${c.m} ${obj(c.who)} 묶은 사이 ${obj(c.turn)} 만들었다`],
  scored: [(c) => `${c.m} ${obj(c.who)} 묶고 나서 골이 나왔다`],
  traded: [(c) => `${c.m} ${c.who} 마크 이후 골을 주고받았다`],
  dominated: [(c) => `${c.m} ${obj(c.who)} 묶자 주도권이 넘어왔다`],
  fizzled: [(c) => `${c.m} 에이스 마크에도 상대 공세는 멈추지 않았다`],
  quiet: [(c) => `${c.m} ${c.who} 마크, 큰 장면은 나오지 않았다`],
};

const MARK_OFF: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  held: [(c) => `${c.m} 전담 마크를 풀고도 실점은 없었다`],
  conceded: [(c) => `${c.m} 마크를 푼 사이 실점이 나왔다`],
  scored: [(c) => `${c.m} 마크를 풀고 숫자를 늘리자 골이 나왔다`],
  turned: [(c) => `${c.m} 마크를 풀고 앞으로 나선 끝에 ${obj(c.turn)} 만들었다`],
  dominated: [(c) => `${c.m} 마크를 풀자 찬스가 우리 쪽으로 몰렸다`],
  traded: [(c) => `${c.m} 마크를 푼 뒤 서로 골망을 흔들었다`],
  fizzled: [(c) => `${c.m} 전담 마크를 풀었지만 흐름은 상대 쪽으로 기울었다`],
  quiet: [(c) => `${c.m} 전담 마크를 풀었다. 경기는 그대로 흘러갔다`],
};

const SUB: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  joker_goal: [
    (c) =>
      c.multi
        ? `${c.m} 투입된 ${c.who}, 들어와서 멀티골을 넣었다`
        : c.situation === 'trailing'
          ? `${c.m} 승부수 ${c.who}, 들어와서 ${obj(c.chaseGoal)} 넣었다`
          : c.situation === 'level'
            ? `${c.m} 조커 ${c.who}의 한 방이 균형을 깼다`
            : c.situation === 'unknown'
              ? `${c.m} 투입된 ${c.who}, 골로 답했다`
              : `${c.m} 투입된 ${c.who}, 추가골로 답했다`,
    (c) =>
      c.situation === 'level'
        ? c.firstGoal
          ? `${c.m} 벤치에서 나온 ${c.who}, 선제골을 넣었다`
          : `${c.m} 벤치에서 나온 ${c.who}, 균형을 깨는 골을 넣었다`
        : c.situation === 'trailing'
          ? `${c.m} 교체 카드가 맞았다. ${c.who}의 ${c.chaseGoal}`
          : c.situation === 'unknown'
            ? `${c.m} 교체 투입된 ${subj(c.who)} 골망을 흔들었다`
            : `${c.m} 교체 투입된 ${subj(c.who)} 한 골을 더 보탰다`,
  ],
  joker_assist: [
    (c) => `${c.m} 투입된 ${c.who}, 도움을 기록했다`,
    (c) => `${c.m} ${subj(c.who)} 들어가 골을 만들어 줬다`,
  ],
  turned: [(c) => `${c.m} ${c.who} 투입 뒤 ${obj(c.turn)} 만들었다`],
  scored: [(c) => `${c.m} ${c.who} 투입 뒤 골이 나왔다`],
  conceded: [(c) => `${c.m} ${c.who} 투입 뒤 실점이 나왔다`],
  dominated: [(c) => `${c.m} ${c.who} 투입 뒤 주도권을 가져왔다`],
  held: [(c) => `${c.m} ${c.who} 투입 뒤로 상대 찬스가 늘지 않았다`],
  traded: [(c) => `${c.m} ${c.who} 투입 뒤 양쪽에서 골이 터졌다`],
  fizzled: [(c) => `${c.m} ${c.who} 카드, 흐름을 돌리진 못했다`],
  quiet: [(c) => `${c.m} ${c.who} 투입, 경기 흐름은 크게 바뀌지 않았다`],
};

const FOCUS: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  turned: [(c) => `${c.at}, ${via(c.focus)} 활로를 뚫어 ${obj(c.turn)} 만들었다`],
  scored: [
    (c) => `${c.m} ${subj(c.focus)} 골로 이어졌다`,
    (c) => `${c.m} ${c.focus} 지시 뒤 골망이 흔들렸다`,
  ],
  dominated: [
    (c) => `${c.m} ${via(c.focus)} 주도권을 쥐었다`,
    (c) => `${c.m} ${c.focus} 이후 찬스가 계속 나왔다`,
  ],
  held: [
    (c) =>
      c.focus === '전방 압박'
        ? `${c.m} 전방 압박에 상대가 쉽게 올라오지 못했다`
        : c.focus === '점유 운영'
          ? `${c.m} 공을 돌리며 상대에게 틈을 주지 않았다`
          : `${c.m} ${c.focus} 뒤에도 실점 없이 버텼다`,
  ],
  conceded: [(c) => `${c.m} ${c.focus} 뒤로 빈틈이 생겼다`],
  traded: [(c) => `${c.m} ${c.focus} 이후 넣기도 하고 내주기도 했다`],
  fizzled: [(c) => `${c.m} ${obj(c.focus)} 걸었지만 결실은 없었다`],
  quiet: [(c) => `${c.m} ${c.focus}, 큰 장면으로 이어지진 않았다`],
};

const FOCUS_OFF: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  turned: [(c) => `${c.at}, 지시를 거두고 기본으로 돌아간 끝에 ${obj(c.turn)} 만들었다`],
  scored: [(c) => `${c.m} 지시를 거두자 오히려 골이 나왔다`],
  dominated: [(c) => `${c.m} 지시를 거둔 뒤 공격이 풀렸다`],
  held: [(c) => `${c.m} 지시를 거두고 실점 없이 버텼다`],
  conceded: [(c) => `${c.m} 지시를 거둔 뒤 골문이 뚫렸다`],
  traded: [(c) => `${c.m} 지시를 거둔 뒤 골이 오갔다`],
  fizzled: [(c) => `${c.m} 지시를 거둔 뒤 흐름이 나빠졌다`],
  quiet: [(c) => `${c.m} 지시를 거뒀다. 큰 변화는 없었다`],
};

const ENCOURAGE: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  turned: [(c) => `${c.at}, ${c.voice} 한마디에 선수들이 ${via(c.turn)} 답했다`],
  scored: [
    (c) => `${c.m} 터치라인의 외침이 통했다. ${c.voice} 뒤 골이 나왔다`,
    (c) => `${c.m} ${c.voice}에 선수들이 골로 답했다`,
  ],
  held: [(c) => `${c.m} ${via(c.voice)} 선수들을 다잡았다`],
  dominated: [(c) => `${c.m} ${c.voice} 뒤 선수들의 발이 다시 빨라졌다`],
  conceded: [(c) => `${c.m} ${c.voice}에도 실점을 막지 못했다`],
  traded: [(c) => `${c.m} ${c.voice} 뒤 골이 양쪽에서 나왔다`],
  fizzled: [(c) => `${c.m} ${c.voice}, 경기 흐름을 바꾸진 못했다`],
  quiet: [(c) => `${c.m} ${c.voice}, 경기는 그대로 흘러갔다`],
};

const ROLE: Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>> = {
  turned: [(c) => `${c.m} 역할을 바꾼 끝에 ${obj(c.turn)} 만들었다`],
  scored: [(c) => `${c.m} 바꾼 역할이 골로 이어졌다`],
  dominated: [(c) => `${c.m} 역할 조정 뒤 찬스를 더 많이 잡았다`],
  held: [(c) => `${c.m} 역할 조정 뒤 실점 없이 버텼다`],
  conceded: [(c) => `${c.m} 역할을 바꾼 사이 실점했다`],
  traded: [(c) => `${c.m} 역할 조정 뒤 서로 한 번씩은 웃었다`],
  fizzled: [(c) => `${c.m} 역할을 바꾼 뒤 경기가 더 꼬였다`],
  quiet: [(c) => `${c.m} 역할을 바꿨지만 흐름은 그대로였다`],
};

const LINES: Readonly<Record<NarrativeLead, Readonly<Partial<Record<NarrativeOutcome, readonly Line[]>>>>> = {
  all_out: ALL_OUT,
  park: PARK,
  balanced: BALANCED,
  mark: MARK,
  mark_off: MARK_OFF,
  sub: SUB,
  focus: FOCUS,
  focus_off: FOCUS_OFF,
  encourage: ENCOURAGE,
  role: ROLE,
};

/** every phrase there is, for the tests (josa, no machine words) */
export function listNarrativeTemplates(): { lead: NarrativeLead; outcome: NarrativeOutcome; count: number }[] {
  return (Object.keys(LINES) as NarrativeLead[]).flatMap((lead) =>
    (Object.entries(LINES[lead]) as [NarrativeOutcome, readonly Line[]][]).map(([outcome, list]) => ({
      lead,
      outcome,
      count: list.length,
    })),
  );
}

const FALLBACK: readonly Line[] = [(c) => `${c.m} 터치라인 지시, 흐름은 크게 바뀌지 않았다`];

function situationLead(item: InterventionImpactItem, situation: NarrativeSituation, minute: number): string {
  if (situation === 'unknown' || item.scoreForAt === undefined || item.scoreAgainstAt === undefined) return `${minute}분`;
  const score = `${item.scoreForAt}-${item.scoreAgainstAt}`;
  if (situation === 'trailing') return `${via(score)} 끌려가던 ${minute}분`;
  if (situation === 'level') return item.scoreForAt === 0 ? `0-0 균형이 이어지던 ${minute}분` : `${score} 팽팽하던 ${minute}분`;
  if (situation === 'cruising') return `${score} 여유 있게 앞선 ${minute}분`;
  return `${via(score)} 앞서던 ${minute}분`;
}

const fmt1 = (v: number | undefined) => (v ?? 0).toFixed(1);

function buildTags(item: InterventionImpactItem, leadLabel: string, outcome: NarrativeOutcome): NarrativeTag[] {
  const tags: NarrativeTag[] = [];
  const others = item.labels.filter((l) => l !== leadLabel);
  tags.push({ text: [leadLabel, ...others].filter(Boolean).join(' · '), tone: 'info' });
  const up = item.chancesForAfter - item.chancesAgainstAfter > item.chancesForBefore - item.chancesAgainstBefore;
  // v12.88 a call in the first minutes has no 'before' window to compare: only what came after is shown
  const hasBefore = item.windowBefore >= 3;
  tags.push({
    text: hasBefore
      ? `찬스 ${item.chancesForBefore}:${item.chancesAgainstBefore} → ${item.chancesForAfter}:${item.chancesAgainstAfter}`
      : `이후 찬스 ${item.chancesForAfter}:${item.chancesAgainstAfter}`,
    tone: up ? 'gain' : item.swing <= -0.5 ? 'cost' : 'info',
  });
  if (item.xgForAfter !== undefined && item.xgForBefore !== undefined) {
    const before = (item.xgForBefore ?? 0) - (item.xgAgainstBefore ?? 0);
    const after = (item.xgForAfter ?? 0) - (item.xgAgainstAfter ?? 0);
    tags.push({
      text: hasBefore
        ? `xG ${fmt1(item.xgForBefore)}:${fmt1(item.xgAgainstBefore)} → ${fmt1(item.xgForAfter)}:${fmt1(item.xgAgainstAfter)}`
        : `이후 xG ${fmt1(item.xgForAfter)}:${fmt1(item.xgAgainstAfter)}`,
      tone: after - before >= 0.15 ? 'gain' : after - before <= -0.15 ? 'cost' : 'info',
    });
  }
  if (item.goalsForAfter + item.goalsAgainstAfter > 0) {
    tags.push({
      text: `이후 골 ${item.goalsForAfter}:${item.goalsAgainstAfter}`,
      tone: item.goalsForAfter > item.goalsAgainstAfter ? 'gain' : item.goalsForAfter < item.goalsAgainstAfter ? 'cost' : 'info',
    });
  }
  const j = item.joker;
  if (j && j.goals + j.assists > 0) {
    const parts = [j.goals > 0 ? `${j.goals}골` : '', j.assists > 0 ? `${j.assists}도움` : ''].filter(Boolean);
    tags.push({ text: `조커 ${parts.join(' ')}`, tone: 'gain' });
  }
  if (item.mark && (outcome === 'shutdown' || outcome === 'ace_scored' || outcome === 'conceded')) {
    tags.push({
      text: `${item.mark.targetName} 이후 골 ${item.mark.targetGoalsAfter} · 찬스 ${item.mark.targetChancesAfter}`,
      tone: item.mark.targetGoalsAfter > 0 ? 'cost' : 'gain',
    });
  }
  return tags;
}

/** One touchline moment as a headline with its tags. */
export function narrateInterventionMoment(item: InterventionImpactItem): TouchlineNarrative {
  const { lead, label } = resolveLead(item);
  const situation = resolveSituation(item);
  const outcome = resolveOutcome(item, lead, situation);
  const afterFor = (item.scoreForAt ?? 0) + item.goalsForAfter;
  const afterAgainst = (item.scoreAgainstAt ?? 0) + item.goalsAgainstAfter;
  const markName = item.mark?.targetName || label.replace(/\s*마크$/, '') || '에이스';
  const jokerName = item.joker?.playerName || label.replace(/(이|가)?\s*투입$/, '') || '교체 선수';
  // `joker` counts to the final whistle, the goals around it only 15 minutes: when the two do not match we
  // cannot tell what his goal did to the score, so the line just says he scored
  const jokerGoalUnclear =
    outcome === 'joker_goal' && (item.goalsAgainstAfter > 0 || item.goalsForAfter !== item.joker?.goals);
  const c: Ctx = {
    m: `${item.minute}분`,
    at: situationLead(item, situation, item.minute),
    turn: afterFor > afterAgainst ? '역전' : '동점',
    who: lead === 'mark' ? markName : lead === 'sub' ? jokerName : '',
    focus: FOCUS_PHRASE[label] ?? (label.replace(/\s*지시$/, '') || '지시'),
    voice: label || '격려',
    situation: jokerGoalUnclear ? 'unknown' : situation,
    multi: (item.joker?.goals ?? 0) >= 2,
    chaseGoal: afterFor > afterAgainst ? '역전골' : afterFor === afterAgainst ? '동점골' : '추격골',
    firstGoal: item.scoreForAt === 0 && item.scoreAgainstAt === 0,
    markKnown: Boolean(item.mark),
    toEnd: item.windowAfter < INTERVENTION_WINDOW_MIN,
  };
  const list = LINES[lead][outcome] ?? LINES[lead].quiet ?? FALLBACK;
  const seed = hashMoment(`${item.minute}|${item.labels.join('|')}|${item.goalsForAfter}:${item.goalsAgainstAfter}`);
  const headline = pick(list, seed)(c);
  return {
    minuteInHeadline: headline.includes(`${item.minute}분`),
    lead,
    situation,
    outcome,
    tone: GOOD.has(outcome) ? 'good' : BAD.has(outcome) ? 'bad' : 'neutral',
    headline,
    tags: buildTags(item, label, outcome),
  };
}
