import { calculateChemistry, calculateTeamRatings } from '../engine/chemistryEngine';
import { computeSeasonScore } from '../engine/legacyEngine';
import { USER_CLUB_ID } from '../engine/matchEngine';
import { evaluateTeamTacticalProfile } from '../engine/unifiedTacticsEngine';
import type { CupStageId, DomesticCupState } from '../types/cup';
import type {
  FormationId,
  ManagerAvatarConfig,
  ManagerTraitId,
  UserClubProfile,
} from '../types/game';
import type {
  BestXiEntry,
  Club,
  GlobalSeasonAwards,
  LeagueId,
  PlayerSeasonStats,
  SeasonAwards,
  TacticId,
} from '../types/league';
import type {
  HallOfFameEntry,
  HistoricalBestXiPlayer,
  HistoricalTeamEntry,
  UnifiedLeaderboardEntry,
} from '../types/legacy';
import type { Player } from '../types/player';
import type { UclKnockoutStage, UclTournamentState } from '../types/ucl';
import { ERA_BEST_XI_DREAM_TEAMS } from './eraBestXiTeams';
import { FORMATIONS } from './formations';
import { HISTORICAL_SQUADS } from './historicalSquadsData';
import { evaluateManagerPlayerSynergy } from './managerTraits';
import { josa, josaOf } from '../utils/josa';

interface RawHistoricalTeamSpec {
  id: string;
  seasonLabel: string;
  displayName: string;
  nickname: string;
  managerName: string;
  managerTraitId: ManagerTraitId;
  managerRating: number; // 91..99 real-world managerial stature
  managerStyleNote: string;
  managerAvatar: ManagerAvatarConfig;
  userClub: UserClubProfile;
  leagueId: LeagueId;
  leagueKoreanName: string;
  formation: FormationId;
  defaultTactic: TacticId;
  finalLeagueRank: number;
  leaguePoints: number;
  leagueTotalRounds: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  cupName: string;
  cupOutcome: 'winner' | CupStageId | 'early';
  cupResultLabel: string;
  uclOutcome: 'winner' | UclKnockoutStage | 'league_phase' | 'none';
  uclResultLabel: string;
  uclPerfectWin?: boolean;
  uclUnbeatenWin?: boolean;
  summaryNote: string;
  ballonDorWinnerName?: string;
  worldBestXiCount: number;
  leagueMvpName?: string;
  leagueBestXiCount: number;
  bestXiNotes?: Record<string, string>;
}

/**
 * Historical era league average strength (same 0.6*fullAvg + 0.4*top6Avg scale as modern 5 leagues:
 * modern EPL=80.86, Serie A=77.86, La Liga=77.55, Bundesliga=76.86, Ligue 1=75.82).
 * Each historical team is judged by the real competitiveness of its own league in THAT exact season.
 */
export const HISTORICAL_ERA_LEAGUE_STRENGTH: Record<string, number> = {
  // Peak 80s-90s Serie A (UEFA #1: Maradona Napoli, Matthäus Inter, Sampdoria, Juve)
  'hist-8889-milan': 81.0,
  // Peak 2000s-2020s EPL
  'hist-0708-manutd': 80.8, // Big 4 peak (3 English teams in UCL SF)
  'hist-2223-mancity': 80.8, // Modern super-deep EPL
  'hist-1920-liverpool': 80.4, // Pep City, Chelsea, United, Leicester
  'hist-0405-chelsea': 79.8, // Invincibles Arsenal, UCL winner Liverpool, Fergie United
  'hist-1718-mancity': 79.8, // UCL finalist Liverpool, Mourinho United, Spurs, Chelsea
  'hist-0304-arsenal': 79.4, // Abramovich Chelsea, United, Liverpool
  'hist-1516-leicester': 79.0, // Competitive Big 6 era
  'hist-9899-manutd': 78.8, // Wenger Arsenal, Vialli Chelsea, Leeds
  // Peak 2000s-2010s La Liga (UEFA #1)
  'hist-1415-barca': 80.8, // BBC Real, Simeone Atletico, UEL winner Sevilla, Valencia
  'hist-1617-realmadrid': 80.6, // MSN Barca, Simeone Atletico, Sevilla
  'hist-1112-realmadrid': 80.4, // Pep Barca, UEL winner Atletico, Valencia, Bilbao
  'hist-1011-barca': 80.2, // Mourinho Real, Valencia, Villarreal
  'hist-0102-realmadrid': 80.2, // UEFA #1 La Liga: Benitez Valencia, Super Depor, Barca
  'hist-0809-barca': 79.6, // Real, Sevilla, Atletico, Villarreal
  // Bundesliga eras
  'hist-1213-bayern': 78.8, // All-German UCL final vs Klopp Dortmund, Leverkusen, Schalke
  'hist-2324-leverkusen': 78.6, // UEFA #2 Bundesliga: Bayern, UCL finalist Dortmund, Stuttgart, Leipzig
  'hist-1920-bayern': 78.2, // Dortmund, UCL SF Leipzig, Gladbach, Leverkusen
  // Serie A 2000s-2010s
  'hist-0910-inter': 78.0, // Roma, Milan, Sampdoria, Napoli
  'hist-0607-milan': 77.4, // Post-Calciopoli Serie A (Juve in Serie B, Inter/Roma strong)
  'hist-1314-juventus': 76.6, // Serie A trough era (Roma, Napoli, Fiorentina)
  // Eredivisie eras
  'hist-7172-ajax': 77.4, // UEFA #1 Dutch golden era (1970 European Cup winner Feyenoord, PSV), wider bottom gap
  'hist-9495-ajax': 76.4, // Strong Ajax/PSV/Feyenoord top, modest mid/lower table
  // Modern Ligue 1
  'hist-2425-psg': 75.8, // Marseille, Monaco, Lille, Nice (lowest avg among Big 5)
};

function makeDummyStat(name: string, idx: number): PlayerSeasonStats {
  return {
    playerId: `hist-p-${idx}`,
    playerName: name,
    teamId: USER_CLUB_ID,
    teamName: 'Historical',
    teamShortName: 'HST',
    teamPrimaryColor: '#f59e0b',
    teamSecondaryColor: '#0f172a',
    isUserTeam: true,
    position: 'FW',
    mainPositions: ['ST'],
    ovr: 90,
    appearances: 35,
    starts: 35,
    subAppearances: 0,
    minutesPlayed: 3000,
    goals: 20,
    assists: 10,
    xgSum: 18,
    cleanSheets: 10,
    momCount: 8,
    ratingSum: 280,
    avgRating: 8.0,
    positionCounts: { ST: 35 },
    isLegend: true,
  };
}

