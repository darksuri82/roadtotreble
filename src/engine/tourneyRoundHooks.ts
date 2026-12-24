import { getPlayerFormerClubs } from '../data/formerClubs';
import type { TourneyMatchRecord, TourneyRun, TourneyStage, TourneyTeam } from '../types/mixedTournament';
import type { Player } from '../types/player';
import { josa } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';
import { pickSeededIndex } from '../utils/uiRandom';
import { ACTIVE_BY_NAME_MAP, LEAGUES } from './dataLoader';
import { USER_CLUB_ID } from './matchEngine';
import {
  findTourneyMatch,
  getStagePairs,
  getUserTie,
  resolveTourneyTeam,
  TOURNEY_STAGE_LABEL,
  TOURNEY_STAGES,
  userMatchSeed,
} from './mixedTournamentEngine';

/** v14.0 one line before the user's next match, built only from what this run and the team data already hold. */
export interface TourneyHookLine {
  /** the sentence pattern; a cup never uses one twice */
  id: string;
  /** 1 = seldom true, 3 = the fallback of the stage */
  rank: 1 | 2 | 3;
  text: string;
}

/** What each past team is remembered for. Every fact here is stored with the team (historicalTeams, eraBestXiTeams). */
export const TOURNEY_LEGEND_NOTES: Readonly<Record<string, string>> = {
  'hist-1920-bayern': '19-20 바이에른 뮌헨은 챔피언스리그 11경기를 모두 이기고 우승한 팀입니다.',
  'hist-1213-bayern': '12-13 바이에른 뮌헨은 챔피언스리그 4강에서 바르셀로나를 합계 7-0으로 이겼습니다.',
  'hist-1415-barca': '14-15 FC 바르셀로나는 메시, 수아레스, 네이마르 셋이 122골을 넣은 팀입니다.',
  'hist-0809-barca': '08-09 FC 바르셀로나는 과르디올라 감독이 1군에서 처음 맡은 팀입니다. 라리가에서만 105골을 넣었습니다.',
  'hist-2223-mancity': '22-23 맨체스터 시티는 구단 첫 챔피언스리그 우승과 첫 트레블을 한 시즌에 이뤘습니다.',
  'hist-0910-inter': '09-10 인테르 밀란은 이탈리아 클럽 가운데 유일하게 트레블을 이룬 팀입니다.',
  'hist-9899-manutd': '98-99 맨체스터 유나이티드는 챔피언스리그 결승 추가시간에 두 골을 넣고 우승했습니다.',
  'hist-2324-leverkusen': '23-24 바이어 레버쿠젠은 분데스리가 34경기에서 한 번도 지지 않았습니다.',
  'hist-1718-mancity': '17-18 맨체스터 시티는 프리미어리그에서 처음으로 승점 100점을 채운 팀입니다.',
  'hist-1112-realmadrid': '11-12 레알 마드리드는 캄프 누에서 2-1로 이기며 라리가 우승을 굳혔습니다.',
  'hist-1314-juventus': '13-14 유벤투스는 승점 102점으로 세리에 A에서 우승했습니다. 38경기에서 두 번만 졌습니다.',
  'hist-0304-arsenal': '03-04 아스널은 프리미어리그 38경기를 한 번도 지지 않고 우승했습니다.',
  'hist-0405-chelsea': '04-05 첼시는 프리미어리그 38경기 가운데 25경기를 무실점으로 마쳤습니다.',
  'hist-1516-leicester': '15-16 레스터 시티는 전 시즌 14위에서 프리미어리그 우승까지 간 팀입니다.',
  'hist-7172-ajax': '71-72 AFC 아약스는 유러피언컵에서 우승했습니다. 결승에서 크루이프가 두 골을 넣었습니다.',
  'hist-1011-barca': '10-11 FC 바르셀로나는 웸블리에서 열린 챔피언스리그 결승을 3-1로 이겼습니다.',
  'hist-1617-realmadrid': '16-17 레알 마드리드는 챔피언스리그 2년 연속 우승을 해낸 팀입니다. 결승에서 유벤투스를 4-1로 이겼습니다.',
  'hist-2425-psg': '24-25 파리 생제르맹은 챔피언스리그 결승을 5-0으로 이겼습니다. 결승에서 나온 가장 큰 점수 차입니다.',
  'hist-8889-milan': '88-89 AC 밀란은 유러피언컵 4강 2차전에서 레알 마드리드를 5-0으로 이겼습니다.',
  'hist-0708-manutd': '07-08 맨체스터 유나이티드는 챔피언스리그 결승을 승부차기로 이겼습니다. 그 시즌 호날두는 42골을 넣었습니다.',
  'hist-1920-liverpool': '19-20 리버풀은 개막 27경기에서 26승 1무를 거뒀습니다. 우승은 일곱 경기를 남기고 확정했습니다.',
  'hist-0607-milan': '06-07 AC 밀란은 리그에서는 4위였지만 챔피언스리그에서 우승한 팀입니다.',
  'hist-0102-realmadrid': '01-02 레알 마드리드는 지단의 왼발 발리로 챔피언스리그 결승을 이겼습니다.',
  'hist-9495-ajax': '94-95 AFC 아약스는 리그 34경기와 챔피언스리그 11경기에서 한 번도 지지 않았습니다.',
  'era-60s-xi': '1960s 올스타 베스트 11에서는 에우제비우도 벤치에서 시작합니다.',
  'era-70s-xi': '1970s 올스타 베스트 11에서는 마리오 켐페스와 케빈 키건이 벤치에서 시작합니다.',
  'era-80s-xi': '1980s 올스타 베스트 11에서는 마라도나와 플라티니가 함께 뜁니다. 지쿠는 벤치에 있습니다.',
  'era-90s-xi': '1990s 올스타 베스트 11은 바조와 피구가 2선에, 호나우두가 최전방에 섭니다.',
  'era-00s-xi': '2000s 올스타 베스트 11은 지단, 사비, 피를로가 함께 중원을 맡습니다.',
  'era-10s-xi': '2010s 올스타 베스트 11에서는 메시와 호날두가 양쪽 날개로 뜁니다.',
};

