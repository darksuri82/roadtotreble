import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy } from '../data/managerTraits';
import type {
  ChemistryResult,
  FormationId,
  HomegrownBondReason,
  ManagerTraitId,
  PitchChemistryLineType,
  StaffCoachId,
} from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, Position, SubPosition } from '../types/player';
import { round1 } from '../utils/numberFormat';
import { starterAverageOvr } from '../utils/teamOvr';
import {
  calculateChemistry,
  calculateTeamRatings,
  ELITE_PAIR_MIN_OVR,
  evaluatePairLink,
  getChemistryLinkDisplayLines,
  TEAM_CHEMISTRY_LINE_WEIGHTS,
} from './chemistryEngine';
import { evaluatePositionFit } from './positionEngine';
import { evaluateStaffCoachEffect } from './staffCoachEngine';

export interface MarketPreviewSlotRef {
  area: 'starter' | 'bench';
  index: number;
}

export interface MarketEdgeLinkDiff {
  edgeIndex: number;
  fromIndex: number;
  toIndex: number;
  addedLines: PitchChemistryLineType[];
  maintainedLines: PitchChemistryLineType[];
  removedLines: PitchChemistryLineType[];
}

export interface MarketSynergyLinkChange {
  partnerSlotIndex: number;
  partnerName: string;
  partnerPositionLabel: string;
  partnerOvr: number;
  lineType: PitchChemistryLineType;
  label: string;
  kind: 'gained' | 'lost';
}

export interface MarketPreviewStarterSlot {
  slotIndex: number;
  slotLabel: string;
  position: Position;
  subPosition: SubPosition;
  player: Player | null;
  isCandidate: boolean;
  effectiveOvr: number;
  synergyBonus: number;
  lineCount: number;
  linkScoreDelta: number;
  isAdjacentToTarget: boolean;
  fitPenalty: number;
}

export interface MarketPreviewBenchSlot {
  benchIndex: number;
  player: Player | null;
  isCandidate: boolean;
}

export interface MarketSquadPreviewResult {
  targetSlot: MarketPreviewSlotRef;
  replacedPlayer: Player | null;
  beforeChemistry: ChemistryResult;
  afterChemistry: ChemistryResult;
  linkDiffs: MarketEdgeLinkDiff[];
  previewStarters: (Player | null)[];
  previewBench: (Player | null)[];
  ovrBefore: number;
  ovrAfter: number;
  ovrDelta: number;
  /** v12.91.0 '선발 OVR' as shown: the plain starter average, one decimal */
  starterOvrBefore: number;
  starterOvrAfter: number;
  starterOvrDelta: number;
  attBefore: number;
  attAfter: number;
  attDelta: number;
  midBefore: number;
  midAfter: number;
  midDelta: number;
  defBefore: number;
  defAfter: number;
  defDelta: number;
  chemBefore: number;
  chemAfter: number;
  chemDelta: number;
  managerMatchedBefore: number;
  managerMatchedAfter: number;
  managerMatchedDelta: number;
  candidateManagerMatch: boolean;
  replacedManagerMatch: boolean;
  candidateFit: {
    label: string;
    penalty: number;
    effectiveOvr: number;
    slotLabel: string;
    tier: 'exact' | 'secondary' | 'similar' | 'out_of_position';
  } | null;
  candidateSlotBonus: number;
  candidateLineCount: number;
  breakdownDelta: {
    club: number;
    homegrown: number;
    nation: number;
    style: number;
    elite: number;
    totalLines: number;
  };
  gainedLinks: MarketSynergyLinkChange[];
  lostLinks: MarketSynergyLinkChange[];
  sameLeagueNeighborCount: number;
  startersAfter: MarketPreviewStarterSlot[];
  benchAfter: MarketPreviewBenchSlot[];
}

export interface MarketPreviewParams {
  candidate: Player;
  formation: FormationId;
  starters: readonly (Player | null)[];
  bench: readonly (Player | null)[];
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  managerOvr?: number;
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  adaptationMatches?: Record<string, number> | null;
  replaceSlot?: MarketPreviewSlotRef | null;
  /** v12.41: the user's club name (no fake same-club lines for signings / academy graduates). */
  userClubName?: string | null;
}

