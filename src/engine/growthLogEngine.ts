/**
 * v12.43.0 — Player growth log (성장 기록).
 *
 * One chronological record per growth event for the user's club players:
 *  - `role_stat`        역할 실전 세부 능력치 상승 (+ 비유스 OVR 단계)
 *  - `playstyle_unlock` 역할 실전 활약으로 영구 해금한 플레이스타일
 *  - `awakening`        포텐 각성 폭발
 *  - `youth_or_season`  성골 유스 실전 · 아카데미 · 오프시즌 성장
 *
 * Entries carry deterministic ids so the same event recorded twice (patch maps, reload,
 * re-applied awakening) folds into one. Saves without `growthLog` are rebuilt from the
 * fields older versions already kept (`awakening`, `roleDev`, youth/academy growth events).
 */
import { PLAYSTYLES } from '../data/playstyles';
import { ROLE_UNLOCK_PLAYSTYLE_MAP } from '../data/roleUnlockPlaystyles';
import type { AcademyGrowthEvent, YouthMatchGrowthEvent } from '../types/game';
import type {
  Player,
  PlayerAttributes,
  PlayerAwakeningRecord,
  PlayerGrowthLogEntry,
  PlayerGrowthLogKind,
  PlayerGrowthLogSource,
  PlayerGrowthStatDelta,
  PlaystyleId,
  RoleGrowableStatKey,
} from '../types/player';
import { PLAYER_ROLE_DEFINITIONS, type PlayerRoleId } from '../types/tactics';
import { FIELD_ATTR_META, getPlayerAttributes, GK_ATTR_META } from './attributeEngine';

/** Most recent entries kept per player (save size guard) */
export const GROWTH_LOG_MAX_ENTRIES = 40;

const KIND_ORDER: Record<PlayerGrowthLogKind, number> = {
  youth_or_season: 0,
  role_stat: 1,
  playstyle_unlock: 2,
  awakening: 3,
};

export const GROWTH_STAT_SHORT_LABELS: Record<RoleGrowableStatKey, string> = {
  sho: 'SHO',
  pas: 'PAS',
  cro: 'CRO',
  dri: 'DRI',
  aer: 'AER',
  def: 'DEF',
  pac: 'PAC',
  phy: 'PHY',
  iq: 'IQ',
  gk_div: 'DIV',
  gk_han: 'HAN',
  gk_ref: 'REF',
  gk_kic: 'KIC',
  gk_pos: 'POS',
};

/** Chronological sort key: season → (offseason last) → match index → kind */
export function getGrowthEntrySortKey(entry: PlayerGrowthLogEntry): number {
  const season = Number.isFinite(entry.season) ? entry.season : 1;
  const kindRank = KIND_ORDER[entry.kind] ?? 0;
  if (entry.phase === 'offseason') return season * 100000 + 90000 + kindRank;
  const base = entry.matchIndex ?? entry.round ?? 0;
  return season * 100000 + Math.max(0, base) * 10 + kindRank;
}

function compareEntries(a: PlayerGrowthLogEntry, b: PlayerGrowthLogEntry): number {
  return getGrowthEntrySortKey(a) - getGrowthEntrySortKey(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Union by id (later copies win), chronological ascending, newest `GROWTH_LOG_MAX_ENTRIES` kept. */
export function mergeGrowthLogs(
  a: readonly PlayerGrowthLogEntry[] | undefined,
  b: readonly PlayerGrowthLogEntry[] | undefined,
): PlayerGrowthLogEntry[] | undefined {
  if ((!a || a.length === 0) && (!b || b.length === 0)) return undefined;
  if (!b || b.length === 0) return a ? [...a] : undefined;
  if (!a || a.length === 0) {
    return [...b].sort(compareEntries).slice(-GROWTH_LOG_MAX_ENTRIES);
  }
  const byId = new Map<string, PlayerGrowthLogEntry>();
  for (const e of a) byId.set(e.id, e);
  for (const e of b) byId.set(e.id, e);
  return [...byId.values()].sort(compareEntries).slice(-GROWTH_LOG_MAX_ENTRIES);
}

function sameLog(
  a: readonly PlayerGrowthLogEntry[] | undefined,
  b: readonly PlayerGrowthLogEntry[] | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i].id !== b[i].id) return false;
  return true;
}