function buildHistoricalEntry(spec: RawHistoricalTeamSpec): HistoricalTeamEntry {
  const cupWon = spec.cupOutcome === 'winner';
  const uclWon = spec.uclOutcome === 'winner';
  const isLeagueChampion = spec.finalLeagueRank === 1;
  const isTreble = isLeagueChampion && cupWon && uclWon;

  const squadBundle = HISTORICAL_SQUADS[spec.id];
  const starters: Player[] = squadBundle ? squadBundle.starters : [];
  const bench: Player[] = squadBundle ? squadBundle.bench : [];
  const formationCfg = FORMATIONS[spec.formation];

  // Calculate genuine team OVR, chemistry, and manager synergy using the EXACT user engines!
  const chemResult = calculateChemistry(
    spec.formation,
    starters,
    spec.defaultTactic,
    spec.managerTraitId,
    spec.managerRating,
  );
  const rawStarterAvgOvr =
    starters.length > 0
      ? starters.reduce((sum, p) => sum + p.ovr, 0) / starters.length
      : 86;
  const teamAvgOvr = Math.round(rawStarterAvgOvr * 10) / 10;

  const slotSynValues = Object.values(chemResult.slotSynergies);
  const avgSynergyOvrBonus =
    slotSynValues.length > 0
      ? Math.round(
          (slotSynValues.reduce((sum, s) => sum + s.totalBonus, 0) /
            slotSynValues.length) *
            100,
        ) / 100
      : 0;
  const managerSynergyCount = starters.filter(
    (p) => evaluateManagerPlayerSynergy(p, spec.managerTraitId, spec.managerRating).isMatch,
  ).length;

  const bestXi: HistoricalBestXiPlayer[] = starters.map((p, idx) => ({
    position: formationCfg.slots[idx]?.label ?? p.mainPositions[0] ?? p.position,
    name: p.name,
    ovr: p.ovr,
    note: spec.bestXiNotes?.[p.name],
  }));

  // Synthesize minimal Cup & UCL states so computeSeasonScore applies the exact same user formula
  const syntheticCup: DomesticCupState | null =
    spec.cupOutcome === 'early'
      ? null
      : {
          meta: {
            leagueId: spec.leagueId,
            id: `hist-cup-${spec.id}`,
            name: spec.cupName,
            koreanName: spec.cupName,
            accentColor: '#f59e0b',
          },
          triggerRounds: [8, 16, 24, 32],
          participantIds: [USER_CLUB_ID],
          currentStage: 'final',
          pendingStage: null,
          rounds: { r16: [], qf: [], sf: [], final: [] },
          userEliminatedAt:
            spec.cupOutcome === 'winner' ? null : spec.cupOutcome,
          championTeamId: cupWon ? USER_CLUB_ID : 'other',
          completed: true,
        };

  const syntheticUcl: UclTournamentState | null =
    spec.uclOutcome === 'none'
      ? null
      : {
          stage: 'completed',
          teams: [],
          clubs: [],
          aiRosters: {},
          leaguePhaseFixtures: [],
          leaguePhaseRound: 8,
          standings: [],
          userLeaguePhaseRank: 1,
          enteredViaPlayoff: false,
          knockoutLeg: 1,
          ties: { playoff: [], r16: [], qf: [], sf: [], final: [] },
          userEliminatedAt:
            spec.uclOutcome === 'winner' ? null : spec.uclOutcome,
          championTeamId: uclWon ? USER_CLUB_ID : 'other',
          lastUserMatch: null,
          completed: true,
        };

  const leagueBestXi: BestXiEntry[] = Array.from(
    { length: spec.leagueBestXiCount },
    (_, i) => ({
      slotIndex: i,
      slotLabel: 'CM',
      stats: makeDummyStat(`LeagueXI-${i}`, i),
    }),
  );

  const syntheticAwards: SeasonAwards = {
    topScorers: [],
    topAssisters: [],
    topCleanSheets: [],
    topRatings: [],
    bestXi: leagueBestXi,
    poty: spec.leagueMvpName ? makeDummyStat(spec.leagueMvpName, 99) : null,
  };

  const worldBestXi: BestXiEntry[] = Array.from(
    { length: spec.worldBestXiCount },
    (_, i) => ({
      slotIndex: i,
      slotLabel: 'CM',
      stats: makeDummyStat(`WorldXI-${i}`, 200 + i),
    }),
  );

  const syntheticGlobalAwards: GlobalSeasonAwards = {
    ballonDorWinner: spec.ballonDorWinnerName
      ? {
          rank: 1,
          stats: makeDummyStat(spec.ballonDorWinnerName, 300),
          ballonScore: 220,
          trophies: [],
          reason: '시즌 최우수 선수',
        }
      : null,
    ballonDorTop5: [],
    worldBestXi,
  };

  const leagueGoalDifference = spec.goalsFor - spec.goalsAgainst;
  const benchAvgOvr =
    bench.length > 0
      ? Math.round(
          (bench.reduce((sum, p) => sum + p.ovr, 0) / bench.length) * 10,
        ) / 10
      : undefined;

  const tacticalFit =
    starters.length > 0
      ? evaluateTeamTacticalProfile({
          starters,
          formation: spec.formation,
          tactic: spec.defaultTactic,
          managerTraitId: spec.managerTraitId,
          managerOvr: spec.managerRating,
        }).tacticalFit
      : undefined;

  // Evaluate with the EXACT same function used for user seasons, using THAT historical era's league strength average
  const historicalLeagueStrength =
    HISTORICAL_ERA_LEAGUE_STRENGTH[spec.id] ?? 78.0;
  const seasonScore = computeSeasonScore({
    leaguePoints: spec.leaguePoints,
    leaguePlayed: spec.leagueTotalRounds,
    leagueGoalDifference,
    leagueLosses: spec.lost,
    leagueGoalsFor: spec.goalsFor,
    leagueGoalsAgainst: spec.goalsAgainst,
    finalLeagueRank: spec.finalLeagueRank,
    leagueId: spec.leagueId,
    leagueStrengthAvgOverride: historicalLeagueStrength,
    leagueStrengthEraLabel: `${spec.seasonLabel} ${spec.leagueKoreanName}`,
    cup: syntheticCup,
    ucl: syntheticUcl,
    uclPerfectWin: spec.uclPerfectWin,
    uclUnbeatenWin: spec.uclUnbeatenWin,
    teamAvgOvr,
    benchAvgOvr,
    chemistry: chemResult.total,
    avgSynergyOvrBonus,
    managerSynergyCount,
    managerTraitId: spec.managerTraitId,
    managerRating: spec.managerRating,
    tacticalFit,
    awards: syntheticAwards,
    globalAwards: syntheticGlobalAwards,
    userClubId: USER_CLUB_ID,
  });

  const trophies: string[] = [];
  if (isLeagueChampion) trophies.push(`${spec.leagueKoreanName} 우승`);
  if (cupWon) trophies.push(`${spec.cupName} 우승`);
  if (uclWon) trophies.push('UEFA 챔피언스리그 우승');

  return {
    id: spec.id,
    seasonLabel: spec.seasonLabel,
    displayName: spec.displayName,
    nickname: spec.nickname,
    managerName: spec.managerName,
    managerTraitId: spec.managerTraitId,
    managerRating: spec.managerRating,
    managerStyleNote: spec.managerStyleNote,
    managerAvatar: spec.managerAvatar,
    userClub: spec.userClub,
    leagueId: spec.leagueId,
    leagueKoreanName: spec.leagueKoreanName,
    formation: spec.formation,
    defaultTactic: spec.defaultTactic,
    finalLeagueRank: spec.finalLeagueRank,
    leaguePoints: spec.leaguePoints,
    leagueTotalRounds: spec.leagueTotalRounds,
    leagueRecord: `${spec.won}승 ${spec.drawn}무 ${spec.lost}패`,
    leagueGoalDifference,
    goalsFor: spec.goalsFor,
    goalsAgainst: spec.goalsAgainst,
    cupName: spec.cupName,
    cupResultLabel: spec.cupResultLabel,
    cupWon,
    uclResultLabel: spec.uclResultLabel,
    uclWon,
    uclPerfectWin: spec.uclPerfectWin,
    uclUnbeatenWin: spec.uclUnbeatenWin,
    isTreble,
    isLeagueChampion,
    teamAvgOvr,
    chemistry: chemResult.total,
    avgSynergyOvrBonus,
    managerSynergyCount,
    seasonScore,
    trophies,
    summaryNote: spec.summaryNote,
    ballonDorWinnerName: spec.ballonDorWinnerName,
    worldBestXiCount: spec.worldBestXiCount,
    leagueMvpName: spec.leagueMvpName,
    leagueBestXiCount: spec.leagueBestXiCount,
    bestXi,
    starters,
    bench,
  };
}

