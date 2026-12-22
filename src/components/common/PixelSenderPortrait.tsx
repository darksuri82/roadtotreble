import { getPhonePortraitArt, type PhonePortraitPlayer } from '../../engine/phonePortraitPixels';
import type { ManagerRigSource } from '../../engine/clubhouseManagerRig';
import type { PhoneChannelId, PhoneMood } from '../../types/managerPhone';

export interface PixelSenderPortraitProps {
  /** who is writing; a channel this version does not know is drawn as the head coach */
  channel: PhoneChannelId;
  /** sender name or id: the same seed keeps the same face */
  seed: string;
  mood?: PhoneMood;
  /** whole multiples of the 32px art only: list, thread, header */
  size: 32 | 64 | 96;
  /** #rrggbb. Tie, scarf, lanyard or kit colour, by channel */
  accentColor?: string;
  /** captain / player: that player as the match pitch draws him, instead of a look picked by the seed */
  player?: PhonePortraitPlayer;
  /** staff: the hired coach, with the face and clothes of the coach badge */
  coach?: ManagerRigSource;
  className?: string;
}

/** v12.91 pixel bust of whoever is texting. Decorative: the sender's name is always written beside it. */
export function PixelSenderPortrait({
  channel,
  seed,
  mood = 'neutral',
  size,
  accentColor,
  player,
  coach,
  className = '',
}: PixelSenderPortraitProps) {
  const art = getPhonePortraitArt({ channel, seed, mood, accentColor, player, coach });
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${art.size} ${art.size}`}
      shapeRendering="crispEdges"
      className={`pixel-crisp shrink-0 select-none ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {art.paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}
