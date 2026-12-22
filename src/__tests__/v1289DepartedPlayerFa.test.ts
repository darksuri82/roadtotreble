import { beforeAll, describe, expect, it } from 'vitest';
import {
  executeAlwaysFaSigning,
  getAlwaysFaMarketListings,
  syncOrRotateAlwaysFaMarket,
} from '../engine/alwaysFaMarketEngine';
import { generateWinterMarketSpecials } from '../engine/cashTransferEngine';
import { LEGEND_PLAYERS } from '../engine/dataLoader';
import {
  addPlayerToFreeAgentPool,
  AI_CLUB_SQUAD_SIZE,
  assertGlobalRosterIntegrity,
  collectAllManagedPlayerIds,
  executeUserSignFromFreeAgentPool,
  normalizeAllBig5ClubsTo16,
  placeUserDepartedPlayerAtAiClub,
  trimAiClubSurplusTo16,
} from '../engine/rosterIntegrity';
import {
  carryUserDeparturesToSeason,
  isUserDepartureQuarantined,
  recordUserDeparture,
} from '../engine/userDepartureEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';

type GameAction = Parameters<typeof gameReducer>[1];

const squadOf = (s: GameState) =>
  [...s.starters, ...s.bench].filter((p): p is Player => p !== null);
const inSquad = (s: GameState, id: string) => squadOf(s).some((p) => p.id === id);
const run = (s: GameState, ...actions: GameAction[]) =>
  actions.reduce((acc, a) => gameReducer(acc, a), s);

/** Every place where the user could sign a player for free or at a discount. */
function offeredChannels(s: GameState, id: string): string[] {
  const out: string[] = [];
  const season = s.season!;
  if ((season.freeAgentPool ?? []).some((p) => p.id === id)) out.push('pool');
  if (getAlwaysFaMarketListings(season).some((l) => l.player.id === id)) out.push('listing');
  const off = s.dynasty?.offseason;
  if (off?.bosmanPool?.some((b) => b.player.id === id)) out.push('bosman');
  if (off?.buyoutTargets?.some((b) => b.player.id === id)) out.push('buyout');
  const tm = season.transferMarket;
  if (tm.winterBargainPool?.some((b) => b.player.id === id)) out.push('bargain');
  if (tm.winterLoanPool?.some((b) => b.player.id === id)) out.push('loan');
  return out;
}

function openWinterMarket(): GameState {
  let s = run(
    createInitialState(),
    { type: 'START_DRAFT' },
    { type: 'AUTO_COMPLETE_DRAFT' },
    { type: 'SELECT_LEAGUE', payload: { leagueId: 'epl' } },
  );
  for (let i = 0; i < 12 && !s.season!.transferMarket.isOpen; i += 1) {
    s = run(s, { type: 'SIMULATE_TO_NEXT_TRANSFER' });
  }
  expect(s.season!.transferMarket.isOpen).toBe(true);
  return s;
}

function toOffseason(s: GameState): GameState {
  let next = run(s, { type: 'TRANSFER_CLOSE_WINDOW' }, { type: 'SKIP_TO_SEASON_END' }, { type: 'ENTER_UCL_MODE' });
  if (next.season?.ucl && !next.season.ucl.completed) {
    next = run(next, { type: 'SKIP_UCL_TO_FINAL_SUMMARY' });
  }
  return run(next, { type: 'ENTER_DYNASTY_OFFSEASON' });
}

function startNextSeason(s: GameState): GameState {
  let next = s;
  for (let i = 0; i < 16 && squadOf(next).length < 16; i += 1) {
    next = run(next, { type: 'OFFSEASON_EMERGENCY_FILL' });
  }
  next = run(next, { type: 'START_NEXT_DYNASTY_SEASON' });
  expect(next.phase).toBe('season');
  return next;
}

