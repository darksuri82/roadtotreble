import { useState } from 'react';

/**
 * v12.91 a short dark veil that lifts off the new screen (160ms, opacity only). It lies over the page and
 * takes no taps, so the screen underneath is there and usable from its first frame, and nothing waits for
 * it. Shown only when `sceneKey` changes, never on the first screen; off with reduced motion.
 */
export function ScreenVeil({ sceneKey }: { sceneKey: string }) {
  const [shown, setShown] = useState({ key: sceneKey, run: 0, done: true });
  if (shown.key !== sceneKey) {
    setShown({ key: sceneKey, run: shown.run + 1, done: false });
  }
  if (shown.done) return null;
  return (
    <div
      key={shown.run}
      aria-hidden="true"
      className="screen-veil"
      onAnimationEnd={() => setShown((s) => ({ ...s, done: true }))}
    />
  );
}
