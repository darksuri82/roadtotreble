import type { ReactNode } from 'react';
import { bakedLayers } from '../pixelEventScenes/sceneArts';
import type { SceneArt, ScenePlane } from '../pixelEventScenes/sceneTypes';
import { newsInks } from './newsInks';
import type { NewsSide } from './newsInks';

interface NewsCanvasSceneProps {
  art: SceneArt;
  ours: NewsSide;
  theirs: NewsSide;
  /** the people, between the back plane and the front plane */
  children?: ReactNode;
}

/** A painted 360x144 picture as a group for the news banner's own svg: one path per ink. */
export function NewsCanvasScene({ art, ours, theirs, children }: NewsCanvasSceneProps) {
  const inks = newsInks(art, ours, theirs);
  const layers = bakedLayers(art);
  const plane = (which: ScenePlane) =>
    layers
      .filter((layer) => layer.plane === which)
      .map((layer, i) => (
        <g key={`${which}-${i}`} className={layer.motion} data-news-plane={which}>
          {layer.paths.map(([ink, d]) => (
            <path key={ink} d={d} fill={inks[ink]} />
          ))}
        </g>
      ));
  return (
    <g>
      {plane('back')}
      {children}
      {plane('front')}
    </g>
  );
}
