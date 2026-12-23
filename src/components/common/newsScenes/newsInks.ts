import type { ClubKitColors, MatchKit } from '../../../engine/playerArtIdentity';
import { otherClubInks, printOn, sceneInks } from '../pixelEventScenes/sceneArts';
import type { SceneArt } from '../pixelEventScenes/sceneTypes';
import { getHexColorLuminance, guardClubKitContrast } from '../PixelManagerAvatar';

/** One club of a picture: its own colours for seats, scarves, flags and coats, and what the players wore that day. */
export interface NewsSide {
  readonly club: ClubKitColors;
  readonly kit: MatchKit;
}

const trimOf = (kit: ClubKitColors) => guardClubKitContrast(kit.primary, kit.secondary).trim;
const numberOf = (kit: ClubKitColors) => printOn(kit.primary, trimOf(kit));

/** A white or yellow club in seats, walls and flags: a shade down, or its pictures outshine the ones of a dark club. */
function inTheStand(hex: string): string {
  const glare = Math.max(0, getHexColorLuminance(hex) - 170) / 85;
  if (glare === 0) return hex;
  const channel = (at: number, less: number) => Math.round(parseInt(hex.slice(at, at + 2), 16) * (1 - glare * less)).toString(16).padStart(2, '0');
  return `#${channel(1, 0.28)}${channel(3, 0.26)}${channel(5, 0.21)}`;
}

/**
 * The inks of a picture with two clubs in it. Ours are the ones every scene knows, theirs see otherClubInks;
 * painted players have the shirt of the match in inks of their own: A B C L ours, U V X Z theirs.
 */
export function newsInks(art: SceneArt, ours: NewsSide, theirs: NewsSide): Record<string, string> {
  const worn = sceneInks(art, ours.kit.primary, numberOf(ours.kit));
  const foe = otherClubInks(art, theirs.kit.primary, numberOf(theirs.kit), theirs.kit.shorts);
  return {
    ...sceneInks(art, inTheStand(ours.club.primary), inTheStand(trimOf(ours.club)), undefined, undefined, ours.kit.shorts),
    ...otherClubInks(art, inTheStand(theirs.club.primary), inTheStand(trimOf(theirs.club)), theirs.kit.shorts),
    A: worn.p, B: worn.P, C: worn['+'], L: worn.S,
    U: foe.q, V: foe.Q, X: foe.R, Z: foe.T,
  };
}
