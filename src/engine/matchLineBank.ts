/**
 * v15.5 the record's short lines, several wordings each. The wording is read from the moment itself
 * (match, minute, man), so the same record always reads the same and no result roll is spent on it.
 */
import { josa } from '../utils/josa';

function hashText(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  return h >>> 0;
}

/** One of `lines`, always the same one for the same key. */
export function pickLine(key: string, lines: readonly string[]): string {
  return lines[hashText(key) % lines.length];
}

/**
 * One of `lines` that this half has not used yet (`used`: what its record already says). `matchKey` is the
 * match, and the second half starts half a pool further on, so the two halves do not repeat each other
 * either until the pool is nearly spent.
 */
export function pickFreshLine(matchKey: string, lines: readonly string[], used: readonly string[], half: 1 | 2 = 1): string {
  const start = hashText(matchKey) + (half === 2 ? Math.floor(lines.length / 2) : 0);
  const order = lines.map((_, i) => lines[(start + i) % lines.length]);
  return order.find((line) => !used.some((u) => u.endsWith(line))) ?? order[used.length % order.length];
}

/** Bookings: the man's name goes in front of these. */
export const YELLOW_CARD_LINES: readonly string[] = [
  '거친 태클로 경고를 받습니다.',
  '역습을 끊는 반칙으로 경고를 받습니다.',
  '뒤에서 걸어 넘어뜨려 경고를 받습니다.',
  '유니폼을 잡아당겨 경고를 받습니다.',
  '판정에 항의하다 경고를 받습니다.',
  '늦은 발이 들어가 경고를 받습니다.',
  '공중볼을 다투다 팔을 써서 경고를 받습니다.',
  '프리킥을 막아서다 경고를 받습니다.',
  '돌파하는 선수의 발을 걸어 경고를 받습니다.',
  '반칙이 쌓여 경고를 받습니다.',
  '몸으로 밀어 넘어뜨려 경고를 받습니다.',
  '빠져나가는 선수를 붙잡아 경고를 받습니다.',
];

export function keeperSaveLine(key: string, keeperName: string | undefined): string {
  if (!keeperName) return pickLine(key, ['골키퍼의 결정적인 선방!', '골키퍼가 몸을 날려 막아냅니다.', '골키퍼가 손끝으로 쳐냅니다.']);
  const ga = josa(keeperName, '이/가');
  return pickLine(key, [
    `${keeperName}, 결정적인 선방!`,
    `${ga} 몸을 날려 막아냅니다.`,
    `${ga} 손끝으로 쳐냅니다.`,
    `구석으로 가는 공을 ${ga} 걷어냅니다.`,
    `${ga} 각을 좁히고 나와 막습니다.`,
    `가까운 거리 슈팅, ${keeperName}의 반사 신경이 먼저입니다.`,
    `${ga} 낮게 깔린 슈팅을 끌어안습니다.`,
    `골대 안쪽으로 향한 공, ${ga} 쳐냅니다.`,
  ]);
}

/** `side`: the other team's short name, written in front of its changes. */
export function substitutionLine(key: string, outName: string, inName: string, side?: string): string {
  const outGa = josa(outName, '이/가');
  const inGa = josa(inName, '이/가');
  if (side) {
    return pickLine(key, [
      `${side} 교체 ${outName} → ${inName}`,
      `${side} 교체, ${outGa} 나오고 ${inGa} 들어갑니다.`,
      `${side} 벤치가 움직입니다. ${outName} 대신 ${inName}.`,
      `${side}, ${outName}의 자리에 ${josa(inName, '을/를')} 넣습니다.`,
    ]);
  }
  return pickLine(key, [
    `교체 ${outName} → ${inName}`,
    `${outGa} 나오고 ${inGa} 들어갑니다.`,
    `벤치가 움직입니다. ${outName} 대신 ${inName}.`,
    `${inGa} 몸을 풀고 들어갑니다. ${josa(outName, '은/는')} 벤치로.`,
    `${outName}의 자리를 ${inGa} 이어받습니다.`,
  ]);
}

export interface LiveGoalLineInput {
  key: string;
  scorer: string;
  assist?: string;
  /** what the strike was: a header, a chip, round the keeper, one on one with him, a plain one */
  finish: 'plain' | 'header' | 'one_on_one' | 'chip' | 'round';
  /** men beaten on the run that ended in it (2 or more) */
  beaten?: number;
  /** passes strung together before it / how many of them were played first time */
  passes?: number;
  firstTime?: number;
  /** how far out it was struck (m) */
  distM?: number;
  deflected?: boolean;
}

