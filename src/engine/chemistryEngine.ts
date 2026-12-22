import { FORMATIONS } from '../data/formations';
import { evaluateSharedClubHeritage, isHomegrownYouthLinkEligible } from '../data/formerClubs';
import {
  evaluateManagerPlayerSynergy,
  evaluateManagerTeamEffect,
} from '../data/managerTraits';
import type {
  ChemistryLineType,
  ChemistryLink,
  ChemistryLinkStatus,
  ChemistryResult,
  FormationId,
  HomegrownBondReason,
  ManagerTraitId,
  PitchChemistryLineType,
  PlayerSlotSynergy,
  StaffCoachId,
  TeamRatings,
} from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, PlaystyleId } from '../types/player';
import { getPlayerAttributes } from './attributeEngine';
import { getPlayerAge } from './dynastyAgingEngine';
import { evaluatePositionFit } from './positionEngine';
import {
  evaluateStaffCoachEffect,
  getDevCoachPlayerBonus,
} from './staffCoachEngine';
import { round1 } from '../utils/numberFormat';

/**
 * Unified Player Synergy Engine:
 *   1) Playstyle Synergy (`style`): Authentic complementary football role pairs
 *   2) Same Nationality (`nation`): Identical canonical nationality key
 *   3) Same Club incl. Verified Former Clubs (`club`): Current same club OR shared official career club
 *   4) Elite Pair (`elite`): Both adjacent players have base OVR >= 86
 *   5) Homegrown Bond (`homegrown`, Platinum Line): At least 1 homegrown youth adjacent to:
 *        (a) another homegrown youth (academy peer)
 *        (b) a teammate who ALSO matches the current manager's philosophy (★)
 *        (c) a world-class veteran mentor (age >= 29 AND OVR >= 86)
 *      Mutually exclusive with green `club` line (never double-counted or double-rendered).
 *
 * Every active line counts equally as 1 point (1 line = 1 pt).
 * - Individual Player Link Synergy (`neighborBonus`): 2+ lines -> +1, 4+ lines -> +2, 8+ lines -> +3 (max +3)
 * - Independent Manager Compatibility (`managerBonus`): flat +1 for every matching player (decoupled, total max +4)
 * - Team Chemistry (0..100): Monotonic formation-normalized total line count (more lines = strictly higher chemistry)
 */
export const ELITE_PAIR_MIN_OVR = 86;
export const HOMEGROWN_MENTOR_MIN_AGE = 29;
export const HOMEGROWN_MENTOR_MIN_OVR = 86;

/**
 * Team Chemistry (0..100) line weights & OVR bonus constants.
 * Individual player synergy counts all line types equally (1 line = 1 pt),
 * whereas Team Chemistry weights club & homegrown cohesion highest and Elite pairs lowest
 * so mismatched superstar rosters cannot freeload 95+ team chemistry.
 */
export const TEAM_CHEMISTRY_LINE_WEIGHTS = {
  club: 1.25,
  homegrown: 1.25,
  nation: 1.0,
  style: 1.0,
  elite: 0.45,
} as const;

export const TEAM_CHEMISTRY_NEUTRAL_SCORE = 50;
export const TEAM_CHEMISTRY_MIN_BONUS = -1.5;
export const TEAM_CHEMISTRY_MAX_RAW_BONUS = 2.5;
export const TEAM_CHEMISTRY_ORG_BONUS_CAP = 0.8;
export const TEAM_CHEMISTRY_SYNERGY_DEDUCT_RATIO = 0.75;

/** v10.3.0 Newly transferred player adaptation period (matches to play before full integration) */
export const REGULAR_TRANSFER_ADAPTATION_MATCHES = 3;
export const UCL_TRANSFER_ADAPTATION_MATCHES = 2;
export const ADAPTATION_OVR_PENALTY = -1;

export const COMPLEMENTARY_STYLE_PAIRS: [PlaystyleId, PlaystyleId][] = [
  ['playmaker_10', 'line_breaker'],
  ['playmaker_10', 'poacher'],
  ['playmaker_10', 'complete_forward'],
  ['playmaker_10', 'inverted_winger'],
  ['deep_playmaker', 'box_to_box'],
  ['deep_playmaker', 'ball_winner'],
  ['deep_playmaker', 'line_breaker'],
  ['deep_playmaker', 'ball_playing_cb'],
  ['attacking_wingback', 'inverted_winger'],
  ['attacking_wingback', 'complete_forward'],
  ['attacking_wingback', 'poacher'],
  ['attacking_wingback', 'classic_winger'],
  ['classic_winger', 'poacher'],
  ['classic_winger', 'complete_forward'],
  ['ball_playing_cb', 'stopper_cb'],
  ['ball_playing_cb', 'sweeper_keeper'],
  ['stopper_cb', 'shot_stopper'],
  ['ball_winner', 'box_to_box'],
  ['box_to_box', 'complete_forward'],
  ['inverted_winger', 'complete_forward'],
  ['inverted_winger', 'poacher'],
];

export function hasComplementaryPlaystyles(a: Player, b: Player): boolean {
  for (const [s1, s2] of COMPLEMENTARY_STYLE_PAIRS) {
    if (
      (a.playstyles.includes(s1) && b.playstyles.includes(s2)) ||
      (a.playstyles.includes(s2) && b.playstyles.includes(s1))
    ) {
      return true;
    }
  }
  return false;
}

export interface PairLinkEval {
  status: ChemistryLinkStatus;
  score: number; // exact number of active lines (0..4)
  reason: string;
  hasClubLink: boolean;
  hasHomegrownLink: boolean;
  homegrownReason?: HomegrownBondReason;
  hasNationLink: boolean;
  hasStyleLink: boolean;
  hasEliteLink: boolean;
  isFormerClubLink: boolean;
  sharedClubName?: string;
  isLegendWildcard: boolean;
  activeLines: ChemistryLineType[];
  displayLines: PitchChemistryLineType[];
  clubContribution: number;
}

/**
 * Returns true if the player qualifies as a Homegrown Youth for the Platinum Homegrown Bond
 * (lives in `data/formerClubs` so club heritage can exclude academy players without an import cycle).
 */
