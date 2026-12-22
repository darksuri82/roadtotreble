import type { MpRoomPlayerRow } from '../types/multiplayer';

type NamedRow = Pick<MpRoomPlayerRow, 'nickname' | 'club_profile'>;

const norm = (s: string) => s.trim().toLowerCase();

/** Letters for a scoreboard when two managers share the same three: the manager's own name. */
function shortFromNickname(nickname: string): string {
  return Array.from(nickname.replace(/\s+/g, '')).slice(0, 3).join('').toUpperCase() || 'FC';
}

/**
 * A card that already shows the manager calls the club by its own name:
 * "김철수 · FC 유나이티드" under "김철수" reads "FC 유나이티드".
 */
export function clubNameBesideManager(clubName: string, nickname: string): string {
  if (!nickname || !clubName.startsWith(nickname)) return clubName;
  return /^(?: \d+)? · (.+)$/.exec(clubName.slice(nickname.length))?.[1] ?? clubName;
}

/**
 * Two managers may bring the same club (the default one, usually). Their club name then starts with
 * the manager's name, and the scoreboard letters come from it, so tables and commentary tell them apart.
 */
export function withDistinctClubNames<T extends NamedRow>(rows: readonly T[]): T[] {
  const same = (pick: (r: T) => string, row: T) =>
    rows.filter((r) => norm(pick(r)) === norm(pick(row))).length > 1;
  const usedNames = new Set<string>();
  const usedShorts = new Set<string>();
  return rows.map((row) => {
    const p = row.club_profile;
    let name = same((r) => r.club_profile.name, row) ? `${row.nickname} · ${p.name}` : p.name;
    let shortName = same((r) => r.club_profile.shortName, row)
      ? shortFromNickname(row.nickname)
      : p.shortName;
    for (let n = 2; usedNames.has(norm(name)); n += 1) name = `${row.nickname} ${n} · ${p.name}`;
    const base = Array.from(shortName).slice(0, 2).join('');
    for (let n = 2; usedShorts.has(norm(shortName)); n += 1) shortName = `${base}${n}`;
    usedNames.add(norm(name));
    usedShorts.add(norm(shortName));
    return name === p.name && shortName === p.shortName
      ? row
      : { ...row, club_profile: { ...p, name, shortName } };
  });
}