/** `null` = the line would not be true for this run. */
type Draft = readonly [id: string, rank: 1 | 2 | 3, text: string | null | false | undefined];

interface Facts {
  run: TourneyRun;
  stage: TourneyStage;
  index: number;
  opp: TourneyTeam;
  oppName: string;
  /** the user's sixteen, the best first: a change of the line-up never changes the line */
  squad: Player[];
  /** this run's matches of one team so far, oldest first */
  mine: TourneyMatchRecord[];
  theirs: TourneyMatchRecord[];
}

const labelOf = (m: TourneyMatchRecord): string => TOURNEY_STAGE_LABEL[m.stage];
const nameOf = (id: string): string => resolveTourneyTeam(id)?.club.name ?? '';
const rivalOf = (m: TourneyMatchRecord, id: string): string => (m.homeId === id ? m.awayId : m.homeId);
const loserOf = (m: TourneyMatchRecord): string => rivalOf(m, m.winnerId);
const scored = (m: TourneyMatchRecord, id: string): number => (m.homeId === id ? m.homeGoals : m.awayGoals);
const conceded = (m: TourneyMatchRecord, id: string): number => (m.homeId === id ? m.awayGoals : m.homeGoals);
const sum = (list: readonly TourneyMatchRecord[], read: (m: TourneyMatchRecord) => number): number =>
  list.reduce((n, m) => n + read(m), 0);

/** The name without the tags of a classic card: '호나우두 (R9) (90s)' is a record's spelling, not a sentence's. */
export const spokenPlayerName = (name: string): string => name.replace(/(?:\s+\([^()]*\))+$/, '');

/** '3-2로' or '승부차기로', the winner's goals first */
const howWon = (m: TourneyMatchRecord): string =>
  m.penalties
    ? '승부차기로'
    : josa(`${Math.max(m.homeGoals, m.awayGoals)}-${Math.min(m.homeGoals, m.awayGoals)}`, '으로/로');