/** Returns the same player object when nothing new was added. */
export function appendPlayerGrowthLog<T extends Player>(
  player: T,
  entries: readonly PlayerGrowthLogEntry[],
): T {
  if (entries.length === 0) return player;
  const merged = mergeGrowthLogs(player.growthLog, entries);
  if (sameLog(merged, player.growthLog)) return player;
  return { ...player, growthLog: merged };
}

// ============================================================================
// Builders
// ============================================================================

export function buildRoleStatGrowthEntry(params: {
  playerId: string;
  season: number;
  round: number;
  matchIndex?: number;
  competition: 'league' | 'cup' | 'ucl';
  roleLabel: string;
  statKey: RoleGrowableStatKey;
  before: number;
  after: number;
  ovrBefore: number;
  ovrAfter: number;
}): PlayerGrowthLogEntry {
  const p = params;
  return {
    id: `gl-rs-s${p.season}-${p.competition}-r${p.round}-${p.playerId}-${p.statKey}-${p.after}`,
    kind: 'role_stat',
    season: p.season,
    round: p.round,
    ...(p.matchIndex !== undefined ? { matchIndex: p.matchIndex } : {}),
    competition: p.competition,
    phase: 'in_season',
    ovrBefore: p.ovrBefore,
    ovrAfter: p.ovrAfter,
    statDeltas: [
      { key: GROWTH_STAT_SHORT_LABELS[p.statKey], label: GROWTH_STAT_SHORT_LABELS[p.statKey], before: p.before, after: p.after },
    ],
    roleLabel: p.roleLabel,
  };
}

export function buildPlaystyleUnlockGrowthEntry(params: {
  playerId: string;
  season: number;
  round: number;
  matchIndex?: number;
  competition: 'league' | 'cup' | 'ucl';
  roleLabel: string;
  playstyleId: PlaystyleId;
  playstyleName: string;
  avgRating: number;
}): PlayerGrowthLogEntry {
  const p = params;
  return {
    id: `gl-ps-${p.playerId}-${p.playstyleId}`,
    kind: 'playstyle_unlock',
    season: p.season,
    round: p.round,
    ...(p.matchIndex !== undefined ? { matchIndex: p.matchIndex } : {}),
    competition: p.competition,
    phase: 'in_season',
    roleLabel: p.roleLabel,
    playstyleId: p.playstyleId,
    playstyleName: p.playstyleName,
    avgRating: Math.round(p.avgRating * 100) / 100,
  };
}

export function buildAwakeningGrowthEntry(
  playerId: string,
  record: PlayerAwakeningRecord,
  fallbackSeason = 1,
): PlayerGrowthLogEntry {
  const season = record.awakenedSeasonNumber ?? fallbackSeason;
  return {
    id: `gl-awk-${playerId}`,
    kind: 'awakening',
    season,
    round: record.round,
    ...(record.matchIndex !== undefined ? { matchIndex: record.matchIndex } : {}),
    competition: record.competition,
    phase: 'in_season',
    ovrBefore: record.originalOvr,
    ovrAfter: record.originalOvr + record.ovrGain,
    statDeltas: record.statDeltas.map((d) => ({ ...d })),
  };
}

export function buildYouthOrSeasonGrowthEntry(params: {
  id: string;
  season: number;
  round: number;
  matchIndex?: number;
  competition?: 'league' | 'cup' | 'ucl';
  phase: 'in_season' | 'midseason' | 'offseason';
  source: PlayerGrowthLogSource;
  ovrBefore: number;
  ovrAfter: number;
  statDeltas?: PlayerGrowthStatDelta[];
  legacy?: boolean;
}): PlayerGrowthLogEntry {
  const p = params;
  return {
    id: p.id,
    kind: 'youth_or_season',
    season: p.season,
    round: p.round,
    ...(p.matchIndex !== undefined ? { matchIndex: p.matchIndex } : {}),
    ...(p.competition ? { competition: p.competition } : {}),
    phase: p.phase,
    source: p.source,
    ovrBefore: p.ovrBefore,
    ovrAfter: p.ovrAfter,
    ...(p.statDeltas && p.statDeltas.length > 0 ? { statDeltas: p.statDeltas } : {}),
    ...(p.legacy ? { legacy: true } : {}),
  };
}

