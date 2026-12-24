import { TOURNEY_THEME_BY_ID } from '../data/tournamentThemes';
import { tourneyFinishLabel } from '../engine/mixedTournamentEngine';
import type { TourneyRun } from '../types/mixedTournament';
import { buildCupLink, formatCupCode } from './cupLink';

/** v14.0 '게임 · 테마 · 내 팀 · 최종 성적 · 시드 코드' */
export function buildCupShareLine(run: TourneyRun): string {
  return [
    'Road To Treble 16강 토너먼트',
    TOURNEY_THEME_BY_ID[run.setup.themeId].name,
    run.squad.userClub.name,
    tourneyFinishLabel(run),
    formatCupCode(run.setup),
  ].join(' · ');
}

/** What [결과 복사] puts on the clipboard: the line, then the link that opens the same draw. */
export function buildCupShareText(run: TourneyRun, href: string): string {
  return `${buildCupShareLine(run)}\n${buildCupLink(run.setup, href)}`;
}