/** The club behind a season: '01-02 레알 마드리드' and '레알 마드리드' are one. An era XI is nobody's club. */
function clubOf(team: TourneyTeam): string | null {
  if (team.kind === 'era') return null;
  return team.seasonLabel ? team.club.name.slice(team.seasonLabel.length + 1) : team.club.name;
}
/** next to its own past a current club needs a word of its own */
const eraNameOf = (team: TourneyTeam): string =>
  team.kind === 'current' ? `지금의 ${team.club.name}` : team.club.name;
const sideOf = (team: TourneyTeam): string => (team.kind === 'current' ? '지금 팀' : `${team.seasonLabel} 시즌 팀`);

function matchesOf(run: TourneyRun, id: string): TourneyMatchRecord[] {
  return TOURNEY_STAGES.flatMap(
    (stage) => run.matches.find((m) => m.stage === stage && (m.homeId === id || m.awayId === id)) ?? [],
  );
}

const opponentsOf = (run: TourneyRun): TourneyTeam[] => run.slots.flatMap((id) => resolveTourneyTeam(id) ?? []);
const strongestOf = (teams: readonly TourneyTeam[]): TourneyTeam | null =>
  teams.length > 0
    ? teams.reduce((a, b) => (b.strength > a.strength || (b.strength === a.strength && b.id < a.id) ? b : a))
    : null;

/** The only top scorer of a team over these matches, or null when two share the lead or a name is missing. */
function soleTopScorer(list: readonly TourneyMatchRecord[], id: string): { name: string; goals: number } | null {
  const goals = new Map<string, number>();
  for (const s of list.flatMap((m) => m.scorers)) {
    if (s.teamId !== id || s.ownGoal) continue;
    if (!s.name) return null;
    goals.set(s.name, (goals.get(s.name) ?? 0) + 1);
  }
  const ranked = [...goals].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0 || (ranked.length > 1 && ranked[0][1] === ranked[1][1])) return null;
  return { name: spokenPlayerName(ranked[0][0]), goals: ranked[0][1] };
}

/** '0-2': the widest gap of two or more goals this side made up in a match it won. */
function deficitOf(m: TourneyMatchRecord, id: string): string | null {
  if (m.winnerId !== id || m.scorers.length !== m.homeGoals + m.awayGoals) return null;
  let [us, them, gap] = [0, 0, 1];
  let worst: string | null = null;
  for (const s of m.scorers) {
    if (s.teamId === id) us += 1;
    else them += 1;
    if (them - us > gap) {
      gap = them - us;
      worst = `${us}-${them}`;
    }
  }
  return worst;
}
const comebackText = (m: TourneyMatchRecord, id: string): string | null => {
  const from = deficitOf(m, id);
  if (!from) return null;
  return `${labelOf(m)}에서 ${josa(from, '으로/로')} 뒤지다가 ${m.penalties ? '승부차기까지 가서' : howWon(m)} 이겼습니다.`;
};

/** The two teams of the neighbouring tie, while nobody has played it: one of them waits in the next stage. */
function waitingPair(f: Facts): [string, string] | null {
  const at = f.index ^ 1;
  const pair = getStagePairs(f.run, f.stage)[at];
  if (!pair?.[0] || !pair[1] || findTourneyMatch(f.run, f.stage, at)) return null;
  return [nameOf(pair[0]), nameOf(pair[1])];
}

/** The other half of the bracket, as far as it still stands: nobody there can be met before the final. */
function strongestAcross(f: Facts): TourneyTeam | null {
  const pairs = getStagePairs(f.run, f.stage);
  const mineIsUpper = f.index < pairs.length / 2;
  const across = pairs.filter((_, i) => i < pairs.length / 2 !== mineIsUpper).flat();
  return strongestOf(across.flatMap((id) => (id ? (resolveTourneyTeam(id) ?? []) : [])));
}

// ── Before any match ────────────────────────────────────────────────────────

/** Position and nation keep two men with one name apart. */
const isSameMan = (a: Player, b: Player): boolean =>
  spokenPlayerName(a.name) === spokenPlayerName(b.name) && a.nationality === b.nationality && a.position === b.position;