/** Positive sub-attribute changes (field 8 + GK 5) between two attribute snapshots. */
export function diffAttributeGrowth(
  before: PlayerAttributes | undefined,
  after: PlayerAttributes | undefined,
): PlayerGrowthStatDelta[] {
  if (!before || !after) return [];
  const out: PlayerGrowthStatDelta[] = [];
  for (const meta of FIELD_ATTR_META) {
    const b = before[meta.key];
    const a = after[meta.key];
    if (typeof b === 'number' && typeof a === 'number' && a > b) {
      out.push({ key: meta.shortLabel, label: meta.fullLabel, before: b, after: a });
    }
  }
  if (before.gk && after.gk) {
    for (const meta of GK_ATTR_META) {
      if (meta.key === 'iq') continue;
      const b = before.gk[meta.key];
      const a = after.gk[meta.key];
      if (a > b) out.push({ key: meta.shortLabel, label: meta.fullLabel, before: b, after: a });
    }
  }
  return out;
}

/** OVR-growth entry between two snapshots of the same player (nothing when OVR did not rise). */
export function buildPlayerGrowthDiffEntry(params: {
  id: string;
  before: Player;
  after: Player;
  season: number;
  round: number;
  matchIndex?: number;
  competition?: 'league' | 'cup' | 'ucl';
  phase: 'in_season' | 'midseason' | 'offseason';
  source: PlayerGrowthLogSource;
}): PlayerGrowthLogEntry | null {
  const { before, after } = params;
  if (after.ovr <= before.ovr) return null;
  return buildYouthOrSeasonGrowthEntry({
    id: params.id,
    season: params.season,
    round: params.round,
    ...(params.matchIndex !== undefined ? { matchIndex: params.matchIndex } : {}),
    ...(params.competition ? { competition: params.competition } : {}),
    phase: params.phase,
    source: params.source,
    ovrBefore: before.ovr,
    ovrAfter: after.ovr,
    statDeltas: diffAttributeGrowth(getPlayerAttributes(before), getPlayerAttributes(after)),
  });
}

/** Stamps the player's awakening record into the growth log (idempotent). */
export function stampAwakeningGrowthLog<T extends Player>(player: T, fallbackSeason = 1): T {
  if (!player.awakening || player.isLegend) return player;
  return appendPlayerGrowthLog(player, [
    buildAwakeningGrowthEntry(player.id, player.awakening, fallbackSeason),
  ]);
}

// ============================================================================
// Legacy backfill & per-player summary
// ============================================================================

export interface GrowthLogContext {
  /** Current dynasty season (legacy entries without a stamp land here) */
  currentSeason?: number;
  youthMatchGrowthEvents?: readonly YouthMatchGrowthEvent[];
  academyGrowthEvents?: readonly AcademyGrowthEvent[];
  awakenedPlayers?: Readonly<Record<string, PlayerAwakeningRecord>>;
}

function countRoleStatGains(entries: readonly PlayerGrowthLogEntry[]): number {
  let n = 0;
  for (const e of entries) {
    if (e.kind !== 'role_stat') continue;
    if (e.gainCount !== undefined) n += e.gainCount;
    else n += (e.statDeltas ?? []).reduce((s, d) => s + Math.max(0, d.after - d.before), 0);
  }
  return n;
}

function readGrowableValue(attrs: PlayerAttributes, key: RoleGrowableStatKey): number | null {
  if (key.startsWith('gk_')) {
    const sub = key.slice(3) as 'div' | 'han' | 'ref' | 'kic' | 'pos';
    return attrs.gk ? attrs.gk[sub] : null;
  }
  const v = attrs[key as 'sho'];
  return typeof v === 'number' ? v : null;
}

function findUnlockRole(player: Player, playstyleId: PlaystyleId): PlayerRoleId | null {
  const mastery = player.roleDev?.masteryByRole ?? {};
  let best: PlayerRoleId | null = null;
  let bestMatches = -1;
  for (const [roleId, entry] of Object.entries(mastery) as [PlayerRoleId, { matches: number }][]) {
    if (ROLE_UNLOCK_PLAYSTYLE_MAP[roleId] !== playstyleId) continue;
    if ((entry?.matches ?? 0) > bestMatches) {
      bestMatches = entry?.matches ?? 0;
      best = roleId;
    }
  }
  return best;
}

/**
 * The player's growth log with legacy fields folded in (chronological ascending).
 * Never mutates the player; recovered entries are flagged `legacy`.
 */
