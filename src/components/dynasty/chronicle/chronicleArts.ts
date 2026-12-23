import { sceneInks } from '../../common/pixelEventScenes/sceneArts';
import type { SceneArt } from '../../common/pixelEventScenes/sceneTypes';
import { guardClubKitContrast } from '../../common/PixelManagerAvatar';
import { resolveMeetingKits, type ClubKitColors, type MatchKit } from '../../../engine/playerArtIdentity';
import { mixHex } from '../../../engine/clubhousePixelAtlas';
import { colorDistanceHex } from '../../../engine/pitchPixelSprites';
import type { ChronicleCardId, ChronicleSceneFacts } from '../../../types/chronicle';
import { BARGAIN } from './sceneBargain';
import { BIG_GAME, BIG_GAME_WON } from './sceneBigGame';
import { CLASSIC, CLASSIC_AWAY, CLASSIC_NEUTRAL } from './sceneClassic';
import { EX_PLAYER, EX_PLAYER_AWAY } from './sceneExPlayer';
import { FLOP, FLOP_WORN } from './sceneFlop';
import { HOMEGROWN } from './sceneHomegrown';
import { LATE_HERO, LATE_HERO_AWAY, LATE_HERO_NEUTRAL, stadiumClock } from './sceneLateHero';
import { NIGHTMARE, NIGHTMARE_AWAY, NIGHTMARE_NEUTRAL } from './sceneNightmare';
import { ONE_CLUB, ONE_CLUB_WON } from './sceneOneClub';
import { RIVAL } from './sceneRival';
import { SMALL_MIRACLE, SMALL_MIRACLE_WON } from './sceneSmallMiracle';
import { UNCROWNED } from './sceneUncrowned';

/** a story as it is told when its card adds nothing: a home match, no cup, boots nobody wore */
export const CHRONICLE_ARTS: Readonly<Record<ChronicleCardId, SceneArt>> = {
  bargain: BARGAIN,
  flop: FLOP,
  late_hero: LATE_HERO,
  big_game: BIG_GAME,
  rival: RIVAL,
  ex_player: EX_PLAYER,
  homegrown: HOMEGROWN,
  one_club: ONE_CLUB,
  uncrowned: UNCROWNED,
  classic: CLASSIC,
  nightmare: NIGHTMARE,
  small_miracle: SMALL_MIRACLE,
};

export interface ChronicleVariant {
  when: 'neutral' | 'away' | 'won' | 'worn';
  art: SceneArt;
  label?: string;
}

/** The same story after a fact of its card has changed the picture. The first fact that is told counts: a final is played on nobody's ground. */
export const CHRONICLE_VARIANTS: Readonly<Partial<Record<ChronicleCardId, readonly ChronicleVariant[]>>> = {
  flop: [{ when: 'worn', art: FLOP_WORN, label: '상자 옆에 벗어 둔 축구화와 고개 숙인 선수' }],
  late_hero: [
    { when: 'neutral', art: LATE_HERO_NEUTRAL, label: '결승전 전광판 시계 아래 코너로 미끄러지는 득점 선수' },
    { when: 'away', art: LATE_HERO_AWAY },
  ],
  big_game: [{ when: 'won', art: BIG_GAME_WON, label: '우승컵과 꽃가루 앞에서 두 팔을 든 득점 선수' }],
  ex_player: [{ when: 'away', art: EX_PLAYER_AWAY }],
  one_club: [{ when: 'won', art: ONE_CLUB_WON, label: '세 시즌의 유니폼이 걸린 라커와 문에 붙은 우승 사진, 메달' }],
  classic: [
    { when: 'neutral', art: CLASSIC_NEUTRAL, label: '반으로 나뉜 관중석에서 내려다본 결승전과 입장권, 목도리' },
    { when: 'away', art: CLASSIC_AWAY },
  ],
  nightmare: [
    { when: 'neutral', art: NIGHTMARE_NEUTRAL, label: '결승에서 진 뒤 텅 빈 관중석에 홀로 앉은 감독' },
    { when: 'away', art: NIGHTMARE_AWAY, label: '패배 뒤 텅 빈 원정 경기장에 홀로 앉은 감독' },
  ],
  small_miracle: [{ when: 'won', art: SMALL_MIRACLE_WON, label: '거대한 경기장 옆 작은 관중석과 손으로 만든 우승컵을 든 팬들' }],
};

