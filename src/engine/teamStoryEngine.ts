import {
  evaluateManagerPlayerSynergy,
  MANAGER_TRAITS,
} from '../data/managerTraits';
import type { DomesticCupState } from '../types/cup';
import type {
  FormationId,
  ManagerTraitId,
  SeasonStoryCrisisLog,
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
import type { Player } from '../types/player';
import type { UclTournamentState } from '../types/ucl';
import { USER_CLUB_ID } from './matchEngine';
import { getAllMatchEvents } from './matchEventList';
import { STAFF_COACHES } from './staffCoachEngine';
import { projectStatsMapForClub, selectSeasonTeamAce } from './standingsEngine';
import { TACTICS } from './tacticEngine';
import { getFixtureScore } from '../utils/fixtureScore';
import { josa, josaOf } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';

// =============================================================================
// Korean Josa (조사) & Deterministic Prose Helpers
// =============================================================================

// v12.66: the particle helper lives in utils/josa (shared by news, epilogues and screens)
export { josa };

function joinPair(a: string, b: string): string {
  return `${josa(a, '와/과')} ${b}`;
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
        `모든 것이 처음이던 첫 시즌, ${josa(club, '은/는')} 리그에 자기 이름을 새기는 일부터 시작해야 했다.`,
        `첫 단추를 끼우는 시즌이었다. ${josa(club, '은/는')} 아직 아무것도 증명하지 못한 이름으로 개막 휘슬을 맞았다.`,
        `백지에서 출발한 ${club}의 첫해는 팀의 뼈대를 세우고 색을 입히는 시간이었다.`,
        `왕조라는 단어를 꺼내기엔 이른 첫 시즌, ${club}에게 필요한 것은 자신들만의 확실한 색깔이었다.`,
        `출항의 시즌이었다. ${josa(club, '은/는')} 지도 없는 바다 위에 첫 항로를 그어 나갔다.`,
        `3시즌 대장정의 첫 페이지, ${josa(club, '은/는')} 낯선 기대와 의심을 동시에 안고 출발했다.`,
        `새로 짜인 스쿼드가 처음으로 하나의 유니폼을 맞춰 입은 개막전, ${josa(club, '은/는')} 결과로 존재를 증명해야 했다.`,
        `현지 언론의 시선은 반신반의였지만, ${josa(club, '은/는')} 그라운드 위의 축구로 첫 시즌의 서사를 써 내려갔다.`,
      ],
      `${seed}:lead:s1`,
    );
  }
  if (season === 2) {
    return isTitleDefense
      ? pickVariant(
          [
            `디펜딩 챔피언이라는 왕관을 쓰고 맞은 두 번째 시즌, 모든 상대가 ${josa(club, '을/를')} 겨냥하고 들어왔다.`,
            `쫓는 팀에서 쫓기는 팀이 된 두 번째 시즌, ${josa(club, '은/는')} 왕관의 무게부터 견뎌내야 했다.`,
            `지난 시즌 정상에 선 대가는 집요한 분석과 견제였고, ${josa(club, '은/는')} 그 시선을 정면으로 받아내며 두 번째 시즌을 시작했다.`,
            `챔피언 엠블럼을 달고 시작한 두 번째 시즌의 질문은 하나였다. 첫 우승이 우연이었는가.`,
            `정상에 오르는 것보다 지키는 것이 어렵다는 말을 ${josa(club, '은/는')} 두 번째 시즌 내내 몸으로 확인했다.`,
            `상대 벤치마다 맞춤 해법을 들고 나온 수성의 해, ${club}의 진짜 저력이 두 번째 시즌 시험대에 올랐다.`,
          ],
          `${seed}:lead:s2d`,
        )
      : pickVariant(
          [
            `첫 시즌의 경험을 밑천 삼아 맞은 두 번째 시즌, ${josa(club, '은/는')} 한 단계 위를 바라봤다.`,
            `시행착오의 첫해를 지나 두 번째 장을 연 ${club}에게 이번 시즌은 검증의 무대였다.`,
            `더 이상 갓 출발한 팀이 아니었다. 두 번째 시즌의 ${josa(club, '은/는')} 지난해 남긴 숙제를 품고 개막을 맞았다.`,
            `한 시즌을 함께 버틴 스쿼드가 비로소 서로의 발을 읽기 시작한 두 번째 시즌이었다.`,
            `도약이냐 정체냐, 두 번째 시즌은 ${club}의 진짜 체급을 가늠하는 시험대였다.`,
            `여름의 재편을 거친 뒤 다시 선 출발선, ${josa(club, '은/는')} 지난해의 아쉬움을 동력으로 삼아 페달을 밟았다.`,
          ],
          `${seed}:lead:s2`,
        );
  }
  return isTitleDefense
    ? pickVariant(
        [
          `3년 대장정의 마지막 장을 디펜딩 챔피언으로 맞은 ${josa(club, '은/는')} 왕조의 완성을 향해 마지막 레이스에 나섰다.`,
          `지켜야 할 왕관과 남겨야 할 유산을 함께 짊어진 마지막 시즌이었다.`,
          `정상의 자리에서 출발한 마지막 시즌, ${club}에게 남은 과제는 왕조라는 이름을 스스로 증명하는 일이었다.`,
          `피날레를 앞둔 챔피언의 시즌, ${josa(club, '은/는')} 모든 상대의 표적이 된 채 마지막 페이지를 넘겼다.`,
          `한 시대를 통째로 기억에 남길 마지막 기회, ${josa(club, '은/는')} 디펜딩 챔피언의 자존심을 걸고 3년 차 여정에 나섰다.`,
        ],
        `${seed}:lead:s3d`,
      )
    : pickVariant(
        [
          `3년 여정의 마지막 장, ${josa(club, '은/는')} 지난 두 시즌의 모든 것을 걸고 다시 출발선에 섰다.`,
          `다음을 기약할 수 없는 마지막 시즌, ${club}에게 매 경기는 결산이자 유산이었다.`,
          `대장정의 피날레를 맞은 ${josa(club, '은/는')} 두 시즌 동안 쌓은 시간을 마지막 레이스에 쏟아부었다.`,
          `이야기가 결말을 향해 달려간 세 번째 시즌, ${josa(club, '은/는')} 지난 시간을 증명할 마지막 기회를 손에 쥐었다.`,
          `마지막 페이지를 앞둔 시즌이었다. ${josa(club, '은/는')} 더 물러설 곳 없는 각오로 개막을 맞았다.`,
          `돌아갈 곳 없는 3년 차 피날레, ${josa(club, '은/는')} 모든 후회를 지워낼 마지막 승부에 몸을 던졌다.`,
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
      '첫 시즌의 막이 올랐다.',
      '모든 것이 낯설었던 개막 주간이었다.',
      '첫 항해의 닻이 올랐다.',
      '누구도 이 팀의 정체를 잘 알지 못한 채 시즌이 시작됐다.',
      '백지 위에 첫 획을 긋는 개막이었다.',
    ],
    s2: [
      '두 번째 시즌의 첫 휘슬이 울렸다.',
      '지난 시즌의 경험을 품은 채 다시 개막을 맞았다.',
      '한 해를 함께 보낸 스쿼드가 다시 출발선에 섰다.',
      '익숙해진 리그, 그러나 더 높아진 기대 속에서 두 번째 레이스가 시작됐다.',
    ],
    s2d: [
      '디펜딩 챔피언으로 맞은 개막전, 상대의 눈빛부터 달랐다.',
      '왕관을 쓴 채 맞은 첫 휘슬이었다.',
      '모든 팀이 챔피언을 잡겠다며 달려든 개막 주간이었다.',
      '수성의 시즌은 개막전부터 견제와의 싸움이었다.',
    ],
    s3: [
      '대장정의 마지막 시즌이 막을 올렸다.',
      '세 번째이자 마지막 개막전이었다.',
      '결말을 향한 마지막 레이스의 출발선이었다.',
      '마지막 장의 첫 문장이 개막 휘슬과 함께 쓰였다.',
    ],
    s3d: [
      '마지막 시즌의 개막, 챔피언의 수성전이 다시 시작됐다.',
      '왕조의 마지막 장이 디펜딩 챔피언의 개막전으로 열렸다.',
      '지켜야 할 것이 가장 많았던 마지막 시즌의 첫 휘슬이었다.',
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
            '첫 시즌부터 트로피를 품으며 앞으로 이어질 이야기의 주춧돌을 놓았다.',
            '출발선에서 이미 정상의 맛을 본 첫해였고, 다음 장을 향한 기대치도 그만큼 높아졌다.',
            '첫 페이지에 우승이라는 굵은 글씨를 새기며 대장정의 서막을 열었다.',
          ],
          `${seed}:coda:s1w`,
        )
      : pickVariant(
          [
            '첫 장은 여기까지였다. 시행착오로 얻은 교훈이 다음 시즌의 밑거름으로 남았다.',
            '정답보다 질문을 더 많이 남긴 첫해였지만, 그 질문들이 곧 다음 시즌의 출발점이 됐다.',
            '씨앗을 뿌린 시즌이었다. 열매를 거둘 시간은 아직 두 시즌이 남아 있었다.',
          ],
          `${seed}:coda:s1`,
        );
  }
  if (season === 2) {
    if (isTitleDefense && wonLeague) {
      return pickVariant(
        [
          '두 시즌 연속 리그 정상에 서며 첫 우승이 결코 우연이 아니었음을 증명했다.',
          '왕관을 지켜낸 두 번째 시즌, 이제 남은 것은 왕조의 마지막 장뿐이었다.',
          '쏟아지는 견제를 이겨내고 수성에 성공하며 마지막 시즌을 향한 자신감을 손에 넣었다.',
        ],
        `${seed}:coda:s2dw`,
      );
    }
    if (isTitleDefense) {
      return pickVariant(
        [
          '왕관을 지키지는 못했지만, 정상을 다시 탈환하겠다는 목표는 오히려 더 선명해졌다.',
          '수성의 무게를 실감한 두 번째 시즌이었고, 그 쓴맛은 마지막 시즌을 향한 연료가 됐다.',
        ],
        `${seed}:coda:s2dl`,
      );
    }
    return wonAnyTrophy
      ? pickVariant(
          [
            '두 번째 시즌에 마침내 정상의 맛을 보며 마지막 시즌을 향한 확신을 얻었다.',
            '검증의 시즌을 우승으로 통과하며 왕조의 윤곽이 비로소 또렷해졌다.',
          ],
          `${seed}:coda:s2w`,
        )
      : pickVariant(
          [
            '마지막 시즌을 앞두고 채워야 할 퍼즐 조각은 이제 분명해졌다.',
            '두 번째 장을 덮으며 남은 숙제를 정리했다. 마지막 시즌은 그 답안지가 될 터였다.',
            '성장통을 겪은 두 번째 시즌이었고, 마지막 도전을 위한 준비는 이미 시작되고 있었다.',
          ],
          `${seed}:coda:s2`,
        );
  }
  if (isTitleDefense && wonLeague) {
    return pickVariant(
      [
        '마지막 시즌까지 왕관을 지켜내며 3년 대장정을 왕조의 이름으로 완성했다.',
        '끝까지 정상의 자리를 내주지 않은 채, 대장정의 마지막 페이지를 우승으로 덮었다.',
      ],
      `${seed}:coda:s3dw`,
    );
  }
  return wonAnyTrophy
    ? pickVariant(
        [
          '3년 대장정의 마지막 페이지를 환호 속에 덮으며 긴 이야기에 걸맞은 결말을 썼다.',
          '마지막 시즌을 우승으로 마무리하며 세 시즌의 땀방울에 가장 확실한 보상을 받았다.',
        ],
        `${seed}:coda:s3w`,
      )
    : pickVariant(
        [
          '3시즌의 여정은 여기서 막을 내렸지만, 함께 버텨온 시간은 구단의 역사로 남았다.',
          '마지막 휘슬과 함께 대장정이 끝났다. 결과보다 오래 기억될 장면들이 그 뒤에 남았다.',
          '모든 것을 쏟아낸 마지막 시즌이었고, 세 시즌의 기록은 그대로 구단의 유산이 됐다.',
        ],
        `${seed}:coda:s3`,
      );
}

/** Narrates earlier-season awakeners as established franchise stars (never a new awakening). */
function buildFranchiseStarLabel(names: string[]): string {
  return names.length >= 2 ? joinPair(names[0], names[1]) : `에이스 ${names[0]}`;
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
    style: '정교한 삼각 패스로 경기를 쥐는 점유 축구',
    noun: '티키타카 설계',
    vibe: '촘촘한 패스 연결로 상대의 숨을 조인',
  },
  gegenpress_guru: {
    style: '상대 진영부터 거세게 몰아치는 전방 압박',
    noun: '게겐프레싱',
    vibe: '높은 라인에서 쉼 없이 압박을 건',
  },
  catenaccio: {
    style: '빈틈없는 빗장 수비와 날카로운 한 방 역습',
    noun: '카테나치오',
    vibe: '단단한 수비 블록 뒤에 매서운 카운터를 감춘',
  },
  wing_bomber: {
    style: '양 측면을 집요하게 가르는 측면 전개',
    noun: '측면 공략',
    vibe: '터치라인과 하프스페이스를 쉴 새 없이 흔든',
  },
  halftime_wizard: {
    style: '하프타임마다 경기 흐름을 뒤집는 용병술',
    noun: '후반 수정 능력',
    vibe: '라커룸 조율 하나로 경기 판도를 바꾸곤 했던',
  },
  big_game_hunter: {
    style: '강호와의 정면 승부에서 더 빛나는 승부사 기질',
    noun: '빅게임 감각',
    vibe: '큰 무대일수록 과감하게 맞받아친',
  },
  set_piece_master: {
    style: '코너킥과 프리킥 디테일로 균형을 깨는 세트피스 전술',
    noun: '세트피스 설계',
    vibe: '데드볼 상황마다 상대를 위협한',
  },
  underdog_killer: {
    style: '강팀의 빈틈을 파고드는 자이언트 킬러 기질',
    noun: '거인 사냥 전술',
    vibe: '체급 차를 아랑곳하지 않고 맞선',
  },
  total_football: {
    style: '포지션 경계를 허무는 유연한 스위칭',
    noun: '토탈 풋볼',
    vibe: '전원이 유기적으로 자리를 바꿔가며 상대를 흔든',
  },
  galactico_manager: {
    style: '화려한 스타들을 하나의 승리 공식으로 묶는 지휘력',
    noun: '갈락티코 운영',
    vibe: '개성 강한 스타 군단의 균형을 잡아낸',
  },
  direct_football: {
    style: '군더더기 없는 종패스와 매서운 직선 마무리',
    noun: '다이렉트 풋볼',
    vibe: '간결한 전진 패스로 상대 뒷공간을 노린',
  },
  defensive_architect: {
    style: '치밀한 간격 유지로 실점을 봉쇄하는 수비 건축',
    noun: '수비 조직력',
    vibe: '쉽게 골문을 허락하지 않은 질식 수비의',
  },
  midfield_maestro: {
    style: '허리 싸움을 완전히 장악하는 중원 지배력',
    noun: '중원 장악력',
    vibe: '경기 템포를 자유자재로 조율한',
  },
  super_sub: {
    style: '후반 승부처마다 교체 카드로 판을 흔드는 벤치 활용',
    noun: '조커 용병술',
    vibe: '교체 투입으로 후반 흐름을 틀어쥔',
  },
};

const TACTIC_PROSE: Record<TacticId, { phrase: string; flavor: string }> = {
  possession: {
    phrase: '점유율 축구',
    flavor: '높은 볼 점유와 촘촘한 패스 전개',
  },
  gegenpressing: {
    phrase: '전방 압박',
    flavor: '높은 라인에서 볼을 탈취해 몰아치는 템포',
  },
  counter: {
    phrase: '선수비 후역습',
    flavor: '견고한 수비 블록과 빠른 역습 전환',
  },
  wingplay: {
    phrase: '측면 공략',
    flavor: '폭넓은 측면 침투와 예리한 크로스',
  },
  balanced: {
    phrase: '공수 밸런스',
    flavor: '상황에 맞춰 템포를 조절하는 노련한 균형감',
  },
};

