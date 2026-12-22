/**
 * v11.3.0 Cinematic 3-Season Dynasty Pixel Epilogue builder.
 *
 * Pure & deterministic: picks the 4~5 most dramatic chapters from the REAL archived
 * dynasty data (season snapshots, trophy cabinet, squad diffs, rival moves) and writes
 * short documentary-tone Korean captions. Never invents names, scores or stats — a chapter
 * is only produced when the data needed for it exists.
 */
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  type PixelTrophyVariant,
} from '../components/common/PixelTrophySvg';
import type { DynastyEpilogueSceneId } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { formatFormationShort, formatFormationText } from '../data/formations';
import type {
  DynastyBestXiSlot,
  DynastyEpilogueBetrayalFact,
  DynastySeasonEpilogueFacts,
  DynastySeasonNumber,
  DynastySeasonSnapshot,
  RivalBetrayalTransferEvent,
  TrophyCabinetItem,
} from '../types/dynasty';
import type { SeasonState } from '../types/game';
import type { MatchResult } from '../types/league';
import type { GlobalSquadSnapshotPlayer } from '../types/legacy';
import type { Player } from '../types/player';
import { formatManagerTitle } from '../utils/managerTitle';
import { lookFromSquadRecords } from './playerArtIdentity';
import type { AppearanceInputPlayer } from './playerAppearanceEngine';
import { josa } from './teamStoryEngine';
import { computeDynastySeasonSquadDiff } from './trophyCabinetEngine';

export type { DynastyEpilogueSceneId };

export type DynastyEpilogueChipTone = 'gold' | 'emerald' | 'ember' | 'sky' | 'slate';

export interface DynastyEpilogueStatChip {
  label: string;
  value: string;
  tone: DynastyEpilogueChipTone;
}

export interface DynastyEpilogueSceneParams {
  trophyVariants: PixelTrophyVariant[];
  trophyCount: number;
  rivalColor?: string;
  seasonTrophyCounts: number[];
  /** the players the caption names, in the order of the picture */
  cast?: AppearanceInputPlayer[];
}

export interface DynastyEpilogueChapter {
  id: string;
  sceneId: DynastyEpilogueSceneId;
  seasonNumber?: DynastySeasonNumber;
  kicker: string;
  title: string;
  caption: string;
  chips: DynastyEpilogueStatChip[];
  scene: DynastyEpilogueSceneParams;
}

/** Structural subset satisfied by DynastyHallOfFameEntry / DynastyArchiveViewData / global rows. */
export interface DynastyEpilogueInput {
  id: string;
  clubName: string;
  managerName: string;
  leagueId: string;
  leagueKoreanName: string;
  seasonSnapshots?: readonly DynastySeasonSnapshot[] | null;
  totalTrophies?: number;
  leagueTitles?: number;
  cupTitles?: number;
  uclTitles?: number;
  trebleCount?: number;
  hasLeagueThreepeat?: boolean;
  hasUclThreepeat?: boolean;
  trophyCabinet?: readonly TrophyCabinetItem[] | null;
  dynastyBestXi?: readonly DynastyBestXiSlot[] | null;
  finalStarters?: readonly Player[] | null;
  finalBench?: readonly Player[] | null;
  betrayals?: readonly DynastyEpilogueBetrayalFact[] | null;
  grade?: string;
}

export const DYNASTY_EPILOGUE_FORBIDDEN_WORDS = ['AI', '봇', '컴퓨터'] as const;

// =============================================================================
// Deterministic helpers
// =============================================================================

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pick<T>(items: readonly T[], seed: string): T {
  return items[stableHash(seed) % items.length];
}

function ordinalKo(n: number): string {
  if (n <= 1) return '첫';
  if (n === 2) return '두 번째';
  if (n === 3) return '세 번째';
  return `${n}번째`;
}

function scoreLine(userGoals: number, oppGoals: number): string {
  return `${userGoals}-${oppGoals}`;
}

function squadOf(snap: DynastySeasonSnapshot | undefined): GlobalSquadSnapshotPlayer[] {
  if (!snap) return [];
  return [...(snap.startersSnapshot ?? []), ...(snap.benchSnapshot ?? [])];
}

function isYouthLike(p: { id: string; isYouthAcademy?: boolean }): boolean {
  return Boolean(p.isYouthAcademy) || p.id.startsWith('youth-');
}

function managerLabel(name: string): string {
  return formatManagerTitle(name ?? '');
}

// =============================================================================
// Collectors (called when a season / dynasty completes)
// =============================================================================

function userFirst(result: MatchResult, userClubId: string): { u: number; o: number } {
  const userHome = result.homeTeamId === userClubId;
  return userHome
    ? { u: result.homeGoals, o: result.awayGoals }
    : { u: result.awayGoals, o: result.homeGoals };
}

/**
 * Captures the rival / final-opponent facts the epilogue needs from a just-completed season.
 * Returns undefined when nothing useful exists (keeps snapshots lean).
 */
export function collectSeasonEpilogueFacts(
  season: SeasonState,
  userClubId: string,
): DynastySeasonEpilogueFacts | undefined {
  const facts: DynastySeasonEpilogueFacts = {};

  const standings = season.standings ?? [];
  const rivalRow = standings.find((r) => r.teamId !== userClubId);
  if (rivalRow) {
    facts.titleRivalName = rivalRow.teamName;
    facts.titleRivalPrimaryColor = rivalRow.primaryColor;
    facts.titleRivalRank = standings.indexOf(rivalRow) + 1;
    facts.titleRivalPoints = rivalRow.points;
    const h2h = (season.userMatchHistory ?? [])
      .filter(
        (m) =>
          (m.competition ?? 'league') === 'league' &&
          (m.homeTeamId === rivalRow.teamId || m.awayTeamId === rivalRow.teamId),
      )
      .map((m) => {
        const s = userFirst(m, userClubId);
        return scoreLine(s.u, s.o);
      });
    if (h2h.length > 0) facts.rivalH2HScores = h2h.slice(0, 2);
  }

  const clubName = (id: string): string | undefined =>
    season.clubs.find((c) => c.id === id)?.name ??
    standings.find((r) => r.teamId === id)?.teamName;

  const cupFinal = season.cup?.rounds?.final?.[0];
  if (
    cupFinal?.played &&
    cupFinal.result &&
    (cupFinal.homeTeamId === userClubId || cupFinal.awayTeamId === userClubId)
  ) {
    const res = cupFinal.result;
    const oppId = cupFinal.homeTeamId === userClubId ? cupFinal.awayTeamId : cupFinal.homeTeamId;
    const oppName = clubName(oppId);
    if (oppName) facts.cupFinalOpponentName = oppName;
    const s = userFirst(res, userClubId);
    facts.cupFinalScore = scoreLine(s.u, s.o);
    const pens = res.extraTime?.penalties;
    facts.cupFinalDecidedBy = pens ? 'penalties' : res.extraTime ? 'et' : 'regular';
    if (pens) {
      const userHome = res.homeTeamId === userClubId;
      facts.cupFinalPenaltyScore = userHome
        ? scoreLine(pens.homePenGoals, pens.awayPenGoals)
        : scoreLine(pens.awayPenGoals, pens.homePenGoals);
    }
  }

  const uclFinal = season.ucl?.ties?.final?.[0];
  if (
    uclFinal?.winnerId &&
    (uclFinal.teamAId === userClubId || uclFinal.teamBId === userClubId)
  ) {
    const userIsA = uclFinal.teamAId === userClubId;
    const oppId = userIsA ? uclFinal.teamBId : uclFinal.teamAId;
    const oppName =
      season.ucl?.clubs.find((c) => c.id === oppId)?.name ?? clubName(oppId);
    if (oppName) facts.uclFinalOpponentName = oppName;
    facts.uclFinalScore = userIsA
      ? scoreLine(uclFinal.aggTeamA, uclFinal.aggTeamB)
      : scoreLine(uclFinal.aggTeamB, uclFinal.aggTeamA);
    // 결승은 단판이라 원정 다득점이 없다
    facts.uclFinalDecidedBy =
      uclFinal.decidedBy && uclFinal.decidedBy !== 'away_goals' ? uclFinal.decidedBy : 'regular';
    if (
      uclFinal.decidedBy === 'penalties' &&
      typeof uclFinal.penaltyScoreA === 'number' &&
      typeof uclFinal.penaltyScoreB === 'number'
    ) {
      facts.uclFinalPenaltyScore = userIsA
        ? scoreLine(uclFinal.penaltyScoreA, uclFinal.penaltyScoreB)
        : scoreLine(uclFinal.penaltyScoreB, uclFinal.penaltyScoreA);
    }
  }

  return Object.keys(facts).length > 0 ? facts : undefined;
}

/** Compacts dynasty rival-move events into the persisted epilogue betrayal facts. */
export function buildEpilogueBetrayalFacts(
  events: readonly RivalBetrayalTransferEvent[] | null | undefined,
): DynastyEpilogueBetrayalFact[] | undefined {
  if (!events || events.length === 0) return undefined;
  const seen = new Set<string>();
  const out: DynastyEpilogueBetrayalFact[] = [];
  for (const ev of events) {
    if (!ev || seen.has(ev.playerId)) continue;
    seen.add(ev.playerId);
    out.push({
      playerName: ev.playerName,
      position: ev.position,
      ovr: ev.ovr,
      toClubName: ev.toClubName,
      ...(ev.toClubPrimaryColor ? { toClubPrimaryColor: ev.toClubPrimaryColor } : {}),
      seasonNumber: ev.seasonNumber,
      appearancesWithUser: ev.formerRecord?.appearances ?? 0,
      goalsWithUser: ev.formerRecord?.goals ?? 0,
      wonTrophyWithUser: Boolean(ev.formerRecord?.wonTrophyWithUser),
    });
    if (out.length >= 4) break;
  }
  return out.length > 0 ? out : undefined;
}