export { isHomegrownYouthLinkEligible };

/** v12.41: the user's own club name (signings / academy graduates carry it as `club`). */
export interface ChemistryClubOptions {
  readonly userClubName?: string | null;
}

/**
 * Strict Veteran Mentor gate for Homegrown Bond Condition #3:
 * Partner MUST be age >= 29 AND base OVR >= 86 (both required).
 */
export function isVeteranMentorForHomegrown(
  player: Pick<Player, 'age' | 'ovr' | 'position'> | null | undefined,
): boolean {
  if (!player) return false;
  return (
    getPlayerAge(player) >= HOMEGROWN_MENTOR_MIN_AGE &&
    player.ovr >= HOMEGROWN_MENTOR_MIN_OVR
  );
}

/**
 * Resolves the full pitch-renderable line list (including `'homegrown'`) from any ChemistryLink.
 */
export function getChemistryLinkDisplayLines(
  link: Pick<ChemistryLink, 'activeLines' | 'displayLines' | 'hasHomegrownLink'> | null | undefined,
): PitchChemistryLineType[] {
  if (!link) return [];
  if (link.displayLines) return link.displayLines;
  if (link.hasHomegrownLink) {
    return [
      'homegrown',
      ...link.activeLines.filter((lt) => lt !== 'club'),
    ];
  }
  return link.activeLines;
}

const KOREAN_NAT_TO_CANONICAL_CODE: Readonly<Record<string, string>> = {
  잉글랜드: 'GB-ENG',
  England: 'GB-ENG',
  스코틀랜드: 'GB-SCT',
  Scotland: 'GB-SCT',
  웨일스: 'GB-WLS',
  Wales: 'GB-WLS',
  북아일랜드: 'GB-NIR',
  'Northern Ireland': 'GB-NIR',
  한국: 'KR',
  대한민국: 'KR',
  스페인: 'ES',
  프랑스: 'FR',
  독일: 'DE',
  이탈리아: 'IT',
  포르투갈: 'PT',
  네덜란드: 'NL',
  벨기에: 'BE',
  크로아티아: 'HR',
  덴마크: 'DK',
  노르웨이: 'NO',
  스웨덴: 'SE',
  브라질: 'BR',
  아르헨티나: 'AR',
  우루과이: 'UY',
  콜롬비아: 'CO',
  일본: 'JP',
};

/**
 * Resolves a canonical nationality key for Same Nationality synergy so that
 * active players (`잉글랜드` + `GB`), legacy youth (`잉글랜드` + `GB-ENG`),
 * and Korean active/legend players (`한국`/`대한민국` + `KR`) always match 100%.
 */
export function resolveNationalitySynergyKey(
  player: Pick<Player, 'nationality' | 'nationalityCode'>,
): string {
  const nat = (player.nationality ?? '').trim();
  const code = (player.nationalityCode ?? '').trim().toUpperCase();

  if (nat && KOREAN_NAT_TO_CANONICAL_CODE[nat]) {
    return KOREAN_NAT_TO_CANONICAL_CODE[nat];
  }
  if (code === 'GB-ENG' || code === 'ENG') return 'GB-ENG';
  if (code === 'GB-SCT' || code === 'SCO') return 'GB-SCT';
  if (code === 'GB-WLS' || code === 'WAL') return 'GB-WLS';
  if (code === 'GB-NIR' || code === 'NIR') return 'GB-NIR';
  if (code === 'KR' || code === 'KOR') return 'KR';
  if (code.length > 0) return code;
  return nat.toLowerCase();
}

/**
 * Evaluates adjacent player-to-player chemistry strictly by official synergy rules,
 * including the strategic Platinum Homegrown Bond (`homegrown`) which replaces green `club`
 * without ever double-counting or double-rendering.
 */
export function evaluatePairLink(
  a: Player,
  b: Player,
  _tactic: TacticId = 'balanced',
  managerTraitId: ManagerTraitId | null = null,
  managerOvr = 84,
  clubOptions: ChemistryClubOptions = {},
): PairLinkEval {
  void _tactic;

  const isHgA = isHomegrownYouthLinkEligible(a);
  const isHgB = isHomegrownYouthLinkEligible(b);
  let hasHomegrownLink = false;
  let homegrownReason: HomegrownBondReason | undefined;

  if (isHgA || isHgB) {
    if (isHgA && isHgB) {
      // Condition 1: Academy Peers (both homegrown youth)
      hasHomegrownLink = true;
      homegrownReason = 'academy_peer';
    } else if (
      managerTraitId &&
      evaluateManagerPlayerSynergy(a, managerTraitId, managerOvr).isMatch &&
      evaluateManagerPlayerSynergy(b, managerTraitId, managerOvr).isMatch
    ) {
      // Condition 2: Shared Manager Philosophy (both match active manager ★)
      hasHomegrownLink = true;
      homegrownReason = 'manager_philosophy';
    } else if (
      (isHgA && isVeteranMentorForHomegrown(b)) ||
      (isHgB && isVeteranMentorForHomegrown(a))
    ) {
      // Condition 3: Strict World-Class Veteran Mentor (age >= 29 AND OVR >= 86)
      hasHomegrownLink = true;
      homegrownReason = 'veteran_mentor';
    }
  }

  // v12.41: academy players link only through the Platinum bond, and the user's own club name
  // (stamped on every signing) never fakes a "same club" line
  const clubHeritage = evaluateSharedClubHeritage(a, b, {
    excludedCurrentClubName: clubOptions.userClubName ?? null,
  });
  // Deduplication guard: when Platinum Homegrown Bond activates, NEVER also count/render green Club line
  const sameClub = !hasHomegrownLink && clubHeritage.type === 'current';
  const isFormerClubLink = !hasHomegrownLink && clubHeritage.type === 'former';
  const hasClubLink = sameClub || isFormerClubLink;

  const nationKeyA = resolveNationalitySynergyKey(a);
  const nationKeyB = resolveNationalitySynergyKey(b);
  const hasNationLink = nationKeyA.length > 0 && nationKeyA === nationKeyB;
  const hasStyleLink = hasComplementaryPlaystyles(a, b);
  const hasEliteLink = a.ovr >= ELITE_PAIR_MIN_OVR && b.ovr >= ELITE_PAIR_MIN_OVR;

  const activeLines: ChemistryLineType[] = [];
  const displayLines: PitchChemistryLineType[] = [];
  if (hasHomegrownLink) {
    displayLines.push('homegrown');
  } else if (hasClubLink) {
    activeLines.push('club');
    displayLines.push('club');
  }
  if (hasNationLink) {
    activeLines.push('nation');
    displayLines.push('nation');
  }
  if (hasStyleLink) {
    activeLines.push('style');
    displayLines.push('style');
  }
  if (hasEliteLink) {
    activeLines.push('elite');
    displayLines.push('elite');
  }

  const reasons: string[] = [];
  if (hasHomegrownLink) {
    const hgLabel =
      homegrownReason === 'academy_peer'
        ? '성골 유대(아카데미 동기)'
        : homegrownReason === 'manager_philosophy'
          ? '성골 유대(감독 철학)'
          : '성골 유대(베테랑 멘토)';
    reasons.push(hgLabel);
  } else if (sameClub) {
    reasons.push(`동일 구단(${clubHeritage.clubName})`);
  } else if (isFormerClubLink) {
    reasons.push(`전 소속팀(${clubHeritage.clubName})`);
  }
  if (hasNationLink) reasons.push('동일 국적');
  if (hasStyleLink) reasons.push('스타일 궁합');
  if (hasEliteLink) reasons.push(`엘리트 ${ELITE_PAIR_MIN_OVR}+`);

  const lineCount = displayLines.length;
  const clubContribution = hasClubLink || hasHomegrownLink ? 1 : 0;

  let status: ChemistryLinkStatus = 'none';
  if (lineCount >= 3) status = 'legend';
  else if (lineCount === 2) status = 'strong';
  else if (lineCount === 1) status = 'weak';

  return {
    status,
    score: lineCount,
    reason: reasons.length > 0 ? reasons.join(' + ') : '연결 없음',
    hasClubLink,
    hasHomegrownLink,
    ...(homegrownReason ? { homegrownReason } : {}),
    hasNationLink,
    hasStyleLink,
    hasEliteLink,
    isFormerClubLink,
    sharedClubName: hasClubLink ? clubHeritage.clubName : undefined,
    isLegendWildcard: false,
    activeLines,
    displayLines,
    clubContribution,
  };
}