/**
 * Picks the most natural default starter slot for previewing a prospective signing:
 * 1) Empty starter slot matching candidate's line
 * 2) Exact primary sub-position match (lowest-OVR current starter)
 * 3) Any main/secondary sub-position match (lowest-OVR current starter)
 * 4) Same position line FW/MF/DF/GK (lowest-OVR current starter)
 * 5) Fallback to lowest-OVR starter
 */
export function pickDefaultPreviewSlot(
  candidate: Player,
  formationId: FormationId,
  starters: readonly (Player | null)[],
): MarketPreviewSlotRef {
  const formation = FORMATIONS[formationId] ?? FORMATIONS['4-3-3'];
  const slots = formation.slots;
  const primarySub = candidate.mainPositions[0] ?? candidate.position;

  // 1) Empty slot matching line
  const emptySamePos = slots.findIndex(
    (s, idx) => !starters[idx] && s.position === candidate.position,
  );
  if (emptySamePos >= 0) {
    return { area: 'starter', index: emptySamePos };
  }

  const pickLowestOvr = (indices: number[]): number => {
    return [...indices].sort((a, b) => {
      const ovrA = starters[a]?.ovr ?? -1;
      const ovrB = starters[b]?.ovr ?? -1;
      return ovrA - ovrB || a - b;
    })[0];
  };

  // 2) Exact primary subPosition match
  const exactSubIndices: number[] = [];
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (
      slot.subPosition === primarySub ||
      slot.alternateSubPositions?.includes(primarySub as SubPosition)
    ) {
      exactSubIndices.push(i);
    }
  }
  if (exactSubIndices.length > 0) {
    return { area: 'starter', index: pickLowestOvr(exactSubIndices) };
  }

  // 3) Any main position match
  const anyMainIndices: number[] = [];
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (
      candidate.mainPositions.includes(slot.subPosition) ||
      slot.alternateSubPositions?.some((alt) =>
        candidate.mainPositions.includes(alt),
      )
    ) {
      anyMainIndices.push(i);
    }
  }
  if (anyMainIndices.length > 0) {
    return { area: 'starter', index: pickLowestOvr(anyMainIndices) };
  }

  // 4) Same position line (FW/MF/DF/GK)
  const sameLineIndices: number[] = [];
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i].position === candidate.position) {
      sameLineIndices.push(i);
    }
  }
  if (sameLineIndices.length > 0) {
    return { area: 'starter', index: pickLowestOvr(sameLineIndices) };
  }

  // 5) Fallback: lowest-OVR non-GK starter (or GK slot if candidate is GK)
  const fallbackIndices = slots
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => (candidate.position === 'GK' ? s.position === 'GK' : s.position !== 'GK'))
    .map(({ idx }) => idx);

  return {
    area: 'starter',
    index: fallbackIndices.length > 0 ? pickLowestOvr(fallbackIndices) : 0,
  };
}

function buildLineLabel(
  lineType: PitchChemistryLineType,
  player: Player,
  partner: Player,
  sharedClubName?: string,
  isFormerClub?: boolean,
  homegrownReason?: HomegrownBondReason,
): string {
  switch (lineType) {
    case 'homegrown':
      if (homegrownReason === 'academy_peer') return '성골 유대(아카데미 동기)';
      if (homegrownReason === 'manager_philosophy') return '성골 유대(감독 철학)';
      if (homegrownReason === 'veteran_mentor') return '성골 유대(베테랑 멘토)';
      return '성골 유대';
    case 'club':
      if (isFormerClub) {
        return sharedClubName ? `전 소속(${sharedClubName})` : '전 소속팀';
      }
      return sharedClubName ? `동일 구단(${sharedClubName})` : '동일 구단';
    case 'nation':
      return `동일 국적(${player.nationality || partner.nationality})`;
    case 'style':
      return '스타일 궁합';
    case 'elite':
      return `엘리트 ${ELITE_PAIR_MIN_OVR}+`;
  }
}

/**
 * Pure, strictly read-only chemistry & team ratings simulation for transfer / FA preview.
 * NEVER mutates input `starters`, `bench`, or `candidate`.
 */
