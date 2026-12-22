import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import type { PhoneThread } from '../../engine/managerPhoneEngine';
import { useGame } from '../../store/GameContext';
import { PixelSenderPortrait } from '../common/PixelSenderPortrait';

/** People who wear the club's colours. Everyone else keeps the colour of their own trade. */
const IN_CLUB_COLOURS = new Set(['staff', 'captain', 'player', 'media_office']);

/** The sender's face: a player looks the way they do on the pitch, and club people wear the club's colour. */
export function ThreadPortrait({ thread, size }: { thread: PhoneThread; size: 32 | 64 }) {
  const { state } = useGame();
  const isPlayer = thread.channel === 'captain' || thread.channel === 'player';
  const player = isPlayer
    ? [...state.starters, ...state.bench].find((p) =>
        p && (thread.playerId ? p.id === thread.playerId : p.name === thread.senderName),
      )
    : undefined;
  return (
    <PixelSenderPortrait
      channel={thread.channel}
      seed={player?.id ?? thread.key}
      mood={thread.mood}
      size={size}
      accentColor={IN_CLUB_COLOURS.has(thread.channel) ? state.userClub.primaryColor : undefined}
      appearance={player ? resolvePlayerAppearance(player) : undefined}
    />
  );
}
