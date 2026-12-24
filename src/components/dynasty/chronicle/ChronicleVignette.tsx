import { memo, useMemo } from 'react';
import { resolveAiManagerAppearance } from '../../../engine/clubhouseCharacterSprites';
import { standInSpritePlayer, type MatchSpritePlayer } from '../../../engine/matchSpriteArt';
import type { ClubKitColors, NewsHeroCast } from '../../../engine/playerArtIdentity';
import { colorDistanceHex } from '../../../engine/pitchPixelSprites';
import type { ChronicleCardId, ChronicleVignetteProps } from '../../../types/chronicle';
import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import type { ManagerAvatarConfig } from '../../../types/game';
import { minuteCells } from '../../common/newsPhotos/photoKit';
import { NewsPhotoView } from '../../common/newsPhotos/NewsPhotoView';
import { CHRONICLE_PICTURES, pickChroniclePicture, storyOf } from './chronicleDesk';

export interface ChronicleCast {
  player?: MatchSpritePlayer;
  manager?: ManagerAvatarConfig;
}

export interface ChronicleVignettePictureProps extends ChronicleVignetteProps {
  /** the real look of the people on the card; anyone missing is played by a stand-in */
  cast?: ChronicleCast;
  /** one certain picture of this card; without it the one the card itself asks for */
  picture?: string;
}

/** cards about one match: the visitors change their shirts, and the ground is somebody's */
const MATCH_CARDS: ReadonlySet<ChronicleCardId> = new Set(['late_hero', 'big_game', 'ex_player', 'classic', 'nightmare']);
/** no colour known: a grey that no real club is taken for */
const NOBODY: ClubKitColors = { primary: '#64748b', secondary: '#e2e8f0' };
/** below this distance two club colours would look like one: green and green, but not green and blue */
const ONE_COLOUR = 72;
const alike = (a: string, b: string) => colorDistanceHex(a, b) < ONE_COLOUR;

/** One story of the dynasty as a 360x144 picture. */
export const ChronicleVignette = memo(function ChronicleVignette({
  id,
  clubPrimary,
  clubSecondary,
  rivalPrimary,
  rivalSecondary,
  rivalManager,
  scene,
  cast,
  picture,
}: ChronicleVignettePictureProps) {
  const drawn = useMemo(() => {
    const story = storyOf({ scene }, cast?.player?.isGk);
    const name = picture && CHRONICLE_PICTURES[id][picture] ? picture : pickChroniclePicture(id, story);
    const { art, score, people, label, clock } = CHRONICLE_PICTURES[id][name];
    const club = { primary: clubPrimary, secondary: clubSecondary };
    const known = rivalPrimary ? { primary: rivalPrimary, secondary: rivalSecondary || NOBODY.secondary } : NOBODY;
    // two rivals side by side: one with our colour is shown in his second one
    const swap = id === 'rival' && alike(club.primary, known.primary) && !alike(club.primary, known.secondary);
    const other = swap ? { primary: known.secondary, secondary: known.primary } : known;
    const coach = resolveAiManagerAppearance({ name: rivalManager || 'rival', clubPrimary: known.primary, clubSecondary: known.secondary }).avatarConfig;
    const meta: NewsHeroVisualMeta = {
      kind: 'tactical_bigmatch',
      ...(scene?.score ? { scoreText: scene.score } : {}),
      ...(MATCH_CARDS.has(id) ? { venue: scene?.neutral ? 'neutral' : scene?.away ? 'away' : 'home' } : {}),
    };
    const players: NewsHeroCast = {
      player: cast?.player ?? standInSpritePlayer('squad-7'),
      left: club,
      right: other,
      wears: id === 'ex_player' ? 'right' : 'left',
      foe: standInSpritePlayer('squad-12'),
      keeper: standInSpritePlayer('chronicle:keeper', true),
    };
    return { name, label, clock, photo: { art, score, people: typeof people === 'function' ? people(story) : people }, meta, players, coach };
  }, [id, picture, clubPrimary, clubSecondary, rivalPrimary, rivalSecondary, rivalManager, scene, cast]);
  const { name, label, clock, photo, meta, players, coach } = drawn;
  const minute = clock ? minuteCells(scene?.minute) : [];
  return (
    <svg
      viewBox="0 0 360 144"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp block h-auto w-full"
      role="img"
      aria-label={label}
      data-chronicle-scene={id}
      data-chronicle-picture={name}
    >
      <NewsPhotoView photo={photo} meta={meta} cast={players} managerAvatar={cast?.manager} rivalAvatar={coach} />
      {clock && minute.length > 0 && (
        <g transform={`translate(${clock.x} ${clock.y}) scale(${clock.dot})`} data-chronicle-minute="">
          {minute.map(([x, y]) => (
            <rect key={`${x}:${y}`} x={x} y={y - 0.5} width={1} height={1} fill="#fbe7a1" />
          ))}
        </g>
      )}
    </svg>
  );
});
