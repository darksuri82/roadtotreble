import { formatFormationShort, formatFormationText } from '../data/formations';
import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../data/managerTraits';
import type { DomesticCupState } from '../types/cup';
import type {
  FormationId,
  ManagerTraitId,
  SeasonStoryCrisisLog,
  SeasonStoryInjuryLogEntry,
  StaffCoachId,
  TacticalAdaptationState,
  TradeHistoryRecord,
} from '../types/game';
import type {
  Club,
  Fixture,
  LeagueId,
  MatchResult,
  PlayerSeasonStats,
  StandingRow,
  TacticId,
} from '../types/league';
import type {
  GlobalHofRankingEntry,
  HallOfFameEntry,
  TeamSeasonStory,
  TeamStoryHighlight,
} from '../types/legacy';
import { formatPlayerRecordName } from '../types/player';
import type { Player, SubPosition } from '../types/player';
import type { UclKnockoutTie, UclTournamentState } from '../types/ucl';
import { USER_CLUB_ID } from './matchEngine';
import { getAllMatchEvents } from './matchEventList';
import { STAFF_COACHES } from './staffCoachEngine';
import { projectStatsMapForClub, selectSeasonTeamAce } from './standingsEngine';
import { TACTICS } from './tacticEngine';
import { getFixtureScore } from '../utils/fixtureScore';
import { goalAssistText, tidyScorerSummary } from '../utils/goalAssistText';
import { josa, josaOf } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';
import { cupLeagueRoundOf, cupStageNameAt, currentStageLabel, uclStageNameAt } from '../utils/matchStage';

// =============================================================================
// Korean Josa (조사) & Deterministic Prose Helpers
// =============================================================================

// v12.66: the particle helper lives in utils/josa (shared by news, epilogues and screens)
export { josa };

function joinPair(a: string, b: string): string {
  return `${josa(a, '와/과')} ${b}`;
}

/** Word + past-tense ending: '손흥민이었다' · '이강인이었다' · '2-1이었다' · '0-2였다'. */
function endWas(word: string): string {
  return `${word}${josaOf(word, '이/가') === '이' ? '이었다' : '였다'}`;
}

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickVariant<T>(items: readonly T[], seed: string): T {
  return items[stableHash(seed) % items.length];
}

/** `pickVariant`, but moves on to the next frame when this story already used the picked one. */
function pickUnusedVariant(
  items: readonly string[],
  seed: string,
  used: Set<string>,
  poolKey: string,
): string {
  const start = stableHash(seed) % items.length;
  for (let i = 0; i < items.length; i += 1) {
    const idx = (start + i) % items.length;
    const key = `${poolKey}:${idx}`;
    if (used.has(key)) continue;
    used.add(key);
    return items[idx];
  }
  return items[start];
}


// =============================================================================
// v11.3 Dynasty Season Voice — keeps 3 consecutive seasons reading like 3 columns
// =============================================================================

type StorySeasonNumber = 1 | 2 | 3;

/**
 * Prepends season-specific variants to a base pool. Legacy callers (no season number)
 * get the untouched base pool so archived/single-season output stays stable.
 */
function seasonPool(
  base: readonly string[],
  season: StorySeasonNumber | undefined,
  extras: Partial<Record<StorySeasonNumber, readonly string[]>>,
): string[] {
  if (!season) return [...base];
  return [...(extras[season] ?? []), ...base];
}

/** Season-exclusive intro lead line (title defense / first season / finale season). */
function buildSeasonLeadSentence(
  club: string,
  season: StorySeasonNumber | undefined,
  isTitleDefense: boolean,
  seed: string,
): string {
  if (!season) return '';
  if (season === 1) {
    return pickVariant(
      [
        `첫 시즌, ${josa(club, '은/는')} 선수단부터 새로 짜고 개막을 맞았다.`,
        `서로 이름부터 외워야 했다. ${josa(club, '은/는')} 그런 선수들로 첫 개막전에 나섰다.`,
        `${club}의 첫해는 주전 열한 명을 찾는 일로 시작됐다.`,
        `첫 시즌의 ${josa(club, '을/를')} 두고 누구도 순위를 장담하지 못했다.`,
        `한 경기씩 부딪치며 답을 찾았다. ${club}의 첫 시즌은 그런 해였다.`,
        `세 시즌 중 첫 번째 해, ${josa(club, '은/는')} 기대 반 걱정 반으로 출발했다.`,
        `새 선수들이 처음 같은 유니폼을 입고 섰다. ${club}의 첫 개막전이었다.`,
        `새 팀을 보는 시선은 반신반의였다. ${josa(club, '은/는')} 경기로 답해야 했다.`,
      ],
      `${seed}:lead:s1`,
    );
  }
  if (season === 2) {
    return isTitleDefense
      ? pickVariant(
          [
            `디펜딩 챔피언으로 맞은 두 번째 시즌, 상대들은 ${club}전을 따로 준비해 왔다.`,
            `지난 시즌 우승팀. 이제는 모두가 ${josa(club, '을/를')} 잡으러 왔다.`,
            `우승한 팀은 가장 먼저 분석당한다. ${club}의 두 번째 시즌이 그랬다.`,
            `챔피언 패치를 달고 시작한 두 번째 시즌, 질문은 하나였다. 첫 우승은 운이었나.`,
            `챔피언이 된 뒤로 상대들은 ${club}전에 더 세게 나왔다.`,
            `상대 벤치마다 ${club} 경기 영상을 돌려 봤다. 쉬운 경기가 줄어든 두 번째 시즌이었다.`,
          ],
          `${seed}:lead:s2d`,
        )
      : pickVariant(
          [
            `한 해를 겪어 본 팀이었다. 두 번째 시즌, ${josa(club, '은/는')} 한 단계 위를 봤다.`,
            `첫해에 배운 것을 들고 두 번째 시즌에 들어갔다. ${club}의 목표는 더 높은 순위였다.`,
            `더는 갓 출발한 팀이 아니었다. ${josa(club, '은/는')} 지난해 남긴 숙제를 들고 두 번째 개막을 맞았다.`,
            `한 시즌을 함께 버틴 선수들은 이제 서로의 발을 알았다. ${club}의 두 번째 시즌이었다.`,
            `두 번째 시즌, ${josa(club, '이/가')} 지난해보다 나아졌는지 보여 줄 차례였다.`,
            `여름에 선수단을 손본 ${josa(club, '은/는')} 지난해의 아쉬움을 잊지 않고 두 번째 시즌에 들어갔다.`,
          ],
          `${seed}:lead:s2`,
        );
  }
  return isTitleDefense
    ? pickVariant(
        [
          `우승팀으로 맞은 마지막 시즌. ${josa(club, '은/는')} 지킬 것이 있는 팀이었다.`,
          `마지막 시즌은 우승팀 자격으로 시작했다. ${club}의 부담도 그만큼 컸다.`,
          `마지막 시즌, ${club}의 목표는 하나였다. 한 번 더 우승.`,
          `모두가 챔피언을 노렸다. ${club}의 마지막 시즌은 그렇게 시작됐다.`,
          `3년 차, ${josa(club, '은/는')} 챔피언으로 마지막 개막전에 섰다.`,
        ],
        `${seed}:lead:s3d`,
      )
    : pickVariant(
        [
          `세 번째이자 마지막 시즌, ${josa(club, '은/는')} 다시 개막전에 섰다.`,
          `내년이 없는 시즌이었다. ${club}에게는 한 경기 한 경기가 아까웠다.`,
          `두 시즌을 지나온 ${josa(club, '이/가')} 마지막 시즌에 들어갔다.`,
          `3년 차 ${club}, 이번이 마지막 기회였다.`,
          `더 미룰 수 없는 마지막 시즌, ${josa(club, '은/는')} 첫 경기부터 힘을 줬다.`,
          `마지막 시즌이었다. ${josa(club, '은/는')} 후회 없이 뛰기로 했다.`,
        ],
        `${seed}:lead:s3`,
      );
}

/** Short season-flavored lead clause for the opening chapter (always a full sentence). */
function buildSeasonOpeningLead(
  season: StorySeasonNumber | undefined,
  isTitleDefense: boolean,
  seed: string,
): string {
  if (!season) return '';
  const pools: Record<string, string[]> = {
    s1: [
      '서로 이름을 부르는 것도 아직 어색했다.',
      '모든 것이 낯선 개막 주간이었다.',
      '개막전 입장을 기다리는 터널 안은 조용했다.',
      '이 팀이 어떤 축구를 할지 아는 사람은 아직 없었다.',
      '선수단도 전술도 새것이었다.',
    ],
    s2: [
      '두 번째 개막전은 첫해보다 덜 떨렸다.',
      '이번에는 상대 이름도 경기장도 익숙했다.',
      '한 해를 함께 보낸 선수들이 다시 개막전에 섰다.',
      '첫해보다 나아졌다는 말을 경기로 보여 줘야 했다.',
    ],
    s2d: [
      '개막전 상대부터 챔피언을 잡겠다고 나왔다.',
      '챔피언 자격으로 치르는 첫 경기였다.',
      '개막 주간, 상대들은 하나같이 거칠게 붙었다.',
      '타이틀을 지키는 시즌은 개막전부터 달랐다.',
    ],
    s3: [
      '이 팀의 마지막 개막전이었다.',
      '세 번째 개막전, 라커룸은 평소보다 조용했다.',
      '남은 시간이 정해진 채 시작한 시즌이었다.',
      '마지막 시즌 개막전 휘슬이 울렸다.',
    ],
    s3d: [
      '챔피언으로 치르는 마지막 개막전이었다.',
      '디펜딩 챔피언의 마지막 시즌이 시작됐다.',
      '지킬 것이 가장 많은 개막전이었다.',
    ],
  };
  const key = `s${season}${season > 1 && isTitleDefense ? 'd' : ''}`;
  return pickVariant(pools[key] ?? pools.s1, `${seed}:openlead:${key}`);
}

/** Season-flavored closing coda appended to the epilogue. */
function buildSeasonEpilogueCoda(params: {
  season: StorySeasonNumber | undefined;
  isTitleDefense: boolean;
  wonLeague: boolean;
  wonAnyTrophy: boolean;
  seed: string;
}): string {
  const { season, isTitleDefense, wonLeague, wonAnyTrophy, seed } = params;
  if (!season) return '';
  if (season === 1) {
    return wonAnyTrophy
      ? pickVariant(
          [
            '첫 시즌부터 트로피를 들었으니 다음 시즌 목표는 저절로 높아졌다.',
            '첫해에 이미 우승을 맛본 팬들은 벌써 다음 시즌을 말했다.',
            '첫 시즌에 우승했다. 아직 두 시즌이 더 있다.',
          ],
          `${seed}:coda:s1w`,
        )
      : pickVariant(
          [
            '트로피는 없었지만 무엇이 부족한지는 알게 된 첫해였다.',
            '첫 시즌에는 아쉬운 점이 더 많이 남았다. 고칠 시간은 아직 두 시즌이 있었다.',
            '첫 시즌은 여기까지. 다음 시즌 준비가 바로 시작됐다.',
          ],
          `${seed}:coda:s1`,
        );
  }
  if (season === 2) {
    if (isTitleDefense && wonLeague) {
      return pickVariant(
        [
          '두 시즌 연속 리그 우승. 첫 우승이 운이었다는 말은 쏙 들어갔다.',
          '타이틀을 지켰다. 이제 마지막 시즌 하나가 남았다.',
          '모두가 노리던 자리를 지켰으니 마지막 시즌도 챔피언으로 맞는다.',
        ],
        `${seed}:coda:s2dw`,
      );
    }
    if (isTitleDefense) {
      return pickVariant(
        [
          '리그 타이틀은 내줬다. 되찾을 기회는 마지막 시즌 한 번뿐이다.',
          '지키는 시즌이 더 어려웠다. 마지막 시즌은 다시 쫓는 쪽이다.',
        ],
        `${seed}:coda:s2dl`,
      );
    }
    return wonAnyTrophy
      ? pickVariant(
          [
            '두 번째 시즌에 든 트로피가 마지막 시즌을 앞두고 자신감이 됐다.',
            '우승컵을 들고 두 번째 시즌을 마쳤다. 남은 건 한 시즌이다.',
          ],
          `${seed}:coda:s2w`,
        )
      : pickVariant(
          [
            '우승은 없었지만 마지막 시즌을 앞두고 어디를 보강해야 할지는 분명했다.',
            '남은 숙제는 마지막 시즌으로 넘어갔다.',
            '트로피 없이 두 번째 시즌이 끝났다. 기회는 한 번 더 있다.',
          ],
          `${seed}:coda:s2`,
        );
  }
  if (isTitleDefense && wonLeague) {
    return pickVariant(
      [
        '마지막 시즌까지 타이틀을 지켰다. 3년의 끝은 우승이었다.',
        '마지막 시즌도 순위표 맨 위에서 끝냈다.',
      ],
      `${seed}:coda:s3dw`,
    );
  }
  return wonAnyTrophy
    ? pickVariant(
        [
          '마지막 시즌은 빈손이 아니었다. 트로피와 함께 3년을 마쳤다.',
          '세 시즌의 마지막에 우승컵이 있었다.',
        ],
        `${seed}:coda:s3w`,
      )
    : pickVariant(
        [
          '세 시즌이 이렇게 끝났다. 함께 버틴 선수들의 이름은 구단 기록에 남는다.',
          '3년이 끝났다. 결과보다 먼저 떠오르는 경기가 몇 개는 있을 것이다.',
          '마지막 휘슬이 울렸고, 세 시즌의 기록은 그대로 남는다.',
        ],
        `${seed}:coda:s3`,
      );
}

/** Narrates earlier-season awakeners as established franchise stars (never a new awakening). */
function buildFranchiseStarLabel(names: string[]): string {
  return names.length >= 2 ? joinPair(names[0], names[1]) : names[0];
}

function getTeamDisplayName(
  teamId: string,
  clubsById: Record<string, Club>,
  userClubName: string,
): string {
  if (teamId === USER_CLUB_ID) return userClubName;
  return clubsById[teamId]?.name ?? teamId;
}

const TRAIT_PROSE: Record<
  ManagerTraitId,
  { style: string; noun: string; vibe: string }
> = {
  tiki_taka: {
    style: '짧은 패스로 경기를 쥐는 점유 축구',
    noun: '티키타카',
    vibe: '짧은 패스를 끝없이 돌린',
  },
  gegenpress_guru: {
    style: '상대 진영부터 달려드는 압박',
    noun: '전방 압박',
    vibe: '공을 뺏기면 그 자리에서 되찾으러 뛴',
  },
  catenaccio: {
    style: '잠그고 한 번에 찌르는 수비 축구',
    noun: '카테나치오',
    vibe: '잠글 때 확실히 잠그고 한 번에 찌른',
  },
  wing_bomber: {
    style: '양 측면을 파고드는 공격',
    noun: '측면 공격',
    vibe: '양쪽 터치라인을 넓게 쓴',
  },
  halftime_wizard: {
    style: '하프타임에 경기를 바꾸는 지시',
    noun: '하프타임 지시',
    vibe: '전반과 후반이 다른',
  },
  big_game_hunter: {
    style: '강팀을 만나면 더 세게 나가는 축구',
    noun: '큰 경기 준비',
    vibe: '큰 경기일수록 먼저 나간',
  },
  set_piece_master: {
    style: '코너킥과 프리킥을 파고드는 세트피스',
    noun: '세트피스',
    vibe: '코너킥 하나에도 약속이 있던',
  },
  underdog_killer: {
    style: '강팀의 빈틈을 노리는 축구',
    noun: '강팀 공략법',
    vibe: '이름값에 기죽지 않은',
  },
  total_football: {
    style: '포지션을 바꿔 가며 뛰는 축구',
    noun: '토탈 풋볼',
    vibe: '수비수가 올라가면 공격수가 내려온',
  },
  galactico_manager: {
    style: '스타들을 한 팀으로 묶는 운영',
    noun: '스타 관리',
    vibe: '스타가 많아도 순서가 있던',
  },
  direct_football: {
    style: '곧장 앞으로 찌르는 축구',
    noun: '다이렉트 풋볼',
    vibe: '돌아가지 않고 앞으로 찌른',
  },
  defensive_architect: {
    style: '간격을 지켜 실점을 줄이는 수비',
    noun: '수비 조직',
    vibe: '줄을 맞춰 서서 기다린',
  },
  midfield_maestro: {
    style: '중원에서 속도를 정하는 축구',
    noun: '중원 운영',
    vibe: '경기 속도를 스스로 정한',
  },
  super_sub: {
    style: '교체로 후반을 바꾸는 벤치 운영',
    noun: '교체 카드',
    vibe: '후반에 들어온 선수가 일을 낸',
  },
};

const TACTIC_PROSE: Record<TacticId, { phrase: string; flavor: string }> = {
  possession: {
    phrase: '점유율 축구',
    flavor: '공을 오래 쥐고 짧게 이어 가는 패스',
  },
  gegenpressing: {
    phrase: '전방 압박',
    flavor: '높은 곳에서 공을 뺏어 몰아치는 공격',
  },
  counter: {
    phrase: '역습 축구',
    flavor: '내려앉았다가 단번에 나가는 역습',
  },
  wingplay: {
    phrase: '측면 공략',
    flavor: '측면을 깊게 파고들어 올리는 크로스',
  },
  balanced: {
    phrase: '밸런스 축구',
    flavor: '서두르지 않고 속도를 조절하는 운영',
  },
};

/** What each head coach worked on — a past-tense predicate that follows "OOO 수석코치는". */
const COACH_PROSE: Record<StaffCoachId, string> = {
  tactic_possession: '패스 길부터 다시 그렸다',
  tactic_gegenpressing: '압박에 들어가는 타이밍을 맞췄다',
  tactic_counter: '공을 뺏은 뒤 첫 패스를 손봤다',
  tactic_wingplay: '측면 오버래핑과 크로스를 반복시켰다',
  tactic_balanced: '공격과 수비의 간격을 맞췄다',
  line_attack: '공격수들을 붙잡고 마무리를 가르쳤다',
  line_midfield: '중원에서 공이 도는 속도를 올렸다',
  line_defense: '수비 라인 간격부터 손봤다',
  sys_tactical_mastery: '상대 분석부터 다시 했다',
  sys_locker_room: '라커룸 분위기부터 챙겼다',
  sys_supersub_phys: '후반에 들어갈 선수들의 몸을 따로 챙겼다',
  sys_potential_dev: '더 클 선수들의 훈련을 따로 맡았다',
};

// =============================================================================
// Expressive, Multi-Focus Compact Team Intro Engine (Task 2)
// =============================================================================

export interface CompactTeamIntroInput {
  clubName: string;
  managerName?: string;
  managerTraitId: ManagerTraitId | null;
  managerRating?: number;
  staffCoachId?: StaffCoachId | null;
  formation: FormationId;
  tactic: TacticId;
  baseAvgOvr: number;
  effectiveOvr?: number;
  chemistry: number;
  awakenedCount?: number;
  classicCount?: number;
  ffpTier?: 0 | 1 | 2;
  // Optional rich seasonal narrative context
  leagueName?: string;
  finalRank?: number;
  expectedRank?: number;
  leaguePoints?: number;
  leaguePlayed?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  losses?: number;
  /** Clubs in the league (18 or 20). Tells the bottom of the table from the middle. */
  leagueSize?: number;
  cupWon?: boolean;
  cupName?: string;
  uclWon?: boolean;
  uclResultLabel?: string;
  isTreble?: boolean;
  aceName?: string;
  aceGoals?: number;
  aceAssists?: number;
  awakenedNames?: string[];
  classicNames?: string[];
  defAnchorName?: string;
  // v9.7 Expanded focus axes (duo/trio, midfield, defense line, rotation, manager fit, crisis rebound)
  attackDuoNames?: string[];
  midfieldAxisNames?: string[];
  defenseLineNames?: string[];
  trioNames?: string[];
  rotationBenchContributors?: number;
  /** True only when few players started most of the matches (the line-up really kept changing). */
  lineupRotated?: boolean;
  managerSynergyCount?: number;
  hasCrisisRebound?: boolean;
  /** False when the head coach was already here on opening day (hired in the summer). */
  coachJoinedMidSeason?: boolean;
  // v11.3 Dynasty-aware voice (all optional — omit for legacy single-season output)
  /** Dynasty season number (1..3). Switches the column's lead line, finale tone and vocabulary. */
  seasonNumber?: StorySeasonNumber;
  /** True when the club started this season as the defending league champion. */
  isTitleDefense?: boolean;
  /**
   * Players who awakened in an EARLIER dynasty season and are still key players this season.
   * Narrated as established franchise stars ("이미 팀의 기둥으로 자리 잡은 에이스 OOO"),
   * never as a new awakening. `awakenedCount` / `awakenedNames` must hold ONLY this season's
   * awakenings; names listed here are removed from `awakenedNames` if duplicated.
   */
  franchiseAwakenedNames?: string[];
}

type IntroFocusArchetype =
  | 'underdog_rebellion'
  | 'awakening_corps'
  | 'ffp_defiance'
  | 'classic_modern_harmony'
  | 'iron_defense'
  | 'explosive_firepower'
  | 'tactical_identity'
  | 'spine_duo_trio'
  | 'comeback_grit'
  | 'bench_depth_engine'
  | 'chemistry_machine'
  | 'trophy_dynasty'
  | 'balanced_ace'
  | 'hard_season';

function buildFinaleSentence(
  input: CompactTeamIntroInput,
  isUnbeatenChamp: boolean,
  seed: string,
): string {
  const league = input.leagueName ?? '리그';
  const cup = input.cupName ?? '자국 컵';
  if (input.isTreble) {
    return pickVariant(
      [
        `${league}, ${cup}, 챔피언스리그. 나간 대회마다 트로피를 들고 왔다.`,
        `국내 2관왕에 이어 유럽까지, 트레블이었다.`,
        `${josa(league, '와/과')} ${cup}, 빅이어까지 한 시즌에 모두 들었다.`,
        `리그와 컵, 챔피언스리그를 전부 이겼다. 구단 역사에 남을 시즌이다.`,
        `놓친 트로피가 하나도 없었다.`,
        `리그도 컵도 유럽도 우승. 트레블로 시즌을 끝냈다.`,
        `우승컵 세 개가 나란히 진열장에 들어갔다.`,
      ],
      `${seed}:fin:treble`,
    );
  }
  if (isUnbeatenChamp) {
    return pickVariant(
      [
        `${league} 우승, 그것도 한 번도 지지 않고 해냈다.`,
        `시즌이 끝날 때까지 패배가 없었다. ${league} 무패 우승이다.`,
        `마지막 라운드까지 한 번도 지지 않고 ${league} 우승컵을 들었다.`,
        `${league}에서 이 팀을 이긴 상대는 없었다.`,
      ],
      `${seed}:fin:unbeaten`,
    );
  }
  if (input.uclWon && input.finalRank === 1) {
    return pickVariant(
      [
        `${league} 우승에 챔피언스리그 우승까지, 한 시즌에 두 번 정상에 섰다.`,
        `리그도 유럽도 우승. 더블로 끝낸 시즌이었다.`,
        `${league} 우승컵 옆에 빅이어를 나란히 세웠다.`,
        `리그에서 이기던 기세로 유럽 결승까지 잡았다.`,
        `국내에서 한 번, 유럽에서 한 번. 우승 세리머니를 두 번 했다.`,
      ],
      `${seed}:fin:lg_ucl`,
    );
  }
  if (input.uclWon) {
    return pickVariant(
      [
        `유럽 강호들을 차례로 꺾고 빅이어를 들었다.`,
        `리그에서 못 든 우승컵을 유럽에서 들었다.`,
        `챔피언스리그 토너먼트를 한 계단씩 올라가 끝내 우승했다.`,
        `챔피언스리그에서 마지막까지 남은 한 팀이었다.`,
        `챔피언스리그 결승까지 이기고 빅이어를 가져왔다.`,
      ],
      `${seed}:fin:ucl`,
    );
  }
  if (input.finalRank === 1 && input.cupWon) {
    return pickVariant(
      [
        `${josa(league, '와/과')} ${josa(cup, '을/를')} 모두 우승해 더블을 이뤘다.`,
        `리그 우승에 ${cup} 트로피까지. 국내 대회는 모두 가져왔다.`,
        `${league}도 ${cup}도 우승. 국내에서는 이 팀이 가장 강했다.`,
        `리그는 꾸준함으로, ${josa(cup, '은/는')} 한 판 승부로 잡았다.`,
        `긴 리그에서도, 지면 끝인 컵에서도 이겼다. 국내 2관왕이었다.`,
      ],
      `${seed}:fin:double`,
    );
  }
  if (input.isTitleDefense && input.finalRank === 1) {
    return pickVariant(
      [
        `견제가 심했지만 ${league} 타이틀을 지켜냈다.`,
        `모두가 노리는 자리에서 ${league} 우승컵을 내주지 않았다.`,
        `지키기가 더 어렵다던 ${league} 우승컵을 다시 들었다.`,
        `지난 시즌에 이어 ${league} 우승을 한 번 더 했다.`,
      ],
      `${seed}:fin:defended`,
    );
  }
  if (input.finalRank === 1) {
    return pickVariant(
      [
        `마지막에 ${league} 트로피를 든 팀은 이 팀이었다.`,
        `끝까지 승점을 놓치지 않고 ${league} 우승을 따냈다.`,
        `막판까지 밀리지 않았고, ${league} 맨 위에서 시즌을 끝냈다.`,
        `시즌 끝까지 버텨 ${league} 우승컵을 들었다.`,
        `중요한 경기를 하나씩 잡아 가며 ${league} 챔피언이 됐다.`,
      ],
      `${seed}:fin:league`,
    );
  }
  if (input.cupWon) {
    return pickVariant(
      [
        `${cup} 우승으로 시즌을 마쳤다.`,
        `토너먼트에서 끝까지 살아남아 ${cup} 우승컵을 들었다.`,
        `지면 끝나는 경기들을 넘고 ${cup} 트로피를 가져왔다.`,
        `결승에서 이기고 ${cup} 챔피언이 됐다.`,
        `리그의 아쉬움은 ${cup} 우승컵으로 달랬다.`,
      ],
      `${seed}:fin:cup`,
    );
  }
  if (input.hasCrisisRebound) {
    return pickVariant(
      [
        `한 번 흔들렸지만 다시 일어선 시즌이었다.`,
        `안 풀리던 시기를 버틴 뒤 팀이 단단해졌다.`,
        `고비가 있었지만 주저앉지 않았다.`,
        `힘든 시기를 넘긴 뒤에는 다른 팀이 됐다.`,
      ],
      `${seed}:fin:rebound`,
    );
  }
  if (input.isTitleDefense && typeof input.finalRank === 'number' && input.finalRank > 1) {
    return input.finalRank <= 4
      ? pickVariant(
          [
            `타이틀은 내줬지만 ${league} ${input.finalRank}위로 시즌을 마쳤다.`,
            `우승컵은 지키지 못했다. 그래도 ${league} ${input.finalRank}위로 버텼다.`,
            `챔피언 자리는 놓쳤지만 ${league} ${input.finalRank}위, 쉽게 무너지지는 않았다.`,
          ],
          `${seed}:fin:defense_lost_top`,
        )
      : pickVariant(
          [
            `디펜딩 챔피언의 최종 순위는 ${league} ${input.finalRank}위였다.`,
            `챔피언으로 출발해 ${league} ${input.finalRank}위로 끝났다.`,
          ],
          `${seed}:fin:defense_lost`,
        );
  }
  if ((input.finalRank ?? 99) <= 4) {
    return pickVariant(
      [
        `${league} ${input.finalRank}위, 순위표 위쪽에서 시즌을 끝냈다.`,
        `최종 순위는 ${league} ${input.finalRank}위였다.`,
        `${league} ${input.finalRank}위. 4위 안에 들며 시즌을 마쳤다.`,
        `마지막 라운드가 끝났을 때 순위는 ${league} ${input.finalRank}위였다.`,
        `우승까지는 모자랐지만 ${league} ${input.finalRank}위로 버텼다.`,
      ],
      `${seed}:fin:top4`,
    );
  }
  if (typeof input.finalRank === 'number' && input.finalRank > 4) {
    return pickVariant(
      [
        `${league} ${input.finalRank}위로 시즌을 마쳤다.`,
        `최종 순위는 ${league} ${input.finalRank}위였다.`,
        ...(typeof input.leaguePoints === 'number'
          ? [`승점 ${input.leaguePoints}점, ${league} ${input.finalRank}위로 시즌이 끝났다.`]
          : []),
      ],
      `${seed}:fin:rank`,
    );
  }
  return '';
}

