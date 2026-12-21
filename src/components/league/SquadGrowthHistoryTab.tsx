import { useMemo, useState } from 'react';
import { formatKnownPlayerAge } from '../../engine/dynastyAgingEngine';
import {
  buildSquadGrowthOverview,
  countGrowthEntriesAfter,
  getGrowthEntrySortKey,
  resolvePlayerGrowthSummary,
  type GrowthLogContext,
  type PlayerGrowthSummary,
  type SquadGrowthOverview,
} from '../../engine/growthLogEngine';
import {
  evaluateRoleMasteryProgress,
  getRoleStatProgressSummary,
  ROLE_DEV_CAREER_STAT_CAP,
  ROLE_DEV_SEASON_STAT_CAP,
} from '../../engine/roleDevelopmentEngine';
import type { AcademyGrowthEvent, AwakeningPremonitionRecord, SeasonState } from '../../types/game';
import type { Player, PlayerGrowthLogEntry } from '../../types/player';
import {
  PLAYER_ROLE_DEFINITIONS,
  type PlayerRoleId,
  type PlayerTacticsConfig,
} from '../../types/tactics';

// ============================================================================
// Shared helpers
// ============================================================================

const STAT_CHIP_CLASSES: Record<string, string> = {
  SHO: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
  PAS: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
  CRO: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
  DRI: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  AER: 'border-violet-400/30 bg-violet-500/10 text-violet-200',
  DEF: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  PAC: 'border-yellow-400/30 bg-yellow-500/10 text-yellow-200',
  PHY: 'border-orange-400/30 bg-orange-500/10 text-orange-200',
  IQ: 'border-teal-400/30 bg-teal-500/10 text-teal-200',
};
const GK_STAT_CHIP_CLASS = 'border-lime-400/30 bg-lime-500/10 text-lime-200';

function statChipClass(key: string): string {
  return STAT_CHIP_CLASSES[key] ?? GK_STAT_CHIP_CLASS;
}

const COMPETITION_SHORT: Record<'league' | 'cup' | 'ucl', string> = {
  league: '리그',
  cup: '컵',
  ucl: 'UCL',
};

export function formatGrowthEntryWhen(entry: PlayerGrowthLogEntry): string {
  if (entry.phase === 'offseason') return `S${entry.season} 오프시즌`;
  if (entry.phase === 'midseason') return `S${entry.season} 전반기 점검`;
  if (entry.round <= 0) return `S${entry.season}`;
  const comp = entry.competition ? COMPETITION_SHORT[entry.competition] : '';
  return `S${entry.season} ${comp} ${entry.round}R`.replace(/\s+/g, ' ');
}

const KIND_LABEL: Record<PlayerGrowthLogEntry['kind'], string> = {
  role_stat: '능력치',
  playstyle_unlock: '스타일',
  awakening: '각성',
  youth_or_season: '성장',
};

const KIND_CHIP_CLASS: Record<PlayerGrowthLogEntry['kind'], string> = {
  role_stat: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
  playstyle_unlock: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
  awakening: 'border-rose-400/40 bg-rose-500/12 text-rose-200',
  youth_or_season: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
};