/** A move counts as a combination goal from this many passes, this many of them first time. */
export const COMBINATION_GOAL_MIN_PASSES = 3;
export const COMBINATION_GOAL_MIN_FIRST_TIME = 2;
/** ... and as a long build-up from this many passes. */
export const LONG_MOVE_GOAL_MIN_PASSES = 6;
/** Real metres from which a goal is a long-range one. */
export const LONG_RANGE_GOAL_M = 20;

export function isCombinationGoal(passes: number, firstTime: number): boolean {
  return passes >= COMBINATION_GOAL_MIN_PASSES && firstTime >= COMBINATION_GOAL_MIN_FIRST_TIME;
}

/** The goal as the record tells it: what really happened on the pitch picks the pool. */
export function liveGoalLine(p: LiveGoalLineInput): string {
  const { key, scorer, assist } = p;
  const sGa = josa(scorer, '이/가');
  const aGa = assist ? josa(assist, '이/가') : '';
  const beaten = p.beaten ?? 0;
  const passes = p.passes ?? 0;
  const firstTime = p.firstTime ?? 0;
  if (p.finish === 'round') {
    return pickLine(key, [
      `${sGa} 키퍼까지 제치고 빈 골문에 넣습니다. 골!`,
      `${scorer}, 나온 키퍼를 돌아 나가 밀어 넣습니다. 골!`,
      `키퍼가 먼저 넘어졌습니다. ${sGa} 빈 골문으로 굴려 넣습니다. 골!`,
    ]);
  }
  if (beaten >= 2) {
    return pickLine(key, [
      `수비 ${beaten}명을 연달아 제친 ${scorer}의 슈팅, 골!`,
      `${sGa} 수비 ${beaten}명 사이를 혼자 뚫고 넣습니다. 골!`,
      `수비 ${beaten}명을 차례로 벗겨 낸 ${scorer}, 골!`,
    ]);
  }
  if (p.finish === 'chip') {
    return pickLine(key, [
      `${scorer}의 칩슛이 키퍼 머리 위를 넘어갑니다. 골!`,
      `키퍼가 나온 것을 본 ${scorer}, 살짝 띄워 넣습니다. 골!`,
      `${sGa} 툭 찍어 올린 공이 골문 안에 떨어집니다. 골!`,
    ]);
  }
  if (isCombinationGoal(passes, firstTime)) {
    return pickLine(key, [
      `원터치 패스 ${firstTime}번에 수비가 무너집니다. ${scorer}, 골!`,
      `패스 ${passes}번 끝에 수비가 열렸습니다. 마무리는 ${scorer}, 골!`,
      assist
        ? `원터치로 돌던 공을 ${aGa} 내주고 ${sGa} 넣습니다. 골!`
        : `원터치로 돌던 공을 ${sGa} 마무리합니다. 골!`,
      `서로 주고받다 어느새 골문 앞, ${sGa} ${p.finish === 'header' ? '머리로' : '차'} 넣습니다. 골!`,
    ]);
  }
  if (p.finish === 'header') {
    return pickLine(
      key,
      assist
        ? [`${josa(assist, '이/가')} 올린 공을 ${sGa} 머리로 넣습니다. 골!`, `${assist}의 패스, ${scorer}의 헤더, 골!`, `${sGa} 수비보다 높이 떴습니다. 헤더 골!`]
        : [`${scorer}의 헤더, 골!`, `${sGa} 수비보다 높이 떴습니다. 헤더 골!`],
    );
  }
  if (p.finish === 'one_on_one') {
    return pickLine(
      key,
      assist
        ? [
            `${assist}의 패스 한 번에 수비 뒤가 열렸습니다. ${scorer}, 골!`,
            `${sGa} 키퍼와의 1대1을 놓치지 않습니다. 골!`,
            `수비 뒤로 빠져나간 ${scorer}, 침착하게 넣습니다. 골!`,
            `${aGa} 찔러 준 공, ${sGa} 키퍼 옆으로 밀어 넣습니다. 골!`,
          ]
        : [
            `${sGa} 키퍼와의 1대1을 놓치지 않습니다. 골!`,
            `혼자 치고 나간 ${scorer}, 침착하게 넣습니다. 골!`,
            `${sGa} 키퍼를 보고 구석으로 굴려 넣습니다. 골!`,
          ],
    );
  }
  if (p.deflected) {
    return pickLine(key, [`${scorer}의 굴절된 슈팅, 골!`, `${scorer}의 슈팅이 맞고 굴절돼 들어갑니다. 골!`]);
  }
  if ((p.distM ?? 0) >= LONG_RANGE_GOAL_M) {
    return pickLine(key, [
      `${scorer}의 중거리 슈팅이 그대로 꽂힙니다. 골!`,
      `먼 거리에서 때린 ${scorer}, 골!`,
      `${sGa} 박스 밖에서 과감하게 때려 넣습니다. 골!`,
    ]);
  }
  if (passes >= LONG_MOVE_GOAL_MIN_PASSES) {
    return pickLine(key, [`패스 ${passes}번을 이어 만든 골입니다. 마무리는 ${scorer}.`, `공을 오래 돌리다 빈틈을 찾았습니다. ${scorer}, 골!`]);
  }
  return pickLine(
    key,
    assist
      ? [
          `${assist}의 패스를 받은 ${scorer}의 슈팅, 골!`,
          `${aGa} 내주고 ${sGa} 넣습니다. 골!`,
          `${assist}의 패스가 정확했습니다. ${scorer}, 골!`,
          `${aGa} 만들어 준 기회, ${sGa} 차 넣습니다. 골!`,
          `${scorer}, 골! 도움은 ${assist}.`,
        ]
      : [`${scorer}의 슈팅, 골!`, `${sGa} 망설이지 않고 때려 넣습니다. 골!`, `${sGa} 틈을 놓치지 않고 차 넣습니다. 골!`, `${scorer}의 발끝에서 골이 나옵니다!`],
  );
}

