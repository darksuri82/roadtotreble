import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { downloadSaveExport } from '../../store/saveRecovery';

interface SaveStatusToastProps {
  open: boolean;
  onDismiss: () => void;
}

/** v12.61: one small notice when a save write fails (storage full or blocked), with a file export. */
export function SaveStatusToast({ open, onDismiss }: SaveStatusToastProps) {
  // a new failure is a new notice, however the last one went away
  return open ? <SaveNotice onDismiss={onDismiss} /> : null;
}

function SaveNotice({ onDismiss }: Pick<SaveStatusToastProps, 'onDismiss'>) {
  const [exported, setExported] = useState(false);
  return (
    // phones: above the fixed 경기 진행 · 스킵 bar (it stays until dismissed)
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[76] w-full max-w-md -translate-x-1/2 px-3 max-sm:bottom-20">
      <div
        role="alert"
        className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-amber-400/50 bg-raised px-3.5 py-2.5 shadow-xl"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
        <p className="min-w-0 flex-1 text-xs font-semibold leading-snug text-amber-100 break-keep">
          {exported ? '세이브 파일을 내려받았습니다' : '저장 공간이 모자라 저장하지 못했습니다'}
        </p>
        {!exported && (
          <button
            type="button"
            onClick={() => setExported(downloadSaveExport())}
            className="min-h-9 shrink-0 rounded-md border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/15"
          >
            내보내기
          </button>
        )}
        <button type="button" onClick={onDismiss} aria-label="알림 닫기" className="modal-close shrink-0">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
