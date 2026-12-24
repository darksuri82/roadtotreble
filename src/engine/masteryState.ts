import { MASTERY_BY_ID, masteryForOutfit } from '../data/masteryCodex';
import type { ManagerOutfitId } from '../types/game';
import type { LeagueId, TacticId } from '../types/league';
import type {
  CabinetThemeId,
  MasteryCupFacts,
  MasteryEquipped,
  MasteryFacts,
  MasteryId,
  MasteryMowId,
  MasteryStorageState,
  RelicId,
} from '../types/mastery';

/**
 * v14.0 the stored side of the mastery codex. It lives in the legacy record and, because a tab still
 * running an older version rewrites that record without it, in a small copy of its own. The two are
 * always merged upwards, so neither a cut record nor a deleted run can take an unlock back.
 */
export const MASTERY_BACKUP_KEY = 'rtt_mastery_backup_v1';

const LEAGUE_IDS: readonly LeagueId[] = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'];
const TACTIC_IDS: readonly TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];
export const MASTERY_MOW_IDS: readonly MasteryMowId[] = ['checker_fine', 'chevron_royal', 'rings_arena'];
export const CABINET_THEME_IDS: readonly CabinetThemeId[] = [
  'mahogany',
  'obsidian_marble',
  'royal_navy_brass',
  'champions_gold_gallery',
];
export const RELIC_IDS: readonly RelicId[] = [
  'mixed_cup_trophy',
  'golden_whistle',
  'tactics_plaque',
  'unbeaten_laurel',
  'first_boots',
  'story_book',
];

/** finished tournament runs remembered so that one is never counted twice */
const RUN_ID_CAP = 60;
const LIST_CAP = 80;

export function createEmptyCupFacts(): MasteryCupFacts {
  return {
    titles: 0,
    weeklyTitleWeeks: [],
    titleThemes: [],
    finalDrama: false,
    legendsBeaten: [],
    sharedFinished: 0,
    recordedRunIds: [],
  };
}

export function createEmptyMasteryFacts(): MasteryFacts {
  return {
    leagues: [],
    smallClubTitle: false,
    smallClubBestTrophies: 0,
    dynasties: 0,
    bestTitleStreak: 0,
    titleTactics: [],
    unbeatenTitle: false,
    academyAwakened: [],
    awakenedTotal: 0,
    sponsorRunId: null,
    sponsorMetIds: [],
    bestSponsorGoals: 0,
    storyStars: 0,
    achievements: 0,
    legendsBeaten: [],
    cup: createEmptyCupFacts(),
  };
}

export function createEmptyMasteryState(): MasteryStorageState {
  return {
    version: 1,
    facts: createEmptyMasteryFacts(),
    unlockedAt: {},
    equipped: { mow: null, cabinet: 'mahogany', hiddenRelics: [] },
    backfilled: false,
  };
}

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(100_000, Math.floor(v)) : 0;
const texts = (v: unknown, cap = LIST_CAP): string[] =>
  Array.isArray(v)
    ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 80))).slice(0, cap)
    : [];
const only = <T extends string>(v: unknown, allowed: readonly T[]): T[] =>
  texts(v).filter((x): x is T => (allowed as readonly string[]).includes(x));

function sanitizeEquipped(raw: unknown): MasteryEquipped {
  const e = asRecord(raw);
  return {
    mow: (MASTERY_MOW_IDS as readonly unknown[]).includes(e.mow) ? (e.mow as MasteryMowId) : null,
    cabinet: (CABINET_THEME_IDS as readonly unknown[]).includes(e.cabinet) ? (e.cabinet as CabinetThemeId) : 'mahogany',
    hiddenRelics: only(e.hiddenRelics, RELIC_IDS),
  };
}

/** Anything read back from the device, however damaged, becomes a usable state. */
export function sanitizeMasteryState(raw: unknown): MasteryStorageState {
  const root = asRecord(raw);
  if (root.version !== 1) return createEmptyMasteryState();
  const f = asRecord(root.facts);
  const c = asRecord(f.cup);
  const unlockedAt: Partial<Record<MasteryId, string>> = {};
  for (const [id, at] of Object.entries(asRecord(root.unlockedAt))) {
    if (Object.hasOwn(MASTERY_BY_ID, id) && typeof at === 'string' && Number.isFinite(Date.parse(at))) {
      unlockedAt[id as MasteryId] = at;
    }
  }
  return {
    version: 1,
    facts: {
      leagues: only(f.leagues, LEAGUE_IDS),
      smallClubTitle: f.smallClubTitle === true,
      smallClubBestTrophies: Math.min(3, count(f.smallClubBestTrophies)),
      dynasties: count(f.dynasties),
      bestTitleStreak: Math.min(3, count(f.bestTitleStreak)),
      titleTactics: only(f.titleTactics, TACTIC_IDS),
      unbeatenTitle: f.unbeatenTitle === true,
      academyAwakened: texts(f.academyAwakened),
      awakenedTotal: count(f.awakenedTotal),
      sponsorRunId: typeof f.sponsorRunId === 'string' && f.sponsorRunId ? f.sponsorRunId : null,
      sponsorMetIds: texts(f.sponsorMetIds),
      bestSponsorGoals: count(f.bestSponsorGoals),
      storyStars: count(f.storyStars),
      achievements: count(f.achievements),
      legendsBeaten: texts(f.legendsBeaten),
      cup: {
        titles: count(c.titles),
        weeklyTitleWeeks: texts(c.weeklyTitleWeeks),
        titleThemes: texts(c.titleThemes),
        finalDrama: c.finalDrama === true,
        legendsBeaten: texts(c.legendsBeaten),
        sharedFinished: count(c.sharedFinished),
        recordedRunIds: texts(c.recordedRunIds, RUN_ID_CAP),
      },
    },
    unlockedAt,
    equipped: sanitizeEquipped(root.equipped),
    backfilled: root.backfilled === true,
  };
}