const sixteenOf = (team: TourneyTeam): Player[] => [...team.starters, ...team.bench];

/** A star of my sixteen who is also in theirs. */
function sharedStarsText(f: Facts): string | null {
  const theirs = sixteenOf(f.opp);
  const shared = f.squad.filter((p) => p.ovr >= 85 && theirs.some((q) => isSameMan(p, q)));
  const names = [...new Set(shared.map((p) => spokenPlayerName(p.name)))];
  if (names.length === 0) return null;
  if (names.length > 2) return `${names[0]} 등 ${names.length}명이 양 팀에 다 있습니다.`;
  const who = names.length === 2 ? `${josa(names[0], '와/과')} ${names[1]}` : names[0];
  return `${josa(who, '이/가')} 양 팀에 다 있습니다.`;
}

/** One of my men against the club he left, or against an old team of the club he plays for. */
function oldClubDrafts(f: Facts): Draft[] {
  const club = clubOf(f.opp);
  if (!club) return [];
  const theirs = new Set(sixteenOf(f.opp).map((p) => spokenPlayerName(p.name)));
  const others = f.squad.filter((p) => !theirs.has(spokenPlayerName(p.name)));
  // an era card lists every club of the career, the one he plays for today included
  const playsThere = (p: Player) => ACTIVE_BY_NAME_MAP.get(spokenPlayerName(p.name))?.club === club;
  const left = others.find((p) => getPlayerFormerClubs(p).includes(club) && !playsThere(p));
  const still = f.opp.kind === 'historical' && others.find((p) => !p.isLegend && !p.classicEra && p.club === club);
  return [
    ['old_club', 2, left && `${josa(spokenPlayerName(left.name), '이/가')} 옛 소속 팀 ${josa(club, '을/를')} 만납니다.`],
    [
      'own_past',
      2,
      still && `${josa(spokenPlayerName(still.name), '이/가')} 소속 팀 ${club}의 ${f.opp.seasonLabel} 시즌 선수들을 만납니다.`,
    ],
  ];
}

/** '98-99' comes before '07-08'. */
const seasonOrder = (label: string): number => (Number(label.slice(0, 2)) + 50) % 100;

/** The other teams of this draw that belong to the same club or the same manager as the opponent. */
function drawDrafts(f: Facts): Draft[] {
  const others = opponentsOf(f.run).filter((t) => t.id !== f.opp.id);
  const club = clubOf(f.opp);
  const kin = others.filter((t) => club !== null && clubOf(t) === club);
  const now = kin.some((t) => t.kind === 'current') ? `지금의 ${club}` : null;
  const seasons = kin.flatMap((t) => t.seasonLabel ?? []).sort((a, b) => seasonOrder(a) - seasonOrder(b));
  const past = seasons.length > 0 ? `${seasons.join(', ')} 시즌 팀` : null;
  const kinText = now && past ? `${josa(now, '와/과')} ${past}` : (now ?? (past && `${club}의 ${past}`));

  const led = others.filter((t) => t.managerName === f.opp.managerName).map((t) => t.club.name);
  const ledText =
    led.length > 2 ? `${led.length}팀을 더` : led.length === 2 ? `${josa(led[0], '와/과')} ${led[1]}도` : `${led[0]}도`;

  const twice = [...f.opp.starters]
    .sort((a, b) => b.ovr - a.ovr)
    .flatMap((p) => {
      const at = others.find((t) => t.kind === 'historical' && !kin.includes(t) && sixteenOf(t).some((q) => isSameMan(p, q)));
      return at ? [`${josa(spokenPlayerName(p.name), '은/는')} 이 대진에서 ${at.club.name} 선수로도 나옵니다.`] : [];
    });

  const league = f.opp.kind === 'current' && !others.some((t) => t.leagueId === f.opp.leagueId);
  const leagueName = LEAGUES.find((l) => l.id === f.opp.leagueId)?.koreanName;
  return [
    ['club_in_draw', 2, kinText && `이 대진에는 ${kinText}도 나옵니다.`],
    [
      'manager_in_draw',
      2,
      led.length > 0 && `${josa(formatManagerTitle(f.opp.managerName), '은/는')} 이 대진에서 ${ledText} 이끕니다.`,
    ],
    ['star_twice', 2, twice[0]],
    ['only_league', 2, league && leagueName && `상대 팀 가운데 ${leagueName} 팀은 ${f.oppName}뿐입니다.`],
  ];
}

