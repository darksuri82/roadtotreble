import { useRef, useState } from 'react';
import { applySaveImport, downloadSaveExport, parseSaveImport } from '../../store/saveRecovery';
import type { SaveImport } from '../../store/saveRecovery';

const LINK_CLS =
  'min-h-9 rounded-md px-2.5 text-[11px] font-semibold text-slate-400 hover:text-slate-100 touch-manipulation';

function formatSavedAt(iso: string | null): string {
  if (!iso) return '저장 파일';
  const d = new Date(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 파일`;
}

/** v15.4 the save file row under the title menu: take the records out, or put a file back in. */
export function SaveFileMenu() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<SaveImport | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    setNotice(null);
    setPending(null);
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch {
      /* falls through to the same notice */
    }
    const parsed = parseSaveImport(text);
    if (parsed) setPending(parsed);
    else setNotice('이 게임의 저장 파일이 아닙니다');
  };

  const handleApply = () => {
    if (!pending) return;
    if (applySaveImport(pending)) {
      window.location.reload();
      return;
    }
    setPending(null);
    setNotice('저장 공간이 모자라 불러오지 못했습니다');
  };

  return (
    <div className="mt-1.5 sm:mt-2">
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="저장 파일 고르기"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleFile(file);
        }}
      />
      {pending ? (
        <div
          role="alertdialog"
          aria-label="저장 파일 불러오기"
          className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-raised px-3 py-2"
        >
          <p className="min-w-0 flex-1 text-left text-[11px] font-semibold leading-snug text-amber-100 break-keep">
            {formatSavedAt(pending.exportedAt)} · {pending.labels.join(', ')}
            <span className="block text-slate-400">지금 이 기기의 같은 기록은 사라집니다</span>
          </p>
          <button
            id="title-save-import-confirm"
            type="button"
            onClick={handleApply}
            className="min-h-9 shrink-0 rounded-md border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/15 touch-manipulation"
          >
            불러오기
          </button>
          <button
            type="button"
            onClick={() => setPending(null)}
            className="min-h-9 shrink-0 rounded-md border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-hover touch-manipulation"
          >
            취소
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() =>
              setNotice(downloadSaveExport() ? '저장 파일을 내려받았습니다' : '아직 내보낼 기록이 없습니다')
            }
            className={LINK_CLS}
          >
            저장 파일 내보내기
          </button>
          <span aria-hidden className="h-3 w-px bg-line-strong" />
          <button
            id="title-save-import"
            type="button"
            onClick={() => inputRef.current?.click()}
            className={LINK_CLS}
          >
            저장 파일 불러오기
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-center text-[11px] text-slate-400 break-keep">
          {notice}
        </p>
      )}
    </div>
  );
}