/**
 * Generates a natural, non-repetitive 1~2 sentence football-column team description.
 * Diversifies narrative focus across 14 distinct archetypes grounded in actual season metrics:
 * - Underdog rebellion / Awakening corps / FFP defiance / Classic+Modern harmony
 * - Iron defense / Explosive firepower / Trophy dynasty / Comeback grit
 * - Pure Team & Manager/Coach identity / Bench depth engine / Chemistry machine
 * - Attack duo / Midfield axis / Defense line / 3-man spine trio / Balanced ace
 */
export function generateCompactTeamIntro(input: CompactTeamIntroInput): string {
  const seed = [
    input.clubName,
    input.formation,
    input.tactic,
    input.managerTraitId ?? 'none',
    input.staffCoachId ?? 'none',
    input.finalRank ?? 0,
    input.leaguePoints ?? 0,
    input.goalsFor ?? 0,
    input.goalsAgainst ?? 0,
    input.chemistry,
    input.awakenedCount ?? 0,
    input.classicCount ?? 0,
    input.ffpTier ?? 0,
  ].join('|') +
    // v11.3: season-aware seed suffix (omitted for legacy callers to keep archived intros stable)
    (input.seasonNumber
      ? `|S${input.seasonNumber}${input.isTitleDefense ? 'D' : ''}`
      : '');

  const formationText = formatFormationText(input.formation);
  const traitInfo = input.managerTraitId ? TRAIT_PROSE[input.managerTraitId] : null;
  const traitName = input.managerTraitId
    ? MANAGER_TRAITS[input.managerTraitId]?.name ?? null
    : null;
  const tacticInfo = TACTIC_PROSE[input.tactic] ?? {
    phrase: TACTICS[input.tactic]?.shortName ?? input.tactic,
    flavor: '무리하지 않는 운영',
  };
  const coach = input.staffCoachId ? STAFF_COACHES[input.staffCoachId] : null;
  const played = Math.max(1, input.leaguePlayed ?? 38);
  const gfPerGame = typeof input.goalsFor === 'number' ? input.goalsFor / played : null;
  const gaPerGame = typeof input.goalsAgainst === 'number' ? input.goalsAgainst / played : null;
  const rankDelta =
    typeof input.expectedRank === 'number' && typeof input.finalRank === 'number'
      ? input.expectedRank - input.finalRank
      : 0;
  const effLift =
    typeof input.effectiveOvr === 'number'
      ? input.effectiveOvr - input.baseAvgOvr
      : 0;

  // A defending champion is nobody's underdog, whatever the squad rating says
  const isUnderdogRebellion =
    rankDelta >= 3 && (input.finalRank ?? 99) <= 6 && !input.isTitleDefense;
  // A defensive manager whose side still conceded freely is not told as a defensive season
  const isLeaky = gaPerGame !== null && gaPerGame > 1.2;
  const isIronDefense =
    (gaPerGame !== null && gaPerGame <= 0.75) ||
    (!isLeaky &&
      (input.managerTraitId === 'defensive_architect' || input.managerTraitId === 'catenaccio'));
  const isExplosiveAttack = gfPerGame !== null && gfPerGame >= 2.25;
  const isUnbeatenChamp =
    input.finalRank === 1 && input.losses === 0 && (input.leaguePlayed ?? 0) >= 30;
  const isTrophyDynasty =
    Boolean(input.isTreble) ||
    isUnbeatenChamp ||
    (input.finalRank === 1 && (Boolean(input.cupWon) || Boolean(input.uclWon)));
  const isFfpDefiance =
    (input.ffpTier ?? 0) >= 1 &&
    ((input.finalRank ?? 99) <= 4 || Boolean(input.cupWon) || Boolean(input.uclWon));
  const hasStrongRotation = (input.rotationBenchContributors ?? 0) >= 3;
  const isChemistryMachine = input.chemistry >= 89 || (effLift >= 2.3 && input.chemistry >= 75);
  // The foot of the table: whatever the squad was built for, the praise frames would not be true
  const leagueSize = input.leagueSize ?? (played <= 34 ? 18 : 20);
  const isHardSeason =
    !input.cupWon &&
    !input.uclWon &&
    typeof input.finalRank === 'number' &&
    (input.finalRank >= leagueSize - 4 ||
      (input.finalRank > leagueSize / 2 &&
        played >= 20 &&
        typeof input.leaguePoints === 'number' &&
        input.leaguePoints / played < 1.1));
  const hasHighTacticalIdentity =
    input.chemistry >= 84 ||
    effLift >= 1.8 ||
    (input.managerSynergyCount ?? 0) >= 6 ||
    Boolean(coach) ||
    hasStrongRotation;

  const attackDuo = (input.attackDuoNames ?? []).filter(Boolean).slice(0, 2);
  const midfieldAxis = (input.midfieldAxisNames ?? []).filter(Boolean).slice(0, 2);
  const defenseLine = (input.defenseLineNames ?? []).filter(Boolean).slice(0, 2);
  const trio = (input.trioNames ?? []).filter(Boolean).slice(0, 3);
  // v11.3: Only THIS season's awakenings may drive awakening prose. Earlier-season awakeners
  // arrive via `franchiseAwakenedNames` and are narrated as established franchise stars.
  const franchiseNames = (input.franchiseAwakenedNames ?? [])
    .map((n) => n.trim())
    .filter(Boolean);
  const franchiseSet = new Set(franchiseNames);
  const awkCount = Math.max(0, input.awakenedCount ?? 0);
  const awakenedNames =
    awkCount > 0
      ? (input.awakenedNames ?? []).filter((n) => Boolean(n) && !franchiseSet.has(n))
      : [];
  const classicNames = (input.classicNames ?? []).filter(Boolean);
  const defAnchor = input.defAnchorName?.trim();
  const aceName = input.aceName?.trim();

  // Build weighted candidate archetypes grounded in actual season profile
  const candidates: IntroFocusArchetype[] = [];

  if (isUnderdogRebellion) {
    candidates.push('underdog_rebellion', 'underdog_rebellion');
  }
  if (isIronDefense) {
    candidates.push('iron_defense', 'iron_defense');
  }
  if (awkCount >= 2) {
    candidates.push('awakening_corps', 'awakening_corps', 'awakening_corps');
  } else if (awkCount === 1 && !isUnderdogRebellion && !isIronDefense) {
    candidates.push('awakening_corps');
  }
  if (isFfpDefiance) {
    candidates.push('ffp_defiance', 'ffp_defiance');
  }
  if ((input.classicCount ?? 0) >= 1 && !isUnderdogRebellion && !isIronDefense) {
    candidates.push('classic_modern_harmony', 'classic_modern_harmony');
  }
  if (isExplosiveAttack) {
    candidates.push('explosive_firepower', 'explosive_firepower');
  }
  if (input.hasCrisisRebound) {
    candidates.push('comeback_grit');
  }
  if (hasStrongRotation) {
    candidates.push('bench_depth_engine');
  }
  if (isChemistryMachine) {
    candidates.push('chemistry_machine');
  }
  if (isTrophyDynasty && !isFfpDefiance) {
    candidates.push('trophy_dynasty');
  }
  if (hasHighTacticalIdentity) {
    // Player-name-free team/manager/coach/chemistry/rotation identity focus!
    candidates.push('tactical_identity', 'tactical_identity');
  }
  if (attackDuo.length >= 2 || midfieldAxis.length >= 2 || defenseLine.length >= 2 || trio.length >= 3) {
    candidates.push('spine_duo_trio', 'spine_duo_trio');
  }
  if (aceName && candidates.length === 0) {
    candidates.push('balanced_ace');
  } else if (aceName && (input.aceGoals ?? 0) >= 22) {
    candidates.push('balanced_ace');
  }
  if (candidates.length === 0) {
    candidates.push('tactical_identity');
  }

  // Strong signature seasons keep priority when clearly defining
  let chosen: IntroFocusArchetype;
  if (isHardSeason) {
    chosen = 'hard_season';
  } else if (isUnderdogRebellion) {
    chosen = 'underdog_rebellion';
  } else if (isIronDefense && (gaPerGame !== null && gaPerGame <= 0.72 || input.managerTraitId === 'defensive_architect')) {
    chosen = 'iron_defense';
  } else if (awkCount >= 3) {
    chosen = 'awakening_corps';
  } else {
    chosen = pickVariant(candidates, `${seed}:archetype`);
  }

  const coachName = coach && input.staffCoachId ? `${coach.name} 수석코치` : null;
  const coachWasThereFromStart = input.coachJoinedMidSeason === false;
  /**
   * One sentence on the head coach. `lead` changes with the focus so seasons do not share a line, and it is
   * dropped for a coach who was hired in the summer (he did not arrive halfway).
   */
  const coachLine = (lead: string): string =>
    coachName && input.staffCoachId
      ? `${coachWasThereFromStart ? '' : `${lead} `}${josa(coachName, '은/는')} ${COACH_PROSE[input.staffCoachId]}.`
      : '';
  const joinSentences = (...parts: string[]): string => parts.filter(Boolean).join(' ');
  const mgrLead =
    input.managerName && traitInfo
      ? `${formatManagerTitle(input.managerName)}의 ${traitInfo.noun}`
      : traitInfo
        ? traitInfo.style
        : traitName
          ? traitName
          : input.managerName
            ? `${formatManagerTitle(input.managerName)}의 지휘`
            : '벤치의 전술';

  // comeback_grit already tells the rebound, so its closing line reports the result instead
  const finale = buildFinaleSentence(
    chosen === 'comeback_grit' || chosen === 'hard_season'
      ? { ...input, hasCrisisRebound: false }
      : input,
    isUnbeatenChamp,
    seed,
  );

  // --- Compose Sentence 1 & Sentence 2 by chosen focus archetype ---
  let s1 = '';
  let s2 = '';

  switch (chosen) {
    case 'hard_season': {
      const league = input.leagueName ?? '리그';
      const { goalsFor: gf, goalsAgainst: ga, losses } = input;
      const wins =
        typeof losses === 'number' && typeof input.leaguePoints === 'number'
          ? Math.round((input.leaguePoints - played + losses) / 2)
          : null;
      const leakyBack = typeof ga === 'number' && ga / played >= 1.4;
      const bluntFront = typeof gf === 'number' && gf / played <= 1.05;
      const weakNote =
        leakyBack && (!bluntFront || ga! / played - 1.4 >= 1.05 - gf! / played)
          ? `${ga}골을 내준 뒷문이 끝까지 숙제였다.`
          : bluntFront
            ? `리그에서 넣은 골이 ${gf}골뿐이었다.`
            : typeof losses === 'number'
              ? `${losses}번을 졌다.`
              : '승점이 좀처럼 쌓이지 않았다.';
      s1 = pickVariant(
        [
          `준비한 축구는 있었지만 결과가 따라오지 않았다. ${weakNote}`,
          `${formationText} ${josa(tacticInfo.phrase, '으로/로')} 맞섰지만 승점이 모자랐다. ${weakNote}`,
          `순위표 아래쪽에서 버틴 시즌이었다. ${weakNote}`,
          ...(wins !== null && typeof losses === 'number' && losses > wins
            ? [`이긴 날보다 진 날이 많았다. ${weakNote}`]
            : []),
        ],
        `${seed}:s1:hard`,
      );
      const aceLine =
        aceName && (input.aceGoals ?? 0) >= 8
          ? `그래도 ${aceName}의 ${input.aceGoals}골은 남았다.`
          : '';
      const forecastLine =
        typeof input.expectedRank === 'number' && rankDelta <= -4
          ? `개막 전 예상은 ${input.expectedRank}위였다.`
          : '';
      const rankLine = input.isTitleDefense
        ? finale
        : pickVariant(
            [
              `${league} ${input.finalRank}위로 시즌을 마쳤다.`,
              `최종 순위는 ${league} ${input.finalRank}위였다.`,
            ],
            `${seed}:s2:hard`,
          );
      s2 = joinSentences(aceLine, forecastLine, rankLine);
      break;
    }

    case 'underdog_rebellion': {
      const leaguePrefix = input.leagueName ? `${input.leagueName} ` : '리그 ';
      const rankPhrase =
        input.finalRank === 1
          ? `${leaguePrefix}우승까지 해낸 반란이었다`
          : `${leaguePrefix}${input.finalRank}위까지 올라간 반란이었다`;
      s1 = pickVariant(
        [
          `개막 전 예상은 ${input.expectedRank}위였다. ${formationText} ${josa(tacticInfo.phrase, '으로/로')} ${rankPhrase}.`,
          `선수 이름값은 밀렸다. 그래도 ${formationText} 대형으로 버티고 파고들어 ${rankPhrase}.`,
          `누구도 우승 후보로 꼽지 않던 팀이 ${formationText} ${josa(tacticInfo.phrase, '으로/로')} ${rankPhrase}.`,
          `예상 순위는 ${input.expectedRank}위, 주목받는 팀은 따로 있었다. ${formationText} ${josa(tacticInfo.phrase, '으로/로')} ${rankPhrase}.`,
          `낮은 예상은 신경 쓰지 않았다. ${formationText} 대형으로 매 경기 부딪쳐 ${rankPhrase}.`,
          `몸값이 순위를 정하지는 않았다. 예상 ${input.expectedRank}위에서 출발해 ${formationText} 전술로 ${rankPhrase}.`,
        ],
        `${seed}:s1:underdog`,
      );
      // The rank is already in s1: keep the closing line only when it adds a cup, a UCL or a record
      const addsTrophy =
        Boolean(input.isTreble) ||
        Boolean(input.cupWon) ||
        Boolean(input.uclWon) ||
        isUnbeatenChamp;
      const closing = addsTrophy ? finale : '';
      if (awkCount > 0) {
        const awkLead =
          awakenedNames.length >= 2
            ? `${josa(
                `${joinPair(awakenedNames[0], awakenedNames[1])}${awkCount > 2 ? ` 등 ${awkCount}명` : ''}`,
                '이/가',
              )} 시즌 도중 각성해 힘을 보탰다.`
            : awakenedNames[0]
              ? `${josa(awakenedNames[0], '이/가')} 시즌 도중 각성한 것도 컸다.`
              : `${awkCount}명이 시즌 도중 각성한 것도 컸다.`;
        s2 = joinSentences(awkLead, closing || coachLine('후반기에 온'));
      } else {
        s2 = joinSentences(coachLine('후반기에 온'), closing);
      }
      break;
    }

    case 'iron_defense': {
      const defUnit =
        defenseLine.length >= 2
          ? `${joinPair(defenseLine[0], defenseLine[1])} 중심의 수비`
          : defAnchor
            ? `${josa(defAnchor, '이/가')} 버틴 수비`
            : '간격을 지키는 수비';
      const gaNote =
        typeof input.goalsAgainst === 'number' && gaPerGame !== null && gaPerGame <= 0.78
          ? `리그에서 ${input.goalsAgainst}골만 내줬다`
          : '상대에게 쉬운 기회를 잘 주지 않았다';
      s1 = pickVariant(
        [
          `${josa(defUnit, '이/가')} 팀의 바탕이었다. ${formationText} 대형으로 ${gaNote}.`,
          `${formationText} 대형에서 ${josa(defUnit, '은/는')} 잘 흔들리지 않았다. ${gaNote}.`,
          `이 팀에서 먼저 떠오르는 건 ${defUnit}. ${gaNote}.`,
          `한 골이면 되는 경기가 많았다. ${josa(defUnit, '이/가')} 버텼고, ${gaNote}.`,
          `골문 앞에는 늘 ${josa(defUnit, '이/가')} 있었다. ${gaNote}.`,
          `승리는 뒤에서 시작됐다. ${formationText} 대형의 맨 뒤에 ${josa(defUnit, '이/가')} 있었고, ${gaNote}.`,
          `상대 공격수들이 가장 싫어한 건 ${defUnit}였다. ${gaNote}.`,
          `화려하지는 않았다. 대신 ${josa(defUnit, '이/가')} 90분 내내 자리를 지켰고, ${gaNote}.`,
        ],
        `${seed}:s1:defense`,
      );
      s2 = joinSentences(coachLine('시즌 도중 온'), finale);
      break;
    }

    case 'awakening_corps': {
      const awkSubject =
        awakenedNames.length >= 2
          ? `${joinPair(awakenedNames[0], awakenedNames[1])}${awkCount > 2 ? ` 등 ${awkCount}명` : ''}`
          : awakenedNames[0]
            ? awakenedNames[0]
            : `선수 ${awkCount}명`;
      s1 = pickVariant(
        [
          `${josa(awkSubject, '이/가')} 시즌 도중 각성했다. ${formationText} ${josa(tacticInfo.phrase, '을/를')} 뛰는 선수들의 수준이 한 단계 올라갔다.`,
          `${awkSubject}의 각성으로 이 팀을 보는 눈이 달라졌다. ${formationText} 대형에도 힘이 붙었다.`,
          `키워서 쓴 시즌이었다. ${josa(awkSubject, '이/가')} 각성해 팀을 끌어올렸다.`,
          ...((input.finalRank ?? 1) <= 8
            ? [`${josa(awkSubject, '이/가')} 각성한 뒤로는 이 팀을 만만히 보는 상대가 없었다.`]
            : []),
          `훈련장에서 먼저 보이던 변화가 경기에서도 나왔다. ${josa(awkSubject, '이/가')} 각성한 시즌이다.`,
          `감독은 이름값보다 가능성을 믿었고, ${josa(awkSubject, '이/가')} 각성으로 답했다.`,
        ],
        `${seed}:s1:awakening`,
      );
      s2 = joinSentences(coachLine('시즌 중반에 온'), finale);
      break;
    }

    case 'ffp_defiance': {
      const ffpLabel = input.ffpTier === 2 ? 'FFP 2단계 영입 동결' : 'FFP 제재';
      s1 = pickVariant(
        [
          `${josa(ffpLabel, '으로/로')} 손발이 묶인 시즌, 있는 선수들로 ${formationText} ${josa(tacticInfo.phrase, '을/를')} 밀고 나갔다.`,
          `이적시장에서 할 수 있는 게 많지 않았다. 있는 선수들로 버텼고, ${josa(mgrLead, '이/가')} 그 중심에 있었다.`,
          `${ffpLabel} 속에서도 ${formationText} 대형은 흐트러지지 않았다.`,
          `보강할 길이 좁아지자 남은 선수들이 더 뭉쳤다. 믿은 건 ${tacticInfo.flavor}.`,
          `큰 보강 없이 손발을 맞춘 선수들로 ${ffpLabel} 시즌을 넘겼다.`,
          `새 선수를 마음껏 데려올 수 없었다. 대신 ${formationText} 전술을 더 다듬으며 승점을 쌓았다.`,
        ],
        `${seed}:s1:ffp`,
      );
      s2 = finale || coachLine('반환점에서 합류한');
      break;
    }

    case 'classic_modern_harmony': {
      const clsLead =
        classicNames.length >= 2
          ? `${joinPair(classicNames[0], classicNames[1])}`
          : classicNames[0]
            ? `클래식 ${classicNames[0]}`
            : `옛 스타 ${input.classicCount}명`;
      const modernPartner =
        awakenedNames[0] ??
        attackDuo.find((n) => !classicNames.includes(n)) ??
        midfieldAxis.find((n) => !classicNames.includes(n));
      const bridgePhrase = modernPartner
        ? `${josa(classicNames.length >= 2 ? `${classicNames[0]}, ${classicNames[1]}` : clsLead, '와/과')} 현역 ${modernPartner}의 조합`
        : `${clsLead}의 노련함과 현역들의 활동량`;
      s1 = pickVariant(
        [
          `${josa(bridgePhrase, '이/가')} ${formationText} ${tacticInfo.phrase} 안에서 잘 맞아 들어갔다.`,
          `큰 경기에서는 ${josa(clsLead, '이/가')} 중심을 잡았고, 현역 선수들이 그 앞뒤로 뛰었다.`,
          `세대가 다른 선수들이 한 팀에서 뛰었다. ${josa(bridgePhrase, '이/가')} ${formationText} 대형에 활기를 줬다.`,
          `${josa(clsLead, '이/가')} 공을 잡으면 어린 선수들이 먼저 뛰기 시작했다. ${formationText} 대형은 그렇게 움직였다.`,
          `${clsLead}의 발끝과 요즘 축구의 속도를 한 팀에서 볼 수 있었다.`,
          `${josa(clsLead, '이/가')} 현역들과 같은 유니폼을 입고 ${formationText} 대형에 섰다. 그것만으로도 볼 이유가 있는 팀이었다.`,
        ],
        `${seed}:s1:classic`,
      );
      s2 = finale || coachLine('시즌 중반에 온');
      break;
    }

    case 'explosive_firepower': {
      const gfNote =
        typeof input.goalsFor === 'number' ? `리그 ${input.goalsFor}골` : '매 경기 터진 골';
      const fireLead =
        attackDuo.length >= 2
          ? joinPair(attackDuo[0], attackDuo[1])
          : trio.length >= 3
            ? `${trio[0]}·${trio[1]}·${trio[2]}`
            : `${formationText} 대형의 공격진`;
      s1 = pickVariant(
        [
          `${gfNote}. ${josa(fireLead, '을/를')} 앞세워 골로 말한 팀이다.`,
          `${formationText} ${josa(tacticInfo.phrase, '으로/로')} 몰아붙인 결과가 ${gfNote}이었다.`,
          `막는 것보다 더 넣는 쪽을 택했다. 그 앞에 ${josa(fireLead, '이/가')} 있었고, 남은 숫자는 ${gfNote}이었다.`,
          `경기당 2골을 넘게 넣었다. ${formationText} 대형에서 ${josa(tacticInfo.flavor, '이/가')} 골로 이어졌다.`,
          `상대 박스 안에 늘 선수가 많았다. ${josa(fireLead, '이/가')} 그 중심에 있었다.`,
          `이 팀은 골을 넣으러 나갔다. ${josa(fireLead, '은/는')} 상대 골문을 쉼 없이 두드렸다.`,
          `한 골을 내주면 두 골을 넣으러 나갔다. ${fireLead}, 그리고 ${gfNote}.`,
          `앞서고 있어도 물러서지 않았다. ${formationText} 전술은 늘 앞을 향했고, ${josa(gfNote, '이/가')} 남았다.`,
        ],
        `${seed}:s1:firepower`,
      );
      s2 = finale || coachLine('후반기에 온');
      break;
    }

    case 'comeback_grit': {
      s1 = pickVariant(
        [
          `안 풀리던 시기가 있었다. 그래도 ${formationText} 대형으로 다시 이기는 법을 찾았다.`,
          `결과가 안 나올 때도 라커룸은 갈라지지 않았다. ${josa(mgrLead, '으로/로')} 다시 이기기 시작했다.`,
          `힘든 시기를 넘긴 뒤 ${josa(tacticInfo.flavor, '이/가')} 살아났다. 승점도 그때부터 쌓였다.`,
          `지고 있을 때도 끝까지 뛰는 팀이었다. 고비도 그렇게 넘겼다.`,
          `흔들릴 때마다 ${formationText} 대형부터 다시 맞췄다. 답은 거기서 나왔다.`,
        ],
        `${seed}:s1:comeback_grit`,
      );
      s2 = joinSentences(coachLine('시즌 도중 온'), finale);
      break;
    }

    case 'bench_depth_engine': {
      const benchCnt = input.rotationBenchContributors ?? 3;
      s1 = pickVariant(
        [
          `주전만으로 버틴 팀이 아니었다. 교체로 꾸준히 뛴 선수만 ${benchCnt}명이다.`,
          `벤치가 바쁜 시즌이었다. ${benchCnt}명이 교체로 꾸준히 그라운드를 밟으며 ${formationText} ${josa(tacticInfo.phrase, '을/를')} 받쳤다.`,
          `후반에 꺼낼 카드가 있는 팀이었다. 교체로 자주 나온 선수가 ${benchCnt}명이었다.`,
          `열한 명만으로 치른 시즌이 아니었다. ${formationText} 대형에 번갈아 들어간 선수가 ${benchCnt}명 더 있었다.`,
          ...(input.lineupRotated
            ? [`선발 명단은 자주 바뀌었다. 번갈아 뛴 선수들이 긴 시즌을 나눠 졌다.`]
            : []),
        ],
        `${seed}:s1:bench_depth`,
      );
      s2 =
        joinSentences(coachLine('반환점에서 합류한'), finale) ||
        '긴 시즌을 버틴 힘은 벤치에 있었다.';
      break;
    }

    case 'chemistry_machine': {
      s1 = pickVariant(
        [
          ...(input.chemistry >= 85
            ? [
                `케미 ${input.chemistry}. 선수 이름값보다 손발이 더 잘 맞는 팀이었다.`,
                `패스 타이밍까지 맞춰 둔 팀이었다. 케미 ${josa(input.chemistry, '이/가')} 괜히 나온 숫자가 아니었다.`,
              ]
            : []),
          `보지 않고도 패스가 나갔다. ${formationText} ${josa(tacticInfo.phrase, '이/가')} 잘 돌아간 시즌이었다.`,
          `한 명이 잘하는 팀이 아니었다. 열한 명이 함께 움직이며 경기를 끌고 갔다.`,
          `선수 하나하나를 따지면 더 강한 팀도 있었다. 손발은 이 팀이 더 잘 맞았다.`,
          `측면과 중원의 호흡이 좋았다. ${formationText} 대형에서 공이 쉽게 끊기지 않았다.`,
          `한 명이 빠져나가면 다른 한 명이 메웠다. ${formationText} 대형에 빈 곳이 잘 보이지 않았다.`,
          `혼자 하는 축구가 아니었다. ${josa(tacticInfo.flavor, '이/가')} 시즌 내내 이어졌다.`,
        ],
        `${seed}:s1:chem_machine`,
      );
      if (awakenedNames.length > 0 && awkCount >= 2) {
        s2 = joinSentences(`${awakenedNames[0]} 등 ${awkCount}명은 시즌 도중 각성했다.`, finale);
      } else {
        s2 = finale ? joinSentences(coachLine('후반기에 온'), finale) : finale;
      }
      break;
    }

    case 'trophy_dynasty': {
      s1 = pickVariant(
        [
          `시즌이 끝날 때까지 ${formationText} ${josa(tacticInfo.phrase, '을/를')} 풀어낸 상대는 많지 않았다.`,
          `공격도 수비도 약한 곳이 잘 보이지 않았다. ${josa(mgrLead, '이/가')} 그 중심에 있었다.`,
          `큰 경기일수록 침착했다. ${josa(tacticInfo.flavor, '이/가')} 중요한 날에도 그대로 나왔다.`,
          `급하게 구는 법이 없었다. ${formationText} 대형으로 제 축구를 했다.`,
          `이겨야 할 경기를 놓치지 않았다. 그게 트로피로 돌아왔다.`,
          `이기는 법을 아는 팀이었다. ${formationText} 대형이 몸에 붙어 있었다.`,
          `강팀을 만나도 준비한 대로 했다. ${josa(tacticInfo.phrase, '이/가')} 통했다.`,
          `밀리는 날도 승점은 챙겨 돌아왔다. 우승팀은 그런 경기에서 갈렸다.`,
        ],
        `${seed}:s1:dynasty`,
      );
      s2 = joinSentences(coachLine('시즌 도중 온'), finale);
      break;
    }

    case 'tactical_identity': {
      // Pure Team / Manager / Coach / Chemistry / Rotation identity — ZERO player names!
      const rotationNote = hasStrongRotation
        ? '두터운 벤치'
        : input.chemistry >= 88
          ? '잘 맞는 손발'
          : '흐트러지지 않는 간격';
      // A side that finished in the lower half is told by its numbers, not by how well the plan worked
      const isPlainSeason = (input.finalRank ?? 1) > leagueSize * 0.4 && !input.cupWon && !input.uclWon;
      const goalsNote =
        typeof input.goalsFor === 'number' && typeof input.goalsAgainst === 'number'
          ? ` ${input.goalsFor}골을 넣고 ${input.goalsAgainst}골을 내줬다.`
          : '';
      s1 = isPlainSeason
        ? pickVariant(
            [
              `${formationText} ${josa(tacticInfo.phrase, '으로/로')} 한 시즌을 치렀다.${goalsNote}`,
              `${josa(mgrLead, '을/를')} 들고 나온 시즌이었다.${goalsNote}`,
              `주로 ${josa(formationText, '으로/로')} 나섰다.${goalsNote}`,
            ],
            `${seed}:s1:plain`,
          )
        : pickVariant(
            [
              `스타 한 명에게 기대지 않았다. ${josa(mgrLead, '와/과')} ${formationText} ${josa(tacticInfo.phrase, '으로/로')} 시즌을 치렀다.`,
              `${josa(rotationNote, '이/가')} 이 팀의 힘이었다. ${formationText} 대형에서 ${josa(tacticInfo.flavor, '이/가')} 꾸준히 나왔다.`,
              `개인기보다 약속된 움직임이 먼저 보였다. ${josa(mgrLead, '이/가')} ${formationText} 대형에 그대로 드러났다.`,
              `${josa(rotationNote, '이/가')} 시즌 내내 팀을 지탱했다. ${formationText} ${tacticInfo.phrase}도 흔들리지 않았다.`,
              coachName
                ? `${mgrLead}에 ${josa(coachName, '이/가')} 힘을 보탰다. ${formationText} ${josa(tacticInfo.phrase, '이/가')} 더 날카로워졌다.`
                : `${traitInfo ? traitInfo.vibe : '제 색깔이 분명한'} 팀이었다. ${josa(rotationNote, '이/가')} ${formationText} ${josa(tacticInfo.phrase, '을/를')} 받쳐 줬다.`,
              `공을 잡은 선수보다 나머지 열 명의 움직임이 좋았다. ${josa(tacticInfo.flavor, '이/가')} 거기서 나왔다.`,
              `전술판에 그린 대로 움직인 팀이었다. ${josa(rotationNote, '이/가')} 그 바탕이었다.`,
              `상대에 맞춰 준비했고, ${formationText} 대형의 간격을 지켰다. 준비한 만큼 뛰는 팀이었다.`,
              `선수마다 잘하는 것이 달랐다. ${josa(mgrLead, '이/가')} 그걸 한 팀으로 묶었다.`,
            ],
            `${seed}:s1:tactical`,
          );
      if (coachName && !s1.includes(coach!.name)) {
        s2 = joinSentences(coachLine('시즌 도중 온'), finale);
      } else {
        s2 =
          finale ||
          (hasStrongRotation
            ? `교체로 꾸준히 뛴 선수도 ${input.rotationBenchContributors}명이었다.`
            : '');
      }
      break;
    }

    case 'spine_duo_trio': {
      const subPool: string[] = [];
      if (attackDuo.length >= 2) {
        const duo = joinPair(attackDuo[0], attackDuo[1]);
        subPool.push(
          `공격은 ${josa(duo, '이/가')} 책임졌다. 골과 도움을 더하면 앞선에서 이 둘이 가장 많았다.`,
          `${duo}. 한 명이 끌고 나가면 다른 한 명이 넣었다.`,
          `${josa(duo, '은/는')} 한 명만 막아서는 안 되는 조합이었다.`,
          `${josa(duo, '은/는')} 서로 빈자리를 열어 줬다. 상대 수비는 누구를 따라갈지 자주 헷갈렸다.`,
        );
      }
      if (midfieldAxis.length >= 2) {
        const mids = joinPair(midfieldAxis[0], midfieldAxis[1]);
        subPool.push(
          `${josa(mids, '이/가')} 중원에서 경기 속도를 정했다. ${formationText} ${josa(tacticInfo.phrase, '은/는')} 그 위에서 돌아갔다.`,
          `허리에는 ${josa(mids, '이/가')} 있었다. 둘이 버텨 주니 ${josa(mgrLead, '이/가')} 살아났다.`,
          `뺏은 공은 대개 ${josa(mids, '을/를')} 거쳤다. 공격의 방향은 거기서 정해졌다.`,
          `중원 싸움에서 ${josa(mids, '은/는')} 좀처럼 밀리지 않았다.`,
        );
      }
      if (defenseLine.length >= 2 && (gaPerGame === null || gaPerGame <= 1.3)) {
        const backs = joinPair(defenseLine[0], defenseLine[1]);
        subPool.push(
          `${josa(backs, '이/가')} 뒤를 지켜 준 덕에 ${formationText} ${josa(tacticInfo.phrase, '을/를')} 마음 놓고 밀어붙였다.`,
          `뒷문은 ${backs} 몫이었다. 앞에 선 선수들은 걱정 없이 올라갔다.`,
          `위험한 공은 ${josa(backs, '이/가')} 먼저 처리했다. 승점은 거기서 나왔다.`,
        );
      }
      if (trio.length >= 3) {
        subPool.push(
          `${trio[0]}·${trio[1]}·${josa(trio[2], '이/가')} 팀의 뼈대였다. 나머지는 그 셋에 맞춰 움직였다.`,
          `명단을 쓸 때 ${trio[0]}, ${trio[1]}, ${trio[2]}부터 적었다. 셋이 빠진 ${formationText} 대형은 떠올리기 어려웠다.`,
          `${trio[0]}·${trio[1]}·${trio[2]}. 경기가 어려워질수록 이 셋이 먼저 보였다.`,
        );
      }
      s1 = pickVariant(
        subPool.length > 0
          ? subPool
          : [`${josa(mgrLead, '을/를')} 앞세워 ${formationText} ${josa(tacticInfo.phrase, '으로/로')} 한 시즌을 치렀다.`],
        `${seed}:s1:spine`,
      );
      if (awkCount > 0 && awakenedNames[0]) {
        s2 = joinSentences(`시즌 도중에는 ${josa(awakenedNames[0], '이/가')} 각성했다.`, finale);
      } else {
        s2 = finale ? joinSentences(coachLine('시즌 중반에 온'), finale) : finale;
      }
      break;
    }

    case 'balanced_ace':
    default: {
      const leadAce = aceName ?? '에이스';
      s1 = pickVariant(
        [
          `${formationText} ${josa(tacticInfo.phrase, '은/는')} ${josa(leadAce, '을/를')} 중심으로 돌아갔다. 상대도 알았지만 막지는 못했다.`,
          `${formationText} 대형에서 한 시즌 내내 가장 꾸준했던 선수는 ${endWas(leadAce)}.`,
          `경기가 막히면 다들 ${josa(leadAce, '을/를')} 봤다. 늘 답이 나온 건 아니지만 자주 나왔다.`,
          `경기가 안 풀리면 ${josa(leadAce, '이/가')} 먼저 움직였다. 나머지 열 명이 그 뒤를 따랐다.`,
          `${leadAce}의 꾸준함에 ${josa(tacticInfo.phrase, '이/가')} 더해졌다. 그 힘으로 한 시즌을 버텼다.`,
          `중요한 날일수록 ${leadAce}의 이름이 많이 불렸다. ${formationText} 대형의 핵심이었다.`,
          `공격이든 수비든 ${josa(leadAce, '이/가')} 있으면 안심이 됐다.`,
        ],
        `${seed}:s1:ace`,
      );
      s2 = joinSentences(coachLine('후반기에 온'), finale);
      break;
    }
  }

  // v11.3: Earlier-season awakeners woven in as established franchise stars
  let franchiseSentence = '';
  const franchiseShown = franchiseNames.filter((n) => !s1.includes(n) && !s2.includes(n)).slice(0, 2);
  if (franchiseShown.length > 0) {
    const label = buildFranchiseStarLabel(franchiseShown);
    if (s2 && finale && s2 === finale) {
      s2 = pickVariant(
        [
          `${josa(label, '은/는')} 올해도 팀의 얼굴이었다. ${finale}`,
          `앞선 시즌 껍질을 깬 ${josa(label, '은/는')} 이제 팀을 이끄는 쪽이었다. ${finale}`,
          `프랜차이즈 스타가 된 ${josa(label, '은/는')} 올해도 중요한 자리를 지켰다. ${finale}`,
          `상대는 이제 ${label}부터 막으러 나왔다. 팀의 기둥이라는 걸 다들 알았다. ${finale}`,
        ],
        `${seed}:franchise:merge`,
      );
    } else {
      franchiseSentence = pickVariant(
        [
          `${josa(label, '은/는')} 올 시즌에도 이 팀의 얼굴이었다.`,
          `앞선 시즌 잠재력을 터뜨린 ${josa(label, '은/는')} 이제 팀의 기둥이다.`,
          `${josa(label, '은/는')} 더는 유망주가 아니었다. 상대가 먼저 막으러 오는 팀의 얼굴이었다.`,
          `프랜차이즈 스타가 된 ${josa(label, '은/는')} 올해도 중요한 자리를 지켰다.`,
        ],
        `${seed}:franchise:solo`,
      );
    }
  }

  const lead = buildSeasonLeadSentence(
    input.clubName,
    input.seasonNumber,
    Boolean(input.isTitleDefense),
    seed,
  );
  return [lead, s1, franchiseSentence, s2].filter(Boolean).join(' ');
}

