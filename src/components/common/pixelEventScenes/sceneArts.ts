import { PLAYER_HAIR_COLOR_PALETTES, PLAYER_SKIN_PALETTES, type PlayerAppearance } from '../../../types/appearance';
import type { ManagerEventSceneId } from '../../../types/condition';
import { BOARDROOM } from './boardroom';
import { CONTRACT_TABLE } from './contractTable';
import { LOCKER_DEFEAT } from './lockerDefeat';
import { MANAGER_OFFICE } from './managerOffice';
import { MEDICAL_ROOM } from './medicalRoom';
import { PRESS_FLASH } from './pressFlash';
import type { SceneArt, SceneLayer, SceneMood, ScenePlane } from './sceneTypes';
import { STADIUM_TUNNEL } from './stadiumTunnel';
import { TRAINING_RAIN } from './trainingRain';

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

interface BakedLayer {
  plane: ScenePlane;
  motion?: SceneLayer['motion'];
  paths: ReadonlyArray<readonly [ink: string, d: string]>;
}

const BAKED = new Map<ManagerEventSceneId, readonly BakedLayer[]>();

/** paints a scene the first time it is shown; the grid does not depend on club colours or mood */
export function bakedLayers(sceneId: ManagerEventSceneId, art: SceneArt): readonly BakedLayer[] {
  const hit = BAKED.get(sceneId);
  if (hit) return hit;
  const layers = art.paint().map(({ plane, motion, canvas }) => ({ plane, motion, paths: [...canvas.bake()] }));
  BAKED.set(sceneId, layers);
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

/** black kits are drawn as charcoal, otherwise the shirt disappears into a night scene */
function readable(primary: string): string {
  const [r, g, b] = channels(primary);
  return r * 0.3 + g * 0.59 + b * 0.11 < 40 ? mix(primary, '#64748b', 0.38) : primary;
}

/** the named player's match skin and hair in the light of the room; a shaved head shows skin where hair would be */
function subjectInks(look: PlayerAppearance): Record<string, string> {
  const skin = PLAYER_SKIN_PALETTES[look.skin];
  const hair = PLAYER_HAIR_COLOR_PALETTES[look.hairColor];
  const lit = (hex: string) => mix(hex, CLUB_SHADOW, 0.16);
  const bald = look.hairStyle === 'bald';
  return {
    u: lit(skin.shadow),
    v: lit(skin.base),
    w: lit(skin.highlight),
    x: lit(bald ? skin.base : hair.base),
    z: lit(bald ? skin.highlight : hair.highlight),
  };
}

/** scene inks plus the club's: P primary (p shaded, + lit), S secondary (s shaded); `subject` is the player it is about */
export function sceneInks(
  art: SceneArt,
  primary: string,
  secondary: string,
  mood?: SceneMood,
  subject?: PlayerAppearance,
): Record<string, string> {
  const base = readable(primary);
  return {
    P: base,
    S: secondary,
    p: mix(base, CLUB_SHADOW, 0.42),
    '+': mix(base, '#ffffff', 0.3),
    s: mix(secondary, CLUB_SHADOW, 0.34),
    ...art.palette,
    ...(mood ? art.moods?.[mood] : undefined),
    ...(subject ? subjectInks(subject) : undefined),
  };
}
