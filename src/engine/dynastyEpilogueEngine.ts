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
  const trimmed = (name ?? '').trim();
  return trimmed ? `${trimmed} 감독` : '감독';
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
  const cupName = snaps[0]?.cupName ?? '자국 컵';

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
  });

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
    kicker: 'PROLOGUE · 시즌 1',
    title: pick(
      [
        '텅 빈 그라운드의 첫 아침',
        '전술판 앞에서 시작된 3년',
        '첫 휘슬이 울리기 전의 고요',
        '하얀 분필선 위의 첫 걸음',
        '새 시대의 첫 장을 연 아침',
      ],
      `${seed}-gen-t`,
    ),
    caption: s1
      ? pick(
          [
            `개막일 아침, 아무도 없는 ${leagueName} 그라운드에서 ${josa(mgr, '은/는')} ${club}의 첫 전술판을 펼쳤다. ${
              s1.isLeagueChampion
                ? `그리고 그 첫해, ${josa(club, '은/는')} 곧장 정상에 섰다.`
                : `첫 시즌 성적표는 리그 ${s1.finalLeagueRank}위, ${s1.leagueRecord}.`
            }`,
            `이슬이 채 마르지 않은 ${leagueName} 개막 아침, ${josa(mgr, '은/는')} ${club}의 3년 설계도를 처음으로 그려 넣었다. ${
              s1.isLeagueChampion
                ? `기대는 곧 현실이 되었고, ${josa(club, '은/는')} 첫 시즌부터 우승컵을 들어 올렸다.`
                : `그 첫해의 끝은 리그 ${s1.finalLeagueRank}위(${s1.leagueRecord}), 긴 여정의 출발점이었다.`
            }`,
            `텅 빈 관중석을 마주한 ${club}의 첫날. ${josa(mgr, '은/는')} ${s1.formation ?? '전술'} 구상을 끝내고 터치라인으로 나섰다. ${
              s1.isLeagueChampion
                ? `그렇게 ${josa(club, '은/는')} 개막 첫 시즌부터 리그를 제패했다.`
                : `리그 ${s1.finalLeagueRank}위(${s1.leagueRecord})로 마친 첫해가 앞으로의 뼈대가 됐다.`
            }`,
            `${leagueName} 무대에 첫발을 내디딘 날, ${josa(mgr, '은/는')} ${club} 라커룸에 첫 지침을 건넸다. ${
              s1.isLeagueChampion
                ? `${josa(club, '은/는')} 데뷔 시즌부터 트로피로 그 물음표에 답했다.`
                : `${s1.leagueRecord}, 리그 ${s1.finalLeagueRank}위 — 아직 미완성이었던 첫해의 기록이 남아 있다.`
            }`,
          ],
          `${seed}-gen-c`,
        )
      : pick(
          [
            `텅 빈 그라운드의 전술판 앞에서 ${josa(mgr, '은/는')} ${club}의 3년을 시작했다.`,
            `아직 관중이 들어차지 않은 아침, ${josa(club, '와/과')} ${mgr}의 긴 여정이 막을 올렸다.`,
            `한 장의 전술 노트와 함께 ${club}의 새로운 3년이 조용히 시작됐다.`,
          ],
          `${seed}-gen-c0`,
        ),
    chips: s1
      ? [
          { label: '시즌 1 리그', value: `${s1.finalLeagueRank}위`, tone: s1.isLeagueChampion ? 'gold' : 'slate' },
          { label: '전적', value: s1.leagueRecord, tone: 'slate' },
          s1.formation
            ? { label: '포메이션', value: s1.formation, tone: 'emerald' }
            : { label: '승점', value: `${s1.leaguePoints}`, tone: 'emerald' },
        ]
      : [
          { label: '무대', value: leagueName, tone: 'emerald' },
          { label: '여정', value: '3시즌', tone: 'slate' },
        ],
  });

  const middle: Candidate[] = [];

  // ── 2) BREAKOUT (awakening strictly attributed via awakenedSeasonNumber) ──
  {
    type Awk = { name: string; orig: number; gain: number; season: DynastySeasonNumber; youth: boolean };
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
          ? `그 시즌에만 ${bestCount}명이 한계를 넘었다.`
          : '한계를 넘어선 순간이었다.';
      middle.push({
        score: 50 + best.gain * 3 + (best.youth ? 8 : 0) + bestCount * 2,
        chapter: make('dynasty_breakout', {
          seasonNumber: best.season,
          kicker: `SEASON ${best.season} · 각성`,
          title: pick(
            [
              '조명 아래 깨어난 에이스',
              '훈련장의 전설이 태어난 밤',
              '천장을 부순 폭발의 순간',
              '불 꺼지지 않은 훈련장의 기적',
              '잠재력이 불꽃으로 터진 밤',
            ],
            `${seed}-bt`,
          ),
          caption: pick(
            [
              `시즌 ${best.season}, 불 꺼지지 않은 훈련장에서 ${josa(best.name, '이/가')} 깨어났다. OVR ${best.orig}에서 ${after}까지, ${tail}`,
              `시즌 ${best.season}의 밤, 묵묵히 땀을 쌓던 ${josa(best.name, '이/가')} 단숨에 OVR ${best.orig}→${after}(+${best.gain})로 도약했다. ${tail}`,
              `${club} 훈련장의 야간 조명 아래, ${josa(best.name, '은/는')} 시즌 ${best.season} 완전히 다른 선수가 되어 돌아왔다. OVR ${best.orig}에서 ${after}로의 비약, ${tail}`,
              `모두가 기다리던 순간이 시즌 ${best.season} 터졌다. ${josa(best.name, '이/가')} OVR ${best.orig}의 벽을 깨고 ${after}까지 치솟으며 팀의 축을 바꿔 놓았다.`,
            ],
            `${seed}-bc`,
          ),
          chips: [
            { label: '각성', value: `${best.orig}→${after}`, tone: 'ember' },
            { label: '상승폭', value: `+${best.gain}`, tone: 'gold' },
            { label: `시즌 ${best.season} 각성`, value: `${bestCount}명`, tone: 'slate' },
          ],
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
          ? `그 시즌 ${debutGoals}골 ${debutAssists}도움, 홈 관중은 새 이름을 외우기 시작했다.`
          : '홈 관중은 기립 박수로 새 얼굴을 맞았다.';
      middle.push({
        score: 48 + (y.awakened ? 12 : 0) + Math.min(debutGoals, 20) / 2 + (y.ovr >= 80 ? 4 : 0),
        chapter: make('dynasty_youth_star', {
          seasonNumber: y.debut as DynastySeasonNumber,
          kicker: `SEASON ${y.debut} · 아카데미`,
          title:
            y.age !== undefined && y.age <= 19
              ? pick(
                  [
                    `${y.age === 18 ? '열여덟' : `${y.age}세`}, 터널 끝의 첫걸음`,
                    `${y.age}세 성골의 첫 데뷔전`,
                    `유스 구장에서 1군 무대로`,
                  ],
                  `${seed}-yt-young`,
                )
              : pick(
                  [
                    '아카데미가 키운 새 얼굴',
                    '터널 끝의 첫걸음',
                    '구단의 미래가 그라운드를 밟다',
                    '직접 길러낸 성골의 등장',
                  ],
                  `${seed}-yt`,
                ),
          caption: pick(
            [
              `${agePrefix}아카데미 출신 ${josa(y.name, '이/가')} 시즌 ${y.debut}, 처음으로 터널을 걸어 나왔다. ${youthImpact}`,
              `시즌 ${y.debut}, ${club} 아카데미가 빚어낸 ${agePrefix}${josa(y.name, '이/가')} 1군 잔디를 밟았다. ${youthImpact}`,
              `외부 영입보다 뜨거웠던 박수. ${agePrefix}성골 유스 ${josa(y.name, '이/가')} 시즌 ${y.debut} 1군에 합류했고, ${youthImpact}`,
              `등번호를 부여받은 ${agePrefix}${josa(y.name, '은/는')} 시즌 ${y.debut} 당당히 선발 경쟁에 뛰어들었다. ${youthImpact}`,
            ],
            `${seed}-yc`,
          ),
          chips: [
            { label: '데뷔', value: `시즌 ${y.debut}`, tone: 'emerald' },
            { label: 'OVR', value: `${y.ovr}`, tone: y.awakened ? 'ember' : 'sky' },
            y.age
              ? { label: '나이', value: `${y.age}세`, tone: 'slate' }
              : { label: '공격P', value: `${debutGoals + debutAssists}`, tone: 'slate' },
          ],
        }),
      });
    }
  }

  // ── 4) TITLE CLASH ──
  {
    let bestCand: Candidate | null = null;
    for (const s of snaps) {
      if (s.finalLeagueRank > 2) continue;
      const f = s.epilogueFacts;
      if (f?.titleRivalName && typeof f.titleRivalPoints === 'number') {
        const gap = Math.abs(s.leaguePoints - f.titleRivalPoints);
        if (gap > 12) continue;
        const h2h = (f.rivalH2HScores ?? []).slice(0, 2);
        const won = s.finalLeagueRank === 1;
        const gapText = gap === 0 ? '승점 동률' : `승점 ${gap}점 차`;
        const h2hStr = h2h.length > 0 ? `(${h2h.join(' · ')})` : '';
        const cand: Candidate = {
          score: 50 + Math.max(0, 10 - gap) * 2.5 + (won ? 4 : 0),
          chapter: make('dynasty_title_clash', {
            seasonNumber: s.seasonNumber,
            kicker: `SEASON ${s.seasonNumber} · 우승 경쟁`,
            title: pick(
              [
                '빗속의 승점 6점짜리 밤',
                '플러드라이트 아래의 결투',
                '숨 막혔던 정상 탈환전',
                '마지막까지 흔들리지 않은 시선',
                '우승의 향방을 가른 맞대결',
              ],
              `${seed}-ct-${s.seasonNumber}`,
            ),
            caption: pick(
              [
                `시즌 ${s.seasonNumber}, 빗속 조명 아래 ${josa(f.titleRivalName, '와/과')} 벌인 맞대결${josa(h2hStr, '은/는')} 우승 경쟁의 분수령이었다. ${
                  won
                    ? `최종 ${gapText}, 터치라인의 ${josa(mgr, '이/가')} 끝내 웃었다.`
                    : `최종 ${gapText} 2위, 정상은 한 걸음 앞에서 멈췄다.`
                }`,
                `한 치도 물러설 수 없던 시즌 ${s.seasonNumber} 선두 싸움. ${josa(f.titleRivalName, '와/과')}의 격돌${josa(h2hStr, '이/가')} 리그의 공기를 바꿨고, ${
                  won
                    ? `결국 ${gapText}로 ${josa(club, '이/가')} 왕좌를 거머쥐었다.`
                    : `${gapText}의 간격을 끝내 넘지 못한 채 2위로 막을 내렸다.`
                }`,
                `시즌 ${s.seasonNumber}, 매 라운드 숨통을 조여오던 ${josa(f.titleRivalName, '와/과')}의 경쟁${h2hStr}. ${
                  won
                    ? `최종 ${gapText}의 승부 끝에 ${club}의 깃발이 가장 높이 꽂혔다.`
                    : `${gapText} 차 준우승이라는 아쉬움이 다음 시즌의 불씨가 됐다.`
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
        };
        if (!bestCand || cand.score > bestCand.score) bestCand = cand;
      } else if (s.finalLeagueRank === 2) {
        const cand: Candidate = {
          score: 45,
          chapter: make('dynasty_title_clash', {
            seasonNumber: s.seasonNumber,
            kicker: `SEASON ${s.seasonNumber} · 우승 경쟁`,
            title: pick(['빗속의 마지막 레이스', '한 걸음 모자랐던 정상', '치열했던 2위의 기록'], `${seed}-c2-${s.seasonNumber}`),
            caption: pick(
              [
                `시즌 ${s.seasonNumber}, 승점 ${s.leaguePoints}점을 쌓고도 리그 2위. 비 내리는 밤의 우승 경쟁은 한 계단 차이로 끝났다.`,
                `시즌 ${s.seasonNumber} 내내 선두를 추격하며 승점 ${s.leaguePoints}점을 기록했지만, 마지막 계단을 넘기엔 간발의 차가 남았다.`,
              ],
              `${seed}-c2c-${s.seasonNumber}`,
            ),
            chips: [
              { label: '리그', value: '2위', tone: 'slate' },
              { label: '승점', value: `${s.leaguePoints}`, tone: 'emerald' },
              { label: '전적', value: s.leagueRecord, tone: 'slate' },
            ],
          }),
        };
        if (!bestCand || cand.score > bestCand.score) bestCand = cand;
      }
    }
    if (bestCand) middle.push(bestCand);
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
          ? `${club}에서 ${b.appearancesWithUser}경기 ${b.goalsWithUser}골을 함께한 `
          : `${josa(club, '을/를')} 떠난 `;
      middle.push({
        score: 50 + Math.max(0, b.ovr - 78) + (b.wonTrophyWithUser ? 8 : 0),
        chapter: make('dynasty_rival_betrayal', {
          seasonNumber: b.seasonNumber,
          kicker: `SEASON ${b.seasonNumber} · 운명의 재회`,
          title: pick(
            [
              '둘로 갈라진 관중석',
              '옛 제자의 다른 유니폼',
              '적으로 마주 선 어제의 동료',
              '뜨거운 야유 속의 재회',
            ],
            `${seed}-rb`,
          ),
          caption: pick(
            [
              `시즌 ${b.seasonNumber}, ${historyLead}${josa(b.playerName, '이/가')} ${b.toClubName} 유니폼을 입었다. 운명의 재회 앞에서 관중석은 둘로 갈라졌다.`,
              `한때 같은 엠블럼을 달았던 ${josa(b.playerName, '이/가')} 시즌 ${b.seasonNumber} ${josa(b.toClubName, '으로/로')} 향했다. 어제의 박수는 팽팽한 긴장으로 바뀌었다.`,
              `시즌 ${b.seasonNumber}, ${historyLead}${josa(b.playerName, '은/는')} 경쟁 구단 ${b.toClubName}의 핵심으로 돌아왔다. 그라운드 위의 공기는 어느 때보다 날카로웠다.`,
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
          scene: { rivalColor: b.toClubPrimaryColor },
        }),
      });
    }
  }

  // ── 6) CUP NIGHT ──
  {
    let bestCand: Candidate | null = null;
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
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. 연장까지 ${sc}, 승부차기 ${f.cupFinalPenaltyScore} 끝에 마지막 킥이 그물을 흔들었다.`,
              `120분 ${sc}의 혈투도 모자라 승부차기 ${f.cupFinalPenaltyScore}. 시즌 ${s.seasonNumber} ${s.cupName} 결승의 마지막 숨결에서 ${josa(club, '이/가')} 웃었다.`,
              `시즌 ${s.seasonNumber}, ${josa(opp, '을/를')} 상대한 ${s.cupName} 결승은 11미터 지점에서 갈렸다(${sc}, PK ${f.cupFinalPenaltyScore}). 밤하늘 아래 컵이 치켜올려졌다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        } else if (decided === 'et') {
          caption = pick(
            [
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. 연장 혈투 끝에 ${sc}, 자정의 그라운드 위로 컵이 들어 올려졌다.`,
              `정규 90분으로 끝나지 않았던 시즌 ${s.seasonNumber} ${s.cupName} 결승. 연장전 ${sc} 승리 뒤, ${club} 선수들이 한데 엉켜 포효했다.`,
              `다리가 풀릴 듯한 연장전 끝 ${josa(opp, '을/를')} ${josa(sc, '으로/로')} 꺾은 시즌 ${s.seasonNumber}. ${s.cupName} 트로피는 끝까지 버틴 쪽의 몫이었다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        } else {
          caption = pick(
            [
              `시즌 ${s.seasonNumber} ${s.cupName} 결승, ${josa(opp, '와/과')} 맞선 밤. ${sc} 승리와 함께 ${josa(s.cupName, '이/가')} ${club}의 품에 안겼다.`,
              `단판 승부의 압박을 뚫고 ${josa(opp, '을/를')} ${josa(sc, '으로/로')} 제압했다. 시즌 ${s.seasonNumber} ${s.cupName}의 밤은 온통 ${club}의 색으로 물들었다.`,
              `시즌 ${s.seasonNumber} ${s.cupName} 파이널, ${sc} 완승. 휘슬이 울리자 ${josa(mgr, '와/과')} 선수단은 트로피를 향해 달려갔다.`,
            ],
            `${seed}-cnc-${s.seasonNumber}`,
          );
        }
      } else {
        caption = pick(
          [
            `시즌 ${s.seasonNumber}, ${s.cupName} 정상. 밤의 결승 무대에서 ${josa(club, '은/는')} 컵을 높이 들어 올렸다.`,
            `단판 토너먼트의 모든 고비를 넘은 시즌 ${s.seasonNumber}. ${s.cupName} 트로피가 ${club} 진열장에 추가됐다.`,
          ],
          `${seed}-cnc0-${s.seasonNumber}`,
        );
      }
      const cand: Candidate = {
        score: 55 + (decided === 'penalties' ? 16 : decided === 'et' ? 10 : 0) + s.seasonNumber * 0.5,
        chapter: make('dynasty_cup_night', {
          seasonNumber: s.seasonNumber,
          kicker: `SEASON ${s.seasonNumber} · 컵 파이널`,
          title:
            decided === 'penalties'
              ? pick(['열한 걸음 끝의 컵', '승부차기 자정의 환호', '마지막 킥이 가른 결승'], `${seed}-cn-pk-${s.seasonNumber}`)
              : pick(
                  ['자정의 컵 파이널', '밤하늘 아래의 컵', '단판 승부의 환희', '결승 휘슬과 황금빛 컵'],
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
      };
      if (!bestCand || cand.score > bestCand.score) bestCand = cand;
    }
    if (bestCand) middle.push(bestCand);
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
          ? `그 빈자리를 ${newcomers}명의 새 얼굴이 채우며 새 시대가 열렸다.`
          : '한 시대가 저물고, 새로운 시대가 시작됐다.';
      const cand: Candidate = {
        score: 44 + Math.max(0, (v.oldOvr ?? 78) - 78) + diff.retired.length * 2 + diff.youthPromoted.length * 2,
        chapter: make('dynasty_rebuild_winter', {
          seasonNumber: from,
          kicker: `SEASON ${from} → ${diff.toSeason} · 세대교체`,
          title: pick(
            [
              '눈 내린 작별, 새 시대의 시작',
              '노을 속 마지막 박수',
              '배턴이 넘어간 오프시즌',
              '고별의 겨울, 다시 뛰는 심장',
            ],
            `${seed}-rw-${from}`,
          ),
          caption: pick(
            [
              `${josa(`시즌 ${from}`, '이/가')} 끝난 겨울, ${ageLabel}베테랑 ${josa(v.playerName, '이/가')} 마지막 박수를 받으며 그라운드를 떠났다. ${nextEraTail}`,
              `시즌 ${from}의 마침표와 함께 ${ageLabel}${josa(v.playerName, '이/가')} 라커룸을 비웠다. ${nextEraTail}`,
              `오랜 헌신을 뒤로하고 ${josa(v.playerName, '이/가')} 작별을 고한 오프시즌. ${nextEraTail}`,
            ],
            `${seed}-rwc-${from}`,
          ),
          chips: [
            { label: v.retired ? '은퇴' : '작별', value: `OVR ${v.oldOvr ?? '-'}`, tone: 'sky' },
            { label: '떠난 선수', value: `${diff.retired.length + diff.departed.length}명`, tone: 'slate' },
            { label: '새 얼굴', value: `${newcomers}명`, tone: 'emerald' },
          ],
        }),
      };
      if (!bestCand || cand.score > bestCand.score) bestCand = cand;
    }
    if (bestCand) middle.push(bestCand);
  }

  // ── 8) UCL SUMMIT ──
  {
    let bestCand: Candidate | null = null;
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
                `유럽의 시선이 쏠린 시즌 ${s.seasonNumber} 결승 무대. ${josa(opp, '을/를')} ${scorePhrase} 넘어선 ${josa(club, '이/가')} ${ordinalKo(running)} 빅이어에 입을 맞췄다.`,
                `시즌 ${s.seasonNumber}, 별들의 전쟁 마지막 밤. ${josa(opp, '와/과')}의 결승을 ${scorePhrase} 매듭지으며 ${josa(club, '은/는')} 유럽의 지붕에 섰다.`,
              ],
              `${seed}-usc-${s.seasonNumber}`,
            )
          : pick(
              [
                `시즌 ${s.seasonNumber}, 별이 쏟아지는 밤의 결승 무대. ${josa(club, '은/는')} ${ordinalKo(running)} 빅이어를 들어 올렸다.`,
                `유럽 최강의 왕좌가 ${club}에게 돌아간 시즌 ${s.seasonNumber}. ${ordinalKo(running)} 빅이어가 밤하늘 아래 반짝였다.`,
              ],
              `${seed}-usc0-${s.seasonNumber}`,
            );
      const cand: Candidate = {
        score: 78 + (pen ? 8 : 0) + (running === 1 ? 4 : 0) + s.seasonNumber * 0.5,
        chapter: make('dynasty_ucl_summit', {
          seasonNumber: s.seasonNumber,
          kicker: `SEASON ${s.seasonNumber} · 유럽 정상`,
          title: pick(
            [
              '별빛 아래의 빅이어',
              '유럽의 지붕에 선 밤',
              '별들의 전쟁을 끝낸 휘슬',
              '은빛 빅이어에 새긴 이름',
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
      };
      if (!bestCand || cand.score > bestCand.score) bestCand = cand;
    }
    if (bestCand) middle.push(bestCand);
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
          kicker: `SEASON ${s.seasonNumber} · 철벽 수비`,
          title: unbeaten
            ? pick(['단 한 번도 무너지지 않은 성벽', '무패의 철벽, 역사를 쓰다'], `${seed}-if-u-${s.seasonNumber}`)
            : pick(['난공불락의 수비 성채', '최소 실점으로 쌓은 요새'], `${seed}-if-${s.seasonNumber}`),
          caption: unbeaten
            ? `시즌 ${s.seasonNumber}, ${josa(club, '은/는')} ${s.leagueRecord}의 무패 행진으로 ${josa(leagueName, '을/를')} 가로질렀다. 어떤 공세도 골문 앞 철벽을 뚫지 못했다.`
            : `시즌 ${s.seasonNumber}, 단 ${losses}패(${s.leagueRecord})만 허용한 ${club}의 수비 조직력은 ${leagueName} 전체를 압도했다.`,
          chips: [
            { label: '시즌 전적', value: s.leagueRecord, tone: 'emerald' },
            { label: '승점', value: `${s.leaguePoints}`, tone: 'gold' },
            { label: unbeaten ? '기록' : '패배', value: unbeaten ? '무패' : `${losses}패`, tone: 'sky' },
          ],
        }),
      };
      if (!bestFortress || cand.score > bestFortress.score) bestFortress = cand;
    }
    if (bestFortress) middle.push(bestFortress);
  }

  // ── 8c) LATE MIRACLE (extra-time / penalty final win or dramatic high-points surge) ──
  {
    let bestMiracle: Candidate | null = null;
    for (const s of snaps) {
      const f = s.epilogueFacts;
      const isUclDrama = s.uclWon && (f?.uclFinalDecidedBy === 'et' || f?.uclFinalDecidedBy === 'penalties');
      const isCupDrama = s.cupWon && (f?.cupFinalDecidedBy === 'et' || f?.cupFinalDecidedBy === 'penalties');
      if (!isUclDrama && !isCupDrama) continue;
      const opp = isUclDrama ? f?.uclFinalOpponentName : f?.cupFinalOpponentName;
      const sc = isUclDrama ? f?.uclFinalScore : f?.cupFinalScore;
      const pen = isUclDrama ? f?.uclFinalPenaltyScore : f?.cupFinalPenaltyScore;
      const stageLabel = isUclDrama ? '챔피언스리그 결승' : `${s.cupName} 결승`;
      const cand: Candidate = {
        score: (isUclDrama ? 72 : 60) + (pen ? 6 : 0),
        chapter: make('dynasty_late_miracle', {
          seasonNumber: s.seasonNumber,
          kicker: `SEASON ${s.seasonNumber} · 극장 승부`,
          title: pick(
            ['추가시간이 멈춘 극장의 밤', '심장이 멎을 듯한 결승골', '끝까지 포기하지 않은 90+분'],
            `${seed}-lm-${s.seasonNumber}`,
          ),
          caption: opp && sc
            ? `시즌 ${s.seasonNumber} ${stageLabel}, ${josa(opp, '와/과')}의 혈투(${sc}${pen ? `, PK ${pen}` : ''})는 마지막 순간에 갈렸다. 종료 휘슬 직전 그물을 흔든 결정타가 밤을 폭발시켰다.`
            : `시즌 ${s.seasonNumber} ${stageLabel}, 마지막 숨결까지 이어진 혈투 끝에 ${josa(club, '이/가')} 극장 승리를 완성했다.`,
          chips: [
            { label: '무대', value: isUclDrama ? 'UCL 결승' : s.cupName, tone: 'gold' },
            sc ? { label: '스코어', value: sc, tone: 'ember' } : { label: '결과', value: '극장승', tone: 'ember' },
            pen ? { label: '승부차기', value: pen, tone: 'sky' } : { label: '승부', value: '연장 혈투', tone: 'sky' },
          ],
          scene: { trophyVariants: [isUclDrama ? 'ucl' : cupVariant], trophyCount: 1 },
        }),
      };
      if (!bestMiracle || cand.score > bestMiracle.score) bestMiracle = cand;
    }
    if (bestMiracle) middle.push(bestMiracle);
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
        score: 52 + diff.youthPromoted.length * 4,
        chapter: make('dynasty_baton_pass', {
          seasonNumber: diff.toSeason,
          kicker: `SEASON ${diff.fromSeason} → ${diff.toSeason} · 바통 터치`,
          title: pick(['주장 완장이 넘어간 황혼', '베테랑에서 성골로 이어진 계보', '세대를 잇는 그라운드의 악수'], `${seed}-bp-${diff.toSeason}`),
          caption: `${josa(vet.playerName, '이/가')} 남긴 자리를 아카데미 출신 ${josa(grad.playerName, '이/가')} 이어받았다. 노을 진 센터서클에서 ${club}의 세대교체가 완성됐다.`,
          chips: [
            { label: '전임 주축', value: vet.playerName, tone: 'slate' },
            { label: '성골 계승', value: grad.playerName, tone: 'emerald' },
            { label: '유스 승격', value: `${diff.youthPromoted.length}명`, tone: 'sky' },
          ],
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
      middle.push({
        score: isUcl ? 62 : 48,
        chapter: make('dynasty_rainy_final_tears', {
          seasonNumber: heartbreakSnap.seasonNumber,
          kicker: `SEASON ${heartbreakSnap.seasonNumber} · 결승의 여운`,
          title: pick(['빗속 결승, 은메달의 품격', '트로피 문턱에서 멈춘 밤', '고개 숙이지 않은 준우승'], `${seed}-rf-${heartbreakSnap.seasonNumber}`),
          caption: opp && sc
            ? `시즌 ${heartbreakSnap.seasonNumber} ${isUcl ? '챔피언스리그' : heartbreakSnap.cupName} 결승, ${josa(opp, '와/과')} 맞붙어 ${josa(sc, '으로/로')} 석패했다. 빗속에서도 끝까지 싸운 밤의 기억은 다음 도약의 불씨가 됐다.`
            : `시즌 ${heartbreakSnap.seasonNumber} ${isUcl ? '챔피언스리그' : heartbreakSnap.cupName} 결승 준우승. 빗방울 속에서도 ${josa(club, '은/는')} 마지막 순간까지 품격을 잃지 않았다.`,
          chips: [
            { label: '대회', value: isUcl ? 'UCL 결승' : heartbreakSnap.cupName, tone: 'sky' },
            { label: '결과', value: sc ? `${sc} 준우승` : '준우승', tone: 'ember' },
            { label: '시즌', value: `시즌 ${heartbreakSnap.seasonNumber}`, tone: 'slate' },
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
    middle.push({
      score: 54 + individualItems.length * 4 + (topAward.variant === 'ballon_dor' ? 12 : 0),
      chapter: make('dynasty_golden_gala', {
        seasonNumber: topAward.seasonNumber,
        kicker: `SEASON ${topAward.seasonNumber} · 골든 갈라`,
        title: pick(['붉은 카펫 위 황금빛 수상', '개인 트로피가 빛난 시상식의 밤', '시대를 수놓은 최고의 별들'], `${seed}-gg`),
        caption: `${topAward.recipientName ? `${josa(topAward.recipientName, '이/가')} ` : ''}${josa(topAward.title, '을/를')} 품에 안은 밤, ${josa(club, '은/는')} 3시즌 동안 모두 ${individualItems.length}개의 개인상을 휩쓸며 유럽을 매료시켰다.`,
        chips: [
          { label: '대표 수상', value: topAward.title, tone: 'gold' },
          ...(topAward.recipientName ? [{ label: '수상자', value: topAward.recipientName, tone: 'emerald' as const }] : []),
          { label: '개인상 합계', value: `${individualItems.length}개`, tone: 'sky' },
        ],
        scene: { trophyVariants: individualItems.slice(0, 3).map((a) => a.variant), trophyCount: individualItems.length },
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
      kicker: 'EPILOGUE · 트로피 전당',
      title: pick(
        [
          '황금빛 진열장의 3년',
          '박물관에 놓인 시대',
          '유리 너머로 빛나는 영광',
          '트로피가 증명한 3시즌',
        ],
        `${seed}-th`,
      ),
      caption: pick(
        [
          `구단 박물관의 황금빛 진열장에 3년의 기록이 놓였다. 리그 ${leagueTitles}회, ${cupName} ${cupTitles}회, 챔피언스리그 ${uclTitles}회 — 모두 ${totalTrophies}개의 우승 트로피${indText}였다.`,
          `조명이 켜진 구단 트로피 룸에 ${club}의 황금기가 고스란히 쌓였다. 리그 ${leagueTitles}·컵 ${cupTitles}·UCL ${uclTitles}, 합계 ${totalTrophies}개의 우승컵${josa(indText, '이/가')} 시대를 증언한다.`,
          `말보다 무거운 은빛과 황금빛 기록. ${mgr} 체제의 3년은 ${totalTrophies}개의 트로피${josa(indText, '으로/로')} 구단 역사에 영구 전시됐다.`,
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
      kicker: 'EPILOGUE · 명예의 벽',
      title: pick(
        ['구장 복도에 걸린 레전드 유니폼', '영구 헌액된 황금 세대의 벽', '3시즌이 새겨진 명예의 회랑'],
        `${seed}-wof`,
      ),
      caption: `${club} 홈구장 명예의 벽에 3시즌의 유니폼과 기록이 나란히 걸렸다. 리그 순위 ${rankPath || bestRankText}, 우승 ${totalTrophies}회 — 팬들은 경기 날마다 이 벽 앞에서 걸음을 멈춘다.`,
      chips: [
        { label: '3시즌 우승', value: `${totalTrophies}개`, tone: 'gold' },
        { label: '리그 여정', value: rankPath || bestRankText, tone: 'emerald' },
        xiCount > 0
          ? { label: '베스트 XI', value: `${xiCount}명`, tone: 'sky' }
          : { label: '3시즌 승점', value: `${pointsSum}`, tone: 'sky' },
      ],
      scene: { trophyVariants: clubVariants.slice(0, 3), trophyCount: totalTrophies },
    });
  };

  const parade = (): DynastyEpilogueChapter => {
    const feats: string[] = [];
    if (hasLeagueThreepeat) feats.push(`${leagueName} 3연패`);
    if (hasUclThreepeat) feats.push('챔피언스리그 3연패');
    if (trebleCount > 0) feats.push(trebleCount > 1 ? `트레블 ${trebleCount}회` : '트레블');
    const featText = feats.length > 0 ? feats.join('와 ').replace(/와 (?=[^와]*와 )/g, ', ') : `${totalTrophies}관왕`;
    return make('dynasty_threepeat_parade', {
      kicker: 'EPILOGUE · 퍼레이드',
      title: pick(
        [
          '불꽃놀이 아래의 오픈톱 버스',
          '도시가 멈춘 밤',
          '거리를 덮은 우승의 물결',
          '왕조를 축복하는 카퍼레이드',
        ],
        `${seed}-pp`,
      ),
      caption: pick(
        [
          `3년의 마지막 밤, 오픈톱 버스가 불꽃놀이 아래 도시를 가로질렀다. ${featText}, ${josa(club, '은/는')} 모두 ${totalTrophies}개의 트로피를 싣고 팬들 앞에 섰다.`,
          `도시 전체가 ${club}의 색으로 뒤덮였다. ${featText}의 대업을 이룬 ${josa(mgr, '와/과')} 선수단이 ${totalTrophies}개의 트로피와 함께 끝없는 환호 속을 지나갔다.`,
          `폭죽이 밤하늘을 수놓던 마지막 행진. ${josa(featText, '으로/로')} 완성된 ${totalTrophies}개의 트로피가 오픈톱 버스 위에서 팬들과 눈을 맞췄다.`,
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
      snaps.length > 0
        ? `받침대에는 리그 순위 ${rankPath}, 우승 트로피 ${totalTrophies}개의 3년이 새겨졌다.`
        : `받침대에는 우승 트로피 ${totalTrophies}개의 3년이 새겨졌다.`;
    return make('dynasty_monument', {
      kicker: 'EPILOGUE · 기념비',
      title: pick(
        [
          '광장에 새겨진 3년',
          '경기장 앞의 기념비',
          '청동으로 남은 왕조의 초상',
          '영원히 기억될 이름',
        ],
        `${seed}-mn`,
      ),
      caption: pick(
        [
          `경기장 앞 광장에 ${club}의 문장과 ${mgr}의 실루엣을 새긴 기념비가 세워졌다. ${pedestal}`,
          `세월이 흘러도 홈팬들이 발걸음을 멈출 곳. ${club} 광장 한가운데 ${mgr}의 3년을 기리는 기념비가 우뚝 섰다. ${pedestal}`,
          `돌 위에 새긴 이름은 지워지지 않는다. ${josa(club, '을/를')} 정상으로 이끈 ${mgr}의 3년이 경기장 앞 광장에 남았다. ${pedestal}`,
        ],
        `${seed}-mnc`,
      ),
      chips: [
        { label: '3시즌 우승', value: `${totalTrophies}개`, tone: 'gold' },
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

  const nearMissSnap = snaps.find(
    (s) =>
      (s.finalLeagueRank === 2 && !s.isLeagueChampion) ||
      s.uclResultLabel === '준우승' ||
      s.cupResultLabel === '준우승',
  );
  const bittersweet = (asClosing: boolean): DynastyEpilogueChapter | null => {
    if (asClosing || totalTrophies === 0) {
      const zeroTail =
        bestRank !== null
          ? `리그 최고 ${bestRank}위의 기록은 이 경기장에 남았다.`
          : '함께 버텨 낸 시간은 이 경기장에 남았다.';
      return make('dynasty_bittersweet_sunset', {
        kicker: 'EPILOGUE · 노을',
        title: pick(
          [
            '노을 진 빈 관중석',
            '해 질 녘의 뒷모습',
            '트로피 너머에 남은 계절',
            '고요한 경기장의 마지막 인사',
          ],
          `${seed}-bs`,
        ),
        caption:
          totalTrophies === 0
            ? pick(
                [
                  `해 질 녘, 텅 빈 관중석 앞에 ${josa(mgr, '이/가')} 홀로 섰다. 3시즌 동안 우승 트로피는 없었지만, ${zeroTail}`,
                  `붉은 노을이 잔디를 덮은 마지막 저녁. 우승컵은 닿지 않았으나 ${josa(club, '와/과')} 함께한 3년, ${zeroTail}`,
                  `빈 스탠드를 바라보며 3년을 되짚은 ${mgr}. 트로피 진열장은 비었어도, ${zeroTail}`,
                ],
                `${seed}-bsc0`,
              )
            : pick(
                [
                  `해 질 녘, 텅 빈 관중석 앞에 ${josa(mgr, '이/가')} 홀로 섰다. 놓친 정상들도 ${club}의 3년이었다.`,
                  `빛났던 승리만큼 아팠던 패배도 선명하다. 노을 아래 ${josa(mgr, '은/는')} ${club}의 3년을 조용히 마무리했다.`,
                  `마지막 휘슬 뒤 찾아온 고요. 손끝을 스친 우승까지 모두가 ${club}의 역사로 남았다.`,
                ],
                `${seed}-bsc1`,
              ),
        chips: [
          { label: '최고 순위', value: `리그 ${bestRankText}`, tone: 'sky' },
          { label: '준우승', value: `${runnerUps}회`, tone: 'ember' },
          snaps.length > 0
            ? { label: '3시즌 승점', value: `${pointsSum}`, tone: 'slate' }
            : { label: '우승', value: `${totalTrophies}개`, tone: 'slate' },
        ],
      });
    }
    if (!nearMissSnap) return null;
    const s = nearMissSnap;
    const what =
      s.uclResultLabel === '준우승'
        ? '챔피언스리그 결승에서 멈춰 섰다'
        : s.finalLeagueRank === 2
          ? '리그 2위로 정상을 놓쳤다'
          : `${s.cupName} 결승에서 고개를 숙였다`;
    return make('dynasty_bittersweet_sunset', {
      seasonNumber: s.seasonNumber,
      kicker: `SEASON ${s.seasonNumber} · 노을`,
      title: '해 질 녘의 뒷모습',
      caption: `시즌 ${s.seasonNumber}, ${josa(club, '은/는')} ${what}. 텅 빈 관중석을 바라보는 ${mgr}의 등 뒤로 긴 그림자가 드리웠다.`,
      chips: [
        { label: '리그', value: `${s.finalLeagueRank}위`, tone: 'slate' },
        { label: '컵', value: s.cupResultLabel, tone: 'sky' },
        { label: 'UCL', value: s.uclResultLabel, tone: 'ember' },
      ],
    });
  };

  // ── Old / incomplete archive: safe short epilogue ──
  if (snaps.length === 0) {
    const mid = totalTrophies > 0 ? trophyHall() : bittersweet(true);
    return [genesis, ...(mid ? [mid] : []), monument()];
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
    const bs = bittersweet(true);
    if (bs) closing.push(bs);
  }

  // A near-miss sunset chapter can also appear mid-story for modest dynasties
  if (totalTrophies > 0 && totalTrophies <= 2) {
    const bs = bittersweet(false);
    if (bs) middle.push({ score: 40 + runnerUps * 2, chapter: bs });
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
  const seasonUse = new Map<number, number>();
  while (chosen.length < middleSlots && pool.length > 0) {
    let bi = 0;
    let bs = -Infinity;
    pool.forEach((c, i) => {
      const used = c.chapter.seasonNumber ? seasonUse.get(c.chapter.seasonNumber) ?? 0 : 0;
      const eff = c.score - used * 10;
      if (eff > bs) {
        bs = eff;
        bi = i;
      }
    });
    const [taken] = pool.splice(bi, 1);
    if (usedScenes.has(taken.chapter.sceneId)) continue;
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
      () => bittersweet(true),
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
