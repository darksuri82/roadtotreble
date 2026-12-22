import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import mpArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
import mpTransferModalSrc from '../components/multiplayer/league/MpLeagueTransferModal.tsx?raw';
import mpDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import mpDraftBudgetSrc from '../components/multiplayer/league/MpLeagueDraftBoard.tsx?raw';
import mpFinalBoardSrc from '../components/multiplayer/league/MpLeagueFinalBoard.tsx?raw';
import ffpNoticeSrc from '../components/common/FfpOpeningNoticeModal.tsx?raw';
import dreamArenaSrc from '../components/dream/DreamMatchArena.tsx?raw';
import seasonSummarySrc from '../components/league/SeasonSummary.tsx?raw';
import uclBracketSrc from '../components/ucl/UclBracketTree.tsx?raw';
import uclDashboardSrc from '../components/ucl/UclDashboard.tsx?raw';
import uclStandingsModalSrc from '../components/ucl/UclLeaguePhaseStandingsModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import rankingServiceSrc from '../services/globalRankingService.ts?raw';
import { secondLegResultLabel } from '../components/ucl/uclTieVerdict';
import { countDreamDraftPlayers, parseDreamDraft, serializeDreamDraft } from '../components/dream/dreamDraftSave';
import type { DreamDraftProgress } from '../components/dream/dreamDraftSave';
import { buildSquadRows } from '../components/multiplayer/league/MpLeagueSeasonSummary';
import { MANAGER_TRAITS } from '../data/managerTraits';
import { PLAYSTYLES } from '../data/playstyles';
import {
  buildFfpPenaltyHelpItems,
  computePlayerDraftCostM,
  describeMpFfpTransferRule,
  DRAFT_BUDGET_CAP_M,
  formatFfpBadgeSummary,
} from '../engine/budgetEngine';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { spinClubRoulette } from '../engine/draftEngine';
import { extraTimeClosingLine } from '../engine/matchScoreLines';
import {
  autoPickAllowanceM,
  buildAutoPick,
  collectTakenIds,
  draftRoundOf,
  mayAutoDraftOverspend,
  rebuildSquadFromPicks,
  rollCandidates,
  roundSpinnerId,
  snakePickerId,
  spinSharedRoll,
  totalSnakePicks,
} from '../engine/mpLeagueDraft';
import {
  createMpLeagueSeason,
  keepsOfferTerms,
  mpHumanClubId,
  submitMpLeagueTrade,
} from '../engine/mpLeagueEngine';
import { analyzeClubPositionNeeds } from '../engine/transferEngine';
import {
  formatMpSeries,
  loadUnsavedMpResult,
  mpReportRetryDelayMs,
  nextMpSeriesWins,
  sendMpReportSave,
  storeUnsavedMpResult,
} from '../services/multiplayerResultSave';
import type { MpReportSave, MpReportSaveIo } from '../services/multiplayerResultSave';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState, IncomingTradeOffer, SeasonBudgetState } from '../types/game';
import type { LeagueId, PlayerSeasonStats } from '../types/league';
import type { MpLeagueHostState, MpLeagueHuman, MpLeaguePickRow, MpSquadInput } from '../types/mpLeague';
import { normalizeMpLeagueSettings } from '../types/mpLeague';
import type { MpMatchState, MpRoomSnapshot, MpTacticSubmission } from '../types/multiplayer';
import type { Player } from '../types/player';
import { withDistinctClubNames } from '../utils/distinctClubNames';

let indexCss = '';
beforeAll(async () => {
  // a `?raw` import of index.css comes back empty here (Tailwind owns the file), so read it from disk
  const fsModule = 'node:fs';
  const fs = (await import(/* @vite-ignore */ fsModule)) as { readFileSync(p: URL, enc: string): string };
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

const career = vi.hoisted(() => ({ saved: null as unknown, hasSave: false }));
vi.mock('../store/GameContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../store/GameContext')>()),
  readCareerSaveSummary: () => (career.hasSave ? {} : null),
  loadSavedGameState: () => career.saved,
}));

function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POOL: LeagueId[] = ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1'];