/**
 * Computes:
 * 1) Team Chemistry (0..100): formation-normalized monotonic function of total active lines (1 line = 1 pt)
 * 2) Per-slot Player Link Synergy (`neighborBonus`: 2+ lines -> +1, 4+ -> +2, 8+ -> +3)
 * 3) Decoupled Manager Compatibility (`managerBonus`: flat +1, no combined cap -> totalBonus up to +4)
 */
export function calculateChemistry(
  formationId: FormationId,
  starters: (Player | null)[],
  tactic: TacticId = 'balanced',
  managerTraitId: ManagerTraitId | null = null,
  managerOvr = 84,
  options?: {
    staffCoachId?: StaffCoachId | null;
    ffpChemPenalty?: number;
    adaptationMatches?: Record<string, number> | null;
    /** v12.41: the user's club name, so signings / academy graduates never share a fake club line. */
    userClubName?: string | null;
  },
): ChemistryResult {
  const formation = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const links: ChemistryLink[] = [];
  const slotScoreMap: Record<
    number,
    {
      sum: number;
      count: number;
      clubHits: number;
      formerClubHits: number;
      homegrownHits: number;
      nationHits: number;
      styleHits: number;
      eliteHits: number;
    }
  > = {};

  for (let i = 0; i < formation.slots.length; i += 1) {
    slotScoreMap[i] = {
      sum: 0,
      count: 0,
      clubHits: 0,
      formerClubHits: 0,
      homegrownHits: 0,
      nationHits: 0,
      styleHits: 0,
      eliteHits: 0,
    };
  }

  let clubLines = 0;
  let homegrownLines = 0;
  let nationLines = 0;
  let styleLines = 0;
  let eliteLines = 0;
  const totalLinkCount = Math.max(1, formation.links.length);

  for (const [fromIndex, toIndex] of formation.links) {
    const a = starters[fromIndex];
    const b = starters[toIndex];

    if (!a || !b) {
      links.push({
        fromIndex,
        toIndex,
        status: 'none',
        score: 0,
        reason: '미배치',
        hasClubLink: false,
        hasHomegrownLink: false,
        hasNationLink: false,
        hasStyleLink: false,
        hasEliteLink: false,
        isFormerClubLink: false,
        isLegendWildcard: false,
        activeLines: [],
        displayLines: [],
      });
      continue;
    }

    const result = evaluatePairLink(a, b, tactic, managerTraitId, managerOvr, {
      userClubName: options?.userClubName ?? null,
    });
    if (result.hasHomegrownLink) homegrownLines += 1;
    else if (result.hasClubLink) clubLines += 1;
    if (result.hasNationLink) nationLines += 1;
    if (result.hasStyleLink) styleLines += 1;
    if (result.hasEliteLink) eliteLines += 1;

    links.push({
      fromIndex,
      toIndex,
      status: result.status,
      score: result.score,
      reason: result.reason,
      hasClubLink: result.hasClubLink,
      hasHomegrownLink: result.hasHomegrownLink,
      ...(result.homegrownReason ? { homegrownReason: result.homegrownReason } : {}),
      hasNationLink: result.hasNationLink,
      hasStyleLink: result.hasStyleLink,
      hasEliteLink: result.hasEliteLink,
      isFormerClubLink: result.isFormerClubLink,
      sharedClubName: result.sharedClubName,
      isLegendWildcard: false,
      activeLines: result.activeLines,
      displayLines: result.displayLines,
    });

    for (const idx of [fromIndex, toIndex]) {
      slotScoreMap[idx].sum += result.score;
      slotScoreMap[idx].count += 1;
      if (result.hasHomegrownLink) {
        slotScoreMap[idx].homegrownHits += 1;
      } else if (result.hasClubLink) {
        if (result.isFormerClubLink) slotScoreMap[idx].formerClubHits += 1;
        else slotScoreMap[idx].clubHits += 1;
      }
      if (result.hasNationLink) slotScoreMap[idx].nationHits += 1;
      if (result.hasStyleLink) slotScoreMap[idx].styleHits += 1;
      if (result.hasEliteLink) slotScoreMap[idx].eliteHits += 1;
    }
  }

  const totalActiveLines =
    clubLines + homegrownLines + nationLines + styleLines + eliteLines;
  const maxReferenceLines = Math.round(totalLinkCount * 1.65);
  // Strictly monotonic weighted line score: every added line raises chemistry,
  // while club/homegrown/nation/style cohesion outweighs raw Elite star power so
  // mismatched superstar rosters cannot freeload 95+ team chemistry.
  const weightedLines =
    clubLines * TEAM_CHEMISTRY_LINE_WEIGHTS.club +
    homegrownLines * TEAM_CHEMISTRY_LINE_WEIGHTS.homegrown +
    nationLines * TEAM_CHEMISTRY_LINE_WEIGHTS.nation +
    styleLines * TEAM_CHEMISTRY_LINE_WEIGHTS.style +
    eliteLines * TEAM_CHEMISTRY_LINE_WEIGHTS.elite;
  const baseTotal =
    totalActiveLines === 0
      ? 0
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(12 + (weightedLines / (totalLinkCount * 1.65)) * 88),
          ),
        );
  const staffChemBonus = evaluateStaffCoachEffect(
    options?.staffCoachId,
    tactic,
  ).chemBonus;
  const ffpPenalty = options?.ffpChemPenalty ?? 0;
  const total =
    totalActiveLines === 0 && staffChemBonus === 0 && ffpPenalty === 0
      ? 0
      : Math.min(100, Math.max(0, baseTotal + staffChemBonus + ffpPenalty));

  const chemistryOvrBonus = computeChemistryOvrBonus(total);

  const slotQuality: Record<number, ChemistryLinkStatus> = {};
  const slotSynergies: Record<number, PlayerSlotSynergy> = {};
  let matchedStyleCount = 0;

  for (let i = 0; i < formation.slots.length; i += 1) {
    const entry = slotScoreMap[i];
    const p = starters[i];
    const slot = formation.slots[i];

    if (!p) {
      slotQuality[i] = 'none';
      continue;
    }

    if (entry.styleHits > 0) {
      matchedStyleCount += 1;
    }

    const lineCount = entry.sum;
    if (lineCount >= 8) slotQuality[i] = 'legend';
    else if (lineCount >= 4) slotQuality[i] = 'strong';
    else if (lineCount >= 2) slotQuality[i] = 'weak';
    else slotQuality[i] = 'none';

    const isHomegrownExempt = isHomegrownYouthLinkEligible(p);
    const adaptationRemaining = isHomegrownExempt
      ? 0
      : Math.max(0, Math.floor(options?.adaptationMatches?.[p.id] ?? 0));
    const isAdapting = adaptationRemaining > 0;
    const adaptationPenalty = isAdapting ? ADAPTATION_OVR_PENALTY : 0;

    // 1) Universal line-count Player Synergy Bonus (2 -> +1, 4 -> +2, 8 -> +3); halved while adapting
    const rawNeighborBonus =
      lineCount >= 8 ? 3 : lineCount >= 4 ? 2 : lineCount >= 2 ? 1 : 0;
    const neighborBonus = isAdapting
      ? Math.floor(rawNeighborBonus / 2)
      : rawNeighborBonus;

    // 2) Decoupled flat +1 Manager Style Compatibility Bonus (never capped by neighborBonus)
    const mgrEval = evaluateManagerPlayerSynergy(p, managerTraitId, managerOvr);
    const managerBonus = mgrEval.isMatch ? 1 : 0;

    const totalBonus = neighborBonus + managerBonus;

    const playerReasons: string[] = [];
    if (rawNeighborBonus > 0) {
      const linkTags: string[] = [];
      if (entry.clubHits > 0) linkTags.push(`구단 ${entry.clubHits}`);
      if (entry.formerClubHits > 0) linkTags.push(`전소속 ${entry.formerClubHits}`);
      if (entry.homegrownHits > 0) linkTags.push(`성골 ${entry.homegrownHits}`);
      if (entry.nationHits > 0) linkTags.push(`국적 ${entry.nationHits}`);
      if (entry.styleHits > 0) linkTags.push(`스타일 ${entry.styleHits}`);
      if (entry.eliteHits > 0) linkTags.push(`엘리트 ${entry.eliteHits}`);
      const detail = linkTags.length > 0 ? ` (${linkTags.join('·')})` : '';
      playerReasons.push(
        isAdapting
          ? `연결 ${lineCount}선 → +${neighborBonus} (적응기 절반${detail})`
          : `연결 ${lineCount}선 → +${neighborBonus}${detail}`,
      );
    }

    const managerReason = managerBonus > 0 ? `감독 궁합 +1` : undefined;
    const reasons: string[] = [];
    if (playerReasons.length > 0) reasons.push(...playerReasons);
    if (managerReason) reasons.push(managerReason);
    if (isAdapting) {
      reasons.push(`신규 영입 적응기 (${adaptationRemaining}경기 남음 · 지금 ${adaptationPenalty})`);
    }

    const fit = evaluatePositionFit(
      p,
      slot.subPosition,
      managerTraitId,
      slot.alternateSubPositions,
    );
    const baseEffectiveOvr = fit.effectiveOvr;
    const effectiveOvrWithSynergy = Math.min(
      99,
      Math.max(30, baseEffectiveOvr + totalBonus + adaptationPenalty),
    );

    slotSynergies[i] = {
      slotIndex: i,
      playerId: p.id,
      totalBonus,
      managerBonus,
      neighborBonus,
      lineCount,
      reasons,
      playerReasons,
      managerReason,
      baseEffectiveOvr,
      effectiveOvrWithSynergy,
      ...(isAdapting ? { adaptationRemaining, adaptationPenalty } : {}),
    };
  }

  return {
    total,
    breakdown: {
      club: clubLines,
      homegrown: homegrownLines,
      nation: nationLines,
      tacticStyle: styleLines,
      roleBalance: eliteLines,
      elite: eliteLines,
      totalLines: totalActiveLines,
      maxReferenceLines,
    },
    chemistryOvrBonus,
    links,
    slotQuality,
    slotSynergies,
    matchedStyleCount,
  };
}