/** Who waits after a win; the strongest team of the draw is worth naming alone. */
function nextDraft(f: Facts): Draft {
  const pair = waitingPair(f);
  const stage = TOURNEY_STAGES[TOURNEY_STAGES.indexOf(f.stage) + 1];
  if (!pair || !stage) return ['next', 3, null];
  const giant = strongestOf(opponentsOf(f.run))?.club.name;
  return giant && pair.includes(giant)
    ? ['next', 2, `이기면 ${TOURNEY_STAGE_LABEL[stage]}에서 우승 후보 ${josa(giant, '을/를')} 만날 수 있습니다.`]
    : ['next', 3, `이기면 ${TOURNEY_STAGE_LABEL[stage]}에서 ${pair[0]} 또는 ${josa(pair[1], '을/를')} 만납니다.`];
}

function commonDrafts(f: Facts): Draft[] {
  return [
    ['both_sides', 2, sharedStarsText(f)],
    ...oldClubDrafts(f),
    ['legend', f.stage === 'r16' ? 2 : 3, TOURNEY_LEGEND_NOTES[f.opp.id]],
    nextDraft(f),
  ];
}

const ORDINALS: Readonly<Record<number, string>> = { 2: '두 ', 3: '세 ', 4: '네 ', 5: '다섯 ' };

function firstRoundDrafts(f: Facts): Draft[] {
  const across = strongestAcross(f);
  return [
    ['again', 1, f.run.attempt > 1 && `같은 대진 ${ORDINALS[f.run.attempt] ?? f.run.attempt}번째 도전입니다.`],
    ...drawDrafts(f),
    ['across', 3, across && `대진 반대편에서 가장 강한 팀은 ${across.club.name}입니다. 만난다면 결승입니다.`],
  ];
}

// ── After at least one round ────────────────────────────────────────────────

