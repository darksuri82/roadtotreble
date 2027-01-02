import activePlayersRaw from '../data/activePlayers.json';
import { getClubManager } from '../data/aiManagers';
import { FORMATIONS } from '../data/formations';
import { getPlayerFormerClubs } from '../data/formerClubs';
import leaguesRaw from '../data/leagues.json';
import legendPlayersRaw from '../data/legendPlayers.json';
import type { Club, LeagueData, LeagueId } from '../types/league';
import type { Player, PlaystyleId, Position, SubPosition } from '../types/player';
import { getPlayerAttributes } from './attributeEngine';
import { stripAwakeningForOtherClub } from './awakeningEngine';
import { getLineForSubPosition } from './positionEngine';

export const ACTIVE_PLAYERS: Player[] = (activePlayersRaw as Player[]).map((p) => {
  const formerClubs = getPlayerFormerClubs(p);
  return {
    ...p,
    attrs: getPlayerAttributes(p),
    ...(formerClubs.length > 0 ? { formerClubs } : {}),
  };
});
export const LEGEND_PLAYERS: Player[] = (legendPlayersRaw as Player[]).map((p) => {
  const formerClubs = getPlayerFormerClubs(p);
  return {
    ...p,
    attrs: getPlayerAttributes(p),
    ...(formerClubs.length > 0 ? { formerClubs } : {}),
  };
});
export const ALL_PLAYERS: Player[] = [...ACTIVE_PLAYERS, ...LEGEND_PLAYERS];

/** O(1) canonical lookup maps separating active and classic pools to avoid name collisions (e.g. active Modric vs 10s Modric). */
export const PLAYER_BY_ID_MAP: Map<string, Player> = new Map(
  ALL_PLAYERS.map((p) => [p.id, p]),
);
export const ACTIVE_BY_NAME_MAP: Map<string, Player> = new Map(
  ACTIVE_PLAYERS.map((p) => [p.name, p]),
);
export const CLASSIC_BY_NAME_MAP: Map<string, Player> = new Map(
  LEGEND_PLAYERS.map((p) => [p.name, p]),
);

export function getPlayerById(id: string): Player | undefined {
  return PLAYER_BY_ID_MAP.get(id);
}

export const LEAGUES: LeagueData[] = (leaguesRaw as LeagueData[]).map((league) => ({
  ...league,
  clubs: league.clubs.map((club) => ({
    ...club,
    manager: getClubManager(club),
  })),
}));

export interface ClubWithLeague {
  club: Club;
  leagueId: LeagueId;
}

export const ALL_CLUBS_WITH_LEAGUE: ClubWithLeague[] = LEAGUES.flatMap((l) =>
  l.clubs.map((club) => ({ club, leagueId: l.id })),
);

/** Returns true for historical Story Mode club IDs (e.g. `tot_0708`, `sun_0708`). */
export function isStoryEraClubId(clubId: string | undefined | null): boolean {
  return Boolean(clubId && /_\d{4}$/.test(clubId));
}

/** Returns true for historical Story Mode player IDs (e.g. `s0708_tot_0708_berbatov`). */
export function isStoryEraPlayerId(playerId: string | undefined | null): boolean {
  return Boolean(playerId && /^s\d{4}_/.test(playerId));
}


const ACTIVE_PLAYERS_BY_CLUB = new Map<string, Player[]>();
for (const p of ACTIVE_PLAYERS) {
  const arr = ACTIVE_PLAYERS_BY_CLUB.get(p.club);
  if (arr) arr.push(p);
  else ACTIVE_PLAYERS_BY_CLUB.set(p.club, [p]);
}
for (const arr of ACTIVE_PLAYERS_BY_CLUB.values()) {
  arr.sort((a, b) => b.ovr - a.ovr);
}

/**
 * Returns a club's full real squad depth pool (typically 18-24 players),
 * excluding any globally owned/departed IDs, for AI rotation & injury cover.
 */
