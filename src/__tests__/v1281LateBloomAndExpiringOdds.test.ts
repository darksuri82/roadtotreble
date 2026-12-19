import { describe, expect, it } from 'vitest';
import offseasonWizardSrc from '../components/dynasty/OffseasonWizard.tsx?raw';
import saleModalSrc from '../components/dynasty/OffseasonPlayerSaleModal.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  evaluatePlayerOffseasonEvolution,
  PREMONITION_RETIRE_RELIEF,
  PREMONITION_VETERAN_STEP_UP_ODDS,
  rollPremonitionVeteranStepUp,
} from '../engine/dynastyAgingEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import {
  estimateOffseasonListingValuation,
  EXPIRING_BIG_CLUB_DISCOUNT_RANGE_PCT,
  EXPIRING_BIG_CLUB_SPLASH_CHANCE,
  EXPIRING_LISTING_DISCOUNT_RANGE_PCT,
  EXPIRING_LISTING_IGNORE_CHANCE,
  generateBigClubCashBids,
  generateOffseasonListingCashOffers,
} from '../engine/offseasonEngine';
import { computeResaleValuationM } from '../engine/transferEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { PlayerSeasonStats } from '../types/league';
import type { Player } from '../types/player';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A winger-type MF: not a long-lived profile (no CB/CDM/GK, no deep playmaker · poacher · complete forward · no.10) */
const winger = (): Player => {
  const p = ACTIVE_PLAYERS.find(
    (x) =>
      !x.isLegend &&
      x.position === 'FW' &&
      x.ovr >= 82 &&
      x.ovr <= 86 &&
      !x.playstyles.some((s) => ['deep_playmaker', 'poacher', 'complete_forward', 'playmaker_10'].includes(s)),
  );
  if (!p) throw new Error('no winger');
  return p;
};

const statsOf = (p: Player, rating: number, apps = 30): PlayerSeasonStats => ({
  playerId: p.id,
  playerName: p.name,
  teamId: 'user-club',
  teamName: 'U',
  teamShortName: 'U',
  teamPrimaryColor: '#000',
  teamSecondaryColor: '#fff',
  isUserTeam: true,
  position: p.position,
  mainPositions: p.mainPositions,
  ovr: p.ovr,
  appearances: apps,
  starts: apps,
  subAppearances: 0,
  minutesPlayed: apps * 85,
  goals: 4,
  assists: 3,
  xgSum: 4,
  cleanSheets: 0,
  momCount: 2,
  ratingSum: rating * apps,
  avgRating: rating,
  positionCounts: {},
  isLegend: false,
});

function offseasonState(): GameState {
  let s = createInitialState();
  s = gameReducer(s, { type: 'START_DRAFT' });
  s = gameReducer(s, { type: 'AUTO_COMPLETE_DRAFT' });
  s = gameReducer(s, { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } });
  return gameReducer(s, { type: 'ENTER_DYNASTY_OFFSEASON' });
}

const N = 600;

function tally(run: (seed: number) => ReturnType<typeof evaluatePlayerOffseasonEvolution>) {
  const t = { up: 0, hold: 0, down: 0, retired: 0, premonition: 0, bloom: 0, flagged: 0 };
  for (let seed = 1; seed <= N; seed += 1) {
    const r = run(seed);
    if (!r.updatedPlayer) {
      t.retired += 1;
      continue;
    }
    if (r.change.ovrDelta > 0) t.up += 1;
    else if (r.change.ovrDelta === 0) t.hold += 1;
    else t.down += 1;
    if (r.change.fromPremonition) t.premonition += 1;
    if (r.change.lateBloom) t.bloom += 1;
    if (r.updatedPlayer.isRetiringThisSeason) t.flagged += 1;
  }
  return t;
}