export function resolvePlayerGrowthLog(
  player: Player,
  ctx: GrowthLogContext = {},
): PlayerGrowthLogEntry[] {
  const currentSeason = ctx.currentSeason ?? 1;
  const own = player.growthLog ?? [];
  const extra: PlayerGrowthLogEntry[] = [];
  const ownIds = new Set(own.map((e) => e.id));

  // 1) Awakening (player record first, season map second)
  const awk = player.awakening ?? ctx.awakenedPlayers?.[player.id];
  if (awk && !player.isLegend && !own.some((e) => e.kind === 'awakening')) {
    extra.push({ ...buildAwakeningGrowthEntry(player.id, awk, currentSeason), legacy: true });
  }

  // 2) Youth real-match / academy growth events kept on the season
  for (const ev of ctx.youthMatchGrowthEvents ?? []) {
    if (ev.playerId !== player.id) continue;
    const id = `gl-${ev.id}`;
    if (ownIds.has(id)) continue;
    extra.push(
      buildYouthOrSeasonGrowthEntry({
        id,
        season: ev.season ?? currentSeason,
        round: ev.round,
        competition: ev.competition,
        phase: 'in_season',
        source: 'youth_match',
        ovrBefore: ev.oldOvr,
        ovrAfter: ev.newOvr,
        legacy: true,
      }),
    );
  }
  for (const ev of ctx.academyGrowthEvents ?? []) {
    if (ev.playerId !== player.id || ev.newOvr <= ev.oldOvr) continue;
    const id = `gl-${ev.id}`;
    if (ownIds.has(id)) continue;
    extra.push(
      buildYouthOrSeasonGrowthEntry({
        id,
        season: ev.season ?? ev.seasonNumber ?? currentSeason,
        round: ev.round,
        phase: ev.phase === 'offseason' ? 'offseason' : 'midseason',
        source: 'academy',
        ovrBefore: ev.oldOvr,
        ovrAfter: ev.newOvr,
        legacy: true,
      }),
    );
  }

  // 3) Role growth counted on `roleDev` but missing from the log
  const dev = player.roleDev;
  if (dev && dev.careerStatGains > 0) {
    const logged = countRoleStatGains(own);
    let missing = dev.careerStatGains - logged;
    if (missing > 0) {
      const attrs = getPlayerAttributes(player);
      const loggedThisSeason = new Map<string, number>();
      for (const e of own) {
        if (e.kind !== 'role_stat' || e.season !== currentSeason) continue;
        for (const d of e.statDeltas ?? []) {
          loggedThisSeason.set(d.key, (loggedThisSeason.get(d.key) ?? 0) + (d.after - d.before));
        }
      }
      for (const [key, gained] of Object.entries(dev.seasonStatGainsByKey ?? {}) as [
        RoleGrowableStatKey,
        number,
      ][]) {
        if (missing <= 0) break;
        const label = GROWTH_STAT_SHORT_LABELS[key];
        const unlogged = Math.min(missing, (gained ?? 0) - (loggedThisSeason.get(label) ?? 0));
        if (unlogged <= 0) continue;
        const cur = readGrowableValue(attrs, key);
        if (cur === null) continue;
        extra.push({
          id: `gl-legacy-rs-s${currentSeason}-${player.id}-${key}`,
          kind: 'role_stat',
          season: currentSeason,
          round: 0,
          phase: 'in_season',
          statDeltas: [{ key: label, label, before: cur - unlogged, after: cur }],
          legacy: true,
        });
        missing -= unlogged;
      }
      if (missing > 0) {
        extra.push({
          id: `gl-legacy-rs-career-${player.id}`,
          kind: 'role_stat',
          season: Math.max(1, currentSeason - 1),
          round: 0,
          phase: 'in_season',
          gainCount: missing,
          legacy: true,
        });
      }
    }
  }

  // 4) Unlocked playstyles missing from the log
  for (const psId of dev?.unlockedPlaystyles ?? []) {
    const id = `gl-ps-${player.id}-${psId}`;
    if (ownIds.has(id) || own.some((e) => e.kind === 'playstyle_unlock' && e.playstyleId === psId)) {
      continue;
    }
    const roleId = findUnlockRole(player, psId);
    const mastery = roleId ? dev?.masteryByRole?.[roleId] : undefined;
    extra.push({
      id,
      kind: 'playstyle_unlock',
      season: currentSeason,
      round: 0,
      phase: 'in_season',
      playstyleId: psId,
      playstyleName: PLAYSTYLES[psId]?.shortName ?? PLAYSTYLES[psId]?.name ?? psId,
      ...(roleId ? { roleLabel: PLAYER_ROLE_DEFINITIONS[roleId].shortName } : {}),
      ...(mastery && mastery.matches > 0
        ? { avgRating: Math.round((mastery.ratingSum / mastery.matches) * 100) / 100 }
        : {}),
      legacy: true,
    });
  }

  if (extra.length === 0) return [...own].sort(compareEntries);
  const byId = new Map<string, PlayerGrowthLogEntry>();
  for (const e of extra) byId.set(e.id, e);
  for (const e of own) byId.set(e.id, e);
  return [...byId.values()].sort(compareEntries);
}

