import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';
import type { InjuryReturnNotification } from '../../types/condition';

interface InjuryReturnToastProps {
  toasts: InjuryReturnNotification[];
  onDismiss: (id?: string) => void;
}

/**
 * Notification banner (at the top, on a phone above the buttons at the foot: the top holds the league place)
 * alerting the manager whenever a previously injured
 * starter fully recovers and is automatically restored to their starting XI slot
 * (v12.91: and whenever a bench man started a match for a starter who was out).
 */
export function InjuryReturnToast({
  toasts,
  onDismiss,
}: InjuryReturnToastProps) {
  const latestId = toasts[0]?.id;

  useEffect(() => {
    if (!latestId) return;
    const timer = window.setTimeout(() => {
      onDismiss(latestId);
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [latestId, onDismiss]);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 sm:bottom-auto sm:top-14 z-[75] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-3">
      {toasts.slice(0, 3).map((item) => (
        <div
          key={item.id}
          role="status"
          aria-live="polite"
          className={`pointer-events-auto flex items-center justify-between gap-2.5 rounded-lg border bg-raised px-3.5 py-2.5 shadow-xl ${
            item.kind === 'cover' ? 'border-amber-400/50' : 'border-emerald-400/55'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {item.kind === 'cover' ? (
              <>
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
                <p className="min-w-0 text-xs font-semibold text-amber-100 leading-snug break-keep">
                  {item.coverName ? (
                    <>
                      <span className="text-white font-extrabold">{item.playerName}</span>{' '}
                      {item.suspended ? '출전 정지' : '결장'} ·{' '}
                      {item.slotLabel ? `${item.slotLabel} ` : ''}
                      <span className="text-white font-extrabold">{item.coverName}</span> 선발
                    </>
                  ) : (
                    <>
                      <span className="text-white font-extrabold">{item.playerName}</span>{' '}
                      {item.suspended ? '그대로 출전' : '부상 출전'} · 대신 뛸 벤치 선수 없음
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <p className="min-w-0 text-xs font-semibold text-emerald-100 leading-snug break-keep">
                  <span className="text-white font-extrabold">{item.playerName}</span>{' '}
                  부상 회복 · {item.slotLabel ? `${item.slotLabel} ` : ''}선발로 돌아왔습니다
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label="알림 닫기"
            className="modal-close shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
