import { describe, expect, it } from 'vitest';
import { fitsMatch } from '../data/news/cues';
import { ANALYST_COMMENTS, FAN_COMMENTS, MEME_COMMENTS, RIVAL_COMMENTS } from '../data/news/matchComments';
import type { MatchComment, StoryContext, StoryCue } from '../types/storyContext';
import { fuzzMatch } from './storyFuzz';

const MATCHES = Array.from({ length: 6000 }, (_, i) => fuzzMatch(40_001 + i));
const ALL: readonly MatchComment[] = [...FAN_COMMENTS, ...RIVAL_COMMENTS, ...ANALYST_COMMENTS, ...MEME_COMMENTS];
const BY_ID = new Map(ALL.map((e) => [e.id, e]));

/** Every line of `entries` that is true for one of `pool`, at most `perEntry` of each */
function linesOf(entries: readonly MatchComment[], pool: readonly StoryContext[], perEntry = 60) {
  return entries.flatMap((entry) => {
    const lines: Array<{ entry: MatchComment; c: StoryContext; text: string }> = [];
    for (const c of pool) {
      if (lines.length >= perEntry) break;
      if (fitsMatch(entry, c)) lines.push({ entry, c, text: entry.text(c) });
    }
    return lines;
  });
}
const tell = (lines: ReturnType<typeof linesOf>): string[] => lines.slice(0, 12).map((l) => `${l.entry.id}: ${l.text} (${l.c.score})`);

