import type { MatchSpritePlayer } from '../../../engine/matchSpriteArt';
import { standInSpritePlayer } from '../../../engine/matchSpriteArt';
import type { ClubKitColors } from '../../../engine/playerArtIdentity';
import type { ManagerAvatarConfig } from '../../../types/game';
import { NewsPhotoView } from '../newsPhotos/NewsPhotoView';
import { pickTunnelPicture, TUNNEL_PICTURES, tunnelStoryOf } from './tunnelDesk';

interface TunnelSceneProps {
  eventId?: string;
  /** tells two events of one kind apart: the match they wait for */
  seed?: string;
  club: ClubKitColors;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  /** the player the event is about */
  player?: MatchSpritePlayer;
  /** the manager of the other club, and whose ground it is */
  rival?: ClubKitColors & { readonly avatar: Partial<ManagerAvatarConfig>; readonly away?: true; readonly neutral?: true };
}

const NOBODY: ClubKitColors = { primary: '#64748b', secondary: '#e2e8f0' };

/** The way out to the pitch, with whoever the event brings there. */
export function TunnelScene({ eventId, seed, club, managerAvatar, player, rival }: TunnelSceneProps) {
  const name = pickTunnelPicture(tunnelStoryOf(eventId, { rival: Boolean(rival), player: Boolean(player) }), `${eventId ?? ''}|${seed ?? ''}`);
  const picture = TUNNEL_PICTURES[name];
  return (
    <svg
      viewBox="0 0 360 144"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className="pixel-crisp h-full w-full"
      role="img"
      aria-label={picture.label}
      data-tunnel-picture={name}
    >
      <NewsPhotoView
        photo={picture}
        // without a rival nobody has said whose ground it is
        meta={{ kind: 'tactical_bigmatch', venue: !rival || rival.neutral ? 'neutral' : rival.away ? 'away' : 'home' }}
        cast={{ player: player ?? standInSpritePlayer('squad-7'), left: club, right: rival ?? NOBODY, wears: 'left' }}
        managerAvatar={managerAvatar}
        rivalAvatar={rival?.avatar}
      />
    </svg>
  );
}

/** One of them with two managers nobody knows, for the notes about the game. */
export function TunnelStill({ id }: { id: string }) {
  const [club, rival] = [{ primary: '#b91c1c', secondary: '#f8fafc' }, { primary: '#1d4ed8', secondary: '#ffffff' }];
  return (
    <svg viewBox="0 0 360 144" aria-hidden="true" shapeRendering="crispEdges" className="pixel-crisp block h-auto w-full">
      <NewsPhotoView photo={TUNNEL_PICTURES[id]} meta={{ kind: 'tactical_bigmatch', venue: 'home' }} cast={{ player: standInSpritePlayer('squad-7'), left: club, right: rival, wears: 'left' }} />
    </svg>
  );
}
