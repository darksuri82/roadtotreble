import { describe, expect, it } from 'vitest';
import schemaSql from '../../supabase/schema.sql?raw';
import { TIER_RANKING_NOTICE } from '../engine/clubTierEngine';
import {
  buildDynastySubmissionPayload,
  submitGlobalDynastyRanking,
  validateDailyRankingEligibility,
} from '../services/globalRankingService';
import type { ClubTier } from '../types/clubBusiness';
import type { DynastyHallOfFameEntry } from '../types/dynasty';
import type { HallOfFameEntry } from '../types/legacy';

const NOW = new Date('2026-12-22T05:00:00Z');

function hofEntry(clubTier?: ClubTier): HallOfFameEntry {
  return {
    id: 'hof-tier',
    completedAt: '2026-12-22T04:30:00Z',
    ruleEra: 'v9.0',
    draftLeaguePool: ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'],
    fullFiveLeaguePool: true,
    ...(clubTier ? { clubTier } : {}),
    starters: [],
    bench: [],
  } as unknown as HallOfFameEntry;
}

function dynastyEntry(clubTier?: ClubTier): DynastyHallOfFameEntry {
  return {
    id: 'dyn-tier',
    dynastyRunId: 'dyn-tier',
    ruleEra: 'v11.0',
    completedAt: '2026-12-22T04:30:00Z',
    fullFiveLeaguePool: true,
    ...(clubTier ? { clubTier } : {}),
    userClub: { name: '테스트 구단' },
    seasonSnapshots: [{}, {}, {}],
    dynastyScore: { totalScore: 10000, grade: 'A' },
    finalStarters: [],
    finalBench: [],
    dynastyBestXi: [],
  } as unknown as DynastyHallOfFameEntry;
}

describe('v12.89 global rankings take small-club careers only', () => {
  it.each(['mid', 'big', undefined] as const)('blocks a %s season record with the notice', (tier) => {
    const res = validateDailyRankingEligibility(hofEntry(tier), NOW);
    expect(res).toEqual({ eligible: false, code: 'club_tier', reason: TIER_RANKING_NOTICE });
  });

  it('lets a small-club season through to the other checks', () => {
    const yesterday = { ...hofEntry('small'), completedAt: '2026-12-20T04:30:00Z' };
    expect(validateDailyRankingEligibility(yesterday, NOW).code).toBe('past_date');
    const partialPool = { ...hofEntry('small'), fullFiveLeaguePool: false };
    expect(validateDailyRankingEligibility(partialPool, NOW).code).toBe('partial_pool');
  });

  it.each(['mid', 'big', undefined] as const)('blocks a %s dynasty before any request is made', async (tier) => {
    const res = await submitGlobalDynastyRanking(dynastyEntry(tier));
    expect(res.ok).toBe(false);
    expect(res.error).toBe(TIER_RANKING_NOTICE);
  });

  it('sends the tier inside the squad snapshot, where the server reads it', () => {
    expect(buildDynastySubmissionPayload(dynastyEntry('small')).final_squad_snapshot.clubTier).toBe('small');
    expect('clubTier' in buildDynastySubmissionPayload(dynastyEntry()).final_squad_snapshot).toBe(false);
  });

  it('keeps the same rule in both submit functions of the schema and deletes no old rows for it', () => {
    expect(schemaSql).toContain("coalesce(p_entry->'squad_snapshot'->>'clubTier', '') <> 'small'");
    expect(schemaSql).toContain("coalesce(p_entry->'final_squad_snapshot'->>'clubTier', '') <> 'small'");
    expect(schemaSql).not.toMatch(/delete from[^;]*clubTier/i);
  });
});