describe('v13.1.0 경기 댓글', () => {
  it('상대 팬 댓글은 어느 팀 팬인지 그 줄 안에서 드러나고, 시작하는 말이 고르게 섞여 있다', () => {
    const lines = linesOf(RIVAL_COMMENTS, MATCHES);
    expect(new Set(lines.map((l) => l.entry.id)).size).toBe(RIVAL_COMMENTS.length);
    expect(tell(lines.filter((l) => !l.text.includes(l.c.opp)))).toEqual([]);
    const sameStart = RIVAL_COMMENTS.filter((e) => {
      const c = MATCHES.find((x) => fitsMatch(e, x));
      return c !== undefined && e.text(c).replace(/^ㄴ /, '').startsWith(`${c.opp} 팬인데`);
    });
    expect(sameStart.length * 5).toBeLessThan(RIVAL_COMMENTS.length);
  });

  it('답글은 있는 댓글에만, 같은 주제의 다른 목소리에게만 단다', () => {
    const wrong: string[] = [];
    for (const e of ALL) {
      if (e.answers && (!e.reply || e.answers.length === 0 || new Set(e.answers).size !== e.answers.length)) wrong.push(`${e.id}: answers`);
      for (const id of e.answers ?? []) {
        const above = BY_ID.get(id);
        if (!above || above.reply || above.on !== e.on || above.voice === e.voice) wrong.push(`${e.id} -> ${id}`);
        else if (!MATCHES.some((c) => fitsMatch(e, c) && fitsMatch(above, c))) wrong.push(`${e.id} never meets ${id}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(tell(linesOf(ALL, MATCHES, 3).filter((l) => l.text.startsWith('ㄴ ') !== (l.entry.reply === true)))).toEqual([]);
  });

  it('자주 나오는 경기 양상에는 네 목소리의 댓글이 넉넉하다', () => {
    const least: Partial<Record<StoryCue, number>> = {
      loss: 50, win: 48, close_loss: 36, narrow: 40, score_draw: 40, heavy_loss: 36, two_up: 34, rout: 34, goalless: 34, europe: 38, clean: 20, winless: 18, draw: 12, any: 13,
    };
    const thin = Object.entries(least).filter(([cue, n]) => ALL.filter((e) => e.on === cue).length < n);
    expect(thin).toEqual([]);
    for (const cue of Object.keys(least)) expect(new Set(ALL.filter((e) => e.on === cue).map((e) => e.voice)).size, cue).toBe(4);
  });

  it('연승과 무승을 세는 줄은 리그 이야기라고 말한다', () => {
    const runOf: Partial<Record<StoryCue, (c: StoryContext) => number>> = {
      win_run: (c) => c.winRun,
      unbeaten: (c) => c.unbeatenRun,
      loss_run: (c) => c.lossRun,
      winless: (c) => c.winlessRun,
    };
    const counted = linesOf(ALL.filter((e) => runOf[e.on]), MATCHES).filter((l) => new RegExp(`(^|\\D)${runOf[l.entry.on]!(l.c)}(연|경기|번)`).test(l.text));
    expect(counted.length).toBeGreaterThan(300);
    // the driving test is a joke about the count, not a claim about the table
    expect(tell(counted.filter((l) => !l.text.includes('리그') && l.entry.id !== 'cm-winless-4'))).toEqual([]);
  });

  it('같은 리그 팀을 만난 챔스 밤에는 외국 팀 농담을 하지 않는다', () => {
    const near = MATCHES.filter((c) => c.sameLeague);
    expect(near.length).toBeGreaterThan(50);
    const lines = linesOf(ALL, near);
    expect(tell(lines.filter((l) => /통역|번역|여권|시차|기내|보안 검색|발음|지도 찾아|현지|멀리서/.test(l.text)))).toEqual([]);
    expect(lines.filter((l) => l.entry.fits && !l.entry.fits({ ...l.c, sameLeague: undefined })).length).toBeGreaterThan(20);
  });

  it('승부차기까지 간 컵 경기에는 비긴 이야기를 하지 않는다', () => {
    const cupDraws = MATCHES.filter((c) => c.comp === 'cup' && c.result === 'D');
    expect(cupDraws.length).toBeGreaterThan(50);
    const lines = linesOf(ALL, cupDraws);
    expect(new Set(lines.map((l) => l.entry.voice)).size).toBe(4);
    expect(tell(lines.filter((l) => l.entry.voice !== 'analyst' && l.entry.on !== 'any' && l.entry.on !== 'cup_tie'))).toEqual([]);
    expect(tell(lines.filter((l) => /비겼|비긴|비겨|무승부|1점|이긴 팀이/.test(l.text)))).toEqual([]);
  });

  it('욕으로 읽히는 말, 소수점이 남은 횟수, 옛 제자의 세리머니를 부정하는 말이 없다', () => {
    const lines = linesOf(ALL, MATCHES);
    expect(tell(lines.filter((l) => /뒤지|뒤진|뒤질|뒤짐|뒤졌/.test(l.text)))).toEqual([]);
    expect(tell(lines.filter((l) => /\.0(번|개|골|점)|(^|\D)0번|undefined|NaN/.test(l.text)))).toEqual([]);
    expect(tell(lines.filter((l) => l.entry.on.startsWith('ex_') && /세리머니|기뻐하지|좋아하지(도|는)? 않/.test(l.text)))).toEqual([]);
  });

  it('자책골로 진 날에는 상대 선수의 결승골이라고 하지 않는다', () => {
    const own = MATCHES.filter((c) => c.result === 'L' && c.them - c.us === 1 && c.oppGoals[c.us].ownGoal);
    expect(own.length).toBeGreaterThan(20);
    const lines = linesOf(ALL.filter((e) => e.on === 'close_loss'), own);
    expect(tell(lines.filter((l) => l.text.includes(`${l.c.opp} 결승골`)))).toEqual([]);
    expect(lines.some((l) => l.text.includes('자책골이 결승골'))).toBe(true);
  });

  it('퇴장 뒤의 득점과 분위기는 그 뒤에 일어난 일과 맞는다', () => {
    const sentOff = MATCHES.filter((c) => c.redThem.length > 0);
    const since = (c: StoryContext, goals: StoryContext['goals']): number => goals.filter((g) => g.minute > c.redThem[0].minute).length;
    const lines = linesOf(ALL.filter((e) => e.on === 'red_them'), sentOff, 200);
    expect(new Set(lines.map((l) => l.entry.id)).size).toBeGreaterThanOrEqual(9);
    const worth = lines.filter((l) => l.text.includes('한 명 많은 값'));
    expect(worth.length).toBeGreaterThan(0);
    expect(tell(worth.filter((l) => l.c.result === 'L' || since(l.c, l.c.goals) <= since(l.c, l.c.oppGoals)))).toEqual([]);
    expect(tell(lines.filter((l) => l.text.includes('우리가 더 당황') && since(l.c, l.c.goals) > 0))).toEqual([]);
  });

  it('순위표 이야기는 그 팀이 바라보는 자리로 한다: 10위 밖에서 4위를, 6위 밖에서 선두를 말하지 않는다', () => {
    const league = MATCHES.filter((c) => c.comp === 'league' && c.rank !== undefined);
    const lines = linesOf(ALL, league, 400);
    expect(lines.some((l) => /4위(랑|와|까지) 승점/.test(l.text))).toBe(true);
    expect(tell(lines.filter((l) => /(?<!\d)4위(랑|와|까지) 승점/.test(l.text) && l.c.rank! > 10))).toEqual([]);
    expect(tell(lines.filter((l) => /선두와|1위랑/.test(l.text) && l.c.rank! > 6))).toEqual([]);
    const unsafe = lines.filter((l) => l.text.includes('강등권 밖'));
    expect(unsafe.length).toBeGreaterThan(0);
    expect(tell(unsafe.filter((l) => l.c.rank! <= l.c.size - 3 || -l.c.dropGap! > l.c.left * 3))).toEqual([]);
  });

  it('이름이나 위치를 모르는 척하는 농담은 처음 만난 날에만 한다', () => {
    const naive = /발음 연습|이름 외우고 간다|지도 찾아본/;
    const abroad = MATCHES.filter((c) => c.comp === 'ucl' && !c.sameLeague);
    const lines = linesOf(ALL, abroad, 400).filter((l) => naive.test(l.text));
    expect(new Set(lines.map((l) => l.entry.id)).size).toBe(3);
    expect(tell(lines.filter((l) => (l.c.rivalry?.p ?? 1) > 1))).toEqual([]);
    const oldSave = lines.flatMap((l) => (l.c.rivalry ? [{ ...l, c: { ...l.c, rivalry: { ...l.c.rivalry, since: 2 as const } } }] : []));
    expect(oldSave.length).toBeGreaterThan(0);
    expect(tell(oldSave.filter((l) => fitsMatch(l.entry, l.c)))).toEqual([]);
  });

  it('이긴 1차전 뒤에는 2차전에 꼭 필요한 만큼만 말한다', () => {
    const lines = linesOf(ANALYST_COMMENTS.filter((e) => e.on === 'ko_first'), MATCHES.filter((c) => c.ko?.leg === 1 && c.result === 'W'), 200);
    const lead = (l: (typeof lines)[number]): number => l.c.us - l.c.them;
    const enough = lines.filter((l) => l.text.includes('비기기만 해도'));
    const spare = lines.filter((l) => l.text.includes('져도'));
    expect(enough.length).toBeGreaterThan(0);
    expect(spare.length).toBeGreaterThan(0);
    expect(tell(enough.filter((l) => lead(l) !== 1))).toEqual([]);
    expect(tell(spare.filter((l) => lead(l) < 2 || !l.text.includes(`${lead(l)}골 차로 져도 연장`)))).toEqual([]);
  });

  it('번호표 농담은 두 팀 사이의 자리 수와 맞는다', () => {
    const ticket = BY_ID.get('cm-duel-1')!;
    const won = MATCHES.find((c) => c.duel && c.result === 'W')!;
    const say = (rank: number, oppRank: number): string | null => {
      const c = { ...won, rank, oppRank };
      return fitsMatch(ticket, c) ? ticket.text(c) : null;
    };
    expect(say(2, 3)).toContain('우리 다음 번호');
    expect(say(2, 6)).toContain('우리 뒤로 4번째');
    expect(say(2, 6)).not.toContain('다음 번호');
    expect(say(3, 2)).toBeNull();
  });

  it('앞서다가 진 경기에서 오래 지켰다고 하지 않고, 적은 시각은 첫 골과 결승골이다', () => {
    const lines = linesOf([BY_ID.get('ca-thrown-1')!], MATCHES, 200);
    /** the last goal that broke a level score */
    const decider = (c: StoryContext): number => {
      let lead = 0;
      let minute = 0;
      for (const g of [...c.goals.map((x) => ({ m: x.minute, by: 1 })), ...c.oppGoals.map((x) => ({ m: x.minute, by: -1 }))].sort((a, b) => a.m - b.m || b.by - a.by)) {
        if (lead === 0) minute = g.m;
        lead += g.by;
      }
      return minute;
    };
    expect(lines.length).toBeGreaterThan(20);
    expect(tell(lines.filter((l) => /지켜|지키|뒤집힘/.test(l.text)))).toEqual([]);
    expect(tell(lines.filter((l) => !l.text.startsWith(`${l.c.goals[0].minute}분`) || !l.text.includes(`${decider(l.c)}분에 결승골`)))).toEqual([]);
  });

  it('숫자를 세는 댓글은 연장전, 단판과 두 경기 합계, 컵에서 만난 날까지 맞는다', () => {
    const long = linesOf(ANALYST_COMMENTS, MATCHES.filter((c) => [...c.goals, ...c.oppGoals].some((g) => g.minute > 90)), 200);
    expect(long.length).toBeGreaterThan(200);
    expect(tell(long.filter((l) => /90분 동안|전후반/.test(l.text)))).toEqual([]);
    const lines = linesOf(ANALYST_COMMENTS, MATCHES, 400);
    expect(tell(lines.filter((l) => l.text.includes('비긴 경기로') && l.c.points === undefined))).toEqual([]);
    const twice = lines.filter((l) => l.text.includes('두 번 다'));
    expect(new Set(twice.map((l) => l.entry.id)).size).toBeGreaterThanOrEqual(3);
    expect(tell(twice.filter((l) => !l.text.includes('리그')))).toEqual([]);
    const never = lines.filter((l) => l.text.includes('이긴 적은 아직 없음'));
    expect(never.length).toBeGreaterThan(0);
    expect(tell(never.filter((l) => l.c.rivalry!.w + l.c.rivalry!.koWon > 0))).toEqual([]);
    expect(tell(lines.filter((l) => l.text.includes('한 명 많았는데') && !l.text.includes('우리 골이 없음')))).toEqual([]);
    expect(tell(linesOf(ALL, MATCHES).filter((l) => l.text.includes('골 득실')))).toEqual([]);
  });

  it('답글은 윗줄에 없는 이야기를 꺼내거나 윗줄을 되풀이하지 않는다', () => {
    const asleep = BY_ID.get('cm-close_loss-6')!;
    const above = (asleep.answers ?? []).map((id) => {
      const c = MATCHES.find((x) => fitsMatch(BY_ID.get(id)!, x))!;
      return BY_ID.get(id)!.text(c);
    });
    expect(above.length).toBeGreaterThanOrEqual(3);
    // each of them speaks of the last minutes, of bed or of the goal that ended it
    expect(above.filter((text) => !/막판|이불|누워서|후반|그 뒤로/.test(text))).toEqual([]);
    const echo = ALL.flatMap((e) =>
      (e.answers ?? []).flatMap((id) => {
        const c = MATCHES.find((x) => x.ko && x.ko.next !== '' && fitsMatch(e, x) && fitsMatch(BY_ID.get(id)!, x));
        const said = c && `${c.ko!.next} 간다`;
        return said && e.text(c).includes(said) && BY_ID.get(id)!.text(c).includes(said) ? [`${e.id} -> ${id}`] : [];
      }),
    );
    expect(echo).toEqual([]);
  });

  it('통산 전적을 적으면 무승부도 적는다', () => {
    const lines = linesOf(ALL, MATCHES.filter((c) => (c.rivalry?.d ?? 0) > 0 && (c.rivalry?.p ?? 0) >= 3), 200);
    const records = lines.filter((l) => /통산(?:으로는)? \d+(?:승|패)/.test(l.text));
    expect(new Set(records.map((l) => l.entry.id)).size).toBeGreaterThanOrEqual(4);
    expect(tell(records.filter((l) => !l.text.includes(`${l.c.rivalry!.w}승 ${l.c.rivalry!.d}무 ${l.c.rivalry!.l}패`)))).toEqual([]);
  });

  it('버릇이나 묵은 감정은 두 번째 만난 날부터, 하나 더라는 말은 하나가 있었던 날에만 한다', () => {
    const pool = MATCHES.filter((c) => c.rivalry?.stage === 1);
    for (const id of ['cf-heated-1', 'cf-heated-2', 'cf-heated-5', 'cr-heated-1', 'cr-heated-2', 'cm-heated-2']) {
      const c = pool.find((x) => fitsMatch(BY_ID.get(id)!, x))!;
      expect(c.rivalry!.p, id).toBeGreaterThanOrEqual(2);
      expect(fitsMatch(BY_ID.get(id)!, { ...c, rivalry: { ...c.rivalry!, p: 1 } }), id).toBe(false);
    }
    const narrow = linesOf([BY_ID.get('cr-narrow-4')!], MATCHES, 200);
    expect(narrow.some((l) => l.c.them === 0) && narrow.some((l) => l.c.them > 0)).toBe(true);
    expect(tell(narrow.filter((l) => l.text.includes('하나만 더') !== l.c.them > 0))).toEqual([]);
    expect(tell(linesOf(ALL.filter((e) => e.on === 'ex_quiet'), MATCHES).filter((l) => l.text.includes('오랜만')))).toEqual([]);
  });

  it('네 골 넘게 먹고 진 날에 우리 결정력만 탓하지 않는다', () => {
    const finishing = BY_ID.get('cm-loss-9')!;
    const c = MATCHES.find((x) => fitsMatch(finishing, x))!;
    const extra = Array.from({ length: 4 - c.them }, () => c.oppGoals[0]);
    expect(fitsMatch(finishing, { ...c, them: 4, score: `${c.us} - 4`, oppGoals: [...c.oppGoals, ...extra] })).toBe(false);
  });

  it('끝난 연속 기록은 리그 이야기이고, 결과와 숫자가 맞는다', () => {
    const entries = ALL.filter((e) => e.on === 'run_end');
    expect(new Set(entries.map((e) => e.voice)).size).toBe(4);
    const lines = linesOf(entries, MATCHES, 200);
    expect(new Set(lines.map((l) => l.entry.id)).size).toBe(entries.length);
    for (const result of ['W', 'D', 'L'] as const) expect(new Set(lines.filter((l) => l.c.result === result).map((l) => l.entry.voice)).size, result).toBe(4);
    expect(tell(lines.filter((l) => !l.entry.reply && !l.text.includes('리그')))).toEqual([]);
    const { wins, unbeaten, lost } = { wins: /(\d+)연승/, unbeaten: /(\d+)경기 무패/, lost: /(\d+)연패/ };
    const said = (text: string, form: RegExp): number | undefined => (form.test(text) ? Number(form.exec(text)![1]) : undefined);
    const wrong = lines.filter((l) => {
      const [w, u, d] = [wins, unbeaten, lost].map((form) => said(l.text, form));
      const back = said(l.text, /(\d+)경기 만에/);
      return (
        (w !== undefined && (l.c.result !== 'L' || w !== l.c.ended!.wins)) ||
        (u !== undefined && (l.c.result !== 'L' || u !== l.c.ended!.unbeaten)) ||
        (d !== undefined && (l.c.result === 'L' || d !== l.c.ended!.losses)) ||
        (back !== undefined && (l.c.result !== 'W' || back !== l.c.ended!.winless! + 1))
      );
    });
    expect(tell(wrong)).toEqual([]);
    // no win at all before tonight: there is no round of the last one
    const last = BY_ID.get('ca-run_end-1')!;
    const night = MATCHES.find((c) => fitsMatch(last, c))!;
    expect(last.text({ ...night, round: 9, ended: { winless: 8 } })).toContain('9경기째에 리그 첫 승');
    expect(last.text({ ...night, round: 10, ended: { winless: 8 } })).toContain('지난 리그 승리는 1라운드');
    // a cup win in between: the match text counts no run without a win
    const level = BY_ID.get('ca-run_end-2')!;
    expect(fitsMatch(level, { ...MATCHES.find((c) => fitsMatch(level, c))!, winlessRun: 0 })).toBe(false);
  });

  it('기자에게 세게 한 말은 그 밤의 결과와 맞을 때만 꺼내고, 뒤집힌 두 경기 승부에서는 꺼내지 않는다', () => {
    const entries = ALL.filter((e) => e.on === 'press_word');
    expect(entries.length).toBeGreaterThanOrEqual(6);
    const lines = linesOf(entries, MATCHES, 200);
    expect(new Set(lines.map((l) => l.entry.id)).size).toBe(entries.length);
    for (const result of ['W', 'D', 'L'] as const) expect(lines.some((l) => l.c.result === result), result).toBe(true);
    const night = (result: 'W' | 'D' | 'L'): StoryContext => ({ ...lines.find((l) => l.c.result === result)!.c, rivalry: undefined, comp: 'ucl' });
    const tie = { stage: 'qf', round: '8강', leg: 2, next: '4강', agg: '2 - 2', extraTime: false } as const;
    const open = (c: StoryContext): string[] => entries.filter((e) => fitsMatch(e, c)).map((e) => e.id);
    expect(open({ ...night('W'), ko: { ...tie, state: 'adv' } }).length).toBeGreaterThan(0);
    expect(open({ ...night('W'), ko: { ...tie, state: 'out' } })).toEqual([]);
    expect(open({ ...night('L'), ko: { ...tie, state: 'out' } }).length).toBeGreaterThan(0);
    expect(open({ ...night('L'), ko: { ...tie, state: 'adv' } })).toEqual([]);
    expect(open({ ...night('D'), ko: { ...tie, state: 'adv' } })).toEqual([]);
    expect(open({ ...night('D'), ko: { ...tie, leg: 1, state: 'draw1' } }).length).toBeGreaterThan(0);
    expect(open({ ...night('D'), comp: 'cup', ko: undefined })).toEqual([]);
  });
});
