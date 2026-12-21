import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * v12.77 a destructive action that asks once in place (no modal over the screen): the first tap arms
 * it and shows the confirm label, a second tap within a few seconds runs it.
 */
export function TwoTapConfirmButton({
  onConfirm,
  children,
  confirmLabel,
  className = '',
  idleClassName = '',
  armedClassName = 'border-rose-500/60 bg-rose-500/10 text-rose-200',
  disabled = false,
  id,
  title,
}: {
  onConfirm: () => void;
  children: ReactNode;
  confirmLabel: ReactNode;
  /** Layout classes shared by both states */
  className?: string;
  /** Colours before the first tap (swapped out, not overridden, once armed) */
  idleClassName?: string;
  armedClassName?: string;
  disabled?: boolean;
  id?: string;
  title?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3200);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button
      id={id}
      type="button"
      disabled={disabled}
      title={title}
      aria-live="polite"
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
          return;
        }
        setArmed(true);
      }}
      className={`${className} ${armed ? armedClassName : idleClassName}`}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
