/**
 * v12.72.0: 2차전 합산 판정 공용 규칙.
 *
 * 2차전 홈팀(= 상위 시드 A)은 1차전을 원정에서 치렀으므로 1차전 득점(aggHomeBefore)이 곧 A의 원정골이다.
 * 2차전 원정팀(B)의 원정골은 2차전에서 넣은 골(연장 포함)이다.
 *
 * awayGoalsRule(원정 다득점)은 2021-22 시즌 이전 UEFA 대회 규정이다. 스토리 모드의 그 시절 UCL에서만 켠다.
 * 규정이 꺼져 있으면 예전과 똑같이 합산 동점 = 연장·승부차기다.
 */
export interface TwoLegTieInput {
  /** 2차전 홈팀의 1차전 득점 (= 원정골) */
  aggHomeBefore?: number;
  /** 2차전 원정팀의 1차전 득점 (= 홈골) */
  aggAwayBefore?: number;
  /** 2차전 홈팀 득점 (90분 또는 연장 포함) */
  homeGoals: number;
  /** 2차전 원정팀 득점 (90분 또는 연장 포함) */
  awayGoals: number;
  awayGoalsRule?: boolean;
}

/** 'home' | 'away' = 그 쪽이 앞선다. null = 완전 동률(연장 또는 승부차기로 간다). */
export function resolveTwoLegLeader(input: TwoLegTieInput): 'home' | 'away' | null {
  const aggHomeBefore = input.aggHomeBefore ?? 0;
  const aggAwayBefore = input.aggAwayBefore ?? 0;
  const aggHome = aggHomeBefore + input.homeGoals;
  const aggAway = aggAwayBefore + input.awayGoals;
  if (aggHome > aggAway) return 'home';
  if (aggAway > aggHome) return 'away';
  if (!input.awayGoalsRule) return null;
  if (aggHomeBefore > input.awayGoals) return 'home';
  if (input.awayGoals > aggHomeBefore) return 'away';
  return null;
}

/** 합산·원정골까지 완전히 같을 때만 true (연장전·승부차기 대상). */
export function isTwoLegTieLevel(input: TwoLegTieInput): boolean {
  return resolveTwoLegLeader(input) === null;
}

/** 합산은 같고 원정골로 갈린 경우 true. */
export function isDecidedByAwayGoals(input: TwoLegTieInput): boolean {
  if (!input.awayGoalsRule) return false;
  const aggHome = (input.aggHomeBefore ?? 0) + input.homeGoals;
  const aggAway = (input.aggAwayBefore ?? 0) + input.awayGoals;
  return aggHome === aggAway && resolveTwoLegLeader(input) !== null;
}

/** 원정 다득점 규정이 있던 시즌인지 ('18-19' 같은 시즌 라벨의 앞 두 자리 기준, 2021-22부터 폐지). */
export function isAwayGoalsEraSeasonLabel(seasonLabel: string | null | undefined): boolean {
  if (!seasonLabel) return false;
  const m = /^(\d{2})/.exec(seasonLabel.trim());
  if (!m) return false;
  const startYY = Number.parseInt(m[1], 10);
  return Number.isFinite(startYY) && startYY < 21;
}
