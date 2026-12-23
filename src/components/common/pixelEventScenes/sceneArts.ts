import type { MatchSpritePlayer } from '../../../engine/matchSpriteArt';
import { resolvePitchKitPalette } from '../../../engine/pitchPixelSprites';
import { PLAYER_HAIR_COLOR_PALETTES, PLAYER_SKIN_PALETTES } from '../../../types/appearance';
import type { ManagerEventSceneId } from '../../../types/condition';
import { BOARDROOM } from './boardroom';
import { CONTRACT_TABLE } from './contractTable';
import { LOCKER_DEFEAT } from './lockerDefeat';
import { MANAGER_OFFICE } from './managerOffice';
import { MEDICAL_ICE_BATH, MEDICAL_ROOM } from './medicalRoom';
import { PRESS_FLASH } from './pressFlash';
import type { SceneArt, SceneLayer, SceneMood, ScenePlane } from './sceneTypes';
import { STADIUM_TUNNEL, STADIUM_TUNNEL_HEADPHONES, STADIUM_TUNNEL_HEELS_UP, STADIUM_TUNNEL_MEETING } from './stadiumTunnel';
import { TRAINING_RAIN, TRAINING_RAIN_DRILL } from './trainingRain';

export const SCENE_ARTS: Partial<Record<ManagerEventSceneId, SceneArt>> = {
  training_rainy_ground: TRAINING_RAIN,
  manager_office: MANAGER_OFFICE,
  locker_defeat_silence: LOCKER_DEFEAT,
  press_night_flash: PRESS_FLASH,
  commercial_boardroom: CONTRACT_TABLE,
  club_boardroom: BOARDROOM,
  stadium_tunnel: STADIUM_TUNNEL,
  medical_rehab_room: MEDICAL_ROOM,
};

/** The same room with what one event talks about in it: "three to a tub", "the defenders keep passing it short". */
const EVENT_ARTS: Readonly<Record<string, SceneArt>> = {
  lr_team_14_medical_recovery_talk: MEDICAL_ICE_BATH,
  lr_pos_11_df_high_line_courage: TRAINING_RAIN_DRILL,
  lr_plr_06_ace_big_match_talk: STADIUM_TUNNEL_HEADPHONES,
  lr_pos_08_mf_cup_battle: STADIUM_TUNNEL_HEELS_UP,
};

/** `meeting`: whose ground it is when the managers of two clubs wait in the tunnel */
export function resolveSceneArt(sceneId: ManagerEventSceneId, eventId?: string, meeting?: 'ours' | 'theirs'): SceneArt | undefined {
  if (meeting && sceneId === 'stadium_tunnel') return STADIUM_TUNNEL_MEETING[meeting];
  const room = SCENE_ARTS[sceneId];
  return room && eventId ? (EVENT_ARTS[eventId] ?? room) : room;
}

interface BakedLayer {
  plane: ScenePlane;
  motion?: SceneLayer['motion'];
  paths: ReadonlyArray<readonly [ink: string, d: string]>;
}

const BAKED = new Map<SceneArt, readonly BakedLayer[]>();

/** paints a scene the first time it is shown; the grid does not depend on club colours or mood */
export function bakedLayers(art: SceneArt): readonly BakedLayer[] {
  const hit = BAKED.get(art);
  if (hit) return hit;
  const layers = art.paint().map(({ plane, motion, canvas }) => ({ plane, motion, paths: [...canvas.bake()] }));
  BAKED.set(art, layers);
  return layers;
}

function channels(hex: string): number[] {
  const s = hex.replace('#', '');
  const full = s.length === 3 ? [...s].map((ch) => ch + ch).join('') : s;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
}

function mix(hex: string, towards: string, amount: number): string {
  const a = channels(hex);
  const b = channels(towards);
  if (a.some(Number.isNaN)) return hex;
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}

const CLUB_SHADOW = '#0b1020';

function luma(hex: string): number {
  const [r, g, b] = channels(hex);
  return r * 0.3 + g * 0.59 + b * 0.11;
}

/** black kits are drawn as charcoal, otherwise the shirt disappears into a night scene */
function readable(primary: string): string {
  return luma(primary) < 40 ? mix(primary, '#64748b', 0.38) : primary;
}

/** the number on a shirt, in the club's own colour as long as it can be read: not yellow on white, not green on red */
export function printOn(shirt: string, colour: string): string {
  const cloth = luma(readable(shirt));
  if (Math.abs(cloth - luma(colour)) >= 80) return colour;
  return cloth > 150 ? '#1e293b' : '#f8fafc';
}

const CLUB_LIGHT = '#ffffff';
const lit = (hex: string) => mix(hex, CLUB_SHADOW, 0.16);

