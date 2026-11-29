import {
  Flame,
  MessageCircle,
  Newspaper,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { SeasonNewsFeedState } from '../../types/dynasty';
import { InfoHelpButton } from './InfoHelpButton';

interface NewsFeedModalProps {
  open: boolean;
  feed: SeasonNewsFeedState | undefined;
  clubName: string;
  onClose: () => void;
  onMarkRead: () => void;
}

const CATEGORY_BADGE = {
  transfer_spoiler: {
    label: '이적·NFS 스포일러',
    cls: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  training: {
    label: '훈련장·각성',
    cls: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
  },
  tactics: {
    label: '전술·경기 예고',
    cls: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  },
  media: {
    label: '현지 매체 속보',
    cls: 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200',
  },
  community: {
    label: '팬 커뮤 베댓',
    cls: 'border-rose-400/40 bg-rose-500/12 text-rose-200',
  },
} as const;

export function NewsFeedModal({
  open,
  feed,
  clubName,
  onClose,
  onMarkRead,
}: NewsFeedModalProps) {
  useBodyScrollLock(open);

  useEffect(() => {
    if (open && (feed?.unreadCount ?? 0) > 0) {
      onMarkRead();
    }
  }, [open, feed?.unreadCount, onMarkRead]);

  if (!open) return null;

  const items = feed?.items ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2.5 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0d131c] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#111822] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Newspaper className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
              뉴스 · 여론 브리핑
            </h2>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap">
              {clubName}
            </span>
            <InfoHelpButton
              title="리그 뉴스 · 여론 활용법"
              align="left"
              guideTab="legacy"
              items={[
                '매 라운드 현지 언론 속보와 팬 커뮤니티 베스트 댓글 2~4건이 자동 갱신됩니다.',
                '이적시장 1~3라운드 전에는 타 구단 핵심 에이스 NFS 해제·급매 루머 등 실전 스포일러를 미리 확인할 수 있습니다.',
                '훈련장 ⚡꿈틀 근접 원석 소식과 AI의 전술 파훼 경고가 뜨면 스쿼드/전술 탭에서 바로 대응해 보세요.',
              ]}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Single-scroll Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-4 space-y-3">
          {items.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0b1018] p-8 text-center text-xs text-slate-400">
              첫 경기를 치르면 현지 매체 속보 · 이적/훈련장 스포일러 · 팬 커뮤니티 반응이 업데이트됩니다.
            </div>
          ) : (
            items.map((item) => {
              const meta = CATEGORY_BADGE[item.category];
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-[#111822] p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded border px-1.5 py-px font-extrabold whitespace-nowrap ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-bold text-slate-400">
                        {item.sourceLabel}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500">
                      {item.competition === 'ucl'
                        ? `UCL ${item.round}R`
                        : `${item.round}R`}
                    </span>
                  </div>

                  <h3 className="text-xs sm:text-sm font-extrabold text-white break-keep leading-snug">
                    {item.headline}
                  </h3>
                  <p className="text-[11.5px] sm:text-xs text-slate-300 break-keep leading-relaxed">
                    {item.body}
                  </p>

                  {item.spoilerTag && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-300">
                      {item.category === 'training' ? (
                        <Flame className="w-3 h-3" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      {item.spoilerTag}
                    </div>
                  )}

                  {item.comments && item.comments.length > 0 && (
                    <div className="mt-2 space-y-1.5 rounded-lg border border-slate-800/90 bg-[#090d13] p-2.5">
                      <div className="flex items-center gap-1 text-[10px] font-extrabold text-slate-400">
                        <MessageCircle className="w-3 h-3 text-rose-300" />
                        실시간 베스트 댓글
                      </div>
                      {item.comments.map((c, idx) => (
                        <div
                          key={`${item.id}-c-${idx}`}
                          className="flex items-start justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0 break-keep">
                            <span className="font-extrabold text-slate-300 mr-1.5">
                              {c.author}
                            </span>
                            <span className="text-slate-200">{c.text}</span>
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 tabular-nums shrink-0">
                            <ThumbsUp className="w-2.5 h-2.5" />
                            {c.likes}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
