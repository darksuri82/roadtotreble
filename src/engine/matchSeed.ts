/**
 * v12.62 seeded randomness for a user match. The seed is drawn once when the match starts and saved with
 * its half-time state; every stage after that (second half, re-plans after a touchline order, extra
 * time, penalties) draws from it, so reloading or skipping to the result can never re-roll a match.
 */
function hashMatchSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

/** Mulberry32 stream over the seed string. */
export function createMatchRng(seed: string): () => number {
  let state = hashMatchSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh seed for a match that is about to start (drawn outside the simulation, then saved). */
export function createLiveMatchSeed(): string {
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (cryptoApi?.getRandomValues) {
    const buf = new Uint32Array(2);
    cryptoApi.getRandomValues(buf);
    return `m${buf[0].toString(36)}${buf[1].toString(36)}`;
  }
  return `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
}
