import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import type { SceneArt } from '../pixelEventScenes/sceneTypes';
import type { MatchPlayerFigureProps } from '../MatchFigures';
import type { ManagerArm } from '../newsScenes/ManagerProfile';
import type { ManagerExpressionId, ManagerPoseId } from '../PixelManagerAvatar';

/** star: the man the article is about. foe, keeper: the named second man, our man in goal. A number: somebody of the squad. */
export type PhotoMan = 'star' | 'foe' | 'keeper' | number;
/** own: the shirt the star has on in this story (after a move the new one); official: a referee; bib: training */
export type PhotoShirt = 'own' | 'ours' | 'theirs' | 'official' | 'bib';
/** a man who is not there himself: cast in bronze, printed in a paper, on a screen */
export type PhotoTone = 'bronze' | 'print' | 'screen';

interface Stands {
  readonly x: number;
  readonly footY: number;
  readonly flip?: boolean;
  readonly shadow?: boolean;
  /** only this part of the picture shows him: x, y, width, height (a window, a screen, a photo in a paper) */
  readonly within?: readonly [number, number, number, number];
}

export interface PlayerInPhoto extends Stands, Pick<MatchPlayerFigureProps, 'action' | 'frame' | 'view' | 'faceMood'> {
  readonly who: PhotoMan;
  readonly shirt: PhotoShirt;
  readonly tone?: PhotoTone;
}

export interface ManagerInPhoto extends Stands {
  readonly who: 'manager' | 'rival';
  readonly side?: undefined;
  readonly pose?: ManagerPoseId;
  readonly expression?: ManagerExpressionId;
  readonly facing?: 'front' | 'back';
}

/** the same manager from the side, for two who stand eye to eye */
export interface ManagerFromTheSide extends Stands {
  readonly who: 'manager' | 'rival';
  readonly side: true;
  readonly glare?: boolean;
  /** 0 stands, 1 to 3 stride */
  readonly step?: 0 | 1 | 2 | 3;
  readonly arm?: ManagerArm;
}

export type PersonInPhoto = PlayerInPhoto | ManagerInPhoto | ManagerFromTheSide;

/** the same picture at our ground (or our club), at theirs, and at a neutral one */
export interface HostedArt {
  readonly ours: SceneArt;
  readonly theirs: SceneArt;
  readonly neutral: SceneArt;
}

export interface NewsPhoto {
  readonly art: SceneArt | HostedArt;
  /** back to front; they stand between the back plane and the front plane */
  readonly people?: readonly PersonInPhoto[] | ((meta: NewsHeroVisualMeta) => readonly PersonInPhoto[]);
  /** the real score on a board in the picture: middle of it, and the size of one dot */
  readonly score?: { readonly x: number; readonly y: number; readonly dot: number };
  /** what must be true of the story for this picture to be true */
  readonly when?: (meta: NewsHeroVisualMeta, at: PhotoMoment) => boolean;
}

export interface PhotoMoment {
  readonly round: number;
  readonly competition: 'league' | 'cup' | 'ucl' | 'offseason';
}
