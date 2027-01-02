import { Flame, Lock, Scale } from 'lucide-react';
import type { LiveTempoMode } from '../../types/league';

const TEMPO_ICON = { park: Lock, balanced: Scale, all_out: Flame } as const;

/** The opening tempo label with the same line icon as the in-match console. */
export function MpTempoLabel({ id, label }: { id: LiveTempoMode; label: string }) {
  const Icon = TEMPO_ICON[id];
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
