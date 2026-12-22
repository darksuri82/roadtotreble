import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';

/**
 * v12.91 placeholders in the shape of what is coming. Only for real waits (a lazy screen's file, a server
 * list): nothing here delays anything. They fade in a moment late (`skeleton-in`), so a screen that is
 * ready at once never flashes a placeholder first.
 */

function Bar({ className }: { className: string }) {
  return <span className={`skeleton-line block ${className}`} />;
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-line bg-panel p-4 ${className}`}>{children}</div>;
}

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

export type ScreenSkeletonShape = 'cards' | 'lobby' | 'versus' | 'pitch' | 'dashboard';

/** Story hub: scenario cards. */
function CardsShape() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:px-5 sm:py-6">
      <Card className="space-y-3">
        <Bar className="h-7 w-20" />
        <Bar className="h-5 w-3/5" />
        <Bar className="w-4/5" />
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {times(4).map((i) => (
          <Card key={i} className="space-y-3">
            <div className="flex items-center gap-3">
              <Bar className="h-10 w-10 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <Bar className="w-1/2" />
                <Bar className="h-3.5 w-2/3" />
              </div>
            </div>
            <Bar className="h-14 w-full" />
            <Bar className="w-11/12" />
            <Bar className="w-3/4" />
            <Bar className="ml-auto h-9 w-28" />
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Multiplayer: the profile card, then create / join. */
function LobbyShape() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-3 py-4 sm:px-5 sm:py-7">
      <div className="flex items-center justify-between">
        <Bar className="h-8 w-24" />
        <Bar className="h-4 w-28" />
      </div>
      <Card className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Bar className="h-14 w-full" />
          <Bar className="h-14 w-full" />
        </div>
        <div className="flex items-center gap-3 border-t border-line pt-4">
          <Bar className="h-10 w-9 shrink-0" />
          <Bar className="h-9 flex-1" />
        </div>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {times(2).map((i) => (
          <Card key={i} className="space-y-3">
            <Bar className="h-4 w-1/2" />
            <Bar className="w-4/5" />
            <Bar className="h-11 w-full" />
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Dream match: three group buttons, then two columns of opponents. */
function VersusShape() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-4">
      <Card className="space-y-2.5">
        <Bar className="h-5 w-3/5 sm:w-1/3" />
        <Bar className="w-2/5" />
      </Card>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {times(3).map((i) => (
          <Bar key={i} className="h-16 w-full" />
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {times(4).map((i) => (
          <Card key={i} className="space-y-3">
            <div className="flex items-center gap-3">
              <Bar className="h-12 w-12 shrink-0" />
              <Bar className="h-12 w-10 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <Bar className="h-3.5 w-3/5" />
                <Bar className="w-4/5" />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <Bar className="h-6 w-1/2" />
              <Bar className="h-9 w-24" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** Story set-up: the board and the bench beside it. */
function PitchShape() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-5 sm:py-5">
      <Card className="space-y-2.5">
        <Bar className="h-5 w-1/2" />
        <Bar className="w-3/4" />
      </Card>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="pitch-surface grid aspect-[3/4] max-h-[70dvh] w-full content-evenly rounded-lg border border-line p-4 sm:aspect-[4/3]">
          {[3, 3, 4, 1].map((n, row) => (
            <div key={row} className="flex justify-evenly">
              {times(n).map((i) => (
                <Bar key={i} className="h-10 w-10" />
              ))}
            </div>
          ))}
        </div>
        <Card className="space-y-3">
          {times(5).map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Bar className="h-9 w-9 shrink-0" />
              <Bar className="flex-1" />
              <Bar className="h-4 w-7 shrink-0" />
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

/** A season dashboard: the header card, the tab row and a table. */
function DashboardShape() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-5 sm:py-5">
      <Card className="space-y-3">
        <Bar className="h-5 w-2/5" />
        <Bar className="w-3/5" />
        <div className="grid grid-cols-4 gap-2 border-t border-line pt-3">
          {times(4).map((i) => (
            <Bar key={i} className="h-8 w-full" />
          ))}
        </div>
      </Card>
      <Card className="space-y-3">
        <Bar className="h-4 w-1/3" />
        {times(7).map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Bar className="h-4 w-5 shrink-0" />
            <Bar className="flex-1" />
            <Bar className="w-8 shrink-0" />
            <Bar className="w-8 shrink-0" />
          </div>
        ))}
      </Card>
    </div>
  );
}

/** A whole screen on its way. */
export function ScreenSkeleton({ shape = 'cards' }: { shape?: ScreenSkeletonShape }) {
  return (
    <div className="skeleton-in" role="status" aria-busy="true" aria-label="불러오는 중">
      {shape === 'cards' && <CardsShape />}
      {shape === 'lobby' && <LobbyShape />}
      {shape === 'versus' && <VersusShape />}
      {shape === 'pitch' && <PitchShape />}
      {shape === 'dashboard' && <DashboardShape />}
    </div>
  );
}

/** Ranking rows on their way: rank, club, score. */
export function RankingListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="skeleton-in space-y-2.5" role="status" aria-busy="true" aria-label="랭킹 불러오는 중">
      {times(rows).map((i) => (
        <div key={i} className="flex h-20 items-center gap-3 rounded-lg border border-line bg-panel px-4">
          <Bar className="h-7 w-7 shrink-0" />
          <Bar className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <Bar className="h-3 w-3/5" />
            <Bar className="w-2/5" />
          </div>
          <Bar className="h-5 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** A window on its way: its real title and a working close button, the body still to come. */
export function ModalSkeleton({
  title,
  onClose,
  tabs = 0,
  widthClass = 'max-w-3xl',
}: {
  title: string;
  onClose: () => void;
  /** how many tabs the window opens with */
  tabs?: number;
  widthClass?: string;
}) {
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <ModalBodyLock />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`modal-panel flex h-[90dvh] w-full flex-col overflow-hidden ${widthClass}`}
      >
        <div className="modal-header">
          <h2 className="modal-title truncate">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="modal-close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div
          className="skeleton-in min-h-0 flex-1 space-y-5 overflow-hidden p-4 sm:p-5"
          role="status"
          aria-busy="true"
          aria-label="불러오는 중"
        >
          {tabs > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {times(tabs).map((i) => (
                <Bar key={i} className="h-8 w-full" />
              ))}
            </div>
          )}
          {times(4).map((i) => (
            <div key={i} className="space-y-2.5 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <Bar className="h-4 w-2/5" />
              <Bar className="w-full" />
              <Bar className="w-11/12" />
              <Bar className="w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
