import type { ChronicleSceneFacts } from '../../../types/chronicle';
import type { NewsPhoto, PersonInPhoto } from '../../common/newsPhotos/photoTypes';

/** Everything a picture may know about its card */
export interface ChronicleStory extends ChronicleSceneFacts {
  /** the man of the card is a goalkeeper */
  readonly keeper?: true;
}

/** One picture of a chronicle card, painted with the kit of the news pictures. */
export interface ChroniclePicture extends Pick<NewsPhoto, 'art' | 'score'> {
  /** what it shows, read out by screen readers */
  readonly label: string;
  /** back to front. star: the man of the card (in the other club's shirt on the ex_player card), foe: a man of the other club */
  readonly people?: readonly PersonInPhoto[] | ((story: ChronicleStory) => readonly PersonInPhoto[]);
  /** the real minute of the goal on a clock in the picture: middle of it, and the size of one dot */
  readonly clock?: { readonly x: number; readonly y: number; readonly dot: number };
  /** what must be true of the card for this picture to be true */
  readonly when?: (story: ChronicleStory) => boolean;
}