export function simulateTransferSquadPreview(
  params: MarketPreviewParams,
): MarketSquadPreviewResult {
  const {
    candidate,
    formation,
    starters,
    bench,
    tactic,
    managerTraitId,
    managerOvr = 84,
    staffCoachId = null,
    ffpChemPenalty = 0,
    adaptationMatches = null,
    replaceSlot,
    userClubName = null,
  } = params;

  const formDef = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const targetSlot =
    replaceSlot ?? pickDefaultPreviewSlot(candidate, formation, starters);

  // Shallow clone arrays — strictly immutable read-only simulation
  const beforeStarters: (Player | null)[] = starters.slice();
  const nextStarters: (Player | null)[] = starters.slice();
  const nextBench: (Player | null)[] = bench.slice();

  let replacedPlayer: Player | null = null;
  if (
    targetSlot.area === 'starter' &&
    targetSlot.index >= 0 &&
    targetSlot.index < formDef.slots.length
  ) {
    replacedPlayer = nextStarters[targetSlot.index] ?? null;
    // Prevent preview duplicate if candidate happens to be in another slot
    for (let i = 0; i < nextStarters.length; i += 1) {
      if (i !== targetSlot.index && nextStarters[i]?.id === candidate.id) {
        nextStarters[i] = replacedPlayer;
      }
    }
    nextStarters[targetSlot.index] = candidate;
  } else if (
    targetSlot.area === 'bench' &&
    targetSlot.index >= 0 &&
    targetSlot.index < nextBench.length
  ) {
    replacedPlayer = nextBench[targetSlot.index] ?? null;
    nextBench[targetSlot.index] = candidate;
  }

  const chemOpts = {
    staffCoachId,
    ffpChemPenalty,
    adaptationMatches,
    userClubName,
  };

  const beforeChem = calculateChemistry(
    formation,
    beforeStarters,
    tactic,
    managerTraitId,
    managerOvr,
    chemOpts,
  );
  const beforeRatings = calculateTeamRatings(
    formation,
    beforeStarters,
    beforeChem.total,
    managerTraitId,
    beforeChem.slotSynergies,
    tactic,
    staffCoachId,
  );

  const afterChem = calculateChemistry(
    formation,
    nextStarters,
    tactic,
    managerTraitId,
    managerOvr,
    chemOpts,
  );
  const afterRatings = calculateTeamRatings(
    formation,
    nextStarters,
    afterChem.total,
    managerTraitId,
    afterChem.slotSynergies,
    tactic,
    staffCoachId,
  );

  const candidateManagerMatch = evaluateManagerPlayerSynergy(
    candidate,
    managerTraitId,
    managerOvr,
  ).isMatch;
  const replacedManagerMatch = replacedPlayer
    ? evaluateManagerPlayerSynergy(replacedPlayer, managerTraitId, managerOvr).isMatch
    : false;

  // Evaluate candidate position fit & exact gained/lost synergy links if placed in a starter slot
  let candidateFit: MarketSquadPreviewResult['candidateFit'] = null;
  const gainedLinks: MarketSynergyLinkChange[] = [];
  const lostLinks: MarketSynergyLinkChange[] = [];
  const adjacentSet = new Set<number>();
  let sameLeagueNeighborCount = 0;

  if (
    targetSlot.area === 'starter' &&
    targetSlot.index >= 0 &&
    targetSlot.index < formDef.slots.length
  ) {
    const slotDef = formDef.slots[targetSlot.index];
    const fit = evaluatePositionFit(
      candidate,
      slotDef.subPosition,
      managerTraitId,
      slotDef.alternateSubPositions,
    );
    candidateFit = {
      label: fit.label,
      penalty: fit.penalty,
      effectiveOvr: fit.effectiveOvr,
      slotLabel: slotDef.label,
      tier:
        fit.fit === 'main'
          ? 'exact'
          : fit.fit === 'secondary'
            ? 'secondary'
            : fit.fit === 'out_of_pos'
              ? 'similar'
              : 'out_of_position',
    };

    for (let eIdx = 0; eIdx < formDef.links.length; eIdx += 1) {
      const [fromIndex, toIndex] = formDef.links[eIdx];
      if (fromIndex !== targetSlot.index && toIndex !== targetSlot.index) {
        continue;
      }
      const partnerSlotIndex = fromIndex === targetSlot.index ? toIndex : fromIndex;
      adjacentSet.add(partnerSlotIndex);
      const partner = nextStarters[partnerSlotIndex];
      if (!partner) continue;

      if (partner.leagueId === candidate.leagueId) {
        sameLeagueNeighborCount += 1;
      }

      const prevLink = beforeChem.links[eIdx];
      const nextLink = afterChem.links[eIdx];
      const prevLines = new Set<PitchChemistryLineType>(
        getChemistryLinkDisplayLines(prevLink),
      );
      const nextLines = new Set<PitchChemistryLineType>(
        getChemistryLinkDisplayLines(nextLink),
      );
      const partnerPosLabel = partner.mainPositions[0] ?? partner.position;

      for (const lt of nextLines) {
        if (!prevLines.has(lt)) {
          gainedLinks.push({
            partnerSlotIndex,
            partnerName: partner.name,
            partnerPositionLabel: partnerPosLabel,
            partnerOvr: partner.ovr,
            lineType: lt,
            label: buildLineLabel(
              lt,
              candidate,
              partner,
              nextLink?.sharedClubName,
              nextLink?.isFormerClubLink,
              nextLink?.homegrownReason,
            ),
            kind: 'gained',
          });
        }
      }

      for (const lt of prevLines) {
        if (!nextLines.has(lt) && replacedPlayer) {
          lostLinks.push({
            partnerSlotIndex,
            partnerName: partner.name,
            partnerPositionLabel: partnerPosLabel,
            partnerOvr: partner.ovr,
            lineType: lt,
            label: buildLineLabel(
              lt,
              replacedPlayer,
              partner,
              prevLink?.sharedClubName,
              prevLink?.isFormerClubLink,
              prevLink?.homegrownReason,
            ),
            kind: 'lost',
          });
        }
      }
    }
  }

  // Compute full edge-level diff (added / maintained / removed) across all formation links for PitchBoard SVG preview
  const linkDiffs: MarketEdgeLinkDiff[] = formDef.links.map(([fromIndex, toIndex], edgeIndex) => {
    const prevLink = beforeChem.links[edgeIndex];
    const nextLink = afterChem.links[edgeIndex];
    const prevLines = getChemistryLinkDisplayLines(prevLink);
    const nextLines = getChemistryLinkDisplayLines(nextLink);
    const prevSet = new Set<PitchChemistryLineType>(prevLines);
    const nextSet = new Set<PitchChemistryLineType>(nextLines);

    const addedLines: PitchChemistryLineType[] = [];
    const maintainedLines: PitchChemistryLineType[] = [];
    const removedLines: PitchChemistryLineType[] = [];

    for (const lt of nextLines) {
      if (prevSet.has(lt)) maintainedLines.push(lt);
      else addedLines.push(lt);
    }
    for (const lt of prevLines) {
      if (!nextSet.has(lt)) removedLines.push(lt);
    }

    return {
      edgeIndex,
      fromIndex,
      toIndex,
      addedLines,
      maintainedLines,
      removedLines,
    };
  });

  const startersAfter: MarketPreviewStarterSlot[] = formDef.slots.map((slot, idx) => {
    const p = nextStarters[idx] ?? null;
    const beforeSyn = beforeChem.slotSynergies[idx];
    const afterSyn = afterChem.slotSynergies[idx];
    const fitPenalty = p
      ? evaluatePositionFit(
          p,
          slot.subPosition,
          managerTraitId,
          slot.alternateSubPositions,
        ).penalty
      : 0;
    return {
      slotIndex: idx,
      slotLabel: slot.label,
      position: slot.position,
      subPosition: slot.subPosition,
      player: p,
      isCandidate: targetSlot.area === 'starter' && targetSlot.index === idx,
      effectiveOvr: afterSyn?.effectiveOvrWithSynergy ?? p?.ovr ?? 0,
      synergyBonus: afterSyn?.totalBonus ?? 0,
      lineCount: afterSyn?.lineCount ?? 0,
      linkScoreDelta: (afterSyn?.lineCount ?? 0) - (beforeSyn?.lineCount ?? 0),
      isAdjacentToTarget: adjacentSet.has(idx),
      fitPenalty,
    };
  });

  const benchAfter: MarketPreviewBenchSlot[] = nextBench.map((p, idx) => ({
    benchIndex: idx,
    player: p ?? null,
    isCandidate: targetSlot.area === 'bench' && targetSlot.index === idx,
  }));

  const candidateSyn =
    targetSlot.area === 'starter'
      ? afterChem.slotSynergies[targetSlot.index]
      : undefined;

  const starterOvrBefore = starterAverageOvr(starters);
  const starterOvrAfter = starterAverageOvr(nextStarters);
  const attBefore = round1(beforeRatings.effectiveAtt);
  const attAfter = round1(afterRatings.effectiveAtt);
  const midBefore = round1(beforeRatings.effectiveMid);
  const midAfter = round1(afterRatings.effectiveMid);
  const defBefore = round1(beforeRatings.effectiveDef);
  const defAfter = round1(afterRatings.effectiveDef);

  return {
    targetSlot,
    replacedPlayer,
    beforeChemistry: beforeChem,
    afterChemistry: afterChem,
    linkDiffs,
    previewStarters: nextStarters,
    previewBench: nextBench,
    ovrBefore: beforeRatings.ovr,
    ovrAfter: afterRatings.ovr,
    ovrDelta: afterRatings.ovr - beforeRatings.ovr,
    starterOvrBefore,
    starterOvrAfter,
    starterOvrDelta: round1(starterOvrAfter - starterOvrBefore),
    attBefore,
    attAfter,
    attDelta: round1(attAfter - attBefore),
    midBefore,
    midAfter,
    midDelta: round1(midAfter - midBefore),
    defBefore,
    defAfter,
    defDelta: round1(defAfter - defBefore),
    chemBefore: beforeChem.total,
    chemAfter: afterChem.total,
    chemDelta: afterChem.total - beforeChem.total,
    managerMatchedBefore: beforeRatings.managerMatchedCount ?? 0,
    managerMatchedAfter: afterRatings.managerMatchedCount ?? 0,
    managerMatchedDelta:
      (afterRatings.managerMatchedCount ?? 0) -
      (beforeRatings.managerMatchedCount ?? 0),
    candidateManagerMatch,
    replacedManagerMatch,
    candidateFit,
    candidateSlotBonus: candidateSyn?.totalBonus ?? 0,
    candidateLineCount: candidateSyn?.lineCount ?? 0,
    breakdownDelta: {
      club: afterChem.breakdown.club - beforeChem.breakdown.club,
      homegrown:
        (afterChem.breakdown.homegrown ?? 0) -
        (beforeChem.breakdown.homegrown ?? 0),
      nation: afterChem.breakdown.nation - beforeChem.breakdown.nation,
      style: afterChem.breakdown.tacticStyle - beforeChem.breakdown.tacticStyle,
      elite: (afterChem.breakdown.elite ?? 0) - (beforeChem.breakdown.elite ?? 0),
      totalLines:
        (afterChem.breakdown.totalLines ?? 0) -
        (beforeChem.breakdown.totalLines ?? 0),
    },
    gainedLinks,
    lostLinks,
    sameLeagueNeighborCount,
    startersAfter,
    benchAfter,
  };
}

