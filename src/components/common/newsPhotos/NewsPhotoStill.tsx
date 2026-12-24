import { resolveNewsHeroCast } from '../../../engine/playerArtIdentity';
import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import { NewsPhotoView } from './NewsPhotoView';
import { NEWS_PHOTOS } from './photoDesk';
import type { NewsPhotoId } from './photoDesk';

/** two clubs of no league, so the sample is nobody's match */
const NOBODY: NewsHeroVisualMeta = { kind: 'tactical_bigmatch', leftColor: '#b91c1c', rightColor: '#e2e8f0' };
const CAST = resolveNewsHeroCast(NOBODY, { starters: [], bench: [], clubName: '', clubPrimaryColor: '#b91c1c', clubSecondaryColor: '#f8fafc' });

/** A news picture without a story, for the notes about the game. */
export function NewsPhotoStill({ id }: { id: NewsPhotoId }) {
  return (
    <svg viewBox="0 0 360 144" aria-hidden="true" shapeRendering="crispEdges" className="pixel-crisp block w-full h-auto">
      <NewsPhotoView photo={NEWS_PHOTOS[id]} meta={NOBODY} cast={CAST} />
    </svg>
  );
}