const RAW_HISTORICAL_TEAMS: RawHistoricalTeamSpec[] = [
  {
    id: 'hist-1920-bayern',
    seasonLabel: '19-20',
    displayName: '19-20 바이에른 뮌헨',
    nickname: 'UCL 전승 트레블 · 6관왕',
    managerName: '한지 플릭',
    managerTraitId: 'gegenpress_guru',
    managerRating: 95,
    managerStyleNote: '높은 라인과 전방 세 명의 압박으로 상대 빌드업부터 끊었다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'team_tracksuit',
    },
    userClub: {
      name: '19-20 바이에른 뮌헨',
      shortName: 'BAY',
      primaryColor: '#dc052d',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'bundesliga',
    leagueKoreanName: '분데스리가',
    formation: '4-2-3-1',
    defaultTactic: 'gegenpressing',
    finalLeagueRank: 1,
    leaguePoints: 82,
    leagueTotalRounds: 34,
    won: 26,
    drawn: 4,
    lost: 4,
    goalsFor: 100,
    goalsAgainst: 32,
    cupName: 'DFB-포칼',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '전승 우승 (11승)',
    uclPerfectWin: true,
    uclUnbeatenWin: true,
    summaryNote:
      '분데스리가 100골, DFB-포칼, UCL 11전 전승. 8강에서 바르셀로나를 8-2로 이긴 그 팀이다.',
    ballonDorWinnerName: '로베르트 레반도프스키 (FIFA 올해의 선수)',
    worldBestXiCount: 4,
    leagueMvpName: '로베르트 레반도프스키',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '토마스 뮐러': '리그 21도움',
      '킹슬리 코망': '결승 결승골',
      '로베르트 레반도프스키': '시즌 55골',
    },
  },
  {
    id: 'hist-1213-bayern',
    seasonLabel: '12-13',
    displayName: '12-13 바이에른 뮌헨',
    nickname: '분데스리가 역대 최다 승점 트레블',
    managerName: '유프 하인케스',
    managerTraitId: 'wing_bomber',
    managerRating: 96,
    managerStyleNote: '로번과 리베리를 양쪽에 세우고, 슈바인슈타이거와 하비 마르티네스가 뒤를 받쳤다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '12-13 바이에른 뮌헨',
      shortName: 'BAY',
      primaryColor: '#dc052d',
      secondaryColor: '#f5f5f5',
      pattern: 'solid',
    },
    leagueId: 'bundesliga',
    leagueKoreanName: '분데스리가',
    formation: '4-2-3-1',
    defaultTactic: 'wingplay',
    finalLeagueRank: 1,
    leaguePoints: 91,
    leagueTotalRounds: 34,
    won: 29,
    drawn: 4,
    lost: 1,
    goalsFor: 98,
    goalsAgainst: 18,
    cupName: 'DFB-포칼',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '34경기 승점 91점, 1패, 18실점. 4강에서 바르셀로나를 합산 7-0으로 누르고 독일 구단 첫 트레블을 이뤘다.',
    worldBestXiCount: 3,
    leagueMvpName: '프랑크 리베리',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '아르연 로번': '결승 결승골',
      '프랑크 리베리': 'UEFA 올해의 선수',
    },
  },
  {
    id: 'hist-1415-barca',
    seasonLabel: '14-15',
    displayName: '14-15 FC 바르셀로나',
    nickname: 'MSN 122골 · 유럽 최초 2회 트레블',
    managerName: '루이스 엔리케',
    managerTraitId: 'galactico_manager',
    managerRating: 95,
    managerStyleNote: '점유 축구에 빠른 역습을 섞어 앞의 셋에게 넓은 공간을 줬다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'buzz',
      hairColor: 'brown',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '14-15 FC 바르셀로나',
      shortName: 'BAR',
      primaryColor: '#a50044',
      secondaryColor: '#004d98',
      pattern: 'stripes',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-3-3',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 94,
    leagueTotalRounds: 38,
    won: 30,
    drawn: 4,
    lost: 4,
    goalsFor: 110,
    goalsAgainst: 21,
    cupName: '코파 델 레이',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '메시·수아레스·네이마르 셋이 122골. 라리가 94점, 코파 델 레이, UCL을 모두 들었다.',
    ballonDorWinnerName: '리오넬 메시',
    worldBestXiCount: 4,
    leagueMvpName: '리오넬 메시',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '리오넬 메시': '발롱도르 · 58골',
      '네이마르': '39골',
      '루이스 수아레스': '결승 결승골',
    },
  },
  {
    id: 'hist-0809-barca',
    seasonLabel: '08-09',
    displayName: '08-09 FC 바르셀로나',
    nickname: '티키타카 탄생 · 스페인 최초 트레블',
    managerName: '펩 과르디올라',
    managerTraitId: 'tiki_taka',
    managerRating: 98,
    managerStyleNote: '베르나베우 원정에서 메시를 가짜 9번으로 세워 6-2로 이겼다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'bald',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '08-09 FC 바르셀로나',
      shortName: 'BAR',
      primaryColor: '#a50044',
      secondaryColor: '#004d98',
      pattern: 'stripes',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-3-3',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 87,
    leagueTotalRounds: 38,
    won: 27,
    drawn: 6,
    lost: 5,
    goalsFor: 105,
    goalsAgainst: 35,
    cupName: '코파 델 레이',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '과르디올라의 1군 첫 시즌에 라리가 105골, 코파 델 레이, UCL. 그해 말까지 트로피 여섯 개를 모았다.',
    ballonDorWinnerName: '리오넬 메시',
    worldBestXiCount: 4,
    leagueMvpName: '리오넬 메시',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '리오넬 메시': '발롱도르 · 38골',
      '사무엘 에투': '36골',
      '티에리 앙리': '26골',
    },
  },
  {
    id: 'hist-2223-mancity',
    seasonLabel: '22-23',
    displayName: '22-23 맨체스터 시티',
    nickname: '홀란 52골 · 3-2-4-1 트레블',
    managerName: '펩 과르디올라',
    managerTraitId: 'tiki_taka',
    managerRating: 98,
    managerStyleNote: '센터백 스톤스를 중원으로 올린 3-2-4-1. 과르디올라 개인으로는 두 번째 트레블이다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'bald',
      hairColor: 'black',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '22-23 맨체스터 시티',
      shortName: 'MCI',
      primaryColor: '#6cabdd',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '3-4-2-1',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 89,
    leagueTotalRounds: 38,
    won: 28,
    drawn: 5,
    lost: 5,
    goalsFor: 94,
    goalsAgainst: 33,
    cupName: 'FA 컵',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '무패 우승',
    uclUnbeatenWin: true,
    summaryNote:
      '홀란이 리그에서만 36골. 로드리의 결승골로 구단 첫 UCL과 첫 트레블을 함께 들었다.',
    worldBestXiCount: 5,
    leagueMvpName: '엘링 홀란',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '로드리': 'UCL 결승 결승골',
      '엘링 홀란': '시즌 52골',
      '케빈 더 브라위너': '31도움',
    },
  },
  {
    id: 'hist-0910-inter',
    seasonLabel: '09-10',
    displayName: '09-10 인테르 밀란',
    nickname: '이탈리아 최초 트레블 · 무리뉴 실리 축구',
    managerName: '조제 무리뉴',
    managerTraitId: 'catenaccio',
    managerRating: 96,
    managerStyleNote: '수비를 단단히 세우고 역습은 짧게. 캄프 누 원정은 열 명으로 버텼다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'warm',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '09-10 인테르 밀란',
      shortName: 'INT',
      primaryColor: '#010e80',
      secondaryColor: '#0a0a0a',
      pattern: 'stripes',
    },
    leagueId: 'seriea',
    leagueKoreanName: '세리에 A',
    formation: '4-2-3-1',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 82,
    leagueTotalRounds: 38,
    won: 24,
    drawn: 10,
    lost: 4,
    goalsFor: 75,
    goalsAgainst: 34,
    cupName: '코파 이탈리아',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '4강에서 바르셀로나, 결승에서 바이에른을 꺾은 이탈리아 클럽 유일의 트레블.',
    worldBestXiCount: 3,
    leagueMvpName: '디에고 밀리토',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '디에고 밀리토': '결승 멀티골',
      '베슬러이 스네이더르': 'UCL 도움왕',
    },
  },
  {
    id: 'hist-9899-manutd',
    seasonLabel: '98-99',
    displayName: '98-99 맨체스터 유나이티드',
    nickname: '결승 추가시간 두 골 · 잉글랜드 첫 트레블',
    managerName: '알렉스 퍼거슨',
    managerTraitId: 'super_sub',
    managerRating: 99,
    managerStyleNote: '교체로 넣은 셰링엄과 솔샤르가 캄프 누에서 한 골씩 넣었다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '98-99 맨체스터 유나이티드',
      shortName: 'MUN',
      primaryColor: '#da291c',
      secondaryColor: '#111111',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-4-2',
    defaultTactic: 'wingplay',
    finalLeagueRank: 1,
    leaguePoints: 79,
    leagueTotalRounds: 38,
    won: 22,
    drawn: 13,
    lost: 3,
    goalsFor: 80,
    goalsAgainst: 37,
    cupName: 'FA 컵',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '무패 우승',
    uclUnbeatenWin: true,
    summaryNote:
      '베컴·긱스·스콜스 세대에 요크와 콜. 열흘 사이에 리그, FA 컵, UCL을 차례로 들었다.',
    worldBestXiCount: 2,
    leagueMvpName: '드와이트 요크',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '데이비드 베컴': '발롱도르 2위',
      '드와이트 요크': 'EPL MVP · 29골',
    },
  },
  {
    id: 'hist-2324-leverkusen',
    seasonLabel: '23-24',
    displayName: '23-24 바이어 레버쿠젠',
    nickname: '무패쿠젠 · 분데스리가 첫 무패 우승',
    managerName: '사비 알론소',
    managerTraitId: 'total_football',
    managerRating: 93,
    managerStyleNote: '윙백을 높이 올린 3-4-2-1. 지고 있다가도 추가시간에 따라잡으며 공식전 51경기를 지지 않았다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'brown',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '23-24 바이어 레버쿠젠',
      shortName: 'LEV',
      primaryColor: '#e32221',
      secondaryColor: '#111111',
      pattern: 'sash',
    },
    leagueId: 'bundesliga',
    leagueKoreanName: '분데스리가',
    formation: '3-4-2-1',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 90,
    leagueTotalRounds: 34,
    won: 28,
    drawn: 6,
    lost: 0,
    goalsFor: 89,
    goalsAgainst: 24,
    cupName: 'DFB-포칼',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'none',
    uclResultLabel: '미출전 (UEL 준우승)',
    summaryNote:
      '분데스리가 28승 6무 90점에 DFB-포칼까지. 그 시즌 유일한 패배는 유로파리그 결승이었다.',
    worldBestXiCount: 1,
    leagueMvpName: '플로리안 비르츠',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '플로리안 비르츠': '분데스리가 MVP',
      '알레한드로 그리말도': '12골 20도움',
    },
  },
  {
    id: 'hist-1718-mancity',
    seasonLabel: '17-18',
    displayName: '17-18 맨체스터 시티',
    nickname: '센추리온즈 · EPL 최초 승점 100점',
    managerName: '펩 과르디올라',
    managerTraitId: 'tiki_taka',
    managerRating: 98,
    managerStyleNote: '실바와 더 브라위너를 나란히 앞으로 보내고 풀백은 안으로 좁혔다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'bald',
      hairColor: 'black',
      outfit: 'puffer_jacket',
    },
    userClub: {
      name: '17-18 맨체스터 시티',
      shortName: 'MCI',
      primaryColor: '#6cabdd',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-3-3',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 100,
    leagueTotalRounds: 38,
    won: 32,
    drawn: 4,
    lost: 2,
    goalsFor: 106,
    goalsAgainst: 27,
    cupName: 'FA 컵',
    cupOutcome: 'r16',
    cupResultLabel: '16강',
    uclOutcome: 'qf',
    uclResultLabel: '8강',
    summaryNote:
      '32승, 106골, 득실 +79, 승점 100점. 모두 프리미어리그 새 기록이었다.',
    worldBestXiCount: 1,
    leagueBestXiCount: 5,
    bestXiNotes: {
      '케빈 더 브라위너': '도움왕 · 16개',
      '세르히오 아구에로': '21골',
    },
  },
  {
    id: 'hist-1112-realmadrid',
    seasonLabel: '11-12',
    displayName: '11-12 레알 마드리드',
    nickname: '승점 100점 · 라리가 역대 최다 121득점',
    managerName: '조제 무리뉴',
    managerTraitId: 'direct_football',
    managerRating: 96,
    managerStyleNote: '공을 뺏으면 외질을 거쳐 호날두까지, 골문 앞에 닿는 데 몇 초면 됐다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'warm',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '11-12 레알 마드리드',
      shortName: 'RMA',
      primaryColor: '#f8fafc',
      secondaryColor: '#f59e0b',
      pattern: 'solid',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-2-3-1',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 100,
    leagueTotalRounds: 38,
    won: 32,
    drawn: 4,
    lost: 2,
    goalsFor: 121,
    goalsAgainst: 32,
    cupName: '코파 델 레이',
    cupOutcome: 'qf',
    cupResultLabel: '8강',
    uclOutcome: 'sf',
    uclResultLabel: '4강',
    summaryNote:
      '승점 100점, 121골, 득실 +89. 캄프 누에서 2-1로 이겨 우승을 굳혔다.',
    worldBestXiCount: 4,
    leagueMvpName: '크리스티아누 호날두',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '메수트 외질': '도움왕 · 17개',
      '크리스티아누 호날두': '리그 46골',
    },
  },
  {
    id: 'hist-1314-juventus',
    seasonLabel: '13-14',
    displayName: '13-14 유벤투스',
    nickname: '유럽 5대 리그 역대 최다 승점 102점',
    managerName: '안토니오 콘테',
    managerTraitId: 'defensive_architect',
    managerRating: 93,
    managerStyleNote: 'BBC 스리백이 뒤를 지키고 피를로가 그 앞에서 공을 나눠 줬다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'fluffy',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '13-14 유벤투스',
      shortName: 'JUV',
      primaryColor: '#f8fafc',
      secondaryColor: '#0f172a',
      pattern: 'stripes',
    },
    leagueId: 'seriea',
    leagueKoreanName: '세리에 A',
    formation: '3-5-2',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 102,
    leagueTotalRounds: 38,
    won: 33,
    drawn: 3,
    lost: 2,
    goalsFor: 80,
    goalsAgainst: 23,
    cupName: '코파 이탈리아',
    cupOutcome: 'qf',
    cupResultLabel: '8강',
    uclOutcome: 'league_phase',
    uclResultLabel: '조별리그 탈락',
    summaryNote:
      '33승 3무 2패, 승점 102점. 홈에서는 19경기를 모두 이겼다.',
    worldBestXiCount: 0,
    leagueMvpName: '안드레아 피를로',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '카를로스 테베스': '19골',
      '안드레아 피를로': '세리에 A MVP',
    },
  },
  {
    id: 'hist-0304-arsenal',
    seasonLabel: '03-04',
    displayName: '03-04 아스널',
    nickname: '인빈시블 · EPL 유일 무패 우승',
    managerName: '아르센 벵거',
    managerTraitId: 'midfield_maestro',
    managerRating: 95,
    managerStyleNote: '원터치 패스로 왼쪽을 무너뜨리는 ‘벵거볼’. 피레스와 앙리가 그 길로 뛰었다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'puffer_jacket',
    },
    userClub: {
      name: '03-04 아스널',
      shortName: 'ARS',
      primaryColor: '#ef0107',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-4-2',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 90,
    leagueTotalRounds: 38,
    won: 26,
    drawn: 12,
    lost: 0,
    goalsFor: 73,
    goalsAgainst: 26,
    cupName: 'FA 컵',
    cupOutcome: 'sf',
    cupResultLabel: '4강',
    uclOutcome: 'qf',
    uclResultLabel: '8강',
    summaryNote:
      '26승 12무 0패. 프리미어리그 38경기를 지지 않고 마친 팀은 여기뿐이고, 황금 트로피도 이 팀만 받았다.',
    worldBestXiCount: 2,
    leagueMvpName: '티에리 앙리',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '티에리 앙리': 'EPL 득점왕 30골',
      '파트리크 비에이라': '무패 주장',
    },
  },
  {
    id: 'hist-0405-chelsea',
    seasonLabel: '04-05',
    displayName: '04-05 첼시',
    nickname: '38경기 15실점 · EPL 최소 실점',
    managerName: '조제 무리뉴',
    managerTraitId: 'catenaccio',
    managerRating: 96,
    managerStyleNote: '마켈렐레를 수비 앞에 세운 4-3-3. 무리뉴의 프리미어리그 첫 시즌이었다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'warm',
      hairStyle: 'fluffy',
      hairColor: 'brown',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '04-05 첼시',
      shortName: 'CHE',
      primaryColor: '#034694',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-3-3',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 95,
    leagueTotalRounds: 38,
    won: 29,
    drawn: 8,
    lost: 1,
    goalsFor: 72,
    goalsAgainst: 15,
    cupName: 'FA 컵',
    cupOutcome: 'r16',
    cupResultLabel: '16강',
    uclOutcome: 'sf',
    uclResultLabel: '4강',
    summaryNote:
      '체흐·테리·카르발류가 버틴 38경기 15실점, 클린시트 25경기, 1패.',
    worldBestXiCount: 2,
    leagueMvpName: '프랭크 램파드',
    leagueBestXiCount: 4,
    bestXiNotes: {
      '페트르 체흐': '24클린시트',
      '존 테리': 'PFA 올해의 선수',
      '프랭크 램파드': '발롱도르 2위',
    },
  },
  {
    id: 'hist-1516-leicester',
    seasonLabel: '15-16',
    displayName: '15-16 레스터 시티',
    nickname: '우승 배당 5000배를 뒤집은 팀',
    managerName: '클라우디오 라니에리',
    managerTraitId: 'underdog_killer',
    managerRating: 91,
    managerStyleNote: '무실점이면 피자를 사겠다던 라니에리. 4-4-2로 촘촘히 막고 바디에게 길게 찔렀다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '15-16 레스터 시티',
      shortName: 'LEI',
      primaryColor: '#003090',
      secondaryColor: '#fdbe11',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-4-2',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 81,
    leagueTotalRounds: 38,
    won: 23,
    drawn: 12,
    lost: 3,
    goalsFor: 68,
    goalsAgainst: 36,
    cupName: 'FA 컵',
    cupOutcome: 'early',
    cupResultLabel: '조기 탈락',
    uclOutcome: 'none',
    uclResultLabel: '미출전',
    summaryNote:
      '전 시즌 14위가 챔피언이 됐다. 23승 12무 3패, 승점 81점.',
    worldBestXiCount: 0,
    leagueMvpName: '리야드 마레즈',
    leagueBestXiCount: 4,
    bestXiNotes: {
      '리야드 마레즈': 'EPL MVP · 17골 11도움',
      '제이미 바디': '11경기 연속골 · 24골',
    },
  },
  {
    id: 'hist-7172-ajax',
    seasonLabel: '71-72',
    displayName: '71-72 AFC 아약스',
    nickname: '토탈 풋볼 트레블 · 유럽 2년 연속 우승',
    managerName: '슈테판 코바치',
    managerTraitId: 'total_football',
    managerRating: 96,
    managerStyleNote:
      '미헬스가 떠난 뒤 선수들이 자리를 더 자유롭게 바꾸도록 풀어 줬다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'slick',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '71-72 AFC 아약스',
      shortName: 'AJA',
      primaryColor: '#d2122e',
      secondaryColor: '#ffffff',
      pattern: 'stripes',
    },
    leagueId: 'bundesliga',
    leagueKoreanName: '에레디비시',
    formation: '4-3-3',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 93, // 30승 3무 1패 (당시 2점제 63점 → 현행 3점제 환산 93점)
    leagueTotalRounds: 34,
    won: 30,
    drawn: 3,
    lost: 1,
    goalsFor: 104,
    goalsAgainst: 20,
    cupName: 'KNVB 베커르',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    uclUnbeatenWin: true,
    summaryNote:
      '에레디비시 30승 3무 1패 104골, KNVB컵, 유러피언컵까지. 결승에서 크루이프가 인터에 두 골을 넣었다.',
    ballonDorWinnerName: '요한 크루이프',
    worldBestXiCount: 5,
    leagueMvpName: '요한 크루이프',
    leagueBestXiCount: 8,
    bestXiNotes: {
      '요한 크루이프': '발롱도르 · 리그 25골 · 결승 2골',
      '요한 네스컨스': '앞으로 나가 압박하는 미드필더',
      '루드 크롤': '공격에 가담하는 레프트백',
    },
  },
  {
    id: 'hist-1011-barca',
    seasonLabel: '10-11',
    displayName: '10-11 FC 바르셀로나',
    nickname: '웸블리 결승 3-1 · 가짜 9번 메시',
    managerName: '펩 과르디올라',
    managerTraitId: 'tiki_taka',
    managerRating: 98,
    managerStyleNote:
      '사비·이니에스타·부스케츠가 공을 내주지 않고, 메시는 중원까지 내려왔다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'bald',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '10-11 FC 바르셀로나',
      shortName: 'BAR',
      primaryColor: '#a50044',
      secondaryColor: '#004d98',
      pattern: 'stripes',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-3-3',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 96,
    leagueTotalRounds: 38,
    won: 30,
    drawn: 6,
    lost: 2,
    goalsFor: 95,
    goalsAgainst: 21,
    cupName: '코파 델 레이',
    cupOutcome: 'final',
    cupResultLabel: '준우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '라리가 96점 21실점, 웸블리 결승 3-1. 그 시즌 캄프 누 엘 클라시코는 5-0이었다.',
    ballonDorWinnerName: '리오넬 메시',
    worldBestXiCount: 6,
    leagueMvpName: '리오넬 메시',
    leagueBestXiCount: 7,
    bestXiNotes: {
      '리오넬 메시': '발롱도르 · 공식전 53골 · UCL 12골',
      '사비 에르난데스': '공을 내주지 않고 템포를 정한 미드필더',
      '안드레스 이니에스타': '2010 발롱도르 2위',
    },
  },
  {
    id: 'hist-1617-realmadrid',
    seasonLabel: '16-17',
    displayName: '16-17 레알 마드리드',
    nickname: 'UCL 개편 후 첫 2년 연속 우승 · 라리가 우승',
    managerName: '지네딘 지단',
    managerTraitId: 'galactico_manager',
    managerRating: 97,
    managerStyleNote:
      '이스코를 꼭짓점에 둔 4-4-2 다이아몬드, 후보 선수까지 넓게 돌려 썼다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'bald',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '16-17 레알 마드리드',
      shortName: 'RMA',
      primaryColor: '#f8fafc',
      secondaryColor: '#d4af37',
      pattern: 'solid',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-4-2-diamond',
    defaultTactic: 'balanced',
    finalLeagueRank: 1,
    leaguePoints: 93,
    leagueTotalRounds: 38,
    won: 29,
    drawn: 6,
    lost: 3,
    goalsFor: 106,
    goalsAgainst: 41,
    cupName: '코파 델 레이',
    cupOutcome: 'qf',
    cupResultLabel: '8강',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '라리가 106골 93점, 카디프 결승에서 유벤투스를 4-1로 이겼다. 호날두는 8강부터 결승까지 10골.',
    ballonDorWinnerName: '크리스티아누 호날두',
    worldBestXiCount: 5,
    leagueMvpName: '크리스티아누 호날두',
    leagueBestXiCount: 6,
    bestXiNotes: {
      '크리스티아누 호날두': '발롱도르 · UCL 8강~결승 10골',
      '루카 모드리치': '결승 호날두 두 번째 골 도움',
      '이스코': '4-4-2 다이아몬드의 꼭짓점',
    },
  },
  {
    id: 'hist-2425-psg',
    seasonLabel: '24-25',
    displayName: '24-25 파리 생제르맹',
    nickname: '프랑스 최초 트레블 · 결승 5-0 대승',
    managerName: '루이스 엔리케',
    managerTraitId: 'gegenpress_guru',
    managerRating: 96,
    managerStyleNote:
      '음바페가 떠난 뒤 전원이 압박하는 4-3-3으로 다시 짰다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'team_tracksuit',
    },
    userClub: {
      name: '24-25 파리 생제르맹',
      shortName: 'PSG',
      primaryColor: '#004170',
      secondaryColor: '#da291c',
      pattern: 'stripes',
    },
    leagueId: 'ligue1',
    leagueKoreanName: '리그 1',
    formation: '4-3-3',
    defaultTactic: 'gegenpressing',
    finalLeagueRank: 1,
    leaguePoints: 84,
    leagueTotalRounds: 34,
    won: 26,
    drawn: 6,
    lost: 2,
    goalsFor: 92,
    goalsAgainst: 35,
    cupName: '쿠프 드 프랑스',
    cupOutcome: 'winner',
    cupResultLabel: '우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '리그 1 승점 84점, 쿠프 드 프랑스, 그리고 인터와의 뮌헨 결승 5-0. UCL 결승에서 나온 가장 큰 점수 차다.',
    ballonDorWinnerName: '우스만 뎀벨레',
    worldBestXiCount: 5,
    leagueMvpName: '우스만 뎀벨레',
    leagueBestXiCount: 8,
    bestXiNotes: {
      '우스만 뎀벨레': '2025 발롱도르 · 공식전 35골',
      '비티냐': '압박을 벗기고 직접 몰고 나간 미드필더',
      '데지레 두에': 'UCL 결승 2골 1도움, MOM',
    },
  },
  {
    id: 'hist-8889-milan',
    seasonLabel: '88-89',
    displayName: '88-89 AC 밀란',
    nickname: '사키의 밀란 · 유러피언컵 무패 우승',
    managerName: '아리고 사키',
    managerTraitId: 'gegenpress_guru',
    managerRating: 97,
    managerStyleNote:
      '수비수와 공격수 사이를 25m로 좁히고 오프사이드 트랩을 썼다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'bald',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '88-89 AC 밀란',
      shortName: 'ACM',
      primaryColor: '#c8102e',
      secondaryColor: '#111827',
      pattern: 'stripes',
    },
    leagueId: 'seriea',
    leagueKoreanName: '세리에 A',
    formation: '4-4-2',
    defaultTactic: 'gegenpressing',
    finalLeagueRank: 3,
    leaguePoints: 62, // 16승 14무 4패 (당시 2점제 46점 → 현행 3점제 환산 62점)
    leagueTotalRounds: 34,
    won: 16,
    drawn: 14,
    lost: 4,
    goalsFor: 61,
    goalsAgainst: 25,
    cupName: '코파 이탈리아',
    cupOutcome: 'early',
    cupResultLabel: '조별 탈락',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    uclUnbeatenWin: true,
    summaryNote:
      '4강 2차전에서 레알을 5-0, 결승에서 슈테아우아를 4-0으로 이겼다. 결승 네 골은 굴리트와 판 바스턴이 둘씩 넣었다.',
    ballonDorWinnerName: '마르코 판 바스턴',
    worldBestXiCount: 6,
    leagueMvpName: '마르코 판 바스턴',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '마르코 판 바스턴': '2년 연속 발롱도르 · 결승 2골',
      '뤼트 굴리트': '결승 2골',
      '프랑코 바레시': '오프사이드 트랩을 지휘한 주장',
    },
  },
  {
    id: 'hist-0708-manutd',
    seasonLabel: '07-08',
    displayName: '07-08 맨체스터 유나이티드',
    nickname: '호날두 42골 · EPL+UCL 더블',
    managerName: '알렉스 퍼거슨',
    managerTraitId: 'big_game_hunter',
    managerRating: 99,
    managerStyleNote:
      '호날두·루니·테베스가 자리를 바꿔 가며 뛰고, 퍼디난드와 비디치가 뒤를 맡았다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '07-08 맨체스터 유나이티드',
      shortName: 'MUN',
      primaryColor: '#da291c',
      secondaryColor: '#ffffff',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-3-3',
    defaultTactic: 'counter',
    finalLeagueRank: 1,
    leaguePoints: 87,
    leagueTotalRounds: 38,
    won: 27,
    drawn: 6,
    lost: 5,
    goalsFor: 80,
    goalsAgainst: 22,
    cupName: 'FA 컵',
    cupOutcome: 'qf',
    cupResultLabel: '8강',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    uclUnbeatenWin: true,
    summaryNote:
      '호날두가 공식전 42골, 리그는 22실점. UCL은 한 번도 지지 않고 모스크바 승부차기까지 이겼다.',
    ballonDorWinnerName: '크리스티아누 호날두',
    worldBestXiCount: 3,
    leagueMvpName: '크리스티아누 호날두',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '크리스티아누 호날두': '발롱도르 · 공식전 42골 · EPL 31골',
      '리오 퍼디난드': '리그 22실점 · 모스크바 결승 주장',
      '웨인 루니': '호날두와 자리를 바꾸던 공격수',
    },
  },
  {
    id: 'hist-1920-liverpool',
    seasonLabel: '19-20',
    displayName: '19-20 리버풀',
    nickname: '30년 만의 리그 우승 · 승점 99점',
    managerName: '위르겐 클롭',
    managerTraitId: 'gegenpress_guru',
    managerRating: 96,
    managerStyleNote:
      '양 풀백이 크로스를 올리고 살라·피르미누·마네가 앞에서부터 압박했다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'fluffy',
      hairColor: 'blonde',
      outfit: 'team_tracksuit',
    },
    userClub: {
      name: '19-20 리버풀',
      shortName: 'LIV',
      primaryColor: '#c8102e',
      secondaryColor: '#00b2a9',
      pattern: 'solid',
    },
    leagueId: 'epl',
    leagueKoreanName: '프리미어리그',
    formation: '4-3-3',
    defaultTactic: 'gegenpressing',
    finalLeagueRank: 1,
    leaguePoints: 99,
    leagueTotalRounds: 38,
    won: 32,
    drawn: 3,
    lost: 3,
    goalsFor: 85,
    goalsAgainst: 33,
    cupName: 'FA 컵',
    cupOutcome: 'r16',
    cupResultLabel: '16강',
    uclOutcome: 'r16',
    uclResultLabel: '16강',
    summaryNote:
      '개막 27경기에서 26승 1무. 일곱 경기를 남기고 우승을 확정했다.',
    worldBestXiCount: 3,
    leagueMvpName: '조던 헨더슨',
    leagueBestXiCount: 5,
    bestXiNotes: {
      '모하메드 살라': 'EPL 19골 10도움 · 팀 최다 득점',
      '버질 판 다이크': '리그 38경기 풀타임',
      '트렌트 알렉산더아놀드': 'EPL 13도움',
    },
  },
  {
    id: 'hist-0607-milan',
    seasonLabel: '06-07',
    displayName: '06-07 AC 밀란',
    nickname: '카카 발롱도르 · 아테네의 복수',
    managerName: '카를로 안첼로티',
    managerTraitId: 'midfield_maestro',
    managerRating: 97,
    managerStyleNote:
      '피를로·가투소·세이도르프가 뒤를 맡고, 카카는 자유롭게 풀어 뒀다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'black',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '06-07 AC 밀란',
      shortName: 'ACM',
      primaryColor: '#c8102e',
      secondaryColor: '#111827',
      pattern: 'stripes',
    },
    leagueId: 'seriea',
    leagueKoreanName: '세리에 A',
    formation: '4-4-2-diamond',
    defaultTactic: 'possession',
    finalLeagueRank: 4,
    leaguePoints: 61, // 19승 12무 7패 (승점 -8 삭감 반영 공식 61점 / 필드 승점 69점)
    leagueTotalRounds: 38,
    won: 19,
    drawn: 12,
    lost: 7,
    goalsFor: 57,
    goalsAgainst: 36,
    cupName: '코파 이탈리아',
    cupOutcome: 'sf',
    cupResultLabel: '4강',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '승점 8점을 깎인 채 시작해 리그는 4위. 대신 바이에른, 맨유, 리버풀을 넘고 일곱 번째 빅이어를 들었다.',
    ballonDorWinnerName: '카카',
    worldBestXiCount: 3,
    leagueMvpName: '카카',
    leagueBestXiCount: 4,
    bestXiNotes: {
      '카카': '2007 발롱도르 · UCL 10골 득점왕',
      '필리포 인자기': '결승 리버풀전 멀티골 MOM',
      '안드레아 피를로': '수비 앞에서 롱패스를 뿌린 미드필더',
    },
  },
  {
    id: 'hist-0102-realmadrid',
    seasonLabel: '01-02',
    displayName: '01-02 레알 마드리드',
    nickname: '지단의 왼발 발리 · 아홉 번째 UCL',
    managerName: '비센테 델 보스케',
    managerTraitId: 'galactico_manager',
    managerRating: 96,
    managerStyleNote:
      '지단·피구·라울·카를루스가 앞으로 나가면 마켈렐레가 뒤를 메웠다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'peach',
      hairStyle: 'parted',
      hairColor: 'silver',
      outfit: 'classic_suit',
    },
    userClub: {
      name: '01-02 레알 마드리드',
      shortName: 'RMA',
      primaryColor: '#f8fafc',
      secondaryColor: '#1e3a8a',
      pattern: 'solid',
    },
    leagueId: 'laliga',
    leagueKoreanName: '라리가',
    formation: '4-4-2-diamond',
    defaultTactic: 'balanced',
    finalLeagueRank: 3,
    leaguePoints: 66,
    leagueTotalRounds: 38,
    won: 19,
    drawn: 9,
    lost: 10,
    goalsFor: 69,
    goalsAgainst: 44,
    cupName: '코파 델 레이',
    cupOutcome: 'final',
    cupResultLabel: '준우승',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    summaryNote:
      '창단 100주년 시즌. 글래스고 결승에서 레버쿠젠을 2-1로 이겼고, 결승골은 지단의 왼발 발리였다.',
    worldBestXiCount: 4,
    leagueBestXiCount: 4,
    bestXiNotes: {
      '지네딘 지단': '결승 왼발 발리 결승골',
      '라울 곤살레스': '결승 선제골 · 공식전 29골',
      '클로드 마켈렐레': '스타들의 뒤를 메운 미드필더',
    },
  },
  {
    id: 'hist-9495-ajax',
    seasonLabel: '94-95',
    displayName: '94-95 AFC 아약스',
    nickname: '판 할의 아약스 · 리그+UCL 무패 더블',
    managerName: '루이 판 할',
    managerTraitId: 'total_football',
    managerRating: 96,
    managerStyleNote:
      '평균 23세의 팀을 3-3-3-1의 자리와 간격부터 가르쳤다.',
    managerAvatar: {
      gender: 'male',
      skinTone: 'light',
      hairStyle: 'parted',
      hairColor: 'brown',
      outfit: 'navy_coat',
    },
    userClub: {
      name: '94-95 AFC 아약스',
      shortName: 'AJA',
      primaryColor: '#d2122e',
      secondaryColor: '#ffffff',
      pattern: 'stripes',
    },
    leagueId: 'bundesliga',
    leagueKoreanName: '에레디비시',
    formation: '3-3-3-1',
    defaultTactic: 'possession',
    finalLeagueRank: 1,
    leaguePoints: 88, // 27승 7무 0패 (당시 2점제 61점 → 현행 3점제 환산 88점)
    leagueTotalRounds: 34,
    won: 27,
    drawn: 7,
    lost: 0,
    goalsFor: 106,
    goalsAgainst: 28,
    cupName: 'KNVB 베커르',
    cupOutcome: 'qf',
    cupResultLabel: '8강',
    uclOutcome: 'winner',
    uclResultLabel: '우승',
    uclUnbeatenWin: true,
    summaryNote:
      '리그 34경기 무패 106골, UCL 11경기 무패. 지난 대회 우승팀 밀란을 세 번 만나 모두 이겼다.',
    worldBestXiCount: 4,
    leagueMvpName: '야리 리트마넨',
    leagueBestXiCount: 8,
    bestXiNotes: {
      '야리 리트마넨': '공식전 27골 · UCL 6골 · 3-3-3-1의 10번',
      '파트릭 클라위버르트': '18세 리그 18골 · UCL 결승 결승골',
      '에드윈 판 데르 사르': 'UCL 11경기 4실점',
    },
  },
];