function makeHumans(count: number): MpLeagueHuman[] {
  return Array.from({ length: count }, (_, i) => ({
    playerId: `p${i + 1}`,
    clubId: mpHumanClubId(i),
    nickname: `감독${i + 1}`,
    avatar: DEFAULT_MANAGER_AVATAR,
    profile: {
      name: `FC 친구${i + 1}`,
      shortName: `F${i + 1}`,
      primaryColor: '#10b981',
      secondaryColor: '#f8fafc',
      pattern: 'solid' as const,
    },
    managerTraitId: 'big_game_hunter' as const,
  }));
}

/** The whole snake draft on auto picks. */
function autoDraft(ids: string[], rng: () => number, pool = POOL): Record<string, MpSquadInput> {
  const picks: MpLeaguePickRow[] = [];
  let roll: ReturnType<typeof spinSharedRoll> = [];
  for (let pickNo = 0; pickNo < totalSnakePicks(ids.length); pickNo += 1) {
    const pickerId = snakePickerId(pickNo, ids)!;
    const board = rebuildSquadFromPicks(picks, pickerId);
    const takenIds = collectTakenIds(picks);
    if (pickNo % ids.length === 0) {
      expect(roundSpinnerId(draftRoundOf(pickNo, ids.length), ids)).toBe(pickerId);
      roll = spinSharedRoll({
        formation: '4-3-3', starters: board.starters, bench: board.bench, takenIds,
        allowedLeagueIds: pool, playerCount: ids.length, rng,
      });
    }
    const pick = buildAutoPick({
      formation: '4-3-3', starters: board.starters, bench: board.bench, takenIds,
      allowedLeagueIds: pool, shownCandidates: rollCandidates(roll, takenIds), rng,
    })!;
    picks.push({
      room_id: 'r', draft_generation: 1, pick_no: pickNo, player_ref: pick.player.id,
      picker_id: pickerId, player_json: pick,
    } as MpLeaguePickRow);
  }
  return Object.fromEntries(
    ids.map((id) => {
      const b = rebuildSquadFromPicks(picks, id);
      return [id, {
        formation: '4-3-3', tactic: 'balanced', starters: b.starters as Player[], bench: b.bench as Player[],
        updatedAt: '2026-12-22T00:00:00Z',
      } as unknown as MpSquadInput];
    }),
  );
}

const [GK, DF, MF, FW] = ['GK', 'DF', 'MF', 'FW'].map((pos) => ACTIVE_PLAYERS.filter((p) => p.position === pos));
const XI = [GK[0], ...DF.slice(0, 4), ...MF.slice(0, 3), ...FW.slice(0, 3)];
const BENCH = [GK[1], DF[4], MF[3], FW[3], FW[4]];

/** A record as the league keeps it: totals plus one entry per club he played for. */
function statOf(p: Player, teamId: string): PlayerSeasonStats {
  const stint = {
    teamId, teamName: 'FC 친구1', teamShortName: 'F1', teamPrimaryColor: '#10b981', teamSecondaryColor: '#f8fafc',
    isUserTeam: true, appearances: 12, starts: 11, subAppearances: 1, minutesPlayed: 960, goals: 3, assists: 2,
    xgSum: 2.4, cleanSheets: 0, avgRating: 7.21, ratingSum: 86.5, momCount: 1, positionCounts: {},
  };
  return {
    clubStints: { [teamId]: stint },
    playerId: p.id, playerName: p.name, teamId, teamName: 'FC 친구1', teamShortName: 'F1',
    teamPrimaryColor: '#10b981', teamSecondaryColor: '#f8fafc', isUserTeam: false, position: p.position,
    mainPositions: p.mainPositions, ovr: p.ovr, appearances: 12, starts: 11, subAppearances: 1, minutesPlayed: 960,
    goals: 3, assists: 2, xgSum: 2.4, cleanSheets: 0, avgRating: 7.21, ratingSum: 86.5, momCount: 1,
    positionCounts: {}, isLegend: false,
  };
}

describe('modes-1 / modes-3: the multiplayer season summary reads the friend’s own record', () => {
  it('lists each friend’s appearances under his own club id', () => {
    const squad = { formation: '4-3-3', tactic: 'balanced', starters: XI, bench: BENCH, updatedAt: '' } as unknown as MpSquadInput;
    const rows = buildSquadRows([...XI, ...BENCH].map((p) => statOf(p, 'mp-1')), squad, 'mp-1');
    expect(rows).toHaveLength(16);
    expect(rows.every((r) => r.appearances === 12 && r.goals === 3)).toBe(true);
    // the same stats read as somebody else's club give nothing: the club id matters
    const foreign = buildSquadRows([...XI, ...BENCH].map((p) => statOf(p, 'mp-1')), squad, 'mp-2');
    expect(foreign.every((r) => r.appearances === 0)).toBe(true);
  });

  it('writes the cup and UCL result from the settled record, not from a running view', () => {
    expect(mpFinalBoardSrc).toContain('fRow?.cupLabel');
    expect(mpFinalBoardSrc).toContain('fRow?.uclLabel');
  });
});

