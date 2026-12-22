import {
  AlertTriangle,
  Award,
  Compass,
  Flag,
  Flame,
  Quote,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { readFormationText } from '../../data/formations';
import type { TeamSeasonStory, TeamStoryHighlightKind } from '../../types/legacy';
import { currentStageLabel } from '../../utils/matchStage';
import { keepScoreTogether } from '../../utils/numberFormat';

/** A stored sentence as the screen shows it: formation ids in words, scores kept whole. */
const readLine = (text: string): string => keepScoreTogether(readFormationText(text));

interface TeamIntroBannerProps {
  intro: string;
  compact?: boolean;
  className?: string;
}

/**
 * Expressive 2~3 sentence team narrative summary strip used in Season Summary,
 * Hall of Fame detail, and Daily Ranking detail.
 */
export function TeamIntroBanner({
  intro,
  compact = false,
  className = '',
}: TeamIntroBannerProps) {
  if (!intro.trim()) return null;
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border border-line bg-panel ${
        compact ? 'px-3 py-2.5 text-[11px]' : 'px-4 py-3 text-xs sm:text-[13px]'
      } text-slate-200 leading-relaxed break-keep ${className}`}
    >
      <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
      <p className="min-w-0 flex-1">{readLine(intro)}</p>
    </div>
  );
}

function getHighlightStyle(kind: TeamStoryHighlightKind): {
  icon: React.ReactNode;
  badgeCls: string;
  dotCls: string;
} {
  switch (kind) {
    case 'opening':
      return {
        icon: <Flag className="h-3.5 w-3.5 text-teal-300" />,
        badgeCls: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
        dotCls: 'bg-teal-400',
      };
    case 'slump':
      return {
        icon: <TrendingDown className="h-3.5 w-3.5 text-rose-300" />,
        badgeCls: 'border-rose-500/40 bg-rose-500/12 text-rose-200',
        dotCls: 'bg-rose-400',
      };
    case 'setback':
      return {
        icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />,
        badgeCls: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
        dotCls: 'bg-amber-400',
      };
    case 'turning_point':
      return {
        icon: <Compass className="h-3.5 w-3.5 text-indigo-300" />,
        badgeCls: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
        dotCls: 'bg-indigo-400',
      };
    case 'ucl_final':
      return {
        icon: <Trophy className="h-3.5 w-3.5 text-sky-300" />,
        badgeCls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
        dotCls: 'bg-sky-400',
      };
    case 'title_match':
      return {
        icon: <Trophy className="h-3.5 w-3.5 text-amber-300" />,
        badgeCls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
        dotCls: 'bg-amber-400',
      };
    case 'comeback':
      return {
        icon: <Zap className="h-3.5 w-3.5 text-rose-300" />,
        badgeCls: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
        dotCls: 'bg-rose-400',
      };
    case 'awakening':
      return {
        icon: <Flame className="h-3.5 w-3.5 text-orange-300" />,
        badgeCls: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
        dotCls: 'bg-orange-400',
      };
    case 'overachieve':
    case 'streak':
      return {
        icon: <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />,
        badgeCls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
        dotCls: 'bg-emerald-400',
      };
    case 'best_match':
      return {
        icon: <Sparkles className="h-3.5 w-3.5 text-cyan-300" />,
        badgeCls: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
        dotCls: 'bg-cyan-400',
      };
    case 'epilogue':
      return {
        icon: <Award className="h-3.5 w-3.5 text-amber-300" />,
        badgeCls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
        dotCls: 'bg-amber-400',
      };
    case 'cup_final':
    case 'ace':
    default:
      return {
        icon: <Award className="h-3.5 w-3.5 text-violet-300" />,
        badgeCls: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
        dotCls: 'bg-violet-400',
      };
  }
}

interface TeamStoryTabProps {
  story: TeamSeasonStory;
  clubName?: string;
  showIntroBanner?: boolean;
}

/**
 * Chronological season chronicle timeline view of a club's narrative journey.
 */
export function TeamStoryTab({
  story,
  clubName,
  showIntroBanner = true,
}: TeamStoryTabProps) {
  return (
    <div className="space-y-3 break-keep">
      {showIntroBanner && <TeamIntroBanner intro={story.intro} />}

      {story.highlights.length === 0 ? (
        <div className="empty-state">
          {clubName ? `${clubName}의 ` : ''}시즌 장면이 아직 없습니다.
        </div>
      ) : (
        <div className="relative space-y-2.5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-line-strong">
          {story.highlights.map((item, idx) => {
            const st = getHighlightStyle(item.kind);
            return (
              <div
                key={`${item.kind}-${idx}`}
                className="relative rounded-lg border border-line bg-panel px-3.5 py-3"
              >
                <span
                  className={`absolute -left-[14.5px] top-4 h-2.5 w-2.5 rounded-full ring-4 ring-line ${st.dotCls}`}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.period && (
                      <span className="hud-chip font-mono">
                        {currentStageLabel(item.period)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${st.badgeCls}`}
                    >
                      {st.icon}
                      {item.tag}
                    </span>
                  </div>
                  {item.metric && (
                    <span className="hud-chip font-mono">
                      {readLine(item.metric)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-xs sm:text-sm font-extrabold text-white">
                  {readLine(currentStageLabel(item.title))}
                </div>
                <p className="mt-1 text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                  {readLine(currentStageLabel(item.detail))}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