/**
 * Returns a copy of starter players with their individual slotSynergy (+ dev-coach + adaptation) OVR deltas
 * applied directly to ovr/att/mid/def AND sub-attributes (`attrs`) so match simulation engines
 * (scorer/assister selection & individual impact) reflect exact pitch-displayed stats.
 */
export function applySlotSynergiesToStarters(
  starters: (Player | null)[],
  slotSynergies?: Record<number, PlayerSlotSynergy>,
  staffCoachId: StaffCoachId | null = null,
): Player[] {
  const out: Player[] = [];
  for (let i = 0; i < starters.length; i += 1) {
    const p = starters[i];
    if (!p) continue;
    const synBonus = slotSynergies?.[i]?.totalBonus ?? 0;
    const adaptPenalty = slotSynergies?.[i]?.adaptationPenalty ?? 0;
    const devLift = staffCoachId ? getDevCoachPlayerBonus(p, staffCoachId) : 0;
    const bonus = synBonus + devLift + adaptPenalty;
    if (bonus === 0) {
      out.push(p);
    } else {
      const baseAttrs = getPlayerAttributes(p);
      const lift = Math.round(bonus);
      const clampAttr = (v: number) => Math.max(30, Math.min(99, v));
      const liftedAttrs = {
        sho: clampAttr(baseAttrs.sho + lift),
        pas: clampAttr(baseAttrs.pas + lift),
        cro: clampAttr(baseAttrs.cro + lift),
        dri: clampAttr(baseAttrs.dri + lift),
        aer: clampAttr(baseAttrs.aer + lift),
        def: clampAttr(baseAttrs.def + lift),
        pac: clampAttr(baseAttrs.pac + lift),
        phy: clampAttr(baseAttrs.phy + lift),
        // v12.41: the 8th attribute (football IQ) is lifted with the rest instead of being dropped
        iq: clampAttr(baseAttrs.iq + lift),
        ...(baseAttrs.gk
          ? {
              gk: {
                div: clampAttr(baseAttrs.gk.div + lift),
                han: clampAttr(baseAttrs.gk.han + lift),
                kic: clampAttr(baseAttrs.gk.kic + lift),
                ref: clampAttr(baseAttrs.gk.ref + lift),
                pos: clampAttr(baseAttrs.gk.pos + lift),
              },
            }
          : {}),
      };
      out.push({
        ...p,
        ovr: clampAttr(p.ovr + bonus),
        att: clampAttr(p.att + bonus),
        mid: clampAttr(p.mid + bonus),
        def: clampAttr(p.def + bonus),
        attrs: liftedAttrs,
      });
    }
  }
  return out;
}