const COACH_PROSE: Record<StaffCoachId, string> = {
  tactic_possession: '패스 전개의 결을 한층 매끄럽게 다듬어준',
  tactic_gegenpressing: '전방 압박의 타이밍과 강도를 끌어올린',
  tactic_counter: '역습 전환 속도와 수비 간격을 정밀하게 가다듬은',
  tactic_wingplay: '측면 오버래핑과 크로스 완성도를 높여준',
  tactic_balanced: '공수 전환의 균형추를 안정적으로 잡아준',
  line_attack: '문전 결정력과 공격 패턴에 날을 세워준',
  line_midfield: '중원 장악과 볼 순환에 숨결을 불어넣은',
  line_defense: '최후방 수비 라인의 집중력과 간격을 탄탄히 묶어준',
  sys_tactical_mastery: '상대의 전술 대응을 한 수 앞서 무력화한',
  sys_locker_room: '라커룸 결속력과 경기장 사기를 단단히 끌어올린',
  sys_supersub_phys: '후반 교체 승부와 체력 관리로 뒷심을 살려낸',
  sys_potential_dev: '숨은 원석들의 잠재력을 실전에서 깨워낸',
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
  managerSynergyCount?: number;
  hasCrisisRebound?: boolean;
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
  | 'balanced_ace';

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
        `${league}·${cup}·챔피언스리그 3관왕까지 모두 품으며 구단 최고의 시즌을 완성했다.`,
        `국내 2관왕에 유럽 정상까지 보탠 트레블로 시즌의 마지막 페이지를 장식했다.`,
        `${josa(league, '와/과')} ${cup}, 빅이어를 한 시즌에 쓸어 담으며 완벽한 결실을 맺었다.`,
        `자국 리그와 컵, 유럽 챔피언스리그를 차례로 제패하며 구단 역사에 길이 남을 트레블 신화를 썼다.`,
        `단 하나의 트로피도 놓치지 않은 전관왕의 밤으로 한 시즌의 대서사를 완성했다.`,
        `리그와 컵, 그리고 유럽의 밤까지 모두 자기 것으로 만들며 트레블이라는 가장 높은 봉우리에 깃발을 꽂았다.`,
        `세 개의 우승컵을 나란히 진열장에 올리며 더 이상 오를 곳이 없는 시즌을 완성했다.`,
      ],
      `${seed}:fin:treble`,
    );
  }
  if (isUnbeatenChamp) {
    return pickVariant(
      [
        `단 한 번의 패배도 허용하지 않은 무패 질주로 ${league} 정상에 올랐다.`,
        `시즌 끝까지 패배를 잊은 채 ${league} 무패 우승이라는 값진 기록을 남겼다.`,
        `마지막 라운드 휘슬이 울릴 때까지 단 한 번도 무너지지 않으며 ${league} 황금 우승컵을 거머쥐었다.`,
        `매 라운드 흔들림 없는 완성도로 ${league} 무패 제패라는 대기록을 세웠다.`,
      ],
      `${seed}:fin:unbeaten`,
    );
  }
  if (input.uclWon && input.finalRank === 1) {
    return pickVariant(
      [
        `${league} 제패와 유럽 챔피언스리그 우승을 동시에 거두며 최고의 한 해를 보냈다.`,
        `자국 리그와 유럽 정상까지 두 마리 토끼를 모두 잡은 완벽한 더블 시즌이었다.`,
        `${league} 왕좌와 빅이어를 나란히 들어 올리며 유럽 최강 구단의 위상을 증명했다.`,
        `국내 리그를 평정한 기세를 유럽 결승 무대까지 이어가며 찬란한 2관왕을 달성했다.`,
        `안방과 유럽을 동시에 정복하며 한 시즌에 두 개의 왕관을 썼다.`,
      ],
      `${seed}:fin:lg_ucl`,
    );
  }
  if (input.uclWon) {
    return pickVariant(
      [
        `유럽 강호들을 연파하고 빅이어를 들어 올리며 잊지 못할 밤을 남겼다.`,
        `리그의 아쉬움을 유럽 무대 정상 등극으로 깨끗이 털어냈다.`,
        `챔피언스리그 토너먼트마다 드라마를 써 내려간 끝에 마침내 유럽 정상에 섰다.`,
        `별들의 전쟁에서 끝까지 살아남아 빅이어를 품으며 구단의 이름을 유럽에 각인시켰다.`,
        `유럽의 밤마다 한 뼘씩 더 강해진 끝에 마침내 빅이어에 입을 맞췄다.`,
      ],
      `${seed}:fin:ucl`,
    );
  }
  if (input.finalRank === 1 && input.cupWon) {
    return pickVariant(
      [
        `${josa(league, '와/과')} ${josa(cup, '을/를')} 함께 거머쥔 더블 우승으로 탄탄한 결실을 맺었다.`,
        `리그 정상에 ${cup} 트로피까지 더하며 국내 무대를 완전히 지배했다.`,
        `${league} 우승과 ${cup} 제패를 동시에 엮어내며 국내 최강의 지배력을 입증했다.`,
        `리그의 꾸준함과 토너먼트 승부사 기질을 모두 보여주며 값진 국내 더블을 완성했다.`,
        `긴 마라톤과 단판 승부를 모두 제패하며 국내 무대에 더 이상 적수가 없음을 알렸다.`,
      ],
      `${seed}:fin:double`,
    );
  }
  if (input.isTitleDefense && input.finalRank === 1) {
    return pickVariant(
      [
        `쏟아지는 견제 속에서도 ${league} 왕좌를 지켜내며 타이틀 방어에 성공했다.`,
        `모든 상대의 표적이 되고도 끝내 ${league} 정상을 내주지 않으며 챔피언의 자격을 다시 증명했다.`,
        `지키는 싸움이 더 어렵다는 통념을 깨고 ${league} 우승컵을 다시 한번 들어 올렸다.`,
        `한 번의 우승이 우연이 아니었음을 보여주듯 ${league} 수성에 성공했다.`,
      ],
      `${seed}:fin:defended`,
    );
  }
  if (input.finalRank === 1) {
    return pickVariant(
      [
        `긴 레이스 끝에 ${league} 트로피를 들어 올리며 시즌의 주인공이 됐다.`,
        `마지막까지 페이스를 잃지 않은 끝에 ${league} 정상이라는 가장 큰 보상을 받았다.`,
        `흔들리지 않는 뒷심으로 끝내 ${league} 정상을 차지했다.`,
        `38라운드에 가까운 긴 마라톤을 가장 단단한 호흡으로 완주하며 ${league} 왕좌에 올랐다.`,
        `승부처마다 가장 냉정했던 팀답게 마침내 ${league} 챔피언 자리에 우뚝 섰다.`,
      ],
      `${seed}:fin:league`,
    );
  }
  if (input.cupWon) {
    return pickVariant(
      [
        `${cup} 정상에 오르며 값진 트로피와 함께 시즌을 마쳤다.`,
        `치열한 토너먼트 끝에 ${cup} 우승컵을 들어 올리며 팀의 저력을 증명했다.`,
        `단판 승부의 압박을 이겨내고 ${cup} 트로피를 품으며 팬들에게 환호의 밤을 선물했다.`,
        `결승 무대에서 빛난 집중력으로 ${cup} 챔피언의 영예를 안았다.`,
        `리그의 아쉬움은 ${cup} 우승컵으로 달랬고, 토너먼트에 강한 팀이라는 인상을 확실히 남겼다.`,
      ],
      `${seed}:fin:cup`,
    );
  }
  if (input.hasCrisisRebound) {
    return pickVariant(
      [
        `시즌 중 고비를 딛고 반등에 성공하며 다음을 기대하게 만든 한 해였다.`,
        `흔들리던 시기를 이겨낸 뒷심이 팀의 색깔을 한층 단단하게 만들었다.`,
        `한때 찾아온 슬럼프를 정면으로 돌파해내며 쉽게 꺾이지 않는 팀으로 거듭났다.`,
        `위기 이후 더 강해진 후반 레이스가 시즌 전체의 인상을 바꿔놓았다.`,
      ],
      `${seed}:fin:rebound`,
    );
  }
  if (input.isTitleDefense && typeof input.finalRank === 'number' && input.finalRank > 1) {
    return input.finalRank <= 4
      ? pickVariant(
          [
            `디펜딩 챔피언의 왕관은 내려놓았지만 ${league} ${input.finalRank}위로 상위권 경쟁력만큼은 지켜냈다.`,
            `수성에는 실패했어도 ${league} ${input.finalRank}위로 시즌을 마치며 정상 탈환의 불씨를 남겼다.`,
            `왕좌를 지키지는 못했지만 ${league} ${input.finalRank}위라는 성적으로 쉽게 무너지지 않는 팀임을 보여줬다.`,
          ],
          `${seed}:fin:defense_lost_top`,
        )
      : pickVariant(
          [
            `지난 시즌의 왕관을 지키지 못한 채 ${league} ${input.finalRank}위로 시즌을 마치며 수성의 무게를 실감했다.`,
            `챔피언으로 출발했지만 ${league} ${input.finalRank}위에 머물며 다시 정상을 향한 숙제를 떠안았다.`,
          ],
          `${seed}:fin:defense_lost`,
        );
  }
  if ((input.finalRank ?? 99) <= 4) {
    return pickVariant(
      [
        `${league} ${input.finalRank}위로 상위권 경쟁을 완주하며 유럽 무대 자격을 증명했다.`,
        `시즌 내내 상위권 흐름을 지키며 ${league} ${input.finalRank}위로 여정을 마무리했다.`,
        `치열한 선두권 다툼 끝에 ${league} ${input.finalRank}위라는 탄탄한 성적표를 받아 들었다.`,
        `끝까지 상위권 경쟁력을 유지하며 ${league} ${input.finalRank}위로 다음 도약을 예고했다.`,
        `정상 문턱에서 몇 걸음이 모자랐지만 ${league} ${input.finalRank}위로 경쟁력만큼은 분명히 보여줬다.`,
      ],
      `${seed}:fin:top4`,
    );
  }
  if (input.ffpTier === 0 && input.chemistry >= 86) {
    return pickVariant(
      [
        `건전한 재정과 탄탄한 결속력 속에서 꾸준히 자기 색깔을 지켜냈다.`,
        `무리한 투자 없이도 단단한 팀워크로 경쟁력을 보여준 시즌이었다.`,
        `균형 잡힌 스쿼드 운영과 높은 응집력으로 흔들림 없는 시즌을 그려냈다.`,
      ],
      `${seed}:fin:clean`,
    );
  }
  return '';
}

