import { USER_CLUB_ID } from '../../engine/matchEngine';
import type { Club } from '../../types/league';
import type { UclKnockoutTie } from '../../types/ucl';

/**
 * v12.91 the result chip of a second leg: the night's score can be a draw (or a win) for a side that is
 * out on aggregate, so the chip names the tie, not the night.
 */
export function secondLegResultLabel(won: boolean, onPenalties: boolean): string {
  if (onPenalties) return won ? '승부차기 승 · 진출' : '승부차기 패 · 탈락';
  return won ? '합산 승 · 진출' : '합산 패 · 탈락';
}

/**
 * The milestone window's score of the user's tie. How it was settled, when the goals alone do not say it,
 * comes apart from the score so the window can give it a line of its own.
 */
export function formatTieSummary(
  tie: UclKnockoutTie,
  clubsById: Record<string, Club>,
  userShortName: string,
): { oppName: string; scoreText: string; decidedText: string | null } {
  const isUserA = tie.teamAId === USER_CLUB_ID;
  const oppId = isUserA ? tie.teamBId : tie.teamAId;
  const oppClub = clubsById[oppId];
  const oppName = oppClub?.name ?? oppId;

  if (tie.stage === 'final' && tie.leg1) {
    const m = tie.leg1;
    const isHome = m.homeTeamId === USER_CLUB_ID;
    const ug = isHome ? m.homeGoals : m.awayGoals;
    const og = isHome ? m.awayGoals : m.homeGoals;
    const pen = m.extraTime?.penalties;
    if (pen) {
      const up = isHome ? pen.homePenGoals : pen.awayPenGoals;
      const op = isHome ? pen.awayPenGoals : pen.homePenGoals;
      return {
        oppName,
        scoreText: `${userShortName} ${ug} : ${og} ${oppClub?.shortName ?? oppName}`,
        decidedText: `승부차기 ${up}-${op}`,
      };
    }
    if (m.extraTime) {
      return {
        oppName,
        scoreText: `${userShortName} ${ug} : ${og} ${oppClub?.shortName ?? oppName}`,
        decidedText: '연장 승',
      };
    }
    return {
      oppName,
      scoreText: `${userShortName} ${ug} : ${og} ${oppClub?.shortName ?? oppName}`,
      decidedText: null,
    };
  }

  const uAgg = isUserA ? tie.aggTeamA : tie.aggTeamB;
  const oAgg = isUserA ? tie.aggTeamB : tie.aggTeamA;
  const deciderPen = tie.leg2?.extraTime?.penalties;
  if (deciderPen && tie.leg2) {
    const isHomeLeg2 = tie.leg2.homeTeamId === USER_CLUB_ID;
    const up = isHomeLeg2 ? deciderPen.homePenGoals : deciderPen.awayPenGoals;
    const op = isHomeLeg2 ? deciderPen.awayPenGoals : deciderPen.homePenGoals;
    return {
      oppName,
      scoreText: `합산 ${uAgg} : ${oAgg}`,
      decidedText: `승부차기 ${up}-${op}`,
    };
  }
  // v12.91 a level aggregate without a shoot-out was settled by the goals scored away
  const decidedBy = uAgg === oAgg ? '원정 다득점' : tie.leg2?.extraTime ? '연장 승' : null;
  return {
    oppName,
    scoreText: `합산 ${uAgg} : ${oAgg}`,
    decidedText: decidedBy,
  };
}