// =============================================================================
// Chronological Documentary Storytelling Helpers (Task 3)
// =============================================================================

function formatGoalScorerList(match: MatchResult, teamId: string): string[] {
  const events = getAllMatchEvents(match).filter(
    (ev) => ev.type === 'goal' && ev.teamId === teamId && ev.scorerName,
  );
  // "르죈 (자책골) 9'" inside a scorer list reads as our own man; the list says whose mistake it was
  return events.map((ev) => `${ev.isOwnGoal ? '상대 자책골' : ev.scorerName} ${ev.minute}'`);
}

/**
 * v12.88 "고든 50', 고든 55'" reads as one man twice: a scorer's goals sit together ("고든 50' 55'"), and a
 * list cut to `maxPlayers` scorers says what it left out ("… 외 2골") instead of dropping goals silently.
 */
export function groupScorerEntries(entries: readonly string[], maxPlayers = Infinity): string[] {
  const order: string[] = [];
  const minutesByName = new Map<string, string[]>();
  for (const entry of entries) {
    const m = /^(.*\S)\s+(\d+(?:\+\d+)?')$/.exec(entry.trim());
    const name = m ? m[1] : entry.trim();
    const minute = m ? m[2] : '';
    if (!minutesByName.has(name)) {
      minutesByName.set(name, []);
      order.push(name);
    }
    if (minute) minutesByName.get(name)!.push(minute);
  }
  const grouped = order.map((name) => {
    const mins = minutesByName.get(name) ?? [];
    return mins.length > 0 ? `${name} ${mins.join(' ')}` : name;
  });
  if (grouped.length <= maxPlayers) return grouped;
  const kept = grouped.slice(0, maxPlayers);
  const left = order
    .slice(maxPlayers)
    .reduce((n, name) => n + Math.max(1, minutesByName.get(name)?.length ?? 0), 0);
  kept[kept.length - 1] = `${kept[kept.length - 1]} 외 ${left}골`;
  return kept;
}

function getMatchOutcomeForUser(
  match: MatchResult,
  userClubId: string,
  clubsById: Record<string, Club>,
  userClubName: string,
) {
  const isHome = match.homeTeamId === userClubId;
  const ug = isHome ? match.homeGoals : match.awayGoals;
  const og = isHome ? match.awayGoals : match.homeGoals;
  const htU = isHome ? match.halftimeHomeGoals : match.halftimeAwayGoals;
  const htO = isHome ? match.halftimeAwayGoals : match.halftimeHomeGoals;
  const oppId = isHome ? match.awayTeamId : match.homeTeamId;
  const oppClub = clubsById[oppId];
  const oppName = getTeamDisplayName(oppId, clubsById, userClubName);
  const oppOvr = oppClub ? (oppClub.att + oppClub.mid + oppClub.def) / 3 : 78;
  const wonOnPk =
    match.extraTime?.penalties?.winnerTeamId === userClubId;
  const lostOnPk =
    Boolean(match.extraTime?.penalties) &&
    match.extraTime?.penalties?.winnerTeamId !== userClubId;
  const outcome: 'W' | 'D' | 'L' =
    ug > og || wonOnPk ? 'W' : ug < og || lostOnPk ? 'L' : 'D';
  return {
    isHome,
    ug,
    og,
    htU,
    htO,
    oppId,
    oppName,
    oppOvr,
    outcome,
    wonOnPk,
    lostOnPk,
  };
}

function computeRankAtRound(
  fixtures: Fixture[],
  userClubId: string,
  targetRound: number,
): { rank: number; points: number } | null {
  if (fixtures.length === 0) return null;
  const pts = new Map<string, number>();
  const gd = new Map<string, number>();
  let anyPlayed = false;
  for (const f of fixtures) {
    const r = getFixtureScore(f);
    if (!r || f.round > targetRound) continue;
    anyPlayed = true;
    const hp = r.homeGoals > r.awayGoals ? 3 : r.homeGoals === r.awayGoals ? 1 : 0;
    const ap = r.awayGoals > r.homeGoals ? 3 : r.awayGoals === r.homeGoals ? 1 : 0;
    pts.set(f.homeTeamId, (pts.get(f.homeTeamId) ?? 0) + hp);
    pts.set(f.awayTeamId, (pts.get(f.awayTeamId) ?? 0) + ap);
    gd.set(f.homeTeamId, (gd.get(f.homeTeamId) ?? 0) + (r.homeGoals - r.awayGoals));
    gd.set(f.awayTeamId, (gd.get(f.awayTeamId) ?? 0) + (r.awayGoals - r.homeGoals));
  }
  if (!anyPlayed || !pts.has(userClubId)) return null;
  const sorted = [...pts.keys()].sort(
    (a, b) =>
      (pts.get(b) ?? 0) - (pts.get(a) ?? 0) ||
      (gd.get(b) ?? 0) - (gd.get(a) ?? 0),
  );
  const rank = sorted.indexOf(userClubId) + 1;
  return rank > 0 ? { rank, points: pts.get(userClubId) ?? 0 } : null;
}

function findTitleClinchingMatch(params: {
  fixtures: Fixture[];
  standings: StandingRow[];
  userClubId: string;
  totalRounds: number;
  clubsById: Record<string, Club>;
  /** user's league matches: a reloaded season keeps the full result only here */
  userMatches: MatchResult[];
}): {
  round: number;
  match: MatchResult;
  opponentName: string;
  userGoals: number;
  oppGoals: number;
  isFinalDay: boolean;
} | null {
  const { fixtures, standings, userClubId, totalRounds, clubsById, userMatches } = params;
  const userRank = standings.findIndex((r) => r.teamId === userClubId) + 1;
  if (userRank !== 1 || fixtures.length === 0) return null;

  const byRound = new Map<number, Fixture[]>();
  for (const f of fixtures) {
    if (!getFixtureScore(f)) continue;
    const list = byRound.get(f.round) ?? [];
    list.push(f);
    byRound.set(f.round, list);
  }
  const rounds = [...byRound.keys()].sort((a, b) => a - b);
  const pts = new Map<string, number>();

  for (const r of rounds) {
    const rFixtures = byRound.get(r) ?? [];
    let userMatch: MatchResult | null = null;
    for (const f of rFixtures) {
      const res = getFixtureScore(f)!;
      const hp =
        res.homeGoals > res.awayGoals ? 3 : res.homeGoals === res.awayGoals ? 1 : 0;
      const ap =
        res.awayGoals > res.homeGoals ? 3 : res.awayGoals === res.homeGoals ? 1 : 0;
      pts.set(f.homeTeamId, (pts.get(f.homeTeamId) ?? 0) + hp);
      pts.set(f.awayTeamId, (pts.get(f.awayTeamId) ?? 0) + ap);
      if (f.homeTeamId === userClubId || f.awayTeamId === userClubId) {
        userMatch = f.result ?? userMatches.find((m) => m.round === f.round) ?? null;
      }
    }
    const userPts = pts.get(userClubId) ?? 0;
    let bestOther = 0;
    for (const [tid, p] of pts.entries()) {
      if (tid !== userClubId && p > bestOther) bestOther = p;
    }
    const remaining = Math.max(0, totalRounds - r);
    const clinchedEarly = userPts > bestOther + remaining * 3;
    const isFinalDay = r === totalRounds;
    if ((clinchedEarly || isFinalDay) && userMatch) {
      const isHome = userMatch.homeTeamId === userClubId;
      const oppId = isHome ? userMatch.awayTeamId : userMatch.homeTeamId;
      return {
        round: r,
        match: userMatch,
        opponentName: clubsById[oppId]?.name ?? '상대 구단',
        userGoals: isHome ? userMatch.homeGoals : userMatch.awayGoals,
        oppGoals: isHome ? userMatch.awayGoals : userMatch.homeGoals,
        isFinalDay,
      };
    }
  }
  return null;
}

/** What separated two clubs that finished level on points (same order as `sortStandings`). */
function levelPointsTiebreak(a: StandingRow, b: StandingRow): string {
  return a.goalDifference !== b.goalDifference ? '골 득실' : '다득점';
}

interface CrisisAftermathContext {
  /** clause frames already told in this story, so two chapters never close on the same line */
  usedClauses: Set<string>;
  sortedLeagueMatches: MatchResult[];
  userClubId: string;
  clubsById: Record<string, Club>;
  userClubName: string;
  halfRound: number;
  hiredCoachName: string | null;
  tradeHistory: TradeHistoryRecord[];
  awakenedPlayers: Player[];
  tacticalHistory: TacticalAdaptationState['history'];
  finalRank: number;
}

/**
 * Inspects what happened right after a crisis/slump at `crisisEndRound` to weave genuine
 * cause-and-effect ("위기 -> 전술 변주·영입·코치·각성으로 반등" OR "끝내 넘지 못한 벽").
 */
function buildCrisisFollowUpClause(
  crisisEndRound: number,
  ctx: CrisisAftermathContext,
  seed: string,
): { hasRebound: boolean; clause: string } {
  const afterMatches = ctx.sortedLeagueMatches
    .filter((m) => m.round > crisisEndRound)
    .slice(0, 6);
  let wins = 0;
  let losses = 0;
  for (const m of afterMatches) {
    const o = getMatchOutcomeForUser(m, ctx.userClubId, ctx.clubsById, ctx.userClubName);
    if (o.outcome === 'W') wins += 1;
    else if (o.outcome === 'L') losses += 1;
  }

  // Detect real catalysts right around the crisis window
  // Only something that happened as the crisis ended may be named next to the turn-around
  const isAroundCrisisEnd = (round: number) =>
    round >= crisisEndRound - 1 && round <= crisisEndRound + 2;
  const nearbyTrade = ctx.tradeHistory.find((tr) => isAroundCrisisEnd(tr.round));
  const nearbyAwakening = ctx.awakenedPlayers.find(
    (p) =>
      p.awakening &&
      p.awakening.competition === 'league' &&
      isAroundCrisisEnd(p.awakening.round),
  );
  const nearbyCoach = ctx.hiredCoachName && isAroundCrisisEnd(ctx.halfRound);

  // Detect tactical/formation variation right after crisis
  let variedTacticsAfter = false;
  if (ctx.tacticalHistory.length >= 2) {
    const atCrisis = [...ctx.tacticalHistory]
      .reverse()
      .find((h) => h.competition === 'league' && h.round <= crisisEndRound);
    const afterEntry = ctx.tacticalHistory.find(
      (h) =>
        h.competition === 'league' &&
        h.round > crisisEndRound &&
        h.round <= crisisEndRound + 2 &&
        atCrisis &&
        (h.formation !== atCrisis.formation || h.tactic !== atCrisis.tactic),
    );
    variedTacticsAfter = Boolean(afterEntry);
  }

  const catalysts: string[] = [];
  if (nearbyAwakening) {
    catalysts.push(`${formatPlayerRecordName(nearbyAwakening)}의 각성`);
  }
  if (nearbyTrade && nearbyTrade.receivedPlayers.length > 0) {
    catalysts.push(`${nearbyTrade.receivedPlayers[0].name} 영입`);
  }
  if (nearbyCoach && ctx.hiredCoachName) {
    catalysts.push(`${ctx.hiredCoachName} 수석코치 합류`);
  }
  if (variedTacticsAfter) {
    catalysts.push('전술 변경');
  }

  const isRebound =
    (afterMatches.length >= 3 && wins >= Math.ceil(afterMatches.length * 0.6)) ||
    (afterMatches.length >= 2 && wins >= 2 && losses === 0);

  if (isRebound) {
    const catalystNote = catalysts.length > 0 ? ` ${catalysts[0]}도 그 무렵이었다.` : '';
    // Two wins in six without a defeat is a team that stopped losing, not one that turned the season round
    const mostlyDraws = wins < Math.ceil(afterMatches.length * 0.6);
    const unbeaten = `${wins}승 ${afterMatches.length - wins}무`;
    const clause = pickUnusedVariant(
      mostlyDraws
        ? [
            `그래도 다음 ${afterMatches.length}경기에서는 지지 않았다(${unbeaten}).${catalystNote}`,
            `이후 ${afterMatches.length}경기는 ${unbeaten}, 더 지지는 않았다.${catalystNote}`,
            `다음 ${afterMatches.length}경기를 ${josa(unbeaten, '으로/로')} 버텼다.${catalystNote}`,
          ]
        : [
            wins === afterMatches.length
              ? `그러나 다음 ${wins}경기를 모두 이기며 흐름을 되돌렸다.${catalystNote}`
              : `그러나 다음 ${afterMatches.length}경기에서 ${wins}승을 거두며 흐름을 되돌렸다.${catalystNote}`,
            wins === afterMatches.length
              ? `그래도 팀은 버텼다. 이후 ${wins}경기를 모두 이겼다.${catalystNote}`
              : `그래도 팀은 버텼다. 이후 ${afterMatches.length}경기에서 ${wins}번 이겼다.${catalystNote}`,
            wins === afterMatches.length
              ? `팀은 다시 섰고, 다음 ${wins}경기를 모두 잡았다.${catalystNote}`
              : `팀은 다시 섰고, 다음 ${afterMatches.length}경기 중 ${wins}경기를 잡았다.${catalystNote}`,
          ],
      `${seed}:rebound`,
      ctx.usedClauses,
      'rebound',
    );
    return { hasRebound: true, clause };
  }

  if (afterMatches.length >= 3 && wins <= 1) {
    const clause = pickUnusedVariant(
      [
        wins === 0
          ? `다음 ${afterMatches.length}경기에서도 이기지 못했다.`
          : `이후 ${afterMatches.length}경기에서 ${wins}승에 그쳤다.`,
        wins === 0
          ? `이후 ${afterMatches.length}경기도 승리 없이 지나갔다.`
          : `다음 ${afterMatches.length}경기에서 이긴 경기는 한 번뿐이었다.`,
      ],
      `${seed}:wall`,
      ctx.usedClauses,
      'wall',
    );
    return { hasRebound: false, clause };
  }

  // Without a turn-around only something that had already happened may be named: a man who awakened two
  // rounds later is not part of this chapter
  const alreadyHappened =
    nearbyAwakening?.awakening && nearbyAwakening.awakening.round <= crisisEndRound
      ? `${formatPlayerRecordName(nearbyAwakening)}의 각성`
      : nearbyTrade && nearbyTrade.receivedPlayers.length > 0 && nearbyTrade.round <= crisisEndRound
        ? `${nearbyTrade.receivedPlayers[0].name} 영입`
        : nearbyCoach && ctx.hiredCoachName && ctx.halfRound <= crisisEndRound
          ? `${ctx.hiredCoachName} 수석코치 합류`
          : null;
  if (alreadyHappened) {
    return {
      hasRebound: false,
      clause: `${josa(alreadyHappened, '이/가')} 있었지만 분위기가 하루아침에 바뀌지는 않았다.`,
    };
  }

  return {
    hasRebound: false,
    clause:
      ctx.finalRank <= 3
        ? `그래도 시즌이 끝났을 때 순위표에서는 ${ctx.finalRank}위였다.`
        : afterMatches.length === 0
          ? '만회할 경기는 남아 있지 않았다.'
          : pickUnusedVariant(
              afterCrisisLines(wins, afterMatches.length - wins - losses, losses),
              `${seed}:after`,
              ctx.usedClauses,
              'after',
            ),
  };
}

/** What came after a bad run, said the way a person would: no "1경기에서는 1승 0무 0패". */
export function afterCrisisLines(wins: number, draws: number, losses: number): string[] {
  const played = wins + draws + losses;
  if (played === 1) {
    const result = wins > 0 ? '이겼다' : draws > 0 ? '비겼다' : '졌다';
    return [`다음 경기는 ${result}.`, `이어진 경기는 ${result}.`];
  }
  const record = [
    ...(wins > 0 ? [`${wins}승`] : []),
    ...(draws > 0 ? [`${draws}무`] : []),
    ...(losses > 0 ? [`${losses}패`] : []),
  ].join(' ');
  if (wins === played) return [`다음 ${played}경기는 모두 이겼다.`, `이어진 ${played}경기를 모두 이겼다.`];
  if (draws === played || losses === played) {
    const result = losses === played ? '졌다' : '비겼다';
    return [
      `다음 ${played}경기는 모두 ${result}.`,
      `이어진 ${played}경기도 모두 ${result}.`,
    ];
  }
  return [
    `이후 ${played}경기에서는 ${record}였다.`,
    wins > 0 && losses > 0 && played > 2
      ? `다음 ${played}경기도 ${record}로 들쭉날쭉했다.`
      : `다음 ${played}경기 성적은 ${record}였다.`,
  ];
}

export interface SoloSeasonStoryInput {
  userClubName: string;
  managerName: string;
  managerTraitId: ManagerTraitId | null;
  managerRating: number;
  staffCoachId?: StaffCoachId | null;
  formation: FormationId;
  tactic: TacticId;
  leagueName: string;
  clubs: Club[];
  standings: StandingRow[];
  fixtures: Fixture[];
  totalRounds: number;
  userMatchHistory: MatchResult[];
  userCupMatchHistory: MatchResult[];
  userUclMatchHistory: MatchResult[];
  cup: DomesticCupState | null;
  ucl: UclTournamentState | null;
  starters: (Player | null)[];
  bench: (Player | null)[];
  combinedStatsMap: Record<string, PlayerSeasonStats>;
  baseAvgOvr: number;
  effectiveOvr: number;
  chemistry: number;
  ffpTier?: 0 | 1 | 2;
  userClubId?: string;
  // v9.7 Optional season telemetry for richer intro & adversity storytelling
  tacticalAdaptation?: TacticalAdaptationState | null;
  tradeHistory?: TradeHistoryRecord[];
  storyCrisisLog?: SeasonStoryCrisisLog | null;
  managerSynergyCount?: number;
  // v11.3 Dynasty-aware storytelling (all optional)
  /**
   * Dynasty season number (1..3). Splits squad awakenings by `awakening.awakenedSeasonNumber`:
   * only this season's awakeners get awakening chapters / "N인 각성"; earlier-season awakeners
   * are narrated as established franchise stars. Also switches the column voice per season.
   * Omitted = legacy single-season behaviour (every `p.awakening` counts as this season).
   */
  seasonNumber?: StorySeasonNumber;
  /** True when the club started this season as the defending league champion (`season.defendingChampionLeague`). */
  isTitleDefense?: boolean;
  /** Place forecast on opening day (the kickoff briefing's number). Missing in old saves: estimated from OVR. */
  openingExpectedRank?: number;
  /** League round the head coach was hired after; 0 = in the summer, before opening day. */
  coachHiredRound?: number;
  /**
   * Player IDs who joined before this season (offseason / summer window signings). Combined with
   * `tradeHistory` received players to narrate newcomer impact or adaptation struggles.
   */
  newSigningPlayerIds?: string[];
}

/**
 * v11.3: True when the awakening happened in THIS dynasty season.
 * Legacy records without `awakenedSeasonNumber` count as this season only for season 1 / no season.
 */
function isThisSeasonAwakening(p: Player, seasonNumber: StorySeasonNumber | undefined): boolean {
  if (!p.awakening) return false;
  const awkSeason = p.awakening.awakenedSeasonNumber;
  if (awkSeason === undefined) return !seasonNumber || seasonNumber === 1;
  return !seasonNumber ? true : awkSeason === seasonNumber;
}

/** v11.3: True when the awakening happened in an EARLIER dynasty season (franchise star). */
function isEarlierSeasonAwakening(p: Player, seasonNumber: StorySeasonNumber | undefined): boolean {
  if (!p.awakening || !seasonNumber || seasonNumber === 1) return false;
  const awkSeason = p.awakening.awakenedSeasonNumber;
  return awkSeason === undefined || awkSeason < seasonNumber;
}

/** v12.91.0: where he stood most often this season, not what his card says he is. */
function mostPlayedPosition(s: Pick<PlayerSeasonStats, 'positionCounts'>): SubPosition | null {
  let best: SubPosition | null = null;
  let bestCount = 0;
  for (const [pos, count] of Object.entries(s.positionCounts ?? {})) {
    if ((count ?? 0) > bestCount) {
      bestCount = count ?? 0;
      best = pos as SubPosition;
    }
  }
  return best;
}

const CENTRAL_MIDFIELD: ReadonlySet<SubPosition> = new Set(['CDM', 'CM', 'CAM']);
const BACK_LINE: ReadonlySet<SubPosition> = new Set(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB']);

/** A midfielder by trade who spent the season on the wing did not set the pace in the middle. */
function playedInMidfield(s: Pick<PlayerSeasonStats, 'position' | 'positionCounts'>): boolean {
  const pos = mostPlayedPosition(s);
  return pos ? CENTRAL_MIDFIELD.has(pos) : s.position === 'MF';
}

function playedAtTheBack(s: Pick<PlayerSeasonStats, 'position' | 'positionCounts'>): boolean {
  const pos = mostPlayedPosition(s);
  return pos ? BACK_LINE.has(pos) : s.position === 'DF' || s.position === 'GK';
}

interface ChronologicalBeat {
  order: number;
  priority: number; // Higher priority beats survive curation cap
  highlight: TeamStoryHighlight;
}

/**
 * Generates an expressive, multi-focus team intro AND a documentary retrospective
 * season chronicle weaving both highs (wins, awakenings, comebacks, titles) and lows
 * (slumps, heavy losses, injuries, tactical counters, rank dips, cup/UCL exits) into
 * a cohesive chronological arc.
 */
export function generateSoloSeasonTeamStory(
  input: SoloSeasonStoryInput,
): TeamSeasonStory {
  const userClubId = input.userClubId ?? USER_CLUB_ID;
  const filledStarters = input.starters.filter((p): p is Player => p !== null);
  const squad = [...input.starters, ...input.bench].filter(Boolean) as Player[];
  const seasonNumber = input.seasonNumber;
  const isTitleDefense = Boolean(input.isTitleDefense) && seasonNumber !== 1;
  // v11.3: Only THIS season's awakeners feed awakening chapters, awakening_corps and the
  // "N인 각성" epilogue. Earlier-season awakeners are franchise stars (see franchise beat).
  const franchiseAwakenedPlayers = squad.filter((p) =>
    isEarlierSeasonAwakening(p, seasonNumber),
  );
  const awakenedPlayers = squad
    .filter((p) => isThisSeasonAwakening(p, seasonNumber))
    .sort(
      (a, b) =>
        (a.awakening?.round ?? 20) - (b.awakening?.round ?? 20) ||
        (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0),
    );
  const classicPlayers = squad.filter((p) => p.isLegend);

  const clubsById: Record<string, Club> = {};
  for (const c of input.clubs) clubsById[c.id] = c;
  if (input.ucl) {
    for (const c of input.ucl.clubs) {
      if (!clubsById[c.id]) clubsById[c.id] = c;
    }
  }

  const finalRank =
    input.standings.findIndex((r) => r.teamId === userClubId) + 1;
  const userRow = input.standings.find((r) => r.teamId === userClubId);

  const aiOvrs = input.clubs
    .filter((c) => c.id !== userClubId)
    .map((c) => (c.att + c.mid + c.def) / 3);
  const expectedRank =
    input.openingExpectedRank ??
    (aiOvrs.length > 0
      ? aiOvrs.filter((v) => v > input.baseAvgOvr + 0.1).length + 1
      : undefined);

  const clubOnlyStatsMap = projectStatsMapForClub(
    input.combinedStatsMap,
    userClubId,
  );
  const userStats = Object.values(clubOnlyStatsMap).filter(
    (s) => s.appearances >= 3,
  );
  const seasonMatchCount =
    input.userMatchHistory.length +
    input.userCupMatchHistory.length +
    input.userUclMatchHistory.length;
  /** Players who were there for at least half of the season: only they may be told as a backbone. */
  const regularRows = userStats.filter((s) => s.appearances >= seasonMatchCount * 0.5);
  const backboneStats = regularRows.length >= 3 ? regularRows : userStats;
  const sortedByGA = [...userStats].sort(
    (a, b) =>
      b.goals + b.assists - (a.goals + a.assists) || b.avgRating - a.avgRating,
  );
  const aceStat = selectSeasonTeamAce(userStats) ?? sortedByGA[0];
  const attackDuoNames = sortedByGA
    .filter((s) => s.position === 'FW' || s.position === 'MF')
    .filter((s) => s.goals + s.assists >= 8)
    .slice(0, 2)
    .map((s) => s.playerName);
  const midfieldAxisNames = [...backboneStats]
    .filter(playedInMidfield)
    .sort((a, b) => b.avgRating - a.avgRating || b.appearances - a.appearances)
    .slice(0, 2)
    .map((s) => s.playerName);
  const defSorted = [...backboneStats]
    .filter(playedAtTheBack)
    .sort((a, b) => b.avgRating - a.avgRating || b.cleanSheets - a.cleanSheets);
  const defAnchorStat = defSorted[0];
  const defAnchorFallback = squad
    .filter((p) => p.position === 'DF' || p.position === 'GK')
    .sort((a, b) => b.ovr - a.ovr)[0];
  const defenseLineNames = defSorted.slice(0, 2).map((s) => s.playerName);
  const trioNames = [...backboneStats]
    .sort((a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists))
    .slice(0, 3)
    .map((s) => s.playerName);
  const regularSubCount = Math.max(4, Math.round(seasonMatchCount * 0.2));
  const rotationBenchContributors = userStats.filter(
    (s) =>
      s.subAppearances >= regularSubCount ||
      (s.appearances >= Math.max(10, regularSubCount) && s.starts < s.appearances * 0.6),
  ).length;
  // The line-up kept changing only when hardly anyone started nearly every match
  const lineupRotated =
    userStats.length > 0 &&
    userStats.filter((s) => s.starts >= seasonMatchCount * 0.85).length <= 5;
  const computedManagerSynergyCount =
    input.managerSynergyCount ??
    (input.managerTraitId
      ? filledStarters.filter(
          (p) => evaluateManagerPlayerSynergy(p, input.managerTraitId).isMatch,
        ).length
      : 0);

  const cupWon = input.cup?.championTeamId === userClubId;
  const uclWon = input.ucl?.championTeamId === userClubId;
  const isTreble = finalRank === 1 && cupWon && uclWon;

  const storySeed =
    `${input.userClubName}|${input.formation}|${input.tactic}|${finalRank}|${userRow?.points ?? 0}|${input.userMatchHistory.length}` +
    (seasonNumber ? `|S${seasonNumber}${isTitleDefense ? 'D' : ''}` : '');

  const beats: ChronologicalBeat[] = [];
  const usedMatchIds = new Set<string>();
  const usedClauses = new Set<string>();
  const halfRound = Math.max(10, Math.round(input.totalRounds / 2));
  const cupRounds = input.cup?.triggerRounds;
  type SeasonMoment = { competition?: 'league' | 'cup' | 'ucl'; round: number };
  /** Where a moment sits on the season calendar: cup ties after their league round, the UCL after the league. */
  const calendarOrder = (m: SeasonMoment): number =>
    m.competition === 'ucl'
      ? input.totalRounds + 1 + Math.min(16, m.round) * 0.5
      : m.competition === 'cup'
        ? cupLeagueRoundOf(m.round, cupRounds) + 0.6
        : m.round;
  /** '12R' · '코파 이탈리아 8강' · 'UCL 16강' (`cupName` may carry the round already for matches). */
  const momentLabel = (m: SeasonMoment): string => {
    if (m.competition === 'cup') {
      return `${input.cup?.meta.koreanName ?? '컵대회'} ${cupStageNameAt(m.round, cupRounds)}`;
    }
    // Round 16 is both the second semi-final leg and the final, so it is told as the last stretch
    if (m.competition === 'ucl') return m.round >= 16 ? 'UCL 토너먼트' : `UCL ${uclStageNameAt(m.round)}`;
    return `${m.round}R`;
  };
  /** A league match is always told by its round alone, however it was played (some records carry the league name). */
  const matchLabel = (m: MatchResult): string =>
    (m.competition ?? 'league') === 'league' ? `${m.round}R` : currentStageLabel(m.competitionLabel ?? momentLabel(m));
  const sortedLeagueMatches = [...input.userMatchHistory].sort(
    (a, b) => a.round - b.round,
  );
  const seasonCoach = input.staffCoachId ? STAFF_COACHES[input.staffCoachId] : null;
  /**
   * Did the coach arrive during this season? The first season has no summer hiring; later ones say so in the
   * record, and a save without the record is not told as a mid-season arrival.
   */
  const coachJoinedMidSeason =
    input.coachHiredRound !== undefined
      ? input.coachHiredRound > 0
      : !seasonNumber || seasonNumber === 1;
  const hiredCoach = coachJoinedMidSeason ? seasonCoach : null;
  const tacticalHistory = input.tacticalAdaptation?.history ?? [];
  const tradeHistory = input.tradeHistory ?? [];

  const aftermathCtx: CrisisAftermathContext = {
    usedClauses,
    sortedLeagueMatches,
    userClubId,
    clubsById,
    userClubName: input.userClubName,
    halfRound,
    hiredCoachName: hiredCoach?.name ?? null,
    tradeHistory,
    awakenedPlayers,
    tacticalHistory,
    finalRank: finalRank > 0 ? finalRank : 10,
  };

  const clinch = findTitleClinchingMatch({
    fixtures: input.fixtures,
    standings: input.standings,
    userClubId,
    totalRounds: input.totalRounds,
    clubsById,
    userMatches: input.userMatchHistory,
  });
  const cupFinalMatch =
    input.cup?.rounds.final.find(
      (m) => m.result && (m.homeTeamId === userClubId || m.awayTeamId === userClubId),
    )?.result ?? null;
  const lastCupMatch: MatchResult | undefined =
    input.userCupMatchHistory[input.userCupMatchHistory.length - 1];
  const userUcl = input.ucl && input.ucl.userParticipated !== false ? input.ucl : null;
  const uclFinalMatch = userUcl?.ties.final[0]?.leg1 ?? null;
  /** A saved tie may have dropped its legs; the club's own match records still hold them. */
  const uclLegs = (tie: UclKnockoutTie): MatchResult[] =>
    ([1, 2] as const)
      .map(
        (leg) =>
          (leg === 1 ? tie.leg1 : tie.leg2) ??
          input.userUclMatchHistory.find((m) => m.fixtureId === `${tie.id}-leg${leg}`),
      )
      .filter((m): m is MatchResult => Boolean(m));
  const lostUclTie =
    userUcl && !uclWon
      ? (['sf', 'qf', 'r16', 'playoff'] as const)
          .flatMap((stage) => userUcl.ties[stage] ?? [])
          .find(
            (t) =>
              (t.teamAId === userClubId || t.teamBId === userClubId) &&
              t.winnerId &&
              t.winnerId !== userClubId,
          )
      : undefined;
  // v12.91.0 the match that decided a competition has its own card (title, final or exit), so the per-match
  // cards (heavy defeat, comeback, big win, late winner) are written about other matches
  for (const m of [
    clinch?.match,
    cupFinalMatch,
    lastCupMatch && (cupWon || getMatchOutcomeForUser(lastCupMatch, userClubId, clubsById, input.userClubName).outcome === 'L')
      ? lastCupMatch
      : null,
    uclFinalMatch,
    ...(lostUclTie ? uclLegs(lostUclTie) : []),
  ]) {
    if (m) usedMatchIds.add(m.fixtureId);
  }
  /** What the final score does not show: a lead that was lost, a deficit that was turned round. */
  const halftimeNote = (info: ReturnType<typeof getMatchOutcomeForUser>): string => {
    if (typeof info.htU !== 'number' || typeof info.htO !== 'number') return '';
    const ht = josa(`${info.htU}-${info.htO}`, '으로/로');
    if (info.outcome === 'W' && info.htO > info.htU) return ` 전반까지는 ${ht} 지고 있었다.`;
    if (info.outcome === 'L' && info.htU > info.htO) return ` 전반까지는 ${ht} 이기고 있었다.`;
    return '';
  };

  let hadCrisisRebound = false;
  let hadMajorCrisis = false;
  /** The losing or winless run already told, so a heavy defeat inside it does not repeat what came after. */
  let slumpRounds: [number, number] | null = null;

  // ---------------------------------------------------------------------------
  // 1) Season Opening & Early Momentum (1R ~ 5R)
  // ---------------------------------------------------------------------------
  if (sortedLeagueMatches.length > 0) {
    const opener = sortedLeagueMatches[0];
    const openInfo = getMatchOutcomeForUser(
      opener,
      userClubId,
      clubsById,
      input.userClubName,
    );
    const earlySlice = sortedLeagueMatches.slice(
      0,
      Math.min(5, sortedLeagueMatches.length),
    );
    let ew = 0;
    let ed = 0;
    let el = 0;
    for (const m of earlySlice) {
      const o = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
      if (o.outcome === 'W') ew += 1;
      else if (o.outcome === 'D') ed += 1;
      else el += 1;
    }
    const openScorers = groupScorerEntries(formatGoalScorerList(opener, userClubId), 2);
    const scorerSuffix =
      openScorers.length > 0 ? `(${openScorers.join(', ')})` : '';
    const openScore = `${openInfo.ug}-${openInfo.og}`;
    const openWord =
      openInfo.outcome === 'W' ? '승리' : openInfo.outcome === 'D' ? '무승부' : '패배';
    const earlyCount = earlySlice.length;
    /** Written up to the loss count; every sentence adds the closing '패' itself. */
    const earlyRecord = `${ew}승 ${ed}무 ${el}`;
    const fastSeasonExtras: Partial<Record<StorySeasonNumber, readonly string[]>> = {
      1: [
        `처음 맞춘 팀치고는 빨랐다. ${openInfo.oppName}전 ${josa(`${openScore}${scorerSuffix}`, '을/를')} 시작으로 초반 ${earlyCount}경기에서 ${earlyRecord}패를 거뒀다.`,
      ],
      2: isTitleDefense
        ? [
            `개막 ${earlyCount}경기 ${earlyRecord}패. 챔피언을 잡겠다던 상대들이 먼저 돌아섰다.`,
          ]
        : [
            `한 시즌 맞춘 호흡이 바로 결과로 나왔다. 초반 ${earlyCount}경기 ${earlyRecord}패였다.`,
          ],
      3: [
        `마지막 시즌은 빠르게 출발했다. ${openInfo.oppName}전 ${openScore}부터 ${earlyCount}경기 동안 ${earlyRecord}패를 쌓았다.`,
      ],
    };
    const rockySeasonExtras: string[] =
      seasonNumber === 2 && isTitleDefense
        ? [
            `디펜딩 챔피언이 초반 ${earlyCount}경기에서 ${el}번 졌다. 상대들은 지난 시즌 경기를 샅샅이 보고 나왔다.`,
          ]
        : seasonNumber === 3
          ? [
              `마지막 시즌인데 출발이 무거웠다. 초반 ${earlyCount}경기에서 ${el}패, 마음이 급해질 만했다.`,
            ]
          : seasonNumber === 1
            ? [
                `처음이라 서툴렀다. 초반 ${earlyCount}경기 ${earlyRecord}패로 리그가 만만치 않다는 걸 배웠다.`,
              ]
            : seasonNumber === 2
              ? [
                  `두 번째 시즌도 출발은 더뎠다. 초반 ${earlyCount}경기 ${earlyRecord}패, 숙제가 일찍 나왔다.`,
                ]
              : [];
    let openingSentence = '';
    if (earlySlice.length >= 4 && ew >= 4) {
      openingSentence = pickVariant(
        seasonPool(
          [
            `개막 ${openInfo.oppName}전은 ${openScore} ${openWord}${scorerSuffix}. ${earlyCount}경기를 마쳤을 때 성적은 ${earlyRecord}패였다.`,
            `${formatFormationText(input.formation)} 전술은 개막 주간부터 잘 돌아갔다. 초반 ${earlyCount}경기에서 ${earlyRecord}패를 거뒀다.`,
            `${openInfo.oppName}전 ${josa(`${openScore}${scorerSuffix}`, '을/를')} 시작으로 ${earlyCount}경기에서 ${ew}번 이겼다. 승점이 빠르게 쌓였다.`,
            `시작이 좋았다. ${openInfo.oppName}전 ${josa(openScore, '으로/로')} 시즌을 열고, 초반 ${earlyCount}경기에서 ${ew}승을 챙겼다.`,
          ],
          seasonNumber,
          fastSeasonExtras,
        ),
        `${storySeed}:open:fast`,
      );
    } else if (earlySlice.length >= 4 && el >= 2) {
      hadMajorCrisis = true;
      openingSentence = pickVariant(
        [
          `출발이 매끄럽지 않았다. 초반 ${earlyCount}경기 성적은 ${earlyRecord}패였다.`,
          `개막 ${earlyCount}경기에서 벌써 ${el}번 졌다. 따라갈 승점이 일찍 쌓였다.`,
          `초반 ${earlyCount}경기 ${earlyRecord}패. 기대했던 출발은 아니었다.`,
          ...rockySeasonExtras,
        ],
        `${storySeed}:open:rocky`,
      );
    } else if (openInfo.outcome === 'W') {
      openingSentence = pickVariant(
        [
          `개막전에서 ${josa(openInfo.oppName, '을/를')} ${josa(`${openScore}${scorerSuffix}`, '으로/로')} 이겼다. 초반 ${earlyCount}경기 성적은 ${earlyRecord}패.`,
          `첫 경기 ${openInfo.oppName}전을 ${josa(openScore, '으로/로')} 잡았다. 서두르지 않고 초반 ${earlyCount}경기를 ${earlyRecord}패로 넘겼다.`,
          `시즌 첫 승점 3은 ${openInfo.oppName}전 ${openScore}${scorerSuffix}에서 나왔다. 초반 ${earlyCount}경기 ${earlyRecord}패, 무난한 출발이었다.`,
          `개막전 승리(${openInfo.oppName}전 ${openScore}) 덕에 마음이 가벼웠다. 초반 ${earlyCount}경기를 ${earlyRecord}패로 마쳤다.`,
        ],
        `${storySeed}:open:win`,
      );
    } else {
      openingSentence = pickVariant(
        [
          `개막 ${openInfo.oppName}전은 ${openScore} ${openWord}. 초반 ${earlyCount}경기를 ${earlyRecord}패로 보냈다.`,
          `${openInfo.oppName}전(${openScore})으로 시즌을 열었다. 초반 ${earlyCount}경기 ${earlyRecord}패, 아직 몸이 덜 풀린 모습이었다.`,
          `${openInfo.oppName}전 ${openScore}, 아쉬움이 남는 개막전이었다. 그래도 초반 ${earlyCount}경기를 ${earlyRecord}패로 버텼다.`,
          `빠른 출발은 아니었다. ${openInfo.oppName}전 ${openScore} ${openWord}로 시작해 초반 ${earlyCount}경기에서 ${earlyRecord}패를 기록했다.`,
        ],
        `${storySeed}:open:steady`,
      );
    }
    // Season-framed variants already carry their own lead; plain variants get one prepended
    const pickedSeasonFramed =
      (seasonNumber ? fastSeasonExtras[seasonNumber] ?? [] : []).includes(openingSentence) ||
      rockySeasonExtras.includes(openingSentence);
    const seasonOpenLead = pickedSeasonFramed
      ? ''
      : buildSeasonOpeningLead(seasonNumber, isTitleDefense, storySeed);
    if (seasonOpenLead) openingSentence = `${seasonOpenLead} ${openingSentence}`;

    beats.push({
      order: 1,
      priority: 95,
      highlight: {
        kind: 'opening',
        period:
          earlySlice.length >= 4
            ? `개막 ~ ${earlySlice[earlySlice.length - 1].round}R`
            : '개막',
        tag: el >= 2 ? '불안한 출발' : ew >= 4 ? '빠른 출발' : '시즌 개막',
        title:
          ew >= 4
            ? `초반 ${earlyCount}경기 ${ew}승`
            : el >= 2
              ? `초반 ${earlyCount}경기 ${el}패`
              : `개막 ${openInfo.oppName}전 ${openScore}`,
        detail: openingSentence,
        metric: `${ew}승 ${ed}무 ${el}패`,
      },
    });
    usedMatchIds.add(opener.fixtureId);
  }

  // ---------------------------------------------------------------------------
  // 2) Losing Streak / Winless Slump Detection + Rebound Arc (Task 3)
  // ---------------------------------------------------------------------------
  if (sortedLeagueMatches.length >= 6) {
    let curLoss = 0;
    let curLossStart = 0;
    let maxLoss = 0;
    let bestLossStart = 0;
    let bestLossEnd = 0;

    let curWinless = 0;
    let curWinlessStart = 0;
    let curWinlessDraws = 0;
    let curWinlessLosses = 0;
    let maxWinless = 0;
    let bestWinlessStart = 0;
    let bestWinlessEnd = 0;
    let bestWinlessDraws = 0;
    let bestWinlessLosses = 0;

    for (const m of sortedLeagueMatches) {
      const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
      if (info.outcome === 'L') {
        if (curLoss === 0) curLossStart = m.round;
        curLoss += 1;
        if (curWinless === 0) {
          curWinlessStart = m.round;
          curWinlessDraws = 0;
          curWinlessLosses = 0;
        }
        curWinless += 1;
        curWinlessLosses += 1;
      } else if (info.outcome === 'D') {
        curLoss = 0;
        if (curWinless === 0) {
          curWinlessStart = m.round;
          curWinlessDraws = 0;
          curWinlessLosses = 0;
        }
        curWinless += 1;
        curWinlessDraws += 1;
      } else {
        curLoss = 0;
        curWinless = 0;
        curWinlessDraws = 0;
        curWinlessLosses = 0;
      }

      if (curLoss > maxLoss) {
        maxLoss = curLoss;
        bestLossStart = curLossStart;
        bestLossEnd = m.round;
      }
      if (curWinless > maxWinless) {
        maxWinless = curWinless;
        bestWinlessStart = curWinlessStart;
        bestWinlessEnd = m.round;
        bestWinlessDraws = curWinlessDraws;
        bestWinlessLosses = curWinlessLosses;
      }
    }

    if (maxLoss >= 2 || maxWinless >= 4) {
      hadMajorCrisis = true;
      const useLoss = maxLoss >= 3 || (maxLoss >= 2 && maxWinless < 4);
      const sR = useLoss ? bestLossStart : bestWinlessStart;
      const eR = useLoss ? bestLossEnd : bestWinlessEnd;
      slumpRounds = [sR, eR];
      const follow = buildCrisisFollowUpClause(eR, aftermathCtx, `${storySeed}:slump:${sR}`);
      // Two defeats in a row are a stumble; the season is told as a comeback only after a real slump
      if (follow.hasRebound && (maxLoss >= 3 || maxWinless >= 4)) hadCrisisRebound = true;

      const leadText = useLoss
        ? pickVariant(
            seasonPool(
              [
                `${sR}라운드부터 ${eR}라운드까지 ${maxLoss}연패. 한 번 꼬인 경기가 좀처럼 풀리지 않았다.`,
                `${sR}R~${eR}R ${maxLoss}경기를 내리 내줬다. 승점 ${maxLoss * 3}점이 그대로 날아갔다.`,
                sR > 6
                  ? `${sR}라운드부터 ${maxLoss}연패. 쌓아 둔 승점의 여유가 금세 줄었다.`
                  : `시즌 초반에 벌써 ${maxLoss}연패가 나왔다. ${sR}라운드부터였다.`,
                `${sR}라운드에서 진 뒤 ${eR}라운드까지 이기지도 비기지도 못했다. ${maxLoss}연패였다.`,
                `${sR}R~${eR}R ${maxLoss}연패. 시즌에서 가장 길게 진 구간이었다.`,
              ],
              seasonNumber,
              {
                1: [`첫 시즌의 고비는 ${sR}라운드에 왔다. ${eR}라운드까지 ${maxLoss}경기를 모두 졌다.`],
                2: isTitleDefense
                  ? [`디펜딩 챔피언도 ${sR}라운드부터 ${maxLoss}연패를 했다. 상대들이 해볼 만하다고 느끼기 시작했다.`]
                  : [`두 번째 시즌에도 고비는 있었다. ${sR}R~${eR}R, ${maxLoss}경기 연속으로 졌다.`],
                3: [`마지막 시즌이라 더 아팠다. ${sR}라운드부터 ${eR}라운드까지 ${maxLoss}연패, 남은 경기 수를 세게 됐다.`],
              },
            ),
            `${storySeed}:slump:loss`,
          )
        : pickVariant(
            [
              `${sR}라운드부터 ${eR}라운드까지 ${maxWinless}경기 동안 이기지 못했다(${bestWinlessDraws}무 ${bestWinlessLosses}패).`,
              `승점 3을 챙기지 못하던 때였다. ${sR}R~${eR}R ${maxWinless}경기 무승이었다.`,
              `${sR}R~${eR}R 성적은 ${bestWinlessDraws}무 ${bestWinlessLosses}패. 승점이 더디게 쌓였다.`,
              `이기는 법을 잠깐 잊은 것 같았다. ${sR}라운드부터 ${maxWinless}경기, ${bestWinlessDraws}무 ${bestWinlessLosses}패였다.`,
              `이길 듯 이기지 못했다. ${sR}R~${eR}R ${maxWinless}경기에서 승리가 없었다.`,
              ...(seasonNumber === 2 && isTitleDefense
                ? [`챔피언을 상대로는 다들 몸을 던졌다. ${sR}R~${eR}R ${maxWinless}경기 동안 승리가 없었다.`]
                : seasonNumber === 3
                  ? [`마지막 시즌의 달력은 빨리 넘어가는데 승리가 오지 않았다. ${sR}R~${eR}R ${maxWinless}경기 무승이었다.`]
                  : []),
            ],
            `${storySeed}:slump:winless`,
          );

      beats.push({
        order: sR + 0.12,
        priority: 92,
        highlight: {
          kind: 'slump',
          period: `${sR}R ~ ${eR}R`,
          tag: useLoss ? '연패' : '무승',
          title: useLoss
            ? `${sR}R~${eR}R ${maxLoss}연패${follow.hasRebound ? ', 그리고 반등' : ''}`
            : `${sR}R~${eR}R ${maxWinless}경기 무승${follow.hasRebound ? ' 뒤 반등' : ''}`,
          detail: `${leadText} ${follow.clause}`,
          metric: useLoss ? `${maxLoss}연패` : `${maxWinless}경기 무승`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3) Painful Heavy Defeat OR Blown Halftime Lead (Task 3)
  // ---------------------------------------------------------------------------
  const allMatches = [
    ...input.userMatchHistory,
    ...input.userCupMatchHistory,
    ...input.userUclMatchHistory,
  ];
  let worstSetback: {
    match: MatchResult;
    kind: 'heavy' | 'blown_lead';
    ug: number;
    og: number;
    htU: number;
    htO: number;
    oppName: string;
    oppOvr: number;
    severity: number;
  } | null = null;

  for (const m of allMatches) {
    if (usedMatchIds.has(m.fixtureId)) continue;
    const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
    if (info.outcome !== 'L') continue;
    const margin = info.og - info.ug;
    const isBlownLead =
      typeof info.htU === 'number' &&
      typeof info.htO === 'number' &&
      info.htU > info.htO &&
      info.ug < info.og;
    const isHeavy = margin >= 3 || (margin >= 2 && info.oppOvr >= 83);
    if (!isBlownLead && !isHeavy) continue;

    const compBonus = m.competition === 'ucl' ? 1.2 : m.competition === 'cup' ? 0.6 : 0;
    const severity = (isBlownLead ? 3.2 + (info.htU! - info.htO!) : margin) + compBonus;
    if (!worstSetback || severity > worstSetback.severity) {
      worstSetback = {
        match: m,
        kind: isBlownLead ? 'blown_lead' : 'heavy',
        ug: info.ug,
        og: info.og,
        htU: info.htU ?? 0,
        htO: info.htO ?? 0,
        oppName: info.oppName,
        oppOvr: info.oppOvr,
        severity,
      };
    }
  }

  if (worstSetback) {
    hadMajorCrisis = true;
    usedMatchIds.add(worstSetback.match.fixtureId);
    const compTag = matchLabel(worstSetback.match);
    const sbOrder = calendarOrder(worstSetback.match) + 0.18;
    const setbackRound = worstSetback.match.round;
    const follow =
      (worstSetback.match.competition ?? 'league') === 'league' &&
      !(slumpRounds && setbackRound >= slumpRounds[0] && setbackRound <= slumpRounds[1])
        ? buildCrisisFollowUpClause(
            worstSetback.match.round,
            aftermathCtx,
            `${storySeed}:setback:${worstSetback.match.round}`,
          )
        : {
            hasRebound: false,
            clause: '',
          };

    const detailLead =
      worstSetback.kind === 'blown_lead'
        ? pickVariant(
            [
              `전반을 ${josa(`${worstSetback.htU}-${worstSetback.htO}`, '으로/로')} 앞선 채 마쳤지만 끝내 뒤집혔다. ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og}, 역전패였다.`,
              `다 잡은 줄 알았던 경기였다. ${worstSetback.oppName}전 ${worstSetback.htU}-${worstSetback.htO} 리드를 지키지 못하고 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 졌다.`,
              `하프타임까지는 이기고 있었다. 그 뒤로 ${worstSetback.oppName}에 ${worstSetback.og - worstSetback.htO}골을 내줬고, 스코어는 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 뒤집혔다.`,
            ],
            `${storySeed}:sb:blown`,
          )
        : pickVariant(
            [
              `${josa(worstSetback.oppName, '을/를')} 만나 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 졌다. ${worstSetback.ug === 0 ? '한 골도 넣지 못한 채 끝난 경기였다.' : `${worstSetback.og}골을 내주는 동안 넣은 골은 ${worstSetback.ug}골이었다.`}`,
              `${compTag} ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og}. 이 시즌에 가장 아픈 경기로 남았다.`,
              `변명할 게 없는 패배였다. ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og}, 스코어가 그대로 말해 줬다.`,
              `${josa(worstSetback.oppName, '와/과')} 만난 ${compTag} 경기는 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 끝났다. ${worstSetback.og - worstSetback.ug}골 차 패배였다.`,
            ],
            `${storySeed}:sb:heavy`,
          );

    beats.push({
      order: sbOrder,
      priority: 86,
      highlight: {
        kind: 'setback',
        period: compTag,
        tag: worstSetback.kind === 'blown_lead' ? '역전패' : '완패',
        title:
          worstSetback.kind === 'blown_lead'
            ? `${compTag} ${worstSetback.oppName}전, 전반 ${worstSetback.htU}-${worstSetback.htO} 앞서다 ${worstSetback.ug}-${worstSetback.og} 패배`
            : `${compTag} ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og} 패배`,
        detail: follow.clause ? `${detailLead} ${follow.clause}` : detailLead,
        metric: `${worstSetback.ug}-${worstSetback.og}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 4) Key Player Injury Crisis (from storyCrisisLog) (Task 3)
  // ---------------------------------------------------------------------------
  const loggedInjuries = input.storyCrisisLog?.keyInjuries ?? [];
  // v12.91: matches he really sat out. Records from older saves only hold the diagnosis (`matchesMissed`).
  const injuryAbsence = (inj: SeasonStoryInjuryLogEntry) => inj.actualMissed ?? inj.matchesMissed;
  const worstInjury = [...loggedInjuries]
    .filter((inj) => injuryAbsence(inj) >= 2)
    .sort((a, b) => injuryAbsence(b) * 10 + b.ovr - (injuryAbsence(a) * 10 + a.ovr))[0];
  if (worstInjury) {
    hadMajorCrisis = true;
    const isRecorded = worstInjury.actualMissed !== undefined;
    const missed = injuryAbsence(worstInjury);
    const missedText = isRecorded ? `${missed}경기 결장` : `${missed}경기 결장 진단`;
    const sevLabel = worstInjury.severity === 'severe' ? '장기 부상' : '부상';
    const injWhen =
      worstInjury.competition === 'league'
        ? `${worstInjury.round}라운드 무렵`
        : `${momentLabel(worstInjury)} 무렵`;
    const injStat = Object.values(clubOnlyStatsMap).find(
      (s) => s.playerId === worstInjury.playerId,
    );
    const wasRegular = !injStat || injStat.appearances === 0 || injStat.starts >= injStat.appearances * 0.5;
    // How the league went on without him: just the results, no story of a comeback
    const afterInjury =
      worstInjury.competition === 'ucl'
        ? []
        : sortedLeagueMatches.filter((m) => m.round > worstInjury.round).slice(0, Math.max(3, missed));
    const afterCount = { W: 0, D: 0, L: 0 };
    for (const m of afterInjury) {
      afterCount[
        getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName).outcome
      ] += 1;
    }
    const afterClause =
      afterInjury.length >= 2
        ? ` 이후 리그 ${afterInjury.length}경기 성적은 ${afterCount.W}승 ${afterCount.D}무 ${afterCount.L}패였다.`
        : '';
    const injDetail = pickVariant(
      // An older save only knows the diagnosis: he may have played on, so nobody is said to have replaced him
      !isRecorded
        ? [
            `${injWhen} ${josa(worstInjury.playerName, '이/가')} ${josa(sevLabel, '으로/로')} ${missed}경기 결장 진단을 받았다.${afterClause}`,
            `${worstInjury.playerName}의 ${sevLabel}. 진단은 ${missed}경기 결장이었다.${afterClause}`,
          ]
        : [
            `${injWhen} ${josa(worstInjury.playerName, '이/가')} ${josa(`${sevLabel}(${missedText})`, '으로/로')} 빠졌다. 감독은 그 자리를 채울 선수부터 찾아야 했다.${afterClause}`,
            `${worstInjury.playerName}의 ${sevLabel}, ${missedText}. 벤치에 있던 선수들에게 기회가 돌아갔다.${afterClause}`,
          ],
      `${storySeed}:inj:prose`,
    );
    beats.push({
      order: calendarOrder(worstInjury) + 0.22,
      priority: 84,
      highlight: {
        kind: 'slump',
        period: momentLabel(worstInjury),
        tag: wasRegular ? '주전 부상' : '부상',
        title: `${worstInjury.playerName} ${sevLabel}, ${missedText}`,
        detail: injDetail,
        metric: isRecorded ? `${missed}경기 결장` : `예상 ${missed}경기`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 5) Tactical Exposure / Counter Crisis + Variation Rebound (Task 3)
  // ---------------------------------------------------------------------------
  // Only the logged warnings count: repeating a plan that opponents never read is not a crisis
  const detectedTacCrisis = (input.storyCrisisLog?.tacticalCrises ?? [])[0] ?? null;
  if (detectedTacCrisis) {
    hadMajorCrisis = true;
    const afterChange =
      detectedTacCrisis.competition === 'ucl'
        ? undefined
        : tacticalHistory.find(
            (h) =>
              h.competition === 'league' &&
              h.round > detectedTacCrisis.round &&
              h.round <= detectedTacCrisis.round + 5 &&
              (h.formation !== detectedTacCrisis.formation ||
                h.tactic !== detectedTacCrisis.tactic),
          );
    const afterTac =
      detectedTacCrisis.competition === 'ucl'
        ? []
        : sortedLeagueMatches.filter((m) => m.round > detectedTacCrisis.round).slice(0, 5);
    const afterTacCount = { W: 0, D: 0, L: 0 };
    for (const m of afterTac) {
      afterTacCount[
        getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName).outcome
      ] += 1;
    }
    const afterTacRecord =
      afterTac.length >= 2
        ? ` 다음 ${afterTac.length}경기는 ${afterTacCount.W}승 ${afterTacCount.D}무 ${afterTacCount.L}패였다.`
        : '';
    const crisisFormationText = formatFormationText(detectedTacCrisis.formation);
    const tacName =
      TACTICS[detectedTacCrisis.tactic]?.shortName ?? detectedTacCrisis.tactic;
    const afterTacName = afterChange
      ? TACTICS[afterChange.tactic]?.shortName ?? afterChange.tactic
      : '';
    const tacResolution = afterChange
      ? `감독은 ${afterChange.round}라운드에 ${formatFormationText(afterChange.formation)} ${josa(afterTacName, '으로/로')} 바꿨다.`
      : `감독은 전술을 바꾸지 않았다.`;

    beats.push({
      order: calendarOrder(detectedTacCrisis) + 0.28,
      priority: 85,
      highlight: {
        kind: 'slump',
        period: momentLabel(detectedTacCrisis),
        tag: afterChange ? '전술 변경' : '전술 노출',
        title: afterChange
          ? `읽힌 ${crisisFormationText}, 전술을 바꾸다`
          : `${crisisFormationText} ${tacName}, 상대에게 읽히다`,
        detail: `${detectedTacCrisis.competition === 'league' ? `${detectedTacCrisis.round}라운드` : momentLabel(detectedTacCrisis)} 무렵, 같은 전술을 이어 가자 상대들이 ${crisisFormationText} ${josa(tacName, '을/를')} 읽고 나왔다. ${tacResolution}${afterTacRecord}`,
        metric: afterChange
          ? `→ ${afterChange.formation !== detectedTacCrisis.formation ? formatFormationShort(afterChange.formation) : afterTacName}`
          : '같은 전술 반복',
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 6) Mid-Season Rank Drop / Stagnation (from fixtures trajectory) (Task 3)
  // ---------------------------------------------------------------------------
  if (input.fixtures.length > 0 && input.totalRounds >= 20) {
    const checkpoints = [6, 12, 18, 24, 30].filter((r) => r < input.totalRounds);
    let bestEarlyRank = 99;
    let bestEarlyRound = 0;
    let worstDip = 0;
    let dipFromRank = 0;
    let dipToRank = 0;
    let dipFromRound = 0;
    let dipToRound = 0;

    for (const r of checkpoints) {
      const st = computeRankAtRound(input.fixtures, userClubId, r);
      if (!st) continue;
      if (st.rank < bestEarlyRank) {
        bestEarlyRank = st.rank;
        bestEarlyRound = r;
      } else if (st.rank - bestEarlyRank >= 3 && st.rank - bestEarlyRank > worstDip) {
        worstDip = st.rank - bestEarlyRank;
        dipFromRank = bestEarlyRank;
        dipToRank = st.rank;
        dipFromRound = bestEarlyRound;
        dipToRound = r;
      }
    }

    if (worstDip >= 3 && !beats.some((b) => b.highlight.kind === 'slump' && Math.abs(b.order - dipToRound) <= 4)) {
      hadMajorCrisis = true;
      const recovered = finalRank > 0 && dipToRank - finalRank >= 2;
      if (recovered) hadCrisisRebound = true;
      beats.push({
        order: dipToRound + 0.2,
        priority: 78,
        highlight: {
          kind: 'setback',
          period: `${dipFromRound}R → ${dipToRound}R`,
          tag: recovered ? '순위 하락 뒤 반등' : '순위 하락',
          title: `${dipFromRound}R ${dipFromRank}위에서 ${dipToRound}R ${dipToRank}위로`,
          detail: recovered
            ? `${dipFromRound}라운드에 ${dipFromRank}위였던 순위가 ${dipToRound}라운드에는 ${dipToRank}위까지 내려갔다. 그래도 남은 경기에서 따라붙어 ${finalRank}위로 시즌을 마쳤다.`
            : `${dipFromRound}라운드에 ${dipFromRank}위였던 순위가 ${dipToRound}라운드에는 ${dipToRank}위로 내려갔다. 그때 놓친 승점을 끝까지 되찾지 못했다.`,
          metric: `${worstDip}계단 하락`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 7) Early / Mid-Season Giant Killing (Upset win vs strong rival)
  // ---------------------------------------------------------------------------
  let bestGiantKill: {
    match: MatchResult;
    oppName: string;
    ug: number;
    og: number;
    oppOvr: number;
  } | null = null;
  for (const m of sortedLeagueMatches) {
    if (usedMatchIds.has(m.fixtureId)) continue;
    const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
    if (
      info.outcome === 'W' &&
      info.oppOvr >= Math.max(82.5, input.baseAvgOvr - 0.5)
    ) {
      const scoreWeight =
        (info.oppOvr - input.baseAvgOvr) * 2 + (info.ug - info.og) + (info.isHome ? 0 : 0.7);
      const prevWeight = bestGiantKill
        ? (bestGiantKill.oppOvr - input.baseAvgOvr) * 2 +
          (bestGiantKill.ug - bestGiantKill.og)
        : -999;
      if (scoreWeight > prevWeight) {
        bestGiantKill = {
          match: m,
          oppName: info.oppName,
          ug: info.ug,
          og: info.og,
          oppOvr: info.oppOvr,
        };
      }
    }
  }
  if (bestGiantKill) {
    usedMatchIds.add(bestGiantKill.match.fixtureId);
    const scorers = groupScorerEntries(formatGoalScorerList(bestGiantKill.match, userClubId), 3);
    const isAway = bestGiantKill.match.awayTeamId === userClubId;
    const gkScore = `${bestGiantKill.ug}-${bestGiantKill.og}`;
    const gkScorers = scorers.length > 0 ? `(${scorers.join(', ')})` : '';
    const gkDetail = `${pickVariant(
      [
        `${bestGiantKill.match.round}라운드, 강호 ${josa(bestGiantKill.oppName, '을/를')} ${isAway ? '원정에서 ' : ''}${josa(gkScore, '으로/로')} 이겼다${gkScorers}. 강팀을 잡고 얻은 승점 3이었다.`,
        `${josa(bestGiantKill.oppName, '을/를')} ${isAway ? '원정에서' : '홈에서'} ${josa(gkScore, '으로/로')} 꺾었다${gkScorers}. 시즌 중 손에 꼽을 승리였다.`,
        `${bestGiantKill.match.round}R ${bestGiantKill.oppName}전 ${gkScore} 승리. 강팀 앞에서도 물러설 이유가 없다는 걸 알게 됐다.`,
        `강팀 ${bestGiantKill.oppName}도 이 팀을 막지 못했다. ${isAway ? '상대 홈 팬들' : '홈 팬들'} 앞에서 ${gkScore}${gkScorers}, 승점 3을 챙겼다.`,
        `까다로운 상대를 넘었다. ${bestGiantKill.match.round}R ${bestGiantKill.oppName}전 ${gkScore}${gkScorers}.`,
        ...(seasonNumber === 1
          ? [`첫 시즌에 건진 큰 승리였다. ${bestGiantKill.match.round}R에 ${josa(bestGiantKill.oppName, '을/를')} ${josa(gkScore, '으로/로')} 꺾었다${gkScorers}.`]
          : seasonNumber === 2
            ? [`${bestGiantKill.match.round}R ${bestGiantKill.oppName}전 ${gkScore} 승리${gkScorers}. 첫해보다 강해졌다는 걸 경기로 보여 줬다.`]
            : seasonNumber === 3
              ? [`마지막 시즌에도 강팀을 피하지 않았다. ${bestGiantKill.match.round}R에 ${josa(bestGiantKill.oppName, '을/를')} ${josa(gkScore, '으로/로')} 이겼다${gkScorers}.`]
              : []),
      ],
      `${storySeed}:gk:${bestGiantKill.match.round}`,
    )}${halftimeNote(getMatchOutcomeForUser(bestGiantKill.match, userClubId, clubsById, input.userClubName))}`;
    beats.push({
      order: bestGiantKill.match.round + 0.1,
      priority: 82,
      highlight: {
        kind: 'best_match',
        period: `${bestGiantKill.match.round}R`,
        tag: bestGiantKill.oppOvr > input.baseAvgOvr ? '강호 격파' : '빅매치 승리',
        title: `${bestGiantKill.oppName} ${isAway ? '원정 ' : ''}${bestGiantKill.ug}-${bestGiantKill.og} 승리`,
        detail: gkDetail,
        metric: `${bestGiantKill.ug}-${bestGiantKill.og}`,
      },
    });
  }

  const statOf = (p: Player): PlayerSeasonStats | undefined =>
    clubOnlyStatsMap[p.id] ?? input.combinedStatsMap[p.id];
  /** Season numbers for one player. Always ends with a number, a count or a parenthetical. */
  const buildStatPhrase = (p: Player, st: PlayerSeasonStats): string => {
    const r = st.avgRating.toFixed(2);
    if ((p.position === 'DF' || p.position === 'GK') && st.cleanSheets >= 4) {
      return `${st.appearances}경기 클린시트 ${st.cleanSheets}회(평균 평점 ${r})`;
    }
    if (st.goals + st.assists >= 3) {
      return `${st.appearances}경기 ${goalAssistText(st.goals, st.assists)}(평균 평점 ${r})`;
    }
    return `${st.appearances}경기 평균 평점 ${r}`;
  };

  // ---------------------------------------------------------------------------
  // 8) Potential Awakening Milestones (exact round)
  // ---------------------------------------------------------------------------
  for (const hero of awakenedPlayers.slice(0, 2)) {
    const awk = hero.awakening!;
    const afterOvr = awk.originalOvr + awk.ovrGain;
    const isMegaJackpot = awk.ovrGain >= 9;
    const heroName = formatPlayerRecordName(hero);
    const st = statOf(hero);
    const awkOrder = calendarOrder(awk) + 0.15;
    const periodLabel = momentLabel(awk);
    const awkWhen = awk.competition === 'league' ? `${awk.round}라운드` : periodLabel;
    const statClause = !st
      ? ''
      : st.appearances >= 5
        ? ` 시즌 기록은 ${buildStatPhrase(hero, st)}.`
        : ' 출전 기회는 많지 않았다.';
    const awkDetail = isMegaJackpot
      ? pickVariant(
          [
            `${awkWhen}에서 ${josa(heroName, '이/가')} 각성했다. OVR ${awk.originalOvr}에서 ${afterOvr}까지, 한 번에 +${awk.ovrGain}.${statClause}`,
            `${awkWhen}에서 ${heroName}의 OVR이 +${awk.ovrGain} 뛰었다(${awk.originalOvr}→${afterOvr}). 한 경기 만에 다른 선수가 됐다.${statClause}`,
          ],
          `${storySeed}:awk:mega:${hero.id}`,
        )
      : pickUnusedVariant(
          [
            `${awkWhen}에서 ${josa(heroName, '이/가')} 각성했다(OVR +${awk.ovrGain}).${statClause}`,
            `${st && st.appearances >= seasonMatchCount * 0.5 ? '믿고 쓴 보람이 있었다. ' : ''}${awkWhen}에서 ${josa(heroName, '이/가')} 각성해 OVR이 ${awk.originalOvr}에서 ${josa(afterOvr, '으로/로')} 올랐다.${statClause}`,
            `${awkWhen} 뒤로 ${heroName}의 움직임이 달라졌다. OVR +${awk.ovrGain}, 시즌 도중에 나온 각성이었다.${statClause}`,
            `${input.chemistry >= 60 ? '잘 맞는 동료들 사이에서 ' : ''}${josa(heroName, '이/가')} 각성했다(${awk.originalOvr}→${afterOvr}). ${awkWhen}에서였다.${statClause}`,
            `훈련에서 보이던 모습이 경기에서도 나왔다. ${josa(heroName, '은/는')} ${awkWhen}에서 각성했다(OVR +${awk.ovrGain}).${statClause}`,
          ],
          `${storySeed}:awk:${hero.id}`,
          usedClauses,
          'awk',
        );

    beats.push({
      order: awkOrder,
      priority: isMegaJackpot ? 94 : 90,
      highlight: {
        kind: 'awakening',
        period: periodLabel,
        tag: isMegaJackpot ? '대각성' : '각성',
        title: `${heroName} 각성, OVR ${awk.originalOvr}→${afterOvr}`,
        detail: awkDetail,
        metric: `OVR +${awk.ovrGain}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 9) Longest Win / Unbeaten Streak (exact round window)
  // ---------------------------------------------------------------------------
  if (sortedLeagueMatches.length >= 6) {
    let curWin = 0;
    let curWinStart = 0;
    let maxWin = 0;
    let bestWinStart = 0;
    let bestWinEnd = 0;

    let curUnb = 0;
    let curUnbStart = 0;
    let maxUnb = 0;
    let bestUnbStart = 0;
    let bestUnbEnd = 0;

    for (const m of sortedLeagueMatches) {
      const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
      if (info.outcome === 'W') {
        if (curWin === 0) curWinStart = m.round;
        curWin += 1;
        if (curUnb === 0) curUnbStart = m.round;
        curUnb += 1;
      } else if (info.outcome === 'D') {
        curWin = 0;
        if (curUnb === 0) curUnbStart = m.round;
        curUnb += 1;
      } else {
        curWin = 0;
        curUnb = 0;
      }
      if (curWin > maxWin) {
        maxWin = curWin;
        bestWinStart = curWinStart;
        bestWinEnd = m.round;
      }
      if (curUnb > maxUnb) {
        maxUnb = curUnb;
        bestUnbStart = curUnbStart;
        bestUnbEnd = m.round;
      }
    }

    if (maxWin >= 4 || maxUnb >= 8) {
      const useWin = maxWin >= 5 || maxWin >= Math.floor(maxUnb * 0.55);
      const startR = useWin ? bestWinStart : bestUnbStart;
      const endR = useWin ? bestWinEnd : bestUnbEnd;
      const streakDetail = useWin
        ? pickVariant(
            [
              `${startR}라운드부터 ${endR}라운드까지 ${maxWin}연승${maxUnb > maxWin ? `(최장 ${maxUnb}경기 무패)` : ''}. 이 시즌에 가장 잘나가던 때였다.`,
              `${startR}R~${endR}R에 ${maxWin}번을 내리 이겼다. 질 것 같다는 생각이 들지 않던 시기였다.`,
              `${startR}라운드에 시작된 연승은 ${endR}라운드까지 이어졌다. ${maxWin}경기를 모두 잡았다.`,
              `이기는 것이 버릇이 된 듯했다. ${startR}R~${endR}R ${maxWin}연승, 상대를 가리지 않았다.`,
              ...(seasonNumber === 2 && isTitleDefense
                ? [`챔피언다운 시기였다. ${startR}R~${endR}R ${maxWin}연승, 견제하던 상대들도 막지 못했다.`]
                : seasonNumber === 3
                  ? [`마지막 시즌에 가장 힘을 낸 때였다. ${startR}R부터 ${endR}R까지 ${maxWin}번 연속으로 이겼다.`]
                  : seasonNumber === 1
                    ? [`첫 시즌의 팀이 처음으로 자신감을 얻었다. ${startR}R~${endR}R ${maxWin}연승 덕분이었다.`]
                    : []),
            ],
            `${storySeed}:streak:win`,
          )
        : pickVariant(
            [
              `${startR}라운드부터 ${endR}라운드까지 ${maxUnb}경기 동안 한 번도 지지 않았다.`,
              `${startR}R~${endR}R ${maxUnb}경기 무패. 밀리는 날에도 승점 1은 챙겼다.`,
              `화려하지는 않아도 지지 않았다. ${startR}라운드부터 ${maxUnb}경기 무패로 승점을 쌓았다.`,
            ],
            `${storySeed}:streak:unb`,
          );

      beats.push({
        order: startR + 0.25,
        priority: 80,
        highlight: {
          kind: 'streak',
          period: `${startR}R ~ ${endR}R`,
          tag: useWin ? '연승 행진' : '무패 행진',
          title: useWin
            ? `${startR}R~${endR}R 리그 ${maxWin}연승`
            : `${startR}R~${endR}R ${maxUnb}경기 연속 무패`,
          detail: streakDetail,
          metric: useWin ? `${maxWin}연승` : `${maxUnb}경기 무패`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 10) Mid-Season Turning Point: Assistant Coach & Trade Reinforcement
  // ---------------------------------------------------------------------------
  const halfStanding = computeRankAtRound(input.fixtures, userClubId, halfRound);
  const headlineTrade = tradeHistory.find((t) => t.receivedPlayers.length > 0) ?? null;
  if (hiredCoach || halfStanding || headlineTrade) {
    let midTitle = '';
    let midDetail = '';
    let midPriority = 79;
    /** A trade is dated by its own window, which is not always the halfway round. */
    let tradeRound: number | null = null;
    const tradeClause = headlineTrade
      ? ` 이적시장에서는 ${josa(headlineTrade.receivedPlayers[0].name, '을/를')} 데려왔다.`
      : '';
    if (hiredCoach && halfStanding) {
      midTitle = `반환점 ${halfStanding.rank}위, ${hiredCoach.name} 수석코치 합류`;
      midDetail = `${halfRound}라운드 반환점 순위는 ${halfStanding.rank}위(${halfStanding.points}점). 그 무렵 ${hiredCoach.name} 수석코치가 새로 왔다.${tradeClause}`;
    } else if (hiredCoach) {
      midTitle = `${hiredCoach.name} 수석코치 합류`;
      midDetail = `시즌 중반에 ${hiredCoach.name} 수석코치가 새로 왔다.${tradeClause}`;
    } else if (headlineTrade) {
      if (headlineTrade.round !== halfRound) tradeRound = headlineTrade.round;
      midTitle = `${headlineTrade.round}R ${headlineTrade.receivedPlayers[0].name} 영입`;
      midDetail = `${headlineTrade.round}라운드 이적시장에서 ${josa(headlineTrade.partnerClubName, '와/과')} 트레이드해 ${josa(headlineTrade.receivedPlayers[0].name, '을/를')} 데려왔다. 필요한 자리를 채우려는 선택이었다.`;
    } else if (halfStanding && finalRank > 0) {
      const surged = halfStanding.rank - finalRank;
      if (surged >= 2) {
        midTitle = `반환점 ${halfStanding.rank}위, 최종 ${finalRank}위`;
        midDetail = `전반기를 ${halfStanding.rank}위(${halfStanding.points}점)로 마쳤다. 후반기에는 승점을 더 부지런히 모아 ${finalRank}위까지 올라갔다.`;
      } else if (halfStanding.rank === 1) {
        midTitle = `반환점 1위, ${halfStanding.points}점`;
        midDetail = pickVariant(
          seasonPool(
            [
              `전반기 ${halfRound}경기를 1위(${halfStanding.points}점)로 마쳤다. 이제부터는 쫓기는 쪽이었다.`,
              `반환점에서 순위표 맨 윗줄에 이름이 있었다. ${halfRound}라운드까지 ${halfStanding.points}점을 모았다.`,
            ],
            seasonNumber,
            {
              2: isTitleDefense
                ? [`견제를 받으면서도 디펜딩 챔피언은 반환점을 1위(${halfStanding.points}점)로 돌았다. 절반이 남았다.`]
                : [],
              3: [`마지막 시즌의 반환점을 선두(${halfStanding.points}점)로 돌았다. 남은 건 지키는 일이었다.`],
            },
          ),
          `${storySeed}:mid:lead`,
        );
      } else if (seasonNumber) {
        // v11.3: season-flavored halfway transition (lower priority, data-grounded)
        midTitle = `반환점 ${halfStanding.rank}위, ${halfStanding.points}점`;
        midPriority = 66;
        const finishLater = finalRank > 0 && finalRank < halfStanding.rank;
        midDetail = pickVariant(
          seasonPool(
            [
              `${halfRound}라운드 반환점 순위는 ${halfStanding.rank}위(${halfStanding.points}점). 감독은 후반기 계획을 다시 짰다.`,
              `시즌의 절반이 지났을 때 순위표에는 ${halfStanding.rank}위(${halfStanding.points}점)라고 적혀 있었다.`,
            ],
            seasonNumber,
            {
              1: [`첫 시즌의 절반을 ${halfStanding.rank}위(${halfStanding.points}점)로 마쳤다. 어디까지 갈 수 있는 팀인지 조금은 보이기 시작했다.`],
              2: isTitleDefense
                ? [`디펜딩 챔피언의 반환점 순위는 ${halfStanding.rank}위(${halfStanding.points}점)였다. 따라잡을 경기가 절반 남아 있었다.`]
                : [`두 번째 시즌의 반환점은 ${halfStanding.rank}위(${halfStanding.points}점)로 지났다. 나아진 것도, 그대로인 것도 보였다.`],
              3: [`마지막 시즌도 절반이 흘렀다. ${halfStanding.rank}위(${halfStanding.points}점), 이제 남은 경기가 곧 남은 기회였다.`],
            },
          ),
          `${storySeed}:mid:generic`,
        );
        if (finishLater) midTitle = `반환점 ${halfStanding.rank}위, 최종 ${finalRank}위`;
      }
    }
    if (midTitle && midDetail) {
      beats.push({
        order: (tradeRound ?? halfRound) + 0.35,
        priority: midPriority,
        highlight: {
          kind: 'turning_point',
          period: tradeRound !== null ? `${tradeRound}R` : `반환점 (${halfRound}R)`,
          tag: hiredCoach ? '코치 합류' : headlineTrade ? '이적시장' : '시즌 중반',
          title: midTitle,
          detail: midDetail,
          metric: halfStanding && tradeRound === null
            ? `${halfStanding.rank}위, ${halfStanding.points}점`
            : undefined,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 10B) v11.3 Franchise Stars — earlier-season awakeners still carrying the team.
  //      Never narrated as a new awakening; only when this season's stats back it up.
  // ---------------------------------------------------------------------------
  type PlayerWithStats = { p: Player; st: PlayerSeasonStats };
  const withStats = (players: Player[]): PlayerWithStats[] => {
    const rows: PlayerWithStats[] = [];
    for (const p of players) {
      const st = statOf(p);
      if (st) rows.push({ p, st });
    }
    return rows;
  };
  const franchiseStars = withStats(franchiseAwakenedPlayers)
    .filter(
      ({ p, st }) =>
        st.appearances >= 5 &&
        (st.avgRating >= 6.8 ||
          st.goals + st.assists >= 5 ||
          ((p.position === 'DF' || p.position === 'GK') && st.cleanSheets >= 4)),
    )
    .sort(
      (a, b) =>
        b.st.avgRating - a.st.avgRating ||
        b.st.goals + b.st.assists - (a.st.goals + a.st.assists),
    );
  const franchiseStarNames = franchiseStars.map((x) => formatPlayerRecordName(x.p));
  if (franchiseStars.length > 0) {
    const { p: star, st } = franchiseStars[0];
    const starName = formatPlayerRecordName(star);
    const statPhrase = buildStatPhrase(star, st);
    const awkSeason = star.awakening?.awakenedSeasonNumber;
    const awkWhen =
      seasonNumber && awkSeason && awkSeason === seasonNumber - 1
        ? awkSeason === 1
          ? '첫 시즌'
          : '지난 시즌'
        : '앞선 시즌';
    const partner = franchiseStars[1] ? formatPlayerRecordName(franchiseStars[1].p) : null;
    const partnerClause = partner ? ` ${partner}도 그 옆에서 함께 뛰었다.` : '';
    const fsDetail = pickVariant(
      seasonPool(
        [
          `${josa(starName, '은/는')} 이번 시즌에도 팀의 기둥이었다. ${statPhrase}, 기대한 만큼 해 줬다.`,
          `${awkWhen}에 껍질을 깬 ${josa(starName, '은/는')} 올해 더 많은 책임을 맡았다. 기록은 ${statPhrase}.`,
          `상대가 명단에서 가장 먼저 찾는 이름은 ${starName}. 올해는 ${josa(statPhrase, '을/를')} 남겼다.`,
          `${starName}의 올해 기록은 ${statPhrase}. 말보다 경기로 답한 시즌이었다.`,
        ],
        seasonNumber,
        {
          2: [
            `${awkWhen}에 잠재력을 터뜨린 ${josa(starName, '은/는')} 두 번째 시즌에도 팀의 얼굴이었다. ${statPhrase}.`,
          ],
          3: [
            `마지막 시즌에도 ${josa(starName, '은/는')} 있어야 할 자리에 있었다. ${awkWhen}부터 팀을 받쳐 온 선수의 기록은 ${statPhrase}.`,
          ],
        },
      ),
      `${storySeed}:franchise:${star.id}`,
    );
    beats.push({
      order: halfRound - 0.6,
      priority: 74,
      highlight: {
        kind: 'ace',
        period: '시즌 내내',
        tag: '프랜차이즈 스타',
        title: `${starName}, 이미 팀의 기둥`,
        detail: `${fsDetail}${partnerClause}`,
        metric: `평점 ${st.avgRating.toFixed(2)}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 10C) v11.3 Newcomers — immediate impact vs adaptation struggle (real stats only)
  // ---------------------------------------------------------------------------
  const newcomerRoundById = new Map<string, number>();
  for (const id of input.newSigningPlayerIds ?? []) newcomerRoundById.set(id, 0);
  for (const tr of tradeHistory) {
    for (const rp of tr.receivedPlayers) {
      if (!newcomerRoundById.has(rp.id)) newcomerRoundById.set(rp.id, tr.round);
    }
  }
  const newcomerRows = withStats(squad.filter((p) => newcomerRoundById.has(p.id)));
  const impactNewcomer = newcomerRows
    .filter(
      ({ st }) =>
        st.appearances >= 8 && (st.goals + st.assists >= 6 || st.avgRating >= 7.0),
    )
    .sort((a, b) => b.st.avgRating - a.st.avgRating)[0];
  const strugglingNewcomer = impactNewcomer
    ? undefined
    : newcomerRows
        .filter(
          ({ st }) =>
            st.appearances >= 4 && st.avgRating < 6.5 && st.goals + st.assists <= 1,
        )
        .sort((a, b) => a.st.avgRating - b.st.avgRating)[0];
  if (impactNewcomer) {
    const { p, st } = impactNewcomer;
    const nm = formatPlayerRecordName(p);
    const statPhrase = buildStatPhrase(p, st);
    const joinRound = newcomerRoundById.get(p.id) ?? 0;
    beats.push({
      order: joinRound > 0 ? joinRound + 0.55 : 6.5,
      priority: 73,
      highlight: {
        kind: 'turning_point',
        period: joinRound > 0 ? `${joinRound}R 합류` : '개막 전 합류',
        tag: '이적생 활약',
        title: `${nm}, 새 팀에서 제 몫`,
        detail: pickVariant(
          seasonPool(
            [
              `새로 온 ${nm}의 이번 시즌 기록은 ${statPhrase}. 데려온 보람이 있었다.`,
              `${josa(nm, '이/가')} 와서 그 자리 걱정을 덜었다. 새 팀에서 남긴 기록은 ${statPhrase}.`,
              `영입 명단을 다시 봐도 ${nm} 이름에서 눈이 멈춘다. ${statPhrase}.`,
              `새 유니폼이 잘 맞았다. ${josa(nm, '은/는')} ${josa(statPhrase, '을/를')} 남겼다.`,
            ],
            seasonNumber,
            {
              2: [
                `두 번째 시즌에 데려온 ${josa(nm, '이/가')} 제 몫을 했다. ${statPhrase}.`,
              ],
              3: [
                `마지막 시즌에 합류한 ${josa(nm, '은/는')} 빈자리를 제대로 채웠다. ${statPhrase}.`,
              ],
            },
          ),
          `${storySeed}:newcomer:hit:${p.id}`,
        ),
        metric: `평점 ${st.avgRating.toFixed(2)}`,
      },
    });
  } else if (strugglingNewcomer) {
    const { p, st } = strugglingNewcomer;
    const nm = formatPlayerRecordName(p);
    const r = st.avgRating.toFixed(2);
    beats.push({
      order: halfRound - 1.2,
      priority: 64,
      highlight: {
        kind: 'setback',
        period: '시즌 중반',
        tag: '적응기',
        title: `${nm}, 적응에 걸린 시간`,
        detail: pickVariant(
          [
            `새로 온 ${josa(nm, '은/는')} ${st.appearances}경기에서 평균 평점 ${r}에 그쳤다. 동료들과 발을 맞출 시간이 더 필요했다.`,
            `모든 영입이 바로 통하는 건 아니다. ${nm}의 기록은 ${st.appearances}경기 평균 평점 ${r}.`,
            `${nm}에게는 쉽지 않은 시즌이었다. ${st.appearances}경기 평균 평점 ${r}, 아직 보여 줄 것이 더 있는 선수다.`,
          ],
          `${storySeed}:newcomer:adapt:${p.id}`,
        ),
        metric: `평점 ${r}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 10D) v11.3 Youth Academy graduates featuring for the first team
  // ---------------------------------------------------------------------------
  const youthRows = withStats(squad.filter((p) => p.isYouthAcademy))
    .filter(({ st }) => st.appearances >= 1)
    .sort((a, b) => b.st.appearances - a.st.appearances);
  if (youthRows.length > 0) {
    const { p, st } = youthRows[0];
    const nm = formatPlayerRecordName(p);
    const firstLeague = sortedLeagueMatches.find((m) =>
      m.playerRatings.some((r) => r.playerId === p.id),
    );
    const firstRound = firstLeague?.round;
    const hasGa = st.goals + st.assists > 0;
    const youthDetail =
      youthRows.length >= 2
        ? pickVariant(
            [
              `${joinPair(nm, formatPlayerRecordName(youthRows[1].p))} 등 유스 출신 ${youthRows.length}명이 1군에서 뛰었다. 가장 많이 나온 선수는 ${st.appearances}경기를 뛴 ${endWas(nm)}.`,
              `아카데미 문이 1군으로 이어진 시즌이었다. ${josa(nm, '을/를')} 포함해 유스 출신 ${youthRows.length}명이 경기에 나섰다.`,
            ],
            `${storySeed}:youth:multi`,
          )
        : pickVariant(
            [
              `유스 아카데미 출신 ${josa(nm, '이/가')} 1군 경기에 나섰다.${firstRound ? ` 이번 시즌 첫 출전은 ${firstRound}라운드.` : ''} 시즌이 끝났을 때 출전 기록은 ${st.appearances}경기였다.`,
              `1군 명단에 아카데미 출신 ${nm}의 이름이 올랐다. ${st.appearances}경기${hasGa ? `, ${goalAssistText(st.goals, st.assists)}` : ''}. 직접 키운 선수의 기록이다.`,
              `직접 키운 ${josa(nm, '이/가')} 1군에서 ${st.appearances}경기를 뛰었다${hasGa ? `(${goalAssistText(st.goals, st.assists)})` : ''}.`,
            ],
            `${storySeed}:youth:solo:${p.id}`,
          );
    beats.push({
      order: firstRound ? firstRound + 0.48 : halfRound + 0.6,
      priority: 69,
      highlight: {
        kind: 'turning_point',
        period: firstRound ? `${firstRound}R` : '시즌 중',
        tag: '유스 출신',
        title:
          youthRows.length >= 2
            ? `유스 출신 ${youthRows.length}명, 1군에서 뛰다`
            : `아카데미 출신 ${nm}, 1군에서 ${st.appearances}경기`,
        detail: youthDetail,
        metric: `${st.appearances}경기`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 11) Greatest Comeback & Biggest Win across all competitions
  // ---------------------------------------------------------------------------
  let bestComeback: {
    match: MatchResult;
    deficit: number;
    ug: number;
    og: number;
    htU: number;
    htO: number;
    oppName: string;
  } | null = null;
  let biggestWin: {
    match: MatchResult;
    margin: number;
    ug: number;
    og: number;
    oppName: string;
  } | null = null;

  for (const m of allMatches) {
    if (usedMatchIds.has(m.fixtureId)) continue;
    const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
    if (
      info.ug > info.og &&
      typeof info.htU === 'number' &&
      typeof info.htO === 'number' &&
      info.htO > info.htU
    ) {
      const deficit = info.htO - info.htU;
      const bonus = m.competition === 'ucl' ? 0.5 : m.competition === 'cup' ? 0.3 : 0;
      const prevScore = bestComeback
        ? bestComeback.deficit +
          (bestComeback.match.competition === 'ucl'
            ? 0.5
            : bestComeback.match.competition === 'cup'
              ? 0.3
              : 0)
        : -1;
      if (deficit + bonus > prevScore) {
        bestComeback = {
          match: m,
          deficit,
          ug: info.ug,
          og: info.og,
          htU: info.htU,
          htO: info.htO,
          oppName: info.oppName,
        };
      }
    }
    if (info.ug > info.og) {
      const margin = info.ug - info.og;
      if (
        !biggestWin ||
        margin > biggestWin.margin ||
        (margin === biggestWin.margin && info.ug > biggestWin.ug)
      ) {
        biggestWin = {
          match: m,
          margin,
          ug: info.ug,
          og: info.og,
          oppName: info.oppName,
        };
      }
    }
  }

  if (bestComeback) {
    usedMatchIds.add(bestComeback.match.fixtureId);
    const scorers = groupScorerEntries(formatGoalScorerList(bestComeback.match, userClubId), 3);
    const scorerParen = scorers.length > 0 ? `(${scorers.join(', ')})` : '';
    const compTag = matchLabel(bestComeback.match);
    const cbOrder = calendarOrder(bestComeback.match) + 0.4;
    const cbHt = `${bestComeback.htU}-${bestComeback.htO}`;
    const cbScore = `${bestComeback.ug}-${bestComeback.og}`;
    const cbDetail =
      bestComeback.deficit >= 2
        ? pickVariant(
            [
              `전반을 ${josa(cbHt, '으로/로')} 끌려간 채 마쳤다. 하프타임이 지나자 다른 팀이 됐고, 경기는 ${josa(`${cbScore}${scorerParen}`, '으로/로')} 뒤집혔다.`,
              `전반이 끝났을 때 전광판은 ${endWas(cbHt)}. 경기가 끝났을 때는 ${cbScore}${scorerParen}, 이긴 쪽이 바뀌어 있었다.`,
              `전반 ${cbHt}, 후반에는 다른 경기가 됐다. 끌려가던 ${bestComeback.oppName}전은 ${josa(`${cbScore}${scorerParen}`, '으로/로')} 뒤집혔다.`,
              `${bestComeback.deficit}골 차로 지고 있었다. 하프타임 뒤에 ${bestComeback.ug - bestComeback.htU}골을 몰아넣어 ${josa(bestComeback.oppName, '을/를')} ${josa(cbScore, '으로/로')} 이겼다${scorerParen}.`,
            ],
            `${storySeed}:cb:big:${bestComeback.match.round}`,
          )
        : pickVariant(
            [
              `${josa(cbHt, '으로/로')} 뒤진 채 전반을 마쳤지만 결과는 ${cbScore} 역전승이었다${scorerParen}.`,
              `먼저 끌려간 경기였다. 서두르지 않고 따라붙어 ${bestComeback.oppName}전을 ${josa(`${cbScore}${scorerParen}`, '으로/로')} 이겼다.`,
              `뒷심으로 잡은 경기였다. ${bestComeback.oppName}전 전반 ${cbHt}, 최종 ${cbScore}${scorerParen}.`,
              `후반에 승부를 뒤집었다. ${bestComeback.oppName}전은 ${josa(cbHt, '으로/로')} 끌려가다 ${josa(cbScore, '으로/로')} 이겼다${scorerParen}.`,
            ],
            `${storySeed}:cb:std:${bestComeback.match.round}`,
          );
    beats.push({
      order: cbOrder,
      priority: 83,
      highlight: {
        kind: 'comeback',
        period: compTag,
        tag: bestComeback.deficit >= 2 ? '대역전승' : '역전승',
        title: `${compTag} ${bestComeback.oppName}전, 전반 ${cbHt}에서 ${cbScore} 승리`,
        detail: cbDetail,
        metric: `전반 ${cbHt}`,
      },
    });
  }

  if (
    biggestWin &&
    biggestWin.margin >= 3 &&
    !usedMatchIds.has(biggestWin.match.fixtureId)
  ) {
    usedMatchIds.add(biggestWin.match.fixtureId);
    const scorers = groupScorerEntries(formatGoalScorerList(biggestWin.match, userClubId), 3);
    const scorerParen = scorers.length > 0 ? `(${scorers.join(', ')})` : '';
    const compTag = matchLabel(biggestWin.match);
    const bwOrder = calendarOrder(biggestWin.match) + 0.35;
    const bwScore = `${biggestWin.ug}-${biggestWin.og}`;
    const bwDetail = pickVariant(
      [
        `${josa(biggestWin.oppName, '을/를')} 상대로 ${biggestWin.ug}골을 넣었다${scorerParen}. ${biggestWin.margin}골 차 승리였다.`,
        `차는 대로 들어간 날이었다. ${biggestWin.oppName} 골문을 ${biggestWin.ug}번 열었다${scorerParen}.`,
        `${biggestWin.oppName}전 ${bwScore}${scorerParen}. 처음부터 끝까지 한쪽으로 기운 경기였다.`,
        `골 잔치였다. ${biggestWin.oppName}전 ${bwScore}${scorerParen}, 뭘 해도 되는 날이었다.`,
        `이 팀의 공격이 잘 풀리면 어떤 모습인지 ${biggestWin.oppName}전이 보여 줬다. 결과는 ${bwScore}${scorerParen}.`,
      ],
      `${storySeed}:bw:${biggestWin.match.round}`,
    );
    beats.push({
      order: bwOrder,
      priority: 72,
      highlight: {
        kind: 'best_match',
        period: compTag,
        tag: '시원한 대승',
        title: `${compTag} ${biggestWin.oppName}전 ${bwScore} 승리`,
        detail: bwDetail,
        metric: `${biggestWin.margin}골 차`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 11B) Clean Sheet Iron Wall Run (3+ consecutive league shutouts)
  // ---------------------------------------------------------------------------
  if (sortedLeagueMatches.length >= 6) {
    let curCs = 0;
    let curCsStart = 0;
    let maxCs = 0;
    let bestCsStart = 0;
    let bestCsEnd = 0;
    for (const m of sortedLeagueMatches) {
      const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
      if (info.og === 0) {
        if (curCs === 0) curCsStart = m.round;
        curCs += 1;
        if (curCs > maxCs) {
          maxCs = curCs;
          bestCsStart = curCsStart;
          bestCsEnd = m.round;
        }
      } else {
        curCs = 0;
      }
    }
    if (maxCs >= 3) {
      const defLabel =
        defenseLineNames.length >= 2
          ? `${joinPair(defenseLineNames[0], defenseLineNames[1])} 중심의 수비`
          : defAnchorStat
            ? `${josa(defAnchorStat.playerName, '이/가')} 버틴 뒷문`
            : '수비 라인';
      const csDetail = pickVariant(
        [
          `${bestCsStart}라운드부터 ${bestCsEnd}라운드까지 ${maxCs}경기 연속 무실점. ${josa(defLabel, '이/가')} 흔들리지 않았다.`,
          `${bestCsStart}R~${bestCsEnd}R ${maxCs}경기에서 한 골도 내주지 않았다. 앞선에서 한 골만 넣으면 이기던 시기였다.`,
          `상대 팀 득점 칸이 ${maxCs}경기 연속 0이었다(${bestCsStart}R~${bestCsEnd}R). 그때 벌어 둔 승점이 컸다.`,
          `골문 앞에 벽이 하나 더 있는 것 같았다. ${bestCsStart}R부터 ${bestCsEnd}R까지 ${maxCs}경기 실점은 0.`,
        ],
        `${storySeed}:cs:${bestCsStart}`,
      );
      beats.push({
        order: bestCsStart + 0.32,
        priority: maxCs >= 4 ? 79 : 71,
        highlight: {
          kind: 'streak',
          period: `${bestCsStart}R ~ ${bestCsEnd}R`,
          tag: '무실점 행진',
          title: `${bestCsStart}R~${bestCsEnd}R ${maxCs}경기 연속 클린시트`,
          detail: csDetail,
          metric: `${maxCs}경기 무실점`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 11C) Late-Goal Thriller (85'+ decisive match-winning goal)
  // ---------------------------------------------------------------------------
  let lateWinner: {
    match: MatchResult;
    minute: number;
    scorerName: string;
    ug: number;
    og: number;
    oppName: string;
  } | null = null;
  for (const m of allMatches) {
    if (usedMatchIds.has(m.fixtureId)) continue;
    const info = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
    if (info.outcome !== 'W' || info.ug - info.og !== 1) continue;
    // The last goal of a one-goal win is the winner, unless an opponent put it in for us
    const userGoalsEv = getAllMatchEvents(m).filter(
      (e) => e.type === 'goal' && e.teamId === userClubId && e.scorerName,
    );
    const lastEv = userGoalsEv[userGoalsEv.length - 1];
    if (lastEv && lastEv.minute >= 85 && !lastEv.isOwnGoal) {
      if (!lateWinner || lastEv.minute > lateWinner.minute) {
        lateWinner = {
          match: m,
          minute: lastEv.minute,
          scorerName: lastEv.scorerName!,
          ug: info.ug,
          og: info.og,
          oppName: info.oppName,
        };
      }
    }
  }
  if (lateWinner) {
    usedMatchIds.add(lateWinner.match.fixtureId);
    const compTag = matchLabel(lateWinner.match);
    const lwOrder = calendarOrder(lateWinner.match) + 0.38;
    const lwDetail = pickVariant(
      [
        `${lateWinner.minute}분, ${josa(lateWinner.scorerName, '이/가')} 결승골을 넣었다. ${lateWinner.oppName}전 ${lateWinner.ug}-${lateWinner.og} 승리였다.`,
        `${compTag} ${lateWinner.oppName}전 ${lateWinner.minute}분, ${lateWinner.scorerName}의 슛이 들어갔다. 경기장이 뒤집어졌다.`,
        `포기한 선수는 없었다. ${lateWinner.minute}분에 나온 ${lateWinner.scorerName}의 골로 ${josa(lateWinner.oppName, '을/를')} ${josa(`${lateWinner.ug}-${lateWinner.og}`, '으로/로')} 이겼다.`,
        `시계가 ${lateWinner.minute}분을 가리킬 때 ${josa(lateWinner.scorerName, '이/가')} 해결했다. ${lateWinner.oppName}전 ${lateWinner.ug}-${lateWinner.og}, 남은 시간은 얼마 없었다.`,
      ],
      `${storySeed}:late:${lateWinner.match.round}`,
    );
    beats.push({
      order: lwOrder,
      priority: 76,
      highlight: {
        kind: 'comeback',
        period: compTag,
        tag: '극장골',
        title: `${compTag} ${lateWinner.oppName}전 ${lateWinner.minute}분 ${lateWinner.scorerName} 결승골`,
        detail: lwDetail,
        metric: `${lateWinner.ug}-${lateWinner.og}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 12) Domestic Cup: Title, Heartbreaking Final Loss, OR Early Exit (Task 3)
  // ---------------------------------------------------------------------------
  if (input.cup && input.userCupMatchHistory.length > 0) {
    if (cupFinalMatch) {
      const info = getMatchOutcomeForUser(
        cupFinalMatch,
        userClubId,
        clubsById,
        input.userClubName,
      );
      const scorers = groupScorerEntries(formatGoalScorerList(cupFinalMatch, userClubId), 3);
      const hasPk = Boolean(cupFinalMatch.extraTime?.penalties);
      const cupName = input.cup.meta.koreanName;
      const cupScore = `${info.ug}-${info.og}`;
      const cupScorers = scorers.length > 0 ? `(${scorers.join(', ')})` : '';
      const cupLossScore = hasPk ? `${cupScore} 뒤 승부차기에서` : josa(cupScore, '으로/로');
      beats.push({
        order: calendarOrder({ competition: 'cup', round: 4 }) + 0.39,
        priority: 88,
        highlight: {
          kind: cupWon ? 'cup_final' : 'setback',
          period: `${cupName} 결승`,
          tag: cupWon ? '컵대회 우승' : '컵 준우승',
          title: `${cupName} 결승 ${info.oppName}전 ${cupScore}${hasPk ? ' (승부차기)' : ''}`,
          detail: `${cupWon
            ? hasPk
              ? pickVariant(
                  [
                    `승부차기까지 가서 ${josa(info.oppName, '을/를')} 꺾고 ${cupName} 트로피를 들었다.`,
                    `120분으로는 부족했다. 승부차기에서 ${josa(info.oppName, '을/를')} 넘고 ${cupName} 우승을 차지했다.`,
                    `승부차기가 끝나자 선수들이 골키퍼에게 달려갔다. ${cupName} 우승컵은 ${input.userClubName}의 것이었다.`,
                  ],
                  `${storySeed}:cupfin:pk`,
                )
              : pickVariant(
                  seasonPool(
                    [
                      `결승에서 ${josa(info.oppName, '을/를')} ${josa(cupScore, '으로/로')} 이겼다${cupScorers}. ${cupName} 우승이었다.`,
                      `지면 끝나는 경기를 또 이겼다. 결승 ${info.oppName}전 ${cupScore}${cupScorers}, ${cupName} 트로피를 들었다.`,
                      `종료 휘슬이 울리자 벤치가 모두 뛰쳐나갔다. ${josa(info.oppName, '을/를')} ${josa(cupScore, '으로/로')} 꺾고 ${cupName} 정상에 섰다.`,
                    ],
                    seasonNumber,
                    {
                      1: [`첫 시즌부터 결승에 올라 우승까지 했다. ${josa(info.oppName, '을/를')} ${josa(cupScore, '으로/로')} 누르고 ${cupName} 트로피를 들었다.`],
                      3: [`마지막 시즌, 결승까지 가서 ${josa(info.oppName, '을/를')} ${josa(cupScore, '으로/로')} 이겼다${cupScorers}. ${cupName} 우승이 3년 기록에 더해졌다.`],
                    },
                  ),
                  `${storySeed}:cupfin:win`,
                )
            : pickVariant(
                [
                  `결승까지 올랐지만 ${info.oppName}에 ${cupLossScore} 졌다. 우승컵은 반대편으로 갔다.`,
                  `트로피까지 한 경기가 남아 있었다. 결승에서 ${info.oppName}에 ${cupLossScore} 막혔다.`,
                  `시상대 옆에서 상대가 우승컵을 드는 걸 지켜봤다. ${cupName} 결승에서 ${info.oppName}에 ${cupLossScore} 졌다.`,
                ],
                `${storySeed}:cupfin:lose`,
              )}${halftimeNote(info)}`,
          metric: cupWon ? '우승' : '준우승',
        },
      });
    } else if (!cupWon && lastCupMatch) {
      // Capture painful early cup elimination!
      const info = getMatchOutcomeForUser(
        lastCupMatch,
        userClubId,
        clubsById,
        input.userClubName,
      );
      if (info.outcome === 'L') {
        const stageLabel = matchLabel(lastCupMatch);
        const exitTurn = halftimeNote(info);
        beats.push({
          order: calendarOrder({ competition: 'cup', round: lastCupMatch.round || 1 }) + 0.39,
          // A heavy or squandered exit is one of the season's worst nights, not a footnote
          priority: exitTurn || info.og - info.ug >= 3 ? 86 : 77,
          highlight: {
            kind: 'setback',
            period: stageLabel,
            tag: '컵대회 탈락',
            title: `${stageLabel} ${info.oppName}전 ${info.ug}-${info.og}${info.lostOnPk ? ' (승부차기)' : ''} 탈락`,
            detail: `${pickVariant(
              [
                `${input.cup.meta.koreanName}에서는 ${josa(info.oppName, '을/를')} 넘지 못했다. 컵대회 일정은 여기까지였다.`,
                `${input.cup.meta.koreanName} 도전은 ${info.oppName}전 ${info.ug}-${info.og}${info.lostOnPk ? '(승부차기)' : ''}에서 끝났다. 한 번 지면 다음이 없는 대회였다.`,
                `${info.oppName}에 덜미를 잡혔다. ${input.cup.meta.koreanName} 대진표에서 이름이 지워졌다.`,
              ],
              `${storySeed}:cupexit`,
            )}${exitTurn}`,
            metric: '탈락',
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 13) League Climax: Title Clinch / Underdog Finish / Bittersweet Miss
  // ---------------------------------------------------------------------------
  if (clinch && userRow) {
    const scorers = groupScorerEntries(formatGoalScorerList(clinch.match, userClubId), 3);
    const clinchScore = `${clinch.userGoals}-${clinch.oppGoals}${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}`;
    // The title can be settled by a draw or even a defeat when the chasers slip
    const clinchBy =
      clinch.userGoals < clinch.oppGoals
        ? `${clinchScore} 패배에도`
        : josa(clinchScore, '으로/로');
    const roundsLeft = input.totalRounds - clinch.round;
    const runnerUp = input.standings[1];
    const gap = runnerUp ? userRow.points - runnerUp.points : 0;
    const titleClause =
      userRow.lost === 0
        ? ` ${userRow.won}승 ${userRow.drawn}무, 한 번도 지지 않은 우승이었다.`
        : !runnerUp
          ? ''
          : gap > 0
            ? ` 2위 ${josa(runnerUp.teamName, '와/과')} 승점 ${gap}점 차였다.`
            : ` 2위 ${josa(runnerUp.teamName, '와/과')} 승점은 같았지만 ${levelPointsTiebreak(userRow, runnerUp)}에서 앞섰다.`;
    beats.push({
      order: clinch.round + 0.5,
      priority: 96,
      highlight: {
        kind: 'title_match',
        period: clinch.isFinalDay ? `최종전 (${clinch.round}R)` : `${clinch.round}R`,
        tag: userRow.lost === 0 ? '무패 우승' : clinch.isFinalDay ? '최종전 우승' : '조기 우승',
        title: `${clinch.round}R ${clinch.opponentName}전 ${clinch.userGoals}-${clinch.oppGoals}, ${input.leagueName} 우승`,
        detail: `${pickVariant(
          seasonPool(
            [
              clinch.isFinalDay
                ? `우승은 마지막 라운드에서야 정해졌다. ${clinch.opponentName}전 ${clinchScore}, ${input.leagueName} 트로피의 주인이 그날 가려졌다.`
                : `${roundsLeft}경기를 남기고 ${input.leagueName} 우승을 확정했다. ${clinch.opponentName}전 ${clinchScore}, 더는 따라올 팀이 없었다.`,
              `${clinch.isFinalDay ? '최종전 휘슬이 울릴 때까지 누구도 장담하지 못했다' : `${clinch.round}라운드에 계산이 끝났다`}. ${clinch.opponentName}전 ${clinchScore}. ${input.leagueName} 우승팀 자리에 ${input.userClubName}의 이름이 올랐다.`,
              `${clinch.round}라운드 ${clinch.opponentName}전 ${clinchScore}. 종료 휘슬과 함께 선수들이 그라운드 한가운데로 뛰었다. ${input.leagueName} 우승이었다.`,
            ],
            seasonNumber,
            {
              1: [`첫 시즌에 우승까지 갔다. ${clinch.round}라운드 ${clinch.opponentName}전 ${clinchScore}, ${input.leagueName} 우승을 확정한 경기였다.`],
              2: isTitleDefense
                ? [`지난 시즌 챔피언이 이번에도 챔피언이었다. ${clinch.round}라운드 ${clinch.opponentName}전 ${clinchBy} ${input.leagueName} 타이틀을 지켰다.`]
                : [`두 번째 시즌에 우승컵이 왔다. ${clinch.round}라운드 ${clinch.opponentName}전 ${clinchBy} ${input.leagueName} 우승을 확정했다.`],
              3: [`마지막 시즌을 ${input.leagueName} 우승으로 끝냈다. ${clinch.round}라운드 ${clinch.opponentName}전 ${clinchScore}, 그 경기에서 우승이 정해졌다.`],
            },
          ),
          `${storySeed}:clinch`,
        )}${halftimeNote(getMatchOutcomeForUser(clinch.match, userClubId, clubsById, input.userClubName))}${titleClause}`,
        metric: `1위, ${userRow.points}점`,
      },
    });
  } else if (finalRank > 0 && userRow) {
    const rankDelta =
      typeof expectedRank === 'number' ? expectedRank - finalRank : 0;
    const leader = input.standings[0];
    const gapToFirst = leader ? leader.points - userRow.points : 0;
    // A title is told as a title, however low the forecast was
    if (rankDelta >= 3 && finalRank !== 1) {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 92,
        highlight: {
          kind: 'overachieve',
          period: '리그 종료',
          tag: '예상 밖의 순위',
          title: `예상 ${expectedRank}위, 최종 ${finalRank}위`,
          detail: `개막 전 예상은 ${expectedRank}위였다. 승점 ${userRow.points}점(${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패)을 모아 ${input.leagueName} ${finalRank}위로 마쳤다.`,
          metric: `+${rankDelta}계단`,
        },
      });
    } else if (finalRank === 1) {
      const runnerUp = input.standings[1];
      const gap = runnerUp ? userRow.points - runnerUp.points : 0;
      const gapBy =
        gap > 0 || !runnerUp
          ? `승점 ${gap}점 차로`
          : `${levelPointsTiebreak(userRow, runnerUp)} 차이로`;
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 96,
        highlight: {
          kind: 'title_match',
          period: '리그 종료',
          tag: userRow.lost === 0 ? '무패 우승' : '리그 우승',
          title: `${input.leagueName} 우승 (${userRow.points}점, ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패)`,
          detail: `${
            userRow.lost === 0
              ? `${input.leagueName}에서 한 번도 지지 않고 우승했다.`
              : runnerUp
                ? pickVariant(
                    seasonPool(
                      [
                        `2위 ${josa(runnerUp.teamName, '을/를')} ${gapBy} 따돌리고 ${isTitleDefense ? '다시 한번 ' : ''}${input.leagueName} 트로피를 들었다.`,
                        `가장 가까이 따라온 팀은 ${endWas(runnerUp.teamName)}. ${gapBy} 앞서 ${input.leagueName} 우승을 차지했다.`,
                        `${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패, 승점 ${userRow.points}점. ${josa(runnerUp.teamName, '을/를')} ${gapBy} 누르고 ${input.leagueName} 1위로 마쳤다.`,
                      ],
                      seasonNumber,
                      {
                        1: [`첫 시즌에 바로 ${input.leagueName} 우승을 했다. 2위 ${josa(runnerUp.teamName, '을/를')} ${gapBy} 제쳤다.`],
                        2: isTitleDefense
                          ? [`이번에도 맨 위였다. 2위 ${josa(runnerUp.teamName, '을/를')} ${gapBy} 제치고 ${input.leagueName} 타이틀을 지켰다.`]
                          : [`두 번째 시즌, ${josa(runnerUp.teamName, '을/를')} ${gapBy} 제치고 ${input.leagueName} 챔피언이 됐다.`],
                        3: [`마지막 시즌 순위표 맨 윗줄에 ${input.userClubName}의 이름이 걸렸다. 2위 ${josa(runnerUp.teamName, '을/를')} ${gapBy} 앞섰다.`],
                      },
                    ),
                    `${storySeed}:league:champ`,
                  )
                : `${input.leagueName} 1위로 시즌을 마쳤다.`
          }${rankDelta >= 3 ? ` 개막 전 예상은 ${expectedRank}위였다.` : ''}`,
          metric: `골 득실 ${userRow.goalDifference >= 0 ? '+' : ''}${userRow.goalDifference}`,
        },
      });
    } else if (finalRank === 2 && gapToFirst <= 4 && leader) {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 92,
        highlight: {
          kind: 'setback',
          period: '리그 종료',
          tag: '준우승',
          title:
            gapToFirst > 0
              ? `${input.leagueName} 2위, ${josa(leader.teamName, '와/과')} ${gapToFirst}점 차`
              : `${input.leagueName} 2위, ${josa(leader.teamName, '와/과')} 승점 동률`,
          detail:
            gapToFirst > 0
              ? `끝까지 따라붙었지만 승점 ${gapToFirst}점이 모자랐다. ${userRow.points}점(${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패), 최종 2위였다.`
              : `승점은 같았지만 ${levelPointsTiebreak(userRow, leader)}에서 밀렸다. ${userRow.points}점(${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패), 최종 2위였다.`,
          metric: `2위, ${userRow.points}점`,
        },
      });
    } else if (rankDelta <= -3 && typeof expectedRank === 'number') {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 90,
        highlight: {
          kind: 'setback',
          period: '리그 종료',
          tag: '기대 이하',
          title: `${input.leagueName} ${finalRank}위 (예상 ${expectedRank}위)`,
          detail: `개막 전 예상은 ${expectedRank}위였다. 최종 성적은 ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패(${userRow.points}점), 기대에 닿지 못했다.`,
          metric: `${finalRank}위, ${userRow.points}점`,
        },
      });
    } else {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 88,
        highlight: {
          kind: 'overachieve',
          period: '리그 종료',
          tag: finalRank <= 4 ? 'UCL 진출권' : '최종 순위',
          title: `${input.leagueName} ${finalRank}위 (${userRow.points}점)`,
          detail: `${userRow.played}경기를 ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패(골 득실 ${userRow.goalDifference >= 0 ? '+' : ''}${userRow.goalDifference})로 마쳤다. ${finalRank <= 4 ? '4위 안에 들어 챔피언스리그 진출권을 땄다.' : `순위표의 자리는 ${finalRank}위였다.`}`,
          metric: `${userRow.points}점`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 14) UEFA Champions League: Deep Run, Final, OR Painful Exit (Task 3)
  // ---------------------------------------------------------------------------
  if (input.ucl && input.ucl.userParticipated !== false) {
    /** '1차전 1-2, 2차전 0-2. ' (empty when the save no longer holds both legs) */
    const legLine = (tie: UclKnockoutTie): string => {
      const legs = uclLegs(tie);
      if (legs.length < 2) return '';
      const [l1, l2] = legs.map((m) => {
        const i = getMatchOutcomeForUser(m, userClubId, clubsById, input.userClubName);
        return `${i.ug}-${i.og}`;
      });
      return `1차전 ${l1}, 2차전 ${l2}. `;
    };
    const sfTie = input.ucl.ties.sf.find(
      (t) => t.teamAId === userClubId || t.teamBId === userClubId,
    );
    if (sfTie && sfTie.winnerId === userClubId) {
      const oppId = sfTie.teamAId === userClubId ? sfTie.teamBId : sfTie.teamAId;
      const oppName = getTeamDisplayName(oppId, clubsById, input.userClubName);
      const userAgg =
        sfTie.teamAId === userClubId ? sfTie.aggTeamA : sfTie.aggTeamB;
      const oppAgg =
        sfTie.teamAId === userClubId ? sfTie.aggTeamB : sfTie.aggTeamA;
      beats.push({
        order: calendarOrder({ competition: 'ucl', round: 16 }) + 0.1,
        priority: 85,
        highlight: {
          kind: 'turning_point',
          period: 'UCL 4강',
          tag: 'UCL 결승 진출',
          title: `챔피언스리그 4강, ${oppName}전 합산 ${userAgg}-${oppAgg}`,
          detail:
            userAgg === oppAgg
              ? `${legLine(sfTie)}합산 점수는 같았지만 ${
                  sfTie.decidedBy === 'penalties'
                    ? '승부차기에서 '
                    : sfTie.decidedBy === 'away_goals'
                      ? '원정 골에서 앞서 '
                      : ''
                }${josa(oppName, '을/를')} 제치고 챔피언스리그 결승에 올랐다.`
              : `${legLine(sfTie)}${sfTie.decidedBy === 'et' ? '연장 끝에 ' : ''}${josa(oppName, '을/를')} 꺾고 챔피언스리그 결승에 올랐다.`,
          metric: `합산 ${userAgg}-${oppAgg}`,
        },
      });
    }

    if (
      uclFinalMatch &&
      (uclFinalMatch.homeTeamId === userClubId ||
        uclFinalMatch.awayTeamId === userClubId)
    ) {
      const info = getMatchOutcomeForUser(
        uclFinalMatch,
        userClubId,
        clubsById,
        input.userClubName,
      );
      const userGoalsEv = getAllMatchEvents(uclFinalMatch).filter(
        (e) => e.type === 'goal' && e.teamId === userClubId,
      );
      const lastGoal = userGoalsEv[userGoalsEv.length - 1];
      const hasPenalties = Boolean(uclFinalMatch.extraTime?.penalties);
      const isLateDrama = Boolean(
        uclWon &&
          !hasPenalties &&
          info.ug - info.og === 1 &&
          lastGoal &&
          lastGoal.minute >= 80 &&
          !lastGoal.isOwnGoal,
      );
      const scorers = groupScorerEntries(formatGoalScorerList(uclFinalMatch, userClubId), 3);

      beats.push({
        order: calendarOrder({ competition: 'ucl', round: 16 }) + 0.7,
        priority: 97,
        highlight: {
          kind: uclWon ? 'ucl_final' : 'setback',
          period: 'UCL 결승',
          tag: uclWon ? (isLateDrama ? '결승전 극장골' : '유럽 챔피언') : 'UCL 준우승',
          title: `챔피언스리그 결승 ${info.oppName}전 ${info.ug}-${info.og}${hasPenalties ? ' (승부차기)' : ''}`,
          detail: uclWon
            ? hasPenalties
              ? `연장까지 치르고도 승부가 나지 않았다. 승부차기에서 ${josa(info.oppName, '을/를')} 꺾고 빅이어를 들었다.`
              : isLateDrama && lastGoal?.scorerName
                ? `${lastGoal.minute}분 ${lastGoal.scorerName}의 골로 ${josa(info.oppName, '을/를')} 꺾고 유럽 챔피언이 됐다.`
                : `${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 꺾고 빅이어를 들었다.${scorers.length > 0 ? ` 골은 ${scorers.join(', ')}.` : ''}`
            : `결승까지 올라갔지만 ${josa(info.oppName, '을/를')} 넘지 못했다. 빅이어는 바로 앞에 있었다.${halftimeNote(info)}`,
          metric: uclWon ? '우승' : '준우승',
        },
      });
    } else if (!uclWon && input.ucl.completed) {
      // Capture painful UCL knockout or League Phase elimination!
      const checkTieElim = (
        ties: UclTournamentState['ties']['sf'],
        stageName: string,
        secondLegRound: number,
      ) => {
        const tie = ties.find(
          (t) =>
            (t.teamAId === userClubId || t.teamBId === userClubId) &&
            t.winnerId &&
            t.winnerId !== userClubId,
        );
        if (!tie) return false;
        const oppId = tie.teamAId === userClubId ? tie.teamBId : tie.teamAId;
        const oppName = getTeamDisplayName(oppId, clubsById, input.userClubName);
        const userAgg = tie.teamAId === userClubId ? tie.aggTeamA : tie.aggTeamB;
        const oppAgg = tie.teamAId === userClubId ? tie.aggTeamB : tie.aggTeamA;
        beats.push({
          order: calendarOrder({ competition: 'ucl', round: secondLegRound }) + 0.45,
          priority: 87,
          highlight: {
            kind: 'setback',
            period: `UCL ${stageName}`,
            tag: 'UCL 탈락',
            title: `챔피언스리그 ${stageName}, ${oppName}에 합산 ${userAgg}-${oppAgg} 탈락`,
            detail:
              userAgg === oppAgg
                ? `${legLine(tie)}합산 점수는 같았지만 ${
                    tie.decidedBy === 'penalties'
                      ? '승부차기에서 졌다.'
                      : tie.decidedBy === 'away_goals'
                        ? '원정 골에서 밀렸다.'
                        : '다음 라운드는 상대의 몫이었다.'
                  } 유럽 일정은 여기까지였다.`
                : `${legLine(tie)}${tie.decidedBy === 'et' ? '연장까지 갔지만 ' : ''}${josa(oppName, '을/를')} 넘지 못했다. 유럽 일정은 여기까지였다.`,
            metric: `합산 ${userAgg}-${oppAgg}`,
          },
        });
        return true;
      };

      const capturedKo =
        checkTieElim(input.ucl.ties.sf, '4강', 16) ||
        checkTieElim(input.ucl.ties.qf, '8강', 14) ||
        checkTieElim(input.ucl.ties.r16, '16강', 12) ||
        checkTieElim(input.ucl.ties.playoff, '16강 플레이오프', 10);

      if (!capturedKo && input.userUclMatchHistory.length > 0) {
        const lpRank =
          input.ucl.standings.findIndex((r) => r.teamId === userClubId) + 1;
        if (lpRank > 24) {
          beats.push({
            order: calendarOrder({ competition: 'ucl', round: 8 }) + 0.45,
            priority: 84,
            highlight: {
              kind: 'setback',
              period: 'UCL 리그 페이즈',
              tag: 'UCL 탈락',
              title: `챔피언스리그 리그 페이즈 ${lpRank}위 탈락`,
              detail: `챔피언스리그 리그 페이즈를 ${lpRank}위로 마쳤다. 24위 안에 들지 못해 여기서 끝났다.`,
              metric: `${lpRank}위 탈락`,
            },
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 15) Epilogue: Retrospective Documentary Closing (7 Diverse Focus Branches!)
  // ---------------------------------------------------------------------------
  let epilogueTitle = '';
  let epilogueDetail = '';
  let epilogueMetric: string | undefined;
  const epiHash = stableHash(`${storySeed}:epi`);
  /** He appeared in nearly every match of the season, so "he was always there" is simply true. */
  const aceWasEverPresent = Boolean(aceStat && aceStat.appearances >= seasonMatchCount * 0.85);
  const gaPerMatch =
    userRow && userRow.played > 0 ? userRow.goalsAgainst / userRow.played : 99;

  if (isTreble) {
    epilogueTitle = pickVariant(
      [
        `${input.userClubName}, 트레블의 해`,
        `트로피 세 개를 든 ${input.userClubName}`,
        `${input.userClubName}, 리그와 컵과 유럽을 모두 이기다`,
      ],
      `${storySeed}:epi:treble_t`,
    );
    epilogueDetail = hadMajorCrisis
      ? pickVariant(
          [
            `쉬운 시즌은 아니었다. 그래도 끝나고 보니 ${input.leagueName}, ${input.cup?.meta.koreanName ?? '자국 컵'}, 챔피언스리그 트로피가 모두 여기 있었다.`,
            `힘든 고비를 넘기고 리그, 컵, 챔피언스리그에서 모두 우승했다. 다시 하라고 하면 고개를 저을 시즌이다.`,
          ],
          `${storySeed}:epi:treble_crisis`,
        )
      : aceStat
        ? pickVariant(
            [
              `${goalAssistText(aceStat.goals, aceStat.assists)}(평점 ${aceStat.avgRating.toFixed(2)})의 ${aceStat.playerName}, 그리고 함께 뛴 선수들이 트레블을 만들었다.`,
              `${aceStat.playerName}(${goalAssistText(aceStat.goals, aceStat.assists)})${josaOf(aceStat.playerName, '와/과')} 동료들이 세 개의 트로피를 가져왔다.`,
            ],
            `${storySeed}:epi:treble_ace`,
          )
        : `리그와 자국 컵, 챔피언스리그에서 모두 우승하고 시즌을 마쳤다.`;
    epilogueMetric = '트레블';
  } else if (hadCrisisRebound && (finalRank === 1 || uclWon || cupWon)) {
    epilogueTitle = pickVariant(
      seasonPool(
        [
          `고비를 넘기고 우승한 ${input.userClubName}`,
          `${input.userClubName}, 흔들린 뒤에 든 트로피`,
          `${input.userClubName}, 넘어졌다가 우승까지`,
        ],
        seasonNumber,
        {
          1: [`첫 시즌부터 고비도 우승도 겪은 ${input.userClubName}`, `${input.userClubName}의 첫해, 고비 다음에 트로피`],
          2: isTitleDefense
            ? finalRank === 1
              ? [`흔들렸지만 타이틀은 지킨 ${input.userClubName}`, `${input.userClubName}, 두 시즌 연속 리그 우승`]
              : []
            : [`두 번째 시즌, 고비 뒤에 온 트로피`, `${input.userClubName}, 2년 차에 든 우승컵`],
          3: [`마지막 시즌, 고비를 넘긴 ${input.userClubName}`, `${input.userClubName}의 마지막 시즌은 우승이었다`],
        },
      ),
      `${storySeed}:epi:reb_t`,
    );
    epilogueDetail = pickVariant(
      [
        `안 풀리던 때도 있었지만 끝에는 트로피가 있었다.`,
        `가장 힘들던 때를 넘긴 뒤 팀이 하나가 됐다. 그래서 더 반가운 우승컵이었다.`,
        `고비가 없던 시즌은 아니다. 그래서 우승컵이 더 무겁게 느껴졌다.`,
        `한때는 우승 이야기를 꺼내기 어려웠다. 그랬던 팀이 시상대에 올랐다.`,
      ],
      `${storySeed}:epi:rebound_win`,
    );
    epilogueMetric = finalRank === 1 ? '리그 우승' : uclWon ? 'UCL 우승' : '컵 우승';
  } else if (awakenedPlayers.length >= 2 && epiHash % 4 === 0) {
    const firstAwk = formatPlayerRecordName(awakenedPlayers[0]);
    const secondAwk = formatPlayerRecordName(awakenedPlayers[1]);
    epilogueTitle = `${joinPair(firstAwk, secondAwk)}, 각성한 시즌`;
    epilogueDetail = pickVariant(
      [
        `${joinPair(firstAwk, secondAwk)} 등 ${awakenedPlayers.length}명이 각성했다. 훈련장에서 보낸 시간이 경기에서 나온 한 해였다.`,
        `이름값보다 가능성을 봤다. 각성한 ${awakenedPlayers.length}명이 ${input.userClubName}의 시즌을 바꿨다.`,
      ],
      `${storySeed}:epi:awk`,
    );
    epilogueMetric = `각성 ${awakenedPlayers.length}명`;
  } else if (gaPerMatch <= 0.78 && userRow && epiHash % 4 === 1) {
    const anchorLabel =
      defenseLineNames.length >= 2
        ? joinPair(defenseLineNames[0], defenseLineNames[1])
        : defAnchorStat?.playerName ?? '수비진';
    epilogueTitle = `리그 ${userRow.goalsAgainst}실점, 문을 잠근 시즌`;
    epilogueDetail = pickVariant(
      [
        `${josa(anchorLabel, '을/를')} 앞세워 리그 ${userRow.played}경기에서 ${userRow.goalsAgainst}골만 내줬다.`,
        `화려하지는 않았다. 대신 ${josa(anchorLabel, '이/가')} 지킨 뒷문은 시즌이 끝날 때까지 쉽게 열리지 않았다.`,
      ],
      `${storySeed}:epi:def`,
    );
    epilogueMetric = `${userRow.goalsAgainst}실점`;
  } else if (attackDuoNames.length >= 2 && epiHash % 4 === 2) {
    epilogueTitle = `${joinPair(attackDuoNames[0], attackDuoNames[1])}의 시즌`;
    epilogueDetail = pickVariant(
      [
        `${joinPair(attackDuoNames[0], attackDuoNames[1])}. 시즌이 끝나고도 이 두 이름이 먼저 떠오른다.`,
        `${joinPair(attackDuoNames[0], attackDuoNames[1])}, 두 선수가 만든 골 장면이 이 시즌의 기억이 됐다.`,
      ],
      `${storySeed}:epi:duo`,
    );
    epilogueMetric = userRow ? `리그 ${userRow.goalsFor}골` : undefined;
  } else if (aceStat) {
    epilogueTitle = `시즌의 얼굴, ${aceStat.playerName}`;
    epilogueDetail = pickVariant(
      [
        `${aceStat.playerName}의 시즌 기록은 ${aceStat.appearances}경기 ${goalAssistText(aceStat.goals, aceStat.assists)}, 평균 평점 ${aceStat.avgRating.toFixed(2)}.${aceWasEverPresent ? ' 좋은 날에도 나쁜 날에도 그는 뛰고 있었다.' : ' 팀에서 가장 눈에 띈 기록이었다.'}`,
        ...(aceWasEverPresent
          ? [
              `잘 풀린 날도 안 풀린 날도 ${josa(aceStat.playerName, '은/는')} 그라운드에 있었다. ${goalAssistText(aceStat.goals, aceStat.assists)}, 평점 ${aceStat.avgRating.toFixed(2)}.`,
            ]
          : []),
        `올해 이 팀은 ${aceStat.playerName}의 팀이었다. ${aceStat.appearances}경기 평균 평점은 ${aceStat.avgRating.toFixed(2)}.`,
        `이 시즌을 이야기하면서 ${josa(aceStat.playerName, '을/를')} 빼놓을 수는 없다. ${goalAssistText(aceStat.goals, aceStat.assists)}, 평균 평점 ${aceStat.avgRating.toFixed(2)}.`,
        `시즌 영상을 한 편 만든다면 첫 장면은 ${aceStat.playerName}의 몫이다. ${aceStat.appearances}경기에서 ${josa(goalAssistText(aceStat.goals, aceStat.assists), '을/를')} 남겼다.`,
      ],
      `${storySeed}:epi:ace`,
    );
    epilogueMetric = `${goalAssistText(aceStat.goals, aceStat.assists)}`;
  } else {
    epilogueTitle = `${input.userClubName}의 시즌을 돌아보며`;
    epilogueDetail = pickVariant(
      [
        ...(userRow
          ? [
              `${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패. ${input.userClubName}의 한 시즌이 끝났다.`,
              `리그 ${userRow.played}경기에서 ${userRow.goalsFor}골을 넣고 ${userRow.goalsAgainst}골을 내줬다. ${input.userClubName}의 시즌 기록이다.`,
            ]
          : []),
        `${formatFormationText(input.formation)} 대형으로 치른 ${input.userClubName}의 한 시즌이 끝났다.`,
      ],
      `${storySeed}:epi:fallback`,
    );
  }

  const seasonCoda = buildSeasonEpilogueCoda({
    season: seasonNumber,
    isTitleDefense,
    wonLeague: finalRank === 1,
    wonAnyTrophy: finalRank === 1 || cupWon || uclWon,
    seed: storySeed,
  });
  if (seasonCoda) epilogueDetail = `${epilogueDetail} ${seasonCoda}`;

  beats.push({
    order: input.totalRounds + 10,
    priority: 100,
    highlight: {
      kind: isTreble ? 'epilogue' : hadCrisisRebound ? 'epilogue' : 'ace',
      period: '에필로그',
      tag: isTreble ? '트레블' : '시즌 회고',
      title: epilogueTitle,
      detail: epilogueDetail,
      metric: epilogueMetric,
    },
  });

  // Curate top 10 highest-priority beats, then sort strictly chronologically
  const curated =
    beats.length > 10
      ? [...beats]
          .sort((a, b) => b.priority - a.priority || a.order - b.order)
          .slice(0, 10)
          .sort((a, b) => a.order - b.order)
      : [...beats].sort((a, b) => a.order - b.order);

  const intro = generateCompactTeamIntro({
    clubName: input.userClubName,
    managerName: input.managerName,
    managerTraitId: input.managerTraitId,
    managerRating: input.managerRating,
    staffCoachId: input.staffCoachId,
    formation: input.formation,
    tactic: input.tactic,
    baseAvgOvr: input.baseAvgOvr,
    effectiveOvr: input.effectiveOvr,
    chemistry: input.chemistry,
    awakenedCount: awakenedPlayers.length,
    classicCount: classicPlayers.length,
    ffpTier: input.ffpTier,
    leagueName: input.leagueName,
    finalRank: finalRank > 0 ? finalRank : undefined,
    expectedRank,
    leaguePoints: userRow?.points,
    leaguePlayed: userRow?.played ?? input.totalRounds,
    goalsFor: userRow?.goalsFor,
    goalsAgainst: userRow?.goalsAgainst,
    losses: userRow?.lost,
    cupWon,
    cupName: input.cup?.meta.koreanName,
    uclWon,
    isTreble,
    aceName: aceStat?.playerName,
    aceGoals: aceStat?.goals,
    aceAssists: aceStat?.assists,
    awakenedNames: awakenedPlayers.map((p) => formatPlayerRecordName(p)),
    classicNames: classicPlayers.map((p) => formatPlayerRecordName(p)),
    defAnchorName:
      defAnchorStat?.playerName ??
      (defAnchorFallback ? formatPlayerRecordName(defAnchorFallback) : undefined),
    attackDuoNames,
    midfieldAxisNames,
    defenseLineNames,
    trioNames,
    rotationBenchContributors,
    lineupRotated,
    leagueSize: input.standings.length >= 10 ? input.standings.length : undefined,
    managerSynergyCount: computedManagerSynergyCount,
    hasCrisisRebound: hadCrisisRebound,
    coachJoinedMidSeason,
    seasonNumber,
    isTitleDefense,
    franchiseAwakenedNames: franchiseStarNames,
  });

  return {
    intro,
    highlights: curated.map((b) => b.highlight),
  };
}

// =============================================================================
// Fallback Story Resolvers for Archived HOF & Daily Ranking Entries
// =============================================================================

function isLegacyDryIntro(intro: string): boolean {
  return (
    intro.includes('으로 완성한 팀(') ||
    intro.includes('조합으로 시즌 색깔을 각인시켰다')
  );
}

/** '우승' result labels only — '준우승' also contains '우승'. */
function isWinLabel(label: string | undefined): boolean {
  return Boolean(label && label.includes('우승') && !label.includes('준우승'));
}

/** One line on where a Champions League run ended (labels come from `getUserUclResultLabel`). */
function describeUclStop(label: string): string {
  switch (label) {
    case '준우승':
      return '결승까지 올랐지만 우승컵은 상대에게 갔다.';
    case '4강':
    case '8강':
    case '16강':
    case '16강 플레이오프':
      return `챔피언스리그는 ${label}에서 멈췄다.`;
    case '리그 페이즈 탈락':
      return '챔피언스리그 리그 페이즈를 넘지 못했다.';
    case '진행 중':
      return '챔피언스리그 일정은 아직 남아 있다.';
    default:
      return '챔피언스리그에도 나갔지만 우승에는 닿지 못했다.';
  }
}


/**
 * Deterministically builds a TeamSeasonStory fallback for archived HallOfFameEntry
 * records created before `teamStory` was serialized (or upgrades legacy v9.5 dry intros).
 */
export function resolveHofTeamStory(entry: HallOfFameEntry): TeamSeasonStory {
  const existing = entry.teamStory;
  if (existing && existing.intro && !isLegacyDryIntro(existing.intro)) {
    return existing;
  }

  const allSquad = [...entry.starters, ...entry.bench];
  const awakened = allSquad.filter((p) => Boolean(p.awakening));
  const classics = allSquad.filter((p) => p.isLegend);
  const sortedByGA = [...allSquad].sort(
    (a, b) => b.goals + b.assists - (a.goals + a.assists) || b.avgRating - a.avgRating,
  );
  const topAce = sortedByGA[0];
  const attackDuoNames = sortedByGA
    .filter((p) => p.position === 'FW' || p.position === 'MF')
    .slice(0, 2)
    .map((p) => p.name);
  const midfieldAxisNames = [...allSquad]
    .filter((p) => p.position === 'MF')
    .sort((a, b) => b.avgRating - a.avgRating || b.ovr - a.ovr)
    .slice(0, 2)
    .map((p) => p.name);
  const defSorted = [...allSquad]
    .filter((p) => p.position === 'DF' || p.position === 'GK')
    .sort((a, b) => b.avgRating - a.avgRating || b.ovr - a.ovr);
  const defAnchor = defSorted[0];
  const defenseLineNames = defSorted.slice(0, 2).map((p) => p.name);
  const trioNames = [...allSquad]
    .sort((a, b) => b.avgRating - a.avgRating || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);

  const intro = generateCompactTeamIntro({
    clubName: entry.userClub.name,
    managerName: entry.managerName,
    managerTraitId: entry.managerTraitId,
    managerRating: entry.managerRating,
    staffCoachId: entry.staffCoachId,
    formation: entry.formation,
    tactic: entry.defaultTactic,
    baseAvgOvr: entry.teamAvgOvr,
    effectiveOvr:
      entry.avgSynergyOvrBonus !== undefined
        ? Math.round((entry.teamAvgOvr + entry.avgSynergyOvrBonus) * 10) / 10
        : undefined,
    chemistry: entry.chemistry,
    awakenedCount: awakened.length,
    classicCount: classics.length,
    ffpTier: entry.seasonScore.ffpTier,
    leagueName: entry.leagueKoreanName,
    finalRank: entry.finalLeagueRank,
    leaguePoints: entry.leaguePoints,
    leaguePlayed: entry.leagueTotalRounds,
    cupWon: entry.cupWon,
    cupName: entry.cupName,
    uclWon: entry.uclWon,
    isTreble: entry.isTreble,
    aceName: topAce?.name,
    aceGoals: topAce?.goals,
    aceAssists: topAce?.assists,
    awakenedNames: awakened.map((p) => p.name),
    classicNames: classics.map((p) => p.name),
    defAnchorName: defAnchor?.name,
    attackDuoNames,
    midfieldAxisNames,
    defenseLineNames,
    trioNames,
    managerSynergyCount: entry.managerSynergyCount,
  });

  const highlights: TeamStoryHighlight[] = [];
  const history = entry.matchHistory ?? [];

  // Records from before v12.91 call the last four "준결승", which also contains "결승"
  const uclFinal = history.find(
    (m) => m.competition === 'ucl' && currentStageLabel(m.label).includes('결승'),
  );
  const heavyLoss = [...history]
    .filter((m) => m.outcome === 'L' && m !== uclFinal)
    .sort(
      (a, b) =>
        b.oppGoals - b.userGoals - (a.oppGoals - a.userGoals) ||
        b.oppGoals - a.oppGoals,
    )[0];
  if (heavyLoss && heavyLoss.oppGoals - heavyLoss.userGoals >= 2) {
    highlights.push({
      kind: 'setback',
      period: currentStageLabel(heavyLoss.label),
      tag: '아픈 패배',
      title: `${currentStageLabel(heavyLoss.label)} ${heavyLoss.opponentName}전 ${heavyLoss.userGoals}-${heavyLoss.oppGoals} 패배`,
      detail: `${josa(heavyLoss.opponentName, '을/를')} 만나 ${josa(`${heavyLoss.userGoals}-${heavyLoss.oppGoals}`, '으로/로')} 졌다. 오래 남을 패배였다.`,
      metric: `${heavyLoss.userGoals}-${heavyLoss.oppGoals}`,
    });
  }

  const bigWin = [...history]
    .filter((m) => m.outcome === 'W' && m !== uclFinal)
    .sort(
      (a, b) =>
        b.userGoals - b.oppGoals - (a.userGoals - a.oppGoals) ||
        b.userGoals - a.userGoals,
    )[0];
  if (bigWin && bigWin.userGoals - bigWin.oppGoals >= 3) {
    highlights.push({
      kind: 'best_match',
      period: currentStageLabel(bigWin.label),
      tag: '시원한 대승',
      title: `${currentStageLabel(bigWin.label)} ${bigWin.opponentName}전 ${bigWin.userGoals}-${bigWin.oppGoals} 승리`,
      detail: `${josa(bigWin.opponentName, '을/를')} 상대로 ${bigWin.userGoals}골을 넣었다${bigWin.scorers.length > 0 ? `(${groupScorerEntries(bigWin.scorers, 3).join(', ')})` : ''}.`,
      metric: `${bigWin.userGoals - bigWin.oppGoals}골 차`,
    });
  }

  if (awakened.length > 0) {
    const topAwakened = [...awakened].sort(
      (a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0),
    )[0];
    const afterOvr =
      topAwakened.awakening!.originalOvr + topAwakened.awakening!.ovrGain;
    highlights.push({
      kind: 'awakening',
      period: '시즌 중',
      tag: '각성',
      title: `${topAwakened.name} 각성, OVR ${topAwakened.awakening!.originalOvr}→${afterOvr}`,
      detail: `시즌 도중 각성한 ${josa(topAwakened.name, '은/는')} ${topAwakened.goals + topAwakened.assists > 0 ? `${goalAssistText(topAwakened.goals, topAwakened.assists)}(평균 평점 ${topAwakened.avgRating.toFixed(2)})을 남겼다.` : `평균 평점 ${josa(topAwakened.avgRating.toFixed(2), '으로/로')} 시즌을 마쳤다.`}`,
      metric: `OVR +${topAwakened.awakening!.ovrGain}`,
    });
  }

  if (entry.isTreble) {
    highlights.push({
      kind: 'title_match',
      period: '시즌 종료',
      tag: '트레블',
      title: `${entry.leagueKoreanName}, ${entry.cupName}, 챔피언스리그 모두 우승`,
      detail: `${entry.leagueRecord}(${entry.leaguePoints}점)로 리그에서 우승하고, 자국 컵과 챔피언스리그 트로피까지 들었다.`,
      metric: `${entry.seasonScore.totalScore.toLocaleString()}점`,
    });
  } else if (entry.isLeagueChampion) {
    highlights.push({
      kind: 'title_match',
      period: '리그 종료',
      tag: '리그 우승',
      title: `${entry.leagueKoreanName} 우승 (${entry.leaguePoints}점, ${entry.leagueRecord})`,
      detail: `${entry.leagueKoreanName} 트로피를 들었다. ${entry.cupName} 성적은 ${entry.cupResultLabel}, 챔피언스리그 성적은 ${entry.uclResultLabel}.`,
      metric: `${entry.leaguePoints}점`,
    });
  }

  if (uclFinal) {
    highlights.push({
      kind: entry.uclWon ? 'ucl_final' : 'setback',
      period: 'UCL 결승',
      tag: entry.uclWon ? 'UCL 우승' : 'UCL 준우승',
      title: `챔피언스리그 결승 ${uclFinal.opponentName}전 ${uclFinal.userGoals}-${uclFinal.oppGoals}`,
      detail: `${
        entry.uclWon
          ? `${josa(uclFinal.opponentName, '을/를')} 꺾고 빅이어를 들었다`
          : '챔피언스리그 결승까지 올랐지만 우승컵은 상대에게 갔다'
      }${uclFinal.note ? `(${uclFinal.note})` : ''}.${uclFinal.scorers.length > 0 ? ` 골은 ${groupScorerEntries(uclFinal.scorers, 3).join(', ')}.` : ''}`,
      metric: entry.uclWon ? '우승' : '준우승',
    });
  }

  if (entry.topScorerSummary && entry.topScorerSummary !== '-') {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: tidyScorerSummary(entry.topScorerSummary),
      detail: '이 시즌 팀에서 가장 많은 골을 넣었다.',
    });
  }

  return {
    intro,
    highlights:
      existing && existing.highlights.length > 0
        ? existing.highlights
        : highlights.slice(0, 6),
  };
}

/**
 * Resolves TeamSeasonStory for a Global/Daily Ranking entry (uses serialized story if present,
 * or synthesizes cleanly from snapshot + breakdown fields).
 */
export function resolveGlobalEntryTeamStory(
  entry: GlobalHofRankingEntry,
): TeamSeasonStory {
  const existing = entry.teamStory ?? entry.squadSnapshot?.teamStory;
  if (existing && existing.intro && !isLegacyDryIntro(existing.intro)) {
    return existing;
  }

  const allSquad = [
    ...(entry.squadSnapshot?.starters ?? []),
    ...(entry.squadSnapshot?.bench ?? []),
  ];
  const awakened = allSquad.filter((p) => Boolean(p.awakening));
  const classics = allSquad.filter((p) => p.isLegend);
  const sortedByGA = [...allSquad].sort(
    (a, b) =>
      (b.goals ?? 0) + (b.assists ?? 0) - ((a.goals ?? 0) + (a.assists ?? 0)) ||
      (b.avgRating ?? 0) - (a.avgRating ?? 0),
  );
  const topAce = sortedByGA[0];
  const attackDuoNames = sortedByGA
    .filter((p) => p.position === 'FW' || p.position === 'MF')
    .slice(0, 2)
    .map((p) => p.name);
  const midfieldAxisNames = [...allSquad]
    .filter((p) => p.position === 'MF')
    .sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0) || b.ovr - a.ovr)
    .slice(0, 2)
    .map((p) => p.name);
  const defSorted = [...allSquad]
    .filter((p) => p.position === 'DF' || p.position === 'GK')
    .sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0) || b.ovr - a.ovr);
  const defAnchor = defSorted[0];
  const defenseLineNames = defSorted.slice(0, 2).map((p) => p.name);
  const trioNames = [...allSquad]
    .sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0) || b.ovr - a.ovr)
    .slice(0, 3)
    .map((p) => p.name);

  const intro = generateCompactTeamIntro({
    clubName: entry.clubName,
    managerName: entry.managerName,
    managerTraitId: entry.managerTraitId,
    managerRating: entry.managerRating,
    staffCoachId: entry.staffCoachId ?? entry.squadSnapshot?.staffCoachId,
    formation: entry.formation,
    tactic: entry.defaultTactic,
    baseAvgOvr: entry.teamAvgOvr,
    effectiveOvr:
      Math.round((entry.teamAvgOvr + entry.avgSynergyOvrBonus) * 10) / 10,
    chemistry: entry.chemistry,
    awakenedCount: awakened.length,
    classicCount: classics.length,
    ffpTier: entry.scoreBreakdown.ffpTier,
    leagueName: entry.leagueKoreanName,
    finalRank: entry.finalLeagueRank,
    leaguePoints: entry.leaguePoints,
    leaguePlayed: entry.leagueTotalRounds,
    cupWon: entry.cupWon,
    cupName: entry.cupName,
    uclWon: entry.uclWon,
    isTreble: entry.isTreble,
    aceName: topAce?.name,
    aceGoals: topAce?.goals,
    aceAssists: topAce?.assists,
    awakenedNames: awakened.map((p) => p.name),
    classicNames: classics.map((p) => p.name),
    defAnchorName: defAnchor?.name,
    attackDuoNames,
    midfieldAxisNames,
    defenseLineNames,
    trioNames,
    managerSynergyCount: entry.managerSynergyCount,
  });

  const highlights: TeamStoryHighlight[] = [];
  if (awakened.length > 0) {
    const hero = [...awakened].sort(
      (a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0),
    )[0];
    const heroAfterOvr = hero.awakening!.originalOvr + hero.awakening!.ovrGain;
    highlights.push({
      kind: 'awakening',
      period: '시즌 중',
      tag: '각성',
      title: `${hero.name} 각성, OVR ${hero.awakening!.originalOvr}→${heroAfterOvr}`,
      detail:
        awakened.length > 1
          ? `${josa(hero.name, '을/를')} 포함해 ${awakened.length}명이 시즌 도중 각성했다.`
          : `${hero.name}의 각성(OVR +${hero.awakening!.ovrGain})은 이 시즌 팀에 큰 힘이 됐다.`,
      metric: `OVR +${hero.awakening!.ovrGain}`,
    });
  }

  if (entry.isTreble) {
    highlights.push({
      kind: 'title_match',
      period: '시즌 종료',
      tag: '트레블',
      title: `${entry.leagueKoreanName}, ${entry.cupName}, 챔피언스리그 모두 우승`,
      detail: `리그 성적은 ${entry.leagueRecord}(${entry.leaguePoints}점). 자국 컵과 챔피언스리그 트로피까지 모두 들었다.`,
      metric: `${entry.seasonScore.toLocaleString()}점`,
    });
  } else if (entry.isLeagueChampion) {
    highlights.push({
      kind: 'title_match',
      period: '리그 종료',
      tag: '리그 우승',
      title: `${entry.leagueKoreanName} 우승 (${entry.leaguePoints}점, ${entry.leagueRecord})`,
      detail: `${entry.leagueKoreanName} 트로피를 들었다. ${entry.cupName} 성적은 ${entry.cupResultLabel}, 챔피언스리그 성적은 ${entry.uclResultLabel}.`,
      metric: `${entry.leaguePoints}점`,
    });
  } else {
    highlights.push({
      kind: 'overachieve',
      period: '리그 종료',
      tag: '최종 순위',
      title: `${entry.leagueKoreanName} ${entry.finalLeagueRank}위 (${entry.leaguePoints}점)`,
      detail: `리그를 ${entry.leagueRecord}로 마쳤다. ${entry.cupName} 성적은 ${entry.cupResultLabel}, 챔피언스리그 성적은 ${entry.uclResultLabel}.`,
      metric: `${entry.seasonScore.toLocaleString()}점`,
    });
  }

  if (entry.uclWon) {
    highlights.push({
      kind: 'ucl_final',
      period: 'UCL 결승',
      tag: '유럽 챔피언',
      title: '챔피언스리그 우승',
      detail: '챔피언스리그 결승까지 이기고 빅이어를 들었다.',
      metric: '우승',
    });
  } else if (entry.uclResultLabel && entry.uclResultLabel !== '미진출') {
    highlights.push({
      kind: 'setback',
      period: '챔피언스리그',
      tag: 'UCL 결과',
      title: `챔피언스리그 ${entry.uclResultLabel}`,
      detail: describeUclStop(entry.uclResultLabel),
      metric: entry.uclResultLabel,
    });
  }

  if (entry.topScorerSummary && entry.topScorerSummary !== '-') {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: tidyScorerSummary(entry.topScorerSummary),
      detail: `팀에서 가장 많은 골을 넣었다.${entry.managerSynergyCount > 0 ? ` 감독의 축구와 잘 맞는 선수가 ${entry.managerSynergyCount}명 있는 팀이었다.` : ''}`,
    });
  }

  return {
    intro,
    highlights:
      existing && existing.highlights.length > 0
        ? existing.highlights
        : highlights.slice(0, 5),
  };
}

export interface MpClubStoryInput {
  clubName: string;
  managerName: string;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  formation: FormationId;
  tactic: TacticId;
  leagueName: string;
  leagueRank?: number;
  standingRow?: StandingRow | null;
  cupResultLabel?: string;
  uclResultLabel?: string;
  starters: (Player | null)[];
  bench: (Player | null)[];
  baseAvgOvr: number;
  effectiveOvr: number;
  chemistry: number;
  ffpTier?: 0 | 1 | 2;
  teamStats: PlayerSeasonStats[];
  h2hSummary?: { wins: number; draws: number; losses: number } | null;
  leagueAvgOvr?: number;
}

/**
 * Generates an expressive TeamSeasonStory for Multiplayer League clubs in both
 * regular-season summary and final board.
 */
export function generateMpClubTeamStory(input: MpClubStoryInput): TeamSeasonStory {
  const filledStarters = input.starters.filter((p): p is Player => p !== null);
  const squad = [...input.starters, ...input.bench].filter(Boolean) as Player[];
  const awakened = squad.filter((p) => Boolean(p.awakening));
  const classics = squad.filter((p) => p.isLegend);
  const activeStats = input.teamStats.filter((s) => s.appearances > 0);
  const sortedByGA = [...activeStats].sort(
    (a, b) => b.goals + b.assists - (a.goals + a.assists) || b.avgRating - a.avgRating,
  );
  const topScorer = [...activeStats].sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists,
  )[0];
  const attackDuoNames = sortedByGA
    .filter((s) => s.position === 'FW' || s.position === 'MF')
    .slice(0, 2)
    .map((s) => s.playerName);
  const midfieldAxisNames = [...activeStats]
    .filter(playedInMidfield)
    .sort((a, b) => b.avgRating - a.avgRating)
    .slice(0, 2)
    .map((s) => s.playerName);
  const defSorted = [...activeStats]
    .filter(playedAtTheBack)
    .sort((a, b) => b.avgRating - a.avgRating);
  const defAnchor = defSorted[0];
  const defenseLineNames = defSorted.slice(0, 2).map((s) => s.playerName);
  const trioNames = [...activeStats]
    .sort((a, b) => b.avgRating - a.avgRating)
    .slice(0, 3)
    .map((s) => s.playerName);
  const rotationBenchContributors = activeStats.filter(
    (s) => s.subAppearances >= 3,
  ).length;
  const managerSynergyCount = input.managerTraitId
    ? filledStarters.filter(
        (p) => evaluateManagerPlayerSynergy(p, input.managerTraitId).isMatch,
      ).length
    : 0;

  const intro = generateCompactTeamIntro({
    clubName: input.clubName,
    managerName: input.managerName,
    managerTraitId: input.managerTraitId,
    staffCoachId: input.staffCoachId,
    formation: input.formation,
    tactic: input.tactic,
    baseAvgOvr: input.baseAvgOvr,
    effectiveOvr: input.effectiveOvr,
    chemistry: input.chemistry,
    awakenedCount: awakened.length,
    classicCount: classics.length,
    ffpTier: input.ffpTier,
    leagueName: input.leagueName,
    finalRank: input.leagueRank,
    leaguePoints: input.standingRow?.points,
    leaguePlayed: input.standingRow?.played,
    goalsFor: input.standingRow?.goalsFor,
    goalsAgainst: input.standingRow?.goalsAgainst,
    losses: input.standingRow?.lost,
    uclWon: isWinLabel(input.uclResultLabel),
    cupWon: isWinLabel(input.cupResultLabel),
    isTreble:
      input.leagueRank === 1 &&
      isWinLabel(input.cupResultLabel) &&
      isWinLabel(input.uclResultLabel),
    aceName: topScorer?.playerName,
    aceGoals: topScorer?.goals,
    aceAssists: topScorer?.assists,
    awakenedNames: awakened.map((p) => formatPlayerRecordName(p)),
    classicNames: classics.map((p) => formatPlayerRecordName(p)),
    defAnchorName: defAnchor?.playerName,
    attackDuoNames,
    midfieldAxisNames,
    defenseLineNames,
    trioNames,
    rotationBenchContributors,
    managerSynergyCount,
  });

  const highlights: TeamStoryHighlight[] = [];

  if (
    input.h2hSummary &&
    input.h2hSummary.wins + input.h2hSummary.draws + input.h2hSummary.losses > 0
  ) {
    const { wins, draws, losses } = input.h2hSummary;
    highlights.push({
      kind: losses > wins ? 'setback' : 'best_match',
      period: '친구 맞대결',
      tag: losses > wins ? '맞대결 열위' : wins > losses ? '맞대결 우위' : '맞대결 동률',
      title: `친구와의 맞대결 ${wins}승 ${draws}무 ${losses}패`,
      detail:
        wins > losses
          ? `친구를 ${wins}번 이겼다. 단톡방에서 먼저 말을 꺼낼 자격이 생겼다.`
          : losses > wins
            ? `친구에게 ${losses}번 졌다. 다음에 갚아 주면 된다.`
            : wins === 0
              ? '친구와의 맞대결은 모두 무승부였다. 결판은 다음으로 미뤘다.'
              : `친구와 ${wins}번씩 이기고 졌다. 결판은 다음으로 미뤘다.`,
      metric: `${wins + draws + losses}경기`,
    });
  }

  if (awakened.length > 0) {
    const hero = [...awakened].sort(
      (a, b) => (b.awakening?.ovrGain ?? 0) - (a.awakening?.ovrGain ?? 0),
    )[0];
    const heroAfterOvr = hero.awakening!.originalOvr + hero.awakening!.ovrGain;
    const st = input.teamStats.find((s) => s.playerId === hero.id);
    highlights.push({
      kind: 'awakening',
      period: '시즌 중',
      tag: '각성',
      title: `${formatPlayerRecordName(hero)} 각성, OVR ${hero.awakening!.originalOvr}→${heroAfterOvr}`,
      detail:
        st && st.appearances > 0
          ? `시즌 도중 각성한 ${josa(formatPlayerRecordName(hero), '은/는')} ${st.goals + st.assists > 0 ? `${goalAssistText(st.goals, st.assists)}(평균 평점 ${st.avgRating.toFixed(2)})을 남겼다.` : `평균 평점 ${josa(st.avgRating.toFixed(2), '으로/로')} 시즌을 마쳤다.`}`
          : `${josa(formatPlayerRecordName(hero), '이/가')} 시즌 도중 각성했다. OVR이 +${hero.awakening!.ovrGain} 올랐다.`,
      metric: `OVR +${hero.awakening!.ovrGain}`,
    });
  }

  if (input.standingRow && input.leagueRank) {
    const r = input.standingRow;
    highlights.push({
      kind:
        input.leagueRank === 1
          ? 'title_match'
          : r.lost >= 10
            ? 'setback'
            : 'overachieve',
      period: '리그 종료',
      tag:
        input.leagueRank === 1
          ? '리그 우승'
          : r.lost >= 10
            ? '쉽지 않은 시즌'
            : '리그 성적',
      title: `${input.leagueName} ${input.leagueRank}위 (${r.points}점, ${r.won}승 ${r.drawn}무 ${r.lost}패)`,
      detail:
        r.lost >= 10 && input.leagueRank !== 1
          ? `${r.lost}번을 졌다. ${r.goalsFor}골을 넣고 ${r.goalsAgainst}골을 내준 시즌이었다.`
          : `${r.goalsFor}골을 넣고 ${r.goalsAgainst}골을 내줬다. 골 득실 ${r.goalDifference >= 0 ? '+' : ''}${r.goalDifference}, ${input.leagueRank}위로 리그를 마쳤다.`,
      metric: `${r.points}점`,
    });
  }

  if (input.uclResultLabel && input.uclResultLabel !== '미진출') {
    const wonUcl = isWinLabel(input.uclResultLabel);
    highlights.push({
      kind: wonUcl ? 'ucl_final' : 'setback',
      period: '챔피언스리그',
      tag: wonUcl ? 'UCL 우승' : 'UCL 결과',
      title: `챔피언스리그 ${input.uclResultLabel}`,
      detail: wonUcl
        ? '챔피언스리그 결승까지 이기고 빅이어를 들었다.'
        : describeUclStop(input.uclResultLabel),
      metric: input.uclResultLabel,
    });
  }

  if (topScorer && topScorer.goals > 0) {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: `${topScorer.playerName}(${goalAssistText(topScorer.goals, topScorer.assists)})`,
      detail: `팀에서 가장 많은 골을 넣었다. 시즌 평균 평점은 ${topScorer.avgRating.toFixed(2)}.`,
      metric: `${topScorer.goals}골`,
    });
  }

  return { intro, highlights: highlights.slice(0, 6) };
}

export function normalizeLeagueIdLabel(leagueId: LeagueId): string {
  switch (leagueId) {
    case 'epl':
      return '프리미어리그';
    case 'laliga':
      return '라리가';
    case 'seriea':
      return '세리에 A';
    case 'bundesliga':
      return '분데스리가';
    case 'ligue1':
      return '리그 1';
  }
}