/**
 * Generates a natural, non-repetitive 1~2 sentence football-column team description.
 * Diversifies narrative focus across 13 distinct archetypes grounded in actual season metrics:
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

  const traitInfo = input.managerTraitId ? TRAIT_PROSE[input.managerTraitId] : null;
  const traitName = input.managerTraitId
    ? MANAGER_TRAITS[input.managerTraitId]?.name ?? null
    : null;
  const tacticInfo = TACTIC_PROSE[input.tactic] ?? {
    phrase: TACTICS[input.tactic]?.name ?? input.tactic,
    flavor: '안정적인 경기 운영',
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

  const isUnderdogRebellion =
    rankDelta >= 3 && (input.finalRank ?? 99) <= 6;
  const isIronDefense =
    (gaPerGame !== null && gaPerGame <= 0.75) ||
    input.managerTraitId === 'defensive_architect' ||
    input.managerTraitId === 'catenaccio';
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
  const isChemistryMachine = input.chemistry >= 89 || effLift >= 2.3;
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
  if (isUnderdogRebellion) {
    chosen = 'underdog_rebellion';
  } else if (isIronDefense && (gaPerGame !== null && gaPerGame <= 0.72 || input.managerTraitId === 'defensive_architect')) {
    chosen = 'iron_defense';
  } else if (awkCount >= 3) {
    chosen = 'awakening_corps';
  } else {
    chosen = pickVariant(candidates, `${seed}:archetype`);
  }

  const coachTag =
    coach && input.staffCoachId
      ? `${COACH_PROSE[input.staffCoachId]} ${coach.name} 수석 코치`
      : null;
  const mgrLead =
    input.managerName && traitInfo
      ? `${formatManagerTitle(input.managerName)}의 ${traitInfo.noun}`
      : traitInfo
        ? traitInfo.style
        : traitName
          ? `${traitName} 철학`
          : input.managerName
            ? `${formatManagerTitle(input.managerName)}의 지휘`
            : '탄탄한 전술 설계';

  const finale = buildFinaleSentence(input, isUnbeatenChamp, seed);

  // --- Compose Sentence 1 & Sentence 2 by chosen focus archetype ---
  let s1 = '';
  let s2 = '';

  switch (chosen) {
    case 'underdog_rebellion': {
      const rankPhrase =
        input.finalRank === 1
          ? `${input.leagueName ? `${input.leagueName} ` : ''}정상까지 훔쳐낸 반란의 주인공이다`
          : `${input.leagueName ? `${input.leagueName} ` : ''}${input.finalRank}위까지 치고 오른 통쾌한 반란의 팀이다`;
      s1 = pickVariant(
        [
          `개막 전 예상 ${input.expectedRank}위라는 저평가를 뒤집고, ${input.formation} ${tacticInfo.phrase}에 ${traitInfo ? josa(traitInfo.style, '을/를') : '끈끈한 조직력'} 녹여내며 ${rankPhrase}.`,
          `객관적 전력의 열세를 ${input.formation} 대형의 응집력과 ${josa(tacticInfo.flavor, '으로/로')} 깨부수며 끝내 ${rankPhrase}.`,
          `누구도 우승 후보로 꼽지 않았지만, ${input.formation} ${tacticInfo.phrase} 아래 똘똘 뭉친 팀워크로 예상을 비웃으며 ${rankPhrase}.`,
          `화려한 이름값 대신 ${input.formation} ${tacticInfo.phrase}의 조직력으로 정면 돌파해, 개막 전 예상 ${input.expectedRank}위를 딛고 ${rankPhrase}.`,
          `하위권 전망을 비웃듯 ${input.formation} 대형으로 매 라운드 몸을 던진 투혼과 ${josa(mgrLead, '이/가')} 맞물리며 ${rankPhrase}.`,
          `스쿼드 몸값이 순위를 결정하지 않는다는 사실을 ${input.formation} 전술로 증명하며, 예상 ${input.expectedRank}위의 벽을 깨고 ${rankPhrase}.`,
        ],
        `${seed}:s1:underdog`,
      );
      if (awkCount > 0) {
        const awkLead =
          awakenedNames.length >= 2
            ? `${joinPair(awakenedNames[0], awakenedNames[1])} 등 ${awkCount}명의 각성이 반란의 엔진이 됐고`
            : awakenedNames[0]
              ? `시즌 중 잠재력을 깨운 ${awakenedNames[0]}의 각성이 팀의 한계를 끌어올렸고`
              : `${awkCount}명의 포텐 각성이 결정적 추동력이 됐고`;
        s2 = finale
          ? `${awkLead}, ${finale}`
          : `${awkLead} ${coachTag ? `${coachTag}의 조율까지 더해져` : '시즌 내내'} 거침없는 돌풍을 이어갔다.`;
      } else if (coachTag && finale) {
        s2 = `${coachTag}의 조율까지 맞물리며 ${finale}`;
      } else {
        s2 = finale;
      }
      break;
    }

    case 'iron_defense': {
      const defUnit =
        defenseLine.length >= 2
          ? `${joinPair(defenseLine[0], defenseLine[1])} 중심의 철벽 수비 라인`
          : defAnchor
            ? `${josa(defAnchor, '을/를')} 축으로 세운 단단한 수비진`
            : '빈틈없는 수비 블록';
      const gaNote =
        typeof input.goalsAgainst === 'number' && gaPerGame !== null && gaPerGame <= 0.78
          ? `리그 ${input.goalsAgainst}실점의 짠물 수비로 상대 공격을 꽁꽁 묶었다`
          : `${traitInfo ? `${traitInfo.vibe} ` : ''}견고한 간격 유지로 좀처럼 틈을 내주지 않았다`;
      s1 = pickVariant(
        [
          `${defUnit} 위에 ${input.formation} ${josa(tacticInfo.phrase, '을/를')} 정교하게 얹어, ${gaNote}.`,
          `${input.formation} 대형 속에서 ${josa(defUnit, '이/가')} 흔들림 없이 버텨내며 ${gaNote}.`,
          `실점을 허락하지 않는 조직력이 가장 큰 무기였던 팀으로, ${josa(defUnit, '와/과')} ${josa(tacticInfo.phrase, '으로/로')} ${gaNote}.`,
          `먼저 잠그고 날카롭게 찌르는 실리 축구 속에 ${josa(defUnit, '이/가')} 빛나며 ${gaNote}.`,
          `골문 앞을 요새처럼 걸어 잠근 ${josa(defUnit, '이/가')} 팀의 버팀목이 되며 ${gaNote}.`,
          `단단한 수비가 우승을 만든다는 격언을 ${input.formation} 전형으로 증명해내며 ${gaNote}.`,
          `상대 공격수들이 박스 근처조차 밟기 버거워했던 철벽 블록, ${josa(defUnit, '을/를')} 앞세워 ${gaNote}.`,
          `화려한 쇼보다 무실점의 미학을 택한 팀으로, ${josa(defUnit, '이/가')} 90분 내내 빗장을 걸며 ${gaNote}.`,
        ],
        `${seed}:s1:defense`,
      );
      if (coachTag && finale) {
        s2 = `${coachTag}까지 가세한 안정감 속에 ${finale}`;
      } else if (finale) {
        s2 = finale;
      } else if (coachTag) {
        s2 = `후반기 합류한 ${coachTag}의 디테일이 수비 완성도를 한 단계 더 끌어올렸다.`;
      }
      break;
    }

    case 'awakening_corps': {
      const awkSubject =
        awakenedNames.length >= 2
          ? `${joinPair(awakenedNames[0], awakenedNames[1])}${awkCount > 2 ? ` 등 ${awkCount}인` : ''}`
          : awakenedNames[0]
            ? awakenedNames[0]
            : `${awkCount}명의 숨은 원석`;
      s1 = pickVariant(
        [
          `${input.formation} ${tacticInfo.phrase} 속에서 잠재력을 터뜨린 ${josa(awkSubject, '이/가')} 팀의 체급을 통째로 바꿔놓은 포텐 각성 군단이다.`,
          `기존 평가의 한계를 깨부순 ${awkSubject}의 각성이 ${input.formation} 전술과 맞물리며 매 라운드 폭발력을 키운 팀이다.`,
          `원석을 실전 에이스로 키워낸 육성의 승리였다 — ${josa(awkSubject, '이/가')} 각성하며 ${tacticInfo.flavor}에 날카로움을 더했다.`,
          `${josa(mgrLead, '을/를')} 바탕으로 ${awkSubject}의 포텐을 깨워내며 시즌 중반부터 완전히 다른 차원의 팀으로 변모했다.`,
          `훈련장에서 갈고닦은 ${awkSubject}의 잠재력이 실전 각성으로 만개하며 ${input.formation} 스쿼드의 천장을 끌어올렸다.`,
          `이름값보다 가능성을 믿은 안목이 빛났다 — ${josa(awkSubject, '이/가')} 차례로 각성하며 경기장의 공기를 바꿨다.`,
        ],
        `${seed}:s1:awakening`,
      );
      if (coachTag && finale) {
        s2 = `${coachTag}의 지원 속에 ${finale}`;
      } else {
        s2 = finale || (coachTag ? `${coachTag}의 조율까지 더해져 탄탄한 성장 곡선을 그렸다.` : '');
      }
      break;
    }

    case 'ffp_defiance': {
      const ffpLabel = input.ffpTier === 2 ? 'FFP 2단계 영입 동결' : 'FFP 제재';
      s1 = pickVariant(
        [
          `${ffpLabel}라는 불리한 조건을 ${input.formation} ${josa(tacticInfo.phrase, '와/과')} 내부 결속력으로 정면 돌파한 뚝심의 팀이다.`,
          `이적시장 제약과 페널티를 떠안고도 흔들리지 않았고, ${josa(mgrLead, '으로/로')} 기존 자원의 최대치를 끌어냈다.`,
          `${ffpLabel}의 압박 속에서도 ${input.formation} 대형의 완성도를 지켜내며 외부의 우려를 실력으로 잠재웠다.`,
          `보강이 막힌 악조건이 오히려 팀을 단단하게 묶었고, ${josa(tacticInfo.flavor, '으로/로')} 끝까지 상위권 경쟁을 버텨냈다.`,
          `영입 없이 기존 멤버의 호흡만으로 ${ffpLabel}의 파고를 넘어선 끈질긴 응집력의 상징이었다.`,
          `외부 수혈이 제한된 상황에서도 ${input.formation} 전술의 디테일을 극대화해 꿋꿋이 승점을 쌓아 올렸다.`,
        ],
        `${seed}:s1:ffp`,
      );
      s2 = finale || (coachTag ? `중반 합류한 ${coachTag}의 보탬으로 제약 속에서도 균형을 잃지 않았다.` : '');
      break;
    }

    case 'classic_modern_harmony': {
      const clsLead =
        classicNames.length >= 2
          ? `${joinPair(classicNames[0], classicNames[1])}`
          : classicNames[0]
            ? `클래식 ${classicNames[0]}`
            : `시대의 전설 ${input.classicCount}인`;
      const modernPartner =
        awakenedNames[0] ??
        attackDuo.find((n) => !classicNames.includes(n)) ??
        midfieldAxis.find((n) => !classicNames.includes(n));
      const bridgePhrase = modernPartner
        ? `${josa(clsLead, '와/과')} 현역 주축 ${modernPartner}의 신구 조화`
        : `${clsLead}의 노련함과 현역 스쿼드의 에너지가 어우러진 신구 조화`;
      s1 = pickVariant(
        [
          `${josa(bridgePhrase, '이/가')} ${input.formation} ${tacticInfo.phrase} 안에서 매끄럽게 녹아든 팀이다.`,
          `${clsLead}의 품격이 큰 경기마다 중심을 잡아주고, 현역 선수들이 ${josa(tacticInfo.flavor, '으로/로')} 템포를 끌어올렸다.`,
          `세대를 넘나드는 조합이 돋보였다 — ${input.formation} 대형 위에서 ${josa(bridgePhrase, '이/가')} 뚜렷한 색깔을 빚어냈다.`,
          `전설의 노련미와 현역의 기동력을 ${josa(mgrLead, '으로/로')} 하나로 엮어내며 ${clsLead}의 존재감을 극대화했다.`,
          `시대를 초월한 클래식 ${clsLead}의 클래스에 현대 축구의 속도를 입혀 독특한 매력을 발산한 팀이다.`,
          `과거의 영광과 현재의 에너지를 ${input.formation} 그라운드 위에 완벽히 조화시킨 낭만의 스쿼드였다.`,
        ],
        `${seed}:s1:classic`,
      );
      s2 = finale || (coachTag ? `${coachTag}의 조율까지 더해져 세대 간 호흡이 한층 정교해졌다.` : '');
      break;
    }

    case 'explosive_firepower': {
      const gfNote =
        typeof input.goalsFor === 'number'
          ? `리그 ${input.goalsFor}골을 몰아친`
          : '매 경기 상대 골문을 두드린';
      const fireLead =
        attackDuo.length >= 2
          ? `${joinPair(attackDuo[0], attackDuo[1])} 공격 듀오를 앞세워`
          : trio.length >= 3
            ? `${trio[0]}·${trio[1]}·${trio[2]} 삼각 편대를 앞세워`
            : `${input.formation} 대형의 공격 숫자를 극대화해`;
      s1 = pickVariant(
        [
          `${fireLead} ${gfNote} 화끈한 공격 축구의 팀이다.`,
          `${input.formation} ${tacticInfo.phrase}에 ${traitInfo ? josa(traitInfo.style, '을/를') : '과감한 공격 본능'} 더해 ${gfNote} 화력을 뽐냈다.`,
          `수비보다 더 많은 득점으로 답을 내놓던 팀으로, ${fireLead} ${josa(tacticInfo.flavor, '을/를')} 마음껏 펼쳤다.`,
          `경기당 2골을 훌쩍 넘기는 화력이 상징이었고, ${input.formation} 전형 속에서 ${josa(tacticInfo.flavor, '으로/로')} 상대를 압도했다.`,
          `상대 페널티 박스를 쉴 새 없이 폭격하며 ${gfNote} 매 라운드 관중석을 열광시킨 화력 군단이다.`,
          `멈추지 않는 공격 본능이 팀의 정체성이었고, ${fireLead} 리그에서 가장 위협적인 득점력을 과시했다.`,
          `한 골을 내주면 두 골로 되갚아주는 통쾌한 직관 맛집 축구로, ${fireLead} ${gfNote} 강렬한 인상을 남겼다.`,
          `90분 내내 쉼표 없이 상대 골문을 두드린 공격 편대가 ${input.formation} 전술 위에서 폭발하며 ${gfNote} 기록을 세웠다.`,
        ],
        `${seed}:s1:firepower`,
      );
      s2 = finale || (coachTag ? `여기에 ${coachTag}까지 더해지며 득점 루트가 한층 다채로워졌다.` : '');
      break;
    }

    case 'comeback_grit': {
      s1 = pickVariant(
        [
          `시즌 중 찾아온 위기와 슬럼프 앞에서도 흔들리지 않고, ${input.formation} ${josa(tacticInfo.phrase, '으로/로')} 끝내 반등 서사를 써낸 오뚝이 같은 팀이다.`,
          `순탄치 않은 흐름 속에서도 라커룸 결속을 지켜내며 ${josa(mgrLead, '으로/로')} 승부처마다 저력을 발휘했다.`,
          `쓰러질 듯 흔들리던 고비를 오히려 도약의 발판으로 삼아, ${josa(tacticInfo.flavor, '으로/로')} 후반 레이스를 뜨겁게 달궜다.`,
          `쉽지 않았던 일정과 고비를 정면으로 견뎌내며 경기 끝까지 포기하지 않는 투혼을 각인시킨 팀이다.`,
          `위기 속에서 진짜 강팀의 면모가 드러났다 — ${input.formation} 대형을 다잡으며 후반전마다 무서운 뒷심을 뿜어냈다.`,
        ],
        `${seed}:s1:comeback_grit`,
      );
      s2 =
        coachTag && finale
          ? `${coachTag}의 합류가 반등의 촉매가 되며 ${finale}`
          : finale || (coachTag ? `${coachTag}의 지원 속에 후반기 완전히 살아난 경기력을 보여줬다.` : '');
      break;
    }

    case 'bench_depth_engine': {
      const benchCnt = input.rotationBenchContributors ?? 3;
      s1 = pickVariant(
        [
          `베스트 11에만 기대지 않고 ${benchCnt}명 이상의 교체 자원이 고르게 제 몫을 해낸 두터운 스쿼드 운용의 모범이었다.`,
          `후반 승부처마다 벤치 카드가 경기 흐름을 뒤집으며, ${input.formation} ${tacticInfo.phrase}의 에너지를 90분 내내 유지한 팀이다.`,
          `주전과 백업의 경계가 옅을 만큼 촘촘한 로테이션을 가동해 긴 시즌 체력전에서 확실한 우위를 점했다.`,
          `${josa(mgrLead, '을/를')} 스쿼드 전원에게 이식해, 누가 출전해도 흔들리지 않는 일관된 ${josa(tacticInfo.phrase, '을/를')} 구현했다.`,
          `선발과 교체를 아우르는 총력전 운영이 강점이었고, 빡빡한 일정 속에서도 신선한 템포를 잃지 않았다.`,
        ],
        `${seed}:s1:bench_depth`,
      );
      s2 =
        coachTag && finale
          ? `${coachTag}의 컨디션·전술 조율까지 맞물리며 ${finale}`
          : finale || '풍부한 스쿼드 뎁스가 시즌 막판 체력 싸움에서 결정적 차이를 만들어냈다.';
      break;
    }

    case 'chemistry_machine': {
      s1 = pickVariant(
        [
          `팀 케미스트리 ${input.chemistry}의 끈끈한 시너지가 피치 전 구역을 연결하며, 이름값 이상의 실효 전력을 뽑아낸 팀이다.`,
          `눈빛만 봐도 통하는 유기적인 패스 연결과 ${input.formation} ${josa(tacticInfo.phrase, '이/가')} 완벽히 맞물린 시너지 머신이었다.`,
          `개인의 기량보다 11명의 연결이 먼저 빛났다 — 높은 조직력과 ${josa(tacticInfo.flavor, '으로/로')} 매 경기 주도권을 놓치지 않았다.`,
          `${josa(mgrLead, '와/과')} 선수단 시너지가 극대화되며, 실제 체감 전력이 스쿼드 평균을 훌쩍 뛰어넘었다.`,
          `물 흐르듯 이어지는 측면·중원 호흡이 가장 큰 무기였고, ${input.formation} 전형 안에서 완벽한 하모니를 이뤘다.`,
          `패스 한 번의 템포까지 약속된 움직임으로 ${input.chemistry} 케미스트리의 위력을 매 라운드 증명해낸 팀이다.`,
          `톱니바퀴처럼 맞물린 11인의 연계 플레이가 ${input.formation} 대형의 빈틈을 완벽히 메웠다.`,
          `개별 선수들의 합을 훌쩍 뛰어넘는 응집력으로 경기 내내 일관된 ${josa(tacticInfo.flavor, '을/를')} 구현했다.`,
        ],
        `${seed}:s1:chem_machine`,
      );
      if (awakenedNames.length > 0 && awkCount >= 2) {
        s2 = finale
          ? `여기에 ${awakenedNames[0]} 등 ${awkCount}명의 각성까지 더해지며 ${finale}`
          : `끈끈한 시너지 속에서 ${awakenedNames[0]} 등 ${awkCount}명이 포텐을 각성하며 전력이 한층 더 올라갔다.`;
      } else {
        s2 = coachTag && finale ? `${coachTag}의 디테일이 더해져 ${finale}` : finale;
      }
      break;
    }

    case 'trophy_dynasty': {
      s1 = pickVariant(
        [
          `시즌 내내 압도적인 완성도를 과시하며 ${input.formation} ${josa(tacticInfo.phrase, '을/를')} 우승의 정석으로 끌어올린 챔피언 군단이다.`,
          `${josa(mgrLead, '을/를')} 중심으로 공수 어느 구석에도 빈틈을 허용하지 않으며 명실상부 최강의 지배력을 뽐냈다.`,
          `큰 무대일수록 더 차갑고 강했다 — ${josa(tacticInfo.flavor, '와/과')} 단단한 위닝 멘탈리티로 트로피 레이스를 지배했다.`,
          `개막부터 피날레까지 우승 후보의 품격을 잃지 않았고, ${input.formation} 대형 위에서 완벽한 경기 운영을 선보였다.`,
          `경쟁 팀들에게 틈을 주지 않는 꾸준함과 승부처 결정력으로 구단의 황금기를 활짝 열어젖힌 팀이다.`,
          `한 번 잡은 주도권을 놓지 않는 냉정한 경기력으로 ${input.formation} 우승 공식을 완성했다.`,
          `강팀과의 정면 승부에서도 흔들리지 않은 배짱과 ${josa(tacticInfo.phrase, '이/가')} 정상 등극의 열쇠가 됐다.`,
          `위기 관리 능력과 폭발력을 동시에 갖춘 완성형 스쿼드로 시즌 내내 우승권의 기준을 제시했다.`,
        ],
        `${seed}:s1:dynasty`,
      );
      s2 =
        coachTag && finale
          ? `${coachTag}의 뒷받침 속에 ${finale}`
          : finale;
      break;
    }

    case 'tactical_identity': {
      // Pure Team / Manager / Coach / Chemistry / Rotation identity — ZERO player names!
      const rotationNote = hasStrongRotation
        ? '선발과 벤치를 가리지 않는 두터운 로테이션'
        : input.chemistry >= 88
          ? '물 흐르듯 맞물린 높은 팀 케미스트리'
          : '빈틈없는 팀 조직력';
      s1 = pickVariant(
        [
          `특정 스타에 기대지 않고 ${josa(mgrLead, '와/과')} ${input.formation} ${tacticInfo.phrase}의 완성도로 승부한 팀이다.`,
          `${josa(rotationNote, '이/가')} 가장 큰 강점이었던 시즌으로, ${input.formation} 대형 속에서 ${josa(tacticInfo.flavor, '을/를')} 일관되게 구현했다.`,
          `개인기보다 시스템이 먼저 보였던 팀이다. ${josa(mgrLead, '을/를')} ${input.formation} ${josa(tacticInfo.phrase, '으로/로')} 정교하게 풀어내며 기대 이상의 실효 전력을 뽑아냈다.`,
          `11명이 하나의 유기체처럼 움직인 ${input.formation} ${josa(tacticInfo.phrase, '와/과')} ${josa(rotationNote, '이/가')} 시즌 내내 팀을 지탱했다.`,
          coachTag
            ? `${mgrLead}에 ${coachTag}의 디테일이 더해지며, ${input.formation} ${josa(tacticInfo.phrase, '이/가')} 한층 날카롭게 다듬어진 팀이다.`
            : `${traitInfo ? `${traitInfo.vibe} ` : ''}${input.formation} ${josa(tacticInfo.phrase, '와/과')} ${josa(rotationNote, '으로/로')} 자기만의 팀 색깔을 선명하게 각인시켰다.`,
          `화려한 개인 전술보다 짜임새 있는 구조로 답을 찾았다 — ${input.formation} 대형의 균형감과 ${josa(tacticInfo.flavor, '이/가')} 돋보인 시즌이었다.`,
          `전술판 위의 설계가 그대로 그라운드에 옮겨진 팀으로, ${josa(rotationNote, '와/과')} ${josa(tacticInfo.phrase, '이/가')} 깔끔한 시너지를 냈다.`,
          `상대 맞춤형 대응과 ${input.formation} 라인 간격 유지로 시즌 내내 기복 적은 안정감을 보여줬다.`,
          `선수 개개인의 장점을 ${josa(mgrLead, '으로/로')} 한데 묶어내며 뚜렷한 전술 정체성을 구축한 시즌이었다.`,
        ],
        `${seed}:s1:tactical`,
      );
      if (coachTag && !s1.includes(coach!.name)) {
        s2 = finale
          ? `중반 합류한 ${coachTag}의 조율까지 어우러지며 ${finale}`
          : `후반기 가세한 ${coachTag}의 뒷받침 속에 끝까지 균형 잡힌 경기력을 유지했다.`;
      } else {
        s2 = finale || (hasStrongRotation ? '주전과 교체의 격차가 크지 않은 스쿼드 운용이 긴 레이스에서 진가를 발휘했다.' : '');
      }
      break;
    }

    case 'spine_duo_trio': {
      const subPool: string[] = [];
      if (attackDuo.length >= 2) {
        subPool.push(
          `${joinPair(attackDuo[0], attackDuo[1])} 공격 듀오가 최전방에서 호흡을 맞추며 ${input.formation} ${tacticInfo.phrase}의 파괴력을 극대화한 팀이다.`,
          `상대 수비를 양옆으로 찢어놓은 ${joinPair(attackDuo[0], attackDuo[1])} 콤비가 ${tacticInfo.flavor}의 마침표를 책임졌다.`,
          `최전방에서 찰떡 호흡을 자랑한 ${joinPair(attackDuo[0], attackDuo[1])}의 결정력이 ${input.formation} 전술에 날개를 달아줬다.`,
          `서로의 공간을 열어주며 득점을 합작한 ${joinPair(attackDuo[0], attackDuo[1])} 투톱 라인이 매 라운드 상대 골문을 위협했다.`,
        );
      }
      if (midfieldAxis.length >= 2) {
        subPool.push(
          `${joinPair(midfieldAxis[0], midfieldAxis[1])} 중원 콤비가 경기의 템포를 쥐고 흔들며 ${input.formation} ${tacticInfo.phrase}에 생기를 불어넣었다.`,
          `허리에서 중심을 잡은 ${joinPair(midfieldAxis[0], midfieldAxis[1])}의 안정감 위에 ${josa(mgrLead, '이/가')} 자연스럽게 얹힌 팀이다.`,
          `공수 전환의 나침반 역할을 해낸 ${joinPair(midfieldAxis[0], midfieldAxis[1])} 듀오가 경기의 주도권을 단단히 틀어쥐었다.`,
          `중원 싸움에서 좀처럼 밀리지 않았던 ${joinPair(midfieldAxis[0], midfieldAxis[1])} 라인이 팀 전체의 리듬을 지휘했다.`,
        );
      }
      if (defenseLine.length >= 2) {
        subPool.push(
          `${joinPair(defenseLine[0], defenseLine[1])}의 탄탄한 후방 지지대 덕분에 ${input.formation} ${josa(tacticInfo.phrase, '을/를')} 자신 있게 밀어붙일 수 있었던 팀이다.`,
          `뒷문을 든든히 지킨 ${joinPair(defenseLine[0], defenseLine[1])} 수비 축이 공격진의 과감한 전진을 뒷받침했다.`,
          `위험 지역을 빈틈없이 차단한 ${joinPair(defenseLine[0], defenseLine[1])}의 호흡이 승점 관리의 버팀목이 됐다.`,
        );
      }
      if (trio.length >= 3) {
        subPool.push(
          `${trio[0]}·${trio[1]}·${trio[2]} 삼각 편대가 공수의 뼈대를 세우고, ${josa(tacticInfo.flavor, '으로/로')} 매 경기 주도권을 쥔 팀이다.`,
          `${trio[0]}에서 ${trio[1]}, 그리고 ${josa(trio[2], '으로/로')} 이어지는 척추 라인이 ${input.formation} 축구의 완성도를 끌어올렸다.`,
          `${trio[0]}·${trio[1]}·${josa(trio[2], '으로/로')} 이어진 핵심 삼각축이 공수 전환마다 날카로운 결을 만들어냈다.`,
        );
      }
      s1 = pickVariant(
        subPool.length > 0
          ? subPool
          : [`${josa(mgrLead, '을/를')} ${input.formation} ${josa(tacticInfo.phrase, '으로/로')} 구현하며 균형 잡힌 팀 색깔을 보여줬다.`],
        `${seed}:s1:spine`,
      );
      if (awkCount > 0 && awakenedNames[0]) {
        s2 = finale
          ? `여기에 ${awakenedNames[0]}의 각성까지 더해지며 ${finale}`
          : `시즌 중 ${awakenedNames[0]}의 잠재력 각성이 더해지며 스쿼드의 두께가 한층 두터워졌다.`;
      } else if (coachTag && finale) {
        s2 = `${coachTag}의 조율까지 뒷받침되며 ${finale}`;
      } else {
        s2 = finale;
      }
      break;
    }

    case 'balanced_ace':
    default: {
      const leadAce = aceName ?? '핵심 에이스';
      s1 = pickVariant(
        [
          `${josa(leadAce, '을/를')} 중심축으로 세우고 ${input.formation} ${josa(tacticInfo.phrase, '으로/로')} 매 경기 흐름을 주도한 팀이다.`,
          `${josa(mgrLead, '을/를')} 피치 위에서 구현한 ${leadAce}의 꾸준한 활약이 ${input.formation} 전술의 완성도를 끌어올렸다.`,
          `승부처마다 해결사로 나선 ${leadAce}의 존재감과 ${josa(tacticInfo.flavor, '이/가')} 조화를 이룬 시즌이었다.`,
          `팀이 답을 찾을 때마다 앞장선 ${leadAce}의 클래스가 ${input.formation} 스쿼드 전체에 확신을 불어넣었다.`,
          `${leadAce}의 꾸준한 퍼포먼스 위에 ${tacticInfo.phrase}의 조직력을 정교하게 얹으며 안정적인 시즌을 치렀다.`,
          `결정적인 순간마다 경기의 균형을 깬 ${leadAce}의 영향력이 ${input.formation} 전형 속에서 유독 빛났다.`,
          `공수 전반에 안정감을 불어넣은 ${leadAce}의 활약과 ${josa(mgrLead, '이/가')} 어우러져 단단한 시즌을 완성했다.`,
        ],
        `${seed}:s1:ace`,
      );
      s2 =
        coachTag && finale
          ? `${coachTag}의 지원까지 더해져 ${finale}`
          : finale || (coachTag ? `${coachTag}의 합류가 후반 레이스에 안정감을 보탰다.` : '');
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
          `이미 팀의 기둥으로 자리 잡은 ${josa(label, '이/가')} 중심을 지킨 가운데 ${finale}`,
          `앞선 시즌 껍질을 깬 ${josa(label, '이/가')} 이제는 팀의 얼굴로 경기를 이끌었고, ${finale}`,
          `프랜차이즈 스타로 자리매김한 ${josa(label, '이/가')} 중요한 순간마다 무게중심을 잡아줬고, ${finale}`,
          `이제는 상대가 먼저 경계하는 이름이 된 ${josa(label, '이/가')} 앞장섰고, ${finale}`,
        ],
        `${seed}:franchise:merge`,
      );
    } else {
      franchiseSentence = pickVariant(
        [
          `이미 팀의 기둥으로 자리 잡은 ${josa(label, '은/는')} 올 시즌에도 흔들림 없이 중심을 지켰다.`,
          `앞선 시즌 잠재력을 터뜨린 ${josa(label, '이/가')} 이제는 팀의 얼굴이 되어 경기를 이끌었다.`,
          `${josa(label, '은/는')} 더 이상 성장 중인 유망주가 아니라 상대가 먼저 경계하는 팀의 기둥이었다.`,
          `프랜차이즈 스타로 자리매김한 ${josa(label, '이/가')} 승부처마다 팀의 무게중심을 잡아줬다.`,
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
  return events.map((ev) => `${ev.scorerName} ${ev.minute}'`);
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

interface CrisisAftermathContext {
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
  const nearbyTrade = ctx.tradeHistory.find(
    (tr) => tr.round >= crisisEndRound - 2 && tr.round <= crisisEndRound + 6,
  );
  const nearbyAwakening = ctx.awakenedPlayers.find(
    (p) =>
      p.awakening &&
      p.awakening.competition === 'league' &&
      p.awakening.round >= crisisEndRound &&
      p.awakening.round <= crisisEndRound + 7,
  );
  const nearbyCoach =
    ctx.hiredCoachName &&
    Math.abs(ctx.halfRound - crisisEndRound) <= 6;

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
        h.round <= crisisEndRound + 4 &&
        atCrisis &&
        (h.formation !== atCrisis.formation || h.tactic !== atCrisis.tactic),
    );
    variedTacticsAfter = Boolean(afterEntry);
  }

  const catalysts: string[] = [];
  if (nearbyAwakening) {
    catalysts.push(`${formatPlayerRecordName(nearbyAwakening)}의 포텐 각성`);
  }
  if (nearbyTrade && nearbyTrade.receivedPlayers.length > 0) {
    catalysts.push(`${nearbyTrade.receivedPlayers[0].name} 영입 보강`);
  }
  if (nearbyCoach && ctx.hiredCoachName) {
    catalysts.push(`${ctx.hiredCoachName} 수석 코치 합류`);
  }
  if (variedTacticsAfter) {
    catalysts.push('과감한 전술 변주');
  }

  const isRebound =
    (afterMatches.length >= 3 && wins >= Math.ceil(afterMatches.length * 0.6)) ||
    (afterMatches.length >= 2 && wins >= 2 && losses === 0);

  if (isRebound) {
    const catalystPhrase =
      catalysts.length > 0 ? `${josa(catalysts[0], '을/를')} 계기로 ` : '';
    const clause = pickVariant(
      [
        `그러나 ${catalystPhrase}곧바로 이어진 ${afterMatches.length}경기에서 ${wins}승을 거두며 보란 듯이 흐름을 되돌렸다.`,
        `하지만 흔들림은 길지 않았고, ${catalystPhrase}이후 ${afterMatches.length}경기 ${wins}승으로 반등의 발판을 마련했다.`,
        `위기 직후 ${catalystPhrase}전열을 추스르며 다음 ${afterMatches.length}경기 중 ${wins}경기를 잡아내며 분위기를 뒤집었다.`,
      ],
      `${seed}:rebound`,
    );
    return { hasRebound: true, clause };
  }

  if (afterMatches.length >= 3 && wins <= 1) {
    const clause = pickVariant(
      [
        `이후에도 ${afterMatches.length}경기 ${wins}승에 그치며 좀처럼 탈출구를 찾지 못한 아쉬운 구간으로 남았다.`,
        `전열을 정비하려 애썼지만 이어진 ${afterMatches.length}경기에서도 ${wins}승에 머물며 끝내 두꺼운 벽을 체감했다.`,
      ],
      `${seed}:wall`,
    );
    return { hasRebound: false, clause };
  }

  if (catalysts.length > 0) {
    return {
      hasRebound: ctx.finalRank <= 4,
      clause: `이 고비를 넘기기 위해 ${josa(catalysts[0], '으로/로')} 돌파구를 모색하며 시즌의 방향을 다시 잡았다.`,
    };
  }

  return {
    hasRebound: ctx.finalRank <= 3,
    clause:
      ctx.finalRank <= 2
        ? '아픈 교훈을 삼킨 뒤 다시 집중력을 끌어올리며 우승 경쟁의 끈을 놓지 않았다.'
        : '시즌 후반을 향한 과제를 남긴 쓰라린 분기점이었다.',
  };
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
    aiOvrs.length > 0
      ? aiOvrs.filter((v) => v > input.baseAvgOvr + 0.1).length + 1
      : undefined;

  const clubOnlyStatsMap = projectStatsMapForClub(
    input.combinedStatsMap,
    userClubId,
  );
  const userStats = Object.values(clubOnlyStatsMap).filter(
    (s) => s.appearances >= 3,
  );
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
  const midfieldAxisNames = [...userStats]
    .filter((s) => s.position === 'MF')
    .sort((a, b) => b.avgRating - a.avgRating || b.appearances - a.appearances)
    .slice(0, 2)
    .map((s) => s.playerName);
  const defSorted = [...userStats]
    .filter((s) => s.position === 'DF' || s.position === 'GK')
    .sort((a, b) => b.avgRating - a.avgRating || b.cleanSheets - a.cleanSheets);
  const defAnchorStat = defSorted[0];
  const defAnchorFallback = squad
    .filter((p) => p.position === 'DF' || p.position === 'GK')
    .sort((a, b) => b.ovr - a.ovr)[0];
  const defenseLineNames = defSorted.slice(0, 2).map((s) => s.playerName);
  const trioNames = [...userStats]
    .sort((a, b) => b.avgRating - a.avgRating || b.goals + b.assists - (a.goals + a.assists))
    .slice(0, 3)
    .map((s) => s.playerName);
  const rotationBenchContributors = userStats.filter(
    (s) => s.subAppearances >= 4 || (s.appearances >= 10 && s.starts < s.appearances * 0.6),
  ).length;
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
  const halfRound = Math.max(10, Math.round(input.totalRounds / 2));
  const sortedLeagueMatches = [...input.userMatchHistory].sort(
    (a, b) => a.round - b.round,
  );
  const hiredCoach = input.staffCoachId ? STAFF_COACHES[input.staffCoachId] : null;
  const tacticalHistory = input.tacticalAdaptation?.history ?? [];
  const tradeHistory = input.tradeHistory ?? [];

  const aftermathCtx: CrisisAftermathContext = {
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

  let hadCrisisRebound = false;
  let hadMajorCrisis = false;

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
    const openScorers = formatGoalScorerList(opener, userClubId).slice(0, 2);
    const scorerSuffix =
      openScorers.length > 0 ? `(${openScorers.join(', ')})` : '';
    const fastSeasonExtras: Partial<Record<StorySeasonNumber, readonly string[]>> = {
      1: [
        `낯선 출발선이었지만 망설임은 없었다. ${openInfo.oppName}전 ${josa(`${openInfo.ug}-${openInfo.og}${scorerSuffix}`, '을/를')} 시작으로 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패를 거두며 리그에 이름을 알렸다.`,
      ],
      2: isTitleDefense
        ? [
            `견제는 거셌지만 챔피언의 발걸음은 흔들리지 않았다. 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 수성의 첫 관문을 가볍게 넘었다.`,
          ]
        : [
            `지난 시즌보다 한결 단단해진 호흡이 곧바로 결과로 나왔다. 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 출발부터 판을 흔들었다.`,
          ],
      3: [
        `마지막 시즌의 첫 페이지는 기세로 채워졌다. ${openInfo.oppName}전 ${openInfo.ug}-${openInfo.og}에 이어 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패를 쌓으며 결말을 향한 질주를 시작했다.`,
      ],
    };
    const rockySeasonExtras: string[] =
      seasonNumber === 2 && isTitleDefense
        ? [
            `챔피언을 겨냥한 상대들의 맞춤 대응에 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 흔들리며, 수성이 결코 쉽지 않을 것임을 일찍 실감했다.`,
          ]
        : seasonNumber === 3
          ? [
              `마지막 시즌의 출발은 무거웠다. 초반 ${earlySlice.length}경기에서 ${el}패를 떠안으며 남은 시간이 많지 않다는 조급함과 싸워야 했다.`,
            ]
          : seasonNumber === 1
            ? [
                `모든 것이 처음이라 서툴렀다. 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 리그의 높은 문턱부터 실감했다.`,
              ]
            : seasonNumber === 2
              ? [
                  `두 번째 시즌에도 출발은 매끄럽지 않았다. 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 다시 한번 해법 찾기에 나서야 했다.`,
                ]
              : [];
    let openingSentence = '';
    if (earlySlice.length >= 4 && ew >= 4) {
      openingSentence = pickVariant(
        seasonPool(
          [
            `개막전 ${openInfo.oppName}전 ${openInfo.ug}-${openInfo.og} 승리${scorerSuffix}로 기분 좋게 문을 연 뒤, 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 단숨에 선두권에 안착했다.`,
            `시즌 첫날부터 ${input.formation} 전술이 매끄럽게 돌아갔다. 초반 ${earlySlice.length}경기에서 ${ew}승 ${ed}무 ${el}패를 쓸어 담으며 일찌감치 우승 경쟁을 예고했다.`,
            `${openInfo.oppName}전 ${josa(`${openInfo.ug}-${openInfo.og}${scorerSuffix}`, '을/를')} 시작으로 초반 ${earlySlice.length}경기를 ${ew}승 ${ed}무 ${el}패로 돌파하며 거침없이 치고 나갔다.`,
            `출발 걸음이 유난히 가벼웠다. ${openInfo.oppName}전 ${josa(`${openInfo.ug}-${openInfo.og}`, '을/를')} 신호탄 삼아 초반 ${earlySlice.length}경기 ${ew}승을 챙기며 순위표 윗줄을 선점했다.`,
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
          `출발은 순탄치 않았다. 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 불안하게 흔들리며, ${input.formation} 호흡을 맞추는 데 예상보다 시간이 걸렸다.`,
          `개막 직후 ${earlySlice.length}경기에서 ${el}패를 떠안으며 조용히 시험대에 올랐지만, 빠르게 전열을 가다듬으며 긴 시즌의 해법을 찾아 나섰다.`,
          `초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패 — 기대보다 무거웠던 출발선에서 팀의 진짜 시험이 시작됐다.`,
          ...rockySeasonExtras,
        ],
        `${storySeed}:open:rocky`,
      );
    } else if (openInfo.outcome === 'W') {
      openingSentence = pickVariant(
        [
          `개막전 ${openInfo.oppName}전 ${openInfo.ug}-${openInfo.og}${scorerSuffix} 승리로 산뜻하게 출항했고, 초반 ${earlySlice.length}경기를 ${ew}승 ${ed}무 ${el}패로 차분히 넘겼다.`,
          `${openInfo.oppName}전을 ${josa(`${openInfo.ug}-${openInfo.og}`, '으로/로')} 잡으며 첫 단추를 잘 끼웠고, 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패의 안정감 있는 출발을 보였다.`,
          `첫 승점 3을 ${openInfo.oppName}전 ${josa(`${openInfo.ug}-${openInfo.og}${scorerSuffix}`, '으로/로')} 챙긴 뒤, 초반 ${earlySlice.length}경기를 ${ew}승 ${ed}무 ${el}패로 무리 없이 소화했다.`,
          `개막전 승리(${openInfo.oppName}전 ${openInfo.ug}-${openInfo.og})의 여운을 안고 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 순항했다.`,
        ],
        `${storySeed}:open:win`,
      );
    } else {
      openingSentence = pickVariant(
        [
          `개막전 ${openInfo.oppName}전(${openInfo.ug}-${openInfo.og})으로 막을 올린 뒤 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 긴 레이스의 감각을 조율했다.`,
          `${openInfo.oppName}전(${openInfo.ug}-${openInfo.og})으로 시작된 시즌 초반, ${ew}승 ${ed}무 ${el}패를 기록하며 서서히 팀의 리듬을 찾아갔다.`,
          `개막전 ${openInfo.oppName}전 ${josa(`${openInfo.ug}-${openInfo.og}`, '은/는')} 아쉬움이 남았지만, 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 조금씩 균형을 맞춰 나갔다.`,
          `화끈한 출발은 아니었다. ${openInfo.oppName}전 ${openInfo.ug}-${openInfo.og} 이후 초반 ${earlySlice.length}경기 ${ew}승 ${ed}무 ${el}패로 탐색전 같은 시간이 이어졌다.`,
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
        tag: el >= 2 ? '험난한 출발' : '시즌 출항',
        title:
          ew >= 4
            ? `초반 ${earlySlice.length}경기 ${ew}승 쾌조의 스타트`
            : el >= 2
              ? `초반 ${el}패의 흔들림 속에 시작한 시즌`
              : `${openInfo.oppName}전으로 막을 올린 대장정`,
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
      const follow = buildCrisisFollowUpClause(eR, aftermathCtx, `${storySeed}:slump:${sR}`);
      if (follow.hasRebound) hadCrisisRebound = true;

      const leadText = useLoss
        ? pickVariant(
            seasonPool(
              [
                `${sR}라운드부터 ${eR}라운드까지 ${maxLoss}연패의 늪에 빠지며 시즌 최대의 위기를 맞았다.`,
                `${sR}R~${eR}R 내리 ${maxLoss}경기를 내주며 라커룸 분위기가 무겁게 가라앉았다.`,
                sR > 6
                  ? `잘 나가던 흐름에 급제동이 걸렸다. ${sR}라운드부터 ${maxLoss}연패를 당하며 순위 경쟁이 크게 흔들렸다.`
                  : `시즌 초반부터 먹구름이 짙었다. ${sR}라운드부터 ${maxLoss}연패를 당하며 순위표 아래쪽에서 출발해야 했다.`,
                `먹구름은 ${sR}라운드에 몰려왔다. ${eR}라운드까지 ${maxLoss}경기 연속 패배가 이어지며 팀 전체가 길을 잃은 듯 보였다.`,
                `승리의 감각이 갑자기 사라졌다. ${sR}R부터 ${eR}R까지 ${maxLoss}연패, 경기장을 떠나는 팬들의 발걸음도 무거워졌다.`,
              ],
              seasonNumber,
              {
                1: [`첫 시즌의 성장통이 한꺼번에 찾아왔다. ${sR}R~${eR}R ${maxLoss}연패로 리그의 냉정함을 온몸으로 배웠다.`],
                2: isTitleDefense
                  ? [`챔피언의 위엄에 금이 가기 시작했다. ${sR}라운드부터 ${maxLoss}연패를 당하며 디펜딩 챔피언을 향한 의심의 목소리가 커졌다.`]
                  : [`두 번째 시즌에도 고비는 피해 가지 않았다. ${sR}R~${eR}R ${maxLoss}연패가 성장의 속도를 가로막았다.`],
                3: [`마지막 시즌이라 더 뼈아팠다. ${sR}라운드부터 ${eR}라운드까지 ${maxLoss}연패가 이어지며 남은 시간에 대한 압박이 커졌다.`],
              },
            ),
            `${storySeed}:slump:loss`,
          )
        : pickVariant(
            [
              `${sR}라운드부터 ${eR}라운드까지 ${maxWinless}경기 연속 무승(${bestWinlessDraws}무 ${bestWinlessLosses}패)에 묶이며 답답한 슬럼프를 겪었다.`,
              `좀처럼 승전보가 울리지 않던 시기였다. ${sR}R~${eR}R ${maxWinless}경기 무승으로 승점이 빠르게 깎여 나갔다.`,
              `${sR}R~${eR}R 사이 ${bestWinlessDraws}무 ${bestWinlessLosses}패의 긴 무승 터널을 지나며 팀 전체가 시험대에 올랐다.`,
              `이기는 법을 잠시 잊은 듯했다. ${sR}라운드부터 ${maxWinless}경기 동안 승리 없이 ${bestWinlessDraws}무 ${bestWinlessLosses}패에 그쳤다.`,
              `골망은 좀처럼 흔들리지 않았고 승점은 하나씩만 쌓였다. ${sR}R~${eR}R ${maxWinless}경기 무승은 인내심의 시험이었다.`,
              ...(seasonNumber === 2 && isTitleDefense
                ? [`챔피언을 상대로 몸을 던지는 상대들 앞에서 ${sR}R~${eR}R ${maxWinless}경기 무승이 이어지며 수성의 길이 험난해졌다.`]
                : seasonNumber === 3
                  ? [`마지막 시즌의 시계는 빠르게 흘렀지만 승리는 오지 않았다. ${sR}R~${eR}R ${maxWinless}경기 무승의 정체가 길게 이어졌다.`]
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
          tag: useLoss ? '연패 슬럼프' : '무승 고비',
          title: useLoss
            ? `${sR}R~${eR}R ${maxLoss}연패의 위기${follow.hasRebound ? '와 반등' : ''}`
            : `${sR}R~${eR}R ${maxWinless}경기 무승 침체${follow.hasRebound ? ' 돌파' : ''}`,
          detail: `${leadText} ${follow.clause}`,
          metric: useLoss ? `${maxLoss}연패` : `${maxWinless}G 무승`,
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
    const compTag =
      worstSetback.match.competitionLabel ??
      (worstSetback.match.competition === 'ucl'
        ? 'UCL'
        : worstSetback.match.competition === 'cup'
          ? input.cup?.meta.koreanName ?? '컵대회'
          : `${worstSetback.match.round}R`);
    const sbOrder =
      worstSetback.match.competition === 'ucl'
        ? input.totalRounds + 2.2
        : worstSetback.match.competition === 'cup'
          ? Math.max(12, input.totalRounds - 5.5)
          : worstSetback.match.round + 0.18;
    const follow =
      (worstSetback.match.competition ?? 'league') === 'league'
        ? buildCrisisFollowUpClause(
            worstSetback.match.round,
            aftermathCtx,
            `${storySeed}:setback:${worstSetback.match.round}`,
          )
        : {
            hasRebound: false,
            clause: '실점 장면을 되짚으며 남은 일정의 경계심을 다시 조였다.',
          };
    if (follow.hasRebound) hadCrisisRebound = true;

    const detailLead =
      worstSetback.kind === 'blown_lead'
        ? pickVariant(
            [
              `전반을 ${josa(`${worstSetback.htU}-${worstSetback.htO}`, '으로/로')} 앞선 채 마치고도 후반 집중력이 무너지며 ${worstSetback.oppName}에 ${worstSetback.ug}-${worstSetback.og} 역전패를 당했다.`,
              `다 잡았던 경기였다. ${worstSetback.oppName}전 전반 ${worstSetback.htU}-${worstSetback.htO} 리드를 지키지 못하고 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 쓰라리게 뒤집혔다.`,
              `하프타임까지는 완벽했다. 그러나 ${worstSetback.oppName}전 후반 45분 동안 흐름을 통째로 내주며 ${worstSetback.htU}-${worstSetback.htO} 리드가 ${worstSetback.ug}-${worstSetback.og} 패배로 바뀌었다.`,
            ],
            `${storySeed}:sb:blown`,
          )
        : pickVariant(
            [
              `${josa(worstSetback.oppName, '을/를')} 상대로 ${worstSetback.ug}-${worstSetback.og} 완패를 당하며 수비 간격과 전술 대응의 허점이 고스란히 드러났다.`,
              `${compTag} ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og} 대패는 시즌을 통틀어 가장 쓰라린 밤으로 기억된다.`,
              `변명의 여지가 없는 패배였다. ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og}, 스코어보드가 모든 것을 말해줬다.`,
              `${josa(worstSetback.oppName, '와/과')}의 ${compTag} 맞대결은 ${josa(`${worstSetback.ug}-${worstSetback.og}`, '으로/로')} 끝났고, 그날의 실점 장면들은 오래도록 복기의 대상이 됐다.`,
            ],
            `${storySeed}:sb:heavy`,
          );

    beats.push({
      order: sbOrder,
      priority: 86,
      highlight: {
        kind: 'setback',
        period: compTag,
        tag: worstSetback.kind === 'blown_lead' ? '쓰라린 역전패' : '뼈아픈 완패',
        title:
          worstSetback.kind === 'blown_lead'
            ? `${compTag} ${worstSetback.oppName}전 ${worstSetback.htU}-${worstSetback.htO} → ${worstSetback.ug}-${worstSetback.og} 역전패`
            : `${compTag} ${worstSetback.oppName}전 ${worstSetback.ug}-${worstSetback.og} 충격패`,
        detail: `${detailLead} ${follow.clause}`,
        metric: `${worstSetback.ug}-${worstSetback.og}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 4) Key Player Injury Crisis (from storyCrisisLog) (Task 3)
  // ---------------------------------------------------------------------------
  const loggedInjuries = input.storyCrisisLog?.keyInjuries ?? [];
  const worstInjury = [...loggedInjuries]
    .filter((inj) => inj.matchesMissed >= 2 || inj.ovr >= 82)
    .sort((a, b) => b.matchesMissed * 10 + b.ovr - (a.matchesMissed * 10 + a.ovr))[0];
  if (worstInjury) {
    hadMajorCrisis = true;
    const follow = buildCrisisFollowUpClause(
      worstInjury.round,
      aftermathCtx,
      `${storySeed}:inj:${worstInjury.round}`,
    );
    if (follow.hasRebound) hadCrisisRebound = true;
    const sevLabel =
      worstInjury.severity === 'severe'
        ? '장기 부상'
        : worstInjury.severity === 'moderate'
          ? '중상'
          : '부상';
    const injPeriod =
      worstInjury.competition === 'ucl'
        ? 'UCL 무대'
        : worstInjury.competition === 'cup'
          ? '컵대회'
          : `${worstInjury.round}R`;
    const injDetail = pickVariant(
      [
        `${injPeriod} 무렵 핵심 자원 ${josa(worstInjury.playerName, '이/가')} ${sevLabel}(${worstInjury.matchesMissed}경기 이탈)로 빠지며 스쿼드 운용에 비상이 걸렸다. ${follow.clause}`,
        `주축 ${worstInjury.playerName}의 ${sevLabel}(${worstInjury.matchesMissed}경기 결장)이라는 악재가 겹치며 로테이션 시험대에 올랐다. ${follow.clause}`,
      ],
      `${storySeed}:inj:prose`,
    );
    beats.push({
      order:
        worstInjury.competition === 'ucl'
          ? input.totalRounds + 1.8
          : worstInjury.round + 0.22,
      priority: 84,
      highlight: {
        kind: 'slump',
        period: injPeriod,
        tag: '핵심 부상 악재',
        title: `${worstInjury.playerName} ${sevLabel} 이탈 (${worstInjury.matchesMissed}경기)`,
        detail: injDetail,
        metric: `${worstInjury.matchesMissed}G 이탈`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 5) Tactical Exposure / Counter Crisis + Variation Rebound (Task 3)
  // ---------------------------------------------------------------------------
  let detectedTacCrisis = (input.storyCrisisLog?.tacticalCrises ?? [])[0] ?? null;
  if (!detectedTacCrisis && tacticalHistory.length >= 8) {
    // Derive from tacticalAdaptation history when consecutive identical pattern >= 8
    let runLen = 1;
    for (let i = 1; i < tacticalHistory.length; i += 1) {
      const prev = tacticalHistory[i - 1];
      const cur = tacticalHistory[i];
      if (cur.formation === prev.formation && cur.tactic === prev.tactic) {
        runLen += 1;
        if (runLen === 8) {
          detectedTacCrisis = {
            round: cur.round,
            competition: cur.competition,
            formation: cur.formation,
            tactic: cur.tactic,
            exposureScore: 76,
          };
          break;
        }
      } else {
        runLen = 1;
      }
    }
  }
  if (detectedTacCrisis) {
    hadMajorCrisis = true;
    const afterChange = tacticalHistory.find(
      (h) =>
        h.round > detectedTacCrisis!.round &&
        h.round <= detectedTacCrisis!.round + 5 &&
        (h.formation !== detectedTacCrisis!.formation ||
          h.tactic !== detectedTacCrisis!.tactic),
    );
    const tacName =
      TACTICS[detectedTacCrisis.tactic]?.name ?? detectedTacCrisis.tactic;
    const tacResolution = afterChange
      ? `곧바로 ${afterChange.formation} · ${TACTICS[afterChange.tactic]?.name ?? afterChange.tactic} 카드로 전술 변주를 단행하며 상대의 맞춤 대응을 따돌렸다.`
      : `그럼에도 기존 전술을 고수하며 상대 감독들의 집요한 맞춤 공략을 정면으로 감수해야 했다.`;
    if (afterChange) hadCrisisRebound = true;

    beats.push({
      order: detectedTacCrisis.round + 0.28,
      priority: 85,
      highlight: {
        kind: 'slump',
        period: `${detectedTacCrisis.round}R`,
        tag: afterChange ? '전술 파훼·변주' : '전술 노출 위기',
        title: afterChange
          ? `${detectedTacCrisis.formation} 파훼 위기 → 전술 변주 돌파`
          : `${detectedTacCrisis.formation} ${tacName} 패턴 노출 위기`,
        detail: `${detectedTacCrisis.round}라운드 무렵 반복된 ${detectedTacCrisis.formation} ${tacName} 패턴이 상대 분석망에 완전히 포착되며 공격 전개가 막히기 시작했다. ${tacResolution}`,
        metric: afterChange ? '변주 대응' : `노출 ${detectedTacCrisis.exposureScore}%`,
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
          tag: recovered ? '순위 추락과 반등' : '중반 순위 정체',
          title: `${dipFromRound}R ${dipFromRank}위 → ${dipToRound}R ${dipToRank}위 하락`,
          detail: recovered
            ? `${dipFromRound}라운드 ${dipFromRank}위까지 올랐던 순위가 ${dipToRound}라운드 ${dipToRank}위까지 미끄러지며 위기감이 감돌았지만, 후반 뒷심으로 끝내 ${finalRank}위까지 순위를 되찾았다.`
            : `${dipFromRound}라운드 ${dipFromRank}위에서 ${dipToRound}라운드 ${dipToRank}위로 내려앉은 뒤, 중반 정체의 여파를 완전히 털어내지 못한 채 시즌 후반을 맞았다.`,
          metric: `-${worstDip}계단`,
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
    const gkDetail = pickVariant(
      [
        `${bestGiantKill.match.round}라운드, 강호 ${josa(bestGiantKill.oppName, '을/를')} ${isAway ? '적지에서 ' : ''}${josa(`${bestGiantKill.ug}-${bestGiantKill.og}`, '으로/로')} 제압하며${scorers.length > 0 ? `(${scorers.join(', ')})` : ''} 팀의 자신감을 크게 끌어올렸다.`,
        `객관적 전력이 만만치 않던 ${josa(bestGiantKill.oppName, '을/를')} ${isAway ? '원정에서 ' : ''}${josa(`${bestGiantKill.ug}-${bestGiantKill.og}`, '으로/로')} 꺾은 이 한 판${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}이 시즌의 분기점이 됐다.`,
        `${bestGiantKill.match.round}R ${bestGiantKill.oppName}전 ${bestGiantKill.ug}-${bestGiantKill.og} 승리는 우리 팀이 강팀 상대로도 통한다는 확신을 심어준 경기였다.`,
        `우승 후보 ${josa(bestGiantKill.oppName, '을/를')} 상대로 ${isAway ? '원정 팬들 앞에서 ' : ''}${bestGiantKill.ug}-${bestGiantKill.og} 완승을 거두며${scorers.length > 0 ? `(${scorers.join(', ')})` : ''} 리그 판도를 뒤흔들었다.`,
        `모두가 고전을 점쳤던 ${bestGiantKill.match.round}R ${bestGiantKill.oppName}전을 ${josa(`${bestGiantKill.ug}-${bestGiantKill.og}`, '으로/로')} 뒤엎으며 팀의 기세가 완전히 살아났다.`,
        ...(seasonNumber === 1
          ? [`첫 시즌의 패기가 빛난 밤이었다. ${bestGiantKill.match.round}R ${josa(bestGiantKill.oppName, '을/를')} ${josa(`${bestGiantKill.ug}-${bestGiantKill.og}`, '으로/로')} 꺾으며${scorers.length > 0 ? `(${scorers.join(', ')})` : ''} 리그에 새 경쟁자의 등장을 알렸다.`]
          : seasonNumber === 2
            ? [`${bestGiantKill.match.round}R ${bestGiantKill.oppName}전 ${bestGiantKill.ug}-${bestGiantKill.og} 승리${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}는 이 팀의 성장이 진짜라는 것을 보여준 증거였다.`]
            : seasonNumber === 3
              ? [`마지막 시즌, 강호 ${josa(bestGiantKill.oppName, '을/를')} ${josa(`${bestGiantKill.ug}-${bestGiantKill.og}`, '으로/로')} 제압한 ${bestGiantKill.match.round}R 경기${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}는 세 시즌 동안 쌓은 내공이 고스란히 드러난 한 판이었다.`]
              : []),
      ],
      `${storySeed}:gk:${bestGiantKill.match.round}`,
    );
    beats.push({
      order: bestGiantKill.match.round + 0.1,
      priority: 82,
      highlight: {
        kind: 'best_match',
        period: `${bestGiantKill.match.round}R`,
        tag: bestGiantKill.oppOvr > input.baseAvgOvr ? '강호 격파' : '빅매치 제압',
        title: `${bestGiantKill.oppName} ${isAway ? '원정 ' : ''}${bestGiantKill.ug}-${bestGiantKill.og} 승리`,
        detail: gkDetail,
        metric: `${bestGiantKill.ug}-${bestGiantKill.og}`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 8) Potential Awakening Milestones (exact round)
  // ---------------------------------------------------------------------------
  for (const hero of awakenedPlayers.slice(0, 2)) {
    const awk = hero.awakening!;
    const afterOvr = awk.originalOvr + awk.ovrGain;
    const isMegaJackpot = awk.ovrGain >= 9;
    const heroName = formatPlayerRecordName(hero);
    const st = clubOnlyStatsMap[hero.id] ?? input.combinedStatsMap[hero.id];
    const awkOrder =
      awk.competition === 'ucl'
        ? input.totalRounds + 2.5
        : awk.competition === 'cup'
          ? Math.max(10, Math.min(input.totalRounds - 4, awk.round))
          : awk.round + 0.15;
    const periodLabel =
      awk.competition === 'ucl'
        ? 'UCL 무대'
        : awk.competition === 'cup'
          ? '컵대회'
          : `${awk.round}R`;
    const statClause =
      st && st.appearances >= 5
        ? ` 이후 ${st.goals}골 ${st.assists}도움(평균 평점 ${st.avgRating.toFixed(2)})으로 팀의 핵심 축으로 자리매김했다.`
        : ` 단숨에 스쿼드의 무게추를 바꾸며 후반 레이스의 결정적 카드가 됐다.`;
    const awkDetail = isMegaJackpot
      ? pickVariant(
          [
            `${periodLabel}에서 기적 같은 초대박 대각성이 터졌다! ${josa(heroName, '이/가')} 단숨에 OVR +${awk.ovrGain}(${awk.originalOvr}→${afterOvr}) 폭풍 성장하며 리그 전체를 경악시켰다.${statClause}`,
            `훈련장의 땀방울이 전설적인 폭발로 이어졌다 — ${periodLabel}에 ${josa(heroName, '이/가')} OVR +${awk.ovrGain} 초각성으로 팀의 운명을 바꿨다.${statClause}`,
          ],
          `${storySeed}:awk:mega:${hero.id}`,
        )
      : pickVariant(
          [
            `${periodLabel} 무렵, 묵묵히 기회를 쌓아가던 ${josa(heroName, '이/가')} 잠재력을 터뜨리며 기본 OVR +${awk.ovrGain} 성장을 이뤄냈다.${statClause}`,
            `감독의 신뢰에 보답하듯 ${periodLabel}에 ${josa(heroName, '이/가')} 한 단계 껍질을 깨고 각성(${awk.originalOvr}→${afterOvr})했다.${statClause}`,
            `${josa(periodLabel, '을/를')} 기점으로 ${heroName}의 경기력이 확연히 달라졌다. OVR +${awk.ovrGain} 각성과 함께 팀의 전력 천장이 한층 높아졌다.${statClause}`,
            `끈끈한 시너지 속에서 잠들어 있던 ${heroName}의 재능이 ${periodLabel}에 폭발하며(${awk.originalOvr}→${afterOvr}) 스쿼드 핵심으로 도약했다.${statClause}`,
            `훈련장에서 갈고닦은 감각이 실전에서 만개했다. ${periodLabel} ${heroName}의 OVR +${awk.ovrGain} 각성은 시즌 최고의 수확 중 하나였다.${statClause}`,
          ],
          `${storySeed}:awk:${hero.id}`,
        );

    beats.push({
      order: awkOrder,
      priority: isMegaJackpot ? 94 : 90,
      highlight: {
        kind: 'awakening',
        period: periodLabel,
        tag: isMegaJackpot ? '초대박 대각성' : '포텐 각성',
        title: `${heroName} ${isMegaJackpot ? '대각성' : '각성'} (OVR ${awk.originalOvr}→${afterOvr})`,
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
              `${startR}라운드부터 ${endR}라운드까지 내리 ${maxWin}연승을 몰아치며${maxUnb > maxWin ? `(최장 ${maxUnb}경기 무패)` : ''} 순위 경쟁의 흐름을 완전히 가져왔다.`,
              `가장 뜨거운 시기였다. ${startR}R~${endR}R ${maxWin}연승 행진으로 경쟁 팀들과의 간격을 단숨에 벌렸다.`,
              `한번 불붙은 기세는 좀처럼 식지 않았다. ${startR}라운드에 시작된 연승 행진은 ${endR}라운드까지 ${maxWin}경기로 이어졌다.`,
              `이기는 것이 습관이 된 구간이었다. ${startR}R~${endR}R ${maxWin}연승 동안 팀은 상대를 가리지 않았다.`,
              ...(seasonNumber === 2 && isTitleDefense
                ? [`챔피언의 품격이 되살아난 구간이었다. ${startR}R~${endR}R ${maxWin}연승으로 견제를 실력으로 잠재웠다.`]
                : seasonNumber === 3
                  ? [`마지막 시즌의 엔진이 가장 뜨겁게 달아오른 시기였다. ${startR}R부터 ${endR}R까지 ${maxWin}연승을 내달렸다.`]
                  : seasonNumber === 1
                    ? [`첫 시즌의 팀이 처음으로 스스로를 믿기 시작한 시기였다. ${startR}R~${endR}R ${maxWin}연승이 그 믿음을 만들었다.`]
                    : []),
            ],
            `${storySeed}:streak:win`,
          )
        : pickVariant(
            [
              `${startR}라운드부터 ${endR}라운드까지 ${maxUnb}경기 동안 단 한 번도 패하지 않는 끈질긴 집중력으로 상위권을 지켰다.`,
              `${startR}R~${endR}R ${maxUnb}경기 연속 무패 — 쉽게 무너지지 않는 팀의 단단함이 가장 잘 드러난 구간이었다.`,
              `화려하진 않아도 지지 않았다. ${startR}라운드부터 ${maxUnb}경기 무패를 이어가며 승점을 차곡차곡 쌓았다.`,
            ],
            `${storySeed}:streak:unb`,
          );

      beats.push({
        order: startR + 0.25,
        priority: 80,
        highlight: {
          kind: 'streak',
          period: `${startR}R ~ ${endR}R`,
          tag: useWin ? '파죽지세 연승' : '무패 질주',
          title: useWin
            ? `${startR}R~${endR}R 리그 ${maxWin}연승`
            : `${startR}R~${endR}R ${maxUnb}경기 연속 무패`,
          detail: streakDetail,
          metric: useWin ? `${maxWin}연승` : `${maxUnb}무패`,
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
    const tradeClause = headlineTrade
      ? ` 이적시장에서 ${josa(headlineTrade.receivedPlayers[0].name, '을/를')} 품은 보강까지 더해져`
      : '';
    if (hiredCoach && halfStanding) {
      midTitle = `반환점 ${halfStanding.rank}위 · ${hiredCoach.name} 수석 코치 합류`;
      midDetail = `${halfRound}라운드 반환점을 리그 ${halfStanding.rank}위(${halfStanding.points}점)로 지난 시점에 ${COACH_PROSE[input.staffCoachId!]} ${hiredCoach.name} 수석 코치가 합류했다.${tradeClause} 후반기 경기력이 한결 정돈되며 본격적인 스퍼트에 나섰다.`;
    } else if (hiredCoach) {
      midTitle = `후반기 승부수 · ${hiredCoach.name} 수석 코치 선임`;
      midDetail = `시즌 중반 ${COACH_PROSE[input.staffCoachId!]} ${hiredCoach.name} 수석 코치를 불러들이며${tradeClause ? `,${tradeClause}` : ''} 후반기 반전의 발판을 다졌다.`;
    } else if (headlineTrade) {
      midTitle = `${headlineTrade.round}R 이적 보강 · ${headlineTrade.receivedPlayers[0].name} 합류`;
      midDetail = `${headlineTrade.round}라운드 이적시장에서 ${headlineTrade.partnerClubName}와의 트레이드로 ${josa(headlineTrade.receivedPlayers[0].name, '을/를')} 영입하며 스쿼드의 약점을 정조준했다.`;
    } else if (halfStanding && finalRank > 0) {
      const surged = halfStanding.rank - finalRank;
      if (surged >= 2) {
        midTitle = `반환점 ${halfStanding.rank}위에서 시작된 후반기 추격`;
        midDetail = `전반기를 ${halfStanding.rank}위(${halfStanding.points}점)로 마쳤지만, 후반기 들어 뒷심이 살아나며 끝내 ${finalRank}위까지 순위를 끌어올렸다.`;
      } else if (halfStanding.rank === 1) {
        midTitle = `반환점 선두(${halfStanding.points}점) 수성`;
        midDetail = pickVariant(
          seasonPool(
            [
              `전반기 ${halfRound}경기를 리그 1위(${halfStanding.points}점)로 통과하며 우승 레이스의 주도권을 지켰다.`,
              `반환점에서 순위표 맨 윗줄에 이름을 올렸다. ${halfRound}라운드 기준 ${halfStanding.points}점, 이제부터는 쫓기는 싸움이었다.`,
            ],
            seasonNumber,
            {
              2: isTitleDefense
                ? [`견제 속에서도 디펜딩 챔피언은 반환점을 1위(${halfStanding.points}점)로 돌았다. 수성의 절반이 끝난 셈이었다.`]
                : [],
              3: [`마지막 시즌의 반환점을 선두(${halfStanding.points}점)로 통과하며 결말을 향한 주도권을 손에 쥐었다.`],
            },
          ),
          `${storySeed}:mid:lead`,
        );
      } else if (seasonNumber) {
        // v11.3: season-flavored halfway transition (lower priority, data-grounded)
        midTitle = `반환점 ${halfStanding.rank}위 · ${halfStanding.points}점`;
        midPriority = 66;
        const finishLater = finalRank > 0 && finalRank < halfStanding.rank;
        midDetail = pickVariant(
          seasonPool(
            [
              `${halfRound}라운드 반환점을 ${halfStanding.rank}위(${halfStanding.points}점)로 지나며 후반기 레이스의 밑그림을 다시 그렸다.`,
              `시즌의 절반이 지나간 시점의 순위는 ${halfStanding.rank}위(${halfStanding.points}점)였다. 남은 절반이 이 시즌의 색깔을 결정할 터였다.`,
            ],
            seasonNumber,
            {
              1: [`첫 시즌의 반환점, ${halfStanding.rank}위(${halfStanding.points}점)라는 성적표는 이 팀이 어디까지 올라갈 수 있는지 가늠하게 해줬다.`],
              2: isTitleDefense
                ? [`디펜딩 챔피언의 반환점 성적은 ${halfStanding.rank}위(${halfStanding.points}점)였다. 왕관을 지키려면 후반기에 더 많은 것을 증명해야 했다.`]
                : [`두 번째 시즌의 반환점을 ${halfStanding.rank}위(${halfStanding.points}점)로 지나며 지난해와 달라진 점과 여전한 숙제가 함께 드러났다.`],
              3: [`마지막 시즌도 어느새 절반이 흘렀다. ${halfStanding.rank}위(${halfStanding.points}점)로 맞은 반환점에서 남은 경기 수는 곧 남은 기회였다.`],
            },
          ),
          `${storySeed}:mid:generic`,
        );
        if (finishLater) midTitle = `반환점 ${halfStanding.rank}위에서 시작된 추격`;
      }
    }
    if (midTitle && midDetail) {
      beats.push({
        order: halfRound + 0.35,
        priority: midPriority,
        highlight: {
          kind: 'turning_point',
          period: `반환점 (${halfRound}R)`,
          tag: '시즌 분수령',
          title: midTitle,
          detail: midDetail,
          metric: halfStanding
            ? `${halfStanding.rank}위 · ${halfStanding.points}점`
            : hiredCoach?.shortBadge,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 10B) v11.3 Franchise Stars — earlier-season awakeners still carrying the team.
  //      Never narrated as a new awakening; only when this season's stats back it up.
  // ---------------------------------------------------------------------------
  const statOf = (p: Player): PlayerSeasonStats | undefined =>
    clubOnlyStatsMap[p.id] ?? input.combinedStatsMap[p.id];
  const buildStatPhrase = (p: Player, st: PlayerSeasonStats): string => {
    const r = st.avgRating.toFixed(2);
    if ((p.position === 'DF' || p.position === 'GK') && st.cleanSheets >= 4) {
      return `${st.appearances}경기 클린시트 ${st.cleanSheets}회(평균 평점 ${r})`;
    }
    if (st.goals + st.assists >= 3) {
      return `${st.appearances}경기 ${st.goals}골 ${st.assists}도움(평균 평점 ${r})`;
    }
    return `${st.appearances}경기 평균 평점 ${r}`;
  };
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
    const partnerClause = partner
      ? ` 같은 길을 걸어온 ${josa(partner, '와/과')} 함께 팀의 척추를 이뤘다.`
      : '';
    const fsDetail = pickVariant(
      seasonPool(
        [
          `이미 팀의 기둥으로 자리 잡은 에이스 ${josa(starName, '은/는')} 이번 시즌에도 ${josa(statPhrase, '으로/로')} 중심을 지켰다. 더 이상 가능성이 아닌, 팀이 기대는 확신이었다.`,
          `${awkWhen}에 껍질을 깬 ${starName}에게 이번 시즌은 증명이 아닌 책임의 시간이었다. ${statPhrase}, 그 책임을 묵묵히 짊어진 기록이다.`,
          `${josa(starName, '은/는')} 이제 상대 수비가 가장 먼저 경계하는 이름이었다. ${josa(statPhrase, '으로/로')} 프랜차이즈 스타의 무게를 견뎌냈다.`,
          `라커룸이 흔들릴 때 가장 먼저 시선이 향하는 곳에 ${josa(starName, '이/가')} 있었다. ${josa(statPhrase, '은/는')} 그 존재감을 숫자로 옮긴 것에 불과했다.`,
        ],
        seasonNumber,
        {
          2: [
            `${awkWhen}에 잠재력을 터뜨린 ${josa(starName, '은/는')} 두 번째 시즌, 이미 팀의 기둥으로 자리 잡은 에이스가 되어 ${josa(statPhrase, '을/를')} 남겼다.`,
          ],
          3: [
            `마지막 시즌, ${awkWhen}부터 팀을 지탱해온 ${josa(starName, '은/는')} ${josa(statPhrase, '으로/로')} 다시 한번 기둥 역할을 해냈다.`,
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
        title: `${starName}, 이미 팀의 기둥이 된 에이스`,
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
        period: joinRound > 0 ? `${joinRound}R 합류 이후` : '시즌 초반',
        tag: '이적생 효과',
        title: `새 얼굴 ${nm}의 즉각적인 존재감`,
        detail: pickVariant(
          seasonPool(
            [
              `새 얼굴 ${josa(nm, '은/는')} 적응기라는 말이 무색하게 ${statPhrase}의 활약으로 곧바로 주전 경쟁의 판도를 바꿨다.`,
              `이적생 효과는 즉각적이었다. ${josa(nm, '이/가')} ${josa(statPhrase, '으로/로')} 스쿼드의 빈자리를 정확히 메웠다.`,
              `${nm} 영입은 이번 시즌 가장 성공적인 선택 중 하나로 남았다. ${statPhrase}, 기록이 그 사실을 말해준다.`,
              `낯선 유니폼도 ${nm}에게는 걸림돌이 되지 못했다. 합류 직후부터 ${josa(statPhrase, '을/를')} 쌓으며 팀의 한 축으로 녹아들었다.`,
            ],
            seasonNumber,
            {
              2: [
                `두 번째 시즌을 위해 데려온 ${josa(nm, '이/가')} ${josa(statPhrase, '으로/로')} 보강의 이유를 곧바로 증명했다.`,
              ],
              3: [
                `마지막 시즌을 위한 퍼즐 조각이었던 ${josa(nm, '은/는')} ${josa(statPhrase, '으로/로')} 정확히 제자리를 찾았다.`,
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
        tag: '적응의 시간',
        title: `${nm}, 새 팀에 녹아들기까지`,
        detail: pickVariant(
          [
            `새로 합류한 ${josa(nm, '은/는')} ${st.appearances}경기 평균 평점 ${r}에 머물며 새 팀의 리듬에 녹아드는 데 시간이 필요했다.`,
            `모든 이적이 곧바로 꽃을 피우는 것은 아니었다. ${josa(nm, '은/는')} ${st.appearances}경기에서 평균 평점 ${josa(r, '으로/로')} 적응의 시간을 보냈다.`,
            `기대를 안고 합류한 ${nm}에게 이번 시즌은 쉽지 않은 적응기였다. ${st.appearances}경기 평균 평점 ${r}, 아직 보여줄 것이 더 많았다.`,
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
              `${joinPair(nm, formatPlayerRecordName(youthRows[1].p))} 등 유스 아카데미 출신 ${youthRows.length}명이 1군 무대를 누볐다. 직접 길러낸 재능들이 스쿼드에 새 숨결을 불어넣었다.`,
              `아카데미의 문이 활짝 열린 시즌이었다. ${josa(nm, '을/를')} 비롯한 유스 출신 ${youthRows.length}명이 1군 경기에 이름을 올렸다.`,
            ],
            `${storySeed}:youth:multi`,
          )
        : pickVariant(
            [
              `유스 아카데미에서 올라온 ${josa(nm, '이/가')} ${firstRound ? `${firstRound}라운드부터 ` : ''}1군 무대에서 기회를 얻어 ${st.appearances}경기를 소화했다. 구단의 내일이 오늘의 피치 위에 섰다.`,
              `아카데미 출신 ${nm}의 이름이 1군 명단에 자리 잡았다. ${st.appearances}경기 출전${hasGa ? `, ${st.goals}골 ${st.assists}도움` : ''}은 숫자 이상의 의미였다.`,
              `직접 길러낸 재능 ${josa(nm, '이/가')} 1군에서 ${st.appearances}경기를 뛰며${hasGa ? `(${st.goals}골 ${st.assists}도움)` : ''} 팬들에게 또 다른 응원의 이유를 선물했다.`,
            ],
            `${storySeed}:youth:solo:${p.id}`,
          );
    beats.push({
      order: firstRound ? firstRound + 0.48 : halfRound + 0.6,
      priority: 69,
      highlight: {
        kind: 'turning_point',
        period: firstRound ? `${firstRound}R` : '시즌 중',
        tag: '유스의 성장',
        title:
          youthRows.length >= 2
            ? `유스 출신 ${youthRows.length}명, 1군 무대를 밟다`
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
    if (info.ug > info.og && !usedMatchIds.has(m.fixtureId)) {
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
    const compTag =
      bestComeback.match.competitionLabel ??
      (bestComeback.match.competition === 'ucl'
        ? 'UCL'
        : bestComeback.match.competition === 'cup'
          ? input.cup?.meta.koreanName ?? '컵대회'
          : `${bestComeback.match.round}R`);
    const cbOrder =
      bestComeback.match.competition === 'ucl'
        ? input.totalRounds + 3
        : bestComeback.match.competition === 'cup'
          ? input.totalRounds - 4
          : bestComeback.match.round + 0.4;
    const cbDetail =
      bestComeback.deficit >= 2
        ? pickVariant(
            [
              `전반을 ${josa(`${bestComeback.htU}-${bestComeback.htO}`, '으로/로')} 끌려가며 패색이 짙었지만, 후반전 거센 반격${scorerParen}으로 승부를 통쾌하게 뒤집으며 포기하지 않는 저력을 증명했다.`,
              `누구도 역전을 기대하기 어려웠던 전반 ${bestComeback.htU}-${bestComeback.htO} 열세를 후반 몰아치기${scorerParen}로 깨부수며 시즌 최고의 대역전극을 연출했다.`,
              `하프타임 라커룸 조율 이후 완전히 다른 팀이 됐다. 후반 폭발적인 반격${scorerParen}으로 ${josa(bestComeback.oppName, '을/를')} ${josa(`${bestComeback.ug}-${bestComeback.og}`, '으로/로')} 뒤집었다.`,
              `${bestComeback.deficit}골 차 열세는 끝이 아니라 시작이었다. 전반 ${bestComeback.htU}-${bestComeback.htO}에서 출발한 후반 반격${scorerParen}이 ${bestComeback.ug}-${bestComeback.og} 승리로 완성됐다.`,
            ],
            `${storySeed}:cb:big:${bestComeback.match.round}`,
          )
        : pickVariant(
            [
              `전반 열세(${bestComeback.htU}-${bestComeback.htO})를 딛고 후반 집중력${scorerParen}으로 ${bestComeback.ug}-${bestComeback.og} 역전승을 일궈낸 명승부였다.`,
              `전반전 뒤진 흐름을 침착하게 뒤집으며${scorerParen} ${bestComeback.oppName}전 승점과 자신감을 모두 챙겼다.`,
              `후반전 뒷심이 빛난 한 판이었다. ${bestComeback.htU}-${bestComeback.htO} 열세에서 흔들리지 않고 끝내 ${bestComeback.ug}-${bestComeback.og} 승부를 갈랐다.`,
              `끌려가던 전반이 오히려 약이 됐다. 후반 들어 템포를 끌어올린 끝에${scorerParen} ${bestComeback.oppName}전을 ${josa(`${bestComeback.ug}-${bestComeback.og}`, '으로/로')} 뒤집었다.`,
            ],
            `${storySeed}:cb:std:${bestComeback.match.round}`,
          );
    beats.push({
      order: cbOrder,
      priority: 83,
      highlight: {
        kind: 'comeback',
        period: compTag,
        tag: bestComeback.deficit >= 2 ? '극적인 대역전극' : '후반 역전 명승부',
        title: `${compTag} ${bestComeback.oppName}전 ${bestComeback.htU}-${bestComeback.htO} → ${bestComeback.ug}-${bestComeback.og} 뒤집기`,
        detail: cbDetail,
        metric: `HT ${bestComeback.htU}-${bestComeback.htO}`,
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
    const compTag =
      biggestWin.match.competitionLabel ??
      (biggestWin.match.competition === 'ucl'
        ? 'UCL'
        : biggestWin.match.competition === 'cup'
          ? input.cup?.meta.koreanName ?? '컵대회'
          : `${biggestWin.match.round}R`);
    const bwOrder =
      biggestWin.match.competition === 'ucl'
        ? input.totalRounds + 2
        : biggestWin.match.competition === 'cup'
          ? input.totalRounds - 5
          : biggestWin.match.round + 0.45;
    const bwDetail = pickVariant(
      [
        `${josa(biggestWin.oppName, '을/를')} 상대로 ${biggestWin.ug}골을 몰아치며${scorerParen} 시즌 최다 점수 차 완승으로 공격 전개의 위력을 과시했다.`,
        `공격진이 완벽하게 폭발한 밤이었다. ${biggestWin.oppName} 골문을 ${biggestWin.ug}번이나 열어젖히며${scorerParen} 관중석을 열광의 도가니로 만들었다.`,
        `시작부터 끝까지 상대를 압도하며 ${biggestWin.ug}-${biggestWin.og} 대승${scorerParen}을 거두고 리그 전체에 강렬한 경고를 날렸다.`,
        `골 잔치였다. ${biggestWin.oppName}전 ${biggestWin.ug}-${biggestWin.og}${scorerParen}, 그날만큼은 무엇을 시도해도 통했다.`,
        `${biggestWin.oppName}전 ${josa(`${biggestWin.ug}-${biggestWin.og}${scorerParen}`, '은/는')} 이 팀의 공격이 정점에 닿았을 때 어떤 모습인지 보여준 한 판이었다.`,
      ],
      `${storySeed}:bw:${biggestWin.match.round}`,
    );
    beats.push({
      order: bwOrder,
      priority: 72,
      highlight: {
        kind: 'best_match',
        period: compTag,
        tag: '화력 폭발 대승',
        title: `${compTag} ${biggestWin.oppName}전 ${biggestWin.ug}-${biggestWin.og} 압승`,
        detail: bwDetail,
        metric: `+${biggestWin.margin}골 차`,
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
          ? `${joinPair(defenseLineNames[0], defenseLineNames[1])} 중심의 수비 블록`
          : defAnchorStat
            ? `${josa(defAnchorStat.playerName, '이/가')} 버틴 최후방`
            : '조직적인 수비 라인';
      const csDetail = pickVariant(
        [
          `${bestCsStart}라운드부터 ${bestCsEnd}라운드까지 ${maxCs}경기 연속 무실점을 이어가며 ${josa(defLabel, '이/가')} 철벽의 진가를 증명했다.`,
          `${bestCsStart}R~${bestCsEnd}R 사이 단 한 골도 허락하지 않은 ${maxCs}연속 클린시트 행진으로 팀의 안정감이 정점에 올랐다.`,
          `상대 공격을 꽁꽁 묶은 ${maxCs}경기 연속 무실점(${bestCsStart}R~${bestCsEnd}R) 구간이 시즌의 탄탄한 버팀목이 됐다.`,
          `골문 앞에 보이지 않는 벽이 선 듯했다. ${bestCsStart}R부터 ${bestCsEnd}R까지 ${maxCs}경기 동안 실점은 0이었다.`,
        ],
        `${storySeed}:cs:${bestCsStart}`,
      );
      beats.push({
        order: bestCsStart + 0.32,
        priority: maxCs >= 4 ? 79 : 71,
        highlight: {
          kind: 'streak',
          period: `${bestCsStart}R ~ ${bestCsEnd}R`,
          tag: '철벽 무실점 행진',
          title: `${bestCsStart}R~${bestCsEnd}R ${maxCs}경기 연속 클린시트`,
          detail: csDetail,
          metric: `${maxCs}G 무실점`,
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
    const userGoalsEv = getAllMatchEvents(m).filter(
      (e) => e.type === 'goal' && e.teamId === userClubId && e.scorerName && !e.isOwnGoal,
    );
    const lastEv = userGoalsEv[userGoalsEv.length - 1];
    if (lastEv && lastEv.minute >= 85) {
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
    const compTag =
      lateWinner.match.competitionLabel ??
      (lateWinner.match.competition === 'ucl'
        ? 'UCL'
        : lateWinner.match.competition === 'cup'
          ? input.cup?.meta.koreanName ?? '컵대회'
          : `${lateWinner.match.round}R`);
    const lwOrder =
      lateWinner.match.competition === 'ucl'
        ? input.totalRounds + 2.7
        : lateWinner.match.competition === 'cup'
          ? input.totalRounds - 4.5
          : lateWinner.match.round + 0.42;
    const lwDetail = pickVariant(
      [
        `종료 휘슬이 임박한 후반 ${lateWinner.minute}분, ${lateWinner.scorerName}의 천금 같은 극장 결승골이 터지며 ${lateWinner.oppName}전을 ${lateWinner.ug}-${lateWinner.og} 승리로 장식했다.`,
        `무승부로 끝날 듯하던 ${compTag} ${lateWinner.oppName}전 ${lateWinner.minute}분, ${josa(lateWinner.scorerName, '이/가')} 짜릿한 결승포를 꽂아 넣으며 경기장을 열광시켰다.`,
        `끝까지 포기하지 않은 집중력이 보상받았다. 후반 ${lateWinner.minute}분 ${lateWinner.scorerName}의 극장골로 값진 ${lateWinner.ug}-${lateWinner.og} 승리를 낚아챘다.`,
        `시계가 ${lateWinner.minute}분을 가리킬 때 ${josa(lateWinner.scorerName, '이/가')} 해결사로 나섰다. ${lateWinner.oppName}전 ${lateWinner.ug}-${lateWinner.og}, 마지막 순간에 갈린 승부였다.`,
      ],
      `${storySeed}:late:${lateWinner.match.round}`,
    );
    beats.push({
      order: lwOrder,
      priority: 76,
      highlight: {
        kind: 'comeback',
        period: compTag,
        tag: '후반 극장골',
        title: `${compTag} ${lateWinner.oppName}전 ${lateWinner.minute}' ${lateWinner.scorerName} 극장 결승골`,
        detail: lwDetail,
        metric: `${lateWinner.minute}' 결승골`,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // 12) Domestic Cup: Title, Heartbreaking Final Loss, OR Early Exit (Task 3)
  // ---------------------------------------------------------------------------
  if (input.cup && input.userCupMatchHistory.length > 0) {
    const cupFinalNode = input.cup.rounds.final.find(
      (m) =>
        m.result &&
        (m.homeTeamId === userClubId || m.awayTeamId === userClubId),
    );
    const cupFinalMatch = cupFinalNode?.result ?? null;
    if (cupFinalMatch) {
      const info = getMatchOutcomeForUser(
        cupFinalMatch,
        userClubId,
        clubsById,
        input.userClubName,
      );
      const scorers = groupScorerEntries(formatGoalScorerList(cupFinalMatch, userClubId), 3);
      const hasPk = Boolean(cupFinalMatch.extraTime?.penalties);
      beats.push({
        order: input.totalRounds - 2.2,
        priority: 88,
        highlight: {
          kind: cupWon ? 'cup_final' : 'setback',
          period: `${input.cup.meta.koreanName} 결승`,
          tag: cupWon ? '컵대회 우승' : '아쉬운 컵 준우승',
          title: `${input.cup.meta.koreanName} 결승 vs ${info.oppName} (${info.ug}-${info.og}${hasPk ? ' PK' : ''})`,
          detail: cupWon
            ? hasPk
              ? pickVariant(
                  [
                    `연장 혈투 끝 승부차기에서 ${josa(info.oppName, '을/를')} 따돌리며 ${input.cup.meta.koreanName} 트로피를 들어 올렸다.`,
                    `120분으로도 가려지지 않은 승부는 11m 앞에서 끝났다. 승부차기 끝에 ${josa(info.oppName, '을/를')} 넘고 ${input.cup.meta.koreanName} 정상에 섰다.`,
                    `숨죽인 승부차기의 마지막 키커가 돌아선 순간, ${input.cup.meta.koreanName} 우승컵은 ${input.userClubName}의 것이 됐다.`,
                  ],
                  `${storySeed}:cupfin:pk`,
                )
              : pickVariant(
                  seasonPool(
                    [
                      `결승에서 ${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 제압하며${scorers.length > 0 ? `(${scorers.join(', ')})` : ''} 값진 ${input.cup.meta.koreanName} 정상에 올랐다.`,
                      `단판 승부의 무게를 이겨낸 결승이었다. ${info.oppName}전 ${info.ug}-${info.og}${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}${josaOf(info.og, '으로/로')} ${input.cup.meta.koreanName} 트로피를 품었다.`,
                      `결승 휘슬이 울리자 벤치의 모든 선수가 그라운드로 쏟아져 나왔다. ${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 꺾은 ${input.cup.meta.koreanName} 우승의 순간이었다.`,
                    ],
                    seasonNumber,
                    {
                      1: [`첫 시즌의 첫 결승을 우승으로 장식했다. ${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 누르고 ${input.cup.meta.koreanName} 트로피를 구단 진열장에 처음 올렸다.`],
                      3: [`마지막 시즌의 결승 무대에서 ${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 제압하며${scorers.length > 0 ? `(${scorers.join(', ')})` : ''} 대장정의 진열장에 ${input.cup.meta.koreanName} 트로피를 더했다.`],
                    },
                  ),
                  `${storySeed}:cupfin:win`,
                )
            : pickVariant(
                [
                  `치열한 토너먼트를 뚫고 결승 무대까지 올랐으나, ${info.oppName}에 ${info.ug}-${info.og}${hasPk ? '(PK)' : ''}${josaOf(info.og, '으로/로')} 무릎 꿇으며 우승 문턱에서 눈물을 삼켰다.`,
                  `트로피까지 단 한 걸음이었다. 결승에서 ${info.oppName}에 ${info.ug}-${info.og}${hasPk ? '(PK)' : ''}${josaOf(info.og, '으로/로')} 막히며 시상대 가장 높은 곳을 내줬다.`,
                  `결승전 패배의 여운은 길었다. ${info.oppName}에 ${info.ug}-${info.og}${hasPk ? '(PK)' : ''}, 손끝에 닿았던 ${input.cup.meta.koreanName} 우승컵이 멀어졌다.`,
                ],
                `${storySeed}:cupfin:lose`,
              ),
          metric: cupWon ? '우승' : '준우승',
        },
      });
    } else if (!cupWon) {
      // Capture painful early cup elimination!
      const lastCupMatch =
        input.userCupMatchHistory[input.userCupMatchHistory.length - 1];
      const info = getMatchOutcomeForUser(
        lastCupMatch,
        userClubId,
        clubsById,
        input.userClubName,
      );
      if (info.outcome === 'L') {
        const stageLabel = lastCupMatch.competitionLabel ?? `${input.cup.meta.koreanName} 토너먼트`;
        beats.push({
          order: Math.max(12, Math.min(input.totalRounds - 3, lastCupMatch.round || halfRound + 4)),
          priority: 77,
          highlight: {
            kind: 'setback',
            period: stageLabel,
            tag: '컵대회 조기 탈락',
            title: `${stageLabel} ${info.oppName}전 ${info.ug}-${info.og}${info.lostOnPk ? ' PK' : ''} 탈락`,
            detail: pickVariant(
              [
                `${input.cup.meta.koreanName}에서 ${josa(info.oppName, '을/를')} 넘지 못하며 예상보다 일찍 컵 여정을 접었다. 대신 남은 에너지를 리그 레이스에 온전히 쏟아부어야 했다.`,
                `${input.cup.meta.koreanName}의 꿈은 ${info.oppName}전 ${info.ug}-${info.og}${info.lostOnPk ? '(PK)' : ''}에서 멈췄다. 단판 승부의 잔인함을 곱씹으며 시선을 리그로 돌렸다.`,
                `${info.oppName}에 덜미를 잡히며 ${input.cup.meta.koreanName} 도전이 일찍 끝났다. 한 경기의 방심이 얼마나 비싼지 배운 밤이었다.`,
              ],
              `${storySeed}:cupexit`,
            ),
            metric: '탈락',
          },
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 13) League Climax: Title Clinch / Underdog Finish / Bittersweet Miss
  // ---------------------------------------------------------------------------
  const clinch = findTitleClinchingMatch({
    fixtures: input.fixtures,
    standings: input.standings,
    userClubId,
    totalRounds: input.totalRounds,
    clubsById,
    userMatches: input.userMatchHistory,
  });

  if (clinch && userRow) {
    const scorers = groupScorerEntries(formatGoalScorerList(clinch.match, userClubId), 3);
    const clinchScore = `${clinch.userGoals}-${clinch.oppGoals}${scorers.length > 0 ? `(${scorers.join(', ')})` : ''}`;
    const runnerUp = input.standings[1];
    const gap = runnerUp ? userRow.points - runnerUp.points : 0;
    const unbeatenClause =
      userRow.lost === 0
        ? ` 단 1패도 허용하지 않은 완벽한 무패 우승(${userRow.won}승 ${userRow.drawn}무)이었다.`
        : runnerUp && gap > 0
          ? ` 2위 ${josa(runnerUp.teamName, '을/를')} 승점 ${gap}점 차로 따돌린 결실이었다.`
          : '';
    beats.push({
      order: clinch.round + 0.5,
      priority: 96,
      highlight: {
        kind: 'title_match',
        period: clinch.isFinalDay ? `최종전 (${clinch.round}R)` : `${clinch.round}R`,
        tag: userRow.lost === 0 ? '무패 우승 확정' : clinch.isFinalDay ? '최종전 우승' : '조기 우승 확정',
        title: `${clinch.round}R ${clinch.opponentName}전 ${josa(`${clinch.userGoals}-${clinch.oppGoals}`, '으로/로')} ${input.leagueName} 제패`,
        detail: `${pickVariant(
          seasonPool(
            [
              `${clinch.isFinalDay ? '마지막 라운드까지 이어진 숨 막히는 경쟁 끝에 ' : `${input.totalRounds - clinch.round}경기를 남기고 `}${clinch.opponentName}전 ${josa(clinchScore, '으로/로')} 리그 우승에 마침표를 찍었다.`,
              `${clinch.isFinalDay ? '최종전 휘슬이 울리기 전까지 아무것도 확신할 수 없었다. ' : `우승 확정의 순간은 ${input.totalRounds - clinch.round}경기를 남긴 ${clinch.round}라운드에 찾아왔다. `}${clinch.opponentName}전 ${clinchScore}, 그 스코어와 함께 ${input.leagueName} 트로피의 주인이 정해졌다.`,
              `${clinch.round}라운드 ${clinch.opponentName}전 ${clinchScore}. 긴 레이스의 결승선이 마침내 눈앞에 그려졌고, ${input.userClubName}의 이름이 ${input.leagueName} 정상에 새겨졌다.`,
            ],
            seasonNumber,
            {
              1: [`첫 시즌에 찾아온 대관식이었다. ${clinch.round}라운드 ${clinch.opponentName}전 ${josa(clinchScore, '으로/로')} ${input.leagueName} 우승을 확정 지었다.`],
              2: isTitleDefense
                ? [`수성의 마침표는 ${clinch.round}라운드에 찍혔다. ${clinch.opponentName}전 ${josa(clinchScore, '으로/로')} ${input.leagueName} 왕좌를 지켜냈다.`]
                : [`두 번째 시즌에 마침내 정상이 열렸다. ${clinch.round}라운드 ${clinch.opponentName}전 ${josa(clinchScore, '으로/로')} ${input.leagueName} 우승을 확정했다.`],
              3: [`대장정의 마지막 시즌, ${clinch.round}라운드 ${clinch.opponentName}전 ${josa(clinchScore, '으로/로')} ${input.leagueName} 우승을 확정하며 이야기의 결말을 스스로 써냈다.`],
            },
          ),
          `${storySeed}:clinch`,
        )}${unbeatenClause}`,
        metric: `${userRow.points}점 · 1위`,
      },
    });
  } else if (finalRank > 0 && userRow) {
    const rankDelta =
      typeof expectedRank === 'number' ? expectedRank - finalRank : 0;
    const leader = input.standings[0];
    const gapToFirst = leader ? leader.points - userRow.points : 0;
    if (rankDelta >= 3) {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 92,
        highlight: {
          kind: 'overachieve',
          period: '리그 피날레',
          tag: '언더독 반란 결실',
          title: `예상 ${expectedRank}위 전력으로 ${input.leagueName} ${finalRank}위 돌파`,
          detail: `개막 전 예상 ${expectedRank}위였던 전력을 팀 조직력으로 끌어올리며, 끝내 승점 ${userRow.points}점(${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패)으로 ${rankDelta}계단 뛰어오른 ${finalRank}위로 시즌을 마감했다.`,
          metric: `+${rankDelta}계단`,
        },
      });
    } else if (finalRank === 1) {
      const runnerUp = input.standings[1];
      const gap = runnerUp ? userRow.points - runnerUp.points : 0;
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 96,
        highlight: {
          kind: 'title_match',
          period: '리그 피날레',
          tag: userRow.lost === 0 ? '무패 우승' : '리그 제패',
          title: `${input.leagueName} 정상 등극 (${userRow.points}점 · ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패)`,
          detail:
            userRow.lost === 0
              ? `시즌 내내 단 1패도 허용하지 않은 압도적 경기력으로 ${input.leagueName} 무패 우승을 완성했다.`
              : runnerUp
                ? pickVariant(
                    seasonPool(
                      [
                        `2위 ${josa(runnerUp.teamName, '을/를')} 승점 ${gap}점 차로 따돌리며 ${isTitleDefense ? '다시 한번' : '마침내'} ${input.leagueName} 트로피를 들어 올렸다.`,
                        `끝까지 따라붙은 ${josa(runnerUp.teamName, '을/를')} 승점 ${gap}점 차로 뿌리치고 ${input.leagueName} 정상에 섰다.`,
                        `${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패, 승점 ${userRow.points}점. 2위 ${runnerUp.teamName}보다 ${gap}점 앞선 채 ${input.leagueName} 왕좌에 올랐다.`,
                      ],
                      seasonNumber,
                      {
                        1: [`첫 시즌에 곧바로 ${input.leagueName} 정상을 밟았다. 2위 ${josa(runnerUp.teamName, '와/과')}의 격차는 승점 ${gap}점이었다.`],
                        2: isTitleDefense
                          ? [`2위 ${josa(runnerUp.teamName, '을/를')} 승점 ${gap}점 차로 따돌리며 ${input.leagueName} 왕좌를 지켜냈다. 챔피언의 자리는 그대로였다.`]
                          : [`두 번째 시즌, 2위 ${josa(runnerUp.teamName, '을/를')} 승점 ${gap}점 차로 제치고 처음으로 ${input.leagueName} 정상에 섰다.`],
                        3: [`대장정의 마지막 순위표 맨 윗줄에 ${input.userClubName}의 이름이 걸렸다. 2위 ${josa(runnerUp.teamName, '와/과')}의 격차는 승점 ${gap}점이었다.`],
                      },
                    ),
                    `${storySeed}:league:champ`,
                  )
                : `긴 레이스 내내 흔들리지 않으며 ${input.leagueName} 정상을 지켜냈다.`,
          metric: `득실 ${userRow.goalDifference >= 0 ? '+' : ''}${userRow.goalDifference}`,
        },
      });
    } else if (finalRank === 2 && gapToFirst <= 4 && leader) {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 92,
        highlight: {
          kind: 'setback',
          period: '리그 피날레',
          tag: '아쉬운 준우승',
          title: `${input.leagueName} 2위 마감 (선두 ${josa(leader.teamName, '와/과')} ${gapToFirst}점 차)`,
          detail: `끝까지 우승 경쟁을 펼쳤지만 승점 ${gapToFirst}점 차라는 한 끗 벽을 넘지 못한 채 ${userRow.points}점(${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패)으로 아쉬운 준우승에 머물렀다.`,
          metric: `${userRow.points}점 · 2위`,
        },
      });
    } else if (rankDelta <= -3 && typeof expectedRank === 'number') {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 90,
        highlight: {
          kind: 'setback',
          period: '리그 피날레',
          tag: '기대 미달의 벽',
          title: `${input.leagueName} ${finalRank}위 마감 (예상 ${expectedRank}위 대비 ${Math.abs(rankDelta)}계단 하락)`,
          detail: `개막 전 상위권 기대(${expectedRank}위)에 미치지 못한 채 ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패(${userRow.points}점)로 시즌을 접으며 뼈아픈 숙제를 남겼다.`,
          metric: `${userRow.points}점 · ${finalRank}위`,
        },
      });
    } else {
      beats.push({
        order: input.totalRounds + 0.5,
        priority: 88,
        highlight: {
          kind: 'overachieve',
          period: '리그 피날레',
          tag: finalRank <= 4 ? 'UCL 진출권 확보' : '리그 완주',
          title: `${input.leagueName} ${finalRank}위 마감 (${userRow.points}점)`,
          detail: `${userRow.played}라운드 대장정을 ${userRow.won}승 ${userRow.drawn}무 ${userRow.lost}패(득실 ${userRow.goalDifference >= 0 ? '+' : ''}${userRow.goalDifference})로 마무리하며${finalRank <= 4 ? ' 당당히 다음 시즌 유럽 무대 티켓을 거머쥐었다.' : ' 굴곡 많았던 한 시즌의 여정을 끝마쳤다.'}`,
          metric: `${userRow.points}점`,
        },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 14) UEFA Champions League: Deep Run, Final, OR Painful Exit (Task 3)
  // ---------------------------------------------------------------------------
  if (input.ucl && input.ucl.userParticipated !== false) {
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
        order: input.totalRounds + 3.5,
        priority: 85,
        highlight: {
          kind: 'turning_point',
          period: 'UCL 4강',
          tag: '유럽 결승행',
          title: `챔피언스리그 4강에서 ${oppName} 격파 (합산 ${userAgg}-${oppAgg})`,
          detail: `유럽 최강을 가리는 준결승 1·2차전에서 ${josa(oppName, '을/를')} 합산 ${josa(`${userAgg}-${oppAgg}`, '으로/로')} 따돌리며 대망의 결승 무대에 올랐다.`,
          metric: `합산 ${userAgg}-${oppAgg}`,
        },
      });
    }

    const uclFinalMatch = input.ucl.ties.final[0]?.leg1 ?? null;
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
      const isLateDrama = Boolean(lastGoal && lastGoal.minute >= 80 && uclWon);
      const scorers = groupScorerEntries(formatGoalScorerList(uclFinalMatch, userClubId), 3);

      beats.push({
        order: input.totalRounds + 5,
        priority: 97,
        highlight: {
          kind: uclWon ? 'ucl_final' : 'setback',
          period: 'UCL 결승',
          tag: uclWon
            ? isLateDrama
              ? '챔스 결승 극장골'
              : '유럽 정상 등극'
            : '아쉬운 UCL 준우승',
          title: `챔피언스리그 결승 vs ${info.oppName} (${info.ug}-${info.og}${hasPenalties ? ' PK' : ''})`,
          detail: uclWon
            ? hasPenalties
              ? `120분 혈투 끝에 이어진 승부차기에서 끝내 ${josa(info.oppName, '을/를')} 꺾고 빅이어를 하늘 높이 들어 올렸다.`
              : isLateDrama && lastGoal?.scorerName
                ? `후반 ${lastGoal.minute}분, ${lastGoal.scorerName}의 극적인 결승골이 터지며 ${josa(info.oppName, '을/를')} 무너뜨리고 유럽 정상에 섰다.`
                : `${scorers.length > 0 ? `${scorers.join(', ')}의 득점포를 앞세워 ` : '완벽한 경기 운영으로 '}${josa(info.oppName, '을/를')} ${josa(`${info.ug}-${info.og}`, '으로/로')} 제압하며 꿈에 그리던 빅이어를 품에 안았다.`
            : `유럽 최강 클럽들을 뚫고 결승 무대까지 오르는 투혼을 발휘했으나, 마지막 문턱에서 ${info.oppName}의 벽을 넘지 못하고 빅이어를 눈앞에서 놓쳤다.`,
          metric: uclWon ? '우승' : '준우승',
        },
      });
    } else if (!uclWon && input.ucl.completed) {
      // Capture painful UCL knockout or League Phase elimination!
      const checkTieElim = (
        ties: UclTournamentState['ties']['sf'],
        stageName: string,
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
          order: input.totalRounds + 4.2,
          priority: 87,
          highlight: {
            kind: 'setback',
            period: `UCL ${stageName}`,
            tag: `UCL ${stageName} 탈락`,
            title: `챔피언스리그 ${stageName}에서 ${oppName}에 고배 (합산 ${userAgg}-${oppAgg})`,
            detail: `유럽 무대 ${stageName}에서 만난 ${oppName}의 높은 벽에 합산 ${josa(`${userAgg}-${oppAgg}`, '으로/로')} 막히며 빅이어 도전을 아쉽게 멈춰야 했다.`,
            metric: `합산 ${userAgg}-${oppAgg}`,
          },
        });
        return true;
      };

      const capturedKo =
        checkTieElim(input.ucl.ties.sf, '4강') ||
        checkTieElim(input.ucl.ties.qf, '8강') ||
        checkTieElim(input.ucl.ties.r16, '16강') ||
        checkTieElim(input.ucl.ties.playoff, '플레이오프');

      if (!capturedKo && input.userUclMatchHistory.length > 0) {
        const lpRank =
          input.ucl.standings.findIndex((r) => r.teamId === userClubId) + 1;
        if (lpRank > 24) {
          beats.push({
            order: input.totalRounds + 3.2,
            priority: 84,
            highlight: {
              kind: 'setback',
              period: 'UCL 리그 페이즈',
              tag: 'UCL 조기 탈락',
              title: `UCL 리그 페이즈 ${lpRank}위 · 토너먼트 진출 실패`,
              detail: `유럽 무대의 높은 벽을 실감하며 리그 페이즈 ${lpRank}위에 머물렀고, 24강 토너먼트 문턱을 끝내 넘지 못한 채 도전을 마감했다.`,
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
  const gaPerMatch =
    userRow && userRow.played > 0 ? userRow.goalsAgainst / userRow.played : 99;

  if (isTreble) {
    epilogueTitle = pickVariant(
      [
        `${input.userClubName}, 3관왕으로 완성한 구단 최고의 시즌`,
        `전설이 된 한 해 · ${input.userClubName} 역사적 트레블`,
        `모든 정상에 깃발을 꽂은 ${input.userClubName}의 위대한 밤`,
      ],
      `${storySeed}:epi:treble_t`,
    );
    epilogueDetail = hadMajorCrisis
      ? pickVariant(
          [
            `순탄하기만 한 길은 아니었지만 매 고비마다 더 단단해진 팀이 결국 ${input.leagueName}·${input.cup?.meta.koreanName ?? '자국 컵'}·UCL 3관왕이라는 완벽한 마침표를 찍었다.`,
            `숱한 위기와 시험대를 모두 이겨낸 끝에 리그·컵·챔피언스리그를 한 시즌에 석권하며 구단 역사상 가장 찬란한 페이지를 완성했다.`,
          ],
          `${storySeed}:epi:treble_crisis`,
        )
      : aceStat
        ? pickVariant(
            [
              `${aceStat.goals}골 ${aceStat.assists}도움(평점 ${aceStat.avgRating.toFixed(2)})을 몰아친 ${josa(aceStat.playerName, '을/를')} 비롯한 스쿼드 전원의 헌신 속에 트레블의 밤이 완성됐다.`,
              `에이스 ${aceStat.playerName}(${aceStat.goals}G ${aceStat.assists}A)${josaOf(aceStat.playerName, '와/과')} 흔들림 없던 팀 조직력이 완벽한 하모니를 이루며 3관왕의 영광을 품었다.`,
            ],
            `${storySeed}:epi:treble_ace`,
          )
        : `리그, 자국 컵, 챔피언스리그를 모두 품으며 구단 역사에 길이 남을 시즌의 막을 내렸다.`;
    epilogueMetric = '👑 트레블';
  } else if (hadCrisisRebound && (finalRank === 1 || uclWon || cupWon)) {
    epilogueTitle = pickVariant(
      seasonPool(
        [
          `흔들려도 꺾이지 않았던 ${input.userClubName}의 한 해`,
          `위기를 우승으로 바꾼 ${input.userClubName}의 반등 드라마`,
          `고비 끝에서 더 강해진 챔피언 · ${input.userClubName}`,
        ],
        seasonNumber,
        {
          1: [`첫 시즌, 시련을 트로피로 바꾼 ${input.userClubName}`, `넘어지며 배운 첫해 · ${input.userClubName}의 반등`],
          2: isTitleDefense
            ? finalRank === 1
              ? [`흔들린 왕관, 끝내 지켜낸 ${input.userClubName}`, `수성의 시즌 · 고비를 넘은 디펜딩 챔피언`]
              : []
            : [`두 번째 장의 반전 · ${input.userClubName}`, `성장통 끝에 정상을 밟은 두 번째 시즌`],
          3: [`마지막 장의 반등 · ${input.userClubName}`, `결말을 스스로 바꾼 ${input.userClubName}의 마지막 시즌`],
        },
      ),
      `${storySeed}:epi:reb_t`,
    );
    epilogueDetail = pickVariant(
      [
        `슬럼프와 위기의 순간마다 포기하지 않고 해법을 찾아낸 끝에 트로피로 보상받았다. 단순한 우승을 넘어 팀의 단단한 정체성을 증명한 시즌이었다.`,
        `돌아보면 가장 힘들었던 고비가 오히려 팀을 하나로 묶어준 전환점이었다. 굴곡 끝에 들어 올린 우승컵은 어느 때보다 값졌다.`,
        `흔들리던 중반을 이겨내고 끝내 정상까지 도달한 이 여정은 팬들에게 오래도록 회자될 명장면으로 남았다.`,
        `무너질 듯 무너지지 않았던 팀이었다. 가장 낮은 곳에서 다시 올라선 그 곡선이 곧 이 시즌의 이야기였다.`,
      ],
      `${storySeed}:epi:rebound_win`,
    );
    epilogueMetric = finalRank === 1 ? '🏆 반등 우승' : '🏆 트로피';
  } else if (awakenedPlayers.length >= 2 && epiHash % 4 === 0) {
    const firstAwk = formatPlayerRecordName(awakenedPlayers[0]);
    const secondAwk = formatPlayerRecordName(awakenedPlayers[1]);
    epilogueTitle = `원석이 별이 된 시즌 · ${joinPair(firstAwk, secondAwk)}`;
    epilogueDetail = pickVariant(
      [
        `${joinPair(firstAwk, secondAwk)} 등 ${awakenedPlayers.length}명의 잠재력 각성이 팀의 한계를 새로 썼다. 훈련장의 땀이 피치 위 기적으로 이어진 값진 한 해였다.`,
        `이름값 대신 가능성을 믿고 키워낸 ${awakenedPlayers.length}인의 각성이 ${input.userClubName}의 색깔을 완전히 바꿔놓으며 시즌의 막을 내렸다.`,
      ],
      `${storySeed}:epi:awk`,
    );
    epilogueMetric = `🔥 ${awakenedPlayers.length}인 각성`;
  } else if (gaPerMatch <= 0.78 && userRow && epiHash % 4 === 1) {
    const anchorLabel =
      defenseLineNames.length >= 2
        ? joinPair(defenseLineNames[0], defenseLineNames[1])
        : defAnchorStat?.playerName ?? '철벽 수비진';
    epilogueTitle = `골문을 걸어 잠근 요새 · 리그 ${userRow.goalsAgainst}실점`;
    epilogueDetail = pickVariant(
      [
        `${josa(anchorLabel, '을/를')} 축으로 리그 ${userRow.played}경기 단 ${userRow.goalsAgainst}실점만 허용한 철벽 조직력이 ${input.userClubName}의 시즌을 상징하는 자부심으로 남았다.`,
        `화려함보다 단단함으로 승부한 시즌이었다. 쉽게 무너지지 않았던 ${anchorLabel}의 집중력이 긴 레이스를 끝까지 떠받쳤다.`,
      ],
      `${storySeed}:epi:def`,
    );
    epilogueMetric = `🛡️ ${userRow.goalsAgainst}실점`;
  } else if (attackDuoNames.length >= 2 && epiHash % 4 === 2) {
    epilogueTitle = `시즌을 이끈 쌍포 · ${joinPair(attackDuoNames[0], attackDuoNames[1])}`;
    epilogueDetail = pickVariant(
      [
        `${joinPair(attackDuoNames[0], attackDuoNames[1])}의 꾸준한 호흡과 팀 전체의 조직력이 어우러지며 ${input.userClubName}만의 색깔이 또렷하게 남은 시즌이었다.`,
        `상대 수비를 매 라운드 괴롭힌 ${joinPair(attackDuoNames[0], attackDuoNames[1])} 콤비의 파괴력이 팬들에게 잊지 못할 득점 장면을 선사하며 시즌이 마무리됐다.`,
      ],
      `${storySeed}:epi:duo`,
    );
    epilogueMetric = userRow ? `${userRow.goalsFor}득점` : undefined;
  } else if (aceStat) {
    epilogueTitle = `시즌의 얼굴 · ${aceStat.playerName} (${aceStat.goals}골 ${aceStat.assists}도움)`;
    epilogueDetail = pickVariant(
      [
        `공식전 ${aceStat.appearances}경기 ${aceStat.goals}골 ${aceStat.assists}도움(평균 평점 ${aceStat.avgRating.toFixed(2)})을 남긴 ${josa(aceStat.playerName, '이/가')} 기쁨과 고비의 순간을 모두 함께하며 한 시즌의 막을 내렸다.`,
        `좋은 날에도, 힘들었던 날에도 피치 중심을 지킨 ${aceStat.playerName}(${aceStat.goals}G ${aceStat.assists}A · 평점 ${aceStat.avgRating.toFixed(2)})${josaOf(aceStat.playerName, '와/과')} 함께 ${input.userClubName}의 시즌이 기록으로 남았다.`,
        `매 경기 팀의 해결사로 나선 ${aceStat.playerName}(평점 ${aceStat.avgRating.toFixed(2)})의 활약 위에 ${input.formation} 조직력이 빛나며 뜻깊은 한 해가 마무리됐다.`,
        `이 시즌을 한 이름으로 요약한다면 누구도 ${josa(aceStat.playerName, '을/를')} 빼놓을 수 없다. ${aceStat.goals}골 ${aceStat.assists}도움, 평균 평점 ${aceStat.avgRating.toFixed(2)}의 기록이 그 이유를 대신 말해준다.`,
        `시즌의 마지막 장면까지 가장 많은 이야기를 만든 ${josa(aceStat.playerName, '와/과')} 함께, 팬들은 이 한 해를 오래 기억하게 됐다.`,
      ],
      `${storySeed}:epi:ace`,
    );
    epilogueMetric = `${aceStat.goals}G ${aceStat.assists}A`;
  } else {
    epilogueTitle = `${input.userClubName}의 시즌을 돌아보며`;
    epilogueDetail = pickVariant(
      [
        `환호와 아쉬움이 교차했던 긴 여정 끝에, ${input.formation} 전술 아래 다져진 팀의 색깔이 또렷한 기억으로 남았다.`,
        `매 라운드 치열하게 부딪히며 쌓아 올린 팀워크와 경험이 ${input.userClubName}의 다음 시즌을 향한 단단한 밑거름이 됐다.`,
        `기록지의 숫자만으로는 다 담기지 않는 시즌이었다. 승리의 환호도, 패배의 침묵도 모두 ${input.userClubName}의 이야기가 됐다.`,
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
      tag: isTreble ? '전설의 완성' : '시즌 회고',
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
    managerSynergyCount: computedManagerSynergyCount,
    hasCrisisRebound: hadCrisisRebound,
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

  const heavyLoss = [...history]
    .filter((m) => m.outcome === 'L')
    .sort(
      (a, b) =>
        b.oppGoals - b.userGoals - (a.oppGoals - a.userGoals) ||
        b.oppGoals - a.oppGoals,
    )[0];
  if (heavyLoss && heavyLoss.oppGoals - heavyLoss.userGoals >= 2) {
    highlights.push({
      kind: 'setback',
      period: heavyLoss.label,
      tag: '시즌의 고비',
      title: `${heavyLoss.label} ${heavyLoss.opponentName}전 ${heavyLoss.userGoals}-${heavyLoss.oppGoals} 패배`,
      detail: `${josa(heavyLoss.opponentName, '을/를')} 상대로 ${heavyLoss.userGoals}-${heavyLoss.oppGoals} 패배를 겪으며 시즌 도중 뼈아픈 시험대에 올랐지만, 끝까지 중심을 잃지 않고 레이스를 이어갔다.`,
      metric: `${heavyLoss.userGoals}-${heavyLoss.oppGoals}`,
    });
  }

  const bigWin = [...history]
    .filter((m) => m.outcome === 'W')
    .sort(
      (a, b) =>
        b.userGoals - b.oppGoals - (a.userGoals - a.oppGoals) ||
        b.userGoals - a.userGoals,
    )[0];
  if (bigWin && bigWin.userGoals - bigWin.oppGoals >= 3) {
    highlights.push({
      kind: 'best_match',
      period: bigWin.label,
      tag: '압도적 완승',
      title: `${bigWin.label} ${bigWin.opponentName}전 ${bigWin.userGoals}-${bigWin.oppGoals} 대승`,
      detail: `${josa(bigWin.opponentName, '을/를')} 상대로 ${bigWin.userGoals}골을 터뜨리며${bigWin.scorers.length > 0 ? `(${groupScorerEntries(bigWin.scorers, 3).join(', ')})` : ''} 압도적인 경기력을 선보였다.`,
      metric: `+${bigWin.userGoals - bigWin.oppGoals}골 차`,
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
      period: '시즌 중반',
      tag: '포텐 각성',
      title: `${topAwakened.name} 잠재력 폭발 (OVR ${topAwakened.awakening!.originalOvr}→${afterOvr})`,
      detail: `시즌 도중 각성에 성공한 ${josa(topAwakened.name, '이/가')} ${topAwakened.goals}골 ${topAwakened.assists}도움(평균 평점 ${topAwakened.avgRating.toFixed(2)})으로 팀 도약의 결정적 동력이 됐다.`,
      metric: `OVR +${topAwakened.awakening!.ovrGain}`,
    });
  }

  if (entry.isTreble) {
    highlights.push({
      kind: 'title_match',
      period: '시즌 결실',
      tag: '역사적 트레블',
      title: `${entry.leagueKoreanName} · ${entry.cupName} · UCL 3관왕 달성`,
      detail: `${entry.leagueRecord}(${entry.leaguePoints}점)의 탄탄한 레이스에 자국 컵과 유럽 정상까지 더하며 구단 역사에 길이 남을 시즌을 완성했다.`,
      metric: `${entry.seasonScore.totalScore.toLocaleString()} PTS`,
    });
  } else if (entry.isLeagueChampion) {
    highlights.push({
      kind: 'title_match',
      period: '리그 피날레',
      tag: '리그 우승',
      title: `${entry.leagueKoreanName} 정상 등극 (${entry.leaguePoints}점 · ${entry.leagueRecord})`,
      detail: `치열한 경쟁 끝에 ${entry.leagueKoreanName} 트로피를 들어 올렸고, ${entry.cupName} ${entry.cupResultLabel} · UCL ${entry.uclResultLabel}의 성적을 남겼다.`,
      metric: `${entry.leaguePoints}점`,
    });
  }

  const uclFinal = history.find(
    (m) => m.competition === 'ucl' && m.label.includes('결승'),
  );
  if (uclFinal) {
    highlights.push({
      kind: entry.uclWon ? 'ucl_final' : 'setback',
      period: 'UCL 결승',
      tag: entry.uclWon ? 'UCL 우승' : '아쉬운 UCL 준우승',
      title: `챔피언스리그 결승 vs ${uclFinal.opponentName} (${uclFinal.userGoals}-${uclFinal.oppGoals})`,
      detail:
        uclFinal.scorers.length > 0
          ? `${groupScorerEntries(uclFinal.scorers, 3).join(', ')}의 활약 속에${uclFinal.note ? `(${uclFinal.note})` : ''} ${entry.uclWon ? '빅이어를 품에 안았다.' : '결승까지 올랐으나 마지막 문턱에서 아쉽게 멈췄다.'}`
          : entry.uclWon
            ? `${josa(uclFinal.opponentName, '을/를')} 제압하며 유럽 정상에 우뚝 섰다.`
            : `유럽 결승까지 오르는 저력을 발휘했으나 우승 문턱을 넘지 못했다.`,
      metric: entry.uclWon ? '우승' : '준우승',
    });
  }

  if (entry.topScorerSummary && entry.topScorerSummary !== '-') {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: entry.topScorerSummary,
      detail: `매 경기 중심축으로 활약하며 환호와 고비가 교차한 시즌의 여정을 마무리했다.`,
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
      period: '시즌 중반',
      tag: '포텐 각성',
      title: `${hero.name}, 잠재력 폭발 (OVR ${hero.awakening!.originalOvr}→${heroAfterOvr})`,
      detail:
        awakened.length > 1
          ? `${josa(hero.name, '을/를')} 비롯한 ${awakened.length}명의 각성 에이스가 시즌 중반부터 스쿼드의 한계를 깨뜨렸다.`
          : `핵심 자원 ${hero.name}의 각성(+${hero.awakening!.ovrGain})이 승부처마다 결정적 돌파구가 됐다.`,
      metric: `OVR +${hero.awakening!.ovrGain}`,
    });
  }

  if (entry.isTreble) {
    highlights.push({
      kind: 'title_match',
      period: '시즌 피날레',
      tag: '트레블 달성',
      title: `${entry.leagueKoreanName} · ${entry.cupName} · UCL 3관왕`,
      detail: `${entry.leagueRecord}(${entry.leaguePoints}점)의 압도적 시즌으로 자국과 유럽을 모두 제패했다.`,
      metric: `${entry.seasonScore.toLocaleString()} PTS`,
    });
  } else if (entry.isLeagueChampion) {
    highlights.push({
      kind: 'title_match',
      period: '리그 피날레',
      tag: '리그 우승',
      title: `${entry.leagueKoreanName} 정상 (${entry.leaguePoints}점 · ${entry.leagueRecord})`,
      detail: `리그 우승과 함께 ${entry.cupName} ${entry.cupResultLabel} · 챔피언스리그 ${entry.uclResultLabel}의 성과를 올렸다.`,
      metric: `${entry.leaguePoints}점`,
    });
  } else {
    highlights.push({
      kind: 'overachieve',
      period: '리그 피날레',
      tag: '시즌 성적',
      title: `${entry.leagueKoreanName} ${entry.finalLeagueRank}위 (${entry.leaguePoints}점)`,
      detail: `${entry.leagueRecord}의 성적과 함께 ${entry.cupName} ${entry.cupResultLabel}, UCL ${josa(entry.uclResultLabel, '으로/로')} 시즌을 마쳤다.`,
      metric: `${entry.seasonScore.toLocaleString()} PTS`,
    });
  }

  if (entry.uclWon) {
    highlights.push({
      kind: 'ucl_final',
      period: 'UCL 결승',
      tag: '유럽 제패',
      title: 'UEFA 챔피언스리그 우승',
      detail: `유럽 최강 클럽들을 연파하며 빅이어를 품에 안았다.`,
      metric: 'UCL 우승',
    });
  } else if (entry.uclResultLabel && entry.uclResultLabel !== '미진출') {
    highlights.push({
      kind: 'setback',
      period: '유럽 무대',
      tag: `UCL ${entry.uclResultLabel}`,
      title: `UEFA 챔피언스리그 ${entry.uclResultLabel} 마감`,
      detail: `유럽 강호들과의 경쟁 속에서 ${entry.uclResultLabel}까지 올랐으나 마지막 벽을 아쉽게 넘지 못했다.`,
      metric: entry.uclResultLabel,
    });
  }

  if (entry.topScorerSummary && entry.topScorerSummary !== '-') {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: entry.topScorerSummary,
      detail: `감독과의 전술 궁합(${entry.managerSynergyCount}명)과 끈끈한 호흡 속에서 팀 공격을 이끌었다.`,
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
    .filter((s) => s.position === 'MF')
    .sort((a, b) => b.avgRating - a.avgRating)
    .slice(0, 2)
    .map((s) => s.playerName);
  const defSorted = [...activeStats]
    .filter((s) => s.position === 'DF' || s.position === 'GK')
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
    uclWon: Boolean(input.uclResultLabel?.includes('우승')),
    cupWon: Boolean(input.cupResultLabel?.includes('우승')),
    isTreble:
      input.leagueRank === 1 &&
      Boolean(input.cupResultLabel?.includes('우승')) &&
      Boolean(input.uclResultLabel?.includes('우승')),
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
      period: '라이벌전',
      tag: losses > wins ? '라이벌전 고전' : '친구 맞대결',
      title: `라이벌 H2H ${wins}승 ${draws}무 ${losses}패`,
      detail:
        wins > losses
          ? `유저 간 정면 승부에서 우위를 점하며 리그 주도권을 단단히 거머쥐었다.`
          : losses > wins
            ? `직접 맞대결에서 ${losses}패를 안으며 쓰라린 고비를 겪었지만, 남은 경기에서 설욕을 노리며 끝까지 싸웠다.`
            : `한 치 양보 없는 라이벌 맞대결 속에서 치열한 순위 싸움을 이어갔다.`,
      metric: `${wins}W ${draws}D ${losses}L`,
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
      period: '시즌 중반',
      tag: '포텐 각성 에이스',
      title: `${formatPlayerRecordName(hero)} 각성 (${hero.awakening!.originalOvr}→${heroAfterOvr})`,
      detail: st
        ? `시즌 도중 잠재력을 터뜨린 ${josa(formatPlayerRecordName(hero), '이/가')} ${st.goals}골 ${st.assists}도움(평균 평점 ${st.avgRating.toFixed(2)})으로 팀의 상승세를 이끌었다.`
        : `시즌 중 OVR +${hero.awakening!.ovrGain} 영구 각성을 이뤄내며 팀 전력을 한 단계 끌어올렸다.`,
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
      period: '리그 피날레',
      tag:
        input.leagueRank === 1
          ? '리그 우승'
          : r.lost >= 10
            ? '굴곡진 레이스'
            : '리그 성적',
      title: `${input.leagueName} ${input.leagueRank}위 (${r.points}점 · ${r.won}승 ${r.drawn}무 ${r.lost}패)`,
      detail:
        r.lost >= 10
          ? `${r.lost}패의 굴곡 속에서도 ${r.goalsFor}득점 ${r.goalsAgainst}실점을 남기며 끝까지 리그 일정을 완주했다.`
          : `${r.goalsFor}득점 ${r.goalsAgainst}실점(득실 ${r.goalDifference >= 0 ? '+' : ''}${r.goalDifference})의 기록으로 긴 리그 레이스를 완주했다.`,
      metric: `${r.points}점`,
    });
  }

  if (input.uclResultLabel && input.uclResultLabel !== '미진출') {
    const wonUcl = input.uclResultLabel.includes('우승');
    highlights.push({
      kind: wonUcl ? 'ucl_final' : 'setback',
      period: '유럽 무대',
      tag: wonUcl ? 'UCL 우승' : '챔피언스리그',
      title: `UEFA 챔피언스리그 ${input.uclResultLabel}`,
      detail: wonUcl
        ? `유럽 최강 클럽들을 제치고 빅이어를 품에 안으며 최고의 결실을 맺었다.`
        : input.cupResultLabel
          ? `자국 컵 ${josa(input.cupResultLabel, '와/과')} 병행하며 유럽 무대에 도전했으나 ${input.uclResultLabel}에서 발걸음을 멈췄다.`
          : `유럽 강호들과 맞붙어 ${input.uclResultLabel}의 기록을 남겼다.`,
      metric: input.uclResultLabel,
    });
  }

  if (topScorer && topScorer.goals > 0) {
    highlights.push({
      kind: 'ace',
      period: '에필로그',
      tag: '시즌 회고',
      title: `${topScorer.playerName} (${topScorer.goals}골 ${topScorer.assists}도움)`,
      detail: `평균 평점 ${josa(topScorer.avgRating.toFixed(2), '으로/로')} 매 경기 팀의 최전방을 책임지며 시즌의 여정에 마침표를 찍었다.`,
      metric: `${topScorer.goals}G`,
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