export { ERA_BEST_XI_DREAM_TEAMS };

export const HISTORICAL_BENCHMARK_TEAMS: HistoricalTeamEntry[] =
  RAW_HISTORICAL_TEAMS.map(buildHistoricalEntry).sort(
    (a, b) => b.seasonScore.totalScore - a.seasonScore.totalScore,
  );

export function getHistoricalTeamById(id: string): HistoricalTeamEntry | null {
  return (
    HISTORICAL_BENCHMARK_TEAMS.find((t) => t.id === id) ??
    ERA_BEST_XI_DREAM_TEAMS.find((t) => t.id === id) ??
    null
  );
}

/**
 * Converts a HistoricalTeamEntry into a full match-ready Club + 16~18 player roster
 * whose ATT/MID/DEF ratings reflect its genuine starters, chemistry & legendary manager synergy.
 */
export function buildHistoricalClubForMatch(team: HistoricalTeamEntry): {
  club: Club;
  starters: Player[];
  bench: Player[];
  fullRoster: Player[];
} {
  // Compute genuine 4-pillar player synergy + legendary manager OVR compatibility
  // so HOF teams carry exact fair effective ATT/MID/DEF identical to user teams.
  const hofChem = calculateChemistry(
    team.formation,
    team.starters,
    team.defaultTactic,
    team.managerTraitId,
    team.managerRating,
  );
  const effRatings = calculateTeamRatings(
    team.formation,
    team.starters,
    hofChem.total,
    team.managerTraitId,
    hofChem.slotSynergies,
    team.defaultTactic,
  );
  const topAttackers = [...team.starters]
    .sort((a, b) => b.att - a.att || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);

  // Legendary era prestige lift (+0.9 base + up to +0.5 for 91..99 iconic managers)
  // keeps all 24 Historical HOF squads as clear Final Bosses above top-4 league AI (87~89)
  // while remaining realistically challengeable by high-chemistry, awakened user squads.
  const eraPrestigeLift =
    0.9 + Math.min(0.5, Math.max(0, (team.managerRating - 90) * 0.06));
  const club: Club = {
    id: team.id,
    name: team.displayName,
    shortName: team.userClub.shortName,
    primaryColor: team.userClub.primaryColor,
    secondaryColor: team.userClub.secondaryColor,
    pattern: team.userClub.pattern,
    formation: team.formation,
    defaultTactic: team.defaultTactic,
    att: Math.min(99, Math.round(effRatings.effectiveAtt + eraPrestigeLift)),
    mid: Math.min(99, Math.round(effRatings.effectiveMid + eraPrestigeLift)),
    def: Math.min(99, Math.round(effRatings.effectiveDef + eraPrestigeLift)),
    topScorers: [
      topAttackers[0] ?? team.starters[10]?.name ?? '에이스',
      topAttackers[1] ?? team.starters[9]?.name ?? '공격수',
      topAttackers[2] ?? team.starters[8]?.name ?? '미드필더',
    ],
    manager: {
      name: team.managerName,
      ovr: team.managerRating,
      traitId: team.managerTraitId,
      preferredFormations: [team.formation, '4-2-3-1', '3-5-2-dm'],
      preferredTactics: [team.defaultTactic, 'counter', 'gegenpressing'],
    },
  };

  return {
    club,
    starters: team.starters,
    bench: team.bench,
    fullRoster: [...team.starters, ...team.bench],
  };
}

