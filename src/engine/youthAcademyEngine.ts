import { evaluateManagerPlayerSynergy, MANAGER_TRAITS } from '../data/managerTraits';
import type { YouthAcademyCandidate, YouthProspectTier } from '../types/dynasty';
import type {
  AcademyGrowthEvent,
  GameState,
  ManagerTraitId,
  YouthGrowthPhase,
  YouthMatchGrowthEvent,
} from '../types/game';
import type { LeagueId } from '../types/league';
import type {
  Player,
  PlayerAttributes,
  PlaystyleId,
  Position,
  RoleGrowableStatKey,
  SubPosition,
} from '../types/player';
import { round1 } from '../utils/numberFormat';
import { getPlayerAttributes } from './attributeEngine';
import { ACTIVE_PLAYERS, LEGEND_PLAYERS } from './dataLoader';
import {
  applyOffseasonDeltaToPlayer,
  getPlayerAge,
  getPlayerAwakeningOvrBonus,
} from './dynastyAgingEngine';
import { appendPlayerGrowthLog, buildPlayerGrowthDiffEntry } from './growthLogEngine';
import { countSquadGoalkeepers, countSquadPlayers } from './offseasonEngine';
import {
  addPlayerToFreeAgentPool,
  dedupeRosterPools,
  FLUID_MAX_SQUAD_SIZE,
  insertPlayerIntoFluidSquad,
  isSoleClubGoalkeeper,
  removePlayerFromFluidSquad,
} from './rosterIntegrity';

/** v12.40.0: 축구 도사(IQ 영재) 유스 등장 확률 — 일반 `5%`, 잠재 88+ 원석 `14%` */
export const YOUTH_IQ_PRODIGY_RATE = 0.05;
export const YOUTH_IQ_PRODIGY_HIGH_POT_RATE = 0.14;

/** 유스 ID 해시로 결정되는 '축구 도사' 잠재 판정 (난수 소비 없음) */
export function isYouthIqProdigyRoll(id: string, potentialCap: number | undefined): boolean {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const roll = ((h >>> 0) % 10000) / 10000;
  const rate = (potentialCap ?? 0) >= 88 ? YOUTH_IQ_PRODIGY_HIGH_POT_RATE : YOUTH_IQ_PRODIGY_RATE;
  return roll < rate;
}

export const ACADEMY_MAX_SLOTS = 3;
export const ACADEMY_MIN_OPENING_AGE = 17;
export const ACADEMY_MAX_OPENING_AGE = 19;
export const ACADEMY_MIN_OPENING_OVR = 74;
export const ACADEMY_MAX_OPENING_OVR = 80;
export const ACADEMY_STANDARD_MIN_OVR = 74;
export const ACADEMY_STANDARD_MAX_OVR = 77;
export const ACADEMY_STANDARD_MIN_POTENTIAL = 80;
export const ACADEMY_STANDARD_MAX_POTENTIAL = 84;
export const ACADEMY_PROMISING_MIN_OVR = 76;
export const ACADEMY_PROMISING_MAX_OVR = 78;
export const ACADEMY_PROMISING_MIN_POTENTIAL = 85;
export const ACADEMY_PROMISING_MAX_POTENTIAL = 87;
export const ACADEMY_CROWN_MIN_OVR = 77;
export const ACADEMY_CROWN_MAX_OVR = 80;
export const ACADEMY_CROWN_MIN_POTENTIAL = 88;
export const ACADEMY_CROWN_MAX_POTENTIAL = 95;

/** v12.15.2: Opening 3-man class chance of containing 1 crown (88~95) prospect (hard-capped at 1) */
export const ACADEMY_OPENING_CROWN_CLASS_PROB = 0.24;
/** v12.15.2: Offseason refill per-slot crown chance when academy holds 0 crown prospects (hard-capped at 1) */
export const ACADEMY_REFILL_CROWN_SLOT_PROB = 0.09;
/** v12.15.0+: Non-crown slot share: 60% standard (80~84) / 40% promising (85~87) */
export const ACADEMY_STANDARD_NON_CROWN_SHARE = 0.60;

/** Homegrown Youth Perk #2: +30% training & potential cultivation speed */
export const HOMEGROWN_TRAINING_SPEED_MULT = 1.3;

/** v12.5.0: High probability (~70%) that newly generated academy youth match current manager's philosophy */
export const ACADEMY_MANAGER_FIT_PROB = 0.7;

/** v12.5.0: High probability (~75%) that newly generated academy youth hold 1~2 natural secondary positions */
export const ACADEMY_MULTI_POS_PROB = 0.75;

/**
 * v12.84.0: 유스 멀티 주포지션(감점 0) 확률 — 실제 선수 데이터처럼 측면 자원은 거의 항상 2개 주포지션을 가진다.
 * (실선수 2177명 중 RM 단독 4명 · RWB 단독 5명 · RB 단독 10명 vs CB 단독 325명)
 */
export const ACADEMY_WIDE_DUAL_MAIN_PROB = 0.86;
/** v12.84.0: 중앙 미드필더(CDM/CM/CAM) 멀티 주포지션 확률 */
export const ACADEMY_CENTRAL_MF_DUAL_MAIN_PROB = 0.46;
/** v12.84.0: 센터백 · 스트라이커 멀티 주포지션 확률 (실데이터상 단일 포지션 비중이 높은 자리) */
export const ACADEMY_SPINE_DUAL_MAIN_PROB = 0.24;

/** v12.84.0: 개막 아카데미 3인 중 수비 슬롯이 골키퍼 유망주로 나올 확률 */
export const ACADEMY_OPENING_GK_PROB = 0.22;
/** v12.84.0: 아카데미에 GK가 없을 때 리필 슬롯 하나가 GK 유망주일 확률 (아카데미 내 GK 최대 1명) */
export const ACADEMY_REFILL_GK_SLOT_PROB = 0.18;

/** v12.12.0: Real-time in-season match experience growth constants (paced harmoniously with slower awakening) */
/** v12.43.0: `5.5 → 6.5` (~18% 완만화) */
export const YOUTH_MATCH_EXP_THRESHOLD = 6.5;
export const YOUTH_MATCH_EXP_STARTER = 1.0;
export const YOUTH_MATCH_EXP_SUB = 0.6;
export const YOUTH_MATCH_EXP_PERF_BONUS = 0.4;
export const YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN = 4;

/** Midseason (19R/17R) residual academy breakthrough chance (9% — within 8~10%) */
export const ACADEMY_MIDSEASON_BREAKTHROUGH_PROB = 0.09;

/** Offseason (S1->S2, S2->S3) residual academy breakthrough chance (11% — within 10~12%) */
export const ACADEMY_OFFSEASON_BREAKTHROUGH_PROB = 0.11;

export function isHomegrownYouthPlayer(
  player: Pick<Player, 'isHomegrownYouth' | 'isYouthAcademy'> | null | undefined,
): boolean {
  return Boolean(player && (player.isHomegrownYouth || player.isYouthAcademy));
}

/**
 * Formats a youth player's primary + natural secondary positions cleanly (e.g., "LW · ST · RW").
 */