export type LiveShotOutcome = 'save' | 'block' | 'woodwork' | 'wide';

const KEEPER_STOP_TAILS: readonly string[] = [
  '막아냅니다.',
  '몸을 날려 막습니다.',
  '손을 뻗어 막습니다.',
  '끝까지 보고 막아냅니다.',
  '방향을 읽고 막습니다.',
  '골문을 지켜냅니다.',
  '물러서지 않고 막습니다.',
  '먼저 움직여 막습니다.',
];
/** ... and when it ended up in his hands. */
const KEEPER_HOLD_TAILS: readonly string[] = ['품에 안습니다.', '그대로 잡아냅니다.', '두 손으로 잡습니다.', '가볍게 잡습니다.'];
const SHOT_MISS_TAILS: Readonly<Record<Exclude<LiveShotOutcome, 'save'>, readonly string[]>> = {
  block: ['수비 몸에 막힙니다.', '수비가 몸을 던져 막습니다.', '수비 발에 걸립니다.', '수비에 막혀 튕겨 나옵니다.'],
  woodwork: ['골대를 때립니다.', '골대를 맞고 나옵니다.', '골대가 막아섭니다.', '골대에 막힙니다.'],
  wide: ['골문 옆으로 나갑니다.', '살짝 빗나갑니다.', '골문을 벗어납니다.', '아쉽게 옆으로 흐릅니다.'],
};

/** The keeper takes the ball off the feet of the man running at him: no shot, but not a thing to leave out. */
export function keeperClaimLine(key: string, keeper: string, runner: string): string {
  const ga = josa(keeper, '이/가');
  return pickLine(key, [`${ga} 뛰어나와 ${runner}의 발밑에서 공을 덮칩니다.`, `${ga} 먼저 나와 ${runner}의 공을 낚아챕니다.`, `골문 앞의 ${runner}, ${keeper}에게 걸립니다.`]);
}

/** A live shot that did not go in, after the shooter's name ("…의 슈팅, …"). The keeper is called by his name. */
export function liveShotDetail(p: {
  /** the match, the same for both halves */
  key: string;
  result: LiveShotOutcome;
  finish: LiveGoalLineInput['finish'];
  distM: number;
  half?: 1 | 2;
  keeper?: string;
  /** the keeper has it in his hands */
  held?: boolean;
  /** what this half's record already says */
  used?: readonly string[];
}): string {
  const { key, finish } = p;
  const used = p.used ?? [];
  // a defender threw himself in front of it: he was not alone with the keeper any more
  const alone = finish === 'one_on_one' && p.result !== 'block';
  const shot =
    finish === 'chip' ? '칩슛' : finish === 'header' ? '헤더' : alone ? '1대1 슈팅' : p.distM >= LONG_RANGE_GOAL_M ? '중거리 슈팅' : '슈팅';
  if (p.result !== 'save') return `${shot}, ${pickFreshLine(key, SHOT_MISS_TAILS[p.result], used, p.half)}`;
  const tail = pickFreshLine(key, p.held ? KEEPER_HOLD_TAILS : KEEPER_STOP_TAILS, used, p.half);
  return `${shot}, ${p.keeper ? josa(p.keeper, '이/가') : '골키퍼가'} ${tail}`;
}