// =============================================================================
// Chapter builder
// =============================================================================

interface Candidate {
  chapter: DynastyEpilogueChapter;
  score: number;
  /** What the chapter is about ('s2:league', 'player:…'). The epilogue never tells one of these twice. */
  about?: readonly string[];
  /** A competition the club won that season: a dynasty with a trophy shows at least one of these. */
  won?: boolean;
}

const SCENE_ORDER: readonly DynastyEpilogueSceneId[] = [
  'dynasty_genesis',
  'dynasty_breakout',
  'dynasty_youth_star',
  'dynasty_iron_fortress',
  'dynasty_title_clash',
  'dynasty_late_miracle',
  'dynasty_rival_betrayal',
  'dynasty_cup_night',
  'dynasty_baton_pass',
  'dynasty_rebuild_winter',
  'dynasty_rainy_final_tears',
  'dynasty_golden_gala',
  'dynasty_ucl_summit',
  'dynasty_bittersweet_sunset',
  'dynasty_trophy_hall',
  'dynasty_wall_of_fame',
  'dynasty_monument',
  'dynasty_threepeat_parade',
];

const CLOSING_SCENES: ReadonlySet<DynastyEpilogueSceneId> = new Set([
  'dynasty_monument',
  'dynasty_wall_of_fame',
  'dynasty_threepeat_parade',
  'dynasty_trophy_hall',
  'dynasty_bittersweet_sunset',
]);

/** Cabinet titles read as labels ("발롱도르 수상", "득점왕 (골든 부트)"); a sentence and a narrow chip need the plain name. */
function awardWords(item: TrophyCabinetItem): { name: string; told: string } {
  const shared = item.title.startsWith('공동 ') ? '공동 ' : '';
  switch (item.variant) {
    case 'ballon_dor':
      return { name: '발롱도르', told: '발롱도르를 받은' };
    case 'league_mvp':
      return { name: '리그 MVP', told: '리그 MVP에 뽑힌' };
    case 'best_defender':
      return { name: '최우수 수비수', told: '최우수 수비수에 뽑힌' };
    case 'golden_boot':
      return { name: '득점왕', told: `${shared}득점왕에 오른` };
    case 'playmaker':
      return { name: '도움왕', told: `${shared}도움왕에 오른` };
    case 'golden_glove':
      return { name: '골든 글러브', told: `${shared}골든 글러브를 받은` };
    default:
      return { name: item.title, told: `${josa(item.title, '을/를')} 받은` };
  }
}

export function isDynastyEpilogueClosingScene(id: DynastyEpilogueSceneId): boolean {
  return CLOSING_SCENES.has(id);
}