export interface GrowthStatTotal {
  key: string;
  gain: number;
}

export interface PlayerGrowthSummary {
  playerId: string;
  /** Chronological ascending */
  entries: PlayerGrowthLogEntry[];
  initialOvr: number;
  currentOvr: number;
  ovrDelta: number;
  /** Per-stat gains (largest first) */
  statTotals: GrowthStatTotal[];
  /** Every recorded sub-attribute point (role + youth/season + awakening top stats + legacy counts) */
  totalStatGain: number;
  roleStatGain: number;
  unlocks: PlayerGrowthLogEntry[];
  awakening: PlayerGrowthLogEntry | null;
  hasLegacy: boolean;
}

export function resolvePlayerGrowthSummary(
  player: Player,
  ctx: GrowthLogContext = {},
): PlayerGrowthSummary {
  const entries = resolvePlayerGrowthLog(player, ctx);
  const firstWithOvr = entries.find((e) => typeof e.ovrBefore === 'number');
  const initialOvr =
    player.academyInitialOvr ??
    (firstWithOvr?.ovrBefore !== undefined ? firstWithOvr.ovrBefore : player.ovr);
  const totals = new Map<string, number>();
  let totalStatGain = 0;
  for (const e of entries) {
    if (e.gainCount !== undefined) totalStatGain += e.gainCount;
    for (const d of e.statDeltas ?? []) {
      const g = d.after - d.before;
      if (g <= 0) continue;
      totals.set(d.key, (totals.get(d.key) ?? 0) + g);
      totalStatGain += g;
    }
  }
  const statTotals = [...totals.entries()]
    .map(([key, gain]) => ({ key, gain }))
    .sort((a, b) => b.gain - a.gain || (a.key < b.key ? -1 : 1));
  return {
    playerId: player.id,
    entries,
    initialOvr: Math.min(initialOvr, player.ovr),
    currentOvr: player.ovr,
    ovrDelta: player.ovr - Math.min(initialOvr, player.ovr),
    statTotals,
    totalStatGain,
    roleStatGain: countRoleStatGains(entries),
    unlocks: entries.filter((e) => e.kind === 'playstyle_unlock'),
    awakening: entries.find((e) => e.kind === 'awakening') ?? null,
    hasLegacy: entries.some((e) => e.legacy),
  };
}

// ============================================================================
// Squad overview (스쿼드 성장 기록 탭)
// ============================================================================

export interface SquadGrowthFeedItem {
  player: Player;
  entry: PlayerGrowthLogEntry;
}

export interface SquadGrowthOverview {
  summaries: { player: Player; summary: PlayerGrowthSummary }[];
  /** Newest first */
  feed: SquadGrowthFeedItem[];
  totalStatGain: number;
  unlockedStyleCount: number;
  awakenedCount: number;
}

export function buildSquadGrowthOverview(
  players: readonly (Player | null | undefined)[],
  ctx: GrowthLogContext = {},
): SquadGrowthOverview {
  const seen = new Set<string>();
  const summaries: { player: Player; summary: PlayerGrowthSummary }[] = [];
  const feed: SquadGrowthFeedItem[] = [];
  let totalStatGain = 0;
  let unlockedStyleCount = 0;
  let awakenedCount = 0;
  for (const p of players) {
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    const summary = resolvePlayerGrowthSummary(p, ctx);
    summaries.push({ player: p, summary });
    totalStatGain += summary.totalStatGain;
    unlockedStyleCount += summary.unlocks.length;
    if (summary.awakening) awakenedCount += 1;
    for (const entry of summary.entries) feed.push({ player: p, entry });
  }
  feed.sort((a, b) => compareEntries(b.entry, a.entry));
  return { summaries, feed, totalStatGain, unlockedStyleCount, awakenedCount };
}

/** Newest-entry key of a squad (used for the "new since last viewed" badge). */
export function countGrowthEntriesAfter(
  feed: readonly SquadGrowthFeedItem[],
  seenKey: number,
): number {
  let n = 0;
  for (const item of feed) {
    if (item.entry.legacy) continue;
    if (getGrowthEntrySortKey(item.entry) > seenKey) n += 1;
  }
  return n;
}
