import { memo } from 'react';
import { resolveAiManagerAppearance } from '../../../engine/clubhouseCharacterSprites';
import { mixHex } from '../../../engine/clubhousePixelAtlas';
import { standInSpritePlayer, type MatchSpritePlayer } from '../../../engine/matchSpriteArt';
import type { ChronicleVignetteProps } from '../../../types/chronicle';
import type { ManagerAvatarConfig } from '../../../types/game';
import { ManagerFigure, MatchPlayerFigure } from '../../common/MatchFigures';
import { bakedLayers } from '../../common/pixelEventScenes/sceneArts';
import { chronicleInks, chronicleKits, chronicleRooms, resolveChroniclePicture } from './chronicleArts';
import { resolveChronicleStage, type StageRole } from './chronicleStage';

export interface ChronicleCast {
  player?: MatchSpritePlayer;
  foe?: MatchSpritePlayer;
  manager?: ManagerAvatarConfig;
}

export interface ChronicleVignettePictureProps extends ChronicleVignetteProps {
  /** the real look of the people on the card; anyone missing is played by a stand-in */
  cast?: ChronicleCast;
}

const STAND_INS: Readonly<Record<Exclude<StageRole, 'manager' | 'rival_manager'>, string>> = { player: 'squad-7', foe: 'squad-12', mate: 'squad-4', mate2: 'squad-9' };

/** One story of the dynasty as a 360x144 picture: painted planes behind and in front of real match sprites. */
export const ChronicleVignette = memo(function ChronicleVignette({
  id,
  clubPrimary,
  clubSecondary,
  rivalPrimary,
  rivalSecondary,
  rivalManager,
  scene,
  cast,
}: ChronicleVignettePictureProps) {
  const { art, label, overlay } = resolveChroniclePicture(id, scene);
  const kits =
    id === 'rival'
      ? chronicleRooms(clubPrimary, clubSecondary, rivalPrimary, rivalSecondary)
      : chronicleKits(clubPrimary, clubSecondary, rivalPrimary, rivalSecondary, scene?.away && !scene.neutral);
  const inks = chronicleInks(art, kits);
  const planes = [...bakedLayers(art), ...(overlay ? bakedLayers(overlay) : [])];
  const paint = (plane: 'back' | 'front') =>
    planes
      .filter((l) => l.plane === plane)
      .map((layer, i) => (
        <g key={`${plane}-${i}`} className={layer.motion}>
          {layer.paths.map(([ink, d]) => (
            <path key={ink} d={d} fill={inks[ink]} />
          ))}
        </g>
      ));
  return (
    <svg
      viewBox="0 0 360 144"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp block h-auto w-full"
      role="img"
      aria-label={label}
      data-chronicle-scene={id}
    >
      {paint('back')}
      {resolveChronicleStage(id, scene).map(({ role, kit, x, footY, ...pose }) => {
        if (role === 'manager' || role === 'rival_manager') {
          const room = kit === 'rival' ? kits.rival : kits.club;
          const wears = (kit === 'rival' && kits.rivalCoat) || room;
          const avatar =
            role === 'manager'
              ? cast?.manager
              : resolveAiManagerAppearance({ name: rivalManager || 'rival', clubPrimary: wears.primary, clubSecondary: wears.secondary }).avatarConfig;
          return (
            <ManagerFigure
              key={role}
              x={x}
              footY={footY}
              avatar={avatar}
              clubPrimaryColor={wears.primary}
              clubSecondaryColor={wears.secondary}
              pose={pose.pose}
              expression={pose.expression}
              tint={pose.glow ? (fill) => mixHex(fill, room.primary, pose.glow ?? 0) : undefined}
              shadow={false}
            />
          );
        }
        const wears = kit === 'rival' ? kits.rivalKit : kits.clubKit;
        return (
          <MatchPlayerFigure
            key={role}
            x={x}
            footY={footY}
            player={(role === 'player' ? cast?.player : role === 'foe' ? cast?.foe : undefined) ?? standInSpritePlayer(STAND_INS[role])}
            kitPrimary={wears.primary}
            kitSecondary={wears.secondary}
            kitShorts={wears.shorts}
            action={pose.action ?? 'idle'}
            frame={pose.frame}
            view={pose.view}
            faceMood={pose.faceMood}
            flip={pose.flip}
            shadow={false}
          />
        );
      })}
      {paint('front')}
    </svg>
  );
});