describe('v12.81 a veteran\'s ⚡꿈틀 is a roll, and form can bring a late bloom', () => {
  it('1) the veteran ⚡ odds: +2 / +1 / hold, the rest ages normally', () => {
    expect(PREMONITION_VETERAN_STEP_UP_ODDS.map((o) => [o.maxNewAge, o.plusTwo, o.plusOne, o.hold])).toEqual([
      [31, 0.15, 0.6, 0.25],
      [34, 0, 0.3, 0.45],
      [99, 0, 0.12, 0.43],
    ]);
    const rng = mulberry32(11);
    const count = { 2: 0, 1: 0, 0: 0, aging: 0 };
    const M = 20000;
    for (let i = 0; i < M; i += 1) {
      const r = rollPremonitionVeteranStepUp(33, rng);
      if (r === null) count.aging += 1;
      else count[r] += 1;
    }
    expect(count[2]).toBe(0);
    expect(count[1] / M).toBeGreaterThan(0.28);
    expect(count[1] / M).toBeLessThan(0.32);
    expect(count[0] / M).toBeGreaterThan(0.43);
    expect(count[0] / M).toBeLessThan(0.47);
    expect(count.aging / M).toBeGreaterThan(0.23);
    expect(count.aging / M).toBeLessThan(0.27);
  });

  it('2) ⚡ at 30 (new age): always rewarded — mostly +1, sometimes +2, otherwise a hold', () => {
    const p = winger();
    const t = tally((seed) =>
      evaluatePlayerOffseasonEvolution({
        player: { ...p, age: 29 },
        clubId: 'user-club',
        clubName: 'U',
        seasonStats: statsOf(p, 6.9),
        hadPremonitionUnawakened: true,
        rng: mulberry32(seed),
      }),
    );
    expect(t.retired).toBe(0);
    expect(t.premonition).toBe(N);
    expect(t.down).toBe(0);
    expect(t.up / N).toBeGreaterThan(0.7); // +1 60% · +2 15%
    expect(t.up / N).toBeLessThan(0.8);
  });

  it('3) ⚡ at 33: a late bloom about 30%, a hold about 45% — never a sure decline', () => {
    const p = winger();
    const t = tally((seed) =>
      evaluatePlayerOffseasonEvolution({
        player: { ...p, age: 32 },
        clubId: 'user-club',
        clubName: 'U',
        seasonStats: statsOf(p, 6.9),
        hadPremonitionUnawakened: true,
        rng: mulberry32(seed),
      }),
    );
    expect(t.up / N).toBeGreaterThan(0.25);
    expect(t.up / N).toBeLessThan(0.35);
    expect(t.bloom).toBe(t.up);
    expect(t.hold / N).toBeGreaterThan(0.4);
    expect(t.down / N).toBeGreaterThan(0.18);
    expect(t.down / N).toBeLessThan(0.32);
  });

  it('4) ⚡ halves the retirement roll for an old pro', () => {
    expect(PREMONITION_RETIRE_RELIEF).toBe(0.5);
    const p = winger();
    const retireRate = (premonition: boolean) =>
      tally((seed) =>
        evaluatePlayerOffseasonEvolution({
          player: { ...p, age: 36 },
          clubId: 'user-club',
          clubName: 'U',
          seasonStats: statsOf(p, 6.9),
          hadPremonitionUnawakened: premonition,
          rng: mulberry32(seed),
        }),
      ).retired / N;
    const plain = retireRate(false); // 37 average form: 55%
    const withPremonition = retireRate(true);
    expect(plain).toBeGreaterThan(0.48);
    expect(plain).toBeLessThan(0.62);
    expect(withPremonition).toBeGreaterThan(plain * 0.4);
    expect(withPremonition).toBeLessThan(plain * 0.6);
  });

  it('5) a standout season without ⚡: 33 can bloom (+1 ~8%) and holds ~50%; 36 holds ~35%', () => {
    const p = winger();
    const at33 = tally((seed) =>
      evaluatePlayerOffseasonEvolution({
        player: { ...p, age: 32 },
        clubId: 'user-club',
        clubName: 'U',
        seasonStats: statsOf(p, 7.6),
        rng: mulberry32(seed),
      }),
    );
    expect(at33.up / N).toBeGreaterThan(0.04);
    expect(at33.up / N).toBeLessThan(0.13);
    expect(at33.bloom).toBe(at33.up);
    expect(at33.hold / N).toBeGreaterThan(0.43);
    expect(at33.hold / N).toBeLessThan(0.57);
    expect(at33.premonition).toBe(0);
    const at36 = tally((seed) =>
      evaluatePlayerOffseasonEvolution({
        player: { ...p, age: 35 },
        clubId: 'user-club',
        clubName: 'U',
        seasonStats: statsOf(p, 7.6),
        rng: mulberry32(seed),
      }),
    );
    const stayed = N - at36.retired;
    expect(at36.hold / stayed).toBeGreaterThan(0.28);
    expect(at36.hold / stayed).toBeLessThan(0.42);
  });

  it('6) a 37 coming off a strong season is not told it is his last; an average one is, and 39 always is', () => {
    const p = winger();
    const flaggedShare = (age: number, rating: number) => {
      const t = tally((seed) =>
        evaluatePlayerOffseasonEvolution({
          player: { ...p, age },
          clubId: 'user-club',
          clubName: 'U',
          seasonStats: statsOf(p, rating),
          rng: mulberry32(seed),
        }),
      );
      return t.flagged / Math.max(1, N - t.retired);
    };
    expect(flaggedShare(36, 7.6)).toBe(0);
    expect(flaggedShare(36, 6.9)).toBe(1);
    expect(flaggedShare(38, 7.6)).toBe(1);
  });
});