/**
 * Merges User Hall of Fame entries, Historical Benchmark Teams, and future Phase 3 Global entries
 * into a single unified leaderboard sorted by total season score (or completion date).
 */
export function buildUnifiedLeaderboard(params: {
  userEntries: HallOfFameEntry[];
  globalEntries?: UnifiedLeaderboardEntry[];
  filter: 'all' | 'user' | 'historical';
  sortBy: 'score' | 'date';
}): UnifiedLeaderboardEntry[] {
  const { userEntries, globalEntries = [], filter, sortBy } = params;
  const rows: UnifiedLeaderboardEntry[] = [];

  if (filter === 'all' || filter === 'user') {
    for (const u of userEntries) {
      rows.push({
        id: u.id,
        source: 'user',
        displayName: u.userClub.name,
        subtitle: `${u.leagueKoreanName} ${u.finalLeagueRank}위 · ${u.cupName} ${u.cupResultLabel} · UCL ${u.uclResultLabel}`,
        completedAt: u.completedAt,
        totalScore: u.seasonScore.totalScore,
        grade: u.seasonScore.grade,
        userEntry: u,
      });
    }
    for (const g of globalEntries) {
      rows.push(g);
    }
  }

  if (filter === 'all' || filter === 'historical') {
    for (const h of HISTORICAL_BENCHMARK_TEAMS) {
      const leagueSummary = h.isLeagueChampion
        ? `${h.leagueKoreanName} ${h.leaguePoints}점 우승`
        : `${h.leagueKoreanName} ${h.finalLeagueRank}위(${h.leaguePoints}점)`;
      rows.push({
        id: h.id,
        source: 'historical',
        displayName: h.displayName,
        subtitle: `${leagueSummary} · ${h.cupName} ${h.cupResultLabel} · UCL ${h.uclResultLabel}`,
        completedAt: `2000-01-01T00:00:00.000Z`,
        totalScore: h.seasonScore.totalScore,
        grade: h.seasonScore.grade,
        historicalEntry: h,
      });
    }
  }

  if (sortBy === 'date' && filter === 'user') {
    rows.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  } else {
    rows.sort(
      (a, b) =>
        b.totalScore - a.totalScore ||
        b.completedAt.localeCompare(a.completedAt),
    );
  }

  return rows;
}