export function getClubRealDepthPool(
  clubName: string,
  excludeIds?: Set<string>,
): Player[] {
  const list = ACTIVE_PLAYERS_BY_CLUB.get(clubName) ?? [];
  if (!excludeIds || excludeIds.size === 0) return list;
  return list.filter((p) => !excludeIds.has(p.id));
}

export function getLeagueById(leagueId: LeagueId): LeagueData {
  const league = LEAGUES.find((l) => l.id === leagueId);
  if (!league) {
    throw new Error(`Unknown leagueId: ${leagueId}`);
  }
  return league;
}

export function getWeakestClub(league: LeagueData): Club {
  let weakest = league.clubs[league.clubs.length - 1];
  let lowestScore = Number.POSITIVE_INFINITY;

  for (const club of league.clubs) {
    const score = club.att + club.mid + club.def;
    if (score <= lowestScore) {
      lowestScore = score;
      weakest = club;
    }
  }
  return weakest;
}

const LEAGUE_NAT_POOL: Record<
  LeagueId,
  { nat: string; code: string; surnames: string[]; firstNames: string[] }
> = {
  epl: {
    nat: '잉글랜드',
    code: 'GB',
    firstNames: ['잭', '올리버', '해리', '루이스', '벤', '칼럼', '조', '샘', '리암', '제임스', '알피', '노아'],
    surnames: ['워커', '테일러', '브라운', '클라크', '해리스', '화이트', '우드', '베이커', '그린', '영', '터너', '워드로'],
  },
  laliga: {
    nat: '스페인',
    code: 'ES',
    firstNames: ['파블로', '카를로스', '마르크', '디에고', '하비', '세르히오', '우나이', '알바로', '이반', '루벤', '아드리안', '우고'],
    surnames: ['가르시아', '로페스', '마르티네스', '산체스', '페레스', '고메스', '토레스', '나바로', '루이스', '디아스', '모레노', '라모스'],
  },
  seriea: {
    nat: '이탈리아',
    code: 'IT',
    firstNames: ['마르코', '루카', '마테오', '로렌초', '안드레아', '파비오', '시모네', '다비데', '알레시오', '니콜라', '필리포', '에마누엘레'],
    surnames: ['로시', '콘티', '비안키', '페라리', '리치', '마리노', '그레코', '롬바르디', '모레티', '갈로', '코스타', '폰타나'],
  },
  bundesliga: {
    nat: '독일',
    code: 'DE',
    firstNames: ['루카스', '막시밀리안', '니클라스', '요나스', '율리안', '펠릭스', '레온', '팀', '얀', '세바스티안', '파울', '모리츠'],
    surnames: ['뮐러', '슈미트', '베버', '바그너', '베커', '호프만', '슐츠', '코흐', '리히터', '클라인', '크라우스', '브라운'],
  },
  ligue1: {
    nat: '프랑스',
    code: 'FR',
    firstNames: ['뤼카', '테오', '위고', '로맹', '막심', '바티스', '클레망', '줄리앙', '마티외', '앙투안', '엔조', '나탕'],
    surnames: ['마르탱', '베르나르', '토마', '로베르', '리샤르', '뒤랑', '모로', '시몽', '로랑', '미셸', '르페브르', '메르시에'],
  },
};

function defaultPlaystylesForSub(sub: SubPosition, variant = 0): PlaystyleId[] {
  switch (sub) {
    case 'GK':
      return variant % 2 === 0 ? ['shot_stopper'] : ['sweeper_keeper'];
    case 'CB':
      return variant % 2 === 0 ? ['stopper_cb'] : ['ball_playing_cb'];
    case 'LB':
    case 'RB':
    case 'LWB':
    case 'RWB':
      return ['attacking_wingback'];
    case 'CDM':
      return variant % 2 === 0 ? ['ball_winner'] : ['deep_playmaker'];
    case 'CM':
      return variant % 2 === 0 ? ['box_to_box'] : ['deep_playmaker'];
    case 'CAM':
      return ['playmaker_10'];
    case 'LM':
    case 'RM':
      return ['classic_winger'];
    case 'LW':
    case 'RW':
      return variant % 2 === 0 ? ['inverted_winger'] : ['classic_winger'];
    case 'ST':
    default:
      return variant % 2 === 0 ? ['poacher'] : ['line_breaker'];
  }
}

