import type { NewsHeroVisualMeta } from '../types/dynasty';
import type { GameState } from '../types/game';
import type { Club } from '../types/league';
import type { Player, Position } from '../types/player';
import {
  ACTIVE_BY_NAME_MAP,
  ALL_CLUBS_WITH_LEAGUE,
  CLASSIC_BY_NAME_MAP,
  getPlayerById,
  isStoryEraClubId,
} from './dataLoader';
import type { AppearanceInputPlayer } from './playerAppearanceEngine';
import { standInSpritePlayer, toMatchSpritePlayer, type MatchSpritePlayer } from './matchSpriteArt';
import { resolveMatchKitColors } from './pitchPixelSprites';

/** Where a save keeps its players: ours, the academy, then every other squad it knows. */
export interface PlayerArtSources {
  readonly starters: readonly (Player | null)[];
  readonly bench: readonly (Player | null)[];
  readonly academyYouth?: readonly Player[];
  readonly aiRosters?: Readonly<Record<string, readonly Player[]>>;
}

/** Every squad of the save, in the order they are searched. */
export function collectPlayerArtSources(state: Pick<GameState, 'starters' | 'bench' | 'season'>): PlayerArtSources {
  const { season } = state;
  const aiRosters: Record<string, readonly Player[]> = {};
  const add = (from: string, rosters: Readonly<Record<string, readonly Player[]>> | undefined) => {
    for (const [clubId, squad] of Object.entries(rosters ?? {})) aiRosters[`${from}:${clubId}`] = squad;
  };
  add('league', season?.aiRosters);
  add('ucl', season?.ucl?.aiRosters);
  for (const [leagueId, league] of Object.entries(season?.otherLeagues ?? {})) add(leagueId, league?.aiRosters);
  aiRosters.freeAgents = season?.freeAgentPool ?? [];
  return { starters: state.starters, bench: state.bench, academyYouth: season?.academyYouth, aiRosters };
}

/**
 * The player behind a caption, also after a transfer. The name printed under the picture decides: an id
 * that belongs to someone else is not used.
 */
export function findPlayerForArt(
  sources: PlayerArtSources,
  who: { readonly id?: string; readonly name?: string },
): Player | undefined {
  const { id, name } = who;
  const squads: readonly (readonly (Player | null)[])[] = [
    [...sources.starters, ...sources.bench, ...(sources.academyYouth ?? [])],
    ...Object.values(sources.aiRosters ?? {}),
  ];
  if (id) {
    for (const squad of squads) {
      const found = squad.find((p) => p?.id === id);
      if (found && (!name || found.name === name)) return found;
    }
    const listed = getPlayerById(id);
    if (listed && (!name || listed.name === name)) return listed;
  }
  if (!name) return undefined;
  for (const squad of squads) {
    const found = squad.find((p) => p?.name === name);
    if (found) return found;
  }
  return ACTIVE_BY_NAME_MAP.get(name) ?? CLASSIC_BY_NAME_MAP.get(name);
}

/** Squads by club id, starters first (a cast or a shoot-out draws its players from them). */
export type SquadsByClubId = Readonly<Record<string, readonly (Player | null)[]>>;

/** The kicker the strip names and the keeper on the line, as they look in the match. */
export function resolveShootoutCast(input: {
  readonly squads?: SquadsByClubId;
  readonly kickerName?: string;
  readonly kickerTeamId: string;
  readonly keeperTeamId: string;
}): { readonly kicker: MatchSpritePlayer; readonly keeper: MatchSpritePlayer } {
  const { squads, kickerName, kickerTeamId, keeperTeamId } = input;
  const kicker = kickerName
    ? findPlayerForArt({ starters: squads?.[kickerTeamId] ?? [], bench: [] }, { name: kickerName })
    : undefined;
  const keeper = squads?.[keeperTeamId]?.find((p) => p?.position === 'GK');
  return {
    kicker: kicker ? toMatchSpritePlayer(kicker) : standInSpritePlayer(`${kickerTeamId}:${kickerName ?? 'kicker'}`),
    keeper: keeper ? toMatchSpritePlayer(keeper) : standInSpritePlayer(`${keeperTeamId}:keeper`, true),
  };
}

/** What a season snapshot keeps of a squad player (generated players also keep their nation). */
export interface SquadRecordForArt {
  readonly id: string;
  readonly name: string;
  readonly position: string;
  readonly mainPositions?: readonly string[];
  readonly nationalityCode?: string;
  readonly age?: number;
}

/** The look of a player who may have left the club long ago: the season's own record, then the player list. */
export function lookFromSquadRecords(
  records: readonly SquadRecordForArt[],
  who: { readonly id?: string; readonly name: string },
): AppearanceInputPlayer | undefined {
  const record = records.find((p) => (who.id ? p.id === who.id : p.name === who.name));
  const listed = findPlayerForArt({ starters: [], bench: [] }, { id: record?.id ?? who.id, name: who.name });
  if (!record) return listed;
  return {
    id: record.id,
    nationalityCode: record.nationalityCode ?? listed?.nationalityCode ?? '',
    position: record.position as Position,
    mainPositions: (record.mainPositions ?? listed?.mainPositions) as AppearanceInputPlayer['mainPositions'],
    age: record.age ?? listed?.age,
  };
}

export interface ClubKitColors {
  readonly primary: string;
  readonly secondary: string;
}

/** What a team really has on in one match. */
export interface MatchKit extends ClubKitColors {
  readonly shorts: string;
}

/**
 * What the two clubs wore when they met, for every still picture. The hosts keep their shirt and the visitors
 * change on a clash, as on the pitch, so it matters whose ground it was. At a neutral ground we count as hosts.
 */