describe('v12.81 expiring-contract sales are each club\'s call', () => {
  const star = (): Player => {
    const p = ACTIVE_PLAYERS.find((x) => !x.isLegend && x.ovr >= 88 && x.position === 'MF');
    if (!p) throw new Error('no star');
    return p;
  };

  it('7) big clubs: about 1 in 4 splashes at the full price, the rest cut 20~40%; the average lands near the market value', () => {
    expect(EXPIRING_BIG_CLUB_SPLASH_CHANCE).toBe(0.25);
    expect(EXPIRING_BIG_CLUB_DISCOUNT_RANGE_PCT).toEqual([20, 40]);
    const s = offseasonState();
    const se = s.season!;
    const squad = [...s.starters, ...s.bench].filter((x): x is Player => x !== null);
    const target = { ...star(), id: 'v1281-bid-star', ovr: 90 };
    const mv = computeResaleValuationM(target, 2).effectiveMarketValueM;
    let splash = 0;
    let n = 0;
    let ratioSum = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      const bid = generateBigClubCashBids({
        squad: [target, ...squad.filter((x) => x.ovr <= 84).slice(0, 10)],
        combinedStats: {},
        userLeagueId: se.leagueId,
        userLeagueClubs: se.clubs,
        otherLeagues: se.otherLeagues ?? {},
        expiringPlayerIds: new Set([target.id]),
        rng: mulberry32(seed),
      }).find((b) => b.player.id === target.id);
      if (!bid) continue;
      n += 1;
      ratioSum += bid.offerCashM / mv;
      if (bid.contractExpirySplash) {
        splash += 1;
        expect(bid.offerCashM).toBeGreaterThanOrEqual(Math.round(mv * 1.15) - 1);
        expect(bid.pitch).toContain('계약 만료를 앞둔');
      } else {
        expect(bid.contractExpiringDiscountPct).toBeGreaterThanOrEqual(20);
        expect(bid.contractExpiringDiscountPct).toBeLessThanOrEqual(40);
      }
      expect(bid.offerCashM).toBeLessThanOrEqual(Math.round(mv * 1.35) + 1);
    }
    expect(n).toBeGreaterThan(300);
    expect(splash / n).toBeGreaterThan(0.19);
    expect(splash / n).toBeLessThan(0.31);
    // before v12.80 about 1.25x market value; now just under 1x
    expect(ratioSum / n).toBeGreaterThan(0.9);
    expect(ratioSum / n).toBeLessThan(1.05);
  });

  it('8) listing offers: each club cuts 15~45%, about 1 in 10 ignores the contract; a renewed player is untouched', () => {
    expect(EXPIRING_LISTING_DISCOUNT_RANGE_PCT).toEqual([15, 45]);
    expect(EXPIRING_LISTING_IGNORE_CHANCE).toBe(0.1);
    const s = offseasonState();
    const se = s.season!;
    const p = star();
    const full = estimateOffseasonListingValuation(p, null, 2);
    const ceiling = full.expectedMaxM + Math.ceil((full.expectedMaxM - full.expectedMinM) * 0.05) + 1;
    let n = 0;
    let ignored = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const offers = generateOffseasonListingCashOffers({
        player: p,
        combinedStats: {},
        userLeagueId: se.leagueId,
        userLeagueClubs: se.clubs,
        otherLeagues: se.otherLeagues ?? {},
        currentSeasonNumber: 2,
        contractExpiring: true,
        rng: mulberry32(seed),
      });
      for (const o of offers) {
        n += 1;
        expect(o.offerCashM).toBeLessThanOrEqual(ceiling);
        expect(o.marketValueM).toBe(full.marketValueM);
        if (o.contractExpiryIgnored) {
          ignored += 1;
          expect(o.pitch).toContain('계약 만료는 신경 쓰지 않는다');
        } else {
          expect(o.contractExpiringDiscountPct).toBeGreaterThanOrEqual(15);
          expect(o.contractExpiringDiscountPct).toBeLessThanOrEqual(45);
        }
      }
      const renewed = generateOffseasonListingCashOffers({
        player: p,
        combinedStats: {},
        userLeagueId: se.leagueId,
        userLeagueClubs: se.clubs,
        otherLeagues: se.otherLeagues ?? {},
        currentSeasonNumber: 2,
        rng: mulberry32(seed),
      });
      for (const o of renewed) {
        expect(o.contractExpiringDiscountPct).toBeUndefined();
        expect(o.contractExpiryIgnored).toBeUndefined();
      }
    }
    expect(n).toBeGreaterThan(300);
    expect(ignored / n).toBeGreaterThan(0.05);
    expect(ignored / n).toBeLessThan(0.15);
  });

  it('9) the screens show each club\'s own cut, the splash and the late bloom', () => {
    expect(saleModalSrc).toContain('계약 만료 -{offer.contractExpiringDiscountPct}%');
    expect(saleModalSrc).toContain('만료 무시');
    expect(saleModalSrc).toContain('계약 만료 할인');
    expect(offseasonWizardSrc).toContain('계약 만료에도 거액');
    expect(offseasonWizardSrc).toContain('{c.lateBloom && !c.fromPremonition && (');
  });
});

describe('v12.81.0 release', () => {
  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.81.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.80.0');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.81.0"')).toBe(isInReleaseWindow('v12.81.0'));
    expect(whatsNewSrc).not.toContain('version="v12.77.0"'); // rolled off with v12.81.0
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(note).toContain('늦게 핀 꽃');
    expect(note).toContain('25%');
  });
});
