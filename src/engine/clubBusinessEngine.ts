import type {
  ClubBusinessEvent,
  ClubBusinessState,
  ClubSaleTalk,
  ClubTier,
  FriendlyLineup,
  NegotiationStance,
  ScoutRegion,
  SponsorCounterOffer,
  SponsorDeal,
  SponsorDealKind,
  SponsorGoal,
  SponsorGoalKind,
  SponsorLever,
  SponsorOffer,
  SponsorPersonality,
  SponsorTerms,
} from '../types/clubBusiness';
import type { SeasonState } from '../types/game';
import type { Player } from '../types/player';
import { josa } from '../utils/josa';
import { computePlayerDraftCostM } from './budgetEngine';
import { CLUB_TIER_PROFILES, reputationMoneyFactor } from './clubTierEngine';
import { USER_CLUB_ID } from './matchEngine';

/**
 * v12.89.0 Club business: money a manager has to go out and earn.
 *
 * The season is cut into four stretches. Each stretch hands out a couple of actions; a sponsor meeting,
 * a friendly, a youth scouting trip and shopping a youth player around each cost one. Every number that
 * depends on luck comes from a seed kept in the save, so reloading repeats the same answer.
 */
export const BUSINESS_STRETCHES = 4;
export const BUSINESS_ACTIONS_PER_STRETCH = 2;
/** one unused action may be kept for the next stretch */
export const BUSINESS_ACTIONS_MAX = 3;
export const SPONSOR_MIN_MATCHES = 4;
const EVENT_LOG_LIMIT = 40;
const EVENT_CARRY_LIMIT = 20;

// ── Seeded randomness ───────────────────────────────────────────────────────

