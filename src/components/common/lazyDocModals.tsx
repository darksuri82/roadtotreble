import { type ComponentProps, lazy, Suspense } from 'react';
import type { PatchNotesModal as PatchNotesModalType } from './PatchNotesModal';
import type { SystemGuideModal as SystemGuideModalType } from '../guide/SystemGuideModal';

// v12.68.0: the guidebook and the full patch-note archive are the largest text screens, so they
// load the first time they are opened instead of at start-up.
const SystemGuideModalLazy = lazy(() =>
  import('../guide/SystemGuideModal').then((m) => ({ default: m.SystemGuideModal })),
);
const PatchNotesModalLazy = lazy(() =>
  import('./PatchNotesModal').then((m) => ({ default: m.PatchNotesModal })),
);

export function LazySystemGuideModal(props: ComponentProps<typeof SystemGuideModalType>) {
  return (
    <Suspense fallback={null}>
      <SystemGuideModalLazy {...props} />
    </Suspense>
  );
}

export function LazyPatchNotesModal(props: ComponentProps<typeof PatchNotesModalType>) {
  return (
    <Suspense fallback={null}>
      <PatchNotesModalLazy {...props} />
    </Suspense>
  );
}
