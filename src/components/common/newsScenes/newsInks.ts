import type { ClubKitColors, MatchKit } from '../../../engine/playerArtIdentity';
import { otherClubInks, printOn, sceneInks } from '../pixelEventScenes/sceneArts';
import type { SceneArt } from '../pixelEventScenes/sceneTypes';
import { guardClubKitContrast } from '../PixelManagerAvatar';

/** One club of a picture: its own colours for seats, scarves, flags and coats, and what the players wore that day. */
export interface NewsSide {
  readonly club: ClubKitColors;
  readonly kit: MatchKit;
}

const trimOf = (kit: ClubKitColors) => guardClubKitContrast(kit.primary, kit.secondary).trim;
const numberOf = (kit: ClubKitColors) => printOn(kit.primary, trimOf(kit));

/**
 * The inks of a picture with two clubs in it. Ours are the ones every scene knows, theirs see otherClubInks;
 * painted players have the shirt of the match in inks of their own: A B C L ours, U V X Z theirs.
 */
export function newsInks(art: SceneArt, ours: NewsSide, theirs: NewsSide): Record<string, string> {
  const worn = sceneInks(art, ours.kit.primary, numberOf(ours.kit));
  const foe = otherClubInks(art, theirs.kit.primary, numberOf(theirs.kit), theirs.kit.shorts);
  return {
    ...sceneInks(art, ours.club.primary, trimOf(ours.club), undefined, undefined, ours.kit.shorts),
    ...otherClubInks(art, theirs.club.primary, trimOf(theirs.club), theirs.kit.shorts),
    A: worn.p, B: worn.P, C: worn['+'], L: worn.S,
    U: foe.q, V: foe.Q, X: foe.R, Z: foe.T,
  };
}