export function resolveMeetingKits(
  ours: ClubKitColors,
  theirs: ClubKitColors,
  weAreAway: boolean,
): { readonly ours: MatchKit; readonly theirs: MatchKit } {
  const [hosts, visitors] = weAreAway ? [theirs, ours] : [ours, theirs];
  const kits = resolveMatchKitColors(hosts.primary, hosts.secondary, visitors.primary, visitors.secondary);
  return weAreAway ? { ours: kits.away, theirs: kits.home } : { ours: kits.home, theirs: kits.away };
}

export interface NewsHeroCastSources extends PlayerArtSources {
  readonly clubName: string;
  readonly clubPrimaryColor: string;
  readonly clubSecondaryColor: string;
  /** clubs of the running season (a story era has its own) */
  readonly clubs?: readonly Club[];
}

export interface NewsHeroCast {
  /** the caption names the player who is drawn */
  readonly playerName?: string;
  readonly playerOvr?: number;
  readonly player: MatchSpritePlayer;
  /** colours of the two clubs in the picture */
  readonly left: ClubKitColors;
  readonly right: ClubKitColors;
  /** whose shirt the player has on */
  readonly wears: 'left' | 'right';
  /** the second named man (always in the right-hand club's shirt), only where the picture has one */
  readonly foe?: MatchSpritePlayer;
  /** our man in goal, where an outfield player does the saving in front of him */
  readonly keeper?: MatchSpritePlayer;
}

const PLAIN_TRIM = '#f8fafc';

/** A club's own two colours from the name printed in the picture ("아스널?" included), else the news item's shirt. */
/** no second club in the story: a grey that no real club is taken for */
const NO_CLUB = '#64748b';

function clubKit(label: string | undefined, shirt: string, sources: NewsHeroCastSources): ClubKitColors {
  const own: ClubKitColors = { primary: sources.clubPrimaryColor, secondary: sources.clubSecondaryColor };
  const name = (label ?? '').replace(/\?$/, '').trim();
  if (name && name === sources.clubName) return own;
  if (name) {
    const known = [
      ...(sources.clubs ?? []),
      ...ALL_CLUBS_WITH_LEAGUE.map((c) => c.club).filter((c) => !isStoryEraClubId(c.id)),
    ].find((c) => c.name === name || c.shortName === name);
    if (known) return { primary: known.primaryColor, secondary: known.secondaryColor || PLAIN_TRIM };
  }
  return shirt === own.primary ? own : { primary: shirt, secondary: PLAIN_TRIM };
}

/** Pictures of a finished move, and of an old pupil at his new club: the player has the right-hand club's shirt on. */
const WEARS_NEW_SHIRT: ReadonlySet<string> = new Set(['transfer_here_we_go', 'rival_betrayal', 'ex_player_goal']);

/** Pictures with only the manager in them: a player's name does not belong under these. */
const MANAGER_ONLY: ReadonlySet<string> = new Set([
  'tactical_pressure',
  'rivalry_tunnel',
  'touchline_feud',
  'press_night',
]);

/** Our man and the old pupil he stops; without a name it is a keeper nobody can recognise. */
function wallCast(
  meta: NewsHeroVisualMeta,
  sources: NewsHeroCastSources,
  isGk: boolean,
): Pick<NewsHeroCast, 'foe' | 'keeper'> {
  const foe = meta.foeName ? findPlayerForArt(sources, { name: meta.foeName }) : undefined;
  const keeper = isGk ? undefined : sources.starters.find((p) => p?.position === 'GK');
  return {
    foe: foe ? toMatchSpritePlayer(foe) : standInSpritePlayer(meta.foeName ?? `${meta.kind}:foe`),
    keeper: isGk ? undefined : keeper ? toMatchSpritePlayer(keeper) : standInSpritePlayer(`${meta.kind}:keeper`, true),
  };
}

/** Who stands in the news picture and in which shirt. */
export function resolveNewsHeroCast(meta: NewsHeroVisualMeta, sources: NewsHeroCastSources): NewsHeroCast {
  const clubs = {
    left: clubKit(meta.leftLabel, meta.leftColor ?? sources.clubPrimaryColor, sources),
    right: clubKit(meta.rightLabel, meta.rightColor ?? NO_CLUB, sources),
    // the man who got away was never ours: he is in the shirt of the club that signed him
    wears: WEARS_NEW_SHIRT.has(meta.kind) || (meta.kind === 'transfer_war_hijack' && meta.badgeText?.startsWith('영입 무산')) ? 'right' : 'left',
  } as const;
  const wall = meta.kind === 'ex_player_wall';
  const named = findPlayerForArt(sources, { id: meta.playerSeed, name: meta.playerName });
  if ((meta.kind === 'gk_heroics' && named?.position !== 'GK') || (wall && !meta.playerName)) {
    // the picture is a save: it shows the man in goal under his own name, not the outfield player of the match
    const keeper = sources.starters.find((p) => p?.position === 'GK');
    if (keeper) {
      return {
        ...clubs,
        playerName: keeper.name,
        playerOvr: keeper.ovr,
        player: toMatchSpritePlayer(keeper),
        ...(wall ? wallCast(meta, sources, true) : undefined),
      };
    }
  }
  const isGk = meta.playerPosition === 'GK' || meta.kind === 'gk_heroics' || (wall && !meta.playerName);
  const club = MANAGER_ONLY.has(meta.kind) ? sources.clubName || meta.leftLabel : undefined;
  return {
    ...clubs,
    playerName: club ?? meta.playerName,
    playerOvr: club ? undefined : meta.playerOvr,
    player: named
      ? toMatchSpritePlayer(named)
      : standInSpritePlayer(meta.playerSeed ?? meta.playerName ?? meta.kind, isGk),
    ...(wall ? wallCast(meta, sources, named ? named.position === 'GK' : isGk) : undefined),
  };
}