describe('modes-2: FFP text of the multiplayer league', () => {
  const budget = (tier: 1 | 2) =>
    ({ capM: 800, initialSpentM: tier === 2 ? 960 : 860, excessM: tier === 2 ? 160 : 60, excessPct: tier === 2 ? 20 : 7.5, ffpTier: tier } as SeasonBudgetState);

  it('names the three windows of the multiplayer season and nothing that only exists in solo', () => {
    for (const tier of [1, 2] as const) {
      const text = [
        formatFfpBadgeSummary(tier, { multiplayer: true }),
        formatFfpBadgeSummary(tier, { multiplayer: true, windowIndex: 1, isEmbargo: tier === 2 }),
        describeMpFfpTransferRule(tier),
        ...buildFfpPenaltyHelpItems(budget(tier), { multiplayer: true }),
      ].join('\n');
      expect(text).not.toMatch(/겨울|임대|일일 랭킹|글로벌 랭킹|1월/);
      expect(text).toContain('이적시장');
    }
    expect(describeMpFfpTransferRule(2)).toContain('1·3차');
  });

  it('every multiplayer screen asks for that text', () => {
    for (const src of [mpTransferModalSrc, mpDashboardSrc]) expect(src).toContain('multiplayer: true');
    expect(mpDraftBudgetSrc).toMatch(/<DraftBudgetBar[\s\S]{0,400}multiplayer/);
    expect(ffpNoticeSrc).toContain('describeMpFfpTransferRule');
  });
});

describe('modes-7: the saved career plays in the Dream Match from the title screen', () => {
  const full = { starters: XI, bench: BENCH } as unknown as GameState;
  const blank = { starters: Array(11).fill(null), bench: Array(5).fill(null) } as unknown as GameState;

  it('takes the live squad first, then the saved one, and never a story squad', async () => {
    const { findCareerWithSquad } = await import('../components/dream/careerSquad');
    career.hasSave = false;
    career.saved = full;
    expect(findCareerWithSquad(full)).toBe(full);
    expect(findCareerWithSquad(blank)).toBeNull();
    career.hasSave = true;
    expect(findCareerWithSquad(blank)).toBe(full);
    expect(findCareerWithSquad({ ...blank, storyMode: { scenarioId: 'x' } } as unknown as GameState)).toBeNull();
    career.saved = blank;
    expect(findCareerWithSquad(blank)).toBeNull();
  });
});

describe('modes-8: the Hall of Fame is offered, not hidden', () => {
  it('asks once more before season 1 is left behind, and says how a team gets there', () => {
    expect(seasonSummarySrc).toContain('hof-before-next-season');
    expect(seasonSummarySrc).toContain('등록하고 넘어가기');
    expect(seasonSummarySrc).toContain('그냥 넘어가기');
    expect(dreamArenaSrc).toContain('HOF_AUTO_INDUCTION_MIN_SCORE.toLocaleString()');
    expect(dreamArenaSrc).toContain('[명예의 전당 수동 등록]');
  });
});