export function createBusinessRng(seedKey: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    h ^= seedKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roundMoney(v: number): number {
  return Math.max(0, Math.round(v));
}

// ── State ───────────────────────────────────────────────────────────────────

export function createClubBusinessState(params: {
  tier: ClubTier;
  seasonNumber: number;
  reputation?: number;
  debtM?: number;
  /** v12.91 messages follow the club into the new season, newest first */
  events?: readonly ClubBusinessEvent[];
}): ClubBusinessState {
  const carried = (params.events ?? []).slice(0, EVENT_CARRY_LIMIT);
  return {
    seasonNumber: params.seasonNumber,
    actionsLeft: BUSINESS_ACTIONS_PER_STRETCH,
    lastStretch: 0,
    reputation: Math.round(
      clamp(params.reputation ?? CLUB_TIER_PROFILES[params.tier].startingReputation, 0, 100),
    ),
    rollCursor: 0,
    offers: [],
    offersRound: null,
    activeDeal: null,
    pastDeals: [],
    friendliesPlayed: 0,
    scoutProspects: [],
    youthOffers: [],
    talks: {},
    ledger: { sponsorM: 0, friendlyM: 0, youthSaleM: 0, penaltyM: 0, scoutingM: 0 },
    events: carried,
    unreadCount: countUnread(carried),
    debtM: Math.max(0, Math.round(params.debtM ?? 0)),
  };
}

export function appendBusinessEvent(
  biz: ClubBusinessState,
  event: Omit<ClubBusinessEvent, 'id' | 'seasonNumber'>,
): ClubBusinessState {
  const id = `biz-s${biz.seasonNumber}-${biz.events.length > 0 ? eventSerial(biz.events[0].id) + 1 : 1}`;
  const events = [{ ...event, id, seasonNumber: biz.seasonNumber, unread: true }, ...biz.events].slice(
    0,
    EVENT_LOG_LIMIT,
  );
  return { ...biz, events, unreadCount: countUnread(events) };
}

function countUnread(events: readonly ClubBusinessEvent[]): number {
  return events.filter((e) => e.unread === true).length;
}

/** Marks the given messages (all of them without a list) as read. */
export function markBusinessEventsRead(biz: ClubBusinessState, ids?: readonly string[]): ClubBusinessState {
  const wanted = ids ? new Set(ids) : null;
  if (biz.unreadCount === 0 || (wanted && !biz.events.some((e) => e.unread && wanted.has(e.id)))) return biz;
  const events = biz.events.map((e) =>
    e.unread && (!wanted || wanted.has(e.id)) ? { ...e, unread: undefined } : e,
  );
  return { ...biz, events, unreadCount: wanted ? countUnread(events) : 0 };
}

/** Saves from v12.89–12.90 only counted unread messages: the newest ones are the unread ones. */
export function restoreUnreadFlags(biz: ClubBusinessState): ClubBusinessState {
  if (!(biz.unreadCount > 0) || biz.events.some((e) => e.unread === true)) return biz;
  const events = biz.events.map((e, i) => (i < biz.unreadCount ? { ...e, unread: true } : e));
  return { ...biz, events, unreadCount: countUnread(events) };
}

function eventSerial(id: string): number {
  const n = Number(id.slice(id.lastIndexOf('-') + 1));
  return Number.isFinite(n) ? n : 0;
}

export function getBusinessStretch(round: number, totalRounds: number): number {
  const len = Math.max(1, totalRounds) / BUSINESS_STRETCHES;
  return clamp(Math.floor(Math.max(0, round) / len), 0, BUSINESS_STRETCHES - 1);
}

/** Last league round before the next batch of actions, or null in the final stretch. */
export function getNextActionRound(round: number, totalRounds: number): number | null {
  const stretch = getBusinessStretch(round, totalRounds);
  if (stretch >= BUSINESS_STRETCHES - 1) return null;
  return Math.ceil(((stretch + 1) * totalRounds) / BUSINESS_STRETCHES);
}

export function refreshBusinessActions(
  biz: ClubBusinessState,
  round: number,
  totalRounds: number,
): ClubBusinessState {
  if (round >= totalRounds) return biz;
  const stretch = getBusinessStretch(round, totalRounds);
  if (stretch <= biz.lastStretch) return biz;
  return {
    ...biz,
    lastStretch: stretch,
    actionsLeft: Math.min(BUSINESS_ACTIONS_MAX, biz.actionsLeft + BUSINESS_ACTIONS_PER_STRETCH),
  };
}

// ── What the club can expect from its next matches ──────────────────────────

export interface ClubFormEstimate {
  pointsPerMatch: number;
  goalsPerMatch: number;
  cleanSheetRate: number;
  rank: number;
  played: number;
}

/** Squad strength early on, real results as the season goes. Not adjusted for who comes next. */
export function estimateClubForm(season: SeasonState): ClubFormEstimate {
  const strength = (c: { att: number; mid: number; def: number }) => (c.att + c.mid + c.def) / 3;
  const user = season.clubs.find((c) => c.id === USER_CLUB_ID || c.isUser);
  const others = season.clubs.filter((c) => c !== user);
  const avg = others.length > 0 ? others.reduce((s, c) => s + strength(c), 0) / others.length : 78;
  const gap = (user ? strength(user) : avg) - avg;
  const priorPpm = clamp(1.36 + gap * 0.09, 0.7, 2.3);
  const priorGoals = clamp(1.35 + gap * 0.06, 0.7, 2.4);
  const priorCs = clamp(0.26 + gap * 0.02, 0.08, 0.5);

  let points = 0;
  let goals = 0;
  let cleanSheets = 0;
  let played = 0;
  for (const m of season.userMatchHistory ?? []) {
    if ((m.competition ?? 'league') !== 'league') continue;
    const home = m.homeTeamId === USER_CLUB_ID;
    const us = home ? m.homeGoals : m.awayGoals;
    const them = home ? m.awayGoals : m.homeGoals;
    played += 1;
    points += us > them ? 3 : us === them ? 1 : 0;
    goals += us;
    if (them === 0) cleanSheets += 1;
  }
  const w = 8;
  const blend = (sum: number, prior: number) => (sum + prior * w) / (played + w);
  const rankIdx = season.standings.findIndex((r) => r.teamId === USER_CLUB_ID);
  return {
    pointsPerMatch: blend(points, priorPpm),
    goalsPerMatch: blend(goals, priorGoals),
    cleanSheetRate: blend(cleanSheets, priorCs),
    rank: rankIdx >= 0 ? rankIdx + 1 : 10,
    played,
  };
}

/** P(X ≥ target) for a roughly normal total. */
function chanceAtLeast(target: number, mean: number, sd: number): number {
  const z = (target - 0.5 - mean) / Math.max(0.3, sd);
  return clamp(1 / (1 + Math.exp(1.7 * z)), 0.03, 0.97);
}

export function estimateGoalChance(goal: SponsorGoal, matches: number, form: ClubFormEstimate): number {
  switch (goal.kind) {
    case 'points':
      return chanceAtLeast(goal.target, form.pointsPerMatch * matches, 1.28 * Math.sqrt(matches));
    case 'wins': {
      const p = clamp(form.pointsPerMatch * 0.36 - 0.05, 0.08, 0.85);
      return chanceAtLeast(goal.target, p * matches, Math.sqrt(matches * p * (1 - p)));
    }
    case 'goals':
      return chanceAtLeast(goal.target, form.goalsPerMatch * matches, Math.sqrt(form.goalsPerMatch * matches * 1.1));
    case 'clean_sheets': {
      const p = clamp(form.cleanSheetRate, 0.05, 0.7);
      return chanceAtLeast(goal.target, p * matches, Math.sqrt(matches * p * (1 - p)));
    }
    case 'rank':
      return clamp(0.5 + (goal.target - form.rank) * 0.16, 0.08, 0.9);
  }
}

const GOAL_EASIER_IS_HIGHER: Record<SponsorGoalKind, boolean> = {
  points: false,
  wins: false,
  goals: false,
  clean_sheets: false,
  rank: true,
};

/** One step easier (+1) or harder (−1). Null when the goal cannot move that way any more. */
export function shiftSponsorGoal(
  goal: SponsorGoal,
  easierSteps: number,
  matches: number,
  leagueSize: number,
): SponsorGoal | null {
  const target = goal.target + (GOAL_EASIER_IS_HIGHER[goal.kind] ? easierSteps : -easierSteps);
  const max =
    goal.kind === 'points' ? matches * 3
    : goal.kind === 'wins' || goal.kind === 'clean_sheets' ? matches
    : goal.kind === 'goals' ? matches * 5
    : leagueSize - 1;
  if (target < 1 || target > max) return null;
  return { ...goal, target };
}

export function describeSponsorGoal(goal: SponsorGoal, matches: number): string {
  switch (goal.kind) {
    case 'points':
      return `리그 ${matches}경기 승점 ${goal.target}점 이상`;
    case 'wins':
      return `리그 ${matches}경기 ${goal.target}승 이상`;
    case 'goals':
      return `리그 ${matches}경기 ${goal.target}골 이상`;
    case 'clean_sheets':
      return `리그 ${matches}경기 무실점 ${goal.target}회 이상`;
    case 'rank':
      return `${matches}경기 뒤 리그 ${goal.target}위 이내`;
  }
}

// ── Sponsors ────────────────────────────────────────────────────────────────

interface SponsorBrand {
  id: string;
  name: string;
  field: string;
}

/** Made-up companies only: no real brand is linked to the user's club. */
const SPONSOR_BRANDS: readonly SponsorBrand[] = [
  { id: 'norda-air', name: '노르다 항공', field: '항공' },
  { id: 'corso-mobility', name: '코르소 모빌리티', field: '자동차' },
  { id: 'bellari-coffee', name: '벨라리 커피', field: '식음료' },
  { id: 'altmann-bank', name: '알트만 은행', field: '금융' },
  { id: 'vega-telecom', name: '베가 텔레콤', field: '통신' },
  { id: 'loma-sports', name: '로마르 스포츠', field: '스포츠용품' },
  { id: 'hafen-logis', name: '하펜 물류', field: '물류' },
  { id: 'solenne-energy', name: '솔렌 에너지', field: '에너지' },
  { id: 'petit-moulin', name: '프티 물랭 제과', field: '제과' },
  { id: 'granit-build', name: '그라니트 건설', field: '건설' },
  { id: 'luma-games', name: '루마 게임즈', field: '게임' },
  { id: 'veld-brewing', name: '벨트 음료', field: '음료' },
  { id: 'astor-watch', name: '아스토르 워치', field: '시계' },
  { id: 'marea-travel', name: '마레아 여행사', field: '여행' },
];

interface PersonalityProfile {
  label: string;
  hint: string;
  scale: number;
  patience: number;
  chance: Record<SponsorLever, number>;
}

export const SPONSOR_PERSONALITIES: Record<SponsorPersonality, PersonalityProfile> = {
  publicity: {
    label: '화제성 중시',
    hint: '보너스는 후하지만 목표는 잘 깎아주지 않습니다',
    scale: 1,
    patience: 2,
    chance: { advance_up: 0.38, bonus_up: 0.74, penalty_down: 0.45, goal_down: 0.3 },
  },
  stability: {
    label: '안정 지향',
    hint: '선급금은 잘 올려주고 보너스에는 인색합니다',
    scale: 0.96,
    patience: 2,
    chance: { advance_up: 0.72, bonus_up: 0.34, penalty_down: 0.52, goal_down: 0.42 },
  },
  local: {
    label: '지역 밀착',
    hint: '금액은 작아도 목표와 위약금을 잘 봐줍니다',
    scale: 0.88,
    patience: 3,
    chance: { advance_up: 0.42, bonus_up: 0.42, penalty_down: 0.78, goal_down: 0.66 },
  },
  corporate: {
    label: '대기업',
    hint: '금액이 크지만 한 번 거절하면 협상이 끝납니다',
    scale: 1.2,
    patience: 1,
    chance: { advance_up: 0.5, bonus_up: 0.5, penalty_down: 0.38, goal_down: 0.3 },
  },
};

export const SPONSOR_KIND_LABELS: Record<SponsorDealKind, string> = {
  advance: '선급금형',
  balanced: '절충형',
  performance: '성과형',
};

export const SPONSOR_LEVER_LABELS: Record<SponsorLever, string> = {
  advance_up: '선급금 올리기',
  bonus_up: '보너스 올리기',
  penalty_down: '위약금 줄이기',
  goal_down: '목표 낮추기',
};

export const SPONSOR_COST_LABELS: Record<SponsorCounterOffer['cost'], string> = {
  penalty_up: '위약금 인상',
  goal_up: '목표 상향',
  bonus_down: '보너스 삭감',
  advance_down: '선급금 삭감',
};

const ALL_PERSONALITIES = Object.keys(SPONSOR_PERSONALITIES) as SponsorPersonality[];

function pickGoal(params: {
  difficulty: 'fair' | 'stretch';
  matches: number;
  form: ClubFormEstimate;
  leagueSize: number;
  exclude: SponsorGoalKind | null;
  rng: () => number;
}): SponsorGoal {
  const { difficulty, matches, form, leagueSize, exclude, rng } = params;
  const kinds: SponsorGoalKind[] = ['points', 'wins', 'goals', 'clean_sheets'];
  if (form.played >= 6 && form.rank >= 3) kinds.push('rank');
  const open = kinds.filter((k) => k !== exclude);
  const kind = open[Math.floor(rng() * open.length)] ?? 'points';
  const wanted = difficulty === 'stretch' ? 0.36 + rng() * 0.08 : 0.56 + rng() * 0.08;
  // walk from the easiest target to the one whose chance is closest to what the sponsor wants
  let best: SponsorGoal = { kind, target: kind === 'rank' ? leagueSize - 1 : 1 };
  let bestGap = Infinity;
  let cur: SponsorGoal | null = best;
  while (cur) {
    const gap = Math.abs(estimateGoalChance(cur, matches, form) - wanted);
    if (gap < bestGap) {
      best = cur;
      bestGap = gap;
    }
    cur = shiftSponsorGoal(cur, -1, matches, leagueSize);
  }
  return best;
}

function buildTerms(params: {
  kind: SponsorDealKind;
  size: number;
  goal: SponsorGoal | null;
  chance: number;
}): SponsorTerms {
  const { kind, size, goal, chance } = params;
  if (kind === 'advance' || !goal) {
    return { advanceM: Math.max(1, roundMoney(size)), bonusM: 0, penaltyM: 0, goal: null };
  }
  if (kind === 'balanced') {
    return {
      advanceM: Math.max(1, roundMoney(size * 0.45)),
      bonusM: Math.max(1, roundMoney(size * clamp(0.68 / chance, 0.75, 1.7))),
      penaltyM: Math.max(1, roundMoney(size * 0.35)),
      goal,
    };
  }
  return {
    advanceM: 0,
    bonusM: Math.max(2, roundMoney(size * clamp(1.25 / chance, 1.6, 3.8))),
    penaltyM: Math.max(1, roundMoney(size * 0.8)),
    goal,
  };
}

export function createSponsorOffers(params: {
  biz: ClubBusinessState;
  season: SeasonState;
  tier: ClubTier;
  rng: () => number;
}): SponsorOffer[] {
  const { biz, season, tier, rng } = params;
  const form = estimateClubForm(season);
  const remaining = season.totalRounds - season.currentRound;
  if (remaining < SPONSOR_MIN_MATCHES) return [];
  const leagueSize = season.standings.length || season.clubs.length;
  const recent = new Set(biz.pastDeals.slice(0, 3).map((d) => d.sponsorId));
  const brands = SPONSOR_BRANDS.filter((b) => !recent.has(b.id));
  const personalities = [...ALL_PERSONALITIES];
  const kinds: SponsorDealKind[] = ['advance', 'balanced', 'performance'];
  let usedGoal: SponsorGoalKind | null = null;

  return kinds.map((kind) => {
    const brand = brands.splice(Math.floor(rng() * brands.length), 1)[0];
    const personality = personalities.splice(Math.floor(rng() * personalities.length), 1)[0];
    const profile = SPONSOR_PERSONALITIES[personality];
    const matches = Math.min(remaining, 5 + Math.floor(rng() * 3));
    const size =
      CLUB_TIER_PROFILES[tier].dealScaleM *
      reputationMoneyFactor(biz.reputation) *
      profile.scale *
      (matches / 6) *
      (0.92 + rng() * 0.16);
    const goal =
      kind === 'advance'
        ? null
        : pickGoal({
            difficulty: kind === 'performance' ? 'stretch' : 'fair',
            matches,
            form,
            leagueSize,
            exclude: usedGoal,
            rng,
          });
    if (goal) usedGoal = goal.kind;
    const chance = goal ? estimateGoalChance(goal, matches, form) : 1;
    return {
      id: `offer-s${biz.seasonNumber}-r${season.currentRound}-${brand.id}`,
      sponsorId: brand.id,
      sponsorName: brand.name,
      sponsorField: brand.field,
      personality,
      kind,
      matches,
      terms: buildTerms({ kind, size, goal, chance }),
      patience: profile.patience,
      maxPatience: profile.patience,
      concessions: 0,
      counter: null,
    };
  });
}

/** Levers that change something for this offer. */
export function getSponsorLevers(offer: SponsorOffer, leagueSize = 20): SponsorLever[] {
  if (offer.withdrawn) return [];
  const levers: SponsorLever[] = [];
  if (offer.terms.advanceM > 0) levers.push('advance_up');
  if (offer.terms.bonusM > 0) levers.push('bonus_up');
  if (offer.terms.penaltyM > 1) levers.push('penalty_down');
  if (offer.terms.goal && shiftSponsorGoal(offer.terms.goal, 1, offer.matches, leagueSize)) {
    levers.push('goal_down');
  }
  return levers;
}

export function getSponsorLeverChancePct(
  offer: SponsorOffer,
  lever: SponsorLever,
  reputation: number,
): number {
  const base = SPONSOR_PERSONALITIES[offer.personality].chance[lever];
  const p = base - offer.concessions * 0.16 + (reputation - 50) * 0.002;
  return Math.round(clamp(p, 0.05, 0.92) * 100);
}

function applyLever(terms: SponsorTerms, lever: SponsorLever, matches: number, leagueSize: number): SponsorTerms {
  switch (lever) {
    case 'advance_up':
      return { ...terms, advanceM: terms.advanceM + Math.max(1, Math.round(terms.advanceM * 0.18)) };
    case 'bonus_up':
      return { ...terms, bonusM: terms.bonusM + Math.max(1, Math.round(terms.bonusM * 0.18)) };
    case 'penalty_down':
      return { ...terms, penaltyM: Math.max(1, Math.round(terms.penaltyM * 0.6)) };
    case 'goal_down': {
      const goal = terms.goal ? shiftSponsorGoal(terms.goal, 1, matches, leagueSize) : null;
      return goal ? { ...terms, goal } : terms;
    }
  }
}

function applyCost(
  terms: SponsorTerms,
  cost: SponsorCounterOffer['cost'],
  matches: number,
  leagueSize: number,
): SponsorTerms {
  switch (cost) {
    case 'penalty_up':
      return { ...terms, penaltyM: terms.penaltyM + Math.max(1, Math.round(terms.penaltyM * 0.4)) };
    case 'goal_up': {
      const goal = terms.goal ? shiftSponsorGoal(terms.goal, -1, matches, leagueSize) : null;
      return goal ? { ...terms, goal } : terms;
    }
    case 'bonus_down':
      return { ...terms, bonusM: Math.max(1, Math.round(terms.bonusM * 0.86)) };
    case 'advance_down':
      return { ...terms, advanceM: Math.max(1, Math.round(terms.advanceM * 0.86)) };
  }
}

/** Terms the club would sign if the counter-offer on the table were taken. */
export function previewSponsorCounter(offer: SponsorOffer, leagueSize = 20): SponsorTerms | null {
  if (!offer.counter) return null;
  return applyCost(
    applyLever(offer.terms, offer.counter.lever, offer.matches, leagueSize),
    offer.counter.cost,
    offer.matches,
    leagueSize,
  );
}

function pickCounterCost(
  offer: SponsorOffer,
  lever: SponsorLever,
  leagueSize: number,
  rng: () => number,
): SponsorCounterOffer['cost'] | null {
  const t = offer.terms;
  const costs: SponsorCounterOffer['cost'][] = [];
  if (t.goal && lever !== 'penalty_down') costs.push('penalty_up');
  if (t.goal && lever !== 'goal_down' && shiftSponsorGoal(t.goal, -1, offer.matches, leagueSize)) {
    costs.push('goal_up');
  }
  if (t.bonusM > 2 && lever !== 'bonus_up') costs.push('bonus_down');
  if (t.advanceM > 2 && t.goal && lever !== 'advance_up') costs.push('advance_down');
  return costs.length > 0 ? costs[Math.floor(rng() * costs.length)] : null;
}

/** One ask at the table: agreed, refused with a trade-off, refused flat, or the sponsor leaves. */
export function pushSponsorLever(params: {
  offer: SponsorOffer;
  lever: SponsorLever;
  reputation: number;
  leagueSize: number;
  rng: () => number;
}): SponsorOffer {
  const { offer, lever, reputation, leagueSize, rng } = params;
  if (offer.withdrawn || !getSponsorLevers(offer, leagueSize).includes(lever)) return offer;
  const agreed = rng() * 100 < getSponsorLeverChancePct(offer, lever, reputation);
  if (agreed) {
    return {
      ...offer,
      terms: applyLever(offer.terms, lever, offer.matches, leagueSize),
      concessions: offer.concessions + 1,
      counter: null,
      lastReply: `${SPONSOR_LEVER_LABELS[lever]} 요구를 받아들였습니다.`,
    };
  }
  const patience = offer.patience - 1;
  if (patience <= 0) {
    return {
      ...offer,
      patience: 0,
      counter: null,
      withdrawn: true,
      lastReply: `${josa(offer.sponsorName, '이/가')} 자리에서 일어났습니다.`,
    };
  }
  const cost = rng() < 0.7 ? pickCounterCost(offer, lever, leagueSize, rng) : null;
  return {
    ...offer,
    patience,
    counter: cost ? { lever, cost } : null,
    lastReply: cost
      ? `그 조건이라면 ${josa(SPONSOR_COST_LABELS[cost], '이/가')} 따라야 한다고 합니다.`
      : `${SPONSOR_LEVER_LABELS[lever]} 요구를 거절했습니다.`,
  };
}

export function answerSponsorCounter(
  offer: SponsorOffer,
  accept: boolean,
  leagueSize: number,
): SponsorOffer {
  if (!offer.counter) return offer;
  if (!accept) return { ...offer, counter: null, lastReply: '역제안을 거절했습니다.' };
  const terms = previewSponsorCounter(offer, leagueSize) ?? offer.terms;
  return {
    ...offer,
    terms,
    concessions: offer.concessions + 1,
    counter: null,
    lastReply: '역제안대로 조건을 바꿨습니다.',
  };
}

export function createDealFromOffer(offer: SponsorOffer, currentRound: number, totalRounds: number): SponsorDeal {
  return {
    id: offer.id.replace(/^offer-/, 'deal-'),
    sponsorId: offer.sponsorId,
    sponsorName: offer.sponsorName,
    kind: offer.kind,
    terms: offer.terms,
    startRound: currentRound,
    endRound: Math.min(totalRounds, currentRound + offer.matches),
    status: 'active',
  };
}

export interface SponsorProgress {
  value: number;
  target: number;
  playedMatches: number;
  totalMatches: number;
  /** the goal is already safe and cannot be lost any more */
  secured: boolean;
}

export function computeSponsorProgress(
  deal: SponsorDeal,
  season: Pick<SeasonState, 'userMatchHistory' | 'standings' | 'currentRound'>,
): SponsorProgress {
  const totalMatches = deal.endRound - deal.startRound;
  const goal = deal.terms.goal;
  let points = 0;
  let wins = 0;
  let goals = 0;
  let cleanSheets = 0;
  let playedMatches = 0;
  for (const m of season.userMatchHistory ?? []) {
    if ((m.competition ?? 'league') !== 'league') continue;
    if (m.round <= deal.startRound || m.round > deal.endRound) continue;
    const home = m.homeTeamId === USER_CLUB_ID;
    const us = home ? m.homeGoals : m.awayGoals;
    const them = home ? m.awayGoals : m.homeGoals;
    playedMatches += 1;
    if (us > them) wins += 1;
    points += us > them ? 3 : us === them ? 1 : 0;
    goals += us;
    if (them === 0) cleanSheets += 1;
  }
  const played = Math.max(playedMatches, clamp(season.currentRound - deal.startRound, 0, totalMatches));
  if (!goal) return { value: 0, target: 0, playedMatches: played, totalMatches, secured: false };
  if (goal.kind === 'rank') {
    const idx = season.standings.findIndex((r) => r.teamId === USER_CLUB_ID);
    return {
      value: idx >= 0 ? idx + 1 : season.standings.length,
      target: goal.target,
      playedMatches: played,
      totalMatches,
      secured: false,
    };
  }
  const value =
    goal.kind === 'points' ? points : goal.kind === 'wins' ? wins : goal.kind === 'goals' ? goals : cleanSheets;
  return { value, target: goal.target, playedMatches: played, totalMatches, secured: value >= goal.target };
}

/** A near miss owes a small part of the penalty, a collapse owes all of it. */
export function computeSponsorPenaltyM(terms: SponsorTerms, value: number): number {
  const goal = terms.goal;
  if (!goal || terms.penaltyM <= 0) return 0;
  const shortfall =
    goal.kind === 'rank'
      ? (value - goal.target) / 4
      : (goal.target - value) / Math.max(1, goal.target * 0.6);
  return Math.max(1, Math.round(terms.penaltyM * clamp(shortfall, 0.2, 1)));
}

export interface SponsorSettlement {
  deal: SponsorDeal;
  cashDeltaM: number;
  reputationDelta: number;
}

/** Null while the deal is still running. */
export function settleSponsorDeal(
  deal: SponsorDeal,
  season: Pick<SeasonState, 'userMatchHistory' | 'standings' | 'currentRound'>,
): SponsorSettlement | null {
  if (deal.status !== 'active') return null;
  const progress = computeSponsorProgress(deal, season);
  const ended = season.currentRound >= deal.endRound;
  const goal = deal.terms.goal;
  if (!goal) {
    return ended ? { deal: { ...deal, status: 'completed', settledCashM: 0 }, cashDeltaM: 0, reputationDelta: 1 } : null;
  }
  if (progress.secured || (ended && goal.kind === 'rank' && progress.value <= goal.target)) {
    return {
      deal: { ...deal, status: 'met', settledCashM: deal.terms.bonusM, finalValue: progress.value },
      cashDeltaM: deal.terms.bonusM,
      reputationDelta: deal.kind === 'performance' ? 6 : 4,
    };
  }
  if (!ended) return null;
  const penalty = computeSponsorPenaltyM(deal.terms, progress.value);
  return {
    deal: { ...deal, status: 'missed', settledCashM: -penalty, finalValue: progress.value },
    cashDeltaM: -penalty,
    reputationDelta: deal.kind === 'performance' ? -6 : -4,
  };
}

// ── Friendly / commercial days ──────────────────────────────────────────────

export interface FriendlyPlan {
  id: FriendlyLineup;
  label: string;
  detail: string;
  cashShare: number;
}

export const FRIENDLY_FATIGUE_MATCHES = 2;
export const FRIENDLY_FATIGUE_OVR = -2;
/** each further friendly in the same season pays this much of the one before */
export const FRIENDLY_REPEAT_RATE = 0.8;

export const FRIENDLY_PLANS: readonly FriendlyPlan[] = [
  {
    id: 'first_team',
    label: '주전 총출동',
    detail: `선발 11명 피로 (${FRIENDLY_FATIGUE_MATCHES}경기 동안 OVR ${FRIENDLY_FATIGUE_OVR})`,
    cashShare: 1,
  },
  {
    id: 'rotation',
    label: '반반 섞어 출전',
    detail: `선발 5명 피로 (${FRIENDLY_FATIGUE_MATCHES}경기 동안 OVR ${FRIENDLY_FATIGUE_OVR})`,
    cashShare: 0.6,
  },
  {
    id: 'reserves',
    label: '벤치 위주 출전',
    detail: '피로 없음 · 벤치 선수 사기 +1',
    cashShare: 0.32,
  },
];

export function computeFriendlyCashM(biz: ClubBusinessState, tier: ClubTier, lineup: FriendlyLineup): number {
  const plan = FRIENDLY_PLANS.find((p) => p.id === lineup) ?? FRIENDLY_PLANS[2];
  const base = CLUB_TIER_PROFILES[tier].dealScaleM * 0.85 * reputationMoneyFactor(biz.reputation);
  return Math.max(1, Math.round(base * plan.cashShare * FRIENDLY_REPEAT_RATE ** biz.friendliesPlayed));
}

// ── Youth scouting and sales ────────────────────────────────────────────────

export interface ScoutRegionPlan {
  id: ScoutRegion;
  label: string;
  detail: string;
  tripCostM: number;
  poolKeys: readonly string[];
  /** chance of a standard / promising / crown prospect */
  odds: readonly [number, number, number];
}

export const SCOUT_REGIONS: readonly ScoutRegionPlan[] = [
  { id: 'home', label: '국내', detail: '여비가 싸고 무난한 원석', tripCostM: 1, poolKeys: [], odds: [0.62, 0.33, 0.05] },
  {
    id: 'europe',
    label: '유럽',
    detail: '고르게 좋은 후보',
    tripCostM: 2,
    poolKeys: ['portugal', 'netherlands', 'belgium', 'croatia', 'denmark', 'norway', 'sweden'],
    odds: [0.45, 0.45, 0.1],
  },
  {
    id: 'south_america',
    label: '남미',
    detail: '대박과 쪽박이 갈리는 시장',
    tripCostM: 3,
    poolKeys: ['brazil', 'argentina', 'uruguay', 'colombia'],
    odds: [0.52, 0.28, 0.2],
  },
  {
    id: 'asia',
    label: '아시아',
    detail: '저평가된 원석 · 계약금이 쌈',
    tripCostM: 2,
    poolKeys: ['korea', 'japan'],
    odds: [0.55, 0.36, 0.09],
  },
];

/** The fee follows what scouts can see today, never the hidden ceiling. */
export function computeProspectFeeM(player: Player, region: ScoutRegion): number {
  const base = 2 + Math.max(0, player.ovr - 73) * 0.9;
  return Math.max(1, Math.round(base * (region === 'asia' ? 0.6 : 1)));
}

/** What other clubs pay for a homegrown youth player: today's level plus the room he still has. */
export function computeYouthSaleValueM(player: Player): number {
  const room = Math.max(0, (player.potentialCap ?? player.ovr) - player.ovr);
  const today = computePlayerDraftCostM({ ovr: player.ovr, isLegend: false });
  const hype = player.academyBreakthroughTag ? 3 : 0;
  return Math.max(2, Math.round((today + room * 1.2) * 0.55 + hype));
}

// ── Price talks (player sales, contract renewals) ───────────────────────────

const STANCE_PATIENCE: Record<NegotiationStance, number> = { warm: 3, firm: 2, tough: 1 };

/** % the other side can move at most; the exact ceiling is rolled once per talk. */
const STANCE_ROOM: Record<ClubSaleTalk['kind'], Record<NegotiationStance, readonly [number, number]>> = {
  sale: { warm: [5, 24], firm: [0, 17], tough: [0, 10] },
  youth_sale: { warm: [6, 28], firm: [0, 20], tough: [0, 12] },
  renewal: { warm: [5, 22], firm: [0, 15], tough: [0, 9] },
};

export const STANCE_LABELS: Record<NegotiationStance, string> = {
  warm: '여유 있음',
  firm: '깐깐함',
  tough: '완강함',
};

/** An agent who ran out of patience closes at this surcharge. */
export const RENEWAL_BREAKDOWN_SURCHARGE_PCT = 8;
export const TALK_ASK_STEPS: readonly number[] = [4, 8, 14];

export function createSaleTalk(params: {
  id: string;
  kind: ClubSaleTalk['kind'];
  playerId: string;
  stance: NegotiationStance;
  basePriceM: number;
}): ClubSaleTalk {
  const patience = STANCE_PATIENCE[params.stance];
  return {
    ...params,
    priceM: params.basePriceM,
    patience,
    maxPatience: patience,
    agreedPct: 0,
    refusedPct: null,
    counterPct: null,
  };
}

function talkPrice(talk: ClubSaleTalk, pct: number): number {
  const sign = talk.kind === 'renewal' ? -1 : 1;
  return Math.max(1, Math.round(talk.basePriceM * (1 + (sign * pct) / 100)));
}

/** Chance that asking for `totalPct` (measured from the first price) goes through. */
export function getTalkChancePct(talk: ClubSaleTalk, totalPct: number): number {
  const [lo, hi] = STANCE_ROOM[talk.kind][talk.stance];
  const known = Math.max(lo, talk.agreedPct, talk.counterPct ?? 0);
  const ceiling = Math.min(hi, talk.refusedPct ?? hi);
  if (totalPct <= known) return 95;
  if (totalPct >= ceiling) return 0;
  return Math.round(clamp((ceiling - totalPct) / Math.max(1, ceiling - known), 0, 0.95) * 100);
}

/** Totals the user can ask for next. */
export function getTalkAskOptions(talk: ClubSaleTalk): { totalPct: number; priceM: number; chancePct: number }[] {
  if (talk.closed) return [];
  return TALK_ASK_STEPS.map((step) => {
    const totalPct = talk.agreedPct + step;
    return { totalPct, priceM: talkPrice(talk, totalPct), chancePct: getTalkChancePct(talk, totalPct) };
  }).filter(
    (o, i, all) =>
      o.priceM !== talk.priceM &&
      (talk.refusedPct === null || o.totalPct < talk.refusedPct) &&
      // small fees round to the same price: keep the easier ask only
      all.findIndex((x) => x.priceM === o.priceM) === i,
  );
}

function talkCeilingPct(talk: ClubSaleTalk, seedKey: string): number {
  const [lo, hi] = STANCE_ROOM[talk.kind][talk.stance];
  return lo + createBusinessRng(`${seedKey}|ceiling|${talk.id}`)() * (hi - lo);
}

export function askTalkPrice(talk: ClubSaleTalk, totalPct: number, seedKey: string): ClubSaleTalk {
  if (talk.closed || totalPct <= talk.agreedPct) return talk;
  const ceiling = talkCeilingPct(talk, seedKey);
  if (totalPct <= ceiling) {
    return {
      ...talk,
      agreedPct: totalPct,
      priceM: talkPrice(talk, totalPct),
      counterPct: null,
      lastReply: '좋습니다. 그 금액으로 합시다.',
    };
  }
  const patience = talk.patience - 1;
  const refusedPct = Math.min(totalPct, talk.refusedPct ?? totalPct);
  if (patience <= 0) {
    return talk.kind === 'renewal'
      ? {
          ...talk,
          patience: 0,
          refusedPct,
          counterPct: null,
          agreedPct: 0,
          priceM: Math.round(talk.basePriceM * (1 + RENEWAL_BREAKDOWN_SURCHARGE_PCT / 100)),
          closed: 'final',
          lastReply: '더는 못 깎습니다. 이 금액이 마지막입니다.',
        }
      : { ...talk, patience: 0, refusedPct, counterPct: null, closed: 'walked', lastReply: '없던 일로 하겠습니다.' };
  }
  // they name a figure somewhere below their real limit, so the counter is a hint and not the answer
  const reveal = 0.45 + createBusinessRng(`${seedKey}|counter|${talk.id}|${patience}`)() * 0.4;
  const middle = Math.floor(talk.agreedPct + (ceiling - talk.agreedPct) * reveal);
  const counterPct = middle > talk.agreedPct && talkPrice(talk, middle) !== talk.priceM ? middle : null;
  return {
    ...talk,
    patience,
    refusedPct,
    counterPct,
    lastReply: counterPct !== null ? `€${talkPrice(talk, counterPct)}M까지는 맞춰보겠습니다.` : '그 금액은 어렵습니다.',
  };
}

export function acceptTalkCounter(talk: ClubSaleTalk): ClubSaleTalk {
  if (talk.closed || talk.counterPct === null) return talk;
  return {
    ...talk,
    agreedPct: talk.counterPct,
    priceM: talkPrice(talk, talk.counterPct),
    counterPct: null,
    lastReply: '좋습니다. 그 금액으로 합시다.',
  };
}

/** Buyers in a hurry bend more; a club in mid-table has no reason to. */
export function resolveBuyerStance(params: { demandTag?: string; seedKey: string }): NegotiationStance {
  const roll = createBusinessRng(`stance|${params.seedKey}`)();
  const hurry = /우승|강등|잔류/.test(params.demandTag ?? '') ? 0.22 : 0;
  return roll < 0.28 + hurry ? 'warm' : roll < 0.74 + hurry * 0.6 ? 'firm' : 'tough';
}

export function resolveAgentStance(reasonType: string | undefined, seedKey: string): NegotiationStance {
  const roll = createBusinessRng(`agent|${seedKey}`)();
  const lean =
    reasonType === 'core_ace' || reasonType === 'classic_special' ? 0.24 : reasonType === 'veteran_last_deal' ? -0.24 : 0;
  const v = roll + lean;
  return v < 0.34 ? 'warm' : v < 0.78 ? 'firm' : 'tough';
}

/** Price the talks have reached for an offer, and whether the other side has left the table. */
export function applyTalkToOffer(
  biz: ClubBusinessState | null | undefined,
  talkId: string,
  priceM: number,
): { priceM: number; walked: boolean } {
  const talk = biz?.talks[talkId];
  if (!talk) return { priceM, walked: false };
  return { priceM: talk.priceM, walked: talk.closed === 'walked' };
}

/** One talk per player, club and window: closing and reopening an offer never resets the haggling. */
export function getSaleTalkId(playerId: string, clubId: string, window: 'winter' | 'summer'): string {
  return `sale-${window}-${playerId}-${clubId}`;
}

// ── Totals for summaries ────────────────────────────────────────────────────

export function sumBusinessLedgerM(biz: ClubBusinessState | null | undefined): number {
  if (!biz) return 0;
  const l = biz.ledger;
  return l.sponsorM + l.friendlyM + l.youthSaleM - l.penaltyM - l.scoutingM;
}