/**
 * Computes position-fit-adjusted ATT/MID/DEF/OVR incorporating:
 *  - Individual player link synergy (+0..+3, halved during adaptation) & decoupled manager compatibility (+1)
 *  - Newly signed player adaptation adjustment (-1 effective OVR while adapting)
 *  - Non-double-counted team chemistry organization bonus (capped +0.8)
 *  - Real-time Manager Philosophy (1..8 progressive) & Recommended Tactic team bonuses
 */
export function calculateTeamRatings(
  formationId: FormationId,
  starters: (Player | null)[],
  chemistryTotal: number,
  managerTraitId: ManagerTraitId | null = null,
  slotSynergies?: Record<number, PlayerSlotSynergy>,
  tactic: TacticId = 'balanced',
  staffCoachId: StaffCoachId | null = null,
): TeamRatings {
  const formation = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const adjusted: {
    player: Player;
    slotPos: 'GK' | 'DF' | 'MF' | 'FW';
    effectiveOvr: number;
    effectiveAtt: number;
    effectiveMid: number;
    effectiveDef: number;
    synergyBonus: number;
  }[] = [];

  for (let i = 0; i < formation.slots.length; i += 1) {
    const p = starters[i];
    if (!p) continue;
    const slot = formation.slots[i];
    const fit = evaluatePositionFit(
      p,
      slot.subPosition,
      managerTraitId,
      slot.alternateSubPositions,
    );
    const synBonus = slotSynergies?.[i]?.totalBonus ?? 0;
    const adaptPen = slotSynergies?.[i]?.adaptationPenalty ?? 0;
    const devCoachLift = getDevCoachPlayerBonus(p, staffCoachId);
    const netSlotDelta = synBonus + devCoachLift + adaptPen;
    adjusted.push({
      player: p,
      slotPos: slot.position,
      effectiveOvr: Math.min(99, Math.max(30, fit.effectiveOvr + netSlotDelta)),
      effectiveAtt: Math.min(
        99,
        Math.max(30, p.att + fit.penalty + netSlotDelta),
      ),
      effectiveMid: Math.min(
        99,
        Math.max(30, p.mid + fit.penalty + netSlotDelta),
      ),
      effectiveDef: Math.min(
        99,
        Math.max(30, p.def + fit.penalty + netSlotDelta),
      ),
      synergyBonus: synBonus,
    });
  }

  if (adjusted.length === 0) {
    return {
      att: 0,
      mid: 0,
      def: 0,
      ovr: 0,
      rawOvr: 0,
      chemistryBonus: 0,
      synergyOvrBonus: 0,
      effectiveAtt: 0,
      effectiveMid: 0,
      effectiveDef: 0,
      managerAttBonus: 0,
      managerMidBonus: 0,
      managerDefBonus: 0,
      managerMatchedCount: 0,
      managerTargetCount: 0,
      managerTacticActive: false,
      managerEffectSummary: '',
      staffAttBonus: 0,
      staffMidBonus: 0,
      staffDefBonus: 0,
      staffCoachEffectSummary: '',
    };
  }

  const avg = (
    list: typeof adjusted,
    getter: (x: (typeof adjusted)[number]) => number,
    fallback: number,
  ) =>
    list.length > 0
      ? list.reduce((acc, x) => acc + getter(x), 0) / list.length
      : fallback;

  const rawOvrAvg = avg(adjusted, (x) => x.player.ovr, 75);
  const effOvrAvg = avg(adjusted, (x) => x.effectiveOvr, 75);
  const avgSynergyBonus =
    Math.round(avg(adjusted, (x) => x.synergyBonus, 0) * 100) / 100;

  const fwList = adjusted.filter((x) => x.slotPos === 'FW');
  const mfList = adjusted.filter((x) => x.slotPos === 'MF');
  const dfGkList = adjusted.filter(
    (x) => x.slotPos === 'DF' || x.slotPos === 'GK',
  );

  const rawAtt =
    fwList.length > 0 && mfList.length > 0
      ? avg(fwList, (x) => x.effectiveAtt, effOvrAvg) * 0.7 +
        avg(mfList, (x) => x.effectiveAtt, effOvrAvg - 2) * 0.3
      : avg(fwList, (x) => x.effectiveAtt, effOvrAvg);

  const rawMid =
    mfList.length > 0
      ? avg(mfList, (x) => x.effectiveMid, effOvrAvg) * 0.72 +
        avg(
          adjusted.filter((x) => x.slotPos !== 'GK'),
          (x) => x.effectiveMid,
          effOvrAvg,
        ) *
          0.28
      : effOvrAvg;

  const rawDef =
    dfGkList.length > 0 && mfList.length > 0
      ? avg(dfGkList, (x) => x.effectiveDef, effOvrAvg) * 0.76 +
        avg(mfList, (x) => x.effectiveDef, effOvrAvg - 5) * 0.24
      : avg(dfGkList, (x) => x.effectiveDef, effOvrAvg);

  const fullChemBonus = computeChemistryOvrBonus(chemistryTotal);
  const teamOrgBonus = slotSynergies
    ? fullChemBonus < 0
      ? fullChemBonus
      : Math.round(
          Math.min(
            TEAM_CHEMISTRY_ORG_BONUS_CAP,
            Math.max(
              0,
              fullChemBonus -
                avgSynergyBonus * TEAM_CHEMISTRY_SYNERGY_DEDUCT_RATIO,
            ),
          ) * 100,
        ) / 100
    : fullChemBonus;

  // Single-source-of-truth Manager Philosophy + Recommended Tactic A/M/D bonus
  const mgrEffect = evaluateManagerTeamEffect({
    traitId: managerTraitId,
    starters,
    tactic,
  });

  // Single-source-of-truth Mid-season Assistant Coach A/M/D bonus
  const staffEffect = evaluateStaffCoachEffect(staffCoachId, tactic);

  const totalAttBonus = mgrEffect.baseAttDelta + staffEffect.attDelta;
  const totalMidBonus = mgrEffect.baseMidDelta + staffEffect.midDelta;
  const totalDefBonus = mgrEffect.baseDefDelta + staffEffect.defDelta;

  return {
    att: Math.round(rawAtt + totalAttBonus),
    mid: Math.round(rawMid + totalMidBonus),
    def: Math.round(rawDef + totalDefBonus),
    ovr: Math.round(
      effOvrAvg + (totalAttBonus + totalMidBonus + totalDefBonus) / 3,
    ),
    rawOvr: Math.round(rawOvrAvg),
    chemistryBonus: fullChemBonus,
    synergyOvrBonus: avgSynergyBonus,
    effectiveAtt: round1(rawAtt + teamOrgBonus + totalAttBonus),
    effectiveMid: round1(rawMid + teamOrgBonus + totalMidBonus),
    effectiveDef: round1(rawDef + teamOrgBonus + totalDefBonus),
    managerAttBonus: mgrEffect.baseAttDelta,
    managerMidBonus: mgrEffect.baseMidDelta,
    managerDefBonus: mgrEffect.baseDefDelta,
    managerMatchedCount: mgrEffect.matchedCount,
    managerTargetCount: mgrEffect.targetCount,
    managerTacticActive: mgrEffect.isTacticSynergyActive,
    managerEffectSummary: mgrEffect.compactSummary,
    staffAttBonus: staffEffect.attDelta,
    staffMidBonus: staffEffect.midDelta,
    staffDefBonus: staffEffect.defDelta,
    staffCoachEffectSummary: staffEffect.statusChip,
  };
}