describe('modes-13: the 1v1 result reaches the server exactly once', () => {
  const finished = (host: number): MpMatchState =>
    ({ matchId: 'm1', phase: 'finished', seriesWins: { host, guest: 0, draws: 0 } } as unknown as MpMatchState);
  const save: MpReportSave = {
    roomId: 'r1', matchId: 'm1', playerId: 'h', ack: { ready: true } as unknown as MpTacticSubmission, finished: finished(1),
  };

  /** A room that can be cut off, or that writes and then loses the answer. */
  function server() {
    let state = { matchId: 'm1', phase: 'second_half', seriesWins: { host: 0, guest: 0, draws: 0 } } as unknown as MpMatchState;
    const net = { mode: 'up' as 'up' | 'down' | 'answer-lost', publishes: 0, acks: 0 };
    const snap = () => ({ room: { match_state: state } } as unknown as MpRoomSnapshot);
    const io: MpReportSaveIo = {
      fetchRoom: async () => (net.mode === 'down' ? { data: null, error: 'x' } : { data: snap(), error: null }),
      sendAck: async () => {
        if (net.mode === 'down') return { data: null, error: 'x' };
        net.acks += 1;
        return net.mode === 'up' ? { data: true, error: null } : { data: null, error: 'x' };
      },
      publish: async (_room, next) => {
        if (net.mode === 'down') return { data: null, error: 'x' };
        net.publishes += 1;
        state = next;
        return net.mode === 'up' ? { data: true, error: null } : { data: null, error: 'x' };
      },
    };
    return { net, io, get: () => state, set: (s: MpMatchState) => { state = s; } };
  }

  it('keeps the result while the server is down and saves one win when it is back', async () => {
    const s = server();
    s.net.mode = 'down';
    let left = (await sendMpReportSave(save, false, s.io)).left;
    expect(left).toEqual(save);
    left = (await sendMpReportSave(left!, true, s.io)).left;
    expect(left?.finished).toBeTruthy();
    s.net.mode = 'up';
    const done = await sendMpReportSave(left!, true, s.io);
    expect(done.left).toBeNull();
    expect(s.get().seriesWins).toEqual({ host: 1, guest: 0, draws: 0 });
    expect(done.snapshot?.room.match_state?.phase).toBe('finished');
    expect(s.net.publishes).toBe(1);
  });

  it('does not write again when only the answer was lost', async () => {
    const s = server();
    s.net.mode = 'answer-lost';
    const first = await sendMpReportSave(save, false, s.io);
    expect(first.left?.finished).toBeTruthy();
    s.net.mode = 'up';
    const second = await sendMpReportSave(first.left!, true, s.io);
    expect(second.left).toBeNull();
    expect(s.net.publishes).toBe(1);
    expect(s.get().seriesWins).toEqual({ host: 1, guest: 0, draws: 0 });
  });

  it('never overwrites a rematch that already started', async () => {
    const s = server();
    s.net.mode = 'down';
    const first = await sendMpReportSave(save, false, s.io);
    s.net.mode = 'up';
    s.set({ matchId: 'm2', phase: 'first_half' } as unknown as MpMatchState);
    const later = await sendMpReportSave(first.left!, true, s.io);
    expect(later.left).toBeNull();
    expect(s.net.publishes).toBe(0);
    expect(s.get().matchId).toBe('m2');
  });

  it('counts the series from the total before the match', () => {
    const before = { host: 1, guest: 2, draws: 0 };
    expect(nextMpSeriesWins(before, { homeGoals: 2, awayGoals: 1 })).toEqual({ host: 2, guest: 2, draws: 0 });
    expect(nextMpSeriesWins(before, { homeGoals: 1, awayGoals: 1 })).toEqual({ host: 1, guest: 2, draws: 1 });
    expect(formatMpSeries({ host: 2, guest: 0, draws: 1 }, '민수', '지훈', true)).toBe('전적 민수 2승 · 1무 · 지훈 0승');
    expect(formatMpSeries({ host: 1, guest: 0, draws: 0 }, '신임 감독', '신임 감독', false)).toBe('전적 상대 1승 · 내 팀 0승');
    expect(mpReportRetryDelayMs(1)).toBe(1500);
    expect(mpReportRetryDelayMs(20)).toBe(8000);
    expect(mpArenaSrc).toContain('mp-resend-result-btn');
  });

  describe('on this device', () => {
    const box = new Map<string, string>();
    const stub = () =>
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (k: string) => box.get(k) ?? null,
          setItem: (k: string, v: string) => void box.set(k, v),
          removeItem: (k: string) => void box.delete(k),
        },
      });
    afterEach(() => {
      vi.unstubAllGlobals();
      box.clear();
    });

    it('an unsaved result survives a reload and is only used for its own match', () => {
      stub();
      const pending = { roomId: 'r1', matchId: 'm1', seriesWins: { host: 1, guest: 0, draws: 0 } };
      storeUnsavedMpResult(pending);
      expect(loadUnsavedMpResult('r1', 'm1')).toEqual(pending);
      expect(loadUnsavedMpResult('r1', 'm2')).toBeNull();
      expect(loadUnsavedMpResult('r2', 'm1')).toBeNull();
      storeUnsavedMpResult(null);
      expect(loadUnsavedMpResult('r1', 'm1')).toBeNull();
    });
  });
});