function defaultSecondaryForSub(sub: SubPosition): SubPosition[] {
  switch (sub) {
    case 'LB':
      return ['LWB'];
    case 'RB':
      return ['RWB'];
    case 'LWB':
      return ['LB'];
    case 'RWB':
      return ['RB'];
    case 'CDM':
      return ['CM'];
    case 'CM':
      return ['CDM'];
    case 'CAM':
      return ['CM'];
    case 'LM':
      return ['LW'];
    case 'RM':
      return ['RW'];
    case 'LW':
      return ['LM'];
    case 'RW':
      return ['RM'];
    default:
      return [];
  }
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** v12.61: ceiling for fictional depth players (rotation level, below real starters). */
export const GENERATED_ROTATION_MAX_OVR = 79;

/**
 * Generates a realistic club-affiliated rotation player scaled to the club's ATT/MID/DEF (+/- 3).
 * Used both as a fallback in the multi-candidate 3-club roulette (ensuring 2-3 candidates per club)
 * and to complete AI 11-man rosters.
 */
export function generateClubRotationPlayer(params: {
  club: Pick<Club, 'id' | 'name' | 'att' | 'mid' | 'def'>;
  leagueId: LeagueId;
  subPosition: SubPosition;
  customName?: string;
  seedKey?: string;
  excludeNames?: Set<string>;
  rng?: () => number;
}): Player {
  const {
    club,
    leagueId,
    subPosition,
    customName,
    seedKey,
    excludeNames,
    rng = Math.random,
  } = params;
  const broadPos: Position = getLineForSubPosition(subPosition);
  const pool = LEAGUE_NAT_POOL[leagueId];

  const baseRating =
    broadPos === 'FW'
      ? club.att
      : broadPos === 'MF'
        ? club.mid
        : club.def;

  // Spread +/- 3 around club line rating. v12.61: a fictional depth player sits below the club's line
  // (−2) and never above rotation level (79), so it can never outrank the real squad it completes.
  const jitter = Math.floor(rng() * 7) - 3;
  const ovr = Math.max(68, Math.min(GENERATED_ROTATION_MAX_OVR, baseRating - 2 + jitter));

  let seed = seedKey ? hashString(seedKey) : Math.floor(rng() * 100000);
  let name = customName;
  if (!name) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const firstName = pool.firstNames[(seed + attempt) % pool.firstNames.length];
      const surname =
        pool.surnames[Math.floor((seed + attempt * 7) / 10) % pool.surnames.length];
      const candidateName = `${firstName} ${surname}`;
      if (!excludeNames || !excludeNames.has(candidateName)) {
        name = candidateName;
        seed += attempt;
        break;
      }
    }
    if (!name) {
      name = `${pool.firstNames[seed % pool.firstNames.length]} ${pool.surnames[(seed + 3) % pool.surnames.length]}`;
    }
  }

  const att =
    broadPos === 'FW'
      ? Math.min(89, ovr + 1)
      : broadPos === 'MF'
        ? Math.round(ovr * 0.92)
        : broadPos === 'DF'
          ? Math.round(ovr * 0.74)
          : 30;
  const mid =
    broadPos === 'MF'
      ? Math.min(89, ovr + 1)
      : broadPos === 'GK'
        ? Math.round(ovr * 0.76)
        : Math.round(ovr * 0.88);
  const def =
    broadPos === 'DF' || broadPos === 'GK'
      ? Math.min(89, ovr + 1)
      : broadPos === 'MF'
        ? Math.round(ovr * 0.86)
        : Math.round(ovr * 0.52);

  const generatedPlaystyles = defaultPlaystylesForSub(subPosition, seed);
  const baseStamina =
    broadPos === 'GK'
      ? 75
      : ['CM', 'CDM', 'LWB', 'RWB', 'LB', 'RB'].includes(subPosition)
        ? 83
        : ['LW', 'RW', 'LM', 'RM'].includes(subPosition)
          ? 81
          : 78;
  const stamina = Math.max(
    68,
    Math.min(89, baseStamina + ((seed % 7) - 3)),
  );

  const basePlayer: Player = {
    id: `gen-${club.id}-${subPosition.toLowerCase()}-${seed}`,
    name,
    position: broadPos,
    mainPositions: [subPosition],
    secondaryPositions: defaultSecondaryForSub(subPosition),
    ovr,
    nationality: pool.nat,
    nationalityCode: pool.code,
    leagueId,
    club: club.name,
    att,
    mid,
    def,
    stamina,
    playstyles: generatedPlaystyles,
    scoutNote: `${club.name} 소속 가상 선수`,
    isLegend: false,
    isGenerated: true,
  };
  basePlayer.attrs = getPlayerAttributes(basePlayer);
  return basePlayer;
}