/** the tone of the room closest to a colour: a kit part dyed this way never adds a colour to the picture */
function nearest(tones: readonly string[], hex: string, reach = Number.POSITIVE_INFINITY): string {
  const want = channels(hex);
  let best = tones[0];
  let least = Number.POSITIVE_INFINITY;
  for (const tone of tones) {
    const have = channels(tone);
    const off = have.reduce((sum, v, i) => sum + (v - want[i]) ** 2, 0);
    if (off < least) {
      least = off;
      best = tone;
    }
  }
  return least > reach ** 2 ? hex : best;
}

/** red or blue change shorts have no match in most rooms: beyond this distance they keep their own colour */
const SHORTS_REACH = 72;
/** faces, arms and legs of a room, the named player's included: no pair of shorts is ever dyed in them */
const SKIN_INKS = ['n', 'o', 'O', 'u', 'v', 'W'];

/** the named player's match skin and hair in the light of the room; a shaved head shows skin where hair would be */
function subjectInks({ appearance }: MatchSpritePlayer): Record<string, string> {
  const skin = PLAYER_SKIN_PALETTES[appearance.skin];
  const hair = PLAYER_HAIR_COLOR_PALETTES[appearance.hairColor];
  const bald = appearance.hairStyle === 'bald';
  return {
    u: lit(skin.shadow),
    v: lit(skin.base),
    W: lit(skin.highlight),
    x: lit(bald ? skin.base : hair.base),
    z: lit(bald ? skin.highlight : hair.highlight),
  };
}

/** the shirt, shorts and gloves a goalkeeper of this club wears on the pitch */
function keeperInks(primary: string, secondary: string, id: string): Record<string, string> {
  const kit = resolvePitchKitPalette(primary, secondary, true, id);
  return {
    A: lit(kit.topShade), B: lit(kit.topMain), C: kit.topRim,
    D: lit(kit.bottomShade), E: lit(kit.bottomMain), F: lit(kit.bottomRim),
    I: lit(kit.gloveShade), J: lit(kit.gloveMain), K: kit.gloveRim,
    L: lit(kit.topAccent),
  };
}

/**
 * Scene inks plus the club's: P primary (p shaded, + lit), S secondary (s shaded), N the number on the shirt,
 * k l m the shorts of the match kit in the nearest tones of the room (`kitShorts` where two teams meet).
 * `subject` is the player the picture is about.
 */
export function sceneInks(
  art: SceneArt,
  primary: string,
  secondary: string,
  mood?: SceneMood,
  subject?: MatchSpritePlayer,
  kitShorts?: string,
): Record<string, string> {
  const base = readable(primary);
  const room: Record<string, string> = { ...art.palette, ...(mood ? art.moods?.[mood] : undefined) };
  const shirt = { p: mix(base, CLUB_SHADOW, 0.42), P: base, '+': mix(base, CLUB_LIGHT, 0.3) };
  const { bottomShade, bottomMain, bottomRim } = resolvePitchKitPalette(primary, secondary, false, 'scene', kitShorts);
  const skin = new Set(SKIN_INKS.map((ink) => room[ink]));
  const tones = Object.values(room).filter((hex) => !skin.has(hex));
  const dye = (hex: string) => nearest(tones, hex, kitShorts ? SHORTS_REACH : undefined);
  const shorts = { k: dye(bottomShade), l: dye(bottomMain), m: dye(mix(bottomRim, CLUB_LIGHT, 0.14)) };
  const inks: Record<string, string> = {
    ...shirt,
    ...shorts,
    S: secondary,
    s: mix(secondary, CLUB_SHADOW, 0.34),
    N: printOn(primary, secondary),
    ...room,
    ...(subject ? subjectInks(subject) : undefined),
  };
  // whoever the picture is about wears the club kit with bare hands, unless he is a goalkeeper
  const own = subject?.isGk
    ? keeperInks(primary, secondary, subject.id)
    : { A: shirt.p, B: shirt.P, C: shirt['+'], D: shorts.k, E: shorts.l, F: shorts.m, I: inks.u, J: inks.v, K: inks.W, L: inks.N };
  return { ...own, ...inks };
}

/**
 * The other club of a picture, worked out the same way on inks of its own: q Q R shirt, t T trim, # number,
 * i j Y shorts (I J K are the hands of the player the picture is about).
 */
export function otherClubInks(art: SceneArt, primary: string, secondary: string, kitShorts: string): Record<string, string> {
  const foe = sceneInks(art, primary, secondary, undefined, undefined, kitShorts);
  return { q: foe.p, Q: foe.P, R: foe['+'], t: foe.s, T: foe.S, '#': foe.N, i: foe.k, j: foe.l, Y: foe.m };
}