describe('v12.89 떠나보낸 선수는 내 FA 시장에 다시 나오지 않는다', () => {
  let winter: GameState;
  beforeAll(() => {
    winter = openWinterMarket();
  });

  it('방출 · 매각 → 오프시즌 → 다음 시즌 FA 갱신까지 전 경로에서 격리된다', () => {
    const outfield = squadOf(winter).filter((p) => p.position !== 'GK' && !p.isLegend);
    const sold = outfield.find((p) => p.position === 'MF')!;
    const released = outfield.find((p) => p.id !== sold.id)!;
    // v12.88까지는 상위 구단에 판 미드필더가 여름 16인 정리에서 잘려 "최근 방출"로 돌아왔다
    const buyer = [...winter.season!.clubs]
      .filter((c) => !c.isUser)
      .sort((a, b) => b.att + b.mid + b.def - (a.att + a.mid + a.def))[0];

    let s = run(winter, { type: 'CASH_RELEASE_PLAYER', payload: { playerId: released.id } });
    expect(inSquad(s, released.id)).toBe(false);
    s = run(s, {
      type: 'CASH_SELL_PLAYER',
      payload: { playerId: sold.id, buyingClub: buyer, buyingLeagueId: 'epl', cashM: 20 },
    });
    expect(inSquad(s, sold.id)).toBe(false);

    const gone = [released.id, sold.id];
    const expectIsolated = (state: GameState, when: string) => {
      for (const id of gone) expect(offeredChannels(state, id), `${when}: ${id}`).toEqual([]);
      const integrity = assertGlobalRosterIntegrity(state);
      expect(integrity.duplicates, when).toEqual([]);
    };
    expectIsolated(s, '겨울 직후');

    s = toOffseason(s);
    expect(s.phase).toBe('offseason');
    expectIsolated(s, '오프시즌 진입');

    const expiring = s
      .dynasty!.offseason!.expiringContracts!.filter((c) => c.player.position !== 'GK')
      .slice(0, 3);
    for (const c of expiring) {
      const next = run(s, {
        type: 'OFFSEASON_DECIDE_EXPIRING_CONTRACT',
        payload: { playerId: c.player.id, decision: 'released' },
      });
      if (!inSquad(next, c.player.id)) gone.push(c.player.id);
      s = next;
    }
    for (let i = 0; i < 16 && squadOf(s).length < 16; i += 1) {
      s = run(s, { type: 'OFFSEASON_EMERGENCY_FILL' });
    }
    const offRelease = squadOf(s).find((p) => p.position !== 'GK' && !p.isRetiringThisSeason)!;
    s = run(s, { type: 'CASH_RELEASE_PLAYER', payload: { playerId: offRelease.id } });
    expect(inSquad(s, offRelease.id)).toBe(false);
    gone.push(offRelease.id);
    expectIsolated(s, '계약 만료 · 여름 방출 후');

    s = startNextSeason(s);
    for (const id of gone) expect(inSquad(s, id)).toBe(false);
    expectIsolated(s, '시즌 2 개막');
    for (let i = 0; i < 8; i += 1) {
      s = syncOrRotateAlwaysFaMarket(s, { forceRotate: true });
      expectIsolated(s, `시즌 2 FA 새로고침 ${i + 1}`);
    }
  });

  it('유스 콜업 · 상시 FA 교체로 나간 선수도 격리되고 FA 매물 수와 골키퍼는 유지된다', () => {
    const youth = winter.season!.academyYouth![0];
    const out1 = squadOf(winter).find((p) => p.position === 'DF')!;
    let s = run(winter, {
      type: 'CALL_UP_ACADEMY_YOUTH',
      payload: { youthPlayerId: youth.id, releasePlayerId: out1.id },
    });
    expect(inSquad(s, youth.id)).toBe(true);
    const out2 = squadOf(s).find((p) => p.position === 'FW' && p.id !== youth.id)!;
    const target = getAlwaysFaMarketListings(s.season!).find((l) => l.isEmergencyFree)!;
    const signed = executeAlwaysFaSigning(s, {
      faPlayerId: target.player.id,
      releasePlayerId: out2.id,
    });
    expect(signed.error).toBeUndefined();
    s = signed.state;
    for (const id of [out1.id, out2.id]) {
      expect(offeredChannels(s, id)).toEqual([]);
      expect(s.season!.userDepartedSeasonById?.[id]).toBe(1);
    }
    const listings = getAlwaysFaMarketListings(s.season!);
    expect(listings.length).toBeGreaterThanOrEqual(6);
    expect(listings.some((l) => l.player.position === 'GK')).toBe(true);
  });

  it('쿨다운은 떠난 시즌과 다음 시즌까지이고 그 뒤에 풀린다', () => {
    const base = { userDepartedSeasonById: { a: 1 } };
    expect(isUserDepartureQuarantined({ ...base, seasonNumber: 1 }, 'a')).toBe(true);
    expect(isUserDepartureQuarantined({ ...base, seasonNumber: 2 }, 'a')).toBe(true);
    expect(isUserDepartureQuarantined({ ...base, seasonNumber: 3 }, 'a')).toBe(false);
    expect(isUserDepartureQuarantined({ ...base, seasonNumber: 1 }, 'b')).toBe(false);
    expect(carryUserDeparturesToSeason({ a: 1, b: 2 }, 3)).toEqual({ b: 2 });
  });

  it('풀에 남아 있어도 목록·직접 영입·후보 추첨에서 모두 막힌다', () => {
    const p = squadOf(winter).find((x) => x.position === 'MF' && !x.isLegend)!;
    const listed = addPlayerToFreeAgentPool(winter.season!, p);
    expect(listed.freeAgentPool!.some((x) => x.id === p.id)).toBe(true);
    const stale: GameState = {
      ...winter,
      starters: winter.starters.map((x) => (x?.id === p.id ? null : x)),
      bench: winter.bench.map((x) => (x?.id === p.id ? null : x)),
      season: { ...listed, userDepartedSeasonById: { [p.id]: 1 } },
    };
    expect(getAlwaysFaMarketListings(stale.season!).some((l) => l.player.id === p.id)).toBe(false);
    expect(
      executeUserSignFromFreeAgentPool(stale, { playerId: p.id, feeM: 50 }).signedPlayer,
    ).toBeNull();
    expect(collectAllManagedPlayerIds(stale).has(p.id)).toBe(true);
    // 어떤 행동이든 명단이 바뀌면 남은 잔재까지 다른 구단으로 정리된다
    const other = squadOf(stale).find((x) => x.position === 'DF')!;
    const healed = run(stale, { type: 'CASH_RELEASE_PLAYER', payload: { playerId: other.id } });
    expect(healed.season!.freeAgentPool!.some((x) => x.id === p.id)).toBe(false);
  });

  it('바겐세일 · 임대 특집에도 방금 떠난 선수가 나오지 않는다', () => {
    const season = winter.season!;
    const aiPlayers = Object.values(season.otherLeagues)
      .flatMap((bg) => Object.values(bg?.aiRosters ?? {}))
      .flat()
      .filter((p) => p.ovr >= 80 && p.ovr <= 87);
    const locked = Object.fromEntries(aiPlayers.map((p) => [p.id, 1]));
    const specials = generateWinterMarketSpecials({
      season: { ...season, userDepartedSeasonById: locked, upcomingTransferHints: null },
      starters: winter.starters,
      bench: winter.bench,
      userRank: 5,
    });
    for (const x of [...specials.winterBargainPool, ...specials.winterLoanPool]) {
      expect(locked[x.player.id]).toBeUndefined();
    }
  });

  it('상대 구단 16인 정리는 인원이 넘치는 포지션에서 자르고 방금 산 내 선수는 지킨다', () => {
    const season = winter.season!;
    const club = season.clubs.find((c) => !c.isUser)!;
    const roster = season.aiRosters[club.id];
    const mfBefore = roster.filter((p) => p.position === 'MF').length;
    const df = roster.filter((p) => p.position === 'DF');
    const crowded = [
      ...roster,
      ...[1, 2, 3].map((n) => ({ ...df[0], id: `extra-df-${n}`, ovr: 70 + n })),
    ];
    const cut = trimAiClubSurplusTo16(crowded, null, undefined, AI_CLUB_SQUAD_SIZE);
    expect(cut.evicted.length).toBe(3);
    expect(cut.kept.filter((p) => p.position === 'MF').length).toBe(mfBefore);

    const weakMf = { ...roster.find((p) => p.position === 'MF')!, id: 'mine-mf', ovr: 60 };
    const guarded = normalizeAllBig5ClubsTo16({
      ...winter,
      season: {
        ...season,
        userDepartedSeasonById: { 'mine-mf': 1 },
        aiRosters: { ...season.aiRosters, [club.id]: [...roster, weakMf] },
      },
    });
    expect(guarded.season!.aiRosters[club.id].some((p) => p.id === 'mine-mf')).toBe(true);
    expect(guarded.season!.freeAgentPool!.some((p) => p.id === 'mine-mf')).toBe(false);
  });

  it('클래식은 다른 구단으로 가지 않고 시장에서 사라진다', () => {
    const legend = LEGEND_PLAYERS[0];
    const season = recordUserDeparture(winter.season!, legend.id);
    const next = placeUserDepartedPlayerAtAiClub(season, legend);
    expect(next.freeAgentPool!.some((p) => p.id === legend.id)).toBe(false);
    expect(next.departedPlayerIds).toContain(legend.id);
    expect(next.aiRosters).toBe(season.aiRosters);
  });

  it('스토리 모드의 FA 풀은 기존 동작을 그대로 쓴다', () => {
    const p = squadOf(winter).find((x) => x.position === 'FW')!;
    const s = run(
      { ...winter, storyMode: { cashBudgetM: 10 } as unknown as GameState['storyMode'] },
      { type: 'CASH_RELEASE_PLAYER', payload: { playerId: p.id } },
    );
    expect(s.season!.userDepartedSeasonById).toBeUndefined();
    expect(s.season!.freeAgentPool!.some((x) => x.id === p.id)).toBe(true);
  });
});
