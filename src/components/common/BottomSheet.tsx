import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** stacking level: above the screen it opens from (the fullscreen pitch needs z-[98]) */
  zClass?: string;
  /** card width from 640px */
  widthClass?: string;
  id?: string;
  /** lock the page scroll while open (off when the opener already locks it) */
  lockScroll?: boolean;
  /** drawer: from 1024px a full-height panel on the right edge (the screen on the left stays in view) */
  variant?: 'sheet' | 'drawer';
  /** fixed strip between the title and the scrolling body (tabs) */
  toolbar?: ReactNode;
  /** phones: the whole screen height, so switching tabs never changes the sheet's size */
  phoneFull?: boolean;
}

/**
 * v12.83 a sheet that rises from the bottom on phones and opens as a centred card from 640px.
 * Rendered in place (not portalled) so it also shows inside a fullscreen element. Follows the modal
 * contract (`.modal-backdrop > .modal-panel`, a `닫기` button), so focus, Tab and Esc come from the root hook.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  zClass = 'z-[70]',
  widthClass = 'sm:max-w-lg',
  id,
  lockScroll = true,
  variant = 'sheet',
  toolbar,
  phoneFull = false,
}: BottomSheetProps) {
  const drawer = variant === 'drawer';
  useBodyScrollLock(open && lockScroll);
  if (!open) return null;
  return (
    <div
      className={`modal-backdrop fixed inset-0 ${zClass} flex items-end justify-center sm:items-center sm:p-4 ${
        drawer ? 'lg:items-stretch lg:justify-end lg:p-0' : ''
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`modal-panel sheet-panel flex w-full flex-col overflow-hidden ${widthClass} ${
          drawer ? `sheet-panel--drawer ${phoneFull ? 'lg:max-w-md' : 'lg:max-w-sm'}` : ''
        } ${phoneFull ? 'sheet-panel--full' : ''}`}
      >
        <span className="sheet-handle" aria-hidden />
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 pb-2.5 pt-2.5 sm:pt-3.5">
          <div className="min-w-0">
            <h3 className="modal-title">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[11px] text-slate-400 break-keep">{subtitle}</p>}
          </div>
          <button type="button" aria-label="닫기" onClick={onClose} className="modal-close shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
        {toolbar && <div className="shrink-0 border-b border-line px-4 py-2">{toolbar}</div>}
        <div className="modal-scroll min-h-0 flex-1 px-4 py-3">{children}</div>
        {footer && <div className="border-t border-line px-4 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}
