import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AcademyPanel } from '../components/common/AcademyPanel';
import { evaluateManagerPlayerSynergy } from '../data/managerTraits';
import {
  calculateChemistry,
  evaluatePairLink,
  getChemistryLinkDisplayLines,
  HOMEGROWN_MENTOR_MIN_AGE,
  HOMEGROWN_MENTOR_MIN_OVR,
  TEAM_CHEMISTRY_LINE_WEIGHTS,
} from '../engine/chemistryEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  createQuickChemEvaluator,
  simulateTransferSquadPreview,
} from '../engine/marketPreviewEngine';
import {
  ACADEMY_CROWN_MAX_OVR,
  ACADEMY_CROWN_MAX_POTENTIAL,
  ACADEMY_CROWN_MIN_OVR,
  ACADEMY_CROWN_MIN_POTENTIAL,
  ACADEMY_MAX_OPENING_OVR,
  ACADEMY_MIN_OPENING_OVR,
  ACADEMY_STANDARD_MAX_OVR,
  ACADEMY_STANDARD_MAX_POTENTIAL,
  ACADEMY_STANDARD_MIN_OVR,
  ACADEMY_STANDARD_MIN_POTENTIAL,
  collectGlobalBlockedYouthNames,
  evaluateOffseasonAcademyGrowthAndRefill,
  generateOpeningAcademyYouth,
  mergeUsedYouthNames,
  normalizeYouthNameKey,
  resolveYouthPoolKeyFromPlayer,
} from '../engine/youthAcademyEngine';
import { GameProvider } from '../store/GameContext';
import type { Player } from '../types/player';

function makeSeededRng(seedStart: number): () => number {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeTestPlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: [],
    ovr: 82,
    age: 24,
    nationality: '독일',
    nationalityCode: 'DE',
    leagueId: 'bundesliga',
    club: '타 구단 FC',
    att: 78,
    mid: 82,
    def: 76,
    stamina: 82,
    playstyles: ['ball_winner'],
    scoutNote: '테스트 선수',
    isLegend: false,
    ...overrides,
  };
}