/**
 * Builds a complete 11-player starting roster for an AI club in its formation,
 * preferring real 2026-27 players sorted by OVR desc while strictly excluding globally owned/departed players
 * so every player exists at most once worldwide.
 */
export function buildAiClubRoster(
  club: Club,
  leagueId: LeagueId,
  excludeIds?: Set<string>,
): Player[] {
  const formation = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];
  const blockedIds = excludeIds ?? new Set<string>();
  const blockedNames = new Set<string>();
  if (blockedIds.size > 0) {
    for (const id of blockedIds) {
      const p = PLAYER_BY_ID_MAP.get(id);
      // Only active player names block AI generated fallback names (10s classic twins remain separate players)
      if (p && !p.isLegend) blockedNames.add(p.name);
    }
  }

  const clubRealPlayers = ACTIVE_PLAYERS.filter(
    (p) => p.club === club.name && !blockedIds.has(p.id),
  ).sort(
    (a, b) =>
      b.ovr - a.ovr || b.att + b.mid + b.def - (a.att + a.mid + a.def),
  );
  const usedIds = new Set<string>(blockedIds);
  const usedNames = new Set<string>(blockedNames);
  const roster: Player[] = [];

  for (let i = 0; i < formation.slots.length; i += 1) {
    const slot = formation.slots[i];

    // 1) Exact mainPositions match among club's real players (highest OVR first)
    let found = clubRealPlayers.find(
      (p) => !usedIds.has(p.id) && p.mainPositions.includes(slot.subPosition),
    );
    // 2) Secondary match
    if (!found) {
      found = clubRealPlayers.find(
        (p) =>
          !usedIds.has(p.id) &&
          p.secondaryPositions.includes(slot.subPosition),
      );
    }
    // 3) Same broad line
    if (!found) {
      found = clubRealPlayers.find(
        (p) => !usedIds.has(p.id) && p.position === slot.position,
      );
    }

    if (found) {
      usedIds.add(found.id);
      usedNames.add(found.name);
      roster.push(found);
      continue;
    }

    // Use one of club.topScorers for FW/MF slots only if not already owned/excluded
    let customName: string | undefined;
    if (slot.position === 'FW' || slot.position === 'MF') {
      const unusedScorer = club.topScorers.find((sc) => !usedNames.has(sc));
      if (unusedScorer) {
        customName = unusedScorer;
        usedNames.add(unusedScorer);
      }
    }

    // Deterministic pseudo-rng for consistent AI rosters
    const seedVal = hashString(`${club.id}-${i}-${slot.subPosition}`);
    const detRng = () => (seedVal % 97) / 97;

    const gen = generateClubRotationPlayer({
      club,
      leagueId,
      subPosition: slot.subPosition,
      customName,
      seedKey: `${club.id}-slot-${i}`,
      excludeNames: usedNames,
      rng: detRng,
    });
    usedIds.add(gen.id);
    usedNames.add(gen.name);
    roster.push(gen);
  }

  return roster;
}