describe('modes-15: a popup covers the whole screen inside a spaced list', () => {
  it('the backdrop ignores the margin its parent hands out', () => {
    const rule = /\.modal-backdrop\s*\{[^}]*\}/g;
    expect([...indexCss.matchAll(rule)].some((m) => /margin:\s*0\s*!important/.test(m[0]))).toBe(true);
  });
});

describe('modes-16: auto picks stay inside the draft budget', () => {
  it('nobody ends above the cap, with two or four managers', () => {
    for (const n of [2, 4]) {
      for (let seed = 1; seed <= 6; seed += 1) {
        const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
        const squads = autoDraft(ids, rngOf(seed * 977 + n));
        for (const id of ids) {
          const all = [...squads[id].starters, ...squads[id].bench];
          expect(all.filter(Boolean)).toHaveLength(16);
          expect(all.reduce((sum, p) => sum + computePlayerDraftCostM(p), 0)).toBeLessThanOrEqual(DRAFT_BUDGET_CAP_M);
        }
      }
    }
  });

  it('warns before the rest is handed over when the money no longer reaches', () => {
    const none = Array<Player | null>(11).fill(null);
    const bench = Array<Player | null>(5).fill(null);
    expect(mayAutoDraftOverspend(none, bench)).toBe(false);
    const rich = [...ACTIVE_PLAYERS].sort((a, b) => computePlayerDraftCostM(b) - computePlayerDraftCostM(a)).slice(0, 7);
    const starters = none.map((_, i) => rich[i] ?? null);
    expect(autoPickAllowanceM(starters, bench)).toBeLessThan(0);
    expect(mayAutoDraftOverspend(starters, bench)).toBe(true);
  });
});

