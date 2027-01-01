/**
 * v12.88 "<name> 감독" for the manager chip and headers. The default name already ends in 감독
 * ("신임 감독"), so it is not doubled into "신임 감독 감독".
 */
export function formatManagerTitle(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '감독';
  return trimmed.endsWith('감독') ? trimmed : `${trimmed} 감독`;
}

const UNNAMED = '신임 감독';

/** v13.1.0 the papers: a manager who never gave his name is nobody's new man any more in his second season */
export function pressManagerTitle(name: string, clubName: string, seasonNumber: number): string {
  const title = formatManagerTitle(name);
  return title === UNNAMED && seasonNumber >= 2 ? `${clubName} 감독` : title;
}

/** v15.4 looking back on three seasons: a manager who never gave his name is no 신임 감독 by then */
export function veteranManagerTitle(name: string): string {
  const title = formatManagerTitle(name);
  return title === UNNAMED ? '감독' : title;
}