/**
 * Selects a balanced replacement player when an AI club loses a player to a mid-season user transfer:
 * 1) Unused real player of the same club & broad position (highest OVR)
 * 2) Compatible non-Legend outPlayer from the trade swap (if matching broad position and not excluded)
 * 3) Any unused real player of the same club (outfield only: a keeper is replaced by a keeper)
 * 4) Deterministic club rotation player filling the departed slot's subPosition
 */
export function pickReplacementForAiClub(params: {
  club: Club;
  leagueId: LeagueId;
  departedPlayer: Player;
  currentRoster: Player[];
  excludeIds: Set<string>;
  swapOutPlayer?: Player | null;
  round?: number;
  strictRosterOnly?: boolean;
}): Player {
  const {
    club,
    leagueId,
    departedPlayer,
    currentRoster,
    excludeIds,
    swapOutPlayer,
    round = 0,
    strictRosterOnly,
  } = params;

  const isStrictEra = Boolean(
    strictRosterOnly ||
      isStoryEraClubId(club.id) ||
      isStoryEraPlayerId(departedPlayer.id) ||
      currentRoster.some((p) => isStoryEraPlayerId(p.id)),
  );

  const rosterIds = new Set<string>(currentRoster.map((p) => p.id));
  const blockedIds = new Set<string>([...excludeIds, ...rosterIds, departedPlayer.id]);
  const blockedNames = new Set<string>(currentRoster.map((p) => p.name));
  blockedNames.add(departedPlayer.name);
  if (!isStrictEra) {
    for (const id of blockedIds) {
      const p = PLAYER_BY_ID_MAP.get(id);
      if (p && !p.isLegend) blockedNames.add(p.name);
    }
  }

  const targetSub = departedPlayer.mainPositions[0] ?? 'CM';
  const targetBroad = departedPlayer.position;

  // 1) Real bench/depth player of the same club matching position (never use modern 26-27 ACTIVE_PLAYERS for Story Mode era clubs)
  const clubDepth = isStrictEra
    ? []
    : ACTIVE_PLAYERS.filter(
        (p) => p.club === club.name && !blockedIds.has(p.id),
      ).sort((a, b) => b.ovr - a.ovr);

  const exactSub = clubDepth.find((p) => p.mainPositions.includes(targetSub));
  if (exactSub) return exactSub;

  const sameBroad = clubDepth.find((p) => p.position === targetBroad);
  if (sameBroad) return sameBroad;

  // 2) Trade-swap outgoing non-Legend player if same broad position (or any non-Legend swap player in strict era mode) & not already on this club
  if (
    swapOutPlayer &&
    !swapOutPlayer.isLegend &&
    (swapOutPlayer.position === targetBroad || isStrictEra) &&
    !rosterIds.has(swapOutPlayer.id)
  ) {
    return {
      ...stripAwakeningForOtherClub(swapOutPlayer),
      club: club.name,
      leagueId,
    };
  }

  // 3) Any real depth player of this club (v15.4: never a field player for a goalkeeper, or the other way round)
  const outfieldDepth = targetBroad === 'GK' ? null : clubDepth.find((p) => p.position !== 'GK');
  if (outfieldDepth) return outfieldDepth;

  // 4) Fallback generated club rotation player
  const seedKey = `repl-${club.id}-${departedPlayer.id}-r${round}`;
  const seedVal = hashString(seedKey);
  const detRng = () => (seedVal % 97) / 97;
  return generateClubRotationPlayer({
    club,
    leagueId,
    subPosition: targetSub,
    seedKey,
    excludeNames: blockedNames,
    rng: detRng,
  });
}

/**
 * Scrubs any globally human-owned players (and duplicate IDs) from an AI club roster,
 * backfilling each removed slot with a position-matched replacement via `pickReplacementForAiClub`
 * while preserving legitimately traded-in players (who may appear in `departedPlayerIds` but not `ownedIds`).
 */