export function buildDynastyEpilogueChapters(
  input: DynastyEpilogueInput,
): DynastyEpilogueChapter[] {
  const seed = `${input.id}|${input.clubName}`;
  const club = (input.clubName ?? '').trim() || '우리 구단';
  const mgr = managerLabel(input.managerName);
  const leagueName = (input.leagueKoreanName ?? '').trim() || '리그';
  const snaps = [...(input.seasonSnapshots ?? [])]
    .filter((s): s is DynastySeasonSnapshot => Boolean(s && typeof s.seasonNumber === 'number'))
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
  const snapBy = (n: number) => snaps.find((s) => s.seasonNumber === n);

  const leagueTitles = input.leagueTitles ?? snaps.filter((s) => s.isLeagueChampion).length;
  const cupTitles = input.cupTitles ?? snaps.filter((s) => s.cupWon).length;
  const uclTitles = input.uclTitles ?? snaps.filter((s) => s.uclWon).length;
  const trebleCount = input.trebleCount ?? snaps.filter((s) => s.isTreble).length;
  const totalTrophies = input.totalTrophies ?? leagueTitles + cupTitles + uclTitles;
  const hasLeagueThreepeat = input.hasLeagueThreepeat ?? leagueTitles === 3;
  const hasUclThreepeat = input.hasUclThreepeat ?? uclTitles === 3;
  const cupName = snaps[0]?.cupName ?? '국내 컵';
  // Old archives only kept the total, so the per-competition split may not add up
  const titleSplitKnown = leagueTitles + cupTitles + uclTitles === totalTrophies;

  const leagueVariant = getLeagueTrophyVariant(input.leagueId);
  const cupVariant = getDomesticCupTrophyVariant(input.leagueId);

  const cabinet = [...(input.trophyCabinet ?? [])];
  const clubItems = cabinet.filter((t) => t.category === 'club');
  const individualItems = cabinet.filter((t) => t.category === 'individual');
  const clubVariants: PixelTrophyVariant[] =
    clubItems.length > 0
      ? clubItems.map((t) => t.variant)
      : snaps.flatMap((s) => [
          ...(s.isLeagueChampion ? [leagueVariant] : []),
          ...(s.cupWon ? [cupVariant] : []),
          ...(s.uclWon ? (['ucl'] as PixelTrophyVariant[]) : []),
        ]);
  const hallVariants = [...clubVariants, ...individualItems.map((t) => t.variant)].slice(0, 10);
  const seasonTrophyCounts = [1, 2, 3].map((n) => {
    const s = snapBy(n);
    if (!s) return 0;
    return (s.isLeagueChampion ? 1 : 0) + (s.cupWon ? 1 : 0) + (s.uclWon ? 1 : 0);
  });
  const rankPath = snaps.map((s) => `${s.finalLeagueRank}`).join('→');
  const bestRank = snaps.length > 0 ? Math.min(...snaps.map((s) => s.finalLeagueRank)) : null;

  const baseScene = (over: Partial<DynastyEpilogueSceneParams> = {}): DynastyEpilogueSceneParams => ({
    trophyVariants: over.trophyVariants ?? [],
    trophyCount: over.trophyCount ?? totalTrophies,
    seasonTrophyCounts,
    ...(over.rivalColor ? { rivalColor: over.rivalColor } : {}),
    ...(over.cast?.length ? { cast: over.cast } : {}),
  });

  const squadRecords = [
    ...snaps.flatMap(squadOf),
    ...[...(input.finalStarters ?? []), ...(input.finalBench ?? [])].filter((p) => Boolean(p)),
  ];
  const castOf = (...who: { id?: string; name: string }[]): AppearanceInputPlayer[] =>
    who.flatMap((w) => lookFromSquadRecords(squadRecords, w) ?? []);

  const make = (
    sceneId: DynastyEpilogueSceneId,
    fields: Omit<DynastyEpilogueChapter, 'id' | 'sceneId' | 'scene'> & {
      scene?: Partial<DynastyEpilogueSceneParams>;
    },
  ): DynastyEpilogueChapter => {
    const { scene, ...rest } = fields;
    return {
      id: `${sceneId}${rest.seasonNumber ? `-s${rest.seasonNumber}` : ''}`,
      sceneId,
      ...rest,
      chips: rest.chips.slice(0, 3),
      scene: baseScene(scene),
    };
  };

  // ── 1) GENESIS (always first) ──
  const s1 = snapBy(1);
  const genesis = make('dynasty_genesis', {
    seasonNumber: s1 ? 1 : undefined,
    kicker: '프롤로그 · 시즌 1',
    title: pick(
      [
        '텅 빈 그라운드의 첫 아침',
        '전술판 앞에서 시작된 3년',
        '첫 휘슬을 기다리던 아침',
        '아직 발자국 없는 잔디',
        '개막일 아침',
      ],
      `${seed}-gen-t`,
    ),
    caption: s1
      ? pick(
          [
            `개막일 아침, 아무도 없는 ${leagueName} 그라운드에서 ${josa(mgr, '은/는')} ${club}의 첫 전술판을 펼쳤다. ${
              s1.isLeagueChampion
                ? `그리고 그 첫해, ${josa(club, '은/는')} 우승컵을 들었다.`
                : `첫 시즌 성적은 리그 ${s1.finalLeagueRank}위, ${s1.leagueRecord}.`
            }`,
            `이슬이 마르지 않은 개막일 아침, ${josa(mgr, '은/는')} ${club}의 선발 명단을 다시 고쳐 적었다. ${
              s1.isLeagueChampion
                ? `${josa(club, '은/는')} 첫 시즌부터 ${leagueName} 챔피언이 됐다.`
                : `첫해는 리그 ${s1.finalLeagueRank}위(${s1.leagueRecord})로 끝났다.`
            }`,
            `빈 관중석을 앞에 둔 ${club}의 첫날. ${josa(mgr, '은/는')} ${s1.formation ? formatFormationText(s1.formation) : '전술'} 구상을 마치고 터치라인으로 나갔다. ${
              s1.isLeagueChampion
                ? `${josa(club, '은/는')} 그 시즌에 곧바로 리그 정상에 올랐다.`
                : `그해 순위표에서 찾은 자리는 ${s1.finalLeagueRank}위(${s1.leagueRecord})였다.`
            }`,
            `${leagueName} 첫 경기 날, ${josa(mgr, '은/는')} ${club} 라커룸에 짧은 지시 하나만 남겼다. ${
              s1.isLeagueChampion
                ? `${josa(club, '은/는')} 그해 트로피로 답했다.`
                : `첫해 기록은 ${s1.leagueRecord}, 리그 ${s1.finalLeagueRank}위였다.`
            }`,
          ],
          `${seed}-gen-c`,
        )
      : pick(
          [
            `빈 그라운드의 전술판 앞에서 ${josa(mgr, '은/는')} ${club}의 3년을 시작했다.`,
            `아직 관중이 들어오지 않은 아침, ${josa(club, '와/과')} ${mgr}의 3년이 시작됐다.`,
            `전술 노트 한 권. ${club}의 3년은 거기서 출발했다.`,
          ],
          `${seed}-gen-c0`,
        ),
    chips: s1
      ? [
          { label: '시즌 1 리그', value: `${s1.finalLeagueRank}위`, tone: s1.isLeagueChampion ? 'gold' : 'slate' },
          { label: '전적', value: s1.leagueRecord, tone: 'slate' },
          s1.formation
            ? { label: '포메이션', value: formatFormationShort(s1.formation), tone: 'emerald' }
            : { label: '승점', value: `${s1.leaguePoints}`, tone: 'emerald' },
        ]
      : [
          { label: '무대', value: leagueName, tone: 'emerald' },
          { label: '기간', value: '3시즌', tone: 'slate' },
        ],
  });

  const middle: Candidate[] = [];

  // ── 2) BREAKOUT (awakening strictly attributed via awakenedSeasonNumber) ──
  {
    type Awk = { id: string; name: string; orig: number; gain: number; season: DynastySeasonNumber; youth: boolean };
    const bySeason = new Map<number, Map<string, Awk>>();
    const addAwk = (
      p: { id: string; name: string; isYouthAcademy?: boolean; awakening?: Player['awakening'] },
    ) => {
      const rec = p.awakening;
      const sn = rec?.awakenedSeasonNumber;
      if (!rec || sn === undefined) return;
      const m = bySeason.get(sn) ?? new Map<string, Awk>();
      if (!m.has(p.id)) {
        m.set(p.id, {
          id: p.id,
          name: p.name,
          orig: rec.originalOvr,
          gain: rec.ovrGain,
          season: sn,
          youth: isYouthLike(p),
        });
      }
      bySeason.set(sn, m);
    };
    for (const s of snaps) {
      for (const p of squadOf(s)) {
        if (p.awakening?.awakenedSeasonNumber === s.seasonNumber) addAwk(p);
      }
    }
    for (const p of [...(input.finalStarters ?? []), ...(input.finalBench ?? [])]) {
      if (p?.awakening?.awakenedSeasonNumber === 3) addAwk(p);
    }
    let best: Awk | null = null;
    let bestCount = 0;
    for (const [, m] of bySeason) {
      for (const a of m.values()) {
        if (!best || a.gain > best.gain || (a.gain === best.gain && a.season > best.season)) {
          best = a;
          bestCount = m.size;
        }
      }
    }
    if (best) {
      const after = best.orig + best.gain;
      const tail =
        bestCount > 1
          ? `그 시즌 각성한 선수는 모두 ${bestCount}명이었다.`
          : '코치들도 이만큼은 예상하지 못했다.';
      middle.push({
        score: 50 + best.gain * 3 + (best.youth ? 8 : 0) + bestCount * 2,
        chapter: make('dynasty_breakout', {
          seasonNumber: best.season,
          kicker: `시즌 ${best.season} · 각성`,
          title: pick(
            [
              '조명 아래 깨어난 에이스',
              '훈련장에서 시작된 변화',
              '시즌 도중 달라진 선수',
              '훈련장 불이 가장 늦게 꺼지던 해',
              '상대가 이름을 외우기 시작했다',
            ],
            `${seed}-bt`,
          ),
          caption: pick(
            [
              `시즌 ${best.season}, 늦게까지 불이 켜진 훈련장에서 ${josa(best.name, '이/가')} 각성했다. OVR ${best.orig}에서 ${josa(`${after}`, '으로/로')} 올랐다. ${tail}`,
              `시즌 ${best.season}, 말없이 훈련을 쌓던 ${best.name}의 OVR이 ${best.orig}에서 ${josa(`${after}`, '으로/로')} 뛰었다(+${best.gain}). ${tail}`,
              `시즌 ${best.season}, ${josa(best.name, '은/는')} ${club} 훈련장에 늘 끝까지 남았다. OVR ${best.orig}에서 ${josa(`${after}`, '으로/로')} 올라서는 데 한 시즌이면 충분했다. ${tail}`,
              `시즌 ${josa(`${best.season}`, '을/를')} 맞을 때 ${best.name}의 OVR은 ${best.orig}. 각성한 뒤에는 ${after}, 선발 명단에 가장 먼저 적히는 이름이 됐다.`,
            ],
            `${seed}-bc`,
          ),
          chips: [
            { label: '각성', value: `${best.orig}→${after}`, tone: 'ember' },
            { label: '상승폭', value: `+${best.gain}`, tone: 'gold' },
            { label: '그 시즌 각성', value: `${bestCount}명`, tone: 'slate' },
          ],
          scene: { cast: castOf(best) },
        }),
      });
    }
  }

  // ── 3) YOUTH STAR ──
  {
    type Youth = { id: string; name: string; ovr: number; age?: number; debut: number; goals: number; assists: number; awakened: boolean };
    const found = new Map<string, Youth>();
    for (const s of snaps) {
      for (const p of squadOf(s)) {
        if (!isYouthLike(p)) continue;
        const prev = found.get(p.id);
        if (!prev) {
          found.set(p.id, {
            id: p.id,
            name: p.name,
            ovr: p.ovr,
            age: typeof p.age === 'number' ? p.age : undefined,
            debut: s.seasonNumber,
            goals: p.goals ?? 0,
            assists: p.assists ?? 0,
            awakened: Boolean(p.awakening),
          });
        } else {
          prev.ovr = Math.max(prev.ovr, p.ovr);
          prev.awakened = prev.awakened || Boolean(p.awakening);
        }
      }
    }
    const list = Array.from(found.values()).sort(
      (a, b) => b.ovr + b.goals * 0.5 + (b.awakened ? 5 : 0) - (a.ovr + a.goals * 0.5 + (a.awakened ? 5 : 0)),
    );
    const y = list[0];
    if (y) {
      const debutSnapPlayer = squadOf(snapBy(y.debut)).find((p) => p.id === y.id);
      const debutGoals = debutSnapPlayer?.goals ?? 0;
      const debutAssists = debutSnapPlayer?.assists ?? 0;
      const agePrefix = y.age ? `${y.age}세 ` : '';
      const youthImpact =
        debutGoals + debutAssists > 0
          ? `그 시즌 ${[debutGoals > 0 ? `${debutGoals}골` : '', debutAssists > 0 ? `${debutAssists}도움` : ''].filter(Boolean).join(' ')}, 홈 관중은 새 이름을 외우기 시작했다.`
          : '홈 관중이 새 이름을 처음 부른 시즌이었다.';
      middle.push({
        about: [`youth:${y.id}`],
        score: 48 + (y.awakened ? 12 : 0) + Math.min(debutGoals, 20) / 2 + (y.ovr >= 80 ? 4 : 0),
        chapter: make('dynasty_youth_star', {
          seasonNumber: y.debut as DynastySeasonNumber,
          kicker: `시즌 ${y.debut} · 아카데미`,
          title:
            y.age !== undefined && y.age <= 19
              ? pick(
                  [
                    `${y.age === 18 ? '열여덟' : `${y.age}세`}, 터널 끝의 첫걸음`,
                    `${y.age}세 유스의 첫 시즌`,
                    '유스 구장에서 1군 무대로',
                  ],
                  `${seed}-yt-young`,
                )
              : pick(
                  [
                    '아카데미가 키운 새 얼굴',
                    '터널 끝의 첫걸음',
                    '유스 구장에서 올라온 선수',
                    '우리가 키운 선수',
                  ],
                  `${seed}-yt`,
                ),
          caption: pick(
            [
              `${agePrefix}아카데미 출신 ${josa(y.name, '이/가')} 시즌 ${y.debut}, 처음으로 터널을 걸어 나왔다. ${youthImpact}`,
              `시즌 ${y.debut}, ${club} 아카데미에서 자란 ${agePrefix}${josa(y.name, '이/가')} 1군 잔디를 밟았다. ${youthImpact}`,
              `돈을 들인 영입보다 박수가 컸다. ${agePrefix}유스 ${josa(y.name, '이/가')} 시즌 ${y.debut} 1군에 합류했다. ${youthImpact}`,
              `등번호를 받은 ${agePrefix}${josa(y.name, '은/는')} 시즌 ${y.debut} 선발 경쟁에 뛰어들었다. ${youthImpact}`,
            ],
            `${seed}-yc`,
          ),
          chips: [
            { label: '데뷔', value: `시즌 ${y.debut}`, tone: 'emerald' },
            { label: 'OVR', value: `${y.ovr}`, tone: y.awakened ? 'ember' : 'sky' },
            y.age
              ? { label: '나이', value: `${y.age}세`, tone: 'slate' }
              : { label: '공격 포인트', value: `${debutGoals + debutAssists}`, tone: 'slate' },
          ],
          scene: { cast: castOf(y) },
        }),
      });
    }
  }

  // ── 4) TITLE CLASH (a title won by a distance has no rival to race: it is told at the cabinet) ──
  {
    const runawayTitle = (s: DynastySeasonSnapshot): Candidate => {
      const rivalPoints = s.epilogueFacts?.titleRivalPoints;
      const gap = typeof rivalPoints === 'number' ? s.leaguePoints - rivalPoints : 0;
      return {
        about: [`s${s.seasonNumber}:league`],
        won: true,
        score: 52,
        chapter: make('dynasty_trophy_hall', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · 리그 우승`,
          title: pick(['진열장에 들어간 리그 트로피', '맨 윗줄에 적힌 이름', '리그 트로피가 온 날'], `${seed}-rt-${s.seasonNumber}`),
          caption: `시즌 ${s.seasonNumber}, ${josa(club, '이/가')} ${leagueName}에서 우승했다. ${
            gap > 0 && s.epilogueFacts?.titleRivalName
              ? `2위 ${josa(s.epilogueFacts.titleRivalName, '와/과')} 승점 ${gap}점 차, 전적은 ${s.leagueRecord}.`
              : `승점 ${s.leaguePoints}점, 전적은 ${s.leagueRecord}.`
          } 트로피는 그 주에 구단 진열장으로 옮겨졌다.`,
          chips: [
            { label: '리그', value: '1위', tone: 'gold' },
            { label: '승점', value: `${s.leaguePoints}`, tone: 'emerald' },
            { label: '전적', value: s.leagueRecord, tone: 'slate' },
          ],
          scene: { trophyVariants: [leagueVariant], trophyCount: 1 },
        }),
      };
    };
    for (const s of snaps) {
      if (s.finalLeagueRank > 2) continue;
      const f = s.epilogueFacts;
      if (f?.titleRivalName && typeof f.titleRivalPoints === 'number') {
        const gap = Math.abs(s.leaguePoints - f.titleRivalPoints);
        if (gap > 12) {
          if (s.isLeagueChampion) middle.push(runawayTitle(s));
          continue;
        }
        const h2h = (f.rivalH2HScores ?? []).slice(0, 2);
        const won = s.finalLeagueRank === 1;
        const gapText = gap === 0 ? '승점 동률' : `승점 ${gap}점 차`;
        const h2hStr = h2h.length > 0 ? `(${h2h.join(' · ')})` : '';
        middle.push({
          about: [`s${s.seasonNumber}:league`],
          won,
          score: 50 + Math.max(0, 10 - gap) * 2.5 + (won ? 4 : 0),
          chapter: make('dynasty_title_clash', {
            seasonNumber: s.seasonNumber,
            kicker: `시즌 ${s.seasonNumber} · 우승 경쟁`,
            title: pick(
              [
                '비 내리던 승점 6점짜리 밤',
                '조명탑 아래의 맞대결',
                '끝까지 간 우승 경쟁',
                '비에 젖은 순위표',
                '순위표 위쪽의 두 팀',
              ],
              `${seed}-ct-${s.seasonNumber}`,
            ),
            caption: pick(
              [
                `시즌 ${s.seasonNumber} 우승 경쟁의 고비는 ${josa(f.titleRivalName, '와/과')} 벌인 맞대결이었다${h2hStr}. ${
                  won
                    ? `최종 ${gapText}, 우승컵은 ${josa(club, '이/가')} 들었다.`
                    : `최종 ${gapText} 2위, 한 계단이 모자랐다.`
                }`,
                `${josa(f.titleRivalName, '와/과')} 선두를 다툰 시즌 ${s.seasonNumber}. ${h2h.length > 0 ? `맞대결은 ${h2h.join(', ')}. ` : ''}${
                  won
                    ? `마지막 라운드가 끝났을 때 순위표 맨 위에는 ${josa(club, '이/가')} 있었다(${gapText}).`
                    : `마지막 라운드가 끝났을 때 ${josa(club, '은/는')} 두 번째 줄에 있었다(${gapText}).`
                }`,
                `시즌 ${s.seasonNumber}에는 경기가 끝날 때마다 ${f.titleRivalName}의 결과부터 물었다. ${
                  won
                    ? `${gapText}, 그 버릇은 우승을 하고서야 없어졌다.`
                    : `${gapText} 준우승, 아쉬움이 오래 남았다.`
                }`,
              ],
              `${seed}-cc-${s.seasonNumber}`,
            ),
            chips: [
              { label: '리그', value: `${s.finalLeagueRank}위`, tone: won ? 'gold' : 'slate' },
              { label: '승점', value: `${s.leaguePoints}`, tone: 'emerald' },
              h2h[0]
                ? { label: '맞대결', value: h2h[0], tone: 'sky' }
                : { label: '승점 차', value: `${gap}`, tone: 'sky' },
            ],
            scene: { rivalColor: f.titleRivalPrimaryColor },
          }),
        });
      } else if (s.finalLeagueRank === 2) {
        middle.push({
          about: [`s${s.seasonNumber}:league`],
          score: 45,
          chapter: make('dynasty_title_clash', {
            seasonNumber: s.seasonNumber,
            kicker: `시즌 ${s.seasonNumber} · 우승 경쟁`,
            title: pick(['빗속의 마지막 레이스', '한 계단 아래, 2위', '끝내 바뀌지 않은 1위'], `${seed}-c2-${s.seasonNumber}`),
            caption: pick(
              [
                `시즌 ${s.seasonNumber}, 승점 ${s.leaguePoints}점을 쌓고도 리그 2위였다. 비에 젖은 전광판에는 다른 팀의 우승 소식이 떴다.`,
                `시즌 ${s.seasonNumber} 승점 ${s.leaguePoints}점, 최종 2위. 끝까지 따라갔지만 선두를 넘지는 못했다.`,
              ],
              `${seed}-c2c-${s.seasonNumber}`,
            ),
            chips: [
              { label: '리그', value: '2위', tone: 'slate' },
              { label: '승점', value: `${s.leaguePoints}`, tone: 'emerald' },
              { label: '전적', value: s.leagueRecord, tone: 'slate' },
            ],
          }),
        });
      } else if (s.isLeagueChampion) {
        middle.push(runawayTitle(s));
      }
    }
  }

  // ── 5) RIVAL BETRAYAL ──
  {
    const list = [...(input.betrayals ?? [])].filter((b) => b && b.playerName && b.toClubName);
    list.sort(
      (a, b) =>
        b.ovr + b.goalsWithUser * 0.5 + (b.wonTrophyWithUser ? 6 : 0) -
        (a.ovr + a.goalsWithUser * 0.5 + (a.wonTrophyWithUser ? 6 : 0)),
    );
    const b = list[0];
    if (b) {
      const historyLead =
        b.appearancesWithUser > 0
          ? b.goalsWithUser > 0
            ? `${club}에서 ${b.appearancesWithUser}경기 ${b.goalsWithUser}골을 남긴 `
            : `${club}에서 ${b.appearancesWithUser}경기를 뛴 `
          : `${josa(club, '을/를')} 떠난 `;
      middle.push({
        score: 50 + Math.max(0, b.ovr - 78) + (b.wonTrophyWithUser ? 8 : 0),
        chapter: make('dynasty_rival_betrayal', {
          seasonNumber: b.seasonNumber,
          kicker: `시즌 ${b.seasonNumber} · 라이벌 팀으로`,
          title: pick(
            [
              '둘로 갈라진 관중석',
              '옛 제자의 다른 유니폼',
              '상대 팀에 선 어제의 동료',
              '바뀐 엠블럼',
            ],
            `${seed}-rb`,
          ),
          caption: pick(
            [
              `시즌 ${b.seasonNumber}, ${historyLead}${josa(b.playerName, '이/가')} ${b.toClubName} 유니폼을 입었다. 그 소식에 관중석은 둘로 갈라졌다.`,
              `한때 같은 엠블럼을 달았던 ${josa(b.playerName, '이/가')} 시즌 ${b.seasonNumber} ${josa(b.toClubName, '으로/로')} 향했다. 라커룸에 남은 선수들은 다음 맞대결 날짜부터 찾아봤다.`,
              `시즌 ${b.seasonNumber}, ${historyLead}${josa(b.playerName, '은/는')} ${b.toClubName} 선수가 됐다. 옛 응원가를 부르던 팬들은 할 말을 잃었다.`,
            ],
            `${seed}-rbc`,
          ),
          chips: [
            { label: '새 소속', value: b.toClubName, tone: 'ember' },
            { label: 'OVR', value: `${b.ovr}`, tone: 'slate' },
            b.appearancesWithUser > 0
              ? { label: '함께한 경기', value: `${b.appearancesWithUser}`, tone: 'sky' }
              : { label: '포지션', value: b.position, tone: 'sky' },
          ],
          scene: { rivalColor: b.toClubPrimaryColor, cast: castOf({ name: b.playerName }) },
        }),
      });
    }
  }

  // ── 6) CUP NIGHT ──
  {
    for (const s of snaps) {
      if (!s.cupWon) continue;
      const f = s.epilogueFacts;
      const decided = f?.cupFinalDecidedBy;
      const opp = f?.cupFinalOpponentName;
      const sc = f?.cupFinalScore;
      let caption: string;
      if (opp && sc) {
        if (decided === 'penalties' && f?.cupFinalPenaltyScore) {
          caption = pick(
            [
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. 연장까지 ${sc}, 승부차기 ${f.cupFinalPenaltyScore}. 마지막 키커의 차례가 끝나자 벤치가 모두 뛰어나왔다.`,
              `120분 동안 ${sc}, 승부차기 ${f.cupFinalPenaltyScore}. 시즌 ${s.seasonNumber} ${s.cupName} 결승은 ${josa(club, '이/가')} 가져갔다.`,
              `시즌 ${s.seasonNumber}, ${josa(opp, '을/를')} 상대한 ${s.cupName} 결승은 11미터 지점에서 갈렸다(${sc}, PK ${f.cupFinalPenaltyScore}). 주장이 컵을 들자 종이꽃이 밤하늘로 날렸다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        } else if (decided === 'et') {
          caption = pick(
            [
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. 연장 끝에 ${sc}, 자정이 가까워서야 컵을 들었다.`,
              `90분으로 끝나지 않은 시즌 ${s.seasonNumber} ${s.cupName} 결승. 연장까지 뛰어 ${josa(sc, '으로/로')} 이긴 ${club} 선수들은 두 팔을 들고 관중석으로 달려갔다.`,
              `다리가 풀리는 연장전 끝에 ${josa(opp, '을/를')} ${josa(sc, '으로/로')} 꺾은 시즌 ${s.seasonNumber}. ${josa(s.cupName, '은/는')} 끝까지 뛴 쪽이 가져갔다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        } else {
          caption = pick(
            [
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. ${sc} 승리로 트로피가 ${club}에 왔다.`,
              `한 경기로 끝나는 승부에서 ${josa(opp, '을/를')} ${josa(sc, '으로/로')} 이겼다. 시즌 ${s.seasonNumber} ${s.cupName} 결승의 밤, 관중석에는 ${club} 노래가 끊이지 않았다.`,
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${sc} 승리. 휘슬이 울리자 ${josa(mgr, '와/과')} 선수단은 트로피를 향해 달려갔다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        }
      } else {
        caption = pick(
          [
            `시즌 ${s.seasonNumber}, ${s.cupName} 우승. 마지막 상대까지 넘은 밤, ${josa(club, '은/는')} 컵을 높이 들었다.`,
            `한 번 지면 끝나는 대회에서 끝까지 남은 시즌 ${s.seasonNumber}. ${s.cupName} 트로피가 ${club} 진열장에 들어갔다.`,
          ],
          `${seed}-cnc0-${s.seasonNumber}`,
        );
      }
      middle.push({
        about: [`s${s.seasonNumber}:cup`],
        won: true,
        score: 55 + (decided === 'penalties' ? 16 : decided === 'et' ? 10 : 0) + s.seasonNumber * 0.5,
        chapter: make('dynasty_cup_night', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · 컵 결승`,
          title:
            decided === 'penalties'
              ? pick(['열한 걸음 끝의 컵', '승부차기로 가져온 컵', '마지막 키커까지 간 결승'], `${seed}-cn-pk-${s.seasonNumber}`)
              : pick(
                  ['자정 무렵의 컵 결승', '밤하늘 아래 든 컵', '한 경기로 끝난 승부', '결승 휘슬이 울린 뒤'],
                  `${seed}-cn-${s.seasonNumber}`,
                ),
          caption,
          chips: [
            { label: '대회', value: s.cupName, tone: 'gold' },
            sc
              ? { label: '결승', value: sc, tone: 'emerald' }
              : { label: '결과', value: '우승', tone: 'emerald' },
            decided === 'penalties' && f?.cupFinalPenaltyScore
              ? { label: '승부차기', value: f.cupFinalPenaltyScore, tone: 'ember' }
              : { label: '컵 우승', value: `${cupTitles}회`, tone: 'slate' },
          ],
          scene: { trophyVariants: [cupVariant], trophyCount: 1 },
        }),
      });
    }
  }

  // ── 7) REBUILD WINTER (farewell + new era) ──
  {
    let bestCand: Candidate | null = null;
    for (const [a, b] of [
      [snapBy(1), snapBy(2)],
      [snapBy(2), snapBy(3)],
    ] as const) {
      const diff = computeDynastySeasonSquadDiff(a, b);
      if (!diff) continue;
      const leavers = [
        ...diff.retired.map((p) => ({ ...p, retired: true })),
        ...diff.departed
          .filter((p) => typeof p.age === 'number' && p.age >= 31)
          .map((p) => ({ ...p, retired: false })),
      ].sort((x, y) => (y.oldOvr ?? 0) - (x.oldOvr ?? 0));
      const v = leavers[0];
      if (!v) continue;
      const newcomers = diff.joined.length + diff.youthPromoted.length;
      const from = diff.fromSeason;
      const ageLabel = v.age ? `${v.age}세 ` : '';
      const nextEraTail =
        newcomers > 0
          ? `다음 시즌 명단에는 새 이름 ${newcomers}명이 올라왔다.`
          : '빈자리는 남은 선수들이 나눠 맡았다.';
      const cand: Candidate = {
        about: [`leaver:${v.playerId}`],
        score: 44 + Math.max(0, (v.oldOvr ?? 78) - 78) + diff.retired.length * 2 + diff.youthPromoted.length * 2,
        chapter: make('dynasty_rebuild_winter', {
          seasonNumber: from,
          kicker: `시즌 ${from} → ${diff.toSeason} · 오프시즌`,
          title: pick(
            [
              '베테랑의 작별, 다음 세대의 시작',
              '마지막 박수를 받은 날',
              '이름표를 떼어 낸 오프시즌',
              '마지막 인사, 다시 시작하는 팀',
            ],
            `${seed}-rw-${from}`,
          ),
          caption: pick(
            [
              `${josa(`시즌 ${from}`, '이/가')} 끝나고 ${ageLabel}베테랑 ${josa(v.playerName, '이/가')} 박수를 받으며 그라운드를 떠났다. ${nextEraTail}`,
              `시즌 ${josa(`${from}`, '을/를')} 끝으로 ${ageLabel}${josa(v.playerName, '이/가')} 라커룸을 비웠다. ${nextEraTail}`,
              `${v.playerName}의 작별 인사는 짧았다. 짐을 싼 오프시즌, 동료들이 훈련장 문 앞까지 나왔다. ${nextEraTail}`,
            ],
            `${seed}-rwc-${from}`,
          ),
          chips: [
            { label: v.retired ? '은퇴' : '작별', value: `OVR ${v.oldOvr ?? '-'}`, tone: 'sky' },
            { label: '떠난 선수', value: `${diff.retired.length + diff.departed.length}명`, tone: 'slate' },
            { label: '새 얼굴', value: `${newcomers}명`, tone: 'emerald' },
          ],
          scene: { cast: castOf({ id: v.playerId, name: v.playerName }) },
        }),
      };
      if (!bestCand || cand.score > bestCand.score) bestCand = cand;
    }
    if (bestCand) middle.push(bestCand);
  }

  // ── 8) UCL SUMMIT ──
  {
    let running = 0;
    for (const s of snaps) {
      if (!s.uclWon) continue;
      running += 1;
      const f = s.epilogueFacts;
      const opp = f?.uclFinalOpponentName;
      const sc = f?.uclFinalScore;
      const pen = f?.uclFinalDecidedBy === 'penalties' ? f?.uclFinalPenaltyScore : undefined;
      const scorePhrase = sc ? (pen ? `${sc}(승부차기 ${pen})로` : josa(sc, '으로/로')) : '';
      const caption =
        opp && sc
          ? pick(
              [
                `시즌 ${s.seasonNumber} 챔피언스리그 결승, 별이 쏟아지는 밤 ${josa(opp, '을/를')} ${scorePhrase} 꺾었다. ${club}의 ${ordinalKo(running)} 빅이어였다.`,
                `시즌 ${s.seasonNumber} 챔피언스리그 결승 상대는 ${opp}. ${scorePhrase} 이긴 ${club} 선수들은 ${ordinalKo(running)} 빅이어에 차례로 입을 맞췄다.`,
                `시즌 ${s.seasonNumber} 챔피언스리그 결승, ${josa(opp, '을/를')} ${scorePhrase} 이겼다. 그해 유럽 챔피언은 ${club}, 구단의 ${ordinalKo(running)} 빅이어였다.`,
              ],
              `${seed}-usc-${s.seasonNumber}`,
            )
          : pick(
              [
                `시즌 ${s.seasonNumber} 챔피언스리그 결승에서 ${josa(club, '은/는')} ${ordinalKo(running)} 빅이어를 들어 올렸다.`,
                `시즌 ${s.seasonNumber}의 유럽 챔피언은 ${club}. ${ordinalKo(running)} 빅이어가 밤하늘 아래 반짝였다.`,
              ],
              `${seed}-usc0-${s.seasonNumber}`,
            );
      middle.push({
        about: [`s${s.seasonNumber}:ucl`],
        won: true,
        score: 78 + (pen ? 8 : 0) + (running === 1 ? 4 : 0) + s.seasonNumber * 0.5,
        chapter: make('dynasty_ucl_summit', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · 유럽 정상`,
          title: pick(
            [
              '빅이어를 든 밤',
              '별이 뜬 결승 무대',
              '유럽 결승의 마지막 휘슬',
              '빅이어에 새긴 이름',
            ],
            `${seed}-us-${s.seasonNumber}`,
          ),
          caption,
          chips: [
            { label: 'UCL', value: '우승', tone: 'gold' },
            sc
              ? { label: '결승', value: pen ? `${sc} (PK ${pen})` : sc, tone: 'sky' }
              : { label: '시즌', value: `${s.seasonNumber}`, tone: 'sky' },
            { label: '빅이어', value: `${uclTitles}회`, tone: 'emerald' },
          ],
          scene: { trophyVariants: ['ucl'], trophyCount: uclTitles },
        }),
      });
    }
  }

  // ── 8b) IRON FORTRESS (unbeaten or <=2 losses dominant defensive campaign) ──
  {
    let bestFortress: Candidate | null = null;
    for (const s of snaps) {
      const m = /(\d+)승\s*(\d+)무\s*(\d+)패/.exec(s.leagueRecord ?? '');
      if (!m) continue;
      const wins = Number(m[1]);
      const losses = Number(m[3]);
      if (losses > 2 || wins < 20) continue;
      const unbeaten = losses === 0;
      const cand: Candidate = {
        score: (unbeaten ? 74 : 54) + (2 - losses) * 5 + (s.isLeagueChampion ? 6 : 0),
        chapter: make('dynasty_iron_fortress', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · ${unbeaten ? '무패' : `단 ${losses}패`}`,
          title: unbeaten
            ? pick(['끝까지 서 있던 성벽', '한 번도 지지 않은 시즌'], `${seed}-if-u-${s.seasonNumber}`)
            : pick(['좀처럼 지지 않던 팀', '거의 지지 않은 시즌'], `${seed}-if-${s.seasonNumber}`),
          caption: unbeaten
            ? `시즌 ${s.seasonNumber} ${leagueName}, ${josa(club, '은/는')} ${s.leagueRecord}. 마지막 라운드까지 이 팀을 이긴 상대는 없었다.`
            : `시즌 ${s.seasonNumber}, ${josa(club, '이/가')} ${leagueName}에서 진 경기는 ${losses === 1 ? '한' : '두'} 번뿐이었다. 최종 전적은 ${s.leagueRecord}.`,
          chips: [
            { label: '시즌 전적', value: s.leagueRecord, tone: 'emerald' },
            { label: '승점', value: `${s.leaguePoints}`, tone: 'gold' },
            { label: unbeaten ? '기록' : '패배', value: unbeaten ? '무패' : `${losses}패`, tone: 'sky' },
          ],
          // that season's own keeper and back line stand in front of the goal
          scene: { cast: castOf(...(s.startersSnapshot ?? []).filter((p) => p.position === 'GK' || p.position === 'DF')) },
        }),
      };
      if (!bestFortress || cand.score > bestFortress.score) bestFortress = cand;
    }
    if (bestFortress) middle.push(bestFortress);
  }

  // ── 8c) LATE MIRACLE (extra-time / penalty final win or dramatic high-points surge) ──
  {
    for (const s of snaps) {
      const f = s.epilogueFacts;
      const isUclDrama = s.uclWon && (f?.uclFinalDecidedBy === 'et' || f?.uclFinalDecidedBy === 'penalties');
      const isCupDrama = s.cupWon && (f?.cupFinalDecidedBy === 'et' || f?.cupFinalDecidedBy === 'penalties');
      if (!isUclDrama && !isCupDrama) continue;
      const opp = isUclDrama ? f?.uclFinalOpponentName : f?.cupFinalOpponentName;
      const sc = isUclDrama ? f?.uclFinalScore : f?.cupFinalScore;
      const pen = isUclDrama ? f?.uclFinalPenaltyScore : f?.cupFinalPenaltyScore;
      const stageLabel = isUclDrama ? '챔피언스리그 결승' : `${s.cupName} 결승`;
      middle.push({
        about: [`s${s.seasonNumber}:${isUclDrama ? 'ucl' : 'cup'}`],
        won: true,
        score: (isUclDrama ? 72 : 60) + (pen ? 6 : 0),
        chapter: make('dynasty_late_miracle', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · 연장 승부`,
          title: pick(
            ['90분으로 끝나지 않은 결승', '연장까지 간 밤', '끝까지 남은 한 팀'],
            `${seed}-lm-${s.seasonNumber}`,
          ),
          caption: opp && sc
            ? pen
              ? `시즌 ${s.seasonNumber} ${stageLabel}, ${josa(opp, '와/과')} ${josa(sc, '으로/로')} 비긴 뒤 승부차기 ${pen}. 마지막에 웃은 쪽은 ${club} 벤치였다.`
              : `시즌 ${s.seasonNumber} ${stageLabel}, ${josa(opp, '와/과')} 연장까지 간 끝에 ${josa(sc, '으로/로')} 이겼다. 휘슬이 울리자 다리를 부여잡고 주저앉은 선수가 한둘이 아니었다.`
            : `시즌 ${s.seasonNumber} ${stageLabel}, 연장까지 간 승부에서 ${josa(club, '이/가')} 이겼다.`,
          chips: [
            { label: '무대', value: isUclDrama ? 'UCL 결승' : s.cupName, tone: 'gold' },
            sc ? { label: '스코어', value: sc, tone: 'ember' } : { label: '결과', value: '우승', tone: 'ember' },
            pen ? { label: '승부차기', value: pen, tone: 'sky' } : { label: '승부', value: '연장전', tone: 'sky' },
          ],
          scene: { trophyVariants: [isUclDrama ? 'ucl' : cupVariant], trophyCount: 1 },
        }),
      });
    }
  }

  // ── 8d) BATON PASS (veteran departure + youth graduate stepping up in same transition) ──
  {
    let bestBaton: Candidate | null = null;
    for (const [a, b] of [
      [snapBy(1), snapBy(2)],
      [snapBy(2), snapBy(3)],
    ] as const) {
      const diff = computeDynastySeasonSquadDiff(a, b);
      if (!diff || diff.youthPromoted.length === 0) continue;
      const vet = [...diff.retired, ...diff.departed.filter((p) => (p.age ?? 0) >= 30)]
        .sort((x, y) => (y.oldOvr ?? 0) - (x.oldOvr ?? 0))[0];
      const grad = diff.youthPromoted[0];
      if (!vet || !grad) continue;
      const cand: Candidate = {
        about: [`leaver:${vet.playerId}`, `youth:${grad.playerId}`],
        score: 52 + diff.youthPromoted.length * 4,
        chapter: make('dynasty_baton_pass', {
          seasonNumber: diff.toSeason,
          kicker: `시즌 ${diff.fromSeason} → ${diff.toSeason} · 바통 터치`,
          title: pick(['해 질 녘에 건넨 완장', '베테랑에서 유스로', '떠나는 선수, 올라온 선수'], `${seed}-bp-${diff.toSeason}`),
          caption: `${josa(vet.playerName, '이/가')} 떠난 시즌, 아카데미에서 ${josa(grad.playerName, '이/가')} 올라왔다. 노을 진 센터서클에서 ${club}의 유니폼 하나가 주인을 바꿨다.`,
          chips: [
            { label: '떠난 선수', value: vet.playerName, tone: 'slate' },
            { label: '올라온 유스', value: grad.playerName, tone: 'emerald' },
            { label: '유스 승격', value: `${diff.youthPromoted.length}명`, tone: 'sky' },
          ],
          scene: {
            cast: castOf(
              { id: vet.playerId, name: vet.playerName },
              { id: grad.playerId, name: grad.playerName },
            ),
          },
        }),
      };
      if (!bestBaton || cand.score > bestBaton.score) bestBaton = cand;
    }
    if (bestBaton) middle.push(bestBaton);
  }

  // ── 8e) RAINY FINAL TEARS (heartbreaking UCL or Cup final runner-up) ──
  {
    const heartbreakSnap = snaps.find((s) => s.uclResultLabel === '준우승' || s.cupResultLabel === '준우승');
    if (heartbreakSnap) {
      const isUcl = heartbreakSnap.uclResultLabel === '준우승';
      const f = heartbreakSnap.epilogueFacts;
      const opp = isUcl ? f?.uclFinalOpponentName : f?.cupFinalOpponentName;
      const sc = isUcl ? f?.uclFinalScore : f?.cupFinalScore;
      const pen = isUcl ? f?.uclFinalPenaltyScore : f?.cupFinalPenaltyScore;
      const finalName = `${isUcl ? '챔피언스리그' : heartbreakSnap.cupName} 결승`;
      middle.push({
        about: [`s${heartbreakSnap.seasonNumber}:${isUcl ? 'ucl' : 'cup'}`],
        score: isUcl ? 62 : 48,
        chapter: make('dynasty_rainy_final_tears', {
          seasonNumber: heartbreakSnap.seasonNumber,
          kicker: `시즌 ${heartbreakSnap.seasonNumber} · 준우승`,
          title: pick(['빗속 결승, 은메달', '트로피 앞에서 멈춘 밤', '비에 젖은 시상대'], `${seed}-rf-${heartbreakSnap.seasonNumber}`),
          caption: opp && sc
            ? pen
              ? `시즌 ${heartbreakSnap.seasonNumber} ${finalName}, ${josa(opp, '와/과')} ${josa(sc, '으로/로')} 비기고 승부차기 ${josa(pen, '으로/로')} 졌다. 비는 시상식이 끝날 때까지 그치지 않았다.`
              : `시즌 ${heartbreakSnap.seasonNumber} ${finalName}, ${opp}에 ${josa(sc, '으로/로')} 졌다. 비는 시상식이 끝날 때까지 그치지 않았다.`
            : `시즌 ${heartbreakSnap.seasonNumber} ${finalName}에서 졌다. ${club} 선수들은 비를 맞으며 상대가 컵을 드는 장면까지 지켜봤다.`,
          chips: [
            { label: '대회', value: isUcl ? 'UCL 결승' : heartbreakSnap.cupName, tone: 'sky' },
            { label: '결과', value: sc ? `${sc}${pen ? ` (PK ${pen})` : ''} 준우승` : '준우승', tone: 'ember' },
            { label: '리그', value: `${heartbreakSnap.finalLeagueRank}위`, tone: 'slate' },
          ],
        }),
      });
    }
  }

  // ── 8f) GOLDEN GALA (individual awards such as Ballon d'Or / Golden Boot / MVP) ──
  if (individualItems.length > 0) {
    const topAward =
      individualItems.find((a) => a.variant === 'ballon_dor') ??
      individualItems.find((a) => a.variant === 'league_mvp') ??
      individualItems[0];
    const award = awardWords(topAward);
    middle.push({
      score: 54 + individualItems.length * 4 + (topAward.variant === 'ballon_dor' ? 12 : 0),
      chapter: make('dynasty_golden_gala', {
        seasonNumber: topAward.seasonNumber,
        kicker: `시즌 ${topAward.seasonNumber} · 시상식`,
        title: pick(['레드카펫에 선 날', '개인상을 받은 밤', '시상식에서 불린 이름'], `${seed}-gg`),
        caption: `${topAward.recipientName ? `${josa(topAward.recipientName, '이/가')} ` : ''}${award.told} 밤. ${
          individualItems.length > 1
            ? `3시즌 동안 ${josa(club, '이/가')} 가져온 개인상은 모두 ${individualItems.length}개였다.`
            : `${josa(club, '이/가')} 3시즌 동안 받은 유일한 개인상이었다.`
        }`,
        chips: [
          { label: '대표 수상', value: award.name, tone: 'gold' },
          ...(topAward.recipientName ? [{ label: '수상자', value: topAward.recipientName, tone: 'emerald' as const }] : []),
          { label: '개인상 합계', value: `${individualItems.length}개`, tone: 'sky' },
        ],
        scene: {
          trophyVariants: individualItems.slice(0, 3).map((a) => a.variant),
          trophyCount: individualItems.length,
          cast: topAward.recipientName ? castOf({ name: topAward.recipientName }) : [],
        },
      }),
    });
  }

  // ── 9) Closing chapters ──
  const bestRankText = bestRank !== null ? `${bestRank}위` : '-';
  const runnerUps = snaps.reduce(
    (n, s) =>
      n +
      (s.finalLeagueRank === 2 ? 1 : 0) +
      (s.cupResultLabel === '준우승' ? 1 : 0) +
      (s.uclResultLabel === '준우승' ? 1 : 0),
    0,
  );
  const pointsSum = snaps.reduce((n, s) => n + (s.leaguePoints ?? 0), 0);

  const trophyHall = (): DynastyEpilogueChapter => {
    const indText = individualItems.length > 0 ? `와 개인상 ${individualItems.length}개` : '';
    return make('dynasty_trophy_hall', {
      kicker: '에필로그 · 트로피함',
      title: pick(
        [
          '진열장에 놓인 3년',
          '박물관으로 간 트로피',
          '트로피함에 불이 켜지면',
          '트로피로 남은 3시즌',
        ],
        `${seed}-th`,
      ),
      caption: pick(
        [
          titleSplitKnown
            ? `구단 박물관 진열장에 3년의 기록이 놓였다. 리그 ${leagueTitles}회, ${cupName} ${cupTitles}회, 챔피언스리그 ${uclTitles}회. 모두 ${totalTrophies}개의 우승 트로피${indText}였다.`
            : `구단 박물관 진열장에 3년의 기록이 놓였다. 모두 ${totalTrophies}개의 우승 트로피${indText}였다.`,
          titleSplitKnown
            ? `구단 트로피함에 리그 ${leagueTitles}·컵 ${cupTitles}·UCL ${uclTitles}, 모두 ${totalTrophies}개의 우승 ${josa(`트로피${indText}`, '이/가')} 나란히 놓였다.`
            : `구단 트로피함에 ${totalTrophies}개의 우승 ${josa(`트로피${indText}`, '이/가')} 나란히 놓였다.`,
          `${josa(mgr, '와/과')} ${josa(club, '이/가')} 함께 보낸 3년은 트로피 ${josa(`${totalTrophies}개${indText}`, '으로/로')} 남았다.`,
        ],
        `${seed}-thc`,
      ),
      chips: [
        { label: '우승 트로피', value: `${totalTrophies}개`, tone: 'gold' },
        individualItems.length > 0
          ? { label: '개인상', value: `${individualItems.length}개`, tone: 'sky' }
          : { label: '리그 순위', value: rankPath || '-', tone: 'sky' },
        input.grade
          ? { label: '왕조 등급', value: input.grade, tone: 'emerald' }
          : { label: '트레블', value: `${trebleCount}회`, tone: 'emerald' },
      ],
      scene: { trophyVariants: hallVariants, trophyCount: totalTrophies },
    });
  };

  const wallOfFame = (): DynastyEpilogueChapter => {
    const xiCount = (input.dynastyBestXi ?? []).length;
    return make('dynasty_wall_of_fame', {
      kicker: '에필로그 · 명예의 벽',
      title: pick(
        ['구장 복도에 걸린 유니폼', '3시즌의 유니폼이 걸린 벽', '팬들이 걸음을 멈추는 벽'],
        `${seed}-wof`,
      ),
      caption: `${club} 홈구장 명예의 벽에 3시즌의 유니폼과 기록이 나란히 걸렸다. 리그 순위 ${rankPath || bestRankText}${totalTrophies > 0 ? `, 우승 ${totalTrophies}회` : ''}. 팬들은 경기 날마다 이 벽 앞에 멈춰 선다.`,
      chips: [
        totalTrophies > 0
          ? { label: '3시즌 우승', value: `${totalTrophies}개`, tone: 'gold' }
          : { label: '최고 순위', value: bestRankText, tone: 'gold' },
        { label: '리그 순위', value: rankPath || bestRankText, tone: 'emerald' },
        xiCount > 0
          ? { label: '베스트 11', value: `${xiCount}명`, tone: 'sky' }
          : { label: '3시즌 승점', value: `${pointsSum}`, tone: 'sky' },
      ],
      scene: { trophyVariants: clubVariants.slice(0, 3), trophyCount: totalTrophies },
    });
  };

  const parade = (): DynastyEpilogueChapter => {
    const feats: string[] = [];
    if (hasLeagueThreepeat) feats.push(`${leagueName} 3년 연속 우승`);
    if (hasUclThreepeat) feats.push('챔피언스리그 3년 연속 우승');
    if (trebleCount > 0) feats.push(trebleCount > 1 ? `트레블 ${trebleCount}회` : '트레블');
    const featText =
      feats.length > 0
        ? feats.join('와 ').replace(/와 (?=[^와]*와 )/g, ', ')
        : `3시즌 우승 ${totalTrophies}회`;
    return make('dynasty_threepeat_parade', {
      kicker: '에필로그 · 퍼레이드',
      title: pick(
        [
          '불꽃놀이 아래의 오픈톱 버스',
          '도시가 멈춘 밤',
          '거리로 나온 팬들',
          '우승 버스가 지나간 거리',
        ],
        `${seed}-pp`,
      ),
      caption: pick(
        [
          `3년의 마지막 밤, 오픈톱 버스가 불꽃놀이 아래 도시를 돌았다. ${featText}, 트로피 ${totalTrophies}개. ${josa(club, '은/는')} 3년 치 우승을 버스 한 대에 싣고 팬들 앞에 섰다.`,
          `도시가 ${club}의 색으로 덮였다. ${featText} 기념 행진, ${josa(mgr, '와/과')} 선수단이 트로피 ${totalTrophies}개를 들고 팬들 사이를 지나갔다.`,
          `불꽃놀이가 이어진 마지막 행진. ${featText}의 주인공들은 트로피 ${totalTrophies}개를 싣고 천천히 달렸다.`,
        ],
        `${seed}-ppc`,
      ),
      chips: [
        { label: '우승 트로피', value: `${totalTrophies}개`, tone: 'gold' },
        { label: '리그', value: `${leagueTitles}회`, tone: 'emerald' },
        trebleCount > 0
          ? { label: '트레블', value: `${trebleCount}회`, tone: 'ember' }
          : { label: 'UCL', value: `${uclTitles}회`, tone: 'sky' },
      ],
      scene: { trophyVariants: clubVariants.slice(0, 6), trophyCount: totalTrophies },
    });
  };

  const monument = (): DynastyEpilogueChapter => {
    const pedestal =
      totalTrophies > 0
        ? snaps.length > 0
          ? `받침대에는 리그 순위 ${rankPath}, 우승 트로피 ${totalTrophies}개가 새겨졌다.`
          : `받침대에는 우승 트로피 ${totalTrophies}개가 새겨졌다.`
        : snaps.length > 0
          ? `받침대에는 세 시즌의 리그 순위 ${josa(rankPath, '이/가')} 새겨졌다.`
          : '받침대에는 세 시즌의 날짜가 새겨졌다.';
    return make('dynasty_monument', {
      kicker: '에필로그 · 기념비',
      title: pick(
        [
          '광장에 새겨진 3년',
          '경기장 앞의 기념비',
          '팬들이 사진을 찍는 자리',
          '받침대에 새긴 이름',
        ],
        `${seed}-mn`,
      ),
      caption: pick(
        [
          `경기장 앞 광장에 ${club}의 문장과 ${mgr}의 실루엣을 새긴 기념비가 세워졌다. ${pedestal}`,
          `${club} 홈구장 앞 광장에 ${mgr}의 3년을 기리는 기념비가 섰다. 경기 날이면 팬들이 그 앞에서 사진을 찍는다. ${pedestal}`,
          `${josa(club, '와/과')} ${mgr}, 두 이름을 나란히 새긴 돌이 경기장 앞 광장에 놓였다. ${pedestal}`,
        ],
        `${seed}-mnc`,
      ),
      chips: [
        totalTrophies > 0 || snaps.length === 0
          ? { label: '3시즌 우승', value: `${totalTrophies}개`, tone: 'gold' }
          : { label: '3시즌 승점', value: `${pointsSum}`, tone: 'gold' },
        snaps.length > 0
          ? { label: '리그 순위', value: rankPath, tone: 'emerald' }
          : { label: '리그', value: `${leagueTitles}회`, tone: 'emerald' },
        input.grade
          ? { label: '왕조 등급', value: input.grade, tone: 'sky' }
          : { label: '최고 순위', value: bestRankText, tone: 'sky' },
      ],
      scene: { trophyVariants: clubVariants.slice(0, 3), trophyCount: totalTrophies },
    });
  };

  const bittersweet = (): DynastyEpilogueChapter => {
    const zeroTail =
      bestRank !== null
        ? `리그 최고 성적은 ${bestRank}위였다.`
        : '함께 버틴 3년이 남았다.';
    return make('dynasty_bittersweet_sunset', {
      kicker: '에필로그 · 노을',
      title: pick(
        [
          '노을 진 빈 관중석',
          '해 질 녘의 뒷모습',
          '마지막 경기가 끝난 저녁',
          '불이 꺼지는 경기장',
        ],
        `${seed}-bs`,
      ),
      caption:
        totalTrophies === 0
          ? pick(
              [
                `해 질 녘, 텅 빈 관중석 앞에 ${josa(mgr, '이/가')} 혼자 섰다. 3시즌 동안 우승 트로피는 없었다. ${zeroTail}`,
                `노을이 잔디를 덮은 마지막 저녁. ${josa(club, '은/는')} 우승컵에 끝내 닿지 못했다. ${zeroTail}`,
                `${josa(mgr, '은/는')} 빈 스탠드를 한참 바라봤다. 진열장은 비었지만 약속한 3년은 다 채웠다. ${zeroTail}`,
              ],
              `${seed}-bsc0`,
            )
          : pick(
              [
                `해 질 녘, 텅 빈 관중석 앞에 ${josa(mgr, '이/가')} 혼자 섰다. 들어 올린 우승컵도, 놓친 우승컵도 ${club}의 3년이었다.`,
                `이긴 날만큼 진 날도 또렷했다. 노을 아래에서 ${josa(mgr, '은/는')} ${club}의 3년을 마무리했다.`,
                `마지막 휘슬 뒤 경기장이 조용해졌다. ${josa(club, '은/는')} 트로피 ${totalTrophies}개로 3년을 마쳤다.`,
              ],
              `${seed}-bsc1`,
            ),
      chips: [
        { label: '최고 순위', value: `리그 ${bestRankText}`, tone: 'sky' },
        runnerUps > 0 || snaps.length === 0
          ? { label: '준우승', value: `${runnerUps}회`, tone: 'ember' }
          : { label: '리그 순위', value: rankPath, tone: 'ember' },
        snaps.length > 0
          ? { label: '3시즌 승점', value: `${pointsSum}`, tone: 'slate' }
          : { label: '우승', value: `${totalTrophies}개`, tone: 'slate' },
      ],
    });
  };

  /** One candidate for every title that slipped away; only one the other chapters have not told can be picked. */
  const nearMisses = (): Candidate[] =>
    snaps.flatMap((s) => {
      const misses: { about: string; what: string }[] = [
        ...(s.uclResultLabel === '준우승' ? [{ about: 'ucl', what: '챔피언스리그 결승에서 졌다' }] : []),
        ...(s.finalLeagueRank === 2 && !s.isLeagueChampion ? [{ about: 'league', what: '리그를 2위로 마쳤다' }] : []),
        ...(s.cupResultLabel === '준우승' ? [{ about: 'cup', what: `${s.cupName} 결승에서 졌다` }] : []),
      ];
      return misses.map(({ about, what }) => ({
        about: [`s${s.seasonNumber}:${about}`],
        score: 40 + runnerUps * 2,
        chapter: make('dynasty_bittersweet_sunset', {
          seasonNumber: s.seasonNumber,
          kicker: `시즌 ${s.seasonNumber} · 놓친 우승`,
          title: '해 질 녘의 뒷모습',
          caption: `시즌 ${s.seasonNumber}, ${josa(club, '은/는')} ${what}. 빈 관중석 앞에 선 ${mgr}의 그림자가 길었다.`,
          chips: [
            { label: '리그', value: `${s.finalLeagueRank}위`, tone: 'slate' as const },
            { label: '컵', value: s.cupResultLabel, tone: 'sky' as const },
            { label: 'UCL', value: s.uclResultLabel, tone: 'ember' as const },
          ],
        }),
      }));
    });

  // ── Old / incomplete archive: safe short epilogue ──
  if (snaps.length === 0) {
    return [genesis, totalTrophies > 0 ? trophyHall() : bittersweet(), monument()];
  }

  const isLegendary =
    hasLeagueThreepeat || hasUclThreepeat || trebleCount >= 1 || totalTrophies >= 5;
  const closing: DynastyEpilogueChapter[] = [];
  if (isLegendary) {
    // Trophy hall joins only as a filler (below) so legendary runs keep 3 dramatic middle acts
    closing.push(parade());
  } else if (totalTrophies >= 3) {
    closing.push(trophyHall());
  } else if (totalTrophies >= 1) {
    closing.push(stableHash(seed) % 2 === 0 ? monument() : wallOfFame());
  } else {
    closing.push(bittersweet());
  }

  // A near-miss sunset chapter can also appear mid-story for modest dynasties
  if (totalTrophies > 0 && totalTrophies <= 2) {
    middle.push(...nearMisses());
  }

  const usedScenes = new Set<DynastyEpilogueSceneId>([
    genesis.sceneId,
    ...closing.map((c) => c.sceneId),
  ]);
  const targetTotal = 5;
  const middleSlots = Math.max(0, targetTotal - 1 - closing.length);

  // Greedy pick with season-diversity penalty & deterministic jitter
  const pool = middle
    .filter((c) => !usedScenes.has(c.chapter.sceneId))
    .map((c) => ({
      ...c,
      score: c.score + (stableHash(`${seed}-${c.chapter.sceneId}`) % 100) / 50,
    }));
  const chosen: DynastyEpilogueChapter[] = [];
  const told = new Set<string>();
  const seasonUse = new Map<number, number>();
  // The best title goes in first, so a near miss with a higher score cannot push every trophy out of the story
  let titleDue = pool.some((c) => c.won);
  while (chosen.length < middleSlots && pool.length > 0) {
    let bi = 0;
    let bs = -Infinity;
    pool.forEach((c, i) => {
      const used = c.chapter.seasonNumber ? seasonUse.get(c.chapter.seasonNumber) ?? 0 : 0;
      const eff = c.score - used * 10 + (titleDue && c.won ? 1000 : 0);
      if (eff > bs) {
        bs = eff;
        bi = i;
      }
    });
    const [taken] = pool.splice(bi, 1);
    if (usedScenes.has(taken.chapter.sceneId) || taken.about?.some((k) => told.has(k))) continue;
    titleDue = false;
    taken.about?.forEach((k) => told.add(k));
    usedScenes.add(taken.chapter.sceneId);
    chosen.push(taken.chapter);
    if (taken.chapter.seasonNumber) {
      seasonUse.set(taken.chapter.seasonNumber, (seasonUse.get(taken.chapter.seasonNumber) ?? 0) + 1);
    }
  }

  // Chronological order for the middle acts
  chosen.sort(
    (a, b) =>
      (a.seasonNumber ?? 2) - (b.seasonNumber ?? 2) ||
      SCENE_ORDER.indexOf(a.sceneId) - SCENE_ORDER.indexOf(b.sceneId),
  );

  const chapters = [genesis, ...chosen, ...closing];

  // Ensure at least 4 acts by inserting a filler before the final chapter
  if (chapters.length < 4) {
    const fillers: (() => DynastyEpilogueChapter | null)[] = [
      () => (totalTrophies > 0 ? trophyHall() : null),
      () => wallOfFame(),
      () => monument(),
      () => bittersweet(),
    ];
    for (const f of fillers) {
      if (chapters.length >= 4) break;
      const ch = f();
      if (!ch || chapters.some((c) => c.sceneId === ch.sceneId)) continue;
      chapters.splice(chapters.length - 1, 0, ch);
    }
  }

  return chapters;
}

/** True when a caption/title/chip contains any meta word that must never appear in-game. */
export function containsEpilogueMetaWord(text: string): boolean {
  return DYNASTY_EPILOGUE_FORBIDDEN_WORDS.some((w) => text.includes(w));
}