describe('modes-20 / modes-23: names stay whole and losers stay readable', () => {
  it('the bracket wraps names and does not fade the loser out', () => {
    expect(uclBracketSrc).not.toMatch(/\btruncate\b[^"'`]*"[^>]*>\s*\{(?:clubA|clubB|club)\??\.name/);
    expect(uclBracketSrc).toContain('break-keep');
    expect(uclBracketSrc).not.toMatch(/opacity-(?:40|45|50)/);
  });

  it('the 36-club table gives the club column the free width on a phone', () => {
    // a fixed layout shares the width with the columns hidden on a phone and squeezes the club name
    expect(uclStandingsModalSrc).not.toContain('table-fixed');
    expect(uclStandingsModalSrc).toMatch(/<th className="w-full[^"]*sm:w-auto">구단<\/th>/);
  });

  it('a disabled main button is grey with light text, not a see-through colour', () => {
    const rule = indexCss.match(/\.btn-primary:disabled[^{]*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).not.toBe('');
    expect(rule).toMatch(/opacity:\s*1|background/);
    expect(rule).not.toMatch(/opacity:\s*0/);
  });
});

describe('modes-21: two managers with the same club name', () => {
  const row = (nickname: string, name: string, shortName: string) =>
    ({ nickname, club_profile: { name, shortName, primaryColor: '#111111', secondaryColor: '#ffffff', pattern: 'solid' as const } });

  it('reads as two clubs everywhere', () => {
    const [a, b] = withDistinctClubNames([row('민수', '드림 FC', 'DRM'), row('지훈', '드림 FC', 'DRM')]);
    expect(a.club_profile.name).toBe('민수 · 드림 FC');
    expect(b.club_profile.name).toBe('지훈 · 드림 FC');
    expect(a.club_profile.shortName).not.toBe(b.club_profile.shortName);
  });

  it('the short name keeps its room beside the 내 팀 chip on a phone', () => {
    expect(liveBroadcastSrc.match(/\.isUser \? 'max-sm:hidden' : ''/g)).toHaveLength(2);
  });

  it('leaves different clubs alone and still splits managers who share a nickname', () => {
    const rows = [row('민수', '서울 FC', 'SEO'), row('지훈', '부산 FC', 'BUS')];
    expect(withDistinctClubNames(rows)).toEqual(rows);
    const twins = withDistinctClubNames([row('민수', '드림 FC', 'DRM'), row('민수', '드림 FC', 'DRM')]);
    expect(new Set(twins.map((r) => r.club_profile.name)).size).toBe(2);
    expect(new Set(twins.map((r) => r.club_profile.shortName)).size).toBe(2);
  });
});

describe('modes-22: one word for one thing', () => {
  it('my club is 내 팀 and nobody is NFS', () => {
    for (const src of [uclBracketSrc, uclDashboardSrc, mpTransferModalSrc, mpDashboardSrc, mpFinalBoardSrc]) {
      expect(src).not.toMatch(/>\s*(?:MY|우리 팀|내 구단|나)\s*</);
      expect(src).not.toMatch(/>\s*(?:NFS|판매불가)/);
    }
  });

  it('a manager tip names every playstyle by its short name', () => {
    const longNames = Object.values(PLAYSTYLES).filter((s) => s.name !== s.shortName).map((s) => s.name);
    for (const t of Object.values(MANAGER_TRAITS)) {
      expect(longNames.filter((n) => t.draftGuideTip.includes(n))).toEqual([]);
    }
  });
});

describe('modes-24: an unfinished dream draft comes back after a reload', () => {
  it('keeps the picks, the settings and the wheel that was already spun', () => {
    const starters: (Player | null)[] = [...XI.slice(0, 7), null, null, null, null];
    const bench: (Player | null)[] = Array(5).fill(null);
    const progress: DreamDraftProgress = {
      opponentId: 'hist-1', clubName: '드림 FC', managerTraitId: 'big_game_hunter', formation: '4-3-3', tactic: 'balanced',
      leaguePool: ['epl', 'laliga'], starters, bench,
      draft: {
        currentSlotType: 'starter', currentSlotIndex: 7, hasSpun: true, completed: false,
        reels: spinClubRoulette('CM', 'MF', new Set(XI.map((p) => p.id)), { allowedLeagueIds: ['epl', 'laliga'], rng: rngOf(24) }),
      },
    };
    const back = parseDreamDraft(serializeDreamDraft(progress))!;
    expect(back.starters.map((p) => p?.id ?? null)).toEqual(starters.map((p) => p?.id ?? null));
    expect(back.leaguePool).toEqual(['epl', 'laliga']);
    expect(back.managerTraitId).toBe('big_game_hunter');
    expect(back.draft.currentSlotIndex).toBe(7);
    expect(countDreamDraftPlayers(back)).toBe(7);
    // no free second spin by reloading
    expect(back.draft.hasSpun).toBe(true);
    expect(back.draft.reels.map((r) => r.candidates.map((c) => c.id))).toEqual(
      progress.draft.reels.map((r) => r.candidates.map((c) => c.id)),
    );
  });

  it('a damaged save is ignored', () => {
    for (const raw of [null, '', '{', '{}', '{"formation":"4-3-3","tactic":"balanced","starterIds":["nobody"],"benchIds":[]}']) {
      expect(parseDreamDraft(raw)).toBeNull();
    }
    expect(dreamArenaSrc).toContain('dream-draft-resume');
    // every stage opens at the top, so the wheel above the pitch is on screen
    expect(dreamArenaSrc).toMatch(/window\.scrollTo\([^)]*\);\s*\}, \[stage\]\)/);
  });
});

