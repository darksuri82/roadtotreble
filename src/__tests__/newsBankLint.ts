import type { StoryContext, StoryExPlayer, StoryMeeting, StoryPreview, StoryQuote, StoryRivalry } from '../types/storyContext';

/**
 * v13.1.0 reads a rendered line against the facts it was given. It cannot prove a line true, but every number, score,
 * minute and loaded word (역전, 무실점, 해트트릭, 라이벌 …) has to have its source in the context.
 */
export interface LintIssue {
  rule: string;
  text: string;
}
type AnyStory = Omit<Partial<StoryContext> & Partial<StoryPreview> & Partial<StoryQuote>, 'venue'> & { venue?: StoryContext['venue'] };

export const CLICHE =
  /그야말로|드라마를 썼|드라마 같은|짜릿|완벽한|환상적|역사적인|새 역사|한 편의|각본 없는|뜨거운|열광의 도가니|말이 필요 ?없|단순한 .{1,12}(이|가) 아니|의 순간|순간이었|증명했|증명해|(?<!출)입증|존재감을|저력을|투혼|혼신|불을 뿜|폭발시|폭격|초토화|맹활약|활약을 펼|기염을 토|쾌거|금자탑|신들린|미친 활약|가슴을 울|심금|눈부신|찬란|서막|서사|행보|관심이 쏠|귀추가 주목|이목이 집중|기대를 모으|시선이 집중|눈길을 끌|선사했|선사하|장식했|수놓|자아냈|펼쳐졌|펼쳐질|이어질지|주목된다|주목됩니다|할 것으로 보입|할 전망입|것으로 풀이|에 있어서|에 대한 |을 통해|를 통해|함으로써|로 하여금|되어진|보여지|가지고 있습니다|다시 한번 |바겐세일|준결승/;
