import type { MatchSpritePlayer } from '../../../engine/matchSpriteArt';
import type { MatchKit } from '../../../engine/playerArtIdentity';
import type { ManagerEventSceneId } from '../../../types/condition';
import { bakedLayers, otherClubInks, resolveSceneArt, sceneInks } from './sceneArts';
import type { SceneMood, ScenePlane } from './sceneTypes';

export interface SceneMeeting {
  readonly ours: MatchKit;
  readonly theirs: MatchKit;
  /** the walls and the stand are the hosts' */
  readonly ground: 'ours' | 'theirs';
}

interface PixelEventSceneProps {
  sceneId: ManagerEventSceneId;
  plane: ScenePlane;
  primary: string;
  secondary: string;
  mood?: SceneMood;
  /** the player the event is about: he is the patient, the one left on the pitch, the one under the lamp */
  subject?: MatchSpritePlayer;
  /** some events need more in the room than the room itself */
  eventId?: string;
  /** the two teams in the tunnel, in the shirts of the match they wait for */
  meeting?: SceneMeeting;
}

/** One plane of a repainted scene. Both planes share the 360x144 grid, so desk and wall keep one pixel size. */
export function PixelEventScene({ sceneId, plane, primary, secondary, mood, subject, eventId, meeting }: PixelEventSceneProps) {
  const lineUps = sceneId === 'stadium_tunnel' ? meeting : undefined;
  const art = resolveSceneArt(sceneId, eventId, lineUps?.ground);
  if (!art) return null;
  const layers = bakedLayers(art).filter((l) => l.plane === plane);
  if (layers.length === 0) return null;
  const inks = lineUps
    ? {
        ...sceneInks(art, lineUps.ours.primary, lineUps.ours.secondary, mood, subject, lineUps.ours.shorts),
        ...otherClubInks(art, lineUps.theirs.primary, lineUps.theirs.secondary, lineUps.theirs.shorts),
      }
    : sceneInks(art, primary, secondary, mood, subject);
  return (
    <svg
      viewBox="0 0 360 144"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp h-full w-full"
      data-scene-plane={plane}
      aria-hidden="true"
    >
      {layers.map((layer, i) => (
        <g key={`${plane}-${i}`} className={layer.motion}>
          {layer.paths.map(([ink, d]) => (
            <path key={ink} d={d} fill={inks[ink]} />
          ))}
        </g>
      ))}
    </svg>
  );
}