function laterDrafts(f: Facts): Draft[] {
  const last = f.mine.at(-1);
  const theirLast = f.theirs.at(-1);
  if (!last || !theirLast) return [];
  const { oppName, opp } = f;
  const lastStage = last.stage;
  const played = f.mine.length;
  const rounds = ['', '한', '두', '세'][played];
  const club = clubOf(opp);

  const beaten = f.mine.flatMap((m) => {
    const team = resolveTourneyTeam(rivalOf(m, USER_CLUB_ID));
    return team ? [{ m, team }] : [];
  });
  const sameClub = beaten.find((b) => club !== null && clubOf(b.team) === club);
  const sameManager = beaten.find((b) => b.team.managerName === opp.managerName);

  const roundTies = f.run.matches.filter((m) => m.stage === lastStage && m.homeId !== USER_CLUB_ID);
  const derby = roundTies.find((m) => {
    const [a, b] = [resolveTourneyTeam(m.homeId), resolveTourneyTeam(m.awayId)];
    return a && b && clubOf(a) !== null && clubOf(a) === clubOf(b);
  });
  const derbyWinner = derby && resolveTourneyTeam(derby.winnerId);
  const giant = strongestOf(opponentsOf(f.run));
  const giantFell = giant && f.run.matches.find((m) => m.stage === lastStage && loserOf(m) === giant.id);
  const giantBy = giantFell ? giantFell.winnerId : null;

  const shootouts = (list: readonly TourneyMatchRecord[]) => list.filter((m) => m.penalties).length;
  const ga = sum(f.mine, (m) => conceded(m, USER_CLUB_ID));
  const gf = sum(f.mine, (m) => scored(m, USER_CLUB_ID));
  const theirGa = sum(f.theirs, (m) => conceded(m, opp.id));
  const theirGf = sum(f.theirs, (m) => scored(m, opp.id));
  const myTop = soleTopScorer(f.mine, USER_CLUB_ID);
  const theirTop = soleTopScorer(f.theirs, opp.id);
  const span = played === 1 ? '16강에서' : `${rounds} 경기에서`;
  const myComeback = comebackText(last, USER_CLUB_ID);
  const theirComeback = comebackText(theirLast, opp.id);

  return [
    [
      'same_club',
      1,
      sameClub && `${labelOf(sameClub.m)}에서 이긴 ${eraNameOf(sameClub.team)}에 이어 ${josa(eraNameOf(opp), '을/를')} 만납니다.`,
    ],
    [
      'same_manager',
      1,
      sameManager && !sameClub && `${labelOf(sameManager.m)}에 이어 또 ${formatManagerTitle(opp.managerName)}의 팀입니다.`,
    ],
    ['my_comeback', 1, myComeback],
    ['their_comeback', 1, theirComeback && `${josa(oppName, '은/는')} ${theirComeback}`],
    [
      'both_shootouts',
      1,
      shootouts(f.mine) === 1 && shootouts(f.theirs) === 1 && '승부차기를 한 번씩 이기고 온 두 팀입니다.',
    ],
    [
      'my_shootout',
      1,
      last.penalties && `${labelOf(last)}은 승부차기에서 ${josa(`${last.penalties.home}-${last.penalties.away}`, '으로/로')} 이겼습니다.`,
    ],
    [
      'club_derby',
      derby && derbyWinner?.id === opp.id ? 1 : 2,
      derby && derbyWinner && `${clubOf(derbyWinner)}끼리 만난 ${labelOf(derby)}에서는 ${josa(sideOf(derbyWinner), '이/가')} 이겼습니다.`,
    ],
    [
      'giant_beaten',
      1,
      giant && giantBy === USER_CLUB_ID && `${labelOf(last)}에서 우승 후보 ${josa(giant.club.name, '을/를')} 이겼습니다.`,
    ],
    [
      'giant_killer',
      1,
      giant && giantBy === opp.id && `${josa(oppName, '은/는')} ${labelOf(theirLast)}에서 우승 후보 ${josa(giant.club.name, '을/를')} 이겼습니다.`,
    ],
    [
      'giant_out',
      2,
      giant &&
        giantFell &&
        giantBy !== USER_CLUB_ID &&
        giantBy !== opp.id &&
        `우승 후보 ${josa(giant.club.name, '이/가')} ${labelOf(giantFell)}에서 ${nameOf(giantFell.winnerId)}에 ${giantFell.penalties ? '승부차기로 ' : ''}졌습니다.`,
    ],
    ['giant_here', 2, giant?.id === opp.id && `우승 후보 ${josa(oppName, '을/를')} ${TOURNEY_STAGE_LABEL[f.stage]}에서 만납니다.`],
    [
      'both_clean',
      played > 1 ? 1 : 2,
      ga === 0 &&
        theirGa === 0 &&
        (played > 1
          ? '두 팀 모두 여기까지 한 골도 내주지 않았습니다.'
          : '16강에서 한 골도 내주지 않은 두 팀이 만납니다.'),
    ],
    ['my_clean', 2, played > 1 && ga === 0 && `내 팀은 ${rounds} 경기에서 한 골도 내주지 않았습니다.`],
    [
      'their_defence',
      2,
      played > 1 &&
        theirGa <= played - 1 &&
        `${josa(oppName, '은/는')} ${rounds} 경기에서 ${['한 골도', '한 골밖에', '두 골밖에'][theirGa]} 내주지 않았습니다.`,
    ],
    ['their_shootout', 2, theirLast.penalties && `${josa(oppName, '은/는')} ${labelOf(theirLast)}을 승부차기로 넘겼습니다.`],
    [
      'their_attack',
      theirGf >= Math.max(4, played * 3) ? 2 : 3,
      theirGf >= Math.max(3, played * 2 + 1) && `${josa(oppName, '은/는')} ${span} ${theirGf}골을 넣었습니다.`,
    ],
    [
      'their_scorer',
      theirTop && theirTop.goals > played ? 2 : 3,
      theirTop && theirTop.goals > 1 && played > 1 && `${oppName}의 ${josa(theirTop.name, '이/가')} 여기까지 ${theirTop.goals}골을 넣었습니다.`,
    ],
    [
      'my_scorer',
      3,
      myTop && myTop.goals > 1 && myTop.goals < gf && played > 1 && `여기까지 ${gf}골. 그중 ${josa(myTop.name, '이/가')} ${myTop.goals}골을 넣었습니다.`,
    ],
  ];
}

