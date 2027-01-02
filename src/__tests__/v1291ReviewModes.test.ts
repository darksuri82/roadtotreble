import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import mpArenaSrc from '../components/multiplayer/MultiplayerArena.tsx?raw';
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
import { MANAGER_TRAITS } from '../data/managerTraits';
import { PLAYSTYLES } from '../data/playstyles';
import { ACTIVE_PLAYERS } from '../engine/dataLoader';
import { spinClubRoulette } from '../engine/draftEngine';
import { extraTimeClosingLine } from '../engine/matchScoreLines';
import {
  formatMpSeries,
  loadUnsavedMpResult,
  mpReportRetryDelayMs,
  nextMpSeriesWins,
  sendMpReportSave,
  storeUnsavedMpResult,
} from '../services/multiplayerResultSave';
import type { MpReportSave, MpReportSaveIo } from '../services/multiplayerResultSave';
import type { GameState } from '../types/game';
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

const [GK, DF, MF, FW] = ['GK', 'DF', 'MF', 'FW'].map((pos) => ACTIVE_PLAYERS.filter((p) => p.position === pos));
const XI = [GK[0], ...DF.slice(0, 4), ...MF.slice(0, 3), ...FW.slice(0, 3)];
const BENCH = [GK[1], DF[4], MF[3], FW[3], FW[4]];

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
    for (const src of [uclBracketSrc, uclDashboardSrc]) {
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
