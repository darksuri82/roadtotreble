import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import {
  backupAndClearCareerSave,
  downloadSaveExport,
  requestBootToTitle,
} from '../../store/saveRecovery';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
  confirmReset: boolean;
  exportDone: boolean | null;
}

/**
 * v12.61: top-level safety net. A render error used to leave a permanent blank screen; now the player
 * can retry, return to the title (the save is kept), export the save file, or back it up and start over.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null, confirmReset: false, exportDone: null };

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (typeof console !== 'undefined') {
      console.error('[RoadToTreble] render error', error, info.componentStack);
    }
  }

  private handleRetry = () => {
    this.setState({ error: null, confirmReset: false, exportDone: null });
  };

  private handleTitle = () => {
    requestBootToTitle();
    window.location.reload();
  };

  private handleExport = () => {
    this.setState({ exportDone: downloadSaveExport() });
  };

  private handleReset = () => {
    if (!this.state.confirmReset) {
      this.setState({ confirmReset: true });
      return;
    }
    backupAndClearCareerSave();
    window.location.reload();
  };

  render(): ReactNode {
    const { error, confirmReset, exportDone } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-slate-200">
        <div
          role="alertdialog"
          aria-labelledby="app-error-title"
          className="w-full max-w-sm rounded-xl border border-line bg-panel p-5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]"
        >
          <h1 id="app-error-title" className="text-base font-extrabold text-white">
            화면을 그리지 못했습니다
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400 break-keep">
            진행 상황은 저장되어 있습니다.
          </p>

          <div className="mt-4 grid gap-2">
            <button type="button" onClick={this.handleRetry} className="btn-primary w-full min-h-11">
              다시 시도
            </button>
            <button type="button" onClick={this.handleTitle} className="btn-ghost w-full min-h-11">
              타이틀로
            </button>
            <button type="button" onClick={this.handleExport} className="btn-ghost w-full min-h-11">
              세이브 내보내기
            </button>
            <button
              type="button"
              onClick={this.handleReset}
              className={`w-full min-h-11 rounded-lg border px-3 text-sm font-bold transition-colors ${
                confirmReset
                  ? 'border-rose-400/60 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25'
                  : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
              }`}
            >
              {confirmReset ? '한 번 더 누르면 백업 후 새로 시작' : '백업 후 새로 시작'}
            </button>
          </div>

          {exportDone !== null && (
            <p role="status" className="mt-3 text-[11px] text-slate-400">
              {exportDone ? '세이브 파일을 내려받았습니다.' : '내보낼 세이브가 없습니다.'}
            </p>
          )}
          <p className="mt-3 truncate text-[10px] text-slate-500" title={error.message}>
            {error.message}
          </p>
        </div>
      </div>
    );
  }
}
