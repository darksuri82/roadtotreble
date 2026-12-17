/**
 * v12.65: a fair pick for a button the player presses ("random trait") or a cosmetic line, drawn
 * outside every simulation stream so it can never shift a seeded match or draft.
 */
export function pickUiRandomIndex(length: number): number {
  if (length <= 1) return 0;
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } })
    .crypto;
  if (cryptoApi?.getRandomValues) {
    const buf = new Uint32Array(1);
    cryptoApi.getRandomValues(buf);
    return buf[0] % length;
  }
  return Date.now() % length;
}

/** Same seed text → same index (both managers see the same line for the same match). */
export function pickSeededIndex(length: number, seedText: string): number {
  if (length <= 1) return 0;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % length;
}
