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
 * On touch screens it is a real 36px box (4px of it reaches into the gap above and below).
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
      className={`inline-block max-w-full truncate text-left cursor-pointer pointer-coarse:-my-1 pointer-coarse:min-h-9 pointer-coarse:min-w-9 pointer-coarse:py-2.5 hover:text-emerald-300 hover:underline decoration-emerald-400/75 underline-offset-2 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded-sm ${className}`}
    >
      {children}
    </button>
  );
}
