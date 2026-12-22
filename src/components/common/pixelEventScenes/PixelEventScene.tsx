import type { PlayerAppearance } from '../../../types/appearance';
import type { ManagerEventSceneId } from '../../../types/condition';
import { bakedLayers, SCENE_ARTS, sceneInks } from './sceneArts';
import type { SceneMood, ScenePlane } from './sceneTypes';

interface PixelEventSceneProps {
  sceneId: ManagerEventSceneId;
  plane: ScenePlane;
  primary: string;
  secondary: string;
  mood?: SceneMood;
  /** look of the player the event is about: he is the patient, the one left on the pitch, the one under the lamp */
  subject?: PlayerAppearance;
}

/** One plane of a repainted scene. Both planes share the 360x144 grid, so desk and wall keep one pixel size. */
export function PixelEventScene({ sceneId, plane, primary, secondary, mood, subject }: PixelEventSceneProps) {
  const art = SCENE_ARTS[sceneId];
  if (!art) return null;
  const layers = bakedLayers(sceneId, art).filter((l) => l.plane === plane);
  if (layers.length === 0) return null;
  const inks = sceneInks(art, primary, secondary, mood, subject);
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