export function sanitizeAiClubRoster(params: {
  club: Club;
  leagueId: LeagueId;
  roster: Player[];
  ownedIds?: Set<string>;
  excludeIds?: Set<string>;
  round?: number;
  strictRosterOnly?: boolean;
}): Player[] {
  const {
    club,
    leagueId,
    roster,
    ownedIds,
    excludeIds,
    round = 0,
    strictRosterOnly,
  } = params;
  if (!roster || roster.length === 0) return roster;

  const isStrictEra = Boolean(
    strictRosterOnly ||
      isStoryEraClubId(club.id) ||
      roster.some((p) => isStoryEraPlayerId(p.id)),
  );

  const blockedOwned = ownedIds ?? new Set<string>();
  const seenIds = new Set<string>();
  let needsRepair = false;
  for (const p of roster) {
    if (blockedOwned.has(p.id) || seenIds.has(p.id)) {
      needsRepair = true;
      break;
    }
    seenIds.add(p.id);
  }
  if (!needsRepair) return roster;

  const working: (Player | null)[] = [];
  const removedAt: { index: number; player: Player }[] = [];
  const keptIds = new Set<string>();

  for (let i = 0; i < roster.length; i += 1) {
    const p = roster[i];
    if (blockedOwned.has(p.id) || keptIds.has(p.id)) {
      working.push(null);
      removedAt.push({ index: i, player: p });
    } else {
      working.push(p);
      keptIds.add(p.id);
    }
  }

  const baseExclude = new Set<string>([
    ...(excludeIds ?? []),
    ...blockedOwned,
    ...keptIds,
  ]);

  for (const { index, player } of removedAt) {
    baseExclude.add(player.id);
    // Preserve 16-man roster size for standard Big-5 clubs (indices 0..15); strict Story era rosters only backfill starting XI
    if (isStrictEra ? index >= 11 : index >= 16) continue;

    // In Story Mode era rosters (14~17 real players), promote an existing era bench player into the vacated starter slot first
    if (isStrictEra) {
      let benchIdx = -1;
      for (let b = 11; b < working.length; b += 1) {
        const cand = working[b];
        if (cand && cand.position === player.position) {
          benchIdx = b;
          break;
        }
      }
      if (benchIdx === -1) {
        for (let b = 11; b < working.length; b += 1) {
          const cand = working[b];
          if (cand && (player.position === 'GK' || cand.position !== 'GK')) {
            benchIdx = b;
            break;
          }
        }
      }
      if (benchIdx !== -1) {
        working[index] = working[benchIdx];
        working[benchIdx] = null;
        continue;
      }
    }

    const currentNonNull = working.filter((x): x is Player => x !== null);
    const replacement = pickReplacementForAiClub({
      club,
      leagueId,
      departedPlayer: player,
      currentRoster: currentNonNull,
      excludeIds: baseExclude,
      round,
      strictRosterOnly: isStrictEra,
    });
    working[index] = replacement;
    baseExclude.add(replacement.id);
  }

  return working.filter((x): x is Player => x !== null);
}


export interface AiClubSquad16 {
  starters: Player[];
  starterSlotLabels: string[];
  bench: Player[];
  benchSlotLabels: string[];
  all16: Player[];
}

/**
 * Builds an AI club's standardized 16-man squad matching the user's 16-man structure:
 * - Starting 11 assigned to `club.formation` slots by highest OVR & positional fit
 * - Core Bench 5 sorted by highest OVR:
 *   1 GK (키퍼 1) + 2 DF (수비 2) + 2 FW/MF (공격·중원 2: FW 1 + MF 1 preferred)
 * Strictly excludes user-owned and departed players while preserving live mid-season trade arrivals.
 * When `strictRosterOnly` is true (or for Story Mode era clubs/rosters), strictly uses `liveAiRoster`
 * without merging modern 2026-27 `ACTIVE_PLAYERS` or synthesizing fake rotation players.
 */