describe('v12.7.0 Homegrown Youth Platinum Bond, Opening OVR 75~80, Squad Nationality Linkage & Academy Guide', () => {
  it('1) Strategic gating (blocking boundary cases): Homegrown Bond does NOT trigger for (24yo OVR 88), (30yo OVR 85), or (24yo OVR 82) non-youth mismatched teammates', () => {
    const homegrownYouth = makeTestPlayer({
      id: 'hg-youth-1',
      name: '유스 원석',
      position: 'MF',
      mainPositions: ['CM'],
      ovr: 78,
      age: 18,
      nationality: '잉글랜드',
      nationalityCode: 'GB',
      club: '마이 클럽',
      playstyles: ['box_to_box'],
      isHomegrownYouth: true,
      isYouthAcademy: true,
    });

    // Manager trait 'tiki_taka' matches playmaker_10 / deep_playmaker / ball_playing_cb (NOT box_to_box or poacher/stopper_cb)
    const nonMatchingTrait = 'tiki_taka' as const;
    expect(evaluateManagerPlayerSynergy(homegrownYouth, nonMatchingTrait).isMatch).toBe(false);

    const boundaryBlockedCases: Array<{ label: string; teammate: Player }> = [
      {
        label: '24yo · OVR 88 (OVR >= 86 but age < 29)',
        teammate: makeTestPlayer({
          id: 'mate-24-88',
          name: '젊은 월클',
          ovr: 88,
          age: 24,
          nationality: '프랑스',
          nationalityCode: 'FR',
          club: '파리 생제르맹',
          playstyles: ['poacher'],
          isHomegrownYouth: false,
        }),
      },
      {
        label: '30yo · OVR 85 (age >= 29 but OVR < 86)',
        teammate: makeTestPlayer({
          id: 'mate-30-85',
          name: '베테랑 85',
          ovr: 85,
          age: 30,
          nationality: '스페인',
          nationalityCode: 'ES',
          club: '세비야',
          playstyles: ['stopper_cb'],
          isHomegrownYouth: false,
        }),
      },
      {
        label: '24yo · OVR 82 (neither age >= 29 nor OVR >= 86)',
        teammate: makeTestPlayer({
          id: 'mate-24-82',
          name: '일반 선수',
          ovr: 82,
          age: 24,
          nationality: '독일',
          nationalityCode: 'DE',
          club: 'RB 라이프치히',
          playstyles: ['poacher'],
          isHomegrownYouth: false,
        }),
      },
    ];

    for (const { label, teammate } of boundaryBlockedCases) {
      expect(evaluateManagerPlayerSynergy(teammate, nonMatchingTrait).isMatch).toBe(false);

      const pair = evaluatePairLink(homegrownYouth, teammate, 'balanced', nonMatchingTrait);
      expect(pair.hasHomegrownLink, `${label} must NOT activate homegrown bond`).toBe(false);
      expect(pair.displayLines, `${label} displayLines must NOT include homegrown`).not.toContain('homegrown');

      // Also verify through full calculateChemistry on adjacent 4-3-3 slots (slot 5 CDM <-> slot 6 CM)
      const starters: (Player | null)[] = Array(11).fill(null);
      starters[5] = homegrownYouth;
      starters[6] = teammate;
      const chem = calculateChemistry('4-3-3', starters, 'balanced', nonMatchingTrait);
      const edge = chem.links.find(
        (l) =>
          (l.fromIndex === 5 && l.toIndex === 6) ||
          (l.fromIndex === 6 && l.toIndex === 5),
      );
      expect(edge, `${label} edge must exist`).toBeDefined();
      expect(edge!.hasHomegrownLink, `${label} edge must NOT trigger homegrown`).toBe(false);
      expect(chem.breakdown.homegrown ?? 0, `${label} breakdown.homegrown must be 0`).toBe(0);
    }

    // Confirm normal synergies (nationality + complementary playstyle) still work normally even when homegrown bond is blocked
    const youngSameNationStyleMate = makeTestPlayer({
      id: 'mate-24-82-eng-style',
      name: '잉글랜드 딥플메',
      ovr: 82,
      age: 24,
      nationality: '잉글랜드',
      nationalityCode: 'GB',
      club: '첼시',
      playstyles: ['deep_playmaker'], // complementary with box_to_box
      isHomegrownYouth: false,
    });
    const normalPair = evaluatePairLink(
      homegrownYouth,
      youngSameNationStyleMate,
      'balanced',
      null,
    );
    expect(normalPair.hasHomegrownLink).toBe(false);
    expect(normalPair.hasNationLink).toBe(true);
    expect(normalPair.hasStyleLink).toBe(true);
    expect(normalPair.score).toBe(2);
  });

  it('2) All 3 Homegrown Bond activation conditions (Academy Peers with zero Club-line duplication, Manager Philosophy Sync, Strict Veteran Mentor 29+ & OVR 86+) work across chemistryEngine and marketPreviewEngine', () => {
    const clubName = 'FC 플래티넘';
    const youthA = makeTestPlayer({
      id: 'hg-a',
      name: '성골 A',
      ovr: 79,
      age: 18,
      nationality: '스페인',
      nationalityCode: 'ES',
      club: clubName,
      playstyles: ['deep_playmaker'],
      isHomegrownYouth: true,
      isYouthAcademy: true,
    });

    // Condition ①: Academy Peers (both isHomegrownYouth === true, same clubName) -> Platinum ONLY, zero green Club duplication!
    const youthB = makeTestPlayer({
      id: 'hg-b',
      name: '성골 B',
      ovr: 76,
      age: 17,
      nationality: '스페인',
      nationalityCode: 'ES',
      club: clubName,
      playstyles: ['box_to_box'], // complementary with deep_playmaker
      isHomegrownYouth: true,
      isYouthAcademy: true,
    });

    const peerStarters: (Player | null)[] = Array(11).fill(null);
    peerStarters[5] = youthA;
    peerStarters[6] = youthB;
    const peerChem = calculateChemistry('4-3-3', peerStarters, 'balanced', null);
    const peerEdge = peerChem.links.find(
      (l) =>
        (l.fromIndex === 5 && l.toIndex === 6) ||
        (l.fromIndex === 6 && l.toIndex === 5),
    )!;
    expect(peerEdge.hasHomegrownLink).toBe(true);
    expect(peerEdge.homegrownReason).toBe('academy_peer');
    expect(peerEdge.hasClubLink).toBe(false); // ZERO green club duplication!
    expect(peerChem.breakdown.club).toBe(0);
    expect(peerChem.breakdown.homegrown).toBe(1);
    expect(peerEdge.hasNationLink).toBe(true);
    expect(peerEdge.hasStyleLink).toBe(true);
    // Homegrown (1) + Nation (1) + Style (1) = 3 lines total (NOT 4!)
    expect(peerEdge.score).toBe(3);
    expect(getChemistryLinkDisplayLines(peerEdge)).toEqual(['homegrown', 'nation', 'style']);
    expect(TEAM_CHEMISTRY_LINE_WEIGHTS.homegrown).toBe(TEAM_CHEMISTRY_LINE_WEIGHTS.club);
    expect(peerChem.slotSynergies[5]?.playerReasons?.join(' ')).toContain('성골 1');

    // Condition ②: Shared Manager Philosophy (both match active manager trait ★)
    // tiki_taka matches deep_playmaker & playmaker_10
    const mgrMate = makeTestPlayer({
      id: 'mgr-mate',
      name: '티키타카 동료',
      ovr: 82,
      age: 24, // below 29 & below 86 so ONLY condition ② can trigger
      nationality: '독일',
      nationalityCode: 'DE',
      club: '바이에른 뮌헨',
      playstyles: ['playmaker_10'],
      isHomegrownYouth: false,
    });
    expect(evaluateManagerPlayerSynergy(youthA, 'tiki_taka').isMatch).toBe(true);
    expect(evaluateManagerPlayerSynergy(mgrMate, 'tiki_taka').isMatch).toBe(true);

    const mgrPair = evaluatePairLink(youthA, mgrMate, 'possession', 'tiki_taka');
    expect(mgrPair.hasHomegrownLink).toBe(true);
    expect(mgrPair.homegrownReason).toBe('manager_philosophy');
    expect(mgrPair.hasClubLink).toBe(false);
    expect(mgrPair.displayLines).toContain('homegrown');

    // Without matching manager trait, same pair does NOT activate homegrown bond
    const mgrPairWithoutTrait = evaluatePairLink(youthA, mgrMate, 'possession', null);
    expect(mgrPairWithoutTrait.hasHomegrownLink).toBe(false);

    // Condition ③: Strict Veteran Mentor (exact boundary: age === 29 AND OVR === 86)
    const exactBoundaryMentor = makeTestPlayer({
      id: 'mentor-29-86',
      name: '월클 베테랑 멘토',
      ovr: HOMEGROWN_MENTOR_MIN_OVR, // 86
      age: HOMEGROWN_MENTOR_MIN_AGE, // 29
      nationality: '이탈리아',
      nationalityCode: 'IT',
      club: '인테르 밀란',
      playstyles: ['stopper_cb'], // non-matching with tiki_taka, non-complementary with deep_playmaker
      isHomegrownYouth: false,
    });
    const mentorPair = evaluatePairLink(youthA, exactBoundaryMentor, 'balanced', null);
    expect(mentorPair.hasHomegrownLink).toBe(true);
    expect(mentorPair.homegrownReason).toBe('veteran_mentor');
    expect(mentorPair.hasClubLink).toBe(false);
    expect(mentorPair.score).toBe(1);
    expect(mentorPair.displayLines).toEqual(['homegrown']);

    // Verify marketPreviewEngine (simulateTransferSquadPreview & createQuickChemEvaluator) stays 100% consistent
    const baseStarters: (Player | null)[] = Array(11).fill(null);
    baseStarters[5] = youthA;
    baseStarters[6] = makeTestPlayer({
      id: 'placeholder-cm',
      name: '일반 미드',
      ovr: 80,
      age: 23,
      nationality: '노르웨이',
      nationalityCode: 'NO',
      club: '타 클럽',
      playstyles: ['stopper_cb'],
    });
    const preview = simulateTransferSquadPreview({
      candidate: exactBoundaryMentor,
      formation: '4-3-3',
      starters: baseStarters,
      bench: Array(5).fill(null),
      tactic: 'balanced',
      managerTraitId: null,
      replaceSlot: { area: 'starter', index: 6 },
    });
    expect(preview.breakdownDelta.homegrown).toBe(1);
    expect(preview.gainedLinks.some((g) => g.lineType === 'homegrown')).toBe(true);
    expect(
      preview.linkDiffs.some((d) => d.addedLines.includes('homegrown')),
    ).toBe(true);

    const quickEval = createQuickChemEvaluator({
      formation: '4-3-3',
      starters: baseStarters,
      tactic: 'balanced',
      managerTraitId: null,
    });
    const quickMentor = makeTestPlayer({
      ...exactBoundaryMentor,
      position: 'MF',
      mainPositions: ['CM'],
    });
    const previewDefault = simulateTransferSquadPreview({
      candidate: quickMentor,
      formation: '4-3-3',
      starters: baseStarters,
      bench: Array(5).fill(null),
      tactic: 'balanced',
      managerTraitId: null,
    });
    expect(quickEval(quickMentor).chemAfter).toBe(previewDefault.chemAfter);
    expect(quickEval(quickMentor).chemDelta).toBe(previewDefault.chemDelta);
  });

  it('3) Opening OVR 75~80 (at least 1 crown 78~80), squad nationality linkage (1~2 of 3), zero usedYouthNames duplicates, and AcademyPanel ? Guide render smoke test', () => {
    const rng = makeSeededRng(20261204);

    // Construct a realistic Spanish/Brazilian majority userSquad (e.g., 6 Spain, 4 Brazil, 2 Korea, 4 France)
    const spanishSquad = ACTIVE_PLAYERS.filter((p) => p.nationality === '스페인').slice(0, 6);
    const brazilSquad = ACTIVE_PLAYERS.filter((p) => p.nationality === '브라질').slice(0, 4);
    const frenchSquad = ACTIVE_PLAYERS.filter((p) => p.nationality === '프랑스').slice(0, 4);
    const koreanSquad = ACTIVE_PLAYERS.filter((p) => p.nationality === '한국').slice(0, 2);
    const userSquad: Player[] = [
      ...spanishSquad,
      ...brazilSquad,
      ...frenchSquad,
      ...koreanSquad,
    ];
    const squadNatPoolKeys = new Set(
      userSquad
        .map((p) => resolveYouthPoolKeyFromPlayer(p))
        .filter((k): k is string => Boolean(k)),
    );
    expect(squadNatPoolKeys.size).toBeGreaterThanOrEqual(3);

    let usedYouthNames: string[] = [];
    const allGenerated: Player[] = [];
    let totalSquadMatched = 0;

    // Generate 15 full classes (45 prospects) across all 5 leagues
    for (let cycle = 0; cycle < 15; cycle += 1) {
      const blocked = collectGlobalBlockedYouthNames({
        usedYouthNames,
        starters: userSquad.slice(0, 11),
        bench: userSquad.slice(11),
        academyYouth: allGenerated,
      });
      const batch = generateOpeningAcademyYouth({
        leagueId: 'epl', // Deliberately EPL while squad is Spain/Brazil/France/Korea to prove squad linkage!
        userClubName: 'FC 마드리드',
        seasonNumber: cycle + 1,
        managerTraitId: 'tiki_taka',
        userSquad,
        existingNames: blocked,
        usedYouthNames,
        rng,
      });

      expect(batch.length).toBe(3);

      // Every prospect MUST be OVR 75~80 with clean integer stats
      for (const y of batch) {
        expect(y.ovr).toBeGreaterThanOrEqual(ACADEMY_MIN_OPENING_OVR);
        expect(y.ovr).toBeLessThanOrEqual(ACADEMY_MAX_OPENING_OVR);
        expect(Number.isInteger(y.ovr)).toBe(true);
        expect(Number.isInteger(y.att)).toBe(true);
        expect(Number.isInteger(y.mid)).toBe(true);
        expect(Number.isInteger(y.def)).toBe(true);
        expect(Number.isInteger(y.stamina)).toBe(true);
        expect(y.potentialCap ?? 0).toBeGreaterThanOrEqual(ACADEMY_STANDARD_MIN_POTENTIAL);
        expect(y.potentialCap ?? 0).toBeLessThanOrEqual(ACADEMY_CROWN_MAX_POTENTIAL);
      }

      // At least 1 crown jewel (OVR 78~80, pot 88~92) guaranteed in every 3-man class
      const crownCandidates = batch.filter(
        (y) =>
          y.ovr >= ACADEMY_CROWN_MIN_OVR &&
          y.ovr <= ACADEMY_CROWN_MAX_OVR &&
          (y.potentialCap ?? 0) >= ACADEMY_CROWN_MIN_POTENTIAL &&
          (y.potentialCap ?? 0) <= ACADEMY_CROWN_MAX_POTENTIAL,
      );
      expect(crownCandidates.length).toBeGreaterThanOrEqual(1);

      // Standard prospects stay within 75~78 & 85~90
      const standardOnes = batch.filter(
        (y) =>
          y.ovr >= ACADEMY_STANDARD_MIN_OVR &&
          y.ovr <= ACADEMY_STANDARD_MAX_OVR &&
          (y.potentialCap ?? 0) >= ACADEMY_STANDARD_MIN_POTENTIAL &&
          (y.potentialCap ?? 0) <= ACADEMY_STANDARD_MAX_POTENTIAL,
      );
      expect(standardOnes.length + crownCandidates.length).toBeGreaterThanOrEqual(3);

      // At least 1 of 3 MUST match a nationality already present in userSquad
      const squadMatchedInBatch = batch.filter((y) => {
        const k = resolveYouthPoolKeyFromPlayer(y);
        return Boolean(k && squadNatPoolKeys.has(k));
      });
      expect(squadMatchedInBatch.length).toBeGreaterThanOrEqual(1);
      totalSquadMatched += squadMatchedInBatch.length;

      allGenerated.push(...batch);
      usedYouthNames = mergeUsedYouthNames(
        usedYouthNames,
        batch.map((y) => y.name),
      );
    }

    // Average squad-linked prospects per 3-man class should be in the 1~2 range
    expect(totalSquadMatched / 15).toBeGreaterThanOrEqual(1.2);

    // Offseason refill also respects OVR 75~80 & squad nationality linkage & zero duplicate names
    const offseasonRefill = evaluateOffseasonAcademyGrowthAndRefill({
      academyYouth: [],
      leagueId: 'epl',
      userClubName: 'FC 마드리드',
      targetSeasonNumber: 2,
      managerTraitId: 'tiki_taka',
      userSquad,
      usedYouthNames,
      rng,
    });
    expect(offseasonRefill.newRecruits.length).toBe(3);
    expect(
      offseasonRefill.newRecruits.some(
        (y) => y.ovr >= ACADEMY_CROWN_MIN_OVR && y.ovr <= ACADEMY_CROWN_MAX_OVR,
      ),
    ).toBe(true);
    expect(
      offseasonRefill.newRecruits.some((y) => {
        const k = resolveYouthPoolKeyFromPlayer(y);
        return Boolean(k && squadNatPoolKeys.has(k));
      }),
    ).toBe(true);
    allGenerated.push(...offseasonRefill.newRecruits);

    // Strict zero-duplicate name check across all 48 generated prospects
    const uniqueNameKeys = new Set(
      allGenerated.map((y) => normalizeYouthNameKey(y.name)),
    );
    expect(uniqueNameKeys.size).toBe(allGenerated.length);

    // AcademyPanel render smoke check (confirms '? 유스 가이드' tab & scout board render cleanly)
    const markup = renderToStaticMarkup(
      createElement(
        GameProvider,
        null,
        createElement(AcademyPanel, {
          clubName: 'FC 마드리드',
          academyYouth: offseasonRefill.newRecruits,
          starters: userSquad.slice(0, 11),
          bench: userSquad.slice(11),
          onCallUpYouth: () => {},
        }),
      ),
    );
    expect(markup).toContain('? 유스 가이드');
    expect(markup).toContain('성골 유대(백금선)');
  });
});