export function formatYouthAllPositions(
  player: Pick<Player, 'position' | 'mainPositions' | 'secondaryPositions'>,
): string {
  const ordered: SubPosition[] = [];
  for (const pos of [...(player.mainPositions ?? []), ...(player.secondaryPositions ?? [])]) {
    if (!ordered.includes(pos)) ordered.push(pos);
  }
  if (ordered.length === 0) return player.position;
  return ordered.join(' · ');
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface YouthNationalityPool {
  key: string;
  /** Exact Korean nationality string matching `activePlayers.json` */
  nationality: string;
  /** Exact ISO-2 nationalityCode matching `activePlayers.json` (e.g., England -> 'GB') */
  code: string;
  firstNames: readonly string[];
  lastNames: readonly string[];
  /** 'given_first' -> "First Last", 'family_first_space' -> "Last First", 'korean_compact' -> "LastFirst" */
  nameOrder?: 'given_first' | 'family_first_space' | 'korean_compact';
}

/**
 * Expanded 18-nation realistic football player name pools (>4,000 unique First × Last combos).
 * Every nationality & nationalityCode matches `src/data/activePlayers.json` 1:1 for synergy & flags.
 */
export const YOUTH_NATIONALITY_POOLS: readonly YouthNationalityPool[] = [
  {
    key: 'england',
    nationality: '잉글랜드',
    code: 'GB',
    firstNames: [
      '리암', '제이든', '칼럼', '노아', '해리슨', '올리버', '에단', '테오',
      '조쉬', '핀리', '매튜', '루이스', '알피', '오스카', '찰리', '해리',
      '조지', '아치', '맥스', '토비',
    ],
    lastNames: [
      '오코너', '브룩스', '하퍼', '깁슨', '웰스', '덴턴', '클라크', '마셜',
      '애쉬튼', '쇼', '파커', '해리스', '버틀러', '왓슨', '포터', '에드워즈',
      '휴즈', '터너', '우드', '쿠퍼',
    ],
  },
  {
    key: 'spain',
    nationality: '스페인',
    code: 'ES',
    firstNames: [
      '마르크', '이케르', '파블로', '알바로', '다니엘', '우나이', '가엘', '로만',
      '루카스', '아드리안', '세르히오', '하비에르', '우고', '마르틴', '디에고', '마리오',
      '카를로스', '호르헤', '미겔', '라울',
    ],
    lastNames: [
      '솔레르', '나바로', '멘데스', '로메로', '세라노', '오르티스', '비달', '프리에토',
      '바르가스', '루이즈', '캄포스', '몰리나', '델가도', '카스트로', '모랄레스', '이글레시아스',
      '블랑코', '라모스', '히메네스', '산토스',
    ],
  },
  {
    key: 'france',
    nationality: '프랑스',
    code: 'FR',
    firstNames: [
      '엔조', '테오', '마티스', '루카스', '노아', '라파엘', '에단', '줄리앙',
      '위고', '아르튀르', '막심', '바티스', '클레망', '가브리엘', '레오', '사샤',
      '앙투안', '로맹', '야니스', '말로',
    ],
    lastNames: [
      '로랑', '뒤발', '르페브르', '가르니에', '모렐', '베르트랑', '마르샹', '시몽',
      '슈발리에', '르루', '로뱅', '폰텐', '뒤퐁', '메르시에', '블랑', '지라르',
      '페랭', '르마르', '보네', '프랑수아',
    ],
  },
  {
    key: 'germany',
    nationality: '독일',
    code: 'DE',
    firstNames: [
      '루카스', '막시밀리안', '요나스', '레온', '노아', '핀', '야닉', '토비아스',
      '모리츠', '펠릭스', '파울', '율리안', '벤', '니클라스', '팀', '마르코',
      '얀', '필립', '세바스티안', '데니스',
    ],
    lastNames: [
      '베버', '바우어', '슐츠', '하르트만', '크루거', '호프만', '브라운', '크라우제',
      '리히터', '슈나이더', '슈미트', '마이어', '피셔', '바그너', '베커', '슐체',
      '랑게', '볼프', '노이만', '슈뢰더',
    ],
  },
  {
    key: 'italy',
    nationality: '이탈리아',
    code: 'IT',
    firstNames: [
      '마테오', '로렌초', '필리포', '알레산드로', '다비데', '니콜로', '자코모', '토마소',
      '시모네', '에마누엘레', '안드레아', '파비오', '프란체스코', '레오나르도', '마르코', '루카',
      '페데리코', '가브리엘레', '에도아르도', '스테파노',
    ],
    lastNames: [
      '벨리니', '리치', '산토로', '콘티', '모레티', '페리', '갈리', '브루노',
      '롬바르디', '그레코', '마리노', '코스타', '로시', '페라리', '에스포시토', '비안키',
      '로마노', '콜롬보', '만치니', '리날디',
    ],
  },
  {
    key: 'portugal',
    nationality: '포르투갈',
    code: 'PT',
    firstNames: [
      '티아구', '곤살루', '디구', '주앙', '페드루', '안드레', '바스쿠', '두아르테',
      '프란시스쿠', '마르팀', '아폰수', '호드리구', '토마스', '미겔', '루벤', '누누',
    ],
    lastNames: [
      '올리베이라', '코스타', '페레이라', '알메이다', '수자', '마르틴스', '아라우주', '리베이루',
      '테이셰이라', '카르발류', '고메스', '멘데스', '로페스', '누네스', '핀투', '모레이라',
    ],
  },
  {
    key: 'netherlands',
    nationality: '네덜란드',
    code: 'NL',
    firstNames: [
      '다안', '셈', '루크', '브람', '티스', '밀란', '예스퍼', '라르스',
      '스벤', '요리스', '스틴', '카스퍼', '루벤', '율리안', '노아', '메스',
    ],
    lastNames: [
      '더 프리스', '판 덴 베르흐', '바커르', '얀센', '피서르', '스미트', '메이어르', '더 보어',
      '뮐더르', '보스', '헨드릭스', '데커르', '판 데이크', '브라우어르', '코크', '스하위르',
    ],
  },
  {
    key: 'belgium',
    nationality: '벨기에',
    code: 'BE',
    firstNames: [
      '마티스', '루카', '노아', '아르튀르', '율스', '밀란', '리암', '루이',
      '빅토르', '세페', '야르네', '키안', '마테오', '로벤',
    ],
    lastNames: [
      '페터르스', '얀센스', '마스', '야콥스', '메르턴스', '빌럼스', '클라에스', '고센스',
      '바우터르스', '더 스메트', '베르메이렌', '페르하헌', '랑베르', '뒤몽',
    ],
  },
  {
    key: 'croatia',
    nationality: '크로아티아',
    code: 'HR',
    firstNames: [
      '루카', '마르코', '이반', '필립', '요십', '안테', '카를로', '브루노',
      '페타르', '니콜라', '도미니크', '마테이', '로브로', '보르나',
    ],
    lastNames: [
      '호르바트', '코바체비치', '바비치', '마리치', '유리치', '노바크', '크네제비치', '부코비치',
      '마르코비치', '페트로비치', '토미치', '보지치', '블라시치', '크랄',
    ],
  },
  {
    key: 'denmark',
    nationality: '덴마크',
    code: 'DK',
    firstNames: [
      '미켈', '카스퍼', '에밀', '라스무스', '마그누스', '올리버', '프레데릭', '빅토르',
      '마즈', '토비아스', '안데르스', '요나스',
    ],
    lastNames: [
      '옌센', '닐센', '한센', '페데르센', '안데르센', '크리스텐센', '라르센', '쇠렌센',
      '라스무센', '예르겐센', '마센', '묄러',
    ],
  },
  {
    key: 'norway',
    nationality: '노르웨이',
    code: 'NO',
    firstNames: [
      '헨리크', '마티아스', '토비아스', '산데르', '에밀', '마그누스', '크리스티안', '요나스',
      '필립', '오스카르', '야콥', '마르쿠스',
    ],
    lastNames: [
      '솔베르그', '요한센', '올센', '라르센', '안데르센', '페데르센', '닐센', '크리스티안센',
      '옌센', '카를센', '욘센', '하겐',
    ],
  },
  {
    key: 'sweden',
    nationality: '스웨덴',
    code: 'SE',
    firstNames: [
      '알빈', '에밀', '구스타브', '필립', '휴고', '이스아크', '레오', '멜빈',
      '올레', '오토', '빅토르', '악셀',
    ],
    lastNames: [
      '안데르손', '요한손', '카를손', '닐손', '에릭손', '라르손', '올손', '페르손',
      '스벤손', '구스타프손', '린드베리', '베리만',
    ],
  },
  {
    key: 'brazil',
    nationality: '브라질',
    code: 'BR',
    firstNames: [
      '카우앙', '엔조', '다비', '가브리엘', '마테우스', '루카스', '페드루', '주앙',
      '하파엘', '브루누', '비토르', '카이크', '무릴루', '베르나르두', '구스타부', '헤낭',
    ],
    lastNames: [
      '시우바', '산투스', '올리베이라', '소우자', '페레이라', '코스타', '호드리게스', '알메이다',
      '나시멘투', '리마', '아라우주', '페르난데스', '카르발류', '고메스', '마르틴스', '호샤',
    ],
  },
  {
    key: 'argentina',
    nationality: '아르헨티나',
    code: 'AR',
    firstNames: [
      '티아고', '발렌틴', '산티아고', '마테오', '벤하민', '바우티스타', '라우타로', '호아킨',
      '프랑코', '토마스', '이그나시오', '루시아노', '파쿤도', '아구스틴', '나우엘', '라미로',
    ],
    lastNames: [
      '곤살레스', '로드리게스', '고메스', '페르난데스', '로페스', '디아스', '마르티네스', '페레스',
      '산체스', '로메로', '소사', '토레스', '루이스', '알바레스', '베니테스', '아코스타',
    ],
  },
  {
    key: 'uruguay',
    nationality: '우루과이',
    code: 'UY',
    firstNames: [
      '마티아스', '파쿤도', '산티아고', '이그나시오', '호아킨', '로드리고', '니콜라스', '루카스',
      '브루노', '에밀리아노', '가브리엘', '막시밀리아노',
    ],
    lastNames: [
      '수아레스', '실바', '페레이라', '누녜스', '올리베라', '멘데스', '카브레라', '소사',
      '모랄레스', '바스케스', '코레아', '아기레',
    ],
  },
  {
    key: 'colombia',
    nationality: '콜롬비아',
    code: 'CO',
    firstNames: [
      '후안', '안드레스', '카밀로', '산티아고', '다니엘', '세바스티안', '마테오', '디에고',
      '루이스', '카를로스', '에스테반', '니콜라스',
    ],
    lastNames: [
      '바르가스', '모레노', '라미레스', '카스트로', '오르티스', '구티에레스', '히메네스', '루이스',
      '살라사르', '메히아', '아리아스', '카르도나',
    ],
  },
  {
    key: 'korea',
    nationality: '한국',
    code: 'KR',
    nameOrder: 'korean_compact',
    firstNames: [
      '도윤', '서준', '하준', '시우', '지호', '예준', '주원', '유준',
      '민준', '건우', '현우', '우진', '선우', '연우', '준서', '태윤',
      '승현', '재원', '동현', '지훈',
    ],
    lastNames: [
      '김', '이', '박', '최', '정', '강', '조', '윤',
      '장', '임', '한', '오', '서', '신', '권', '황',
    ],
  },
  {
    key: 'japan',
    nationality: '일본',
    code: 'JP',
    nameOrder: 'family_first_space',
    firstNames: [
      '하루토', '렌', '소라', '유토', '아오이', '리쿠', '미나토', '카이토',
      '소타', '타쿠미', '다이키', '쇼타', '코타', '유마',
    ],
    lastNames: [
      '사토', '타카하시', '타나카', '와타나베', '야마모토', '나카무라', '코바야시', '카토',
      '요시다', '야마다', '사사키', '야마구치', '마츠모토', '이노우에',
    ],
  },
];

const POOL_BY_KEY: Record<string, YouthNationalityPool> = Object.fromEntries(
  YOUTH_NATIONALITY_POOLS.map((p) => [p.key, p]),
);

const DOMESTIC_POOL_KEY_BY_LEAGUE: Record<LeagueId, string> = {
  epl: 'england',
  laliga: 'spain',
  seriea: 'italy',
  bundesliga: 'germany',
  ligue1: 'france',
};

const INTERNATIONAL_WEIGHTS_BY_LEAGUE: Record<LeagueId, readonly string[]> = {
  epl: ['france', 'spain', 'netherlands', 'portugal', 'belgium', 'brazil', 'argentina', 'korea', 'japan', 'denmark', 'norway', 'croatia', 'colombia'],
  laliga: ['argentina', 'brazil', 'uruguay', 'colombia', 'france', 'portugal', 'netherlands', 'croatia', 'korea', 'japan', 'belgium', 'england'],
  seriea: ['argentina', 'brazil', 'croatia', 'france', 'netherlands', 'belgium', 'portugal', 'uruguay', 'colombia', 'spain', 'germany', 'korea', 'japan'],
  bundesliga: ['netherlands', 'croatia', 'denmark', 'france', 'japan', 'korea', 'brazil', 'argentina', 'sweden', 'norway', 'belgium', 'spain'],
  ligue1: ['brazil', 'portugal', 'belgium', 'spain', 'italy', 'argentina', 'netherlands', 'japan', 'korea', 'colombia', 'uruguay', 'croatia'],
};

const CANONICAL_NAT_BY_CODE: Readonly<Record<string, { nationality: string; code: string }>> = {
  GB: { nationality: '잉글랜드', code: 'GB' },
  'GB-ENG': { nationality: '잉글랜드', code: 'GB' },
  ENG: { nationality: '잉글랜드', code: 'GB' },
  ES: { nationality: '스페인', code: 'ES' },
  FR: { nationality: '프랑스', code: 'FR' },
  DE: { nationality: '독일', code: 'DE' },
  IT: { nationality: '이탈리아', code: 'IT' },
  PT: { nationality: '포르투갈', code: 'PT' },
  NL: { nationality: '네덜란드', code: 'NL' },
  BE: { nationality: '벨기에', code: 'BE' },
  HR: { nationality: '크로아티아', code: 'HR' },
  DK: { nationality: '덴마크', code: 'DK' },
  NO: { nationality: '노르웨이', code: 'NO' },
  SE: { nationality: '스웨덴', code: 'SE' },
  BR: { nationality: '브라질', code: 'BR' },
  AR: { nationality: '아르헨티나', code: 'AR' },
  UY: { nationality: '우루과이', code: 'UY' },
  CO: { nationality: '콜롬비아', code: 'CO' },
  KR: { nationality: '한국', code: 'KR' },
  JP: { nationality: '일본', code: 'JP' },
};

const CANONICAL_CODE_BY_NAT: Readonly<Record<string, string>> = Object.fromEntries(
  YOUTH_NATIONALITY_POOLS.map((p) => [p.nationality, p.code]),
);

/**
 * Normalizes a player name for strict case-insensitive / whitespace-normalized uniqueness checks.
 */
export function normalizeYouthNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

let cachedRealPlayerNames: ReadonlySet<string> | null = null;

/**
 * Returns the cached normalized set of EVERY real active & legend player name across the DB
 * so generated youth prospects NEVER share a name with a real player.
 */
export function getRealPlayerNormalizedNameSet(): ReadonlySet<string> {
  if (!cachedRealPlayerNames) {
    const set = new Set<string>();
    for (const p of ACTIVE_PLAYERS) {
      if (p?.name) set.add(normalizeYouthNameKey(p.name));
    }
    for (const p of LEGEND_PLAYERS) {
      if (p?.name) set.add(normalizeYouthNameKey(p.name));
    }
    cachedRealPlayerNames = set;
  }
  return cachedRealPlayerNames;
}

/**
 * Merges newly generated youth names into the persistent `usedYouthNames` history without duplicates.
 */
export function mergeUsedYouthNames(
  prev: readonly string[] | undefined,
  additions: readonly (string | null | undefined)[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...(prev ?? []), ...additions]) {
    const cleaned = (raw ?? '').trim();
    if (!cleaned) continue;
    const key = normalizeYouthNameKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/**
 * Collects EVERY normalized player name that must never be reused by new youth prospects:
 * - All 2,200+ real active & legend players
 * - Cumulative `usedYouthNames` across all seasons in this save
 * - Current `academyYouth`, `userSquad`, all 96 Big-5 clubs (`aiRosters`, `otherLeagues`), `freeAgentPool`, & Story Mode pools
 */
export function collectGlobalBlockedYouthNames(params: {
  usedYouthNames?: readonly string[];
  starters?: readonly (Player | null)[];
  bench?: readonly (Player | null)[];
  academyYouth?: readonly Player[];
  freeAgentPool?: readonly Player[];
  aiRosters?: Record<string, Player[]>;
  otherLeagues?: GameState['season'] extends infer S
    ? S extends { otherLeagues: infer O }
      ? O
      : never
    : never;
  storyMode?: GameState['storyMode'];
  extraNames?: Iterable<string>;
}): Set<string> {
  const blocked = new Set<string>(getRealPlayerNormalizedNameSet());
  const add = (name: string | null | undefined) => {
    if (!name) return;
    const key = normalizeYouthNameKey(name);
    if (key) blocked.add(key);
  };
  for (const n of params.usedYouthNames ?? []) add(n);
  for (const p of params.starters ?? []) add(p?.name);
  for (const p of params.bench ?? []) add(p?.name);
  for (const p of params.academyYouth ?? []) add(p?.name);
  for (const p of params.freeAgentPool ?? []) add(p?.name);
  for (const roster of Object.values(params.aiRosters ?? {})) {
    for (const p of roster ?? []) add(p?.name);
  }
  for (const bg of Object.values(params.otherLeagues ?? {})) {
    if (!bg?.aiRosters) continue;
    for (const roster of Object.values(bg.aiRosters)) {
      for (const p of roster ?? []) add(p?.name);
    }
  }
  if (params.storyMode?.transferPoolClubs) {
    for (const entry of params.storyMode.transferPoolClubs) {
      for (const p of entry.roster ?? []) add(p?.name);
    }
  }
  if (params.storyMode?.uclR16Prepared?.aiRosters) {
    for (const roster of Object.values(params.storyMode.uclR16Prepared.aiRosters)) {
      for (const p of roster ?? []) add(p?.name);
    }
  }
  if (params.extraNames) {
    for (const n of params.extraNames) add(n);
  }
  return blocked;
}

const POOL_KEY_BY_NATIONALITY: Readonly<Record<string, string>> = Object.fromEntries(
  YOUTH_NATIONALITY_POOLS.map((p) => [p.nationality, p.key]),
);

const POOL_KEY_BY_CODE: Readonly<Record<string, string>> = {
  GB: 'england',
  'GB-ENG': 'england',
  ENG: 'england',
  ES: 'spain',
  FR: 'france',
  DE: 'germany',
  IT: 'italy',
  PT: 'portugal',
  NL: 'netherlands',
  BE: 'belgium',
  HR: 'croatia',
  DK: 'denmark',
  NO: 'norway',
  SE: 'sweden',
  BR: 'brazil',
  AR: 'argentina',
  UY: 'uruguay',
  CO: 'colombia',
  KR: 'korea',
  KOR: 'korea',
  JP: 'japan',
};

/**
 * Resolves a player's nationality / nationalityCode to one of the 18 academy nationality pool keys.
 */
export function resolveYouthPoolKeyFromPlayer(
  player: Pick<Player, 'nationality' | 'nationalityCode'> | null | undefined,
): string | null {
  if (!player) return null;
  const nat = (player.nationality ?? '').trim();
  const code = (player.nationalityCode ?? '').trim().toUpperCase();
  if (nat === '대한민국' || nat === '한국') return 'korea';
  if (nat === '잉글랜드' || nat === 'England') return 'england';
  if (nat && POOL_KEY_BY_NATIONALITY[nat]) return POOL_KEY_BY_NATIONALITY[nat];
  if (code && POOL_KEY_BY_CODE[code]) return POOL_KEY_BY_CODE[code];
  return null;
}

export interface SquadNationalityWeight {
  poolKey: string;
  count: number;
  weight: number;
}

/**
 * Computes majority-prioritized nationality weights from the user's current squad (`userSquad`).
 * Weight scales super-linearly (`count^1.35`) so the squad's core nationalities appear first.
 */
export function collectSquadNationalityWeights(
  userSquad: readonly (Player | null)[] | undefined,
): SquadNationalityWeight[] {
  if (!userSquad || userSquad.length === 0) return [];
  const counts = new Map<string, number>();
  for (const p of userSquad) {
    const key = resolveYouthPoolKeyFromPlayer(p);
    if (!key || !POOL_BY_KEY[key]) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([poolKey, count]) => ({
      poolKey,
      count,
      weight: Math.pow(count, 1.35),
    }))
    .sort((a, b) => b.count - a.count || a.poolKey.localeCompare(b.poolKey));
}

function pickWeightedSquadPoolKey(
  weights: readonly SquadNationalityWeight[],
  rng: () => number,
  avoidKey?: string | null,
): string | null {
  if (weights.length === 0) return null;
  const filtered =
    avoidKey && weights.length > 1
      ? weights.filter((w) => w.poolKey !== avoidKey)
      : weights;
  const list = filtered.length > 0 ? filtered : weights;
  const totalWeight = list.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return list[0]?.poolKey ?? null;
  let roll = rng() * totalWeight;
  for (const item of list) {
    roll -= item.weight;
    if (roll <= 0) return item.poolKey;
  }
  return list[list.length - 1]?.poolKey ?? null;
}

function formatNameFromPool(
  pool: YouthNationalityPool,
  firstName: string,
  lastName: string,
): string {
  if (pool.nameOrder === 'korean_compact') return `${lastName}${firstName}`;
  if (pool.nameOrder === 'family_first_space') return `${lastName} ${firstName}`;
  return `${firstName} ${lastName}`;
}

function pickUniqueYouthName(params: {
  leagueId: LeagueId;
  forceDomestic: boolean;
  preferredPoolKey?: string | null;
  avoidPoolKeys?: ReadonlySet<string>;
  blockedNormalizedNames: ReadonlySet<string>;
  rng: () => number;
}): { name: string; nationality: string; code: string; poolKey: string } {
  const {
    leagueId,
    forceDomestic,
    preferredPoolKey,
    avoidPoolKeys,
    blockedNormalizedNames,
    rng,
  } = params;
  const domesticKey = DOMESTIC_POOL_KEY_BY_LEAGUE[leagueId] ?? 'england';
  const intlKeys = INTERNATIONAL_WEIGHTS_BY_LEAGUE[leagueId] ?? INTERNATIONAL_WEIGHTS_BY_LEAGUE.epl;

  let primaryKey: string;
  if (preferredPoolKey && POOL_BY_KEY[preferredPoolKey]) {
    primaryKey = preferredPoolKey;
  } else if (avoidPoolKeys && avoidPoolKeys.size > 0) {
    // Global diversity pick: prioritize international/domestic pools not already used by squad-linked slots
    const diverseIntl = intlKeys.filter((k) => !avoidPoolKeys.has(k));
    const diverseAll = YOUTH_NATIONALITY_POOLS.map((p) => p.key).filter(
      (k) => !avoidPoolKeys.has(k),
    );
    const poolChoices =
      diverseIntl.length > 0
        ? diverseIntl
        : diverseAll.length > 0
          ? diverseAll
          : intlKeys;
    primaryKey =
      poolChoices[Math.floor(rng() * poolChoices.length)] ?? domesticKey;
  } else {
    // Fallback when userSquad is omitted: ~62% domestic, ~38% international (100% domestic if forceDomestic)
    const useDomestic = forceDomestic || rng() < 0.62;
    primaryKey = useDomestic
      ? domesticKey
      : intlKeys[Math.floor(rng() * intlKeys.length)] ?? domesticKey;
  }

  const primaryPool = POOL_BY_KEY[primaryKey] ?? POOL_BY_KEY.england;

  // Fast random sampling on the primary nationality pool first (up to 64 attempts)
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const first = primaryPool.firstNames[Math.floor(rng() * primaryPool.firstNames.length)];
    const last = primaryPool.lastNames[Math.floor(rng() * primaryPool.lastNames.length)];
    const candidate = formatNameFromPool(primaryPool, first, last);
    if (!blockedNormalizedNames.has(normalizeYouthNameKey(candidate))) {
      return {
        name: candidate,
        nationality: primaryPool.nationality,
        code: primaryPool.code,
        poolKey: primaryPool.key,
      };
    }
  }

  // Deterministic exhaustive scan across primary pool, then all other 17 pools
  const orderedPools: YouthNationalityPool[] = [
    primaryPool,
    ...YOUTH_NATIONALITY_POOLS.filter((p) => p.key !== primaryPool.key),
  ];
  for (const pool of orderedPools) {
    const fStart = Math.floor(rng() * pool.firstNames.length);
    const lStart = Math.floor(rng() * pool.lastNames.length);
    for (let fi = 0; fi < pool.firstNames.length; fi += 1) {
      const first = pool.firstNames[(fStart + fi) % pool.firstNames.length];
      for (let li = 0; li < pool.lastNames.length; li += 1) {
        const last = pool.lastNames[(lStart + li) % pool.lastNames.length];
        const candidate = formatNameFromPool(pool, first, last);
        if (!blockedNormalizedNames.has(normalizeYouthNameKey(candidate))) {
          return {
            name: candidate,
            nationality: pool.nationality,
            code: pool.code,
            poolKey: pool.key,
          };
        }
      }
    }
  }

  // Ultimate impossible-case fallback with guaranteed unique suffix
  let idx = 1;
  while (blockedNormalizedNames.has(normalizeYouthNameKey(`아카데미 유망주 ${idx}`))) {
    idx += 1;
  }
  return {
    name: `아카데미 유망주 ${idx}`,
    nationality: primaryPool.nationality,
    code: primaryPool.code,
    poolKey: primaryPool.key,
  };
}

/**
 * Normalizes a Homegrown Youth player (including legacy saves) so every synergy field
 * (`nationality`, `nationalityCode`, `club`, `leagueId`, `playstyles`, `attrs`, homegrown flags)
 * matches real players in `activePlayers.json` 100%.
 */
export function normalizeHomegrownYouthPlayer(
  player: Player,
  context: { userClubName: string; leagueId: LeagueId },
): Player {
  if (!isHomegrownYouthPlayer(player)) return player;

  const trimmedNat = (player.nationality ?? '').trim();
  const upperCode = (player.nationalityCode ?? '').trim().toUpperCase();
  let nextNat = trimmedNat;
  let nextCode = upperCode;

  if (trimmedNat === '잉글랜드' || trimmedNat === 'England' || upperCode === 'GB-ENG' || upperCode === 'ENG') {
    nextNat = '잉글랜드';
    nextCode = 'GB';
  } else if (trimmedNat === '대한민국' || trimmedNat === '한국' || upperCode === 'KOR') {
    nextNat = '한국';
    nextCode = 'KR';
  } else if (CANONICAL_CODE_BY_NAT[trimmedNat]) {
    nextCode = CANONICAL_CODE_BY_NAT[trimmedNat];
  } else if (CANONICAL_NAT_BY_CODE[upperCode]) {
    nextNat = nextNat || CANONICAL_NAT_BY_CODE[upperCode].nationality;
    nextCode = CANONICAL_NAT_BY_CODE[upperCode].code;
  } else if (!nextCode) {
    const fallbackKey = DOMESTIC_POOL_KEY_BY_LEAGUE[context.leagueId] ?? 'england';
    const fallbackPool = POOL_BY_KEY[fallbackKey] ?? POOL_BY_KEY.england;
    nextNat = nextNat || fallbackPool.nationality;
    nextCode = fallbackPool.code;
  }

  const rawClub = (player.club ?? '').trim();
  const isLegacyAcademyClub =
    !rawClub ||
    rawClub === '유스 아카데미' ||
    rawClub === '아카데미' ||
    rawClub.endsWith(' 아카데미');
  const nextClub = isLegacyAcademyClub ? context.userClubName : rawClub;

  const nextLeagueId: LeagueId =
    player.leagueId && player.leagueId !== 'LEGEND'
      ? player.leagueId
      : context.leagueId;

  const validPosStyles = PLAYSTYLES_BY_POS[player.position] ?? PLAYSTYLES_BY_POS.MF;
  const filteredStyles = (player.playstyles ?? []).filter((ps) =>
    validPosStyles.includes(ps),
  );
  const nextPlaystyles: PlaystyleId[] =
    filteredStyles.length > 0 ? filteredStyles : [validPosStyles[0]];

  const sanitizedScoutNote = sanitizeYouthScoutNoteText(
    player.scoutNote,
    nextClub,
    player.age ?? 18,
  );

  const normalized: Player = {
    ...player,
    nationality: nextNat,
    nationalityCode: nextCode,
    club: nextClub,
    leagueId: nextLeagueId,
    playstyles: nextPlaystyles,
    scoutNote: sanitizedScoutNote,
    isYouthAcademy: true,
    isHomegrownYouth: true,
    isLegend: false,
    seasonStartOvr: player.seasonStartOvr ?? player.ovr,
  };

  return normalized.attrs
    ? normalized
    : { ...normalized, attrs: getPlayerAttributes(normalized) };
}

// =============================================================================
// v12.15.0: Hidden-Ceiling Youth Scout Report (20% Illusion + 3-Stage Convergence)
// =============================================================================

export type YouthScoutConfidence = 'low' | 'medium' | 'high';

export interface YouthScoutReport {
  confidence: YouthScoutConfidence;
  confidenceLabel: '신뢰도 낮음' | '신뢰도 보통' | '신뢰도 높음';
  stageLabel: '미검증' | '1군 적응' | '1군 검증 완료';
  seniorMatches: number;
  effectiveBias: number;
  spread: number;
  estimatedMin: number;
  estimatedMax: number;
  estimatedCenter: number;
  isPeakReached: boolean;
  stars: number;
  starsText: string;
  tierLabel: string;
  rangeShortLabel: string;
  badgeText: string;
  comment: string;
}

function stableYouthScoutHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Strips any legacy raw potentialCap numbers from a homegrown youth's `scoutNote`
 * so the hidden ceiling is never leaked through text fields.
 */
export function sanitizeYouthScoutNoteText(
  note: string | undefined,
  clubName: string,
  age: number,
): string {
  if (!note || /잠재력\s*(~|최대)\s*\d+/.test(note)) {
    return `${clubName} 성골 유스 (${age}세 · 아카데미 육성 원석)`;
  }
  return note;
}

/**
 * Rolls an initial scouting estimation bias:
 * - 80% normal evaluation: -1, 0, or +1
 * - 10% overestimation (hype mirage): +4, +5, or +6
 * - 10% underestimation (hidden gem): -4, -5, or -6
 */
export function rollYouthScoutBias(rng: () => number): number {
  const bucket = rng();
  if (bucket < 0.8) {
    return Math.floor(rng() * 3) - 1; // -1, 0, +1
  }
  if (bucket < 0.9) {
    return 4 + Math.floor(rng() * 3); // +4, +5, +6
  }
  return -(4 + Math.floor(rng() * 3)); // -4, -5, -6
}

function resolveDeterministicFallbackScoutBias(playerId: string): number {
  const h1 = stableYouthScoutHash(`${playerId}:youth-scout-bucket`);
  const h2 = stableYouthScoutHash(`${playerId}:youth-scout-step`);
  const bucket = (h1 % 1000) / 1000;
  const step = h2 % 3;
  if (bucket < 0.8) return step - 1; // -1, 0, +1
  if (bucket < 0.9) return 4 + step; // +4, +5, +6
  return -(4 + step); // -4, -5, -6
}

function buildYouthScoutTraitComment(
  player: Pick<Player, 'id' | 'position' | 'ovr' | 'att' | 'mid' | 'def' | 'stamina' | 'mainPositions' | 'secondaryPositions' | 'playstyles' | 'attrs'>,
  confidence: YouthScoutConfidence,
): string {
  const attrs = getPlayerAttributes(player as Player);

  let topKey = 'pas';
  let topLabel = '패스 시야';
  if (player.position === 'GK' && attrs.gk) {
    const gkEntries: [string, number, string][] = [
      ['ref', attrs.gk.ref, '반사신경'],
      ['div', attrs.gk.div, '다이빙 반응'],
      ['kic', attrs.gk.kic, '후방 킥 빌드업'],
      ['pos', attrs.gk.pos, '수비 위치선정'],
    ];
    gkEntries.sort((a, b) => b[1] - a[1]);
    topKey = gkEntries[0][0];
    topLabel = gkEntries[0][2];
  } else {
    const fieldEntries: [string, number, string][] = [
      ['sho', attrs.sho, '문전 결정력(SHO)'],
      ['pas', attrs.pas, '전개 시야(PAS)'],
      ['cro', attrs.cro, '측면 크로스(CRO)'],
      ['dri', attrs.dri, '볼 운반·드리블(DRI)'],
      ['aer', attrs.aer, '공중볼 장악력(AER)'],
      ['def', attrs.def, '대인 수비력(DEF)'],
      ['pac', attrs.pac, '스피드(PAC)'],
      ['phy', attrs.phy, '몸싸움·경합(PHY)'],
    ];
    fieldEntries.sort((a, b) => b[1] - a[1]);
    topKey = fieldEntries[0][0];
    topLabel = fieldEntries[0][2];
  }

  if (confidence === 'high') {
    return `${topLabel} 강점이 1군 무대에서 입증되며 실제 잠재력 윤곽이 뚜렷해졌습니다.`;
  }
  if (confidence === 'medium') {
    return `${topLabel}에서 1군 적응 신호가 포착되고 있으며, 스카우트 평가가 점차 정밀해지는 중입니다.`;
  }
  // Low confidence (academy / unverified)
  if (topKey === 'sho' || topKey === 'dri') {
    return `유스 단계에서 ${topLabel} 감각이 돋보이나 1군 실전 검증이 더 필요합니다.`;
  }
  if (topKey === 'def' || topKey === 'aer') {
    return `수비 상황에서 ${topLabel} 재능이 보이나 1군 템포 적응 여부가 관건입니다.`;
  }
  return `아카데미 기준 ${topLabel} 잠재가 눈에 띄며, 1군 출전 누적 시 진짜 천장이 드러납니다.`;
}

/**
 * Computes the unified UI-facing Youth Scout Report for any homegrown youth player.
 * NEVER exposes raw `potentialCap` directly; applies initial scouting bias (20% illusion)
 * that converges across 3 stages of 1st-team appearances (0~4 / 5~11 / 12+).
 * Fully deterministic for legacy saves missing `player.youthScout` via `player.id` hash.
 */
export function getYouthScoutReport(
  player: Pick<
    Player,
    | 'id'
    | 'position'
    | 'ovr'
    | 'att'
    | 'mid'
    | 'def'
    | 'stamina'
    | 'mainPositions'
    | 'secondaryPositions'
    | 'playstyles'
    | 'potentialCap'
    | 'attrs'
    | 'youthScout'
    | 'awakening'
  >,
  seniorMatchesOverride?: number,
): YouthScoutReport {
  const awkBonus = getPlayerAwakeningOvrBonus(player);
  const nonAwakeningOvr = Math.max(50, player.ovr - awkBonus);
  const baseCap = clamp(
    Math.round(player.potentialCap ?? Math.max(nonAwakeningOvr + 4, 84)),
    nonAwakeningOvr,
    95,
  );
  const trueCap = clamp(baseCap + awkBonus, player.ovr, awkBonus > 0 ? 99 : 95);
  const displayMaxBound = awkBonus > 0 ? 99 : 96;
  const bias =
    typeof player.youthScout?.bias === 'number' && Number.isFinite(player.youthScout.bias)
      ? clamp(Math.round(player.youthScout.bias), -6, 6)
      : resolveDeterministicFallbackScoutBias(player.id);

  const seniorMatches = Math.max(
    0,
    Math.floor(
      seniorMatchesOverride !== undefined
        ? Math.max(seniorMatchesOverride, player.youthScout?.seniorMatchesScouted ?? 0)
        : (player.youthScout?.seniorMatchesScouted ?? 0),
    ),
  );

  let confidence: YouthScoutConfidence;
  let confidenceLabel: YouthScoutReport['confidenceLabel'];
  let stageLabel: YouthScoutReport['stageLabel'];
  let effectiveBias: number;
  let spread: number;

  if (seniorMatches >= 12) {
    confidence = 'high';
    confidenceLabel = '신뢰도 높음';
    stageLabel = '1군 검증 완료';
    effectiveBias = 0;
    spread = 1;
  } else if (seniorMatches >= 5) {
    confidence = 'medium';
    confidenceLabel = '신뢰도 보통';
    stageLabel = '1군 적응';
    effectiveBias = Math.round(bias * 0.5);
    spread = 2;
  } else {
    confidence = 'low';
    confidenceLabel = '신뢰도 낮음';
    stageLabel = '미검증';
    effectiveBias = bias;
    spread = 4;
  }

  const isPeakReached =
    typeof player.potentialCap === 'number' &&
    Number.isFinite(player.potentialCap) &&
    player.ovr >= trueCap;

  const rawCenter = trueCap + effectiveBias;
  const estimatedMin = isPeakReached
    ? player.ovr
    : clamp(Math.max(player.ovr, rawCenter - spread), player.ovr, displayMaxBound);
  const estimatedMax = isPeakReached
    ? player.ovr
    : clamp(
        Math.max(estimatedMin, Math.min(displayMaxBound, rawCenter + spread)),
        estimatedMin,
        displayMaxBound,
      );
  const estimatedCenter = isPeakReached
    ? player.ovr
    : Math.round((estimatedMin + estimatedMax) / 2);

  const tierBasis = isPeakReached ? player.ovr : rawCenter;
  let stars: number;
  let starsText: string;
  let tierLabel: string;
  if (tierBasis >= 92) {
    stars = 5.0;
    starsText = '★★★★★';
    tierLabel = '세대급 천재 원석';
  } else if (tierBasis >= 88) {
    stars = 5.0;
    starsText = '★★★★★';
    tierLabel = '특급 잠재력';
  } else if (tierBasis >= 85) {
    stars = tierBasis >= 87 ? 4.5 : 4.0;
    starsText = '★★★★☆';
    tierLabel = '1군 주전급 기대';
  } else if (tierBasis >= 82) {
    stars = tierBasis >= 84 ? 3.5 : 3.0;
    starsText = '★★★☆☆';
    tierLabel = '로테이션 유망주';
  } else {
    stars = 2.5;
    starsText = '★★☆☆☆';
    tierLabel = '육성형 원석';
  }

  const rangeShortLabel = isPeakReached
    ? '잠재력 정점 도달 추정'
    : `추정 ${estimatedMin}~${estimatedMax}`;
  const badgeText = isPeakReached
    ? '잠재력 정점 도달 추정'
    : `${rangeShortLabel} · ${confidenceLabel}`;

  const baseComment = buildYouthScoutTraitComment(player, confidence);
  const comment = isPeakReached
    ? awkBonus > 0
      ? `각성 한계 돌파(+${awkBonus})를 포함한 잠재력의 정점에 도달한 것으로 보입니다.`
      : '현재 기량이 잠재력의 정점에 도달한 것으로 보입니다.'
    : awkBonus > 0
      ? `각성(+${awkBonus})으로 원래 잠재력 한계를 돌파했으며, ${baseComment}`
      : baseComment;

  return {
    confidence,
    confidenceLabel,
    stageLabel,
    seniorMatches,
    effectiveBias,
    spread,
    estimatedMin,
    estimatedMax,
    estimatedCenter,
    isPeakReached,
    stars,
    starsText,
    tierLabel,
    rangeShortLabel,
    badgeText,
    comment,
  };
}

/**
 * Resets per-season transient youth growth indicators when launching a brand-new dynasty season
 * so prior-season / offseason growth deltas NEVER bleed into the new season's MidSeasonReviewModal.
 */
export function resetYouthPlayerForNewSeason(player: Player): Player {
  if (!isHomegrownYouthPlayer(player)) return player;
  const next: Player = {
    ...player,
    seasonStartOvr: player.ovr,
    youthInSeasonOvrGain: 0,
  };
  delete next.academyLastGrowthDelta;
  delete next.academyBreakthroughTag;
  return next;
}

/**
 * Normalizes a potentially legacy `AcademyGrowthEvent` so `season`, `seasonNumber`, `phase`,
 * and `round` are always present and legacy offseason events (previously stamped with `targetSeasonNumber`)
 * are properly attributed to the just-finished season (`targetSeasonNumber - 1`).
 */
export function normalizeAcademyGrowthEvent(
  raw: AcademyGrowthEvent,
): AcademyGrowthEvent {
  const phase: YouthGrowthPhase =
    raw.phase ?? (raw.checkpoint === 'offseason' ? 'offseason' : 'first_half');
  let season =
    typeof raw.season === 'number' && Number.isFinite(raw.season)
      ? raw.season
      : typeof raw.seasonNumber === 'number' && Number.isFinite(raw.seasonNumber)
        ? raw.seasonNumber
        : 1;

  // Legacy migration: pre-v12.6.2 offseason events had `season === undefined` and `seasonNumber = targetSeasonNumber` (2 or 3)
  if (raw.season === undefined && phase === 'offseason' && season >= 2) {
    season = season - 1;
  }

  return {
    ...raw,
    season,
    seasonNumber: season,
    phase,
    checkpoint: phase === 'offseason' ? 'offseason' : 'midseason',
    round: typeof raw.round === 'number' && Number.isFinite(raw.round) ? raw.round : 0,
  };
}

/**
 * Normalizes a potentially legacy `YouthMatchGrowthEvent` so `season`, `phase`, and `round` are guaranteed.
 */
export function normalizeYouthMatchGrowthEvent(
  raw: YouthMatchGrowthEvent,
  fallbackSeason = 1,
  midSeasonRound = 19,
): YouthMatchGrowthEvent {
  const season =
    typeof raw.season === 'number' && Number.isFinite(raw.season)
      ? raw.season
      : fallbackSeason;
  const round =
    typeof raw.round === 'number' && Number.isFinite(raw.round) ? raw.round : 1;
  const phase: YouthGrowthPhase =
    raw.phase ??
    ((raw.competition === 'league' || raw.competition === 'cup') && round <= midSeasonRound
      ? 'first_half'
      : 'second_half');
  return {
    ...raw,
    season,
    phase,
    round,
  };
}

/** Strict first-half filter for `MidSeasonReviewModal` (`season === currentSeason && phase === 'first_half'`). */
export function filterFirstHalfAcademyEvents(
  events: readonly AcademyGrowthEvent[] | undefined,
  currentSeason: number,
): AcademyGrowthEvent[] {
  return (events ?? [])
    .map(normalizeAcademyGrowthEvent)
    .filter((e) => e.season === currentSeason && e.phase === 'first_half');
}

/** Strict in-season filter for `SeasonSummary` & `AcademyPanel` (`season === currentSeason && (first_half | second_half)`). */
export function filterInSeasonAcademyEvents(
  events: readonly AcademyGrowthEvent[] | undefined,
  currentSeason: number,
): AcademyGrowthEvent[] {
  return (events ?? [])
    .map(normalizeAcademyGrowthEvent)
    .filter(
      (e) =>
        e.season === currentSeason &&
        (e.phase === 'first_half' || e.phase === 'second_half'),
    );
}

/** Strict offseason filter for `OffseasonWizard` (`season === finishedSeason && phase === 'offseason'`). */
export function filterOffseasonAcademyEvents(
  events: readonly AcademyGrowthEvent[] | undefined,
  finishedSeason: number,
): AcademyGrowthEvent[] {
  return (events ?? [])
    .map(normalizeAcademyGrowthEvent)
    .filter((e) => e.season === finishedSeason && e.phase === 'offseason');
}

/** Strict first-half filter for 1st-team youth match-exp growth events (`season === currentSeason && phase === 'first_half'`). */
export function filterFirstHalfYouthMatchEvents(
  events: readonly YouthMatchGrowthEvent[] | undefined,
  currentSeason: number,
  midSeasonRound = 19,
): YouthMatchGrowthEvent[] {
  return (events ?? [])
    .map((e) => normalizeYouthMatchGrowthEvent(e, currentSeason, midSeasonRound))
    .filter((e) => e.season === currentSeason && e.phase === 'first_half');
}

/** Strict in-season filter for 1st-team youth match-exp growth events (`season === currentSeason && (first_half | second_half)`). */
export function filterInSeasonYouthMatchEvents(
  events: readonly YouthMatchGrowthEvent[] | undefined,
  currentSeason: number,
  midSeasonRound = 19,
): YouthMatchGrowthEvent[] {
  return (events ?? [])
    .map((e) => normalizeYouthMatchGrowthEvent(e, currentSeason, midSeasonRound))
    .filter(
      (e) =>
        e.season === currentSeason &&
        (e.phase === 'first_half' || e.phase === 'second_half'),
    );
}

const SUBPOS_BY_POS: Record<Position, SubPosition[]> = {
  GK: ['GK'],
  DF: ['CB', 'CB', 'LB', 'RB', 'LWB', 'RWB'],
  MF: ['CM', 'CDM', 'CAM', 'LM', 'RM'],
  FW: ['ST', 'LW', 'RW'],
};

/** Natural football-realistic secondary position pools per primary sub-position */
const NATURAL_SECONDARY_POOLS: Record<SubPosition, readonly SubPosition[]> = {
  GK: [],
  ST: ['LW', 'RW', 'CAM'],
  LW: ['ST', 'RW', 'LM', 'CAM'],
  RW: ['LW', 'ST', 'RM', 'CAM'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CDM: ['CM', 'CB'],
  LM: ['LW', 'CM', 'LWB'],
  RM: ['RW', 'CM', 'RWB'],
  CB: ['RB', 'LB', 'CDM'],
  LB: ['RB', 'LWB', 'CB'],
  RB: ['LB', 'RWB', 'CB'],
  LWB: ['LB', 'LM', 'RWB'],
  RWB: ['RB', 'RM', 'LWB'],
};

const PLAYSTYLES_BY_POS: Record<Position, PlaystyleId[]> = {
  GK: ['shot_stopper', 'sweeper_keeper'],
  DF: ['ball_playing_cb', 'stopper_cb', 'attacking_wingback'],
  MF: ['box_to_box', 'deep_playmaker', 'playmaker_10', 'ball_winner'],
  FW: ['complete_forward', 'line_breaker', 'poacher', 'inverted_winger', 'classic_winger'],
};

const INITIAL_SCOUT_LINES: Record<Position, readonly string[]> = {
  FW: [
    'U-19 리그 최전방 주전 · 침투 타이밍과 슈팅 감각이 예리함',
    '아카데미 공격의 핵심 · 1대1 돌파와 마무리 집중력이 돋보임',
    '유스 팀 득점원 · 1군 스태프가 꾸준히 관찰 중인 공격 원석',
  ],
  MF: [
    '유스 중원 사령관 · 탈압박과 전진 패스 시야가 뛰어남',
    '아카데미 활동량 1위 · 공수 연결과 템포 조율 능력이 안정적',
    'U-19 미드필더 핵심 · 좁은 공간에서의 볼 키핑이 돋보임',
  ],
  DF: [
    '아카데미 수비 리더 · 침착한 위치선정과 대인 방어가 강점',
    'U-19 수비 라인 핵심 · 공중볼 경합과 빌드업 모두 준수함',
    '유스 최후방 보루 · 빠른 커버 속도와 태클 정확도가 우수함',
  ],
  GK: [
    '아카데미 주전 수문장 · 반사신경과 1대1 각도 차단이 돋보임',
    'U-19 골키퍼 원석 · 안정적인 캐칭과 후방 롱킥이 장점',
  ],
};

function getMatchingPlaystylesForPosition(
  position: Position,
  managerTraitId: ManagerTraitId | null | undefined,
): PlaystyleId[] {
  if (!managerTraitId) return [];
  const trait = MANAGER_TRAITS[managerTraitId];
  if (!trait || trait.synergyPlaystyles.length === 0) return [];
  const posStyles = PLAYSTYLES_BY_POS[position];
  return posStyles.filter((ps) => trait.synergyPlaystyles.includes(ps));
}

function canPositionMatchManagerTrait(
  position: Position,
  managerTraitId: ManagerTraitId | null | undefined,
): boolean {
  if (!managerTraitId) return false;
  if (managerTraitId === 'total_football') return position !== 'GK';
  if (managerTraitId === 'super_sub') return true;
  if (managerTraitId === 'galactico_manager') return false;
  return getMatchingPlaystylesForPosition(position, managerTraitId).length > 0;
}

/**
 * v12.84.0: 감점 0 '두 번째 주포지션' 후보 (중복 = 가중치).
 * RM/LM · RWB/LWB 같은 좁은 자리만 단독으로 갖는 유스가 나오지 않도록,
 * 포메이션에서 자주 쓰는 인접 자리(RW · CM · RB 등)를 우선 짝지운다.
 */
const NATURAL_MAIN_PARTNERS: Record<SubPosition, readonly SubPosition[]> = {
  GK: [],
  ST: ['LW', 'RW', 'CAM'],
  LW: ['LM', 'RW', 'ST'],
  RW: ['RM', 'LW', 'ST'],
  CAM: ['CM', 'CM', 'ST'],
  CM: ['CDM', 'CAM'],
  CDM: ['CM', 'CM', 'CB'],
  LM: ['LW', 'LW', 'CM', 'LWB'],
  RM: ['RW', 'RW', 'CM', 'RWB'],
  CB: ['CDM', 'RB', 'LB'],
  LB: ['LWB', 'LWB', 'CB'],
  RB: ['RWB', 'RWB', 'CB'],
  LWB: ['LB', 'LB', 'LM'],
  RWB: ['RB', 'RB', 'RM'],
};

const WIDE_SUB_POSITIONS: ReadonlySet<SubPosition> = new Set<SubPosition>([
  'LB',
  'RB',
  'LWB',
  'RWB',
  'LM',
  'RM',
  'LW',
  'RW',
]);

function resolveDualMainProb(mainSub: SubPosition): number {
  if (mainSub === 'GK') return 0;
  if (WIDE_SUB_POSITIONS.has(mainSub)) return ACADEMY_WIDE_DUAL_MAIN_PROB;
  if (mainSub === 'CDM' || mainSub === 'CM' || mainSub === 'CAM') {
    return ACADEMY_CENTRAL_MF_DUAL_MAIN_PROB;
  }
  return ACADEMY_SPINE_DUAL_MAIN_PROB;
}

/** v12.84.0: 주포지션 목록 (첫 칸 = 대표 포지션, 두 번째 칸 = 감점 없는 인접 주포지션) */
function pickNaturalMainPositions(mainSub: SubPosition, rng: () => number): SubPosition[] {
  const partners = NATURAL_MAIN_PARTNERS[mainSub] ?? [];
  if (partners.length === 0) return [mainSub];
  if (rng() >= resolveDualMainProb(mainSub)) return [mainSub];
  const partner = partners[Math.floor(rng() * partners.length)];
  return partner && partner !== mainSub ? [mainSub, partner] : [mainSub];
}

function pickNaturalSecondaryPositions(params: {
  mainSub: SubPosition;
  mainSubs?: readonly SubPosition[];
  forceMultiPos: boolean;
  requireTwoSecondaries: boolean;
  rng: () => number;
}): SubPosition[] {
  const { mainSub, mainSubs = [mainSub], forceMultiPos, requireTwoSecondaries, rng } = params;
  const pool = (NATURAL_SECONDARY_POOLS[mainSub] ?? []).filter((sp) => !mainSubs.includes(sp));
  if (pool.length === 0) return [];

  const grantMulti = requireTwoSecondaries || forceMultiPos || rng() < ACADEMY_MULTI_POS_PROB;
  if (!grantMulti) return [];

  const desiredCount = requireTwoSecondaries
    ? Math.min(2, pool.length)
    : pool.length >= 2 && rng() < 0.55
      ? 2
      : 1;

  // Pick distinct natural secondary positions deterministically with rng
  const candidates = [...pool];
  const chosen: SubPosition[] = [];
  while (chosen.length < desiredCount && candidates.length > 0) {
    const idx = Math.floor(rng() * candidates.length);
    const [picked] = candidates.splice(idx, 1);
    if (picked && !mainSubs.includes(picked) && !chosen.includes(picked)) {
      chosen.push(picked);
    }
  }
  return chosen;
}

function buildMidseasonReportLine(
  pos: Position,
  ovrDelta: number,
  isBreakthrough: boolean,
  rng: () => number,
): string {
  if (isBreakthrough) {
    if (pos === 'FW') {
      const goals = 8 + Math.floor(rng() * 5);
      return `유스 리그 11경기 ${goals}골 폭주 · 초신성 급부상, 1군 콜업 임박`;
    }
    if (pos === 'MF') {
      const assists = 6 + Math.floor(rng() * 4);
      return `유스 리그 12경기 4골 ${assists}도움 지배 · 1군 즉시 투입 유혹`;
    }
    if (pos === 'DF') {
      return '유스 리그 10경기 철벽 무실점 행진 · 1군 수비진 긴급 추천';
    }
    return '유스 리그 11경기 7클린시트 신들린 선방 · 초신성 급부상';
  }
  if (ovrDelta >= 1) {
    if (pos === 'FW') return '전반기 유스 리그 꾸준한 득점포 · 마무리 감각 한 단계 상승';
    if (pos === 'MF') return '전반기 유스 중원 풀타임 소화 · 패스 정확도와 시야 향상';
    if (pos === 'DF') return '전반기 유스 수비 안정감 상승 · 대인 마크 완성도 향상';
    return '전반기 유스 경기 선방률 개선 · 반사신경 꾸준히 성장 중';
  }
  return '아카데미 자체 훈련과 유스 리그 소화 · 기본기 다지는 중';
}

function buildOffseasonReportLine(
  pos: Position,
  ovrDelta: number,
  isBreakthrough: boolean,
): string {
  if (isBreakthrough) {
    if (pos === 'FW') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 리그 득점왕 등극, 당장 1군 주전 도전`;
    }
    if (pos === 'MF') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 무대 MVP 석권, 1군 콜업 최우선`;
    }
    if (pos === 'DF') {
      return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · U-19 최고 수비수 선정, 1군 즉시 전력감`;
    }
    return `아카데미 역대급 잠재력 폭발(+${ovrDelta}) · 유스 골든글러브 수상, 1군 콜업 임박`;
  }
  if (ovrDelta >= 2) {
    return `유스 리그 풀시즌 완주(+${ovrDelta}) · 피지컬과 경기 운영 능력 뚜렷한 성장`;
  }
  return `아카데미 정규 시즌 마무리(+${ovrDelta}) · 차근차근 1군 승격 준비 중`;
}

export type YouthProspectArchetype = 'standard' | 'promising' | 'crown';

function rollCrownPotentialCap(rng: () => number): number {
  const r = rng();
  if (r < 0.32) return 88; // 32.0%
  if (r < 0.58) return 89; // 26.0%
  if (r < 0.76) return 90; // 18.0%
  if (r < 0.86) return 91; // 10.0%
  if (r < 0.92) return 92; // 6.0% (월드클래스급 초신성)
  if (r < 0.96) return 93; // 4.0% (발롱도르급 천재)
  if (r < 0.985) return 94; // 2.5% (역대급 세대 천재)
  return 95; // 1.5% (야말급 전설의 세대 천재)
}

function rollNonCrownArchetype(rng: () => number): 'standard' | 'promising' {
  return rng() < ACADEMY_STANDARD_NON_CROWN_SHARE ? 'standard' : 'promising';
}

/**
 * Generates a single Homegrown Youth Academy prospect (17~19yo, OVR 74~80).
 * - `standard` (60% of non-crown): OVR 74~77, true potentialCap 80~84
 * - `promising` (40% of non-crown): OVR 76~78, true potentialCap 85~87
 * - `crown` (rare): OVR 77~80, true potentialCap 88~95 weighted
 *   (88:32%, 89:26%, 90:18%, 91:10%, 92:6%, 93:4%, 94:2.5%, 95:1.5%)
 * Also stamps a persistent `youthScout` profile (20% scouting illusion) while keeping raw `potentialCap` out of `scoutNote`.
 */
export function generateHomegrownYouthPlayer(params: {
  leagueId: LeagueId;
  userClubName: string;
  position: Position;
  seasonNumber: number;
  slotIndex: number;
  prospectArchetype?: YouthProspectArchetype;
  managerTraitId?: ManagerTraitId | null;
  forceManagerFit?: boolean;
  forceMultiPos?: boolean;
  forceDomesticNationality?: boolean;
  preferredPoolKey?: string | null;
  avoidPoolKeys?: ReadonlySet<string>;
  excludeIds?: ReadonlySet<string>;
  existingNames?: ReadonlySet<string>;
  usedYouthNames?: readonly string[];
  rng?: () => number;
}): Player {
  const {
    leagueId,
    userClubName,
    position,
    seasonNumber,
    slotIndex,
    prospectArchetype = 'standard',
    managerTraitId = null,
    forceManagerFit = false,
    forceMultiPos = false,
    forceDomesticNationality = false,
    preferredPoolKey = null,
    avoidPoolKeys,
    excludeIds,
    existingNames,
    usedYouthNames,
    rng = Math.random,
  } = params;

  const blockedNormalized = new Set<string>(getRealPlayerNormalizedNameSet());
  if (existingNames) {
    for (const n of existingNames) blockedNormalized.add(normalizeYouthNameKey(n));
  }
  if (usedYouthNames) {
    for (const n of usedYouthNames) blockedNormalized.add(normalizeYouthNameKey(n));
  }

  const pickedIdentity = pickUniqueYouthName({
    leagueId,
    forceDomestic: forceDomesticNationality,
    preferredPoolKey,
    avoidPoolKeys,
    blockedNormalizedNames: blockedNormalized,
    rng,
  });

  const age =
    ACADEMY_MIN_OPENING_AGE +
    Math.floor(rng() * (ACADEMY_MAX_OPENING_AGE - ACADEMY_MIN_OPENING_AGE + 1)); // 17..19

  let ovr: number;
  let potentialCap: number;
  if (prospectArchetype === 'crown') {
    ovr =
      ACADEMY_CROWN_MIN_OVR +
      Math.floor(rng() * (ACADEMY_CROWN_MAX_OVR - ACADEMY_CROWN_MIN_OVR + 1)); // 77..80
    potentialCap = rollCrownPotentialCap(rng); // 88..91 weighted
  } else if (prospectArchetype === 'promising') {
    ovr =
      ACADEMY_PROMISING_MIN_OVR +
      Math.floor(rng() * (ACADEMY_PROMISING_MAX_OVR - ACADEMY_PROMISING_MIN_OVR + 1)); // 76..78
    potentialCap = clamp(
      ovr + 8 + Math.floor(rng() * 4),
      ACADEMY_PROMISING_MIN_POTENTIAL,
      ACADEMY_PROMISING_MAX_POTENTIAL,
    ); // 85..87
  } else {
    ovr =
      ACADEMY_STANDARD_MIN_OVR +
      Math.floor(rng() * (ACADEMY_STANDARD_MAX_OVR - ACADEMY_STANDARD_MIN_OVR + 1)); // 74..77
    potentialCap = clamp(
      ovr + 5 + Math.floor(rng() * 5),
      ACADEMY_STANDARD_MIN_POTENTIAL,
      ACADEMY_STANDARD_MAX_POTENTIAL,
    ); // 80..84
  }

  const canFitManager = canPositionMatchManagerTrait(position, managerTraitId);
  const wantManagerFit =
    canFitManager && (forceManagerFit || rng() < ACADEMY_MANAGER_FIT_PROB);

  const subChoices = SUBPOS_BY_POS[position];
  const mainSub = subChoices[Math.floor(rng() * subChoices.length)];
  const mainSubs = pickNaturalMainPositions(mainSub, rng);
  const secondary = pickNaturalSecondaryPositions({
    mainSub,
    mainSubs,
    forceMultiPos,
    requireTwoSecondaries:
      wantManagerFit && managerTraitId === 'total_football' && position !== 'GK',
    rng,
  });

  const posStyles = PLAYSTYLES_BY_POS[position];
  const matchingStyles = getMatchingPlaystylesForPosition(position, managerTraitId);
  const subAwareStyles: PlaystyleId[] =
    position === 'DF'
      ? mainSub === 'CB'
        ? ['ball_playing_cb', 'stopper_cb']
        : ['attacking_wingback', 'ball_playing_cb']
      : position === 'FW'
        ? mainSub === 'ST'
          ? ['complete_forward', 'line_breaker', 'poacher']
          : ['inverted_winger', 'classic_winger', 'line_breaker']
        : posStyles;

  let primaryStyle: PlaystyleId;
  if (wantManagerFit && matchingStyles.length > 0) {
    const subMatched = matchingStyles.filter((s) => subAwareStyles.includes(s));
    const stylePool = subMatched.length > 0 ? subMatched : matchingStyles;
    primaryStyle = stylePool[Math.floor(rng() * stylePool.length)];
  } else {
    primaryStyle = subAwareStyles[Math.floor(rng() * subAwareStyles.length)];
  }

  let stamina = clamp(
    Math.round(76 + (ovr - ACADEMY_MIN_OPENING_OVR) + Math.floor(rng() * 10)),
    76,
    90,
  );
  if (wantManagerFit && managerTraitId === 'super_sub' && matchingStyles.length === 0) {
    stamina = clamp(86 + Math.floor(rng() * 4), 86, 90);
  }

  let id = `hg-youth-s${seasonNumber}-${slotIndex}-${Math.floor(rng() * 1e6)}`;
  let salt = 0;
  while (excludeIds?.has(id)) {
    salt += 1;
    id = `hg-youth-s${seasonNumber}-${slotIndex}-${Math.floor(rng() * 1e6)}-${salt}`;
  }

  const lines = INITIAL_SCOUT_LINES[position];
  const reportLine = lines[Math.floor(rng() * lines.length)];

  const att =
    position === 'FW'
      ? clamp(Math.round(ovr + 2), 40, 94)
      : position === 'MF'
        ? clamp(Math.round(ovr - 2), 40, 94)
        : position === 'DF'
          ? clamp(Math.round(ovr - 13), 46, 86)
          : 32;
  const mid =
    position === 'MF'
      ? clamp(Math.round(ovr + 2), 40, 94)
      : position === 'GK'
        ? clamp(Math.round(ovr - 21), 50, 72)
        : clamp(Math.round(ovr - 3), 40, 94);
  const def =
    position === 'DF' || position === 'GK'
      ? clamp(Math.round(ovr + 2), 40, 94)
      : position === 'MF'
        ? clamp(Math.round(ovr - 3), 40, 94)
        : clamp(Math.round(ovr - 20), 42, 80);

  const scoutBias = rollYouthScoutBias(rng);

  const base: Player = {
    id,
    name: pickedIdentity.name,
    position,
    mainPositions: mainSubs,
    secondaryPositions: secondary,
    ovr,
    age,
    potentialCap,
    isYouthAcademy: true,
    isHomegrownYouth: true,
    academyInitialOvr: ovr,
    seasonStartOvr: ovr,
    academyJoinedSeason: seasonNumber,
    academyReportLine: reportLine,
    youthMatchExp: 0,
    youthInSeasonOvrGain: 0,
    nationality: pickedIdentity.nationality,
    nationalityCode: pickedIdentity.code,
    leagueId,
    club: userClubName,
    att,
    mid,
    def,
    stamina,
    playstyles: [primaryStyle],
    scoutNote: `${userClubName} 성골 유스 (${age}세 · 아카데미 육성 원석)`,
    isLegend: false,
    isGenerated: true,
    // v12.40.0: 드문 '축구 도사' 잠재 (ID 해시 기반 — 기존 난수 순서를 건드리지 않음)
    ...(isYouthIqProdigyRoll(id, potentialCap) ? { youthIqProdigy: true } : {}),
  };

  const withAttrs: Player = {
    ...base,
    attrs: getPlayerAttributes(base),
  };

  const initialScoutNote = buildYouthScoutTraitComment(withAttrs, 'low');

  return {
    ...withAttrs,
    youthScout: {
      bias: scoutBias,
      note: initialScoutNote,
      seniorMatchesScouted: 0,
    },
  };
}

/**
 * Generates the initial 3 Homegrown Youth Academy players for Season opening.
 * Guarantees:
 * - Balanced FW / MF / DF position diversity (zero duplicate position lines; v12.84.0: the DF slot is a GK ~22%)
 * - Realistic potential distribution: 30% chance of 1 crown (88~91) prospect in the class (hard-capped at 1, NEVER 2+);
 *   all non-crown slots roll `standard` (60%, OVR 74~77, pot 80~84) or `promising` (40%, OVR 76~78, pot 85~87).
 * - At least 2 natural multi-position prospects
 * - When `userSquad` is provided: 1~2 of 3 prospects share nationalities already held in `userSquad`
 *   (majority nationality weighted first) while the remaining 1 preserves global diversity;
 *   when `userSquad` is omitted, guarantees at least 1 domestic-nationality prospect.
 * - Zero duplicate names against real players & `usedYouthNames`
 * - At least 1~2 prospects matching the active manager's philosophy (when matchable)
 */
export function generateOpeningAcademyYouth(params: {
  leagueId: LeagueId;
  userClubName: string;
  seasonNumber?: number;
  managerTraitId?: ManagerTraitId | null;
  userSquad?: readonly (Player | null)[];
  excludeIds?: ReadonlySet<string>;
  existingNames?: ReadonlySet<string>;
  usedYouthNames?: readonly string[];
  rng?: () => number;
}): Player[] {
  const {
    leagueId,
    userClubName,
    seasonNumber = 1,
    managerTraitId = null,
    userSquad,
    excludeIds,
    existingNames,
    usedYouthNames,
    rng = Math.random,
  } = params;

  // v12.84.0: 수비 슬롯이 가끔 골키퍼 유망주로 나온다 (FW · MF 1명씩은 항상 보장)
  const positions: Position[] = ['FW', 'MF', rng() < ACADEMY_OPENING_GK_PROB ? 'GK' : 'DF'];
  // Shuffle order while guaranteeing 1 FW, 1 MF, 1 DF (or GK)
  for (let i = positions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = positions[i];
    positions[i] = positions[j];
    positions[j] = tmp;
  }

  // v12.15.0: 30% chance across the 3-man class for at most 1 crown (88~91) prospect (0% for 2+)
  const hasCrownInClass = rng() < ACADEMY_OPENING_CROWN_CLASS_PROB;
  const crownIdx = hasCrownInClass ? Math.floor(rng() * ACADEMY_MAX_SLOTS) : -1;

  // Guarantee at least 2 of 3 opening youth have natural multi-positions
  const multiIndices = new Set<number>([0, 1, 2]);
  const rolledNonForcedIdx = Math.floor(rng() * ACADEMY_MAX_SLOTS);
  // GK는 멀티 포지션이 없으므로 GK 슬롯을 '비강제' 칸으로 둔다 (나머지 2명은 멀티 포지션 보장 유지)
  const gkSlotIdx = positions.indexOf('GK');
  const nonForcedMultiIdx = gkSlotIdx >= 0 ? gkSlotIdx : rolledNonForcedIdx;
  multiIndices.delete(nonForcedMultiIdx);

  // Nationality assignment: squad-linked (1~2 of 3 majority-weighted + 1 global diversity) when userSquad supplied
  const squadNatWeights = collectSquadNationalityWeights(userSquad);
  const slotPreferredPool: (string | null)[] = [null, null, null];
  const diverseSlotIndices = new Set<number>();
  const pickedSquadPoolKeys = new Set<string>();
  let forcedDomesticIdx = -1;

  if (squadNatWeights.length > 0) {
    const slotOrder = [0, 1, 2];
    for (let i = slotOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [slotOrder[i], slotOrder[j]] = [slotOrder[j], slotOrder[i]];
    }
    const squadLinkedCount =
      squadNatWeights.length >= 2
        ? rng() < 0.78
          ? 2
          : 1
        : rng() < 0.55
          ? 2
          : 1;
    const firstPool =
      rng() < 0.65
        ? squadNatWeights[0].poolKey
        : pickWeightedSquadPoolKey(squadNatWeights, rng);
    slotPreferredPool[slotOrder[0]] = firstPool;
    if (firstPool) pickedSquadPoolKeys.add(firstPool);

    if (squadLinkedCount >= 2) {
      const secondPool = pickWeightedSquadPoolKey(
        squadNatWeights,
        rng,
        squadNatWeights.length >= 2 && rng() < 0.5 ? firstPool : null,
      );
      slotPreferredPool[slotOrder[1]] = secondPool;
      if (secondPool) pickedSquadPoolKeys.add(secondPool);
      diverseSlotIndices.add(slotOrder[2]);
    } else {
      diverseSlotIndices.add(slotOrder[1]);
      diverseSlotIndices.add(slotOrder[2]);
    }
  } else {
    // Fallback when userSquad is omitted: guarantee at least 1 domestic-nationality youth
    forcedDomesticIdx = Math.floor(rng() * ACADEMY_MAX_SLOTS);
  }

  // Guarantee at least 1~2 opening youth match the active manager's philosophy (when matchable)
  const matchableIndices = positions
    .map((pos, idx) => ({ pos, idx }))
    .filter(({ pos }) => canPositionMatchManagerTrait(pos, managerTraitId))
    .map(({ idx }) => idx);
  const forcedFitIndices = new Set<number>();
  if (matchableIndices.length > 0) {
    const shuffledMatchable = [...matchableIndices];
    for (let i = shuffledMatchable.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [shuffledMatchable[i], shuffledMatchable[j]] = [
        shuffledMatchable[j],
        shuffledMatchable[i],
      ];
    }
    const minGuaranteedFit = Math.min(2, shuffledMatchable.length);
    for (let k = 0; k < minGuaranteedFit; k += 1) {
      forcedFitIndices.add(shuffledMatchable[k]);
    }
  }

  const usedIds = new Set<string>(excludeIds ?? []);
  const usedNames = new Set<string>();
  if (existingNames) {
    for (const n of existingNames) usedNames.add(normalizeYouthNameKey(n));
  }
  if (usedYouthNames) {
    for (const n of usedYouthNames) usedNames.add(normalizeYouthNameKey(n));
  }
  const created: Player[] = [];

  for (let i = 0; i < ACADEMY_MAX_SLOTS; i += 1) {
    const slotArchetype: YouthProspectArchetype =
      i === crownIdx ? 'crown' : rollNonCrownArchetype(rng);
    const p = generateHomegrownYouthPlayer({
      leagueId,
      userClubName,
      position: positions[i],
      seasonNumber,
      slotIndex: i,
      prospectArchetype: slotArchetype,
      managerTraitId,
      forceManagerFit: forcedFitIndices.has(i),
      forceMultiPos: multiIndices.has(i),
      forceDomesticNationality: i === forcedDomesticIdx,
      preferredPoolKey: slotPreferredPool[i],
      avoidPoolKeys: diverseSlotIndices.has(i) ? pickedSquadPoolKeys : undefined,
      excludeIds: usedIds,
      existingNames: usedNames,
      rng,
    });
    usedIds.add(p.id);
    usedNames.add(normalizeYouthNameKey(p.name));
    created.push(p);
  }

  return created;
}

/**
 * Refills empty academy slots up to 3 prospects while preserving all existing remaining youth.
 * - If any kept youth already has `potentialCap >= 88`, new recruits have 0% crown chance.
 * - Otherwise each empty slot independently rolls 12% for `crown`, hard-capped at max 1 crown total.
 * - All other slots roll `standard` (60%) / `promising` (40%).
 */
export function refillAcademyYouthToThree(params: {
  existingYouth: readonly Player[];
  leagueId: LeagueId;
  userClubName: string;
  seasonNumber: number;
  managerTraitId?: ManagerTraitId | null;
  userSquad?: readonly (Player | null)[];
  excludeIds?: ReadonlySet<string>;
  existingNames?: ReadonlySet<string>;
  usedYouthNames?: readonly string[];
  rng?: () => number;
}): { academyYouth: Player[]; newRecruits: Player[] } {
  const {
    existingYouth,
    leagueId,
    userClubName,
    seasonNumber,
    managerTraitId = null,
    userSquad,
    excludeIds,
    existingNames,
    usedYouthNames,
    rng = Math.random,
  } = params;

  const kept = existingYouth.slice(0, ACADEMY_MAX_SLOTS);
  const needed = Math.max(0, ACADEMY_MAX_SLOTS - kept.length);
  if (needed === 0) {
    return { academyYouth: [...kept], newRecruits: [] };
  }

  const usedIds = new Set<string>(excludeIds ?? []);
  const usedNames = new Set<string>();
  if (existingNames) {
    for (const n of existingNames) usedNames.add(normalizeYouthNameKey(n));
  }
  if (usedYouthNames) {
    for (const n of usedYouthNames) usedNames.add(normalizeYouthNameKey(n));
  }
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of kept) {
    usedIds.add(p.id);
    usedNames.add(normalizeYouthNameKey(p.name));
    posCounts[p.position] += 1;
  }

  // v12.15.0: If kept academy already has an 88+ ceiling prospect, 0% crown for refills.
  // Otherwise each empty slot gets 12% chance, hard-capped at 1 crown across the batch.
  let hasCrownInAcademy = kept.some(
    (p) => (p.potentialCap ?? 0) >= ACADEMY_CROWN_MIN_POTENTIAL,
  );

  const squadNatWeights = collectSquadNationalityWeights(userSquad);
  const squadPoolSet = new Set(squadNatWeights.map((w) => w.poolKey));
  const keptHasSquadNat = kept.some((p) => {
    const k = resolveYouthPoolKeyFromPlayer(p);
    return Boolean(k && squadPoolSet.has(k));
  });
  const recruitPreferredPool: (string | null)[] = Array(needed).fill(null);
  const recruitDiverseSet = new Set<number>();
  const pickedSquadPools = new Set<string>();

  if (squadNatWeights.length > 0) {
    if (needed === 3) {
      const order = [0, 1, 2];
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      const count = squadNatWeights.length >= 2 ? (rng() < 0.78 ? 2 : 1) : rng() < 0.55 ? 2 : 1;
      const first =
        rng() < 0.65
          ? squadNatWeights[0].poolKey
          : pickWeightedSquadPoolKey(squadNatWeights, rng);
      recruitPreferredPool[order[0]] = first;
      if (first) pickedSquadPools.add(first);
      if (count >= 2) {
        const second = pickWeightedSquadPoolKey(
          squadNatWeights,
          rng,
          squadNatWeights.length >= 2 && rng() < 0.5 ? first : null,
        );
        recruitPreferredPool[order[1]] = second;
        if (second) pickedSquadPools.add(second);
        recruitDiverseSet.add(order[2]);
      } else {
        recruitDiverseSet.add(order[1]);
        recruitDiverseSet.add(order[2]);
      }
    } else if (needed === 2) {
      const squadIdx = Math.floor(rng() * 2);
      const otherIdx = squadIdx === 0 ? 1 : 0;
      const first = pickWeightedSquadPoolKey(squadNatWeights, rng);
      recruitPreferredPool[squadIdx] = first;
      if (first) pickedSquadPools.add(first);
      recruitDiverseSet.add(otherIdx);
    } else if (needed === 1 && (!keptHasSquadNat || rng() < 0.7)) {
      const first = pickWeightedSquadPoolKey(squadNatWeights, rng);
      recruitPreferredPool[0] = first;
      if (first) pickedSquadPools.add(first);
    }
  }

  const coreLines: Position[] = ['FW', 'MF', 'DF'];
  const newRecruits: Player[] = [];

  for (let i = 0; i < needed; i += 1) {
    const missing = coreLines.filter((pos) => posCounts[pos] === 0);
    let chosenPos: Position;
    // v12.84.0: 아카데미에 GK가 없으면 리필 슬롯 하나가 골키퍼 유망주일 수 있다 (최대 1명)
    if (posCounts.GK === 0 && rng() < ACADEMY_REFILL_GK_SLOT_PROB) {
      chosenPos = 'GK';
    } else if (missing.length > 0) {
      chosenPos = missing[Math.floor(rng() * missing.length)];
    } else {
      const sorted = [...coreLines].sort((a, b) => posCounts[a] - posCounts[b]);
      chosenPos = sorted[0];
    }

    let recruitArchetype: YouthProspectArchetype;
    if (!hasCrownInAcademy && rng() < ACADEMY_REFILL_CROWN_SLOT_PROB) {
      recruitArchetype = 'crown';
      hasCrownInAcademy = true;
    } else {
      recruitArchetype = rollNonCrownArchetype(rng);
    }

    const recruit = generateHomegrownYouthPlayer({
      leagueId,
      userClubName,
      position: chosenPos,
      seasonNumber,
      slotIndex: kept.length + i,
      prospectArchetype: recruitArchetype,
      managerTraitId,
      preferredPoolKey: recruitPreferredPool[i],
      avoidPoolKeys: recruitDiverseSet.has(i) ? pickedSquadPools : undefined,
      excludeIds: usedIds,
      existingNames: usedNames,
      rng,
    });
    usedIds.add(recruit.id);
    usedNames.add(normalizeYouthNameKey(recruit.name));
    posCounts[chosenPos] += 1;
    newRecruits.push(recruit);
  }

  return {
    academyYouth: [...kept, ...newRecruits],
    newRecruits,
  };
}

/**
 * Applies a single guaranteed in-season real-match OVR +1 step-up with position-core sub-stat
 * boosts (+1..+2) for a 1st-team homegrown youth player.
 */
function applyYouthMatchOvrStepUp(
  player: Player,
  preferredRoleStats?: readonly RoleGrowableStatKey[],
): Player {
  const awkBonus = getPlayerAwakeningOvrBonus(player);
  const maxOvrClamp = awkBonus > 0 ? 99 : 95;
  const maxLineClamp = awkBonus > 0 ? 99 : 97;
  const nextOvr = clamp(player.ovr + 1, 58, maxOvrClamp);
  const actualDelta = nextOvr - player.ovr;
  if (actualDelta <= 0) return player;

  const baseAttrs = getPlayerAttributes(player);
  const bump = (v: number, inc: number) => clamp(v + inc, 40, 99);
  const isFw = player.position === 'FW';
  const isMf = player.position === 'MF';
  const isDf = player.position === 'DF';
  const isGk = player.position === 'GK';
  const roleSet =
    preferredRoleStats && preferredRoleStats.length > 0
      ? new Set(preferredRoleStats)
      : null;

  const nextAttrs: PlayerAttributes = {
    sho: bump(baseAttrs.sho, roleSet?.has('sho') ? 2 : isFw ? 2 : isMf ? 1 : 0),
    pas: bump(baseAttrs.pas, roleSet?.has('pas') ? 2 : isMf ? 2 : 1),
    cro: bump(baseAttrs.cro, roleSet?.has('cro') ? 2 : isMf || isFw ? 1 : 0),
    dri: bump(baseAttrs.dri, roleSet?.has('dri') ? 2 : isFw || isMf ? 2 : 1),
    aer: bump(baseAttrs.aer, roleSet?.has('aer') ? 2 : isDf || isFw ? 1 : 0),
    def: bump(baseAttrs.def, roleSet?.has('def') ? 2 : isDf ? 2 : isMf ? 1 : 0),
    pac: bump(baseAttrs.pac, roleSet?.has('pac') ? 2 : 1),
    phy: bump(baseAttrs.phy, roleSet?.has('phy') ? 2 : 1),
    // v12.40.0: 실전 출전으로 판단·침착이 성숙 (역할 핵심이면 +2)
    iq: bump(baseAttrs.iq, roleSet?.has('iq') ? 2 : 1),
    ...(baseAttrs.gk
      ? {
          gk: {
            // v12.41.0: GK 역할 핵심 능력치(스위퍼 키퍼 · 라인 샷스토퍼)는 +2
            div: bump(baseAttrs.gk.div, roleSet?.has('gk_div') ? 2 : isGk ? 2 : 1),
            han: bump(baseAttrs.gk.han, roleSet?.has('gk_han') ? 2 : isGk ? 1 : 0),
            ref: bump(baseAttrs.gk.ref, roleSet?.has('gk_ref') ? 2 : isGk ? 2 : 1),
            kic: bump(baseAttrs.gk.kic, roleSet?.has('gk_kic') ? 2 : 1),
            pos: bump(baseAttrs.gk.pos, roleSet?.has('gk_pos') ? 2 : isGk ? 1 : 0),
          },
        }
      : {}),
  };

  return {
    ...player,
    ovr: nextOvr,
    att: clamp(player.att + (isFw ? 2 : isMf ? 1 : 0), 30, maxLineClamp),
    mid: clamp(player.mid + (isMf ? 2 : 1), 35, maxLineClamp),
    def: clamp(player.def + (isDf || isGk ? 2 : isMf ? 1 : 0), 30, maxLineClamp),
    stamina: clamp(player.stamina + 1, 55, 99),
    attrs: nextAttrs,
  };
}

/**
 * Evaluates real-time in-season match experience growth for 1st-team homegrown youth players
 * (independent of Permanent Awakening):
 * - Starter appearance: +1.0 exp
 * - Substitute appearance: +0.6 exp
 * - High rating (7.2+) or Goal/Assist recorded: +0.4 bonus exp
 * - Assigned individual role / focal point starter: +0.35 bonus exp & role-tailored sub-stat distribution
 *   (strictly shares the existing season OVR cap to prevent double OVR inflation)
 */
export function evaluateHomegrownYouthMatchExp(params: {
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  starterIds: ReadonlySet<string>;
  minutesByPlayerId: Record<string, number>;
  ratingsByPlayerId: Record<string, number>;
  goalsByPlayerId: Record<string, number>;
  assistsByPlayerId: Record<string, number>;
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  seasonNumber?: number;
  midSeasonRound?: number;
  /** v12.14.0: Assigned role/focal key sub-stats per player for role-guided youth OVR growth */
  roleKeyStatsByPlayerId?: Record<string, readonly RoleGrowableStatKey[]>;
  /** v12.43.0: 성장 기록 정렬용 유저 통산 경기 순번 */
  matchIndex?: number;
}): {
  starters: (Player | null)[];
  bench: (Player | null)[];
  updatedPlayersById: Record<string, Player>;
  growthEvents: YouthMatchGrowthEvent[];
  changed: boolean;
} {
  const {
    starters,
    bench,
    starterIds,
    minutesByPlayerId,
    ratingsByPlayerId,
    goalsByPlayerId,
    assistsByPlayerId,
    round,
    competition,
    seasonNumber = 1,
    midSeasonRound = 19,
    roleKeyStatsByPlayerId,
    matchIndex,
  } = params;

  const eventPhase: YouthGrowthPhase =
    (competition === 'league' || competition === 'cup') && round <= midSeasonRound
      ? 'first_half'
      : 'second_half';

  const updatedPlayersById: Record<string, Player> = {};
  const growthEvents: YouthMatchGrowthEvent[] = [];
  let changed = false;

  const processPlayer = (player: Player | null): Player | null => {
    if (!player || !isHomegrownYouthPlayer(player)) return player;
    const mins = minutesByPlayerId[player.id] ?? 0;
    if (mins <= 0) return player;

    const isStarter = starterIds.has(player.id);
    const baseExp = isStarter ? YOUTH_MATCH_EXP_STARTER : YOUTH_MATCH_EXP_SUB;
    const matchRating = ratingsByPlayerId[player.id] ?? 0;
    const ga = (goalsByPlayerId[player.id] ?? 0) + (assistsByPlayerId[player.id] ?? 0);
    const perfBonus = matchRating >= 7.2 || ga >= 1 ? YOUTH_MATCH_EXP_PERF_BONUS : 0;
    const roleKeyStats = roleKeyStatsByPlayerId?.[player.id];
    const roleBonus =
      isStarter && roleKeyStats && roleKeyStats.length > 0 ? 0.35 : 0;

    let exp = round1((player.youthMatchExp ?? 0) + baseExp + perfBonus + roleBonus);
    let seasonGain = player.youthInSeasonOvrGain ?? 0;
    // v12.15.1: Exclude permanent Awakening OVR gain from consuming potentialCap (true limit-break)
    // and support Yamal-tier natural potentialCap up to 95 (awakened up to 99).
    const awkBonus = getPlayerAwakeningOvrBonus(player);
    const baseCap = clamp(player.potentialCap ?? 84, 78, 95);
    const ceiling = clamp(baseCap + awkBonus, 78, awkBonus > 0 ? 99 : 95);

    let nextPlayer: Player = player;
    const oldOvr = player.ovr;

    while (
      exp >= YOUTH_MATCH_EXP_THRESHOLD &&
      seasonGain < YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN &&
      nextPlayer.ovr < ceiling
    ) {
      exp = round1(exp - YOUTH_MATCH_EXP_THRESHOLD);
      seasonGain += 1;
      nextPlayer = applyYouthMatchOvrStepUp(nextPlayer, roleKeyStats);
    }

    // Clamp excess exp when season cap or OVR ceiling is reached
    if (seasonGain >= YOUTH_MATCH_EXP_MAX_SEASON_OVR_GAIN || nextPlayer.ovr >= ceiling) {
      exp = Math.min(exp, YOUTH_MATCH_EXP_THRESHOLD - 0.1);
    }

    // v12.15.0: Increment 1st-team validation counter for scout report confidence convergence
    const prevScout = nextPlayer.youthScout;
    const nextSeniorMatches = (prevScout?.seniorMatchesScouted ?? 0) + 1;
    const resolvedBias =
      typeof prevScout?.bias === 'number' && Number.isFinite(prevScout.bias)
        ? prevScout.bias
        : resolveDeterministicFallbackScoutBias(nextPlayer.id);
    const nextConfidence: YouthScoutConfidence =
      nextSeniorMatches >= 12 ? 'high' : nextSeniorMatches >= 5 ? 'medium' : 'low';
    const nextYouthScout = {
      bias: resolvedBias,
      note: buildYouthScoutTraitComment(nextPlayer, nextConfidence),
      seniorMatchesScouted: nextSeniorMatches,
    };

    nextPlayer = {
      ...nextPlayer,
      youthMatchExp: exp,
      youthInSeasonOvrGain: seasonGain,
      youthScout: nextYouthScout,
    };

    if (nextPlayer.ovr > oldOvr) {
      const eventId = `ymg-s${seasonNumber}-${competition}-r${round}-${nextPlayer.id}-${nextPlayer.ovr}`;
      const logEntry = buildPlayerGrowthDiffEntry({
        id: `gl-${eventId}`,
        before: player,
        after: nextPlayer,
        season: seasonNumber,
        round,
        ...(matchIndex !== undefined ? { matchIndex } : {}),
        competition,
        phase: 'in_season',
        source: 'youth_match',
      });
      if (logEntry) nextPlayer = appendPlayerGrowthLog(nextPlayer, [logEntry]);
    }

    changed = true;
    updatedPlayersById[nextPlayer.id] = nextPlayer;

    if (nextPlayer.ovr > oldOvr) {
      const ovrDelta = nextPlayer.ovr - oldOvr;
      growthEvents.push({
        id: `ymg-s${seasonNumber}-${competition}-r${round}-${nextPlayer.id}-${nextPlayer.ovr}`,
        playerId: nextPlayer.id,
        playerName: nextPlayer.name,
        position: nextPlayer.position,
        season: seasonNumber,
        phase: eventPhase,
        round,
        competition,
        oldOvr,
        newOvr: nextPlayer.ovr,
        ovrDelta,
        headline: `🌱 성골 유스 ${nextPlayer.name}, 실전 경험을 쌓으며 기량 급성장 (OVR ${oldOvr} → ${nextPlayer.ovr})`,
      });
    }

    return nextPlayer;
  };

  const nextStarters = starters.map(processPlayer);
  const nextBench = bench.map(processPlayer);

  return {
    starters: changed ? nextStarters : [...starters],
    bench: changed ? nextBench : [...bench],
    updatedPlayersById,
    growthEvents,
    changed,
  };
}

/**
 * First-half midpoint checkpoint (19R for 20-team / 17R for 18-team):
 * Remaining academy youth develop passively (+0..+1 OVR), with a rare (~9%)
 * '유스 리그 폭주 · 초신성 급부상' (+3..+4 OVR) surprise surge!
 */
export function evaluateMidseasonAcademyGrowth(params: {
  academyYouth: readonly Player[];
  seasonNumber: number;
  round: number;
  rng?: () => number;
}): {
  nextAcademyYouth: Player[];
  events: AcademyGrowthEvent[];
} {
  const { academyYouth, seasonNumber, round, rng = Math.random } = params;
  const nextAcademyYouth: Player[] = [];
  const events: AcademyGrowthEvent[] = [];

  for (const p of academyYouth) {
    const oldOvr = p.ovr;
    const isBreakthrough = rng() < ACADEMY_MIDSEASON_BREAKTHROUGH_PROB;
    const rawDelta = isBreakthrough
      ? 3 + Math.floor(rng() * 2) // +3..+4
      : rng() < 0.55
        ? 1
        : 0; // +0..+1
    const potCap = clamp(p.potentialCap ?? 84, 78, 95);
    const clampedDelta = Math.min(rawDelta, Math.max(0, potCap - oldOvr));
    const reportLine = buildMidseasonReportLine(p.position, clampedDelta, isBreakthrough, rng);
    const breakthroughTag = isBreakthrough
      ? '유스 리그 폭주'
      : p.academyBreakthroughTag;

    const updatedBase =
      clampedDelta > 0
        ? applyOffseasonDeltaToPlayer({
            player: p,
            newAge: getPlayerAge(p), // Midseason: age unchanged
            ovrDelta: clampedDelta,
            staminaDelta: isBreakthrough ? 2 : 1,
            phyDelta: clampedDelta,
          })
        : { ...p };

    const updatedRaw: Player = {
      ...updatedBase,
      isYouthAcademy: true,
      isHomegrownYouth: true,
      academyInitialOvr: p.academyInitialOvr ?? oldOvr,
      academyReportLine: reportLine,
      academyLastGrowthDelta: clampedDelta,
      ...(breakthroughTag ? { academyBreakthroughTag: breakthroughTag } : {}),
    };
    const midLog = buildPlayerGrowthDiffEntry({
      id: `gl-acad-mid-s${seasonNumber}-r${round}-${p.id}`,
      before: p,
      after: updatedRaw,
      season: seasonNumber,
      round,
      phase: 'midseason',
      source: 'academy',
    });
    const updated = midLog ? appendPlayerGrowthLog(updatedRaw, [midLog]) : updatedRaw;
    nextAcademyYouth.push(updated);

    if (clampedDelta > 0 || isBreakthrough) {
      events.push({
        id: `acad-mid-s${seasonNumber}-r${round}-${p.id}`,
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        season: seasonNumber,
        seasonNumber,
        phase: 'first_half',
        checkpoint: 'midseason',
        round,
        oldOvr,
        newOvr: updated.ovr,
        ovrDelta: updated.ovr - oldOvr,
        isBreakthrough,
        ...(isBreakthrough ? { breakthroughTag: '유스 리그 폭주' } : {}),
        headline: isBreakthrough
          ? `[초신성 급부상] 아카데미 ${p.name}, 유스 리그 폭주로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr}) 급성장!`
          : `아카데미 ${p.name}, 전반기 유스 리그 활약으로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr}) 성장`,
        reportLine,
      });
    }
  }

  return { nextAcademyYouth, events };
}

/**
 * Offseason (S1->S2, S2->S3) settlement for remaining academy youth + refill to 3 slots:
 * - Each remaining youth ages +1 and grows +1..+2 OVR normally (strictly capped at potentialCap).
 * - Rare (~11%) '아카데미 역대급 잠재력 폭발' grants +4..+6 OVR (strictly capped at potentialCap).
 * - Events are strictly stamped with the JUST-FINISHED season (`targetSeasonNumber - 1`) and
 *   `phase: 'offseason'` so they NEVER contaminate the next season's MidSeasonReviewModal!
 * - Empty slots left by call-ups are automatically refilled with new 17~19yo recruits.
 */
export function evaluateOffseasonAcademyGrowthAndRefill(params: {
  academyYouth: readonly Player[];
  leagueId: LeagueId;
  userClubName: string;
  targetSeasonNumber: 2 | 3;
  managerTraitId?: ManagerTraitId | null;
  userSquad?: readonly (Player | null)[];
  excludeIds?: ReadonlySet<string>;
  existingNames?: ReadonlySet<string>;
  usedYouthNames?: readonly string[];
  rng?: () => number;
}): {
  nextAcademyYouth: Player[];
  events: AcademyGrowthEvent[];
  newRecruits: Player[];
} {
  const {
    academyYouth,
    leagueId,
    userClubName,
    targetSeasonNumber,
    managerTraitId = null,
    userSquad,
    excludeIds,
    existingNames,
    usedYouthNames,
    rng = Math.random,
  } = params;

  const finishedSeason = Math.max(1, targetSeasonNumber - 1);
  const grownRemaining: Player[] = [];
  const events: AcademyGrowthEvent[] = [];

  for (const p of academyYouth) {
    const oldOvr = p.ovr;
    const oldAge = getPlayerAge(p);
    const newAge = Math.min(22, oldAge + 1);
    const isBreakthrough = rng() < ACADEMY_OFFSEASON_BREAKTHROUGH_PROB;
    const rawDelta = isBreakthrough
      ? 4 + Math.floor(rng() * 3) // +4..+6
      : 1 + (rng() < 0.5 ? 1 : 0); // +1..+2
    const potCap = clamp(p.potentialCap ?? 84, 78, 95);
    const clampedDelta = Math.min(rawDelta, Math.max(0, potCap - oldOvr));

    const updatedBase =
      clampedDelta > 0
        ? applyOffseasonDeltaToPlayer({
            player: p,
            newAge,
            ovrDelta: clampedDelta,
            staminaDelta: isBreakthrough ? 3 : 1,
            phyDelta: clampedDelta,
          })
        : { ...p, age: newAge };

    const reportLine = buildOffseasonReportLine(p.position, updatedBase.ovr - oldOvr, isBreakthrough);
    const breakthroughTag = isBreakthrough
      ? '아카데미 역대급 폭발'
      : p.academyBreakthroughTag;

    const updatedRaw: Player = {
      ...normalizeHomegrownYouthPlayer(updatedBase, { userClubName, leagueId }),
      isYouthAcademy: true,
      isHomegrownYouth: true,
      academyInitialOvr: p.academyInitialOvr ?? oldOvr,
      academyReportLine: reportLine,
      academyLastGrowthDelta: updatedBase.ovr - oldOvr,
      ...(breakthroughTag ? { academyBreakthroughTag: breakthroughTag } : {}),
    };
    const offLog = buildPlayerGrowthDiffEntry({
      id: `gl-acad-off-s${finishedSeason}-to-s${targetSeasonNumber}-${p.id}`,
      before: p,
      after: updatedRaw,
      season: finishedSeason,
      round: 0,
      phase: 'offseason',
      source: 'academy',
    });
    const updated = offLog ? appendPlayerGrowthLog(updatedRaw, [offLog]) : updatedRaw;
    grownRemaining.push(updated);

    events.push({
      id: `acad-off-s${finishedSeason}-to-s${targetSeasonNumber}-${p.id}`,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      season: finishedSeason,
      seasonNumber: finishedSeason,
      phase: 'offseason',
      checkpoint: 'offseason',
      round: 0,
      oldOvr,
      newOvr: updated.ovr,
      ovrDelta: updated.ovr - oldOvr,
      isBreakthrough,
      ...(isBreakthrough ? { breakthroughTag: '아카데미 역대급 폭발' } : {}),
      headline: isBreakthrough
        ? `[아카데미 역대급 폭발] ${p.name}, 오프시즌 잠재력 대폭발! OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr})`
        : `아카데미 ${p.name}, 시즌 간 자체 성장으로 OVR ${oldOvr}→${updated.ovr} (+${updated.ovr - oldOvr})`,
      reportLine,
    });
  }

  const refilled = refillAcademyYouthToThree({
    existingYouth: grownRemaining,
    leagueId,
    userClubName,
    seasonNumber: targetSeasonNumber,
    managerTraitId,
    userSquad,
    excludeIds,
    existingNames,
    usedYouthNames,
    rng,
  });

  return {
    nextAcademyYouth: refilled.academyYouth,
    events,
    newRecruits: refilled.newRecruits,
  };
}

/**
 * Converts `season.academyYouth` players into `YouthAcademyCandidate` objects
 * for seamless backward compatibility with Offseason Step 3.
 */
export function buildYouthAcademyCandidatesFromPool(params: {
  academyYouth: readonly Player[];
  squad: readonly (Player | null)[];
  managerTraitId: ManagerTraitId | null;
}): YouthAcademyCandidate[] {
  const { academyYouth, squad, managerTraitId } = params;
  const valid = squad.filter((p): p is Player => p !== null);
  const posCounts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
  for (const p of valid) posCounts[p.position] += 1;

  let needPos: Position = 'MF';
  if (posCounts.GK < 1) needPos = 'GK';
  else if (posCounts.DF < 5) needPos = 'DF';
  else if (posCounts.MF < 4) needPos = 'MF';
  else if (posCounts.FW < 4) needPos = 'FW';
  else {
    const ordered: Position[] = ['DF', 'MF', 'FW', 'GK'];
    ordered.sort((a, b) => posCounts[a] - posCounts[b]);
    needPos = ordered[0];
  }

  return academyYouth.map((p) => {
    const hasBreakthrough = Boolean(p.academyBreakthroughTag);
    let tier: YouthProspectTier = 'prospect';
    let tierLabel = '성골 아카데미 유망주';
    if (hasBreakthrough || p.ovr >= 80) {
      tier = 'generational';
      tierLabel = p.academyBreakthroughTag
        ? `★ ${p.academyBreakthroughTag}`
        : '★ 아카데미 초신성';
    } else if (p.ovr >= 77) {
      tier = 'elite';
      tierLabel = '특급 성골 유망주';
    } else if (p.ovr >= 74) {
      tier = 'prospect';
      tierLabel = '1군 즉시 육성급';
    } else {
      tier = 'rotation';
      tierLabel = '성골 원석 유망주';
    }

    const fitsManager = evaluateManagerPlayerSynergy(p, managerTraitId).isMatch;
    return {
      player: p,
      tier,
      tierLabel,
      scoutHeadline:
        p.academyReportLine ??
        `${p.age ?? 18}세 성골 원석 · 적응기 0 · 훈련 +30% · 유지비/재계약 면제`,
      fitsManager,
      fillsTeamNeed: p.position === needPos,
    };
  });
}

/**
 * Atomic Anytime (€0) Homegrown Youth Call-Up:
 * - If squad <= 15 (e.g., during transfer market or offseason vacancies): promotes directly into empty slot at €0.
 * - If squad >= 16 (normal 16-man roster): swaps out 1 chosen non-loaned, non-sole-GK 1st-team player ->
 *   that released player IMMEDIATELY enters `season.freeAgentPool` & `userReleasedFaIds` (zero duplicate IDs!).
 * - Normalizes all synergy fields (`nationality`, `nationalityCode`, `club`, `leagueId`, `playstyles`, `attrs`).
 * - Homegrown youth receives 0 adaptation matches (Perk #1) and passes `dedupeRosterPools`.
 */
export function executeAcademyYouthCallUp(
  state: GameState,
  params: {
    youthPlayerId: string;
    releasePlayerId?: string;
  },
): {
  state: GameState;
  promotedPlayer: Player | null;
  releasedPlayer: Player | null;
  error?: string;
} {
  if (!state.season) {
    return {
      state,
      promotedPlayer: null,
      releasedPlayer: null,
      error: '시즌 정보를 찾을 수 없습니다.',
    };
  }

  const academy = state.season.academyYouth ?? [];
  const youth = academy.find((p) => p.id === params.youthPlayerId);
  if (!youth) {
    return {
      state,
      promotedPlayer: null,
      releasedPlayer: null,
      error: '아카데미에서 해당 유망주를 찾을 수 없습니다.',
    };
  }

  const currentCount = countSquadPlayers(state.starters, state.bench);
  let nextStarters = [...state.starters];
  let nextBench = [...state.bench];
  let nextSeason = state.season;
  let releasedPlayer: Player | null = null;
  let releaseSlotArea: 'starter' | 'bench' | null = null;
  let releaseSlotIdx = -1;

  if (currentCount >= 16) {
    if (!params.releasePlayerId) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '16명 스쿼드 상태에서는 교체 방출할 1군 선수 1명을 선택해야 합니다.',
      };
    }

    const allSquad = [...nextStarters, ...nextBench].filter(
      (p): p is Player => p !== null,
    );
    const targetRelease = allSquad.find((p) => p.id === params.releasePlayerId);
    if (!targetRelease) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '방출 대상 선수를 스쿼드에서 찾을 수 없습니다.',
      };
    }
    if (targetRelease.isLoanedIn) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '6개월 단기 임대 선수는 교체 방출할 수 없습니다.',
      };
    }
    const gkCount = countSquadGoalkeepers(nextStarters, nextBench);
    if (
      (isSoleClubGoalkeeper(allSquad, targetRelease.id) ||
        (targetRelease.position === 'GK' && gkCount <= 1)) &&
      youth.position !== 'GK'
    ) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '팀의 유일한 골키퍼(GK)는 교체 방출할 수 없습니다.',
      };
    }

    // Record exact vacated slot so swapping preserves starter/bench layout cleanly
    const sIdx = nextStarters.findIndex((p) => p?.id === targetRelease.id);
    if (sIdx !== -1) {
      releaseSlotArea = 'starter';
      releaseSlotIdx = sIdx;
    } else {
      const bIdx = nextBench.findIndex((p) => p?.id === targetRelease.id);
      if (bIdx !== -1) {
        releaseSlotArea = 'bench';
        releaseSlotIdx = bIdx;
      }
    }

    const removed = removePlayerFromFluidSquad(
      nextStarters,
      nextBench,
      targetRelease.id,
    );
    if (!removed.removed) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '선수 방출 처리에 실패했습니다.',
      };
    }
    nextStarters = removed.starters;
    nextBench = removed.bench;
    releasedPlayer = removed.removed;
    nextSeason = addPlayerToFreeAgentPool(nextSeason, removed.removed, {
      markRecentlyReleased: true,
    });
  }

  const normalizedYouth = normalizeHomegrownYouthPlayer(youth, {
    userClubName: state.userClub.name,
    leagueId: nextSeason.leagueId,
  });

  const promotedPlayer: Player = {
    ...normalizedYouth,
    club: state.userClub.name,
    leagueId: nextSeason.leagueId,
    isYouthAcademy: true,
    isHomegrownYouth: true,
    academyInitialOvr: normalizedYouth.academyInitialOvr ?? normalizedYouth.ovr,
    seasonStartOvr: normalizedYouth.seasonStartOvr ?? normalizedYouth.ovr,
    promotedSeasonNumber: nextSeason.seasonNumber ?? state.dynasty?.currentSeasonNumber ?? 1,
  };

  if (releaseSlotArea === 'starter' && releaseSlotIdx >= 0 && nextStarters[releaseSlotIdx] === null) {
    nextStarters[releaseSlotIdx] = promotedPlayer;
  } else if (releaseSlotArea === 'bench' && releaseSlotIdx >= 0 && nextBench[releaseSlotIdx] === null) {
    nextBench[releaseSlotIdx] = promotedPlayer;
  } else {
    const inserted = insertPlayerIntoFluidSquad(
      nextStarters,
      nextBench,
      promotedPlayer,
      FLUID_MAX_SQUAD_SIZE,
    );
    if (!inserted.inserted) {
      return {
        state,
        promotedPlayer: null,
        releasedPlayer: null,
        error: '스쿼드에 빈 슬롯이 없습니다.',
      };
    }
    nextStarters = inserted.starters;
    nextBench = inserted.bench;
  }

  // Perk #1: Immediate adaptation — guarantee 0 adaptation matches!
  const nextAdapt = { ...nextSeason.playerAdaptationMatches };
  delete nextAdapt[promotedPlayer.id];
  if (releasedPlayer) {
    delete nextAdapt[releasedPlayer.id];
  }

  const nextFocused = (nextSeason.focusedDevelopmentPlayerIds ?? []).filter(
    (id) => !releasedPlayer || id !== releasedPlayer.id,
  );
  const nextPremonitions = { ...nextSeason.awakeningPremonitions };
  if (releasedPlayer) {
    delete nextPremonitions[releasedPlayer.id];
  }

  const nextAcademy = academy.filter((p) => p.id !== promotedPlayer.id);
  const nextDeparted = Array.from(
    new Set([
      ...(nextSeason.departedPlayerIds ?? []),
      ...(releasedPlayer ? [releasedPlayer.id] : []),
    ]),
  );

  nextSeason = {
    ...nextSeason,
    academyYouth: nextAcademy,
    playerAdaptationMatches: nextAdapt,
    focusedDevelopmentPlayerIds: nextFocused,
    awakeningPremonitions: nextPremonitions,
    departedPlayerIds: nextDeparted,
  };

  const nextDynasty = state.dynasty
    ? {
        ...state.dynasty,
        youthGraduateIds: state.dynasty.youthGraduateIds.includes(promotedPlayer.id)
          ? state.dynasty.youthGraduateIds
          : [...state.dynasty.youthGraduateIds, promotedPlayer.id],
        academyYouth: nextAcademy,
        freeAgentPool: nextSeason.freeAgentPool ?? [],
        releasedToFaIds: nextSeason.releasedToFaIds ?? [],
        userReleasedFaIds: nextSeason.userReleasedFaIds ?? [],
        ...(state.dynasty.offseason
          ? {
              offseason: {
                ...state.dynasty.offseason,
                youthCandidates: buildYouthAcademyCandidatesFromPool({
                  academyYouth: nextAcademy,
                  squad: [...nextStarters, ...nextBench],
                  managerTraitId: state.manager.traitId,
                }),
                youthDecisionDone: true,
                signedYouthPlayerId: promotedPlayer.id,
              },
            }
          : {}),
      }
    : state.dynasty;

  const finalState = dedupeRosterPools({
    ...state,
    starters: nextStarters,
    bench: nextBench,
    season: nextSeason,
    ...(nextDynasty !== undefined ? { dynasty: nextDynasty } : {}),
  });

  return {
    state: finalState,
    promotedPlayer,
    releasedPlayer,
  };
}
