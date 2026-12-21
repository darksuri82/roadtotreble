import { Crown, Flame, Star, Trophy } from 'lucide-react';
import type { ManagerCareerProfile } from '../../types/dynasty';
import type { LeagueId } from '../../types/league';
import { LEAGUE_SHORT_LABELS } from '../../data/leagueShortLabels';

const LEAGUE_SHORT = LEAGUE_SHORT_LABELS;

const LEAGUE_ORDER: LeagueId[] = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'];

export function ManagerCareerBanner({
  profile,
  compact = false,
}: {
  profile: ManagerCareerProfile | undefined;
  compact?: boolean;
}) {
  if (!profile) return null;
  const totalMatches = profile.totalWins + profile.totalDraws + profile.totalLosses;
  const winRate =
    totalMatches > 0 ? Math.round((profile.totalWins / totalMatches) * 1000) / 10 : 0;

  return (
    <div
      className={`rounded-lg border border-line bg-canvas ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="hud-title hud-title--gold text-xs">
          감독 통산 커리어 이력서
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-slate-300">
          <span>
            통산 <strong className="text-white">{profile.totalSeasonsManaged}</strong>시즌
          </span>
          <span>
            승률 <strong className="text-emerald-300">{winRate.toFixed(1)}%</strong>{' '}
            <span className="text-slate-500">
              ({profile.totalWins}승 {profile.totalDraws}무 {profile.totalLosses}패)
            </span>
          </span>
          <span>
            <Flame className="inline w-3 h-3 text-orange-400 -mt-0.5" /> 각성{' '}
            <strong className="text-white">{profile.totalAwakenedPlayers}</strong>명
          </span>
          <span>
            <Crown className="inline w-3 h-3 text-amber-300 -mt-0.5" /> 3시즌 왕조{' '}
            <strong className="text-amber-200">{profile.totalDynastiesCompleted}</strong>회
          </span>
        </div>
      </div>

      {/* 5-League Trophy Cabinet + UCL / Cup */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
        {LEAGUE_ORDER.map((lid) => {
          const cnt = profile.leagueTitlesByLeague[lid] ?? 0;
          return (
            <span
              key={lid}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold whitespace-nowrap tabular-nums ${
                cnt > 0
                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  : 'border-line bg-transparent text-slate-500'
              }`}
            >
              <Trophy className="w-3 h-3" />
              {LEAGUE_SHORT[lid]} {cnt}
            </span>
          );
        })}
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold whitespace-nowrap tabular-nums ${
            profile.totalUclTitles > 0
              ? 'border-sky-400/45 bg-sky-500/12 text-sky-200'
              : 'border-line bg-transparent text-slate-500'
          }`}
        >
          <Star className="h-3 w-3 shrink-0" aria-hidden />
          UCL {profile.totalUclTitles}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-bold whitespace-nowrap tabular-nums ${
            profile.totalCupTitles > 0
              ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
              : 'border-line bg-transparent text-slate-500'
          }`}
        >
          <Trophy className="h-3 w-3 shrink-0" aria-hidden />
          컵 {profile.totalCupTitles}
        </span>
      </div>
    </div>
  );
}
