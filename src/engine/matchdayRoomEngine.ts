import { getClubManager } from '../data/aiManagers';
import type { BigMatchSpotlightInfo, GameState } from '../types/game';
import type { Club } from '../types/league';
import type { Player } from '../types/player';
import type {
  ClubhouseDirection,
  GroundTileId,
  GridPoint,
  OverheadPlacement,
  PropPlacement,
} from '../types/clubhouse';
import type {
  MatchdayMapData,
  MatchdayNpcEntity,
  MatchdayPendingInteraction,
  MatchdayRoomWorld,
  MatchdayTrigger,
  MatchdayTriggerId,
  MatchdayVenueTheme,
  MatchdayWalkinMode,
  MatchdayZoneId,
} from '../types/matchdayRoom';
import {
  CAMPUS_LOGICAL_HEIGHT,
  CAMPUS_LOGICAL_WIDTH,
  CAMPUS_MAP_HEIGHT,
  CAMPUS_MAP_WIDTH,
  findGridPath,
  findNearestWalkableTile,
  pixelToTile,
  tileToPixelCenter,
} from './clubhouseMapEngine';
import { CLUBHOUSE_TILE_SIZE } from './clubhousePixelAtlas';
import { coverUnavailableStarters, getMoraleTier } from './conditionEngine';
import { resolveMatchKitColors } from './pitchPixelSprites';
import { josa } from '../utils/josa';
import { formatManagerTitle } from '../utils/managerTitle';

export const MATCHDAY_WALKIN_STORAGE_KEY = 'rtt_matchday_walkin_mode_v1';

