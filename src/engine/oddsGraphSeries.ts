/**
 * v12.59.0 odds graph lines (title odds · MVP · UCL title · Ballon d'Or).
 *
 * A snapshot keeps its top list (`entries`) and, from v12.59.0, the previous snapshot's contenders
 * that dropped out of it (`trackedEntries`). Older saves only have the top list, so a contender who
 * left it for a round or two has holes in his history. These pure helpers turn the snapshots into
 * lines that never break: every contender who ever made a top list gets a line, a hole between two
 * real points is bridged (an estimated point, drawn dashed), and a line only starts / ends where the
 * contender really entered / left the snapshots.
 */

export interface OddsGraphEntryRead {
  odds: number;
  probPct: number;
  isEliminated?: boolean;
}

export interface OddsGraphPoint extends OddsGraphEntryRead {
  snapIndex: number;
  round: number;
  /** a round the contender was not recorded in: bridged from the real points either side */
  estimated: boolean;
}

export interface OddsGraphSnapshotLike<E> {
  round: number;
  entries: readonly E[];
  trackedEntries?: readonly E[];
}

/** Most lines the graph draws (the selected round's and the latest top lists always get theirs). */
export const ODDS_GRAPH_MAX_LINES = 14;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The contender's line points from his first to his last recorded snapshot, holes bridged. */
export function buildOddsGraphLinePoints<E>(
  snaps: readonly OddsGraphSnapshotLike<E>[],
  id: string,
  idOf: (entry: E) => string,
  read: (entry: E) => OddsGraphEntryRead,
): OddsGraphPoint[] {
  const real: (OddsGraphPoint | null)[] = snaps.map((snap, snapIndex) => {
    const found =
      snap.entries.find((e) => idOf(e) === id) ?? snap.trackedEntries?.find((e) => idOf(e) === id);
    if (!found) return null;
    const r = read(found);
    return { snapIndex, round: snap.round, odds: r.odds, probPct: r.probPct, isEliminated: r.isEliminated, estimated: false };
  });
  const first = real.findIndex((p) => p !== null);
  if (first < 0) return [];
  let last = first;
  for (let i = real.length - 1; i >= first; i -= 1) {
    if (real[i]) {
      last = i;
      break;
    }
  }
  const out: OddsGraphPoint[] = [];
  let prevIdx = first;
  for (let i = first; i <= last; i += 1) {
    const p = real[i];
    if (p) {
      out.push(p);
      prevIdx = i;
      continue;
    }
    let nextIdx = i + 1;
    while (nextIdx <= last && !real[nextIdx]) nextIdx += 1;
    const a = real[prevIdx] as OddsGraphPoint;
    const b = real[nextIdx] as OddsGraphPoint;
    const t = (i - prevIdx) / Math.max(1, nextIdx - prevIdx);
    const logA = Math.log(Math.max(1.01, a.odds));
    const logB = Math.log(Math.max(1.01, b.odds));
    out.push({
      snapIndex: i,
      round: snaps[i].round,
      odds: Math.round(Math.exp(lerp(logA, logB, t)) * 100) / 100,
      probPct: Math.round(lerp(a.probPct, b.probPct, t) * 10) / 10,
      isEliminated: Boolean(a.isEliminated && b.isEliminated),
      estimated: true,
    });
  }
  return out;
}

/**
 * Which contenders get a line: the selected round's and the latest top lists and the user's always,
 * then everyone else who ever made a top list by his best probability, up to `maxLines`.
 */
export function selectOddsGraphLineIds<E>(params: {
  snaps: readonly OddsGraphSnapshotLike<E>[];
  activeSnapIndex: number;
  idOf: (entry: E) => string;
  isUserOf: (entry: E) => boolean;
  probOf: (entry: E) => number;
  maxLines?: number;
}): string[] {
  const { snaps, activeSnapIndex, idOf, isUserOf, probOf, maxLines = ODDS_GRAPH_MAX_LINES } = params;
  if (snaps.length === 0) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  const latest = snaps[snaps.length - 1];
  const active = snaps[Math.max(0, Math.min(snaps.length - 1, activeSnapIndex))];
  for (const e of latest.entries) add(idOf(e));
  for (const e of active.entries) add(idOf(e));
  for (const snap of snaps) for (const e of snap.entries) if (isUserOf(e)) add(idOf(e));
  const peak = new Map<string, number>();
  for (const snap of snaps) {
    for (const e of snap.entries) {
      const id = idOf(e);
      peak.set(id, Math.max(peak.get(id) ?? 0, probOf(e)));
    }
  }
  const rest = [...peak.entries()].filter(([id]) => !seen.has(id)).sort((a, b) => b[1] - a[1]);
  for (const [id] of rest) {
    if (out.length >= Math.max(maxLines, seen.size)) break;
    add(id);
  }
  return out;
}

/**
 * The SVG path pieces of one line: `solid` joins two recorded rounds, `dashed` runs through a bridged
 * hole. Together they are one unbroken line from the first point to the last.
 */
export function buildOddsGraphLinePaths(
  points: readonly OddsGraphPoint[],
  xy: (p: OddsGraphPoint) => { x: number; y: number },
): { solid: string; dashed: string } {
  let solid = '';
  let dashed = '';
  for (let i = 1; i < points.length; i += 1) {
    const a = xy(points[i - 1]);
    const b = xy(points[i]);
    const seg = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    if (points[i - 1].estimated || points[i].estimated) dashed += (dashed ? ' ' : '') + seg;
    else solid += (solid ? ' ' : '') + seg;
  }
  return { solid, dashed };
}
