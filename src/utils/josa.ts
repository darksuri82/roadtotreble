/**
 * v12.66: one Korean particle helper for every screen, news line and epilogue.
 * Hangul endings read the final consonant; digits and Latin letters read how they are spoken
 * (1 · 7 · 8 → 일 · 칠 · 팔 = ㄹ, 0 · 3 · 6 → 영 · 삼 · 육 = 받침, l → ㄹ, m n r k g p t b → 받침).
 */
export type JosaPair =
  | '이/가'
  | '은/는'
  | '을/를'
  | '와/과'
  | '과/와'
  | '으로/로'
  | '이라/라'
  | '이면/면'
  | '이에요/예요';

type BatchimKind = 'none' | 'rieul' | 'other';

const TRAILING_NOISE = /[\s\]}"'.,!?~·…+*]+$/;

function stripTrailing(word: string): string {
  let cleaned = word.replace(TRAILING_NOISE, '');
  // a trailing parenthetical — '2-1(손흥민)', '승리(PK)', '도움(평점 7.85)' — does not carry the particle
  while (cleaned.endsWith(')') && cleaned.includes('(')) {
    cleaned = cleaned.slice(0, cleaned.lastIndexOf('(')).replace(TRAILING_NOISE, '');
  }
  return cleaned.replace(/[)]+$/, '');
}

export function getBatchimKind(word: string): BatchimKind {
  const cleaned = stripTrailing(word ?? '');
  const ch = cleaned.length > 0 ? cleaned[cleaned.length - 1] : '';
  if (!ch) return 'none';
  // an all-capitals code is read letter by letter: PSG(지) · UCL(엘) · VAR(알) · FCM(엠)
  if (/(?:^|[^A-Za-z])[A-Z]+$/.test(cleaned)) {
    if (ch === 'L' || ch === 'R') return 'rieul';
    if (ch === 'M' || ch === 'N') return 'other';
    return 'none';
  }
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    if (jong === 0) return 'none';
    if (jong === 8) return 'rieul';
    return 'other';
  }
  if (ch === '%') return 'none'; // 퍼센트
  if (ch >= '0' && ch <= '9') {
    if (ch === '1' || ch === '7' || ch === '8') return 'rieul';
    if (ch === '0' || ch === '3' || ch === '6') return 'other';
    return 'none';
  }
  if (/[lL]/.test(ch)) return 'rieul';
  if (/[mnrkgptbMNRKGPTB]/.test(ch)) return 'other';
  return 'none';
}

/** Particle only (no word), e.g. `josaOf('레알', '이/가')` → '이'. */
export function josaOf(word: string | number, pair: JosaPair): string {
  const kind = getBatchimKind(String(word ?? ''));
  const hasBatchim = kind !== 'none';
  switch (pair) {
    case '이/가':
      return hasBatchim ? '이' : '가';
    case '은/는':
      return hasBatchim ? '은' : '는';
    case '을/를':
      return hasBatchim ? '을' : '를';
    case '와/과':
    case '과/와':
      return hasBatchim ? '과' : '와';
    case '으로/로':
      return kind === 'other' ? '으로' : '로';
    case '이라/라':
      return hasBatchim ? '이라' : '라';
    case '이면/면':
      return hasBatchim ? '이면' : '면';
    case '이에요/예요':
      return hasBatchim ? '이에요' : '예요';
  }
}

/** Word + natural particle, e.g. `josa('맨시티', '을/를')` → '맨시티를'. */
export function josa(word: string | number, pair: JosaPair): string {
  const text = String(word ?? '').trim();
  if (!text) return josaOf('', pair);
  return `${text}${josaOf(text, pair)}`;
}
