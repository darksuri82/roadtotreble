import { describe, expect, it } from 'vitest';
import {
  isCombinationGoal,
  keeperClaimLine,
  keeperSaveLine,
  LONG_RANGE_GOAL_M,
  liveGoalLine,
  type LiveGoalLineInput,
  liveShotDetail,
  pickLine,
  substitutionLine,
  YELLOW_CARD_LINES,
} from '../engine/matchLineBank';
import { buildLiveGoalEvent, LIVE_MOMENT_KIND_LABELS, liveGoalTag } from '../engine/pitchLiveResolve';
import matchEngineSrc from '../engine/matchEngine.ts?raw';
import { CLICHE, wrongParticle } from './newsBankLint';

const KEYS = Array.from({ length: 160 }, (_, i) => `m${i * 7}:${i}`);
const NAMES = ['사카', '손흥민', '홀란', '비르츠', '알바레스', '김민재'];
/** Every wording a caller can get, over many matches. */
const pool = (make: (key: string, name: string, other: string) => string) =>
  new Set(KEYS.map((k, i) => make(k, NAMES[i % NAMES.length], NAMES[(i + 1) % NAMES.length])));

/** 이/가 · 을/를 · 은/는 after a name has to fit its last letter. */
function particleSlips(line: string): string[] {
  const out: string[] = [];
  for (const name of NAMES) {
    const closed = (name.charCodeAt(name.length - 1) - 0xac00) % 28 !== 0;
    for (const m of line.matchAll(new RegExp(`${name}(이|가|은|는|을|를)(?=[ ,.!])`, 'g'))) {
      if ('이은을'.includes(m[1]) !== closed) out.push(m[0]);
    }
  }
  return out;
}
const clean = (line: string) => {
  expect(line).not.toMatch(CLICHE);
  expect(line).not.toMatch(/undefined|NaN|\bAI\b|봇|컴퓨터|프레임|[—–]/);
  expect(wrongParticle(line), line).toBeUndefined();
  expect(particleSlips(line), line).toEqual([]);
};

describe('v15.5 the record reads differently from match to match', () => {
  it('bookings, saves and substitutions have several wordings, always the same one for the same moment', () => {
    expect(new Set(YELLOW_CARD_LINES).size).toBe(YELLOW_CARD_LINES.length);
    expect(new Set(KEYS.map((k) => pickLine(k, YELLOW_CARD_LINES))).size).toBe(YELLOW_CARD_LINES.length);
    expect(pickLine('a:1', YELLOW_CARD_LINES)).toBe(pickLine('a:1', YELLOW_CARD_LINES));
    for (const line of YELLOW_CARD_LINES) clean(`사카, ${line}`);
    const saves = pool((k, n) => keeperSaveLine(k, n));
    const subs = pool((k, a, b) => substitutionLine(k, a, b));
    expect(new Set(KEYS.map((k) => keeperSaveLine(k, '라야'))).size).toBeGreaterThanOrEqual(7);
    expect(new Set(KEYS.map((k) => substitutionLine(k, '사카', '트로사르'))).size).toBe(5);
    for (const line of [...saves, ...subs, keeperSaveLine('x', undefined)]) clean(line);
    // the record never names one wording for every booking again
    expect(matchEngineSrc).toContain('YELLOW_CARD_LINES');
    expect(matchEngineSrc).not.toContain('후반전에는 더욱');
  });

  it('a goal is told as it was scored', () => {
    const goal = (over: Partial<LiveGoalLineInput>) => pool((key, scorer, assist) => liveGoalLine({ key, scorer, assist, finish: 'plain', ...over }));
    const kinds: Array<[Partial<LiveGoalLineInput>, RegExp]> = [
      [{ finish: 'round' }, /키퍼/],
      [{ finish: 'chip' }, /칩슛|띄워|찍어/],
      [{ finish: 'header' }, /헤더|머리/],
      [{ beaten: 3 }, /3명/],
      [{ passes: 5, firstTime: 3 }, /원터치|패스 5번|주고받다/],
      [{ distM: LONG_RANGE_GOAL_M + 4 }, /중거리|먼 거리|박스 밖/],
      [{ finish: 'one_on_one' }, /수비 뒤|키퍼/],
      [{}, /골/],
    ];
    const all = new Set<string>();
    for (const [over, says] of kinds) {
      const lines = goal(over);
      for (const line of lines) {
        expect(line).toMatch(says);
        clean(line);
        all.add(line);
      }
    }
    for (const line of goal({ assist: undefined })) clean(line);
    expect(all.size).toBeGreaterThan(60);
    expect([isCombinationGoal(3, 2), isCombinationGoal(3, 1), isCombinationGoal(2, 2)]).toEqual([true, false, false]);
  });

  it('a shot that stays out names what it was', () => {
    for (const result of ['save', 'block', 'woodwork', 'wide'] as const) {
      const shot = (key: string, more: Partial<Parameters<typeof liveShotDetail>[0]> = {}) => liveShotDetail({ key, result, finish: 'plain', distM: 14, ...more });
      const lines = new Set(KEYS.flatMap((k, i) => [shot(k), shot(k, { keeper: NAMES[i % NAMES.length] }), shot(k, { held: true })]));
      expect(lines.size).toBeGreaterThanOrEqual(4);
      // one half's record does not repeat itself while there is another way to say it
      const halves = ([1, 2] as const).map((half) => {
        const used: string[] = [];
        for (let i = 0; i < (result === 'save' ? 4 : 2); i += 1) used.push(shot('a|b', { keeper: '라야', used, half }));
        return used;
      });
      expect(new Set(halves.flat()).size).toBe(halves.flat().length);
      for (const line of lines) {
        clean(line);
        expect(line.endsWith('니다.'), line).toBe(true);
        // a save says that it was one, not only that he went the right way
        if (result === 'save') expect(line).toMatch(/(막습니다|막아냅니다|지켜냅니다|안습니다|잡아냅니다|잡습니다)\.$/);
      }
    }
    // a defender in the way of it: he was not alone with the keeper
    expect(KEYS.every((key) => !liveShotDetail({ key, result: 'block', finish: 'one_on_one', distM: 10 }).includes('1대1'))).toBe(true);
    const claims = pool((key, runner, keeper) => keeperClaimLine(key, keeper, runner));
    expect(claims.size).toBeGreaterThan(NAMES.length);
    for (const line of claims) clean(line);
    expect(liveShotDetail({ key: 'k', result: 'save', finish: 'chip', distM: 12, keeper: '라야' })).toMatch(/^칩슛, 라야가 /);
    expect(liveShotDetail({ key: 'k', result: 'wide', finish: 'one_on_one', distM: 10 })).toMatch(/^1대1 슈팅/);
    expect(liveShotDetail({ key: 'k', result: 'wide', finish: 'plain', distM: LONG_RANGE_GOAL_M + 2 })).toMatch(/^중거리 슈팅/);
  });

  it('the slow-motion and the goal banner say what happened, and half time shows the score', () => {
    expect(LIVE_MOMENT_KIND_LABELS.one_v_one).toBe('1대1 찬스');
    expect(LIVE_MOMENT_KIND_LABELS.box_combo).toBe('원터치 연계');
    expect(typeof buildLiveGoalEvent).toBe('function');
    expect(typeof liveGoalTag).toBe('function');
    expect(matchEngineSrc).toMatch(/전반전 종료! \$\{homeClub\.shortName\} \$\{/);
  });
});