const union = <T extends string>(a: readonly T[], b: readonly T[], cap = LIST_CAP): T[] =>
  Array.from(new Set([...a, ...b])).slice(0, cap);

/** Upwards only: lists are joined, numbers keep the larger one. */
export function mergeMasteryFacts(a: MasteryFacts, b: MasteryFacts): MasteryFacts {
  // the sponsor list belongs to one career: a different run id starts a new list, the best count stays
  const sameRun = a.sponsorRunId === b.sponsorRunId || !b.sponsorRunId;
  const sponsorRunId = b.sponsorRunId ?? a.sponsorRunId;
  const sponsorMetIds = sameRun ? union(a.sponsorMetIds, b.sponsorMetIds) : [...b.sponsorMetIds];
  return {
    leagues: union(a.leagues, b.leagues),
    smallClubTitle: a.smallClubTitle || b.smallClubTitle,
    smallClubBestTrophies: Math.max(a.smallClubBestTrophies, b.smallClubBestTrophies),
    dynasties: Math.max(a.dynasties, b.dynasties),
    bestTitleStreak: Math.max(a.bestTitleStreak, b.bestTitleStreak),
    titleTactics: union(a.titleTactics, b.titleTactics),
    unbeatenTitle: a.unbeatenTitle || b.unbeatenTitle,
    academyAwakened: union(a.academyAwakened, b.academyAwakened),
    awakenedTotal: Math.max(a.awakenedTotal, b.awakenedTotal),
    sponsorRunId,
    sponsorMetIds,
    bestSponsorGoals: Math.max(a.bestSponsorGoals, b.bestSponsorGoals, sponsorMetIds.length),
    storyStars: Math.max(a.storyStars, b.storyStars),
    achievements: Math.max(a.achievements, b.achievements),
    legendsBeaten: union(a.legendsBeaten, b.legendsBeaten),
    cup: {
      titles: Math.max(a.cup.titles, b.cup.titles),
      weeklyTitleWeeks: union(a.cup.weeklyTitleWeeks, b.cup.weeklyTitleWeeks),
      titleThemes: union(a.cup.titleThemes, b.cup.titleThemes),
      finalDrama: a.cup.finalDrama || b.cup.finalDrama,
      legendsBeaten: union(a.cup.legendsBeaten, b.cup.legendsBeaten),
      sharedFinished: Math.max(a.cup.sharedFinished, b.cup.sharedFinished),
      // newest first, so the cap drops the oldest run
      recordedRunIds: union(b.cup.recordedRunIds, a.cup.recordedRunIds, RUN_ID_CAP),
    },
  };
}

/** The record in the legacy store wins for the looks in use; facts and unlock dates are joined. */
export function mergeMasteryStates(
  main: MasteryStorageState | null,
  backup: MasteryStorageState | null,
): MasteryStorageState {
  if (!main) return backup ?? createEmptyMasteryState();
  if (!backup) return main;
  const unlockedAt = { ...backup.unlockedAt };
  for (const [id, at] of Object.entries(main.unlockedAt) as [MasteryId, string][]) {
    const other = unlockedAt[id];
    unlockedAt[id] = other && other < at ? other : at;
  }
  return {
    version: 1,
    facts: mergeMasteryFacts(backup.facts, main.facts),
    unlockedAt,
    equipped: main.equipped,
    backfilled: main.backfilled || backup.backfilled,
  };
}

export function readMasteryBackup(): MasteryStorageState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MASTERY_BACKUP_KEY);
    return raw ? sanitizeMasteryState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** `false` when the device refused the write. */
export function writeMasteryBackup(state: MasteryStorageState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(MASTERY_BACKUP_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** What loadLegacyState hands out: the stored field joined with the copy (either may be missing). */
export function restoreMasteryState(field: unknown): MasteryStorageState {
  return mergeMasteryStates(field ? sanitizeMasteryState(field) : null, readMasteryBackup());
}

const OUTFIT_BEFORE_REWARD_KEY = 'rtt_outfit_before_reward_v1';

/** Notes the ordinary outfit a reward outfit goes on over, so that the codex can bring it back. */
export function rememberOutfitBeforeReward(before: ManagerOutfitId, next: ManagerOutfitId): void {
  if (typeof window === 'undefined' || masteryForOutfit(before) || !masteryForOutfit(next)) return;
  try {
    window.localStorage.setItem(OUTFIT_BEFORE_REWARD_KEY, before);
  } catch {
    // the default outfit comes back instead
  }
}

export function readOutfitBeforeReward(): ManagerOutfitId | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const outfit = window.localStorage.getItem(OUTFIT_BEFORE_REWARD_KEY);
    return outfit && !masteryForOutfit(outfit) ? (outfit as ManagerOutfitId) : undefined;
  } catch {
    return undefined;
  }
}