describe('modes-25: a club does not hesitate over its own offer', () => {
  it('sending the received terms back unchanged is always accepted; other terms are weighed', () => {
    const rng = rngOf(129125);
    const humans = makeHumans(2);
    const drafted = autoDraft(humans.map((h) => h.playerId), rng);
    const squads = Object.fromEntries(humans.map((h) => [h.clubId, drafted[h.playerId]]));
    const clubId = humans[0].clubId;
    const base: MpLeagueHostState = createMpLeagueSeason({
      roomId: 'r', seasonKey: 's', settings: normalizeMpLeagueSettings({ leagueId: 'epl', uclEnabled: false }),
      draftLeaguePool: POOL, humans, squads, rng,
    });
    const club = base.clubs.find((c) => !c.id.startsWith('mp-'))!;
    const roster = base.aiRosters[club.id];
    // the worst deal for the club: its best man for my weakest
    const incoming = roster.filter((p) => p.position !== 'GK').sort((a, b) => b.ovr - a.ovr)[0];
    const mine = squads[clubId].starters.filter((p) => p.position !== 'GK').sort((a, b) => a.ovr - b.ovr);
    const offer: IncomingTradeOffer = {
      id: 'o1', club, leagueId: 'epl', clubRank: 6, leagueSize: 20, clubNeeds: analyzeClubPositionNeeds(roster),
      userRequestedPlayers: [mine[0]], aiOffersPlayers: [incoming], aiPitch: '', status: 'pending',
    };
    const state: MpLeagueHostState = {
      ...base, round: 14, flow: { kind: 'transfer', key: 'transfer:1' }, transferWindowIndex: 1,
      perHuman: { ...base.perHuman, [clubId]: { ...base.perHuman[clubId], offers: [offer], attemptsLeft: 3 } },
    };
    const unlucky = () => 0.999999;
    const same = submitMpLeagueTrade({
      state, env: { squads, rng: unlucky }, clubId, offerId: 'o1',
      userSentPlayerIds: [mine[0].id], aiTargetPlayerIds: [incoming.id], aiFillerPlayerIds: [],
    });
    expect(same.note).toMatchObject({ success: true, probability: 100 });
    const other = submitMpLeagueTrade({
      state, env: { squads, rng: unlucky }, clubId, offerId: 'o1',
      userSentPlayerIds: [mine[1].id], aiTargetPlayerIds: [incoming.id], aiFillerPlayerIds: [],
    });
    expect(other.note.success).toBe(false);
    expect(keepsOfferTerms(offer, { sentIds: [mine[0].id], targetIds: [incoming.id], fillerIds: ['x'] })).toBe(false);
    expect(mpTransferModalSrc).toContain('저희가 드린 조건 그대로입니다. 바로 진행하시죠.');
  });

  it('the end of extra time names the aggregate and the side that goes through', () => {
    const tie = {
      homeClub: { id: 'b', shortName: 'BVB' }, awayClub: { id: 'f', shortName: 'FUD' }, homeGoals: 1, awayGoals: 1, winnerTeamId: 'b',
    };
    expect(extraTimeClosingLine({ ...tie, aggHomeBefore: 3, aggAwayBefore: 2 })).toBe(
      '연장전 종료! 2차전 BVB 1 - 1 FUD, 합산 4-3으로 BVB 진출',
    );
    expect(extraTimeClosingLine({ ...tie, winnerTeamId: 'f', aggHomeBefore: 1, aggAwayBefore: 3 })).toBe(
      '연장전 종료! 2차전 BVB 1 - 1 FUD, 합산 4-2로 FUD 진출',
    );
    expect(extraTimeClosingLine({ ...tie, winnerTeamId: 'f', aggHomeBefore: 1, aggAwayBefore: 1 })).toBe(
      '연장전 종료! 2차전 BVB 1 - 1 FUD, 합산 2-2, 원정 골로 FUD 진출',
    );
    expect(extraTimeClosingLine({ ...tie, homeGoals: 2 })).toBe('연장전 종료! BVB 2 - 1 FUD (BVB 승리!)');
    expect(
      extraTimeClosingLine({
        ...tie, aggHomeBefore: 2, aggAwayBefore: 2,
        penalties: { homePenGoals: 4, awayPenGoals: 3, winnerTeamId: 'b', kicks: [] },
      }),
    ).toBe('연장전 종료 (BVB 1 - 1 FUD, 합산 3-3). 승부차기 4-3으로 BVB 진출');
  });

  it('the result chip of a second leg follows the tie', () => {
    expect(secondLegResultLabel(false, false)).toBe('합산 패 · 탈락');
    expect(secondLegResultLabel(true, false)).toBe('합산 승 · 진출');
    expect(secondLegResultLabel(false, true)).toBe('승부차기 패 · 탈락');
    expect(uclDashboardSrc).toContain('secondLegResultLabel(tieWon, Boolean(pk))');
  });
});

describe('textB-11: ranking texts say 등록', () => {
  it('no 등재 / 활성화 / 제출 불가 on the ranking screens', async () => {
    const sources = await Promise.all([
      import('../components/legacy/LegacyHubModal.tsx?raw'),
      import('../components/setup/ClubTierPicker.tsx?raw'),
      import('../components/guide/GuideClubTierSection.tsx?raw'),
    ]);
    for (const { default: src } of sources) {
      expect(src).not.toMatch(/등재|제출 불가|활성화한|드래프트 풀/);
    }
    expect(rankingServiceSrc).not.toMatch(/활성화한|등재/);
    expect(rankingServiceSrc.match(/error: RANKING_DYNASTY_ALL_LEAGUES/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
