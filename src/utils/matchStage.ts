import type { DomesticCupState } from '../types/cup';

const CUP_STAGE_NAMES = ['16강', '8강', '4강', '결승'] as const;

/** Knockout legs share one round counter in the Champions League: 9·10 playoff, 11·12 last 16, … 16 final. */
const UCL_KNOCKOUT_NAMES = ['16강 플레이오프', '16강', '8강', '4강'] as const;

/**
 * v12.91.0 the cup stage behind a stored round. Cup records keep the league round the tie was played after
 * (8 → last 16), multiplayer records keep the stage number itself (1 → last 16).
 */
export function cupStageNameAt(
  round: number,
  triggerRounds: readonly number[] = [8, 16, 24, 32],
): string {
  if (round >= 1 && round <= CUP_STAGE_NAMES.length) return CUP_STAGE_NAMES[round - 1];
  let idx = 0;
  triggerRounds.forEach((r, i) => {
    if (round >= r) idx = i;
  });
  return CUP_STAGE_NAMES[idx] ?? CUP_STAGE_NAMES[0];
}

/** The league round a cup stage is played after (chronological ordering of cup and league moments). */
export function cupLeagueRoundOf(
  stageNumber: number,
  triggerRounds: readonly number[] = [8, 16, 24, 32],
): number {
  if (stageNumber < 1 || stageNumber > CUP_STAGE_NAMES.length) return stageNumber;
  return triggerRounds[stageNumber - 1] ?? stageNumber;
}

/**
 * v12.91.0 match records keep the stage name they were played under, and older saves hold "준결승"·"8강 토너먼트"·
 * "결승전". Every screen calls the stages 16강·8강·4강·결승, so a stored label is read through this.
 */
export function currentStageLabel(label: string): string {
  return label
    .replace(/준결승(?:전)?/g, '4강')
    .replace(/(16강|8강) 토너먼트/g, '$1')
    .replace(/결승전/g, '결승');
}

interface StagedMatch {
  round: number;
  competition?: 'league' | 'cup' | 'ucl';
  competitionLabel?: string;
}

/** A league round, as against a cup, Champions League or one-off match. */
export function isLeagueMatch(match: StagedMatch): boolean {
  const label = match.competitionLabel;
  return (
    match.competition === 'league' ||
    (match.competition === undefined && (!label || (/\s\d+R$/.test(label) && !/UCL|챔피언스/.test(label))))
  );
}

/**
 * v12.91.0 the name of one played match in a window or card title. League records are "14라운드" whether the match
 * was watched (its record holds "프리미어리그 14R") or skipped (no label at all); cup, Champions League and one-off
 * matches keep the name they were played under. `leaguePrefix` is for a window that also opens the other two.
 */
export function matchStageTitle(match: StagedMatch, leaguePrefix = ''): string {
  const label = match.competitionLabel;
  if (!label || isLeagueMatch(match)) return `${leaguePrefix ? `${leaguePrefix} ` : ''}${match.round}라운드`;
  return currentStageLabel(label);
}

/** v15.7 the result window of a match that a reload cut off (it was played out while the save was read). */
export const CUT_OFF_MATCH_NOTE = '끊긴 경기의 남은 시간을 마저 치렀습니다.';

/** Round 16 is both the second semi-final leg and the final; `uclCompleted` tells which one was just played. */
export function uclStageNameAt(round: number, uclCompleted = false): string {
  if (round <= 8) return `리그 페이즈 ${Math.max(1, round)}R`;
  if (round >= 16) return uclCompleted ? '결승' : '4강';
  return UCL_KNOCKOUT_NAMES[Math.floor((round - 9) / 2)] ?? '토너먼트';
}

/** "프리미어리그 14R" · "코파 이탈리아 8강" · "챔피언스리그 4강": one name for the match a moment came from. */
export function describeMatchStage(
  moment: { competition: 'league' | 'cup' | 'ucl'; round: number },
  ctx: {
    leagueName?: string | null;
    cup?: Pick<DomesticCupState, 'meta' | 'triggerRounds'> | null;
    uclCompleted?: boolean;
  } = {},
): string {
  if (moment.competition === 'cup') {
    return `${ctx.cup?.meta.koreanName ?? '컵대회'} ${cupStageNameAt(moment.round, ctx.cup?.triggerRounds)}`;
  }
  if (moment.competition === 'ucl') {
    return `챔피언스리그 ${uclStageNameAt(moment.round, ctx.uclCompleted)}`;
  }
  return `${ctx.leagueName ?? '리그'} ${moment.round}R`;
}