export interface QuickChemEvalResult {
  chemDelta: number;
  chemAfter: number;
  targetSlotIndex: number;
}

/**
 * High-speed incremental chemistry delta evaluator for scanning 1,500+ explorer rows in <1ms.
 * Produces the EXACT same `chemDelta` as `simulateTransferSquadPreview` for the default starter slot.
 */
export function createQuickChemEvaluator(params: {
  formation: FormationId;
  starters: readonly (Player | null)[];
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null;
  managerOvr?: number;
  staffCoachId?: StaffCoachId | null;
  ffpChemPenalty?: number;
  adaptationMatches?: Record<string, number> | null;
  /** v12.41: the user's club name (no fake same-club lines for signings / academy graduates). */
  userClubName?: string | null;
}): (candidate: Player) => QuickChemEvalResult {
  const {
    formation,
    starters,
    tactic,
    managerTraitId,
    managerOvr = 84,
    staffCoachId = null,
    ffpChemPenalty = 0,
    adaptationMatches = null,
    userClubName = null,
  } = params;

  const formDef = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const starterCopy = starters.slice();
  const baseChem = calculateChemistry(
    formation,
    starterCopy,
    tactic,
    managerTraitId,
    managerOvr,
    { staffCoachId, ffpChemPenalty, adaptationMatches, userClubName },
  );

  const totalLinkCount = Math.max(1, formDef.links.length);
  const staffChemBonus = evaluateStaffCoachEffect(staffCoachId, tactic).chemBonus;

  const baseClub = baseChem.breakdown.club;
  const baseHomegrown = baseChem.breakdown.homegrown ?? 0;
  const baseNation = baseChem.breakdown.nation;
  const baseStyle = baseChem.breakdown.tacticStyle;
  const baseElite = baseChem.breakdown.elite ?? 0;

  // Precompute incident neighbor indices and existing line counts per starter slot
  const slotIncidence: Array<{
    neighbors: number[];
    oldClub: number;
    oldHomegrown: number;
    oldNation: number;
    oldStyle: number;
    oldElite: number;
  }> = formDef.slots.map(() => ({
    neighbors: [],
    oldClub: 0,
    oldHomegrown: 0,
    oldNation: 0,
    oldStyle: 0,
    oldElite: 0,
  }));

  for (let eIdx = 0; eIdx < formDef.links.length; eIdx += 1) {
    const [fromIdx, toIdx] = formDef.links[eIdx];
    const link = baseChem.links[eIdx];
    const homegrownInc = link?.hasHomegrownLink ? 1 : 0;
    const clubInc = !homegrownInc && link?.hasClubLink ? 1 : 0;
    const nationInc = link?.hasNationLink ? 1 : 0;
    const styleInc = link?.hasStyleLink ? 1 : 0;
    const eliteInc = link?.hasEliteLink ? 1 : 0;

    slotIncidence[fromIdx].neighbors.push(toIdx);
    slotIncidence[fromIdx].oldClub += clubInc;
    slotIncidence[fromIdx].oldHomegrown += homegrownInc;
    slotIncidence[fromIdx].oldNation += nationInc;
    slotIncidence[fromIdx].oldStyle += styleInc;
    slotIncidence[fromIdx].oldElite += eliteInc;

    slotIncidence[toIdx].neighbors.push(fromIdx);
    slotIncidence[toIdx].oldClub += clubInc;
    slotIncidence[toIdx].oldHomegrown += homegrownInc;
    slotIncidence[toIdx].oldNation += nationInc;
    slotIncidence[toIdx].oldStyle += styleInc;
    slotIncidence[toIdx].oldElite += eliteInc;
  }

  return (candidate: Player): QuickChemEvalResult => {
    const slotRef = pickDefaultPreviewSlot(candidate, formation, starterCopy);
    const slotIdx = slotRef.index;
    const inc = slotIncidence[slotIdx];
    if (!inc) {
      return {
        chemDelta: 0,
        chemAfter: baseChem.total,
        targetSlotIndex: 0,
      };
    }

    let newClub = baseClub - inc.oldClub;
    let newHomegrown = baseHomegrown - inc.oldHomegrown;
    let newNation = baseNation - inc.oldNation;
    let newStyle = baseStyle - inc.oldStyle;
    let newElite = baseElite - inc.oldElite;

    for (const neighborIdx of inc.neighbors) {
      const neighbor = starterCopy[neighborIdx];
      if (!neighbor) continue;
      const ev = evaluatePairLink(
        candidate,
        neighbor,
        tactic,
        managerTraitId,
        managerOvr,
        { userClubName },
      );
      if (ev.hasHomegrownLink) newHomegrown += 1;
      else if (ev.hasClubLink) newClub += 1;
      if (ev.hasNationLink) newNation += 1;
      if (ev.hasStyleLink) newStyle += 1;
      if (ev.hasEliteLink) newElite += 1;
    }

    const totalActiveLines =
      newClub + newHomegrown + newNation + newStyle + newElite;
    const weightedLines =
      newClub * TEAM_CHEMISTRY_LINE_WEIGHTS.club +
      newHomegrown * TEAM_CHEMISTRY_LINE_WEIGHTS.homegrown +
      newNation * TEAM_CHEMISTRY_LINE_WEIGHTS.nation +
      newStyle * TEAM_CHEMISTRY_LINE_WEIGHTS.style +
      newElite * TEAM_CHEMISTRY_LINE_WEIGHTS.elite;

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
    const chemAfter =
      totalActiveLines === 0 && staffChemBonus === 0 && ffpChemPenalty === 0
        ? 0
        : Math.min(100, Math.max(0, baseTotal + staffChemBonus + ffpChemPenalty));

    return {
      chemDelta: chemAfter - baseChem.total,
      chemAfter,
      targetSlotIndex: slotIdx,
    };
  };
}
