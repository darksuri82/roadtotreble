import { type ComponentProps, lazy, Suspense } from 'react';
import type { PatchNotesModal as PatchNotesModalType } from './PatchNotesModal';
import type { SystemGuideModal as SystemGuideModalType } from '../guide/SystemGuideModal';
import { ChunkRecoveryModal } from './ChunkRecovery';
import { type ChunkRecoveryProps, recoverChunk } from './lazyChunk';
import { ModalSkeleton } from './Skeletons';

type GuideProps = ComponentProps<typeof SystemGuideModalType>;
type PatchNotesProps = ComponentProps<typeof PatchNotesModalType>;

function GuideSkeleton({ onClose }: { onClose: () => void }) {
  return <ModalSkeleton title="시스템 가이드북" onClose={onClose} tabs={6} widthClass="max-w-4xl" />;
}

function PatchNotesSkeleton({ onClose }: { onClose: () => void }) {
  return <ModalSkeleton title="패치노트" onClose={onClose} />;
}

function GuideRecovery({ status, onRetry, target }: ChunkRecoveryProps<GuideProps>) {
  if (status === 'opening') return <GuideSkeleton onClose={target.onClose} />;
  return (
    <ChunkRecoveryModal
      title="시스템 가이드북"
      onClose={target.onClose}
      busy={status === 'retrying'}
      onRetry={onRetry}
    />
  );
}

function PatchNotesRecovery({ status, onRetry, target }: ChunkRecoveryProps<PatchNotesProps>) {
  if (status === 'opening') return <PatchNotesSkeleton onClose={target.onClose} />;
  return (
    <ChunkRecoveryModal
      title="패치노트"
      onClose={target.onClose}
      busy={status === 'retrying'}
      onRetry={onRetry}
    />
  );
}

// v12.68.0: the guidebook and the full patch-note archive are the largest text screens, so they
// load the first time they are opened instead of at start-up.
const SystemGuideModalLazy = lazy(() =>
  recoverChunk<GuideProps>(
    () => import('../guide/SystemGuideModal').then((m) => ({ default: m.SystemGuideModal })),
    GuideRecovery,
  ),
);
const PatchNotesModalLazy = lazy(() =>
  recoverChunk<PatchNotesProps>(
    () => import('./PatchNotesModal').then((m) => ({ default: m.PatchNotesModal })),
    PatchNotesRecovery,
  ),
);

export function LazySystemGuideModal(props: GuideProps) {
  return (
    <Suspense fallback={<GuideSkeleton onClose={props.onClose} />}>
      <SystemGuideModalLazy {...props} />
    </Suspense>
  );
}

export function LazyPatchNotesModal(props: PatchNotesProps) {
  return (
    <Suspense fallback={<PatchNotesSkeleton onClose={props.onClose} />}>
      <PatchNotesModalLazy {...props} />
    </Suspense>
  );
}