/** How the two teams got here. One of these is always true, whatever else a cup has used up. */
function roadDrafts(f: Facts): Draft[] {
  const { oppName, opp } = f;
  const legs = f.theirs.map((m) => `${josa(nameOf(rivalOf(m, opp.id)), '을/를')} ${howWon(m)}`);
  const beaten = f.mine.map((m) => nameOf(rivalOf(m, USER_CLUB_ID)));
  if (f.stage === 'qf') {
    const [m] = f.theirs;
    const late = m.extraTime && !m.penalties ? '연장 끝에 ' : '';
    return [['their_first', 3, `${josa(oppName, '은/는')} 16강에서 ${josa(nameOf(rivalOf(m, opp.id)), '을/를')} ${late}${howWon(m)} 이겼습니다.`]];
  }
  if (f.stage === 'sf') return [['their_road', 3, `${josa(oppName, '은/는')} ${legs.join(', ')} 이기고 4강에 왔습니다.`]];
  if (f.stage === 'final') {
    return [['my_road', 3, `${beaten[0]}, ${beaten[1]}, ${josa(beaten[2], '을/를')} 차례로 이기고 결승에 왔습니다.`]];
  }
  return [];
}

/** Every line that is true for the user's next match. Empty once the run is over. */
export function renderAllHookLines(run: TourneyRun): TourneyHookLine[] {
  const tie = getUserTie(run);
  if (!tie) return [];
  const { opponent: opp, stage, index } = tie;
  const facts: Facts = {
    run,
    stage,
    index,
    opp,
    oppName: opp.club.name,
    squad: [...run.squad.starters, ...run.squad.bench].sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1)),
    mine: matchesOf(run, USER_CLUB_ID),
    theirs: matchesOf(run, opp.id),
  };
  const drafts =
    stage === 'r16'
      ? [...firstRoundDrafts(facts), ...commonDrafts(facts)]
      : [...laterDrafts(facts), ...commonDrafts(facts), ...roadDrafts(facts)];
  return drafts.flatMap(([id, rank, text]) => (text ? [{ id, rank, text }] : []));
}

/** The run as it stood before the user's match of a stage it has already reached. */
function runBefore(run: TourneyRun, stage: TourneyStage): TourneyRun {
  const depth = TOURNEY_STAGES.indexOf(stage);
  return { ...run, stage, matches: run.matches.filter((m) => TOURNEY_STAGES.indexOf(m.stage) < depth) };
}

/** The lines of this cup so far, the one before the next match last. A pattern is never used twice. */
export function getTourneyHookHistory(run: TourneyRun): TourneyHookLine[] {
  if (!getUserTie(run)) return [];
  const history: TourneyHookLine[] = [];
  for (const stage of TOURNEY_STAGES.slice(0, TOURNEY_STAGES.indexOf(run.stage) + 1)) {
    const fresh = renderAllHookLines(runBefore(run, stage)).filter((l) => !history.some((h) => h.id === l.id));
    const rank = Math.min(...fresh.map((l) => l.rank));
    const best = fresh.filter((l) => l.rank === rank);
    if (best.length > 0) history.push(best[pickSeededIndex(best.length, `${userMatchSeed(run, stage)}|hook`)]);
  }
  return history;
}

/** The line shown before the next match: the match seed picks it, so it stays the same however often it is drawn. */
export function getTourneyRoundHook(run: TourneyRun): string {
  return getTourneyHookHistory(run).at(-1)?.text ?? '';
}