/** One-line description of a growth entry (no player name). */
export function describeGrowthEntry(entry: PlayerGrowthLogEntry): string {
  const ovrPart =
    typeof entry.ovrBefore === 'number' &&
    typeof entry.ovrAfter === 'number' &&
    entry.ovrAfter > entry.ovrBefore
      ? `OVR ${entry.ovrBefore}→${entry.ovrAfter}`
      : '';
  switch (entry.kind) {
    case 'role_stat': {
      if (entry.gainCount !== undefined) {
        return `역할 실전 성장 누적 +${entry.gainCount}`;
      }
      const d = entry.statDeltas?.[0];
      const statPart = d ? `${d.key} ${d.before}→${d.after}` : '세부 능력치 +1';
      const rolePart = entry.roleLabel ? `${entry.roleLabel} 실전 · ` : '';
      return `${rolePart}${statPart}${ovrPart ? ` · ${ovrPart}` : ''}`;
    }
    case 'playstyle_unlock': {
      const rolePart = entry.roleLabel ? ` · ${entry.roleLabel}` : '';
      const ratingPart =
        typeof entry.avgRating === 'number' && entry.avgRating > 0
          ? ` 평점 ${entry.avgRating.toFixed(2)}`
          : '';
      return `「${entry.playstyleName ?? entry.playstyleId ?? '스타일'}」 영구 해금${rolePart}${ratingPart}`;
    }
    case 'awakening':
      return `포텐 각성 · ${ovrPart || 'OVR 상승'}`;
    case 'youth_or_season': {
      const head =
        entry.source === 'youth_match'
          ? '성골 유스 실전 성장'
          : entry.source === 'academy'
            ? '아카데미 성장'
            : '오프시즌 성장';
      const top = (entry.statDeltas ?? [])
        .slice(0, 2)
        .map((d) => `${d.key}+${d.after - d.before}`)
        .join(' ');
      return `${head}${ovrPart ? ` · ${ovrPart}` : ''}${top ? ` · ${top}` : ''}`;
    }
    default:
      return '';
  }
}

export function buildGrowthLogContext(
  season: SeasonState | null | undefined,
  fallbackSeason = 1,
): GrowthLogContext {
  if (!season) return { currentSeason: fallbackSeason };
  return {
    currentSeason: season.seasonNumber ?? fallbackSeason,
    youthMatchGrowthEvents: season.youthMatchGrowthEvents ?? [],
    academyGrowthEvents: season.academyGrowthEvents ?? [],
    awakenedPlayers: season.awakenedPlayers ?? {},
  };
}

// ============================================================================
// New-entry badge (seen marker kept in localStorage, updated only on user action)
// ============================================================================

const SEEN_KEY_PREFIX = 'rtt-growth-log-seen:';

function readSeenKey(storageKey: string): number {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY_PREFIX + storageKey);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

/**
 * Squad growth overview + "new since last opened" count for the `[성장 기록]` tab badge.
 * `markSeen` is meant to be called from the tab's click/change handler (never from an effect).
 */
export function useSquadGrowthOverview(params: {
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  season: SeasonState | null | undefined;
  storageKey: string;
}): { overview: SquadGrowthOverview; newCount: number; markSeen: () => void } {
  const { starters, bench, season, storageKey } = params;
  const overview = useMemo(
    () => buildSquadGrowthOverview([...starters, ...bench], buildGrowthLogContext(season)),
    [starters, bench, season],
  );
  const [seenKey, setSeenKey] = useState<number>(() => readSeenKey(storageKey));
  const newCount = countGrowthEntriesAfter(overview.feed, seenKey);
  const markSeen = () => {
    const latest = overview.feed.reduce(
      (m, item) => Math.max(m, item.entry.legacy ? 0 : getGrowthEntrySortKey(item.entry)),
      seenKey,
    );
    if (latest === seenKey) return;
    setSeenKey(latest);
    try {
      window.localStorage.setItem(SEEN_KEY_PREFIX + storageKey, String(latest));
    } catch {
      /* storage unavailable — badge simply stays session-local */
    }
  };
  return { overview, newCount, markSeen };
}

// ============================================================================
// Small building blocks
// ============================================================================