export function computeChemistryOvrBonus(chemistryTotal: number): number {
  const clamped = Math.min(100, Math.max(0, chemistryTotal));
  const raw =
    clamped <= TEAM_CHEMISTRY_NEUTRAL_SCORE
      ? TEAM_CHEMISTRY_MIN_BONUS +
        (clamped / TEAM_CHEMISTRY_NEUTRAL_SCORE) *
          Math.abs(TEAM_CHEMISTRY_MIN_BONUS)
      : ((clamped - TEAM_CHEMISTRY_NEUTRAL_SCORE) /
          (100 - TEAM_CHEMISTRY_NEUTRAL_SCORE)) *
        TEAM_CHEMISTRY_MAX_RAW_BONUS;
  return Math.round(raw * 100) / 100;
}

// =============================================================================
// Transfer Market Virtual Swap Preview (Before -> After Delta)
// =============================================================================

export interface TradePreviewSlotRef {
  area: 'starter' | 'bench';
  index: number;
}

export interface TradePreviewIncomingItem {
  player: Player;
  isFiller?: boolean;
}

export interface TradeSwapPreviewPair {
  slotKey: string;
  area: 'starter' | 'bench';
  index: number;
  slotLabel: string;
  outPlayer: Player;
  inPlayer: Player;
  isFiller: boolean;
  inPositionFit: ReturnType<typeof evaluatePositionFit> | null;
  outPositionFit: ReturnType<typeof evaluatePositionFit> | null;
  inManagerMatch: boolean;
  outManagerMatch: boolean;
  inSlotSynergy: PlayerSlotSynergy | null;
  outSlotSynergy: PlayerSlotSynergy | null;
  lineDelta: number;
}

