/**
 * Centralized floating-point safe rounding & display formatting utilities.
 * Eliminates IEEE 754 noise such as "+2.29999999999999", "-1.100000000000008",
 * and negative zero ("-0.0") across all UI stat panels, previews, and odds displays.
 */

/** U+2060: draws nothing, forbids a line break at its place. Browsers break "+|€5M", "6-|5", even "1 -|(nbsp)0" without it. */
const WORD_JOINER = '\u2060';

/**
 * Keeps numbers whole at the end of a line: "1 - 0", "6-5", "4-2-3-1", "+€5M", "−€2M".
 * For text that is drawn only. Never store or compare the result.
 */
export function keepScoreTogether(text: string): string {
  return text
    .replace(/(\d) ([-:]) (?=\d)/g, `$1\u00A0$2${WORD_JOINER}\u00A0`)
    .replace(/(\d-)(?=\d)/g, `$1${WORD_JOINER}`)
    .replace(/([+\-\u2212±])(?=€)/g, `$1${WORD_JOINER}`);
}

/** " · " between two facts: where the line breaks, the dot starts the next one instead of ending this one. Drawn text only. */
export function keepDotsLeading(text: string): string {
  return text.replaceAll(' · ', ' ·\u00A0');
}

/** Rounds a finite number cleanly to 1 decimal place and normalizes -0 to 0. */
export function round1(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const rounded = Math.round((n + Math.sign(n || 1) * Number.EPSILON) * 10) / 10;
  return Object.is(rounded, -0) || Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

/** Rounds a finite number cleanly to 2 decimal places and normalizes -0 to 0. */
export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const rounded = Math.round((n + Math.sign(n || 1) * Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) || Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

/** Formats a number to exactly 1 decimal place (never "-0.0", always "0.0"). */
export function formatDecimal1(n: number): string {
  const r = round1(n);
  return (r === 0 ? 0 : r).toFixed(1);
}

/** Formats a number to exactly 2 decimal places (never "-0.00", always "0.00"). */
export function formatDecimal2(n: number): string {
  const r = round2(n);
  return (r === 0 ? 0 : r).toFixed(2);
}

/**
 * Formats a signed 1-decimal delta (e.g. "+2.3", "-1.1").
 * Protects against IEEE 754 noise and "-0.0" by returning `zeroLabel` (default "—").
 */
export function formatSignedDelta1(n: number, zeroLabel = '—'): string {
  const r = round1(n);
  if (r === 0 || Math.abs(r) < 0.05) return zeroLabel;
  return r > 0 ? `+${r.toFixed(1)}` : r.toFixed(1);
}

/**
 * Formats a signed integer delta (e.g. "+4", "-2").
 * Returns `zeroLabel` (default "—") when rounded value is 0.
 */
export function formatSignedInt(n: number, zeroLabel = '—'): string {
  if (!Number.isFinite(n)) return zeroLabel;
  const r = Math.round(n);
  if (r === 0) return zeroLabel;
  return r > 0 ? `+${r}` : `${r}`;
}

/**
 * Formats a decimal betting/title odds multiplier safely (e.g. "1.65배", "18.50배").
 * Guarantees finite positive output (>= 1.01), never NaN / Infinity / "0배".
 */
export function formatOddsMultiplier(odds: number): string {
  const safe = Number.isFinite(odds) && odds > 1 ? Math.min(999, Math.max(1.01, odds)) : 1.01;
  return `${formatDecimal2(safe)}배`;
}

/**
 * Formats an odds probability percentage safely (e.g. "42.5%").
 * Clamps into [0.1, 99.9] for non-zero probability displays.
 */
export function formatOddsPct(pct: number): string {
  const safe = Number.isFinite(pct) ? Math.min(99.9, Math.max(0.1, pct)) : 0.1;
  return `${formatDecimal1(safe)}%`;
}

/**
 * v12.68.0: one money label for €M amounts. Negative values use the real minus sign
 * in front of the euro sign ("−€202M"), never "€-202M". Fractions are rounded to 1 decimal.
 */
export function formatEuroM(valueM: number): string {
  const r = round1(valueM);
  const abs = Math.abs(r);
  const body = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return r < 0 ? `\u2212€${body}M` : `€${body}M`;
}

/** Money gained or lost for the screen: "+€5M", "−€2M", "€0M". The sign never parts from the amount. */
export function formatSignedEuroM(valueM: number): string {
  const body = formatEuroM(valueM);
  return keepScoreTogether(round1(valueM) > 0 ? `+${body}` : body);
}