export const MATCHDAY_MAP_WIDTH = CAMPUS_MAP_WIDTH; // 40
export const MATCHDAY_MAP_HEIGHT = CAMPUS_MAP_HEIGHT; // 20
export const MATCHDAY_LOGICAL_WIDTH = CAMPUS_LOGICAL_WIDTH; // 640
export const MATCHDAY_LOGICAL_HEIGHT = CAMPUS_LOGICAL_HEIGHT; // 320

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hashStr(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function facingToDir(dx: number, dy: number): ClubhouseDirection {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

/** v15.8 no choice saved: the room opens for the first match of a career and for big matches only. */
export function loadMatchdayWalkinMode(): MatchdayWalkinMode {
  if (typeof window === 'undefined') return 'spotlight_only';
  try {
    const raw = window.localStorage.getItem(MATCHDAY_WALKIN_STORAGE_KEY);
    if (raw === 'all' || raw === 'spotlight_only' || raw === 'off') {
      return raw;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'spotlight_only';
}

export function saveMatchdayWalkinMode(mode: MatchdayWalkinMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MATCHDAY_WALKIN_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

export function shouldUseMatchdayWalkin(params: {
  mode: MatchdayWalkinMode;
  isSpotlight?: boolean;
  isKnockoutOrCup?: boolean;
  /** the very first match of a new career: the room is shown once */
  isFirstMatch?: boolean;
  isStoryMode?: boolean;
  isMultiplayer?: boolean;
}): boolean {
  if (params.isStoryMode || params.isMultiplayer || params.mode === 'off') {
    return false;
  }
  if (params.mode === 'spotlight_only') {
    return Boolean(params.isSpotlight || params.isKnockoutOrCup || params.isFirstMatch);
  }
  return true;
}

export function resolveMatchdayVenueTheme(params: {
  isHome: boolean;
  isFinal?: boolean;
}): MatchdayVenueTheme {
  if (params.isFinal) return 'neutral_final';
  return params.isHome ? 'home' : 'away';
}

export function buildMatchdayRoomMap(
  venueTheme: MatchdayVenueTheme,
  opts: {
    userClub: { name: string; primaryColor: string; secondaryColor: string };
    opponentClub: Club;
    competitionLabel?: string;
  },
): MatchdayMapData {
  const W = MATCHDAY_MAP_WIDTH;
  const H = MATCHDAY_MAP_HEIGHT;
  const ground: GroundTileId[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, (): GroundTileId => 'locker_rubber'),
  );
  const collision: boolean[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => false),
  );

  // Fill left locker room (0..19) & right stadium tunnel (21..39)
  for (let ty = 0; ty < H; ty += 1) {
    for (let tx = 0; tx < W; tx += 1) {
      if (tx < 20) {
        ground[ty][tx] = 'locker_rubber';
      } else if (tx === 20) {
        if (ty >= 8 && ty <= 11) {
          ground[ty][tx] = 'tunnel_carpet';
        } else {
          ground[ty][tx] = ty === 0 || ty === H - 1 ? 'wall_top' : 'tunnel_pillar';
          collision[ty][tx] = true;
        }
      } else if (tx >= 36 && tx <= 38 && ty >= 7 && ty <= 12) {
        ground[ty][tx] =
          tx === 36
            ? 'grass_line_v'
            : (tx + ty) % 2 === 0
              ? 'grass_light'
              : 'grass_dark';
      } else {
        ground[ty][tx] =
          ty >= 8 && ty <= 11 && tx >= 21 && tx <= 35
            ? 'tunnel_carpet'
            : 'tunnel_floor';
      }
    }
  }

  // Outer perimeter architectural stadium slate walls & glowing club LED coves (zero daytime windows)
  for (let tx = 0; tx < W; tx += 1) {
    ground[0][tx] = 'wall_top';
    collision[0][tx] = true;
    ground[1][tx] = tx === 20 ? 'tunnel_pillar' : 'stadium_wall_upper';
    collision[1][tx] = true;
    ground[2][tx] = tx === 20 ? 'tunnel_pillar' : 'stadium_wall_lower';
    collision[2][tx] = true;

    ground[H - 1][tx] = 'wall_top';
    collision[H - 1][tx] = true;
  }

  for (let ty = 0; ty < H; ty += 1) {
    collision[ty][0] = true;
    if (ty >= 3 && ty < H - 1) {
      ground[ty][0] = 'wall_top';
    }
    collision[ty][W - 1] = true;
    if (ty >= 3 && ty < H - 1) {
      ground[ty][W - 1] =
        ty >= 7 && ty <= 12
          ? (W - 1 + ty) % 2 === 0
            ? 'grass_light'
            : 'grass_dark'
          : 'wall_top';
    }
  }

  const props: PropPlacement[] = [
    // Locker room back wall luxury architectural furnishings
    {
      id: 'md_locker_banner_1',
      kind: 'club_banner',
      tx: 4,
      ty: 1,
      wTiles: 1,
      hTiles: 1,
      footY: 32,
      solid: false,
      zone: 'locker',
    },
    {
      id: 'md_locker_banner_2',
      kind: 'club_banner',
      tx: 16,
      ty: 1,
      wTiles: 1,
      hTiles: 1,
      footY: 32,
      solid: false,
      zone: 'locker',
    },
    {
      id: 'md_locker_bank_1',
      kind: 'locker_bank',
      tx: 2,
      ty: 2,
      wTiles: 5,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_whiteboard',
      kind: 'tactical_whiteboard',
      tx: 7,
      ty: 2,
      wTiles: 4,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_tactics_tv',
      kind: 'tactics_tv',
      tx: 11,
      ty: 2,
      wTiles: 3,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_locker_bank_2',
      kind: 'locker_bank',
      tx: 14,
      ty: 2,
      wTiles: 5,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'locker',
    },
    // Locker dressing benches, hydration station & equipment trunk
    {
      id: 'md_bench_top_l',
      kind: 'locker_bench',
      tx: 3,
      ty: 6,
      wTiles: 3,
      hTiles: 1,
      footY: 112,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_bench_top_r',
      kind: 'locker_bench',
      tx: 13,
      ty: 6,
      wTiles: 3,
      hTiles: 1,
      footY: 112,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_bench_bot_l',
      kind: 'locker_bench',
      tx: 3,
      ty: 15,
      wTiles: 3,
      hTiles: 1,
      footY: 256,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_bench_bot_r',
      kind: 'locker_bench',
      tx: 13,
      ty: 15,
      wTiles: 3,
      hTiles: 1,
      footY: 256,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_cooler',
      kind: 'water_cooler',
      tx: 18,
      ty: 5,
      wTiles: 1,
      hTiles: 1,
      footY: 96,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_kit_trunk',
      kind: 'kit_trunk',
      tx: 1,
      ty: 16,
      wTiles: 2,
      hTiles: 1,
      footY: 272,
      solid: true,
      zone: 'locker',
    },
    {
      id: 'md_ball_rack',
      kind: 'ball_rack',
      tx: 18,
      ty: 16,
      wTiles: 1,
      hTiles: 1,
      footY: 272,
      solid: true,
      zone: 'locker',
    },
    // Stadium tunnel architectural LED pylons & press/broadcast media backdrop
    {
      id: 'md_tunnel_media',
      kind: 'tunnel_media_board',
      tx: 26,
      ty: 1,
      wTiles: 4,
      hTiles: 2,
      footY: 48,
      solid: false,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_banner_1',
      kind: venueTheme === 'neutral_final' ? 'split_final_banner' : 'club_banner',
      tx: 24,
      ty: 1,
      wTiles: 1,
      hTiles: 1,
      footY: 32,
      solid: false,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_banner_2',
      kind: venueTheme === 'neutral_final' ? 'split_final_banner' : 'club_banner',
      tx: 31,
      ty: 1,
      wTiles: 1,
      hTiles: 1,
      footY: 32,
      solid: false,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_pylon_1',
      kind: 'tunnel_led_pylon',
      tx: 22,
      ty: 2,
      wTiles: 1,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_pylon_2',
      kind: 'tunnel_led_pylon',
      tx: 34,
      ty: 2,
      wTiles: 1,
      hTiles: 2,
      footY: 64,
      solid: true,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_pylon_3',
      kind: 'tunnel_led_pylon',
      tx: 22,
      ty: 16,
      wTiles: 1,
      hTiles: 2,
      footY: 288,
      solid: true,
      zone: 'pitch',
    },
    {
      id: 'md_tunnel_pylon_4',
      kind: 'tunnel_led_pylon',
      tx: 34,
      ty: 16,
      wTiles: 1,
      hTiles: 2,
      footY: 288,
      solid: true,
      zone: 'pitch',
    },
  ];

  if (venueTheme === 'neutral_final') {
    props.push({
      id: 'md_trophy_plinth',
      kind: 'trophy_plinth',
      tx: 27,
      ty: 4,
      wTiles: 3,
      hTiles: 3,
      footY: 112,
      solid: true,
      zone: 'pitch',
    });
  }

  for (const prop of props) {
    if (!prop.solid) continue;
    for (let dy = 0; dy < prop.hTiles; dy += 1) {
      for (let dx = 0; dx < prop.wTiles; dx += 1) {
        const tx = prop.tx + dx;
        const ty = prop.ty + dy;
        // Top row of 2-tile tall lockers/whiteboard overlaps wall face; keep footprint clean
        if (ty >= 3 && ty < H - 1 && tx >= 1 && tx < W - 1) {
          collision[ty][tx] = true;
        }
      }
    }
  }

  const overhead: OverheadPlacement[] = [
    {
      id: 'md_tunnel_arch',
      kind: 'door_arch',
      tx: 20,
      ty: 7,
      wTiles: 1,
      hTiles: 1,
      zone: 'locker',
    },
    {
      id: 'md_exit_arch',
      kind: 'door_arch',
      tx: 36,
      ty: 6,
      wTiles: 3,
      hTiles: 1,
      zone: 'pitch',
    },
  ];

  const triggers: MatchdayTrigger[] = [
    {
      id: 'matchday_whiteboard',
      zone: 'locker_room',
      tx: 9,
      ty: 3,
      interactTx: 9,
      interactTy: 5,
      label: '전술 보드',
      subtitle: '누르거나 다가가면 전술실이 열립니다',
    },
    {
      id: 'pitch_exit',
      zone: 'stadium_tunnel',
      tx: 37,
      ty: 10,
      interactTx: 37,
      interactTy: 10,
      label: '⚽ 그라운드로 나가기',
      subtitle: '터널 끝까지 걸어가면 킥오프',
    },
  ];

  if (venueTheme === 'neutral_final') {
    triggers.push({
      id: 'trophy_plinth',
      zone: 'stadium_tunnel',
      tx: 28,
      ty: 5,
      interactTx: 28,
      interactTy: 7,
      label: '🏆 우승 트로피',
      subtitle: `${opts.competitionLabel ?? '결승'} 우승 트로피 가까이 보기`,
    });
  }

  const lockerPrimary = opts.userClub.primaryColor;
  const lockerSecondary = opts.userClub.secondaryColor;
  const tunnelPrimary =
    venueTheme === 'home'
      ? opts.userClub.primaryColor
      : opts.opponentClub.primaryColor;
  const tunnelSecondary =
    venueTheme === 'home'
      ? opts.userClub.secondaryColor
      : opts.opponentClub.secondaryColor;

  const stadiumBannerTitle =
    venueTheme === 'neutral_final'
      ? `${[opts.competitionLabel, '결승'].filter(Boolean).join(' ')} · 중립 구장`
      : venueTheme === 'away'
        ? `${opts.opponentClub.name} 원정 터널`
        : `${opts.userClub.name} 홈 터널`;

  return {
    venueTheme,
    width: W,
    height: H,
    tileSize: CLUBHOUSE_TILE_SIZE,
    spawn: { tx: 6, ty: 10 },
    lockerPrimary,
    lockerSecondary,
    tunnelPrimary,
    tunnelSecondary,
    stadiumBannerTitle,
    layers: {
      ground,
      props,
      overhead,
      collision,
      triggers,
    },
  };
}

function buildStarterPreMatchQuote(params: {
  player: Player;
  slotIdx: number;
  isFinal: boolean;
  isHome: boolean;
  opponentName: string;
  spotlight: BigMatchSpotlightInfo | null;
  season: GameState['season'];
}): string {
  const { player, slotIdx, isFinal, isHome, opponentName, spotlight, season } =
    params;
  if (isFinal) {
    const finalLines = [
      '감독님, 끝나고 저 트로피 같이 드시죠.',
      '결승은 공기가 다르네요. 다 쏟고 나오겠습니다.',
      '여기까지 왔는데 빈손으로는 못 돌아가죠.',
      '어젯밤엔 잠이 잘 안 왔습니다. 다들 그랬을 겁니다.',
    ];
    return finalLines[slotIdx % finalLines.length];
  }
  if (spotlight?.mvpDuel?.userPlayer.playerId === player.id) {
    return `오늘 ${opponentName} 에이스랑 붙네요. 지고 싶지 않습니다.`;
  }
  if (spotlight && slotIdx === 0) {
    return '큰 경기네요. 처음 10분부터 집중하겠습니다.';
  }
  const cond = season?.playerConditions?.[player.id];
  if (cond && getMoraleTier(cond.morale) === 'ecstatic') {
    return player.position === 'FW'
      ? '요즘 축구가 재밌습니다. 오늘 한 골 넣고 싶네요.'
      : '요즘 훈련장 나오는 길이 즐겁습니다. 오늘도 제 몫 하겠습니다.';
  }
  if (!isHome && slotIdx === 1) {
    return `${opponentName} 원정이라 시끄럽겠지만, 하던 대로 하면 됩니다.`;
  }
  const pool = [
    '몸 다 풀었습니다. 휘슬만 기다리고 있어요.',
    '전술판에서 제 자리 다시 확인했습니다. 바로 뛰면 됩니다.',
    '오늘 이기고 팬들한테 인사하러 가시죠.',
    '벤치까지 목소리가 큽니다. 느낌 좋은데요.',
  ];
  return pool[hashStr(player.id) % pool.length];
}

function buildOpponentStarterQuote(params: {
  player: Player;
  isSpotlightRival: boolean;
  isFinal: boolean;
  isHome: boolean;
  userClubName: string;
  spotlight: BigMatchSpotlightInfo | null;
}): string {
  const {
    player,
    isSpotlightRival,
    isFinal,
    isHome,
    userClubName,
    spotlight,
  } = params;
  if (isSpotlightRival && spotlight?.tag === 'revenge') {
    // a player who picked another club over us never wore our shirt
    if (spotlight.revengePlayers?.find((r) => r.playerId === player.id)?.reason === 'hijacked') {
      return `그때 ${userClubName} 제안을 거절했죠. 후회는 없습니다.`;
    }
    return `친정팀 ${josa(userClubName, '과/와')} 붙네요. 봐줄 생각은 없습니다.`;
  }
  if (isSpotlightRival && spotlight?.tag === 'mvp_duel') {
    return '이번 라운드 최고 선수는 오늘 여기서 가려집니다.';
  }
  if (isFinal) {
    const finalLines = [
      '우승컵 앞까지 와서 물러설 생각은 없습니다.',
      '여기까지 온 건 서로 마찬가지죠. 오늘은 우리가 듭니다.',
      '결승인데 긴 말이 필요합니까. 그라운드에서 보죠.',
    ];
    return finalLines[hashStr(`final:${player.id}`) % finalLines.length];
  }
  if (isHome && hashStr(`away:${player.id}`) % 2 === 0) {
    return `${userClubName} 원정이라고 물러설 생각은 없습니다.`;
  }
  const pool = [
    '90분 내내 따라붙겠습니다. 편하게는 못 뛰실 겁니다.',
    '그쪽 경기 영상은 다 봤습니다. 준비는 끝났어요.',
    '말보다 경기로 얘기하시죠.',
  ];
  return pool[hashStr(`opp:${player.id}`) % pool.length];
}

export function createMatchdayRoomWorld(params: {
  state: GameState;
  opponentClub: Club;
  opponentRoster: Player[];
  isHome: boolean;
  isFinal?: boolean;
  competitionLabel: string;
  roundLabel: string;
  spotlight?: BigMatchSpotlightInfo | null;
}): MatchdayRoomWorld {
  const {
    state,
    opponentClub,
    opponentRoster,
    isHome,
    isFinal = false,
    competitionLabel,
    roundLabel,
    spotlight = null,
  } = params;

  const venueTheme = resolveMatchdayVenueTheme({ isHome, isFinal });
  const map = buildMatchdayRoomMap(venueTheme, {
    userClub: state.userClub,
    opponentClub,
    competitionLabel,
  });

  const npcs: MatchdayNpcEntity[] = [];

  // The kits both sides walk out in: the visitors change when the colours clash, as on the pitch
  const hosts = isHome ? state.userClub : opponentClub;
  const visitors = isHome ? opponentClub : state.userClub;
  const matchKits = resolveMatchKitColors(
    hosts.primaryColor,
    hosts.secondaryColor,
    visitors.primaryColor,
    visitors.secondaryColor,
  );
  const userKit = isHome ? matchKits.home : matchKits.away;
  const opponentKit = isHome ? matchKits.away : matchKits.home;

  // 1) Left Locker Room: 6~8 real user starters in matchday kit (outside main ty=9..11 walkway)
  // the eleven who kick off: a man who is out sits this one at home, his cover changes here instead
  const userStarters = coverUnavailableStarters({
    starters: state.starters,
    bench: state.bench,
    conditionMap: state.season?.playerConditions,
    formation: state.formation,
    managerTraitId: state.manager?.traitId ?? null,
  })
    .starters.filter((p): p is Player => Boolean(p))
    .slice(0, 8);
  const starterSlots: ReadonlyArray<{
    tx: number;
    ty: number;
    dir: ClubhouseDirection;
  }> = [
    { tx: 3, ty: 8, dir: 'right' },
    { tx: 11, ty: 6, dir: 'down' },
    { tx: 8, ty: 13, dir: 'up' },
    { tx: 15, ty: 8, dir: 'left' },
    { tx: 15, ty: 13, dir: 'up' },
    { tx: 5, ty: 14, dir: 'up' },
    { tx: 11, ty: 14, dir: 'up' },
    { tx: 17, ty: 7, dir: 'down' },
  ];

  for (let i = 0; i < Math.min(userStarters.length, starterSlots.length); i += 1) {
    const p = userStarters[i];
    const slot = starterSlots[i];
    const center = tileToPixelCenter(slot.tx, slot.ty);
    npcs.push({
      id: `md_user_${p.id}`,
      role: 'user_starter',
      name: p.name,
      positionLabel: p.position,
      player: p,
      clubPrimary: userKit.primary,
      clubSecondary: userKit.secondary,
      clubShorts: userKit.shorts,
      zone: 'locker_room',
      x: center.x,
      y: center.y,
      homeX: center.x,
      homeY: center.y,
      dir: slot.dir,
      animPhase: (i * 1.1) % (Math.PI * 2),
      isSpotlightRival: false,
      isMvpDuelTarget: spotlight?.mvpDuel?.userPlayer.playerId === p.id,
      quote: buildStarterPreMatchQuote({
        player: p,
        slotIdx: i,
        isFinal,
        isHome,
        opponentName: opponentClub.shortName,
        spotlight,
        season: state.season,
      }),
    });
  }

  // 2) Right Stadium Tunnel: Opponent Manager (from aiManagers.ts) + 3~4 real Opponent Starters
  const oppManager = getClubManager(opponentClub);
  const coachPos = tileToPixelCenter(25, 7);
  npcs.push({
    id: `md_opp_coach_${opponentClub.id}`,
    role: 'opponent_manager',
    name: formatManagerTitle(oppManager.name),
    positionLabel: `${opponentClub.shortName} 감독`,
    player: null,
    coachProfile: oppManager,
    clubPrimary: opponentClub.primaryColor,
    clubSecondary: opponentClub.secondaryColor,
    zone: 'stadium_tunnel',
    x: coachPos.x,
    y: coachPos.y,
    homeX: coachPos.x,
    homeY: coachPos.y,
    dir: 'left',
    animPhase: 0.4,
    isSpotlightRival: Boolean(spotlight),
    isMvpDuelTarget: false,
    quote: isFinal
      ? '결승에서 뵙네요. 좋은 경기 합시다.'
      : isHome
        ? `원정이지만 ${opponentClub.shortName} 축구 그대로 하겠습니다.`
        : '우리 홈에 잘 오셨습니다. 그래도 그냥 보내 드릴 생각은 없습니다.',
  });

  const spotlightRivalId =
    spotlight?.revengePlayers?.[0]?.playerId ??
    spotlight?.mvpDuel?.opponentPlayer.playerId ??
    spotlight?.opponentAce?.playerId ??
    null;

  const sortedOppStarters = [...opponentRoster].sort((a, b) => {
    if (spotlightRivalId) {
      if (a.id === spotlightRivalId && b.id !== spotlightRivalId) return -1;
      if (b.id === spotlightRivalId && a.id !== spotlightRivalId) return 1;
    }
    return b.ovr - a.ovr;
  });

  const tunnelSlots: ReadonlyArray<{
    tx: number;
    ty: number;
    dir: ClubhouseDirection;
  }> = [
    { tx: 24, ty: 13, dir: 'left' }, // Front spotlight / rival showcase position
    { tx: 27, ty: 14, dir: 'up' },
    { tx: 31, ty: 13, dir: 'up' },
    { tx: 33, ty: 7, dir: 'down' },
  ];

  const pickedOpps = sortedOppStarters.slice(0, Math.min(4, tunnelSlots.length));
  for (let i = 0; i < pickedOpps.length; i += 1) {
    const p = pickedOpps[i];
    const slot = tunnelSlots[i];
    const center = tileToPixelCenter(slot.tx, slot.ty);
    const isRival =
      Boolean(spotlightRivalId && p.id === spotlightRivalId) ||
      Boolean(spotlight && i === 0);
    npcs.push({
      id: `md_opp_${p.id}`,
      role: 'opponent_starter',
      name: p.name,
      positionLabel: `${opponentClub.shortName} ${p.position}`,
      player: p,
      clubPrimary: opponentKit.primary,
      clubSecondary: opponentKit.secondary,
      clubShorts: opponentKit.shorts,
      zone: 'stadium_tunnel',
      x: center.x,
      y: center.y,
      homeX: center.x,
      homeY: center.y,
      dir: slot.dir,
      animPhase: (i * 0.9) % (Math.PI * 2),
      isSpotlightRival: isRival,
      isMvpDuelTarget: spotlight?.mvpDuel?.opponentPlayer.playerId === p.id,
      quote: buildOpponentStarterQuote({
        player: p,
        isSpotlightRival: isRival,
        isFinal,
        isHome,
        userClubName: state.userClub.shortName,
        spotlight,
      }),
    });
  }

  const spawnPx = tileToPixelCenter(map.spawn.tx, map.spawn.ty);

  return {
    map,
    context: {
      venueTheme,
      isHome,
      isFinal,
      competitionLabel,
      roundLabel,
      userClubName: state.userClub.name,
      opponentClubName: opponentClub.name,
      opponentShortName: opponentClub.shortName,
      stadiumTitle: map.stadiumBannerTitle,
      spotlightTitle: spotlight?.headline ?? null,
      spotlightBadge: spotlight
        ? `${spotlight.icon} ${spotlight.badgeLabel}`
        : null,
    },
    manager: {
      x: spawnPx.x,
      y: spawnPx.y,
      dir: 'right',
      animPhase: 0,
      isMoving: false,
      stepSfxTimer: 0,
      zone: 'locker_room',
      path: [],
      pathIndex: 0,
      targetRingTile: null,
      targetRingTimer: 0,
      pendingInteraction: null,
    },
    npcs,
    spotlight,
    timeSec: 0,
  };
}

function isPointWalkable(map: MatchdayMapData, px: number, py: number): boolean {
  const { tx, ty } = pixelToTile(px, py);
  if (tx < 0 || tx >= map.width || ty < 0 || ty >= map.height) return false;
  return !map.layers.collision[ty][tx];
}

export function findMatchdayGridPath(
  map: MatchdayMapData,
  start: GridPoint,
  goal: GridPoint,
): GridPoint[] {
  return findGridPath(map, start, goal);
}

export function commandMatchdayManagerMoveToPixel(
  world: MatchdayRoomWorld,
  worldX: number,
  worldY: number,
): boolean {
  const map = world.map;
  const start = pixelToTile(world.manager.x, world.manager.y);

  // 1) Clicking near an NPC walks beside them and opens dialogue
  let clickedNpc: MatchdayNpcEntity | null = null;
  let bestNpcD = 20;
  for (const npc of world.npcs) {
    const d = Math.hypot(npc.x - worldX, npc.y - 8 - worldY);
    if (d <= bestNpcD) {
      bestNpcD = d;
      clickedNpc = npc;
    }
  }
  if (clickedNpc) {
    const nt = pixelToTile(clickedNpc.x, clickedNpc.y);
    const goal = findNearestWalkableTile(map, nt, start);
    if (goal) {
      const path = findGridPath(map, start, goal);
      if (path.length > 0 || (start.tx === goal.tx && start.ty === goal.ty)) {
        world.manager.path = path;
        world.manager.pathIndex = 0;
        world.manager.targetRingTile = goal;
        world.manager.targetRingTimer = 0.55;
        world.manager.pendingInteraction = { kind: 'npc', npcId: clickedNpc.id };
        return true;
      }
    }
  }

  // 2) Clicking near a trigger walks to its interaction tile
  const clickTile = pixelToTile(worldX, worldY);
  let clickedTrigger: MatchdayTrigger | null = null;
  for (const trig of map.layers.triggers) {
    const td = Math.hypot(trig.tx - clickTile.tx, trig.ty - clickTile.ty);
    const idist = Math.hypot(
      trig.interactTx - clickTile.tx,
      trig.interactTy - clickTile.ty,
    );
    if (td <= 1.8 || idist <= 1.3) {
      clickedTrigger = trig;
      break;
    }
  }
  if (clickedTrigger) {
    const goal = {
      tx: clickedTrigger.interactTx,
      ty: clickedTrigger.interactTy,
    };
    const path = findGridPath(map, start, goal);
    if (path.length > 0 || (start.tx === goal.tx && start.ty === goal.ty)) {
      world.manager.path = path;
      world.manager.pathIndex = 0;
      world.manager.targetRingTile = goal;
      world.manager.targetRingTimer = 0.55;
      world.manager.pendingInteraction = {
        kind: 'trigger',
        triggerId: clickedTrigger.id,
      };
      return true;
    }
  }

  // 3) Free A* walk to clicked floor tile
  const goal = findNearestWalkableTile(map, clickTile, start);
  if (!goal) return false;
  const path = findGridPath(map, start, goal);
  world.manager.path = path;
  world.manager.pathIndex = 0;
  world.manager.targetRingTile = goal;
  world.manager.targetRingTimer = 0.5;
  world.manager.pendingInteraction = null;
  return true;
}

export function commandMatchdayManagerMoveToTrigger(
  world: MatchdayRoomWorld,
  triggerId: MatchdayTriggerId,
): boolean {
  const trig = world.map.layers.triggers.find((t) => t.id === triggerId);
  if (!trig) return false;
  const px = tileToPixelCenter(trig.interactTx, trig.interactTy);
  const start = pixelToTile(world.manager.x, world.manager.y);
  const goal = { tx: trig.interactTx, ty: trig.interactTy };
  const path = findGridPath(world.map, start, goal);
  if (path.length === 0 && (start.tx !== goal.tx || start.ty !== goal.ty)) {
    return false;
  }
  world.manager.path = path;
  world.manager.pathIndex = 0;
  world.manager.targetRingTile = tileToPixelCenter(trig.interactTx, trig.interactTy)
    ? goal
    : null;
  world.manager.targetRingTimer = 0.55;
  world.manager.pendingInteraction = { kind: 'trigger', triggerId };
  if (Math.hypot(px.x - world.manager.x, px.y - world.manager.y) < 3) {
    world.manager.path = [];
    world.manager.pathIndex = 0;
  }
  return true;
}

export function findNearestMatchdayInteractable(
  world: MatchdayRoomWorld,
): MatchdayPendingInteraction | null {
  const mx = world.manager.x;
  const my = world.manager.y;

  let best: { dist: number; item: MatchdayPendingInteraction } | null = null;

  for (const trig of world.map.layers.triggers) {
    const center = tileToPixelCenter(trig.interactTx, trig.interactTy);
    const d = Math.hypot(center.x - mx, center.y - my);
    if (d <= 36 && (!best || d < best.dist)) {
      best = { dist: d, item: { kind: 'trigger', triggerId: trig.id } };
    }
  }

  for (const npc of world.npcs) {
    const d = Math.hypot(npc.x - mx, npc.y - my);
    if (d <= 36 && (!best || d < best.dist)) {
      best = { dist: d, item: { kind: 'npc', npcId: npc.id } };
    }
  }

  return best?.item ?? null;
}

/**
 * Computes unobstructed world-pixel anchor coordinates for a matchday trigger's
 * floating HTML badge so large showcase props (e.g. 48x48 trophy plinth, 4x2 tactical board)
 * remain 100% visible beneath their label.
 */
export function computeMatchdayTriggerTagAnchor(
  map: MatchdayMapData,
  trigger: MatchdayTrigger,
): { worldX: number; worldY: number; anchorBelow: boolean } {
  if (trigger.id === 'trophy_plinth') {
    const prop = map.layers.props.find((p) => p.kind === 'trophy_plinth');
    if (prop) {
      return {
        worldX: (prop.tx + prop.wTiles / 2) * CLUBHOUSE_TILE_SIZE,
        worldY: prop.ty * CLUBHOUSE_TILE_SIZE - 4,
        anchorBelow: false,
      };
    }
  }
  if (trigger.id === 'matchday_whiteboard') {
    const prop = map.layers.props.find((p) => p.id === 'md_whiteboard');
    if (prop) {
      return {
        worldX: (prop.tx + prop.wTiles / 2) * CLUBHOUSE_TILE_SIZE,
        worldY: (prop.ty + prop.hTiles) * CLUBHOUSE_TILE_SIZE + 2,
        anchorBelow: true,
      };
    }
  }
  return {
    worldX: (trigger.tx + 0.5) * CLUBHOUSE_TILE_SIZE,
    worldY: trigger.ty * CLUBHOUSE_TILE_SIZE - 4,
    anchorBelow: false,
  };
}

export type MatchdayKeyAction =
  | { kind: 'close_trophy_notice' }
  | { kind: 'close_tactics' }
  | { kind: 'confirm_bubble' }
  | { kind: 'close_room' }
  | { kind: 'interact_nearest' }
  | { kind: 'none' };

export interface ResolveMatchdayKeyInput {
  key: string;
  code?: string;
  repeat?: boolean;
  enteringFade: boolean;
  tacticsOpen: boolean;
  trophyNoticeOpen: boolean;
  hasActiveBubble: boolean;
}

/** Recognizes Space / Enter / E reliably even when Korean IME sets `key === 'Process'`. */
export function isConfirmOrInteractKey(key: string, code?: string): boolean {
  const k = key.toLowerCase();
  const c = code ?? '';
  return (
    c === 'Space' ||
    k === ' ' ||
    k === 'spacebar' ||
    c === 'Enter' ||
    c === 'NumpadEnter' ||
    k === 'enter' ||
    c === 'KeyE' ||
    k === 'e'
  );
}

/** Pure keyboard action resolver for Matchday Locker Room & Tunnel dialogues and overlays. */
export function resolveMatchdayKeyAction(
  input: ResolveMatchdayKeyInput,
): MatchdayKeyAction {
  const k = input.key.toLowerCase();
  const isEsc = k === 'escape' || input.code === 'Escape';
  const isConfirm = isConfirmOrInteractKey(input.key, input.code);

  if (input.enteringFade) return { kind: 'none' };

  if (input.trophyNoticeOpen) {
    if (isEsc || (isConfirm && !input.repeat)) {
      return { kind: 'close_trophy_notice' };
    }
    return { kind: 'none' };
  }

  if (input.tacticsOpen) {
    if (isEsc) {
      return { kind: 'close_tactics' };
    }
    return { kind: 'none' };
  }

  if (input.hasActiveBubble) {
    if (isEsc || (isConfirm && !input.repeat)) {
      return { kind: 'confirm_bubble' };
    }
    return { kind: 'none' };
  }

  if (isEsc) return { kind: 'close_room' };
  if (isConfirm && !input.repeat) return { kind: 'interact_nearest' };
  return { kind: 'none' };
}

export interface StepMatchdayResult {
  arrivedInteraction: MatchdayPendingInteraction | null;
  pitchExitTriggered: boolean;
  footstepSurface: 'locker' | 'tunnel' | null;
  zoneChanged: MatchdayZoneId | null;
}

export function stepMatchdayRoomWorld(
  world: MatchdayRoomWorld,
  input: { moveX: number; moveY: number },
  dtRaw: number,
): StepMatchdayResult {
  const dt = Math.min(0.05, Math.max(0, dtRaw));
  world.timeSec += dt;

  const mgr = world.manager;
  const map = world.map;
  const speed = 88;
  let arrivedInteraction: MatchdayPendingInteraction | null = null;
  let pitchExitTriggered = false;
  let footstepSurface: 'locker' | 'tunnel' | null = null;

  if (mgr.targetRingTimer > 0) {
    mgr.targetRingTimer = Math.max(0, mgr.targetRingTimer - dt);
    if (mgr.targetRingTimer <= 0) {
      mgr.targetRingTile = null;
    }
  }

  // Subtle idle breathing / stance animation for tunnel & locker NPCs
  for (const npc of world.npcs) {
    npc.animPhase = (npc.animPhase + dt * 2.2) % (Math.PI * 2);
  }

  const hasManual =
    Math.abs(input.moveX) > 0.08 || Math.abs(input.moveY) > 0.08;
  let vx = 0;
  let vy = 0;

  if (hasManual) {
    mgr.path = [];
    mgr.pathIndex = 0;
    mgr.pendingInteraction = null;
    const len = Math.hypot(input.moveX, input.moveY) || 1;
    vx = (input.moveX / len) * speed;
    vy = (input.moveY / len) * speed;
  } else if (mgr.path.length > 0 && mgr.pathIndex < mgr.path.length) {
    const node = mgr.path[mgr.pathIndex];
    const targetPx = tileToPixelCenter(node.tx, node.ty);
    const dx = targetPx.x - mgr.x;
    const dy = targetPx.y - mgr.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 2.6) {
      mgr.x = targetPx.x;
      mgr.y = targetPx.y;
      mgr.pathIndex += 1;
      if (mgr.pathIndex >= mgr.path.length) {
        mgr.path = [];
        mgr.pathIndex = 0;
        if (mgr.pendingInteraction) {
          arrivedInteraction = mgr.pendingInteraction;
          mgr.pendingInteraction = null;
          if (
            arrivedInteraction.kind === 'trigger' &&
            arrivedInteraction.triggerId === 'pitch_exit'
          ) {
            pitchExitTriggered = true;
          }
        }
      }
    } else {
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    }
  } else if (mgr.pendingInteraction) {
    arrivedInteraction = mgr.pendingInteraction;
    mgr.pendingInteraction = null;
    if (
      arrivedInteraction.kind === 'trigger' &&
      arrivedInteraction.triggerId === 'pitch_exit'
    ) {
      pitchExitTriggered = true;
    }
  }

  const moving = Math.hypot(vx, vy) > 1;
  mgr.isMoving = moving;

  if (moving) {
    mgr.dir = facingToDir(vx, vy);
    mgr.animPhase = (mgr.animPhase + dt * 9.5) % (Math.PI * 2);

    const nextX = clamp(
      mgr.x + vx * dt,
      CLUBHOUSE_TILE_SIZE,
      MATCHDAY_LOGICAL_WIDTH - CLUBHOUSE_TILE_SIZE,
    );
    const nextY = clamp(
      mgr.y + vy * dt,
      CLUBHOUSE_TILE_SIZE * 3,
      MATCHDAY_LOGICAL_HEIGHT - CLUBHOUSE_TILE_SIZE,
    );

    if (isPointWalkable(map, nextX, mgr.y)) {
      mgr.x = nextX;
    }
    if (isPointWalkable(map, mgr.x, nextY)) {
      mgr.y = nextY;
    }

    mgr.stepSfxTimer -= dt;
    if (mgr.stepSfxTimer <= 0) {
      mgr.stepSfxTimer = 0.25;
      footstepSurface = mgr.zone === 'stadium_tunnel' ? 'tunnel' : 'locker';
    }
  } else {
    mgr.stepSfxTimer = 0.04;
  }

  // Zone tracking & automatic pitch exit detection upon stepping onto green pitch threshold
  const curTile = pixelToTile(mgr.x, mgr.y);
  const nextZone: MatchdayZoneId =
    curTile.tx >= 20 ? 'stadium_tunnel' : 'locker_room';
  let zoneChanged: MatchdayZoneId | null = null;
  if (nextZone !== mgr.zone) {
    mgr.zone = nextZone;
    zoneChanged = nextZone;
  }

  if (
    !pitchExitTriggered &&
    curTile.tx >= 36 &&
    curTile.ty >= 7 &&
    curTile.ty <= 12
  ) {
    pitchExitTriggered = true;
  }

  return {
    arrivedInteraction,
    pitchExitTriggered,
    footstepSurface,
    zoneChanged,
  };
}