export function buildAiClubSquad16(params: {
  club: Club;
  leagueId: LeagueId;
  liveAiRoster?: Player[];
  ownedIds?: Set<string>;
  excludeIds?: Set<string>;
  strictRosterOnly?: boolean;
}): AiClubSquad16 {
  const {
    club,
    leagueId,
    liveAiRoster,
    ownedIds,
    excludeIds,
    strictRosterOnly,
  } = params;
  const formation = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];

  const isStrictEra = Boolean(
    strictRosterOnly ||
      isStoryEraClubId(club.id) ||
      (liveAiRoster && liveAiRoster.some((p) => isStoryEraPlayerId(p.id))),
  );

  const userOwned = ownedIds ?? new Set<string>();
  const globalBlocked = excludeIds ?? userOwned;

  const poolMap = new Map<string, Player>();
  const usedNames = new Set<string>();
  if (!isStrictEra) {
    for (const id of globalBlocked) {
      const p = PLAYER_BY_ID_MAP.get(id);
      if (p && !p.isLegend) usedNames.add(p.name);
    }
    for (const id of userOwned) {
      const p = PLAYER_BY_ID_MAP.get(id);
      if (p && !p.isLegend) usedNames.add(p.name);
    }
  }

  // 1) Include live season roster players first (reflects mid-season trade arrivals!)
  if (liveAiRoster && liveAiRoster.length > 0) {
    for (const p of liveAiRoster) {
      if (userOwned.has(p.id)) continue;
      if (isStrictEra && p.isGenerated) continue;
      if (!poolMap.has(p.id)) {
        poolMap.set(p.id, p);
        usedNames.add(p.name);
      }
    }
  }

  // 2) Include all remaining real 2026-27 players of this club from ACTIVE_PLAYERS (NEVER in Story Mode!)
  if (!isStrictEra) {
    for (const p of ACTIVE_PLAYERS) {
      if (p.club !== club.name) continue;
      if (globalBlocked.has(p.id) || userOwned.has(p.id)) continue;
      if (!poolMap.has(p.id)) {
        poolMap.set(p.id, p);
        usedNames.add(p.name);
      }
    }
  }

  const candidatePool = Array.from(poolMap.values()).sort(
    (a, b) =>
      b.ovr - a.ovr || b.att + b.mid + b.def - (a.att + a.mid + a.def),
  );

  const pickedIds = new Set<string>();
  const starters: Player[] = [];
  const starterSlotLabels: string[] = [];

  for (let i = 0; i < formation.slots.length; i += 1) {
    const slot = formation.slots[i];
    starterSlotLabels.push(slot.label);

    let found = candidatePool.find(
      (p) => !pickedIds.has(p.id) && p.mainPositions.includes(slot.subPosition),
    );
    if (!found) {
      found = candidatePool.find(
        (p) =>
          !pickedIds.has(p.id) &&
          p.secondaryPositions.includes(slot.subPosition),
      );
    }
    if (!found) {
      found = candidatePool.find(
        (p) => !pickedIds.has(p.id) && p.position === slot.position,
      );
    }
    // In strict era mode, always prefer any remaining real era player over synthesizing a fake player
    if (!found && isStrictEra) {
      found =
        candidatePool.find(
          (p) =>
            !pickedIds.has(p.id) &&
            (slot.position === 'GK' ? p.position === 'GK' : p.position !== 'GK'),
        ) ?? candidatePool.find((p) => !pickedIds.has(p.id));
    }

    if (found) {
      pickedIds.add(found.id);
      starters.push(found);
      continue;
    }

    const seedVal = hashString(`${club.id}-s16-slot-${i}-${slot.subPosition}`);
    const detRng = () => (seedVal % 97) / 97;
    const gen = generateClubRotationPlayer({
      club,
      leagueId,
      subPosition: slot.subPosition,
      seedKey: `${club.id}-s16-slot-${i}`,
      excludeNames: usedNames,
      rng: detRng,
    });
    pickedIds.add(gen.id);
    usedNames.add(gen.name);
    starters.push(gen);
  }

  // Remaining pool for Bench
  const remaining = candidatePool.filter((p) => !pickedIds.has(p.id));
  const bench: Player[] = [];
  const benchSlotLabels: string[] = [];

  // Story Mode strict era mode: expose all remaining authentic era players on the bench (no fake generated fillers!)
  if (isStrictEra) {
    const posRank: Record<string, number> = { GK: 0, DF: 1, MF: 2, FW: 3 };
    const orderedRemaining = [...remaining].sort(
      (a, b) =>
        (posRank[a.position] ?? 4) - (posRank[b.position] ?? 4) ||
        b.ovr - a.ovr,
    );
    for (const p of orderedRemaining) {
      pickedIds.add(p.id);
      bench.push(p);
      benchSlotLabels.push(`벤치 ${p.position}`);
    }
    return {
      starters,
      starterSlotLabels,
      bench,
      benchSlotLabels,
      all16: [...starters, ...bench],
    };
  }

  const makeFallbackBench = (sub: SubPosition, tag: string): Player => {
    const seedVal = hashString(`${club.id}-b5-${tag}-${sub}`);
    const detRng = () => (seedVal % 97) / 97;
    const gen = generateClubRotationPlayer({
      club,
      leagueId,
      subPosition: sub,
      seedKey: `${club.id}-b5-${tag}`,
      excludeNames: usedNames,
      rng: detRng,
    });
    pickedIds.add(gen.id);
    usedNames.add(gen.name);
    return gen;
  };

  // Bench Slot 1: 1 GK (키퍼 1명)
  const benchGk = remaining.find(
    (p) => !pickedIds.has(p.id) && p.position === 'GK',
  );
  if (benchGk) {
    pickedIds.add(benchGk.id);
    bench.push(benchGk);
  } else {
    bench.push(makeFallbackBench('GK', 'gk1'));
  }
  benchSlotLabels.push('벤치 GK');

  // Bench Slots 2 & 3: 2 DF (수비 2명, highest OVR)
  for (let dIdx = 0; dIdx < 2; dIdx += 1) {
    const benchDf = remaining.find(
      (p) => !pickedIds.has(p.id) && p.position === 'DF',
    );
    if (benchDf) {
      pickedIds.add(benchDf.id);
      bench.push(benchDf);
    } else {
      bench.push(makeFallbackBench(dIdx === 0 ? 'CB' : 'RB', `df${dIdx + 1}`));
    }
    benchSlotLabels.push('벤치 DF');
  }

  // Bench Slots 4 & 5: 2 FW/MF (공격·중원 2명: highest OVR MF 1 + highest OVR FW 1, or top 2 across MF/FW)
  const topMf = remaining.find(
    (p) => !pickedIds.has(p.id) && p.position === 'MF',
  );
  const topFw = remaining.find(
    (p) => !pickedIds.has(p.id) && p.position === 'FW',
  );

  if (topMf && topFw) {
    pickedIds.add(topMf.id);
    pickedIds.add(topFw.id);
    // Order by higher OVR first between the two, or MF then FW
    bench.push(topMf);
    benchSlotLabels.push('벤치 MF');
    bench.push(topFw);
    benchSlotLabels.push('벤치 FW');
  } else {
    const mfFwPool = remaining
      .filter(
        (p) =>
          !pickedIds.has(p.id) && (p.position === 'MF' || p.position === 'FW'),
      )
      .sort((a, b) => b.ovr - a.ovr);
    for (let aIdx = 0; aIdx < 2; aIdx += 1) {
      const cand = mfFwPool[aIdx];
      if (cand) {
        pickedIds.add(cand.id);
        bench.push(cand);
        benchSlotLabels.push(cand.position === 'FW' ? '벤치 FW' : '벤치 MF');
      } else {
        const sub: SubPosition = aIdx === 0 ? 'CM' : 'ST';
        const gen = makeFallbackBench(sub, `attmid${aIdx + 1}`);
        bench.push(gen);
        benchSlotLabels.push(sub === 'ST' ? '벤치 FW' : '벤치 MF');
      }
    }
  }

  return {
    starters,
    starterSlotLabels,
    bench,
    benchSlotLabels,
    all16: [...starters, ...bench],
  };
}
