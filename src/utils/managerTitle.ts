/**
 * v12.88 "<name> 감독" for the manager chip and headers. The default name already ends in 감독
 * ("신임 감독"), so it is not doubled into "신임 감독 감독".
 */
export function formatManagerTitle(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '감독';
  return trimmed.endsWith('감독') ? trimmed : `${trimmed} 감독`;
}
