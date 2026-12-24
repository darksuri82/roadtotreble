import type { ChronicleCard, ChronicleCardId } from '../../../types/chronicle';
import type { ChroniclePicture, ChronicleStory } from './pictureTypes';
import { BARGAIN_PICTURES } from './pictures/bargain';
import { BIG_GAME_PICTURES } from './pictures/bigGame';
import { CLASSIC_PICTURES } from './pictures/classic';
import { EX_PLAYER_PICTURES } from './pictures/exPlayer';
import { FLOP_PICTURES } from './pictures/flop';
import { HOMEGROWN_PICTURES } from './pictures/homegrown';
import { LATE_HERO_PICTURES } from './pictures/lateHero';
import { NIGHTMARE_PICTURES } from './pictures/nightmare';
import { ONE_CLUB_PICTURES } from './pictures/oneClub';
import { RIVAL_PICTURES } from './pictures/rival';
import { SMALL_MIRACLE_PICTURES } from './pictures/smallMiracle';
import { UNCROWNED_PICTURES } from './pictures/uncrowned';

type PictureSet = Readonly<Record<string, ChroniclePicture>>;

/** Every kind of card has its own set of pictures. */
export const CHRONICLE_PICTURES: Readonly<Record<ChronicleCardId, PictureSet>> = {
  bargain: BARGAIN_PICTURES,
  flop: FLOP_PICTURES,
  late_hero: LATE_HERO_PICTURES,
  big_game: BIG_GAME_PICTURES,
  rival: RIVAL_PICTURES,
  ex_player: EX_PLAYER_PICTURES,
  homegrown: HOMEGROWN_PICTURES,
  one_club: ONE_CLUB_PICTURES,
  uncrowned: UNCROWNED_PICTURES,
  classic: CLASSIC_PICTURES,
  nightmare: NIGHTMARE_PICTURES,
  small_miracle: SMALL_MIRACLE_PICTURES,
};

/** every picture that is true of this card */
export function picturesFor(id: ChronicleCardId, story: ChronicleStory = {}): readonly string[] {
  return Object.entries(CHRONICLE_PICTURES[id])
    .filter(([, picture]) => picture.when?.(story) ?? true)
    .map(([name]) => name);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // the low digits of the sum alone would follow the last letter
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}

/** One picture for a card: the same one every time its career is opened. One made for a fact of this very card comes up twice as often. */
export function pickChroniclePicture(id: ChronicleCardId, story: ChronicleStory = {}, seed = ''): string {
  const names = picturesFor(id, story);
  const urn = [...names, ...names.filter((name) => CHRONICLE_PICTURES[id][name].when)];
  return urn[hash(`${seed}|${id}`) % urn.length];
}

export const storyOf = (card: Pick<ChronicleCard, 'scene'>, isKeeper = false): ChronicleStory => ({ ...card.scene, ...(isKeeper ? { keeper: true } : {}) });
