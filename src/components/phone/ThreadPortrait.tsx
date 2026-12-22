import type { PhoneThread } from '../../engine/managerPhoneEngine';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import { collectPlayerArtSources, findPlayerForArt } from '../../engine/playerArtIdentity';
import { getStaffCoachById } from '../../engine/staffCoachEngine';
import { useGame } from '../../store/GameContext';
import type { StaffCoachId } from '../../types/game';
import { resolveManagerRigSourceFromAvatar } from '../common/PixelManagerAvatar';
import { PixelSenderPortrait } from '../common/PixelSenderPortrait';

/** People who wear the club's colours. Everyone else keeps the colour of their own trade. */
const IN_CLUB_COLOURS = new Set(['staff', 'captain', 'player', 'media_office']);

/**
 * The sender's face: a player looks exactly as on the match pitch, wherever he plays now, the hired coach as on
 * the coach badge, and club people wear the club's colour.
 */
export function ThreadPortrait({ thread, size }: { thread: PhoneThread; size: 32 | 64 }) {
  const { state } = useGame();
  const { userClub } = state;
  const sender =
    thread.channel === 'captain' || thread.channel === 'player'
      ? findPlayerForArt(collectPlayerArtSources(state), { id: thread.playerId, name: thread.senderName })
      : undefined;
  const coach = getStaffCoachById(thread.coachId as StaffCoachId | undefined);
  return (
    <PixelSenderPortrait
      channel={thread.channel}
      seed={sender?.id ?? thread.key}
      mood={thread.mood}
      size={size}
      accentColor={IN_CLUB_COLOURS.has(thread.channel) ? userClub.primaryColor : undefined}
      player={
        sender && {
          id: sender.id,
          isGk: sender.position === 'GK',
          appearance: resolvePlayerAppearance(sender),
          kitSecondary: userClub.secondaryColor,
        }
      }
      coach={
        coach ? resolveManagerRigSourceFromAvatar(coach.avatar, userClub.primaryColor, userClub.secondaryColor) : undefined
      }
    />
  );
}