function StatChips({
  totals,
  limit = 6,
}: {
  totals: readonly { key: string; gain: number }[];
  limit?: number;
}) {
  if (totals.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {totals.slice(0, limit).map((t) => (
        <span
          key={t.key}
          className={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-black tabular-nums ${statChipClass(t.key)}`}
        >
          {t.key} +{t.gain}
        </span>
      ))}
    </div>
  );
}

function ProgressBar({ pct, tone }: { pct: number; tone: 'sky' | 'amber' | 'rose' | 'violet' }) {
  const fill =
    tone === 'amber'
      ? 'bg-amber-400/80'
      : tone === 'rose'
        ? 'bg-rose-400/80'
        : tone === 'violet'
          ? 'bg-violet-400/80'
          : 'bg-sky-400/80';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <div
        className={`h-full rounded-full ${fill}`}
        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
      />
    </div>
  );
}

function OvrDelta({ from, to }: { from: number; to: number }) {
  const delta = to - from;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-line bg-canvas px-1.5 py-px text-[10.5px] font-bold tabular-nums text-slate-300">
      {from}
      <span className="text-slate-500">→</span>
      <span className="text-white">{to}</span>
      {delta > 0 && <span className="text-emerald-300">(+{delta})</span>}
    </span>
  );
}

function PlayerNameLink({
  player,
  onInspect,
}: {
  player: Player;
  onInspect?: (playerId: string) => void;
}) {
  if (!onInspect) {
    return <span className="min-w-0 truncate font-bold text-white">{player.name}</span>;
  }
  return (
    <button
      type="button"
      onClick={() => onInspect(player.id)}
      className="min-w-0 truncate text-left font-bold text-white underline-offset-2 hover:underline cursor-pointer"
    >
      {player.name}
    </button>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-dashed border-line bg-canvas px-3 py-5 text-center text-[11px] text-slate-500">
      {text}
    </div>
  );
}

// ============================================================================
// Squad tab
// ============================================================================

type GrowthFilter = 'all' | 'stats' | 'styles' | 'awakening';

const FILTERS: { id: GrowthFilter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'stats', label: '능력치 성장' },
  { id: 'styles', label: '스타일 해금' },
  { id: 'awakening', label: '포텐 각성' },
];

const FEED_RENDER_LIMIT = 60;

interface SquadGrowthHistoryTabProps {
  overview: SquadGrowthOverview;
  starters: readonly (Player | null)[];
  playerTactics: PlayerTacticsConfig | null | undefined;
  focusedPlayerIds: readonly string[];
  awakeningPremonitions: Record<string, AwakeningPremonitionRecord>;
  awakeningProgressByPlayerId: Record<string, number>;
  onInspectPlayer?: (playerId: string) => void;
  /** youth-academy OVR changes (academy players are not in the squad feed) */
  academyGrowthEvents?: readonly AcademyGrowthEvent[];
  /** empty-state action: jump to the training ground tab */
  onOpenTraining?: () => void;
}

export function SquadGrowthHistoryTab({
  overview,
  starters,
  playerTactics,
  focusedPlayerIds,
  awakeningPremonitions,
  awakeningProgressByPlayerId,
  onInspectPlayer,
  academyGrowthEvents = [],
  onOpenTraining,
}: SquadGrowthHistoryTabProps) {
  const [filter, setFilter] = useState<GrowthFilter>('all');

  const roleByPlayerId = useMemo(() => {
    const m = new Map<string, PlayerRoleId>();
    for (const r of playerTactics?.individualRoles ?? []) m.set(r.playerId, r.roleId);
    return m;
  }, [playerTactics]);
  const focal = playerTactics?.focalPoint ?? null;

  const statPlayers = overview.summaries
    .filter(({ summary, player }) => {
      const dev = player.roleDev;
      return (
        summary.totalStatGain > 0 ||
        summary.ovrDelta > 0 ||
        (dev && (dev.progress > 0 || dev.careerStatGains > 0)) ||
        roleByPlayerId.has(player.id)
      );
    })
    .sort(
      (a, b) =>
        b.summary.totalStatGain - a.summary.totalStatGain ||
        b.summary.ovrDelta - a.summary.ovrDelta,
    );

  const unlockItems = overview.summaries
    .flatMap(({ player, summary }) => summary.unlocks.map((entry) => ({ player, entry })))
    .sort((a, b) => getGrowthEntrySortKey(b.entry) - getGrowthEntrySortKey(a.entry));

  const masteryInProgress = starters
    .filter((p): p is Player => Boolean(p && roleByPlayerId.has(p.id)))
    .map((p) => ({ player: p, mastery: evaluateRoleMasteryProgress(p, roleByPlayerId.get(p.id)!) }))
    .filter(({ mastery }) => mastery.eligible && !mastery.allGatesPassed);

  const awakened = overview.summaries.filter(({ summary }) => summary.awakening);
  const playersById = new Map(overview.summaries.map(({ player }) => [player.id, player]));
  const premonitionPlayers = Object.keys(awakeningPremonitions)
    .map((id) => playersById.get(id))
    .filter((p): p is Player => Boolean(p && !p.awakening));
  const focusedPlayers = focusedPlayerIds
    .map((id) => playersById.get(id))
    .filter((p): p is Player => Boolean(p && !p.awakening));

  return (
    <div className="space-y-2.5">
      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">누적 스탯 성장</div>
          <div className="text-sm font-black tabular-nums text-sky-200">+{overview.totalStatGain}</div>
        </div>
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">해금 스타일</div>
          <div className="text-sm font-black tabular-nums text-amber-200">{overview.unlockedStyleCount}개</div>
        </div>
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">포텐 각성</div>
          <div className="text-sm font-black tabular-nums text-rose-200">{overview.awakenedCount}명</div>
        </div>
      </div>

      {/* Filter subtabs */}
      <div className="flex items-center gap-0.5 overflow-x-auto rounded-md border border-line bg-canvas p-0.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`min-h-7 shrink-0 flex-1 rounded px-2 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
              filter === f.id
                ? 'bg-hover text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filter === 'all' && (
        <div className="rounded-md border border-line bg-canvas">
          {overview.feed.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-3 py-5 text-center text-[11px] text-slate-500">
              <span>아직 기록된 성장이 없습니다</span>
              {onOpenTraining && (
                <button
                  type="button"
                  onClick={onOpenTraining}
                  className="inline-flex min-h-8 items-center rounded-md border border-teal-400/40 px-3 text-[11px] font-bold text-teal-200 transition-colors duration-150 hover:bg-teal-500/10 cursor-pointer"
                >
                  훈련장에 선수 투입
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {overview.feed.slice(0, FEED_RENDER_LIMIT).map(({ player, entry }) => (
                <li
                  key={`${player.id}-${entry.id}`}
                  className="flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="hud-chip shrink-0">{formatGrowthEntryWhen(entry)}</span>
                  <span
                    className={`shrink-0 rounded border px-1 py-px text-[9.5px] font-black ${KIND_CHIP_CLASS[entry.kind]}`}
                  >
                    {KIND_LABEL[entry.kind]}
                  </span>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <PlayerNameLink player={player} onInspect={onInspectPlayer} />
                    <span className="min-w-0 truncate text-slate-300">{describeGrowthEntry(entry)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {filter === 'all' && academyGrowthEvents.length > 0 && (
        <div className="rounded-md border border-line bg-canvas">
          <div className="border-b border-line px-2.5 py-1.5 text-[10.5px] font-bold text-emerald-200">
            유스 아카데미 성장
          </div>
          <ul className="divide-y divide-line">
            {[...academyGrowthEvents]
              .sort((a, b) => b.season - a.season || b.round - a.round)
              .slice(0, FEED_RENDER_LIMIT)
              .map((ev) => (
                <li key={ev.id} className="flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-[11px]">
                  <span className="hud-chip shrink-0">
                    S{ev.season} {ev.checkpoint === 'offseason' ? '오프시즌' : '전반기 점검'}
                  </span>
                  <span className={`shrink-0 rounded border px-1 py-px text-[9.5px] font-black ${KIND_CHIP_CLASS.youth_or_season}`}>
                    유스
                  </span>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="min-w-0 truncate font-bold text-slate-100">{ev.playerName}</span>
                    <span className="shrink-0 tabular-nums text-slate-300">
                      OVR {ev.oldOvr}→{ev.newOvr}
                      <span className={ev.ovrDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                        {' '}({ev.ovrDelta >= 0 ? `+${ev.ovrDelta}` : ev.ovrDelta})
                      </span>
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}

      {filter === 'stats' && (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {statPlayers.length === 0 && <EmptyLine text="아직 기록된 능력치 성장이 없습니다" />}
          {statPlayers.map(({ player, summary }) => {
            const roleId = roleByPlayerId.get(player.id) ?? null;
            const focalMode = focal?.playerId === player.id ? focal.mode : null;
            const prog = getRoleStatProgressSummary(player, roleId, focalMode);
            return (
              <div key={player.id} className="space-y-1.5 rounded-md border border-line bg-canvas px-2.5 py-2">
                <div className="flex min-w-0 items-center gap-1.5 text-xs">
                  <PlayerNameLink player={player} onInspect={onInspectPlayer} />
                  <span className="shrink-0 text-[10px] font-bold text-slate-500">
                    {player.position}{formatKnownPlayerAge(player) ? ` · ${formatKnownPlayerAge(player)}` : ''}
                  </span>
                  <span className="ml-auto shrink-0">
                    <OvrDelta from={summary.initialOvr} to={summary.currentOvr} />
                  </span>
                </div>
                <StatChips totals={summary.statTotals} />
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="min-w-0 truncate">
                      {roleId ? PLAYER_ROLE_DEFINITIONS[roleId].shortName : '역할 미지정'}
                      {prog.cappedReason ? ` · ${prog.cappedReason}` : ` · 다음 ${prog.targetStatsLabel}`}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      시즌 {prog.seasonStatGains}/{ROLE_DEV_SEASON_STAT_CAP} · 통산 {prog.careerStatGains}/{ROLE_DEV_CAREER_STAT_CAP}
                    </span>
                  </div>
                  <ProgressBar pct={prog.progressPct} tone="sky" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filter === 'styles' && (
        <div className="space-y-2">
          {unlockItems.length === 0 && masteryInProgress.length === 0 && (
            <EmptyLine text="해금한 스타일이 아직 없습니다" />
          )}
          {unlockItems.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {unlockItems.map(({ player, entry }) => (
                <div
                  key={entry.id}
                  className="space-y-1 rounded-md border border-amber-400/30 bg-canvas px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-xs">
                    <PlayerNameLink player={player} onInspect={onInspectPlayer} />
                    <span className="shrink-0 text-[10px] font-bold text-slate-500">{player.position}</span>
                    <span className="ml-auto hud-chip shrink-0">{formatGrowthEntryWhen(entry)}</span>
                  </div>
                  <div className="text-[12px] font-black text-amber-200">
                    「{entry.playstyleName ?? entry.playstyleId}」
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    {entry.roleLabel ? `${entry.roleLabel} 실전 활약` : '역할 실전 활약'}
                    {typeof entry.avgRating === 'number' && entry.avgRating > 0
                      ? ` · 평균 평점 ${entry.avgRating.toFixed(2)}`
                      : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
          {masteryInProgress.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">해금 진행 중</div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {masteryInProgress.map(({ player, mastery }) => {
                  const gates = [
                    {
                      label: '출전',
                      value: `${mastery.matches}/${mastery.minMatches}`,
                      pct: (mastery.matches / mastery.minMatches) * 100,
                      ok: mastery.matches >= mastery.minMatches,
                    },
                    {
                      label: '품질',
                      value: `${mastery.qualityPoints.toFixed(1)}/${mastery.qualityTarget}`,
                      pct: (mastery.qualityPoints / mastery.qualityTarget) * 100,
                      ok: mastery.gateAPassed,
                    },
                    {
                      label: '평점',
                      value: mastery.matches > 0 ? `${mastery.avgRating.toFixed(2)}/${mastery.minAvgRating}` : `-/${mastery.minAvgRating}`,
                      pct: mastery.matches > 0 ? (mastery.avgRating / mastery.minAvgRating) * 100 : 0,
                      ok: mastery.gateBPassed,
                    },
                    {
                      label: '임팩트',
                      value: mastery.impactLabel || `${mastery.impactCurrent}/${mastery.impactTarget}`,
                      pct: (mastery.impactCurrent / Math.max(1, mastery.impactTarget)) * 100,
                      ok: mastery.gateCPassed,
                    },
                  ];
                  return (
                    <div key={player.id} className="space-y-1.5 rounded-md border border-line bg-canvas px-2.5 py-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-xs">
                        <PlayerNameLink player={player} onInspect={onInspectPlayer} />
                        <span className="shrink-0 text-[10px] font-bold text-slate-500">
                          {PLAYER_ROLE_DEFINITIONS[mastery.roleId].shortName}
                        </span>
                        <span className="ml-auto shrink-0 text-[10.5px] font-bold text-amber-200/90">
                          →「{mastery.targetPlaystyleName}」
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                        {gates.map((g) => (
                          <div key={g.label} className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1 text-[10px] tabular-nums">
                              <span className={g.ok ? 'font-bold text-emerald-300' : 'text-slate-500'}>
                                {g.ok ? '✓ ' : ''}
                                {g.label}
                              </span>
                              <span className="truncate text-slate-400">{g.value}</span>
                            </div>
                            <ProgressBar pct={g.ok ? 100 : g.pct} tone="amber" />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {filter === 'awakening' && (
        <div className="space-y-2">
          {awakened.length === 0 && premonitionPlayers.length === 0 && focusedPlayers.length === 0 && (
            <EmptyLine text="아직 포텐 각성 기록이 없습니다" />
          )}
          {awakened.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {awakened.map(({ player, summary }) => (
                <AwakeningCard
                  key={player.id}
                  player={player}
                  summary={summary}
                  onInspect={onInspectPlayer}
                />
              ))}
            </div>
          )}
          {(premonitionPlayers.length > 0 || focusedPlayers.length > 0) && (
            <div className="space-y-1.5 rounded-md border border-line bg-canvas px-2.5 py-2">
              <div className="text-[11px] font-bold text-slate-400">각성 진행</div>
              {premonitionPlayers.map((p) => (
                <div key={`pm-${p.id}`} className="flex min-w-0 items-center gap-1.5 text-[11px]">
                  <span className="shrink-0 rounded border border-violet-400/40 bg-violet-500/12 px-1 py-px text-[9.5px] font-black text-violet-200">
                    ⚡꿈틀
                  </span>
                  <PlayerNameLink player={p} onInspect={onInspectPlayer} />
                  <span className="ml-auto shrink-0 text-[10px] tabular-nums text-slate-500">OVR {p.ovr}</span>
                </div>
              ))}
              {focusedPlayers
                .filter((p) => !awakeningPremonitions[p.id])
                .map((p) => {
                  const pct = Math.max(0, Math.min(100, awakeningProgressByPlayerId[p.id] ?? 0));
                  return (
                    <div key={`fd-${p.id}`} className="space-y-0.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
                        <span className="shrink-0 hud-chip">집중 육성</span>
                        <PlayerNameLink player={p} onInspect={onInspectPlayer} />
                        <span className="ml-auto shrink-0 text-[10px] tabular-nums text-slate-400">
                          {Math.round(pct)}%
                        </span>
                      </div>
                      <ProgressBar pct={pct} tone="violet" />
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AwakeningCard({
  player,
  summary,
  onInspect,
}: {
  player: Player;
  summary: PlayerGrowthSummary;
  onInspect?: (playerId: string) => void;
}) {
  const entry = summary.awakening!;
  const from = entry.ovrBefore ?? player.ovr;
  const to = entry.ovrAfter ?? player.ovr;
  return (
    <div className="overflow-hidden rounded-md border border-rose-500/40 bg-canvas">
      <div className="flex min-w-0 items-center gap-1.5 border-b border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs">
        <PlayerNameLink player={player} onInspect={onInspect} />
        <span className="shrink-0 text-[10px] font-bold text-rose-200/80">{player.position}</span>
        <span className="ml-auto hud-chip shrink-0">{formatGrowthEntryWhen(entry)}</span>
      </div>
      <div className="space-y-1.5 px-2.5 py-2">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          원래 → 각성
          <OvrDelta from={from} to={to} />
        </div>
        <div className="space-y-1">
          {(entry.statDeltas ?? []).slice(0, 4).map((d) => (
            <div key={d.key} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-1.5 text-[10px] tabular-nums">
              <span className="font-bold text-slate-400">{d.key}</span>
              <div className="relative h-1.5 overflow-hidden rounded-full bg-raised">
                <div className="absolute inset-y-0 left-0 rounded-full bg-slate-500/60" style={{ width: `${Math.min(100, d.before)}%` }} />
                <div
                  className="absolute inset-y-0 rounded-full bg-rose-400/85"
                  style={{ left: `${Math.min(100, d.before)}%`, width: `${Math.max(0, Math.min(100, d.after) - Math.min(100, d.before))}%` }}
                />
              </div>
              <span className="text-slate-300">
                {d.before}→<span className="font-bold text-rose-200">{d.after}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Player detail subtab
// ============================================================================

export function PlayerGrowthDetailPanel({
  player,
  ctx,
}: {
  player: Player;
  ctx: GrowthLogContext;
}) {
  const summary = resolvePlayerGrowthSummary(player, ctx);
  const timeline = [...summary.entries].reverse();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">OVR 변화</div>
          <div className="text-[12px] font-black tabular-nums text-white">
            {summary.initialOvr}→{summary.currentOvr}
            {summary.ovrDelta > 0 && <span className="ml-1 text-emerald-300">+{summary.ovrDelta}</span>}
          </div>
        </div>
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">누적 스탯</div>
          <div className="text-[12px] font-black tabular-nums text-sky-200">+{summary.totalStatGain}</div>
        </div>
        <div className="rounded-md border border-line bg-canvas px-2 py-1.5">
          <div className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">해금 · 각성</div>
          <div className="text-[12px] font-black tabular-nums text-amber-200">
            {summary.unlocks.length}개
            <span className="text-slate-600"> · </span>
            <span className={summary.awakening ? 'text-rose-200' : 'text-slate-500'}>
              {summary.awakening ? '각성' : '-'}
            </span>
          </div>
        </div>
      </div>

      {summary.statTotals.length > 0 && <StatChips totals={summary.statTotals} limit={10} />}

      {summary.unlocks.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {summary.unlocks.map((u) => (
            <span
              key={u.id}
              className="inline-flex items-center rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-px text-[10px] font-black text-amber-200"
            >
              「{u.playstyleName ?? u.playstyleId}」
            </span>
          ))}
        </div>
      )}

      <div className="rounded-md border border-line bg-canvas">
        {timeline.length === 0 ? (
          <div className="px-3 py-5 text-center text-[11px] text-slate-500">아직 기록된 성장이 없습니다</div>
        ) : (
          <ul className="divide-y divide-line">
            {timeline.map((entry) => (
              <li key={entry.id} className="flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-[11px]">
                <span className="hud-chip shrink-0">{formatGrowthEntryWhen(entry)}</span>
                <span
                  className={`shrink-0 rounded border px-1 py-px text-[9.5px] font-black ${KIND_CHIP_CLASS[entry.kind]}`}
                >
                  {KIND_LABEL[entry.kind]}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-300">{describeGrowthEntry(entry)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
