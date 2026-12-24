import type { NewsPhoto, PersonInPhoto } from '../newsPhotos/photoTypes';

/** what is going on in the tunnel */
export type TunnelStory = 'meet' | 'midfield' | 'song' | 'grass';

/** One picture of the way out to the pitch. A wide popup cuts off the top and the bottom 22 rows. */
export interface TunnelPicture extends Pick<NewsPhoto, 'art'> {
  readonly story: TunnelStory;
  /** what it shows, read out by screen readers */
  readonly label: string;
  /** star: the player the event is about */
  readonly people: readonly PersonInPhoto[];
}
