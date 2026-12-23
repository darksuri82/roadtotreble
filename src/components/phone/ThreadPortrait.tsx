import { getClubManager } from '../../data/aiManagers';
import { resolveAiManagerAppearance } from '../../engine/clubhouseCharacterSprites';
import type { PhoneThread } from '../../engine/managerPhoneEngine';
import { findSenderClub } from '../../engine/narrativePhoneEngine';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import { collectPlayerArtSources, findPlayerForArt } from '../../engine/playerArtIdentity';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { useGame } from '../../store/GameContext';
import type { StaffCoachId } from '../../types/game';
import type { Club } from '../../types/league';
import { resolveManagerRigSourceFromAvatar } from '../common/PixelManagerAvatar';
import { PixelSenderPortrait } from '../common/PixelSenderPortrait';

/** People who wear the club's colours. Everyone else keeps the colour of their own trade. */
const IN_CLUB_COLOURS = new Set(['staff', 'captain', 'player', 'media_office']);

/** Another club's manager looks as he does on his bench */
function benchLook(club: Club) {
  const colours = { clubPrimary: club.primaryColor, clubSecondary: club.secondaryColor };
  const { avatarConfig } = resolveAiManagerAppearance({ name: getClubManager(club).name, ...colours });
  return resolveManagerRigSourceFromAvatar(avatarConfig, club.primaryColor, club.secondaryColor);
}

/**
 * The sender's face: a player looks exactly as on the match pitch, wherever he plays now, the hired coach as on
 * the coach badge, and club people wear the club's colour. A rival manager and an old player wear their own club's.
 */
export function ThreadPortrait({ thread, size }: { thread: PhoneThread; size: 32 | 64 }) {
  const { state } = useGame();
  const { userClub } = state;
  const theirClub = findSenderClub(state.season, thread.clubId);
  const kitClub = theirClub ?? userClub;
  const sender =
    thread.channel === 'captain' || thread.channel === 'player' || (thread.channel === 'former_player' && theirClub)
      ? findPlayerForArt(collectPlayerArtSources(state), { id: thread.playerId, name: thread.senderName })
      : undefined;
  const coach = getStaffCoachById(thread.coachId as StaffCoachId | undefined);
  return (
    <PixelSenderPortrait
      channel={thread.channel}
      seed={sender?.id ?? thread.key}
      mood={thread.mood}
      size={size}
      accentColor={theirClub?.primaryColor ?? (IN_CLUB_COLOURS.has(thread.channel) ? userClub.primaryColor : undefined)}
      player={
        sender && {
          id: sender.id,
          isGk: sender.position === 'GK',
          appearance: resolvePlayerAppearance(sender),
          kitSecondary: kitClub.secondaryColor,
        }
      }
      coach={
        coach
          ? resolveManagerRigSourceFromAvatar(coach.avatar, userClub.primaryColor, userClub.secondaryColor)
          : theirClub && thread.channel === 'rival_manager'
            ? benchLook(theirClub)
            : undefined
      }
    />
  );
}
