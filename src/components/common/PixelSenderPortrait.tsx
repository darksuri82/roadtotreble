import { getPhonePortraitArt } from '../../engine/phonePortraitPixels';
import type { PlayerAppearance } from '../../types/appearance';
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
  /** captain / player: that player's own sprite look (resolvePlayerAppearance) instead of the seed */
  appearance?: PlayerAppearance;
  className?: string;
}

/** v12.91 pixel bust of whoever is texting. Decorative: the sender's name is always written beside it. */
export function PixelSenderPortrait({
  channel,
  seed,
  mood = 'neutral',
  size,
  accentColor,
  appearance,
  className = '',
}: PixelSenderPortraitProps) {
  const art = getPhonePortraitArt({ channel, seed, mood, accentColor, appearance });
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