/** what the picture shows, read out by screen readers */
export const CHRONICLE_LABEL: Readonly<Record<ChronicleCardId, string>> = {
  bargain: '가격표가 달린 빈 옷걸이 옆에 새 유니폼을 입고 선 선수',
  flop: '한 번도 신지 않은 새 축구화와 고개 숙인 선수, 문밖의 빈 벤치',
  late_hero: '전광판 시계 아래 코너로 미끄러지는 득점 선수',
  big_game: '조명이 켜진 큰 경기장에서 두 팔을 든 득점 선수',
  rival: '두 드레싱룸 문 사이에 팔짱을 끼고 선 두 감독',
  ex_player: '다른 유니폼을 입고 우리 관중석을 바라보는 옛 선수',
  homegrown: '새벽 훈련장 벽에 비친 소년의 그림자와 어른이 된 선수',
  one_club: '세 시즌의 유니폼이 걸린 라커와 낡은 손목 밴드',
  uncrowned: '빈 우승컵 진열장 앞에 홀로 선 선수',
  classic: '관중석에서 내려다본 야간 경기와 입장권, 목도리',
  nightmare: '패배 뒤 텅 빈 관중석에 홀로 앉은 감독',
  small_miracle: '거대한 경기장 옆 작은 관중석과 손으로 그린 현수막을 든 팬들',
};

export interface ChroniclePicture {
  art: SceneArt;
  label: string;
  /** small extra picture between the painted back and the people */
  overlay?: SceneArt;
}

/** The picture that agrees with the facts of the card */
export function resolveChroniclePicture(id: ChronicleCardId, scene: ChronicleSceneFacts = {}): ChroniclePicture {
  const told = CHRONICLE_VARIANTS[id]?.find(({ when }) => scene[when]);
  return {
    art: told?.art ?? CHRONICLE_ARTS[id],
    label: told?.label ?? CHRONICLE_LABEL[id],
    ...(id === 'late_hero' ? { overlay: stadiumClock(scene.minute) } : {}),
  };
}

const NEUTRAL = ['#64748b', '#e2e8f0'] as const;

export interface ChronicleKits {
  /** the club colours: seats, scarves, flags */
  club: ClubKitColors;
  rival: ClubKitColors;
  /** the coat of the other coach, when it is not the colour of his room */
  rivalCoat?: ClubKitColors;
  /** what the players wore that day: the visitors change, so two shirts in one picture never clash */
  clubKit: MatchKit;
  rivalKit: MatchKit;
}

const rivalOf = (primary?: string, secondary?: string): ClubKitColors => ({ primary: primary || NEUTRAL[0], secondary: (primary && secondary) || NEUTRAL[1] });

export function chronicleKits(primary: string, secondary: string, rivalPrimary?: string, rivalSecondary?: string, away = false): ChronicleKits {
  const club = { primary, secondary };
  const rival = rivalOf(rivalPrimary, rivalSecondary);
  const day = resolveMeetingKits(club, rival, away);
  return { club, rival, clubKit: day.ours, rivalKit: day.theirs };
}

/** below this distance two club colours would light two rooms as if they were one: green and green, but not green and blue */
const ONE_COLOUR = 72;
const alike = (a: string, b: string) => colorDistanceHex(a, b) < ONE_COLOUR;

/**
 * Two dressing rooms and no single match: every club in its own colours, whatever it wore against us. Only a rival
 * with our colour gets his second one for the room, and his coach keeps the coat we know him in.
 */
export function chronicleRooms(primary: string, secondary: string, rivalPrimary?: string, rivalSecondary?: string): ChronicleKits {
  const kits = chronicleKits(primary, secondary, rivalPrimary, rivalSecondary);
  const { rival } = kits;
  if (!alike(primary, rival.primary) || alike(primary, rival.secondary)) return kits;
  return { ...kits, rival: { primary: rival.secondary, secondary: rival.primary }, rivalCoat: rival };
}

const DEEP = '#0b0d16';

/**
 * The room, our colours (P p + S s, N on a shirt, j for their light on a dark wall), the other club's (Q q R T t, #, M) and the
 * match kits of small painted players: u U our shirt and shorts, v V theirs.
 */
export function chronicleInks(art: SceneArt, { club, rival, clubKit, rivalKit }: ChronicleKits): Record<string, string> {
  const own = guardClubKitContrast(club.primary, club.secondary);
  const other = guardClubKitContrast(rival.primary, rival.secondary);
  const theirs = sceneInks(art, other.primary, other.secondary);
  const ours = sceneInks(art, own.primary, own.secondary);
  return {
    q: theirs.p, Q: theirs.P, R: theirs['+'], t: theirs.s, T: theirs.S, '#': theirs.N, M: mixHex(theirs.P, DEEP, 0.72),
    u: clubKit.primary, U: clubKit.shorts, v: rivalKit.primary, V: rivalKit.shorts,
    ...ours, j: mixHex(ours.P, DEEP, 0.72),
  };
}
