import { getPlayerById } from '../../engine/dataLoader';
import type { PhoneThread } from '../../engine/managerPhoneEngine';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import { useGame } from '../../store/GameContext';
import type { GameState } from '../../types/game';
import type { Player } from '../../types/player';
import { PixelSenderPortrait } from '../common/PixelSenderPortrait';

/** People who wear the club's colours. Everyone else keeps the colour of their own trade. */
const IN_CLUB_COLOURS = new Set(['staff', 'captain', 'player', 'media_office']);

/** The player behind a text, also after a transfer: our squad, the academy, the other clubs, then the player list. */
function findSender(state: GameState, thread: PhoneThread): Player | undefined {
  const isSender = (p: Player | null | undefined): p is Player =>
    Boolean(p) && (thread.playerId ? p?.id === thread.playerId : p?.name === thread.senderName);
  const own = [...state.starters, ...state.bench, ...(state.season?.academyYouth ?? [])].find(isSender);
  if (own) return own;
  for (const squad of Object.values(state.season?.aiRosters ?? {})) {
    const moved = squad.find(isSender);
    if (moved) return moved;
  }
  return thread.playerId ? getPlayerById(thread.playerId) : undefined;
}

/** The sender's face: a player looks exactly as on the match pitch, and club people wear the club's colour. */
export function ThreadPortrait({ thread, size }: { thread: PhoneThread; size: 32 | 64 }) {
  const { state } = useGame();
  const sender = thread.channel === 'captain' || thread.channel === 'player' ? findSender(state, thread) : undefined;
  return (
    <PixelSenderPortrait
      channel={thread.channel}
      seed={sender?.id ?? thread.key}
      mood={thread.mood}
      size={size}
      accentColor={IN_CLUB_COLOURS.has(thread.channel) ? state.userClub.primaryColor : undefined}
      player={
        sender && {
          id: sender.id,
          isGk: sender.position === 'GK',
          appearance: resolvePlayerAppearance(sender),
          kitSecondary: state.userClub.secondaryColor,
        }
      }
    />
  );
}
