import type { ReactNode } from 'react';

interface PlayerNameButtonProps {
  onClick: () => void;
  children: ReactNode;
  className?: string;
  title?: string;
}

/**
 * Strictly clickable player-name trigger used across stats tables, leaderboards,
 * match reports, club squads, and award lists so clicking anywhere else on a row
 * never accidentally opens PlayerDetailModal.
 * A name that does not fit takes a second line; it is never cut.
 * v12.91.0 the line keeps the height of its text; on touch screens the 36px to press is the invisible area
 * around it (`hit-40`), so a list of names stays as tight as plain text.
 */
export function PlayerNameButton({
  onClick,
  children,
  className = '',
  title = '선수 기록 보기',
}: PlayerNameButtonProps) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`hit-40 inline-block max-w-full break-keep text-left cursor-pointer hover:text-emerald-300 hover:underline decoration-emerald-400/75 underline-offset-2 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded-sm ${className}`}
    >
      {children}
    </button>
  );
}