export interface HistoricalRankComparison {
  rankAmongAll: number; // 1 .. HISTORICAL_BENCHMARK_TEAMS.length + 1
  totalTeams: number;
  teamBelow: HistoricalTeamEntry | null; // Highest historical team we beat
  teamAbove: HistoricalTeamEntry | null; // Lowest historical team still above us
  feedbackText: string;
}

/**
 * Generates a one-line historical comparison sentence for the Season Summary card.
 */
export function compareScoreWithHistoricalTeams(
  userScore: number,
): HistoricalRankComparison {
  const sorted = HISTORICAL_BENCHMARK_TEAMS;
  let higherCount = 0;
  for (const h of sorted) {
    if (h.seasonScore.totalScore > userScore) {
      higherCount += 1;
    }
  }
  const rankAmongAll = higherCount + 1;
  const totalTeams = sorted.length + 1;
  const teamAbove = higherCount > 0 ? sorted[higherCount - 1] : null;
  const teamBelow = higherCount < sorted.length ? sorted[higherCount] : null;

  let feedbackText: string;
  if (!teamAbove && teamBelow) {
    feedbackText = `역대 랭킹 1위입니다. ${teamBelow.displayName}(${teamBelow.seasonScore.totalScore.toLocaleString()}점)${josaOf(teamBelow.displayName, '을/를')} 넘었습니다.`;
  } else if (teamAbove && teamBelow) {
    feedbackText = `역대 랭킹 ${rankAmongAll}위입니다. ${josa(teamBelow.displayName, '을/를')} 제쳤고, 바로 위는 ${teamAbove.displayName}입니다.`;
  } else if (teamAbove) {
    const gap = teamAbove.seasonScore.totalScore - userScore;
    feedbackText = `역대 랭킹 ${rankAmongAll}위입니다. 바로 위 ${teamAbove.displayName}까지 ${gap.toLocaleString()}점 남았습니다.`;
  } else {
    feedbackText = `역대 랭킹 ${rankAmongAll}위입니다.`;
  }

  return {
    rankAmongAll,
    totalTeams,
    teamBelow,
    teamAbove,
    feedbackText,
  };
}
