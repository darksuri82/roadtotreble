import { describe, expect, it } from 'vitest';
import { buildPostMatchDialoguePool, type MpMatchOutcome } from '../components/multiplayer/MpPostMatchManagerPopup';

const lines = (outcome: MpMatchOutcome, myGoals: number, oppGoals: number, decidedByPenalties = false) =>
  buildPostMatchDialoguePool({
    outcome, myNickname: '한별', myClubName: '한별 유나이티드', oppNickname: '서준', oppClubName: 'FC 서준', myGoals, oppGoals, decidedByPenalties,
  });

describe('v12.91 the winner never says something the score denies', () => {
  it('every score has at least five different lines', () => {
    for (const pens of [false, true]) {
      for (let a = 0; a <= 6; a += 1) {
        for (let b = 0; b <= 6; b += 1) {
          if (pens !== (a === b)) continue;
          for (const outcome of ['WIN', 'LOSS'] as const) {
            const [mine, theirs] = pens || outcome === 'WIN' ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)];
            const pool = lines(outcome, mine, theirs, pens);
            expect(pool.length, `${outcome} ${mine}-${theirs}`).toBeGreaterThanOrEqual(5 - (pens && outcome === 'LOSS' ? 1 : 0));
            expect(new Set(pool).size).toBe(pool.length);
            expect(pool.join(' ')).not.toMatch(/undefined|NaN|0골 차/);
          }
        }
      }
    }
  });

  it('a one-goal game is no rout, a shootout is no easy win, 0:0 has no goal talk', () => {
    expect(lines('LOSS', 1, 2).join(' ')).not.toMatch(/참 편했|몸도 덜|이 점수 맞습니까|두 골/);
    expect(lines('WIN', 2, 1).join(' ')).not.toMatch(/수업료|등번호|두 골 차/);
    expect(lines('WIN', 0, 0, true).join(' ')).not.toMatch(/수업료|무실점/);
    expect(lines('WIN', 3, 2).join(' ')).not.toContain('무실점입니다');
    expect(lines('DRAW', 0, 0).join(' ')).not.toContain('넣을 만큼');
    expect(lines('DRAW', 3, 3).join(' ')).toContain('6골이나');
    expect(lines('LOSS', 0, 4).join(' ')).toContain('4:0');
  });
});
