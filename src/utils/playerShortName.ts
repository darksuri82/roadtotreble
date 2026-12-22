/** Names written family-name-first: Japanese players in the data and the Japanese academy pool. */
const FAMILY_NAME_FIRST = new Set([
  '스즈키', '사노', '이토', '미토마', '쿠보', '도안', '다나카', '마에다', '카마다', '고토', '코스기', '모리타',
  '미나미노', '마치다', '이타쿠라', '엔도', '세코', '사토', '마치노', '가와사키', '우노', '나카무라', '미즈타',
  '타카하시', '타나카', '와타나베', '야마모토', '코바야시', '카토', '요시다', '야마다', '사사키', '야마구치',
  '마츠모토', '이노우에', '나카타', '혼다', '카가와', '오카자키', '도미야스',
]);

/** "Jr." words that are no family name: the player goes by the name in front of them. */
const NAME_SUFFIXES = new Set(['주니오르', '주니어', '필류', '시니어']);

/** Words that belong to the family name behind them ("더 용", "판 더 펜", "콜로 무아니", "스미스 로우"). */
const FAMILY_NAME_PARTICLES = new Set([
  '판', '반', '폰', '더', '덴', '데르', '테르', '데', '드', '델', '디', '다', '두', '도스', '라', '르', '로', '엘', '알',
  '맥', '벤', '아이트', '콜로', '스미스', '라테',
]);

/**
 * The name a small card carries: the family name with its particles. A one-syllable family name without a
 * particle ("요나탄 타", "루크 쇼") keeps the full name, because one syllable alone names nobody.
 * Every short-name helper on pitches, strips and chips goes through this one rule.
 */
export function playerFamilyName(fullName: string): string {
  const name = fullName.replace(/\s*\([^)]*\)\s*$/, '').trim().replace(/\s+/g, ' ');
  if (!name) return fullName;
  let parts = name.split(' ');
  if (parts.length === 1) return name;
  if (parts.length === 2 && FAMILY_NAME_FIRST.has(parts[0]!)) return parts[0]!;
  if (NAME_SUFFIXES.has(parts[parts.length - 1]!)) {
    parts = parts.slice(0, -1);
    if (parts.length === 1) return parts[0]!;
  }
  let start = parts.length - 1;
  while (start > 1 && FAMILY_NAME_PARTICLES.has(parts[start - 1]!)) start -= 1;
  const family = parts.slice(start).join(' ');
  return family.length === 1 ? parts.join(' ') : family;
}

/**
 * Short display name for spots with a hard character limit (chips, bench cards, canvas labels): the full
 * name when it fits, else the family name, else its last word or hyphenated tail, else a cut with "…".
 */
export function formatPitchPlayerShortName(
  fullName: string,
  maxChars = 8,
): string {
  const safeMax = Math.max(2, Math.floor(maxChars));
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  if (trimmed.length <= safeMax) return trimmed;
  const family = playerFamilyName(trimmed);
  if (family.length <= safeMax) return family;
  const lastWord = family.split(' ').pop() ?? family;
  if (lastWord.length >= 2 && lastWord.length <= safeMax) return lastWord;
  const tail = lastWord.split('-').pop() ?? lastWord;
  if (tail.length >= 2 && tail.length <= safeMax) return tail;
  return `${lastWord.slice(0, safeMax - 1)}…`;
}

/** Rough width of a name in full-width letters (Hangul 1, a space 0.3, the rest 0.6). */
export function textWidthUnits(name: string): number {
  let units = 0;
  for (const ch of name) units += ch === ' ' ? 0.3 : ch >= '\u1100' ? 1 : 0.6;
  return units;
}

/** Text size of a family name on a pitch card: only the few names over six syllables step down. */
export function pitchCardNameSizeClass(name: string): string {
  const units = textWidthUnits(name);
  if (units <= 5) return 'text-[11px] @sm:text-xs';
  if (units <= 6) return 'text-[11px] tracking-tight @sm:text-xs';
  if (units <= 7) return 'text-[10px] tracking-tighter @sm:text-xs @sm:tracking-tight';
  return 'text-[9px] tracking-tighter @sm:text-[11px]';
}
