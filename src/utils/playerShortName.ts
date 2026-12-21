/**
 * Short display name for tight spots (pitch pills, bench cards, result chips):
 * the full name when it fits, else the family name (or the last part of a hyphenated one),
 * else the family name cut to `maxChars`.
 */
export function formatPitchPlayerShortName(
  fullName: string,
  maxChars = 8,
): string {
  const safeMax = Math.max(2, Math.floor(maxChars));
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (trimmed.length <= safeMax) return trimmed;
  const parts = trimmed.split(' ');
  const candidate = parts.length > 1 ? parts[parts.length - 1] : trimmed;
  if (candidate.length <= safeMax) return candidate;
  if (candidate.includes('-')) {
    const segs = candidate.split('-');
    const tail = segs[segs.length - 1];
    if (tail && tail.length >= 2 && tail.length <= safeMax) {
      return tail;
    }
  }
  return candidate.slice(0, safeMax);
}
