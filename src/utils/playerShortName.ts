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

/** The name without an era or nickname in brackets behind it ("호나우두 (R9)"), one space between words. */
function plainPlayerName(fullName: string): string {
  return fullName.replace(/\s*\([^)]*\)\s*$/, '').trim().replace(/\s+/g, ' ');
}

/**
 * The name a small card carries: the family name with its particles. A one-syllable family name without a
 * particle ("요나탄 타", "루크 쇼") keeps the full name, because one syllable alone names nobody.
 * Every short-name helper on pitches, strips and chips goes through this one rule.
 */
export function playerFamilyName(fullName: string): string {
  const name = plainPlayerName(fullName);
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

/** "이냐키 윌리엄스" → "이냐키", "스즈키 자이온" → "자이온", '' for a player with one name. */
function playerFirstName(name: string, family: string): string {
  const inFront = name.slice(0, name.lastIndexOf(family)).trim();
  return inFront || (FAMILY_NAME_FIRST.has(family) ? name.slice(family.length).trim() : '');
}

/**
 * Card names for one squad: the family name, or the first name for players who share a family name
 * ("니코", "이냐키"). A label two players would still share becomes the full name.
 */
export function squadCardNames(squad: Iterable<string | null | undefined>): (fullName: string) => string {
  const members = new Set<string>();
  for (const name of squad) if (name) members.add(plainPlayerName(name));
  const families = new Map<string, number>();
  for (const name of members) {
    const family = playerFamilyName(name);
    families.set(family, (families.get(family) ?? 0) + 1);
  }
  const labelOf = (name: string): string => {
    const family = playerFamilyName(name);
    const sharing = (families.get(family) ?? 0) - (members.has(name) ? 1 : 0);
    return sharing > 0 ? playerFirstName(name, family) || family : family;
  };
  const labels = new Map([...members].map((name) => [name, labelOf(name)] as const));
  return (fullName) => {
    const own = plainPlayerName(fullName);
    const label = labels.get(own) ?? labelOf(own);
    for (const [name, other] of labels) if (other === label && name !== own) return own;
    return label;
  };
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

/**
 * Text size of a family name in the five-across bench cells of a phone (about 52px wide). Six-syllable
 * names step down to stay on one line; longer words break in two instead.
 */
export function benchNameSizeClass(name: string): string {
  const widestWord = Math.max(...name.split(' ').map(textWidthUnits));
  if (widestWord <= 4.6) return 'text-[11px]';
  if (widestWord > 5.2 && widestWord <= 6) return 'text-[9px] tracking-tighter sm:text-[11px] sm:tracking-normal';
  return 'text-[10px] sm:text-[11px]';
}

/** Text size of a family name on a pitch card: only the few names over six syllables step down. */
export function pitchCardNameSizeClass(name: string): string {
  const units = textWidthUnits(name);
  if (units <= 5) return 'text-[11px] @sm:text-xs';
  if (units <= 6) return 'text-[11px] tracking-tight @sm:text-xs';
  if (units <= 7) return 'text-[10px] tracking-tighter @sm:text-xs @sm:tracking-tight';
  return 'text-[9px] tracking-tighter @sm:text-[11px]';
}