const META = /(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터|유저|플레이어|시뮬|시스템|OVR|버프|너프|스탯|undefined|NaN|null|\[object|\$\{|은\(는\)|이\(가\)|을\(를\)/;
const WEATHER = /빗속|폭우|장대비|비가 (내|오|쏟)|눈이 (내|오|쏟)|폭설|안개|무더위|한파/;
const NEVER = /더비|강등(이|을|된|됐|당)|강등 확정|평점 0|0골 \d|\d연패 달성|감독 감독|님님/;

/** The first particle that does not fit the digit it stands on: 0·1·3·6·7·8 end in a consonant, 1·7·8 in ㄹ */
export function wrongParticle(text: string): string | undefined {
  for (const [whole, digit, particle] of text.matchAll(/(\d)(으로|로|이|가|은|는|을|를|과|와)(?=[\s,.!?…"'”’)]|$)/g)) {
    const isClosed = '013678'.includes(digit);
    const fits =
      particle === '으로' || particle === '로' ? (particle === '으로') === '036'.includes(digit) : '이은을과'.includes(particle) === isClosed;
    if (!fits) return whole;
  }
  return undefined;
}

/** Every name the context holds, longest first */
function namesOf(c: AnyStory): string[] {
  const names = [
    c.club, c.manager, c.opp, c.leagueName, c.stage, c.quote, c.who, c.nextUp?.opp, c.rivalry?.manager, c.hero?.name, c.late?.name, c.lateLoss?.name, c.lateLevel?.name, c.lateLevelled?.name,
    c.hat?.name, c.brace?.name, c.keeper?.name, c.firstGoal?.name, c.debut?.name, c.rivalry?.memory?.player,
    ...(c.goals ?? []).map((g) => g.name), ...(c.oppGoals ?? []).map((g) => g.name), ...(c.redUs ?? []).map((g) => g.name), ...(c.redThem ?? []).map((g) => g.name), ...(c.exPlayers ?? []).map((e) => e.name),
  ].filter((n): n is string => Boolean(n));
  return [...new Set(names)].sort((a, b) => b.length - a.length);
}
const withoutNames = (text: string, c: AnyStory): string => namesOf(c).reduce((out, name) => out.split(name).join('@'), text);

/** A domestic cup tie has no `ko`: there only a goal or a card past the ninety minutes shows the extra time */
const wentLong = (c: AnyStory): boolean =>
  c.ko?.extraTime === true || [...(c.goals ?? []), ...(c.oppGoals ?? []), ...(c.redUs ?? []), ...(c.redThem ?? [])].some((g) => g.minute > 90);

const allNumbers = (text: string, re: RegExp): number[] => [...text.matchAll(re)].map((m) => Number(m[1]));
const nums = (score: string | undefined): string | undefined => score?.replace(/ /g, '');

interface Facts {
  scores: Set<string>;
  minutes: Set<number>;
  /** minutes between two goals of the match: '4분 사이에 두 골' */
  spans: Set<number>;
  goalsOf: Set<number>;
  matches: Set<number>;
  points: Set<number>;
  ranks: Set<number>;
  whens: Set<string>;
  stages: string;
  /** last league round with a win, a draw or a defeat, worked out from the runs */
  runStarts: Set<number>;
  /** an earlier meeting was settled on penalties */
  oldPens: boolean;
}

function collect(c: AnyStory): Facts {
  const meetings = [c.before, c.rivalry?.prev, c.rivalry?.memory].filter(Boolean) as Array<Partial<StoryMeeting> & { minute?: number }>;
  const scores = new Set<string>();
  const minutes = new Set<number>([90]);
  const spans = new Set<number>();
  const goalsOf = new Set<number>([1]);
  const matches = new Set<number>([1]);
  const points = new Set<number>([1, 3]);
  const ranks = new Set<number>();
  const add = (set: Set<number>, ...list: Array<number | undefined>) => list.forEach((n) => n !== undefined && set.add(Math.abs(n)));
  meetings.forEach((m) => {
    if (m.score) scores.add(nums(m.score)!);
    if (m.pens) scores.add(nums(m.pens)!);
    if (m.minute !== undefined) minutes.add(m.minute);
    if (m.score) {
      const [a, b] = m.score.split(' - ').map(Number);
      add(goalsOf, a, b, a - b);
    }
  });
  if (c.score !== undefined && c.goals && c.oppGoals) {
    scores.add(nums(c.score)!);
    const line = [...c.goals.map((g) => ({ m: g.minute, us: true })), ...c.oppGoals.map((g) => ({ m: g.minute, us: false }))].sort((a, b) => a.m - b.m);
    // goals of the same minute may be told in either order
    let us = 0;
    let them = 0;
    scores.add('0-0');
    line.forEach((g) => {
      if (g.us) us += 1;
      else them += 1;
      scores.add(`${us}-${them}`);
      minutes.add(g.m);
      line.forEach((other) => spans.add(Math.abs(g.m - other.m)));
    });
    add(goalsOf, c.us, c.them, (c.us ?? 0) - (c.them ?? 0), (c.us ?? 0) + (c.them ?? 0), c.halfLead, c.ledBy, c.trailedBy, c.hat?.goals, c.hero?.goals);
    if (c.brace) goalsOf.add(2);
    c.redUs?.forEach((r) => minutes.add(r.minute));
    c.redThem?.forEach((r) => minutes.add(r.minute));
    c.exPlayers?.forEach((e) => add(goalsOf, e.match?.goals));
  }
  if (c.ko) {
    if (c.ko.agg) {
      scores.add(nums(c.ko.agg)!);
      // what is left of the sum is the first leg
      const [us, them] = c.ko.agg.split(' - ').map(Number);
      scores.add(`${us - (c.us ?? 0)}-${them - (c.them ?? 0)}`);
    }
    if (c.ko.pens) scores.add(nums(c.ko.pens)!);
  }
  add(ranks, c.rank, c.oppRank, c.nextUp?.rank);
  if (c.topGap !== undefined || c.leadBy !== undefined || c.rank !== undefined) ranks.add(1);
  if (c.leadBy !== undefined) ranks.add(2);
  if (c.top4Gap !== undefined || c.duel === 'top4') {
    ranks.add(4);
    ranks.add(5);
  }
  if (c.dropGap !== undefined && c.size !== undefined) ranks.add(c.size - 3);
  // the two lines of the league phase: straight through, and into the play-offs
  if (c.comp === 'ucl' && c.ko === undefined && c.rank !== undefined) add(ranks, 8, 24);
  add(points, c.points, c.oppPoints, c.topGap, c.leadBy, c.top4Gap, c.dropGap);
  if (c.points !== undefined && c.oppPoints !== undefined) points.add(Math.abs(c.points - c.oppPoints));
  add(matches, c.winRun, c.unbeatenRun, c.lossRun, c.winlessRun, c.left, c.round, c.season);
  // league runs that ended tonight: this match is the first of its kind after so many
  const { wins, unbeaten, losses, winless } = c.ended ?? {};
  for (const run of [wins, unbeaten, losses, winless]) if (run !== undefined) add(matches, run, run + 1);
  if (c.ended && c.points !== undefined) {
    // what the table said before tonight, and what the wins were worth
    if (c.result === 'W') points.add(c.points - 3);
    if (c.result === 'D') points.add(c.points - 1);
    if (wins) points.add(wins * 3);
  }
  const r: StoryRivalry | undefined = c.rivalry;
  if (r) {
    add(matches, r.p, r.w, r.d, r.l, r.streak, r.duels.title, r.duels.top4, r.duels.relegation, r.koWon, r.koLost);
    add(goalsOf, r.gf, r.ga);
  }
  c.exPlayers?.forEach((e: StoryExPlayer) => {
    add(matches, e.apps, e.vsApps, e.seasons);
    add(goalsOf, e.goals, e.vsGoals);
  });
  const whens = new Set<string>([...meetings.map((m) => m.when), ...(c.exPlayers ?? []).map((e) => e.leftWhen)].filter(Boolean) as string[]);
  const stages = [c.stage, c.ko?.round, c.ko?.next, ...meetings.map((m) => m.stage)].filter(Boolean).join(' ');
  const runStarts = new Set([c.winRun, c.unbeatenRun, c.lossRun, c.winlessRun].filter((run) => run !== undefined && run > 0).map((run) => (c.round ?? 0) - run!));
  if (winless) runStarts.add((c.round ?? 0) - winless - 1);
  return { scores, minutes, spans, goalsOf, matches, points, ranks, whens, stages, runStarts, oldPens: meetings.some((m) => m.pens !== undefined) };
}

/** Our lead after every goal, in order; empty when both sides scored in one minute and nobody knows who came first */
function leadsOf(c: AnyStory): number[] {
  const [ours, theirs] = [c.goals ?? [], c.oppGoals ?? []];
  if (ours.some((g) => theirs.some((o) => o.minute === g.minute))) return [];
  let lead = 0;
  return [...ours.map((g) => ({ m: g.minute, by: 1 })), ...theirs.map((g) => ({ m: g.minute, by: -1 }))].sort((a, b) => a.m - b.m).map((g) => (lead += g.by));
}

const NUMBER_WORDS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const NUMBER = `\\d+|${NUMBER_WORDS.slice(1).join('|')}`;
const numberOf = (word: string): number => (/^\d/.test(word) ? Number(word) : NUMBER_WORDS.indexOf(word));
/** '5번 만났고 그중 5번을', '3경기에서 세 번': a part that is the whole */
const PART_OF = new RegExp(`(${NUMBER}) ?(?:번[^.]*?그중 |경기(?:에서| 중| 가운데) )(${NUMBER}) ?번(?! (?:다|모두))`, 'g');
const isAllCalledSome = (text: string): boolean => [...text.matchAll(PART_OF)].some(([, all, some]) => numberOf(all) === numberOf(some));

const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** '첼시는 19분에 골을 넣었습니다' when it was our man who put that one into his own net */
function boastsOwnGoal(sentence: string, club: string, goals: StoryContext['goals']): boolean {
  if (!goals.some((g) => g.ownGoal)) return false;
  const theirs = goals.filter((g) => !g.ownGoal);
  const claim = new RegExp(`${escaped(club)}(?:(?:이|가|은|는) ([^.]*골(?:을|만|이나|도)? ?(?:더 )?(?:넣|터뜨)[^.]*)|의 골은([^.]*))`).exec(sentence);
  const said = claim?.[1] ?? claim?.[2];
  if (said === undefined) return false;
  const count = new RegExp(`(${NUMBER}) ?골(?! 차)`).exec(said);
  const isOwnMinute = (minute: number): boolean => goals.some((g) => g.ownGoal && g.minute === minute) && !theirs.some((g) => g.minute === minute);
  if (/골(?:을|만)? 더 넣/.test(said) && goals[goals.length - 1].ownGoal) return true;
  return (count !== null && numberOf(count[1]) > theirs.length) || [...said.matchAll(/(\d+)분/g)].some((m) => isOwnMinute(Number(m[1])));
}

const marginOf = (score: string | undefined): number => {
  const [us, them] = (score ?? '0 - 0').split(' - ').map(Number);
  return Math.abs(us - them);
};

/** Sentences that are true or false by arithmetic: the table and what is left of it, the time with a man more, 또 and 이번에도 */
function falseClaims(text: string, c: AnyStory, kind: LintKind): string[] {
  const has = (re: RegExp) => re.test(text);
  const out: string[] = [];
  const need = (re: RegExp, ok: boolean, why: string) => {
    if (has(re) && !ok) out.push(`${why}: ${re.exec(text)![0]}`);
  };
  const { rivalry, before, opp = '', club = '' } = c;
  const isReport = kind === 'headline' || kind === 'article' || kind === 'closer';
  const sentences = text.split(/(?<=(?<!\d)[.?!])\s+/);
  const after = (goals: StoryContext['goals'] | undefined, minute: number) => (goals ?? []).some((g) => g.minute >= minute);

  // '레알은 3-1로 이겼던 팀입니다' says that they won
  if (sentences.some((s) => new RegExp(`${opp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:은|는) [^.]*(?:이겼|졌)던 팀`).test(s))) out.push('the winner reads the wrong way round');
  need(/새로운 상대/, false, 'nobody knows whom we have met');
  need(/깎여|남은 라운드는 \d+번|거의 반반/, !has(/깎여|남은 라운드는 \d+번/) && c.ball !== 50, 'not said like that');
  // '{club} 감독' stands for a manager without a name
  if (c.manager === `${club} 감독` && sentences.some((s) => s.includes(c.manager!) && s.split(c.manager!).join('').includes(club))) out.push('the club stands twice in one sentence');
  if (isAllCalledSome(text)) out.push('all of them, not some of them');
  // what lay between an older meeting and today
  const debt = rivalry?.memory;
  need(/돌아오지는 않|안 돌아온다/, debt?.cupHome !== true, 'that cup has come home since');
  need(/빚[^.]*털어 냈|갚고 또/, (debt?.sinceW ?? 0) > 0 && debt?.sinceL === 0, 'the debt was open again before today');
  need(/갚을 건 갚은/, (debt?.sinceW ?? 0) > (debt?.sinceL ?? 0), 'the account is not settled');
  if (debt?.stage && text.includes(debt.stage) && debt.stage !== before?.stage) {
    need(/승자는 바뀌지 않|또 이겼|또 졌/, debt.met === 0, 'they have met since that day');
  }
  // fourth place is nothing to a leader, and no fight with one of the first two
  need(/네 자리를 함께 노리|4위 싸움(?:을 하는 팀| 상대)|올려다본 4위|4위 안 자리싸움|4위 (?:다툼|경쟁) 맞대결/, (c.rank ?? 99) >= 2 && (c.oppRank ?? 99) >= 3, 'one of the two plays for the title');
  need(/순위도 가까운|순위표(?:에서도)? (?:가까이|이웃|멀리 떨어져 있지 않)/, Math.abs((c.rank ?? 0) - (c.oppRank ?? 99)) <= 3, 'far apart in the table');
  if (!isReport || c.score === undefined) return out;

  need(/벌려야 할 상대/, (c.gapBefore ?? 0) > 0, 'they stood above us or level with us');
  need(/좁혀야 할 상대/, (c.gapBefore ?? 0) < 0, 'they stood below us or level with us');
  need(/승점이 같던/, c.gapBefore === 0, 'they were not level on points');
  if (c.ko?.leg === 1) {
    const lead = (c.us ?? 0) - (c.them ?? 0);
    need(/비기기만 해도(?! 잘)/, lead === 1, 'even a defeat would do');
    for (const n of allNumbers(text, /(\d+)골 차로 져도/g)) if (n !== lead - 1) out.push(`a defeat by ${n} is not the limit`);
  }
  if (c.left === 0 && sentences.some((s) => /(?:일정을|시즌을) (?:모두 |다 )?(?:마[쳤친치]|끝)|시즌이 끝났/.test(s) && !/리그|라운드/.test(s))) out.push('only the league is over');
  const isSpotless = c.comp === 'league' && c.unbeatenRun === c.round;
  const saysSpotless = (s: string): boolean => /리그/.test(s) && !/맞대결|상대로/.test(s) && /한 번도 지지 않|아직 지지 않|무패로 (?:끝|마)|이긴 팀은 하나도|첫 패배는 오지 않|패배는 (?:아직 )?0/.test(s);
  if (!isSpotless && sentences.some(saysSpotless)) out.push('they have lost in this league season');
  // after the last round a place is no longer a state of things but the verdict
  if (c.left === 0 && c.rank !== undefined) need(/(?:지금|현재) (?:순위|\d+위)|순위는 아직|아직 \d+위/, false, 'the table is final');
  if ([[club, c.goals], [opp, c.oppGoals]].some(([name, goals]) => sentences.some((s) => !/그동안|통산/.test(s) && boastsOwnGoal(s, name as string, (goals ?? []) as StoryContext['goals'])))) {
    out.push('one of those goals was an own goal');
  }
  if (c.redUs?.length) {
    const cardAt = c.redUs[0].minute;
    const deficit = (c.oppGoals ?? []).filter((g) => g.minute < cardAt).length - (c.goals ?? []).filter((g) => g.minute < cardAt).length;
    need(/쫓아가야 할 팀/, deficit >= 1 && deficit <= 2, 'nobody chases that');
  }

  if (c.comp === 'league' && c.rank !== undefined && c.left !== undefined) {
    const reach = c.left * 3;
    const isDown = c.rank > (c.size ?? 20) - 3;
    need(/선두와(?:의)? 승점|선두를 쫓|1위에 오를 수 없|맨 위까지는/, c.rank <= 6, 'measured against the top');
    need(/(?<!\d)4위(?:까지|를 노리|와 승점| 다툼)/, c.rank <= 10 && (c.top4Gap ?? 0) >= -reach, 'fourth place is out of reach');
    need(/강등권(?:과|에|까지)(?:는|의)?(?: 승점)? \d+점|아래에서 올라오는|강등권 팀이 한 경기/, !isDown && (c.dropGap ?? 0) <= reach, 'nobody below can catch us');
    need(/강등권 밖 \d+위|강등권 밖까지/, isDown && -(c.dropGap ?? 0) <= reach, 'safety is out of reach');
    need(/더 좁아졌을/, (c.topGap ?? 0) >= 3, 'a win would have closed the gap');
    need(/(?:뒤에서|바로 뒤에) (?:따라오|붙어)/, c.title === 'open', 'the title is settled');
  }
  const [red] = c.redThem ?? [];
  if (red) need(/한 명 많은 시간[^.,]*없/, !after(c.goals, red.minute) && !after(c.oppGoals, red.minute), 'there was a goal in that time');
  need(/이자까지|이자를/, before === undefined || (c.us ?? 0) - (c.them ?? 0) > marginOf(before.score), 'no more than the debt');
  if (rivalry) {
    need(/만 만나면/, (rivalry.streak >= 2 && rivalry.w > rivalry.l) || (rivalry.streak <= -2 && rivalry.l > rivalry.w), 'not always');
    const line = sentences.filter((s) => s.includes(opp)).join(' ');
    if (/진 (?:적|경기)[^.]*없/.test(line) && rivalry.l + rivalry.koLost > 0) out.push('they have beaten us');
    if (/이긴 적[^.]*없/.test(line) && rivalry.w + rivalry.koWon > 0) out.push('we have beaten them');
  }
  need(/이번에도 승부가 나지/, before?.result === 'D', 'the first match had a winner');
  const memory = rivalry?.memory?.kind ?? '';
  const seen = (letter: 'W' | 'D' | 'L', run = 0): boolean => run >= 2 || before?.result === letter || rivalry?.prev?.result === letter;
  need(/또 졌/, seen('L', Math.max(c.lossRun ?? 0, -(rivalry?.streak ?? 0))) || (rivalry?.l ?? 0) >= 2 || /loss|collapse/.test(memory), 'no earlier defeat');
  need(/또 이겼/, seen('W', Math.max(c.winRun ?? 0, rivalry?.streak ?? 0)) || (rivalry?.w ?? 0) >= 2 || /win|comeback/.test(memory), 'no earlier win');
  need(/또 비겼/, seen('D') || (rivalry?.d ?? 0) >= 2, 'no earlier draw');
  need(/(?:답할|갚을|따라갈|쫓아갈) 시간이 (?:없|남지 않)/, !wentLong(c), 'extra time followed');
  const leads = leadsOf(c);
  need(/한 번도 동점/, leads.every((lead) => lead < 0), 'the score was level again');
  need(/한 번도 뒤지지 않/, (c.trailedBy ?? 0) === 0, 'we were behind');
  const score = nums(c.score)!;
  // the stage of an older meeting is not the match of today
  const today = [before, rivalry?.prev, rivalry?.memory].reduce((rest, m) => (m?.stage ? rest.split(m.stage).join('') : rest), text);
  if (kind === 'article' && wentLong(c) && today.includes(score) && /2차전|결승(?!점|골)/.test(today) && !has(/연장|승부차기|(?:9[1-9]|1[012]\d)분/)) out.push('extra time is not told');
  return out;
}

/**
 * Words that compare the time before this match with the time after it (더, 아직, 처음, 맞췄다, 지켰다 …). The numbers of a
 * report count tonight already, so the state before is worked out here and both states have to bear the word. A preview
 * has only the one state.
 */
function changedTonight(text: string, c: AnyStory, kind: LintKind): string[] {
  const out: string[] = [];
  const need = (re: RegExp, ok: boolean, why: string) => {
    if (re.test(text) && !ok) out.push(`${why}: ${re.exec(text)![0]}`);
  };
  const { opp = '', club = '', result, rivalry: r } = c;
  const isReport = kind === 'headline' || kind === 'article' || kind === 'closer';
  const by = (letter: 'W' | 'D' | 'L'): number => (result === letter ? 1 : 0);
  if (r) {
    const were = { w: r.w - by('W'), l: r.l - by('L'), p: r.p - (c.score === undefined ? 0 : 1) };
    const behindNow = r.ga - r.gf;
    const behindBefore = behindNow - ((c.them ?? 0) - (c.us ?? 0));
    const [theyWon, weWon] = [r.l + r.koLost, r.w + r.koWon];
    if (/골/.test(text)) need(/차이를 더 벌렸|차이가 더 벌어졌/, result === 'L' ? behindBefore > 0 : result === 'W' && behindBefore < 0, 'nobody was ahead on goals before this match');
    need(/골 수에서도 뒤지게/, behindBefore <= 0 && behindNow > 0, 'the goals did not turn tonight');
    need(/뒤지던 전적을 (?:맞췄|뒤집)/, result === 'W' && were.w < were.l && r.w >= r.l, 'the record was not behind');
    need(/앞서던 전적이 (?:지워졌|뒤집)/, result === 'L' && were.w > were.l && r.w <= r.l, 'the record was not ahead');
    need(/(?:이긴 횟수(?:와 진 횟수가|는)|서로를 이긴 횟수)[^.]*같아졌/, r.w === r.l && result !== 'D', 'the wins did not become level tonight');
    need(/더 많이 이긴 쪽은 여전히/, were.w > were.l && r.w > r.l, 'they had not won more often');
    need(/차이는 한 경기 줄었/, result === 'W' && were.w < were.l, 'there was no such gap');
    // what stands on the pile already: a first meeting has no pile
    need(/하나 더 쌓였|신경 쓰이던|말 많은 [^,.]*전(?=,)|신경전은 이어지/, were.p >= 1, 'they have never met before today');
    need(/기억할 이유가 하나 더/, were.w >= 1, 'no win before this one');
    const never = '(?:이기지 못했|이겨 본 적이 없|못 이겼|이긴 적이 없)';
    if (opp) need(new RegExp(`${escaped(opp)}(?:은|는|이|가) (?:아직|한 번도) [^.]*${never}`), theyWon === 0, 'they have beaten us');
    if (club) need(new RegExp(`${escaped(club)}(?:은|는|이|가) (?:아직|한 번도) ${escaped(opp)}[^.]*${never}`), weWon === 0, 'we have beaten them');
    const since = r.memory;
    if (opp) need(new RegExp(`뒤로 ${escaped(opp)}(?:은|는) [^.]*한 번도 (?:못 이겼|이기지 못)`), result !== 'L' && (since?.sinceL ?? 0) === 0, 'they have won since that day');
    need(/(?:만나|만난) 이번이 처음|드디어 잡았/, result === 'W' && r.w === 1 && r.koWon === 0, 'not the first win over them');
    need(/만남에서 [^.]*처음으로 졌/, result === 'L' && r.l === 1 && r.koLost === 0, 'not the first defeat by them');
  }
  // one sum over the cup and the league of a season: the league had its first match already
  const hadBeen = c.before?.result;
  need(/에 이어 리그에서도 막혔|에서도 리그에서도 못 넘었|웃은 쪽과 리그에서 웃은 쪽이 갈렸|리그에서는 이기지 못했/, hadBeen !== 'W', 'we won the first league match');
  need(/에서는 웃고 리그에서는 고개를 숙였/, hadBeen !== 'L', 'they won the first league match');
  if (!isReport || c.score === undefined) return out;
  need(/직전 맞대결|지난번엔/, c.ko?.leg !== 2 || !r?.prev, 'the last meeting was the first leg');
  // the place at the top was theirs before tonight as well
  need(/(?:맨 윗자리|맨 윗줄|선두)(?:는|를)? (?:지켰|지킨|바뀌지 않)|순위는 그대로|맨 윗자리는? 그대로/, c.climbed === undefined || c.climbed === 0, 'the place is new');
  need(/순위는 아직 \d+위|이겨도 아직 \d+위|^[^.]*, [^,.]* 아직 \d+위$/, c.climbed === undefined || c.climbed === 0, 'the place is new');
  need(/리그에서 처음 졌|리그 첫 패배/, c.ended?.unbeaten === (c.round ?? 0) - 1, 'not the first defeat of the league season');
  need(/리그 첫 승(?!은 아직)/, (c.ended?.winless ?? -1) === (c.round ?? 0) - 1, 'not the first win of the league season');
  // four goals of one man are more than a hat-trick
  if (c.hat && c.hat.goals > 3) {
    const { goals: count, minutes } = c.hat;
    need(/해트트릭|세 번째 골/, new RegExp(`(?:${count}|${NUMBER_WORDS[count]}) ?골`).test(text) || minutes.every((m) => text.includes(`${m}분`)), 'he scored more than three');
  }
  return out;
}

/** 'N승 M패' between these two clubs with their draws left out. A record of two matches in the league of this season is another thing */
function drawlessRecords(text: string, c: AnyStory): string[] {
  const r = c.rivalry;
  if (!r || r.d === 0) return [];
  return text
    .split(/(?<=[.?!])\s+/)
    .filter((s) => !/이번 시즌[^.]*리그/.test(s))
    .flatMap((s) => [...s.matchAll(/(\d+)승 ?(\d+)패/g)])
    .filter(([, w, l]) => Number(w) === r.w && Number(l) === r.l)
    .map(([whole]) => `the draws are missing: ${whole}`);
}

export type LintKind = 'headline' | 'article' | 'closer' | 'title' | 'post' | 'comment';
const MAX_LENGTH: Readonly<Record<LintKind, number>> = { headline: 48, article: 190, closer: 95, title: 52, post: 175, comment: 72 };

export function lintText(raw: string, c: AnyStory, kind: LintKind): LintIssue[] {
  const issues: LintIssue[] = [];
  const say = (rule: string) => issues.push({ rule, text: raw });
  const f = collect(c);
  // the manager's own words are quoted, not claimed
  const text = [c.quote, c.pressWord].reduce<string>((rest, word) => (word ? rest.split(word).join('') : rest), raw);
  // '유스타키오' is no academy and '카비가 내려놓다' no rain
  const bare = withoutNames(text, c);
  if (raw.trim() !== raw || raw.length === 0 || / {2}/.test(raw)) say('whitespace');
  if (raw.length > MAX_LENGTH[kind]) say(`too long (${raw.length} > ${MAX_LENGTH[kind]})`);
  if (META.test(bare)) say(`meta word: ${META.exec(bare)![0]}`);
  if (CLICHE.test(bare)) say(`cliche: ${CLICHE.exec(bare)![0]}`);
  if (WEATHER.test(bare)) say(`weather is not known: ${WEATHER.exec(bare)![0]}`);
  if (NEVER.test(text)) say(`never: ${NEVER.exec(text)![0]}`);
  if (/[—–]/.test(text)) say('dash');
  if (wrongParticle(text)) say(`particle: ${wrongParticle(text)}`);
  if (kind === 'article' || kind === 'closer') {
    const bad = text
      .replace(/["“'‘][^"”'’]*["”'’]/g, '인용')
      .split(/(?<=(?<!\d)[.?!])\s+/)
      .filter((s) => s && !/(니다|까|요|인용)[.?!]$/.test(s.trim()));
    if (bad.length > 0) say(`article tone: "${bad[0]}"`);
  }
  if (kind === 'comment' && /(습니다|입니다)[.!~]?$/.test(text.trim())) say('comment in article tone');

  const noDates = text.replace(/\d+라운드/g, '').replace(/\d+강/g, '').replace(/\d+차전/g, '');
  for (const m of noDates.matchAll(/(\d+)\s?[-:]\s?(\d+)/g)) if (!f.scores.has(`${m[1]}-${m[2]}`)) say(`score ${m[0]} is not in the facts`);
  const plain = noDates.replace(/(\d+)\s?[-:]\s?(\d+)/g, '');
  for (const n of allNumbers(plain, /(\d+)분 사이/g)) if (!f.spans.has(n)) say(`span ${n}`);
  for (const n of allNumbers(plain, /(\d+)분(?!의|위| 사이)/g)) if (!f.minutes.has(n)) say(`minute ${n}`);
  for (const n of allNumbers(plain, /(\d+)위/g)) if (!f.ranks.has(n)) say(`rank ${n}`);
  for (const n of allNumbers(plain, /승점 (?:차는? )?(\d+)점/g)) if (!f.points.has(n)) say(`points ${n}`);
  // goals a man had a hand in: his own and the ones he set up
  const handIn = (c.hero?.goals ?? 0) + (c.hero?.assists ?? 0);
  for (const n of allNumbers(plain.replace(/(\d+)골에 (?:이름|관여)/g, (all, n) => (Number(n) === handIn ? '' : all)), /(\d+)골/g)) if (!f.goalsOf.has(n)) say(`goals ${n}`);
  // '이기면 4연승': the run after one more
  const [ifWon, ifLost] = [/이기면[^.]*\d+연승/.test(plain) ? 1 : 0, /지면[^.]*\d+연패/.test(plain) ? 1 : 0];
  const streak = c.rivalry?.streak ?? 0;
  const isRun = (n: number, more: number, ...runs: number[]): boolean => runs.some((run) => n === run || (more > 0 && run > 0 && n === run + more));
  for (const n of allNumbers(plain, /(\d+)연승/g)) if (!isRun(n, ifWon, c.winRun ?? 0, c.ended?.wins ?? 0, streak)) say(`win run ${n}`);
  for (const n of allNumbers(plain, /(\d+)연패/g)) if (!isRun(n, ifLost, c.lossRun ?? 0, c.ended?.losses ?? 0, -streak)) say(`loss run ${n}`);
  for (const n of allNumbers(plain, /(\d+)경기/g)) if (!f.matches.has(n)) say(`matches ${n}`);
  for (const n of allNumbers(plain, /(\d+)(?:승|무|패)(?![가-힣]*전)/g)) if (!f.matches.has(n) && n !== 0) say(`record ${n}`);
  for (const n of allNumbers(plain, /(\d+)라운드/g)) if (n !== c.round && !f.runStarts.has(n) && !f.stages.includes(`${n}라운드`)) say(`round ${n}`);

  const has = (re: RegExp) => re.test(text);
  const isMatch = c.score !== undefined;
  const mem = c.rivalry?.memory?.kind;
  if (c.venue === 'neutral' && has(/안방|원정|홈/)) say('neutral ground');
  if (c.venue === 'home' && has(/원정(에서|까지|길|에|을 떠)/)) say('we were at home');
  if (c.venue === 'away' && has(/안방(에서|을 지)|홈(에서|팬|경기장)|홈 (팬|관중|팬들)/) && !has(/상대|그쪽|저쪽|남의|적지/)) say('we were away');
  if (isMatch) {
    const claims: Array<[RegExp, boolean]> = [
      [/무실점|클린시트/, c.them === 0 || c.us === 0],
      [/역전승|뒤집었|뒤집기|역전골|역전에/, ((c.trailedBy ?? 0) > 0 && c.result === 'W') || mem === 'comeback' || (c.result === 'L' && (c.ledBy ?? 0) > 0) || c.ko?.leg === 2],
      [/역전패|뒤집혔|역전당|역전을 허용/, (c.result === 'L' && (c.ledBy ?? 0) > 0) || mem === 'collapse'],
      [/해트트릭/, c.hat !== undefined || c.exPlayers?.some((e) => (e.match?.goals ?? 0) >= 3) === true],
      [/멀티골|두 골 넣|혼자 두 골/, c.brace !== undefined || c.hat !== undefined || c.exPlayers?.some((e) => (e.match?.goals ?? 0) >= 2) === true],
      [/퇴장|레드카드|빨간 ?카드|10명|열 명/, (c.redUs?.length ?? 0) + (c.redThem?.length ?? 0) > 0 || mem === 'red'],
      [/극장골|극장승|극장/, Boolean(c.late ?? c.lateLoss ?? c.lateLevel ?? c.lateLevelled) || mem === 'late_win' || mem === 'late_loss'],
      [/페널티킥|PK|페널티 지점/, [...(c.goals ?? []), ...(c.oppGoals ?? [])].some((g) => g.penalty) || c.ko?.pens !== undefined],
      [/자책골|자책/, [...(c.goals ?? []), ...(c.oppGoals ?? [])].some((g) => g.ownGoal)],
      [/승부차기/, c.ko?.pens !== undefined || f.oldPens],
      [/연장(전|에서|까지)/, wentLong(c)],
      [/추가 ?시간|추가시간/, [...f.minutes].some((m) => m >= 90) && [...(c.goals ?? []), ...(c.oppGoals ?? []), ...(c.redUs ?? []), ...(c.redThem ?? [])].some((g) => g.minute >= 90)],
      [/데뷔골|첫 골(?!을 먼저)|1호골/, c.firstGoal !== undefined || /첫 골(은|이) \d+분/.test(text)],
      [/데뷔(?!골)/, c.debut !== undefined || c.firstGoal !== undefined],
      [/자이언트 킬링|이변|대어/, c.upset !== undefined],
      [/MOM|경기 최우수|최우수 선수/, c.hero?.isMom === true || c.exPlayers?.some((e) => e.match?.isMom) === true],
      [/(^|[^무])승리(?!를 놓|하지 못|가 없|를 날|까지|가 필요|요정)/, c.result === 'W' || c.result === 'D' || c.result === 'L' ? c.result === 'W' || (c.rivalry?.w ?? 0) > 0 || (c.winlessRun ?? 0) > 0 || (c.unbeatenRun ?? 0) > 0 || c.ko?.state === 'adv' : true],
    ];
    for (const [re, ok] of claims) if (has(re) && !ok) say(`claim without proof: ${re.exec(text)![0]}`);
  }
  falseClaims(text, c, kind).forEach(say);
  if (c.channel === undefined) changedTonight(text, c, kind).forEach(say);
  drawlessRecords(text, c).forEach(say);
  if (has(/숙적/) && c.rivalry?.stage !== 3) say('숙적 needs stage 3');
  if (has(/라이벌/) && (c.rivalry?.stage ?? 0) < 2 && c.channel === undefined) say('라이벌 needs stage 2');
  if (has(/신경전/) && (c.rivalry?.stage ?? 0) < 1 && c.channel === undefined) say('신경전 needs stage 1');
  if (/유스|아카데미/.test(bare) && !(c.hero?.homegrown || c.firstGoal?.homegrown || c.debut || c.exPlayers?.some((e) => e.homegrown) || c.topic === 'youth')) say('academy without proof');
  if (has(/옛 제자|친정|전 소속|우리 (팀에|선수)였|떠난 선수/) && !(c.exPlayers?.length || c.channel === 'former_player')) say('no old pupil here');
  if (has(/지난 시즌|작년/) && !f.whens.has('지난 시즌')) say('지난 시즌 without a source');
  if (has(/(?:2|두) ?시즌 전|재작년/) && !f.whens.has('두 시즌 전')) say('두 시즌 전 without a source');
  if (has(/우승 확정|챔피언이 됐|리그 우승을 (확정|차지)/) && c.title !== 'won' && !(c.ko?.stage === 'final' && c.ko.state === 'adv')) say('title not won');
  if (has(/우승 (경쟁|싸움|레이스|다툼)/) && c.duel !== 'title' && !(c.title === 'open' && (c.rank ?? 99) <= 4) && c.topic !== 'title' && !(c.rank !== undefined && c.rank <= 4 && !isMatch)) say('title race without proof');
  if (has(/다음 (라운드|경기|상대)/) && isMatch && c.left === 0 && c.nextUp === undefined && c.ko === undefined && c.comp !== 'cup' && !(c.comp === 'ucl' && (c.rank ?? 99) <= 24)) say('there is no next match');
  if (c.tier !== 'small' && has(/작은 (구단|팀|클럽)|스몰클럽/) && c.topic !== 'small_club') say('not a small club');
  return issues;
}

/** Names and numbers blanked: two lines with the same skeleton read the same to a player */
export function skeletonOf(text: string, c: AnyStory): string {
  const out = withoutNames(text, c);
  return out.replace(/@(이|가|은|는|을|를|과|와|으로|로|의|에게|에)?/g, '@').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
}

/** A score ends in any digit: 로 is as wrong there as 으로 */
const HARD_SCORE_PARTICLE = /\$\{[^{}]*(?:\bnow\(|[sS]core)[^{}]*\}로(?=[\s,.!?·…'"`)])/g;
/** josa(name, '과/와') may carry a second particle (과는, 와는), and times() always ends in 번 or 분 */
const HARD_PARTICLE = /\$\{(?![^{}]*(?:Paren|Suffix)\}|[^{}]*'(?:과\/와|와\/과)'\)\}는|times\([^{}]*\)\}(?:은|이|을|과|으로))[^{}]+\}(?:을|를|이|가|은|는|과|와|으로|이라|라|이면|면)(?=[\s,.!?·…'"`)])/g;
export function lintSource(source: string): string[] {
  return [HARD_PARTICLE, HARD_SCORE_PARTICLE].flatMap((re) => [...source.matchAll(re)].map((m) => m[0]));
}