export interface TradeSwapPreviewResult {
  isActive: boolean;
  previewStarters: (Player | null)[];
  previewBench: (Player | null)[];
  previewSlotKeys: Set<string>;
  swapPairs: TradeSwapPreviewPair[];
  beforeChemistry: ChemistryResult;
  afterChemistry: ChemistryResult;
  chemDelta: number;
  totalLinesBefore: number;
  totalLinesAfter: number;
  totalLinesDelta: number;
  beforeRatings: TeamRatings;
  afterRatings: TeamRatings;
  attDelta: number;
  midDelta: number;
  defDelta: number;
  beforeEffectiveAvgOvr: number;
  afterEffectiveAvgOvr: number;
  ovrDelta: number;
  rawOvrDelta: number;
  managerFitBefore: number;
  managerFitAfter: number;
  managerFitDelta: number;
  managerFitTarget: number;
  cashBeforeM?: number;
  cashAfterM?: number;
  cashDeltaM?: number;
}

/**
 * Computes a live virtual-swap preview of placing incoming trade/FA player(s) into the user's
 * selected outgoing slot(s) without mutating actual squad state.
 */
export function computeTradeSwapPreview(params: {
  formationId: FormationId;
  starters: (Player | null)[];
  bench: (Player | null)[];
  outSlots: TradePreviewSlotRef[];
  inItems: TradePreviewIncomingItem[];
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  beforeChemistry?: ChemistryResult;
  beforeRatings?: TeamRatings;
  cashBeforeM?: number;
  cashOfferM?: number;
  /** When true, allows inserting incoming players into empty (null) slots for offseason cash-only / youth previews */
  allowEmptySlotInsert?: boolean;
  /** v12.41: the user's club name (no fake same-club lines for signings / academy graduates). */
  userClubName?: string | null;
}): TradeSwapPreviewResult {
  const {
    formationId,
    starters,
    bench,
    outSlots,
    inItems,
    tactic,
    managerTraitId,
    staffCoachId = null,
    ffpChemPenalty = 0,
    cashBeforeM,
    cashOfferM = 0,
    allowEmptySlotInsert = false,
  } = params;

  const formation = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const chemOpts = { staffCoachId, ffpChemPenalty, userClubName: params.userClubName ?? null };

  const beforeChemistry =
    params.beforeChemistry ??
    calculateChemistry(
      formationId,
      starters,
      tactic,
      managerTraitId,
      undefined,
      chemOpts,
    );
  const beforeRatings =
    params.beforeRatings ??
    calculateTeamRatings(
      formationId,
      starters,
      beforeChemistry.total,
      managerTraitId,
      beforeChemistry.slotSynergies,
      tactic,
      staffCoachId,
    );

  const emptyPlaceholder = (ref: TradePreviewSlotRef): Player => {
    const slot = ref.area === 'starter' ? formation.slots[ref.index] : undefined;
    return {
      id: `__empty_${ref.area}_${ref.index}__`,
      name: '빈자리',
      position: slot?.position ?? 'MF',
      mainPositions: [slot?.subPosition ?? 'CM'],
      secondaryPositions: [],
      ovr: 0,
      nationality: '',
      nationalityCode: '',
      leagueId: 'epl',
      club: '',
      att: 0,
      mid: 0,
      def: 0,
      stamina: 0,
      playstyles: [],
      scoutNote: '',
      isLegend: false,
    };
  };

  const validOutSlots = outSlots
    .map((ref) => {
      const existing =
        ref.area === 'starter'
          ? (starters[ref.index] ?? null)
          : (bench[ref.index] ?? null);
      return {
        ref,
        player: existing ?? (allowEmptySlotInsert ? emptyPlaceholder(ref) : null),
      };
    })
    .filter(
      (x): x is { ref: TradePreviewSlotRef; player: Player } =>
        x.player !== null,
    );

  const pairCount = Math.min(validOutSlots.length, inItems.length);
  const beforeEffAvg = round1(
    (beforeRatings.effectiveAtt +
      beforeRatings.effectiveMid +
      beforeRatings.effectiveDef) /
      3,
  );
  const totalLinesBefore =
    beforeChemistry.breakdown.totalLines ??
    beforeChemistry.breakdown.club +
      (beforeChemistry.breakdown.homegrown ?? 0) +
      beforeChemistry.breakdown.nation +
      beforeChemistry.breakdown.tacticStyle +
      beforeChemistry.breakdown.roleBalance;

  if (pairCount === 0) {
    return {
      isActive: false,
      previewStarters: starters,
      previewBench: bench,
      previewSlotKeys: new Set<string>(),
      swapPairs: [],
      beforeChemistry,
      afterChemistry: beforeChemistry,
      chemDelta: 0,
      totalLinesBefore,
      totalLinesAfter: totalLinesBefore,
      totalLinesDelta: 0,
      beforeRatings,
      afterRatings: beforeRatings,
      attDelta: 0,
      midDelta: 0,
      defDelta: 0,
      beforeEffectiveAvgOvr: beforeEffAvg,
      afterEffectiveAvgOvr: beforeEffAvg,
      ovrDelta: 0,
      rawOvrDelta: 0,
      managerFitBefore: beforeRatings.managerMatchedCount ?? 0,
      managerFitAfter: beforeRatings.managerMatchedCount ?? 0,
      managerFitDelta: 0,
      managerFitTarget: beforeRatings.managerTargetCount ?? 0,
      ...(typeof cashBeforeM === 'number'
        ? {
            cashBeforeM,
            cashAfterM: Math.max(0, cashBeforeM - Math.max(0, cashOfferM)),
            cashDeltaM: -Math.min(cashBeforeM, Math.max(0, cashOfferM)),
          }
        : {}),
    };
  }

  // Pair up to 3 incoming players into the best-fitting outgoing slots
  // (even when outSlots.length > inItems.length, e.g. 2:1 or 3:1 deals)
  const poolOut = validOutSlots.slice(0, 3);
  const chosenIn = inItems.slice(0, pairCount);

  // Generate all ordered pairCount-selections from poolOut (at most P(3,3) = 6)
  const outAssignments: Array<typeof poolOut> = [];
  const buildAssignments = (
    current: typeof poolOut,
    usedIdx: Set<number>,
  ) => {
    if (current.length === pairCount) {
      outAssignments.push(current);
      return;
    }
    for (let i = 0; i < poolOut.length; i += 1) {
      if (usedIdx.has(i)) continue;
      usedIdx.add(i);
      buildAssignments([...current, poolOut[i]], usedIdx);
      usedIdx.delete(i);
    }
  };
  buildAssignments([], new Set<number>());

  let bestOut: typeof poolOut = poolOut.slice(0, pairCount);
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const assignedOut of outAssignments) {
    let score = 0;
    for (let i = 0; i < pairCount; i += 1) {
      const outEntry = assignedOut[i];
      const inEntry = chosenIn[i];
      if (outEntry.ref.area === 'starter') {
        const slot = formation.slots[outEntry.ref.index];
        if (slot) {
          const fit = evaluatePositionFit(
            inEntry.player,
            slot.subPosition,
            managerTraitId,
            slot.alternateSubPositions,
          );
          score += fit.effectiveOvr + (fit.penalty === 0 ? 15 : fit.penalty * 2);
        }
        // Strongly prefer primary trade target over backup filler in starter slots
        score += inEntry.isFiller ? -40 : 40;
      } else {
        score += inEntry.isFiller ? 10 : 0;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestOut = assignedOut;
    }
  }

  const chosenOut = bestOut;
  const bestPerm = chosenIn;

  const previewStarters = [...starters];
  const previewBench = [...bench];
  const previewSlotKeys = new Set<string>();

  for (let i = 0; i < pairCount; i += 1) {
    const { ref } = chosenOut[i];
    const inItem = bestPerm[i];
    const k = `${ref.area}:${ref.index}`;
    previewSlotKeys.add(k);
    if (ref.area === 'starter') {
      previewStarters[ref.index] = inItem.player;
    } else {
      previewBench[ref.index] = inItem.player;
    }
  }

  const afterChemistry = calculateChemistry(
    formationId,
    previewStarters,
    tactic,
    managerTraitId,
    undefined,
    chemOpts,
  );
  const afterRatings = calculateTeamRatings(
    formationId,
    previewStarters,
    afterChemistry.total,
    managerTraitId,
    afterChemistry.slotSynergies,
    tactic,
    staffCoachId,
  );

  const swapPairs: TradeSwapPreviewPair[] = [];
  for (let i = 0; i < pairCount; i += 1) {
    const { ref, player: outPlayer } = chosenOut[i];
    const inItem = bestPerm[i];
    const k = `${ref.area}:${ref.index}`;
    const slot = ref.area === 'starter' ? formation.slots[ref.index] : undefined;
    const inPositionFit = slot
      ? evaluatePositionFit(
          inItem.player,
          slot.subPosition,
          managerTraitId,
          slot.alternateSubPositions,
        )
      : null;
    const outPositionFit = slot
      ? evaluatePositionFit(
          outPlayer,
          slot.subPosition,
          managerTraitId,
          slot.alternateSubPositions,
        )
      : null;
    const inSlotSynergy =
      ref.area === 'starter'
        ? (afterChemistry.slotSynergies[ref.index] ?? null)
        : null;
    const outSlotSynergy =
      ref.area === 'starter'
        ? (beforeChemistry.slotSynergies[ref.index] ?? null)
        : null;
    const inLines = inSlotSynergy?.lineCount ?? 0;
    const outLines = outSlotSynergy?.lineCount ?? 0;

    swapPairs.push({
      slotKey: k,
      area: ref.area,
      index: ref.index,
      slotLabel: slot ? slot.label : `벤치 ${ref.index + 1}`,
      outPlayer,
      inPlayer: inItem.player,
      isFiller: Boolean(inItem.isFiller),
      inPositionFit,
      outPositionFit,
      inManagerMatch: evaluateManagerPlayerSynergy(
        inItem.player,
        managerTraitId,
      ).isMatch,
      outManagerMatch: evaluateManagerPlayerSynergy(
        outPlayer,
        managerTraitId,
      ).isMatch,
      inSlotSynergy,
      outSlotSynergy,
      lineDelta: inLines - outLines,
    });
  }

  const totalLinesAfter =
    afterChemistry.breakdown.totalLines ??
    afterChemistry.breakdown.club +
      (afterChemistry.breakdown.homegrown ?? 0) +
      afterChemistry.breakdown.nation +
      afterChemistry.breakdown.tacticStyle +
      afterChemistry.breakdown.roleBalance;
  const afterEffAvg = round1(
    (afterRatings.effectiveAtt +
      afterRatings.effectiveMid +
      afterRatings.effectiveDef) /
      3,
  );

  return {
    isActive: true,
    previewStarters,
    previewBench,
    previewSlotKeys,
    swapPairs,
    beforeChemistry,
    afterChemistry,
    chemDelta: afterChemistry.total - beforeChemistry.total,
    totalLinesBefore,
    totalLinesAfter,
    totalLinesDelta: totalLinesAfter - totalLinesBefore,
    beforeRatings,
    afterRatings,
    attDelta: round1(afterRatings.effectiveAtt - beforeRatings.effectiveAtt),
    midDelta: round1(afterRatings.effectiveMid - beforeRatings.effectiveMid),
    defDelta: round1(afterRatings.effectiveDef - beforeRatings.effectiveDef),
    beforeEffectiveAvgOvr: beforeEffAvg,
    afterEffectiveAvgOvr: afterEffAvg,
    ovrDelta: round1(afterEffAvg - beforeEffAvg),
    rawOvrDelta: afterRatings.rawOvr - beforeRatings.rawOvr,
    managerFitBefore: beforeRatings.managerMatchedCount ?? 0,
    managerFitAfter: afterRatings.managerMatchedCount ?? 0,
    managerFitDelta:
      (afterRatings.managerMatchedCount ?? 0) -
      (beforeRatings.managerMatchedCount ?? 0),
    managerFitTarget: afterRatings.managerTargetCount ?? 0,
    ...(typeof cashBeforeM === 'number'
      ? {
          cashBeforeM,
          cashAfterM: Math.max(0, cashBeforeM - Math.max(0, cashOfferM)),
          cashDeltaM: -Math.min(cashBeforeM, Math.max(0, cashOfferM)),
        }
      : {}),
  };
}
