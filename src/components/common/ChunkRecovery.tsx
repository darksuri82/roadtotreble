import { RefreshCw, X } from 'lucide-react';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';

interface ChunkRecoveryBodyProps {
  busy: boolean;
  onRetry: () => void;
}

/** A plug pulled out of its socket (16 x 10 dots). */
function UnpluggedPixel() {
  return (
    <svg viewBox="0 0 16 10" className="pixel-crisp h-10 w-16 shrink-0" aria-hidden="true">
      <path fill="#64748b" d="M0 5h2v1H0zM14 5h2v1h-2z" />
      <path fill="#cbd5e1" d="M2 3h3v1h1v3H5v1H2z" />
      <path fill="#94a3b8" d="M2 7h3v1H2zM11 3h3v5h-3V7h-1V4h1z" />
      <path fill="#e2e8f0" d="M6 4h1v1H6zM6 6h1v1H6z" />
      <path fill="#fbbf24" d="M8 0h1v2H8zM6 1h1v1H6zM10 1h1v1h-1zM8 8h1v2H8z" />
    </svg>
  );
}

function RecoveryMessage() {
  return (
    <div className="min-w-0">
      <p className="text-sm font-extrabold text-white break-keep">화면을 불러오지 못했습니다</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-400 break-keep">
        연결을 확인하고 다시 시도해 주세요. 게임이 새 버전으로 바뀐 뒤라면 새로고침해야 열립니다.
      </p>
    </div>
  );
}

function RecoveryButtons({ busy, onRetry }: ChunkRecoveryBodyProps) {
  return (
    <>
      <button
        type="button"
        data-sfx="none"
        onClick={() => window.location.reload()}
        className="btn-ghost min-h-11 px-4 text-sm"
      >
        새로고침
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onRetry}
        className="btn-primary min-h-11 px-4 text-sm"
      >
        <RefreshCw className="h-4 w-4" />
        {busy ? '불러오는 중' : '다시 시도'}
      </button>
    </>
  );
}

/** A window whose file did not arrive: the game behind it keeps running. */
export function ChunkRecoveryModal({
  title,
  onClose,
  busy,
  onRetry,
}: ChunkRecoveryBodyProps & { title: string; onClose: () => void }) {
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <ModalBodyLock />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="modal-panel flex w-full max-w-sm flex-col overflow-hidden"
      >
        <div className="modal-header">
          <h2 className="modal-title truncate">{title}</h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="modal-close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-4 p-4">
          <UnpluggedPixel />
          <RecoveryMessage />
        </div>
        <div className="modal-footer">
          <RecoveryButtons busy={busy} onRetry={onRetry} />
        </div>
      </div>
    </div>
  );
}

/** A screen whose file did not arrive: the header stays, and there is a way out. */
export function ChunkRecoveryScreen({
  onLeave,
  busy,
  onRetry,
}: ChunkRecoveryBodyProps & { onLeave: () => void }) {
  return (
    <div className="mx-auto w-full max-w-md px-3 py-10" role="alert">
      <div className="rounded-xl border border-line bg-panel p-5">
        <div className="flex items-center gap-4">
          <UnpluggedPixel />
          <RecoveryMessage />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <RecoveryButtons busy={busy} onRetry={onRetry} />
          <button
            type="button"
            data-sfx="close"
            onClick={onLeave}
            className="btn-ghost col-span-2 min-h-11 px-4 text-sm"
          >
            나가기
          </button>
        </div>
      </div>
    </div>
  );
}
