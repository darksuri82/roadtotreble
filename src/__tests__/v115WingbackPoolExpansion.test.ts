import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import {
  ACTIVE_PLAYERS,
  ALL_CLUBS_WITH_LEAGUE,
  buildAiClubSquad16,
  LEGEND_PLAYERS,
  PLAYER_BY_ID_MAP,
} from '../engine/dataLoader';
import { pickClubCandidatesForSlot, spinClubRoulette } from '../engine/draftEngine';
import { generateYouthAcademyCandidates } from '../engine/offseasonEngine';
import { evaluatePositionFit, getLineForSubPosition } from '../engine/positionEngine';
import type { FormationId } from '../types/game';
import type { Player, SubPosition } from '../types/player';

const WIDE_FOUR: SubPosition[] = ['LWB', 'RWB', 'LM', 'RM'];
const BACK_THREE: FormationId[] = [
  '3-5-2',
  '3-4-3',
  '3-4-2-1',
  '3-3-3-1',
  '3-5-2-dm',
  '3-2-4-1',
];

function createSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function countMain(pool: Player[], sub: SubPosition): number {
  return pool.filter((p) => p.mainPositions.includes(sub)).length;
}

function mustGet(id: string): Player {
  const p = PLAYER_BY_ID_MAP.get(id);
  if (!p) throw new Error(`missing player ${id}`);
  return p;
}

describe('v11.5 LWB / RWB / LM / RM 풀 확장', () => {
  it('(a) 네 포지션 주포지션 인원이 최소 기준을 넘고, 96개 구단 모두 자연 적합 자원을 1명 이상 보유한다', () => {
    // v11.4.3 기준: 현역 LWB 87 / RWB 84 / LM 99 / RM 85, 클래식 LWB 4 / RWB 3 / LM 2 / RM 4
    expect(countMain(ACTIVE_PLAYERS, 'LWB')).toBeGreaterThanOrEqual(150);
    expect(countMain(ACTIVE_PLAYERS, 'RWB')).toBeGreaterThanOrEqual(150);
    expect(countMain(ACTIVE_PLAYERS, 'LM')).toBeGreaterThanOrEqual(160);
    expect(countMain(ACTIVE_PLAYERS, 'RM')).toBeGreaterThanOrEqual(160);

    expect(countMain(LEGEND_PLAYERS, 'LWB')).toBeGreaterThanOrEqual(6);
    expect(countMain(LEGEND_PLAYERS, 'RWB')).toBeGreaterThanOrEqual(4);
    expect(countMain(LEGEND_PLAYERS, 'LM')).toBeGreaterThanOrEqual(4);
    expect(countMain(LEGEND_PLAYERS, 'RM')).toBeGreaterThanOrEqual(5);

    expect(ALL_CLUBS_WITH_LEAGUE).toHaveLength(96);
    for (const { club } of ALL_CLUBS_WITH_LEAGUE) {
      const squad = ACTIVE_PLAYERS.filter((p) => p.club === club.name);
      for (const sub of WIDE_FOUR) {
        expect(countMain(squad, sub), `${club.name} ${sub}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('(a) 데이터 구조 불변식: 주/부 포지션 중복 없음, 대분류(position)는 첫 주포지션 라인과 일치', () => {
    for (const p of [...ACTIVE_PLAYERS, ...LEGEND_PLAYERS]) {
      expect(new Set(p.mainPositions).size, `${p.name} main dup`).toBe(p.mainPositions.length);
      expect(
        p.secondaryPositions.some((s) => p.mainPositions.includes(s)),
        `${p.name} secondary overlaps main`,
      ).toBe(false);
    }
    for (const p of ACTIVE_PLAYERS) {
      expect(getLineForSubPosition(p.mainPositions[0]), `${p.name} line`).toBe(p.position);
    }
  });

  it('(b) 대표 윙백은 LWB/RWB가 첫 주포지션이면서 LB/RB에서도 패널티가 없다', () => {
    const leftStars: Array<[string, string]> = [
      ['act-013', '누누 멘데스'],
      ['act-085', '알폰소 데이비스'],
      ['act-046', '알레한드로 그리말도'],
      ['act-0011', '밀로시 케르케즈'],
      ['act-0003', '라얀 아이트누리'],
      ['act-286', '데스티니 우도기'],
      ['act-207', '안토니 로빈슨'],
      ['act-148', '안드레아 캄비아소'],
    ];
    const rightStars: Array<[string, string]> = [
      ['act-012', '아슈라프 하키미'],
      ['act-081', '제레미 프림퐁'],
      ['act-145', '페드로 포로'],
      ['act-083', '덴젤 둠프리스'],
      ['act-291', '다니엘 무뇨스'],
      ['act-283', '말로 귀스토'],
    ];
    for (const [id, name] of leftStars) {
      const p = mustGet(id);
      expect(p.name).toBe(name);
      expect(p.mainPositions[0], name).toBe('LWB');
      expect(evaluatePositionFit(p, 'LWB').penalty, `${name} LWB`).toBe(0);
      expect(evaluatePositionFit(p, 'LB').penalty, `${name} LB`).toBe(0);
    }
    for (const [id, name] of rightStars) {
      const p = mustGet(id);
      expect(p.name).toBe(name);
      expect(p.mainPositions[0], name).toBe('RWB');
      expect(evaluatePositionFit(p, 'RWB').penalty, `${name} RWB`).toBe(0);
      expect(evaluatePositionFit(p, 'RB').penalty, `${name} RB`).toBe(0);
    }

    // 대분류가 MF/FW인 선수는 첫 주포지션을 유지한 채 LWB를 주포지션에 추가 (기존 포지션 0 패널티 유지)
    const dimarco = mustGet('act-047');
    expect(dimarco.name).toBe('페데리코 디마르코');
    for (const sub of ['LWB', 'LM', 'LW'] as SubPosition[]) {
      expect(evaluatePositionFit(dimarco, sub).penalty, `디마르코 ${sub}`).toBe(0);
    }
    expect(evaluatePositionFit(dimarco, 'LB').penalty).toBe(-3);
    const dorgu = mustGet('act-0032');
    for (const sub of ['LWB', 'LB', 'LW', 'LM'] as SubPosition[]) {
      expect(evaluatePositionFit(dorgu, sub).penalty, `도르구 ${sub}`).toBe(0);
    }
    const estupinan = mustGet('act-293');
    for (const sub of ['LWB', 'LB', 'LM'] as SubPosition[]) {
      expect(evaluatePositionFit(estupinan, sub).penalty, `에스투피냔 ${sub}`).toBe(0);
    }
  });

  it('(b) 클래식 윙백·측면 미드필더 아이콘의 포지션이 실제 역할과 맞는다', () => {
    const byName = (name: string): Player => {
      const p = LEGEND_PLAYERS.find((l) => l.name === name);
      if (!p) throw new Error(`missing classic ${name}`);
      return p;
    };
    const mainFit = (name: string, subs: SubPosition[]) => {
      const p = byName(name);
      for (const sub of subs) {
        expect(evaluatePositionFit(p, sub).penalty, `${name} ${sub}`).toBe(0);
      }
    };
    mainFit('호베르투 카를루스', ['LB', 'LWB']);
    mainFit('카푸', ['RB', 'RWB']);
    mainFit('마르셀루', ['LB', 'LWB']);
    mainFit('다니 알베스', ['RB', 'RWB']);
    mainFit('애슐리 콜', ['LB', 'LWB']);
    mainFit('안드레아스 브레메', ['LB', 'LWB', 'RB']);
    mainFit('하비에르 사네티', ['RB', 'RWB', 'CDM']);
    mainFit('다비드 알라바', ['LB', 'LWB', 'CB', 'CDM']);
    mainFit('데이비드 베컴', ['RM', 'RW']);
    mainFit('루이스 피구', ['RW', 'RM']);
    mainFit('라이언 긱스', ['LW', 'LM']);
    mainFit('박지성', ['CM', 'LM', 'RM', 'LW', 'RW']);
    mainFit('가레스 베일', ['RW', 'LW', 'LM']);
    // 풀백 정체성 유지: 람·말디니는 윙백에서 부포지션(-3)
    expect(evaluatePositionFit(byName('필립 람'), 'RWB').penalty).toBe(-3);
    expect(evaluatePositionFit(byName('파올로 말디니'), 'LWB').penalty).toBe(-3);
  });

  it('(c) 96개 구단 모두 쓰리백 포메이션의 윙백 슬롯과 4-4-2 측면 슬롯에 자연 적합 후보를 제시한다', () => {
    const rng = createSeededRng(7);
    const wideSlots: Array<{ formationId: FormationId; sub: SubPosition }> = [];
    for (const formationId of [...BACK_THREE, '4-4-2' as FormationId]) {
      for (const slot of FORMATIONS[formationId].slots) {
        if (WIDE_FOUR.includes(slot.subPosition)) {
          wideSlots.push({ formationId, sub: slot.subPosition });
        }
      }
    }
    // 3-2-4-1은 윙백 슬롯이 없고(LW/RW), 나머지 쓰리백 5종은 LWB·RWB를 쓴다
    expect(wideSlots.filter((s) => s.sub === 'LWB')).toHaveLength(5);
    expect(wideSlots.filter((s) => s.sub === 'RWB')).toHaveLength(5);

    for (const sub of WIDE_FOUR) {
      for (const { club, leagueId } of ALL_CLUBS_WITH_LEAGUE) {
        const candidates = pickClubCandidatesForSlot({
          club,
          leagueId,
          targetSub: sub,
          targetBroad: getLineForSubPosition(sub),
          excludeIds: new Set<string>(),
          activePool: ACTIVE_PLAYERS,
          count: 3,
          rng,
        });
        expect(candidates).toHaveLength(3);
        const natural = candidates.filter(
          (p) => !p.isGenerated && evaluatePositionFit(p, sub).penalty === 0,
        );
        expect(natural.length, `${club.name} ${sub}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('(c) 쓰리백 포메이션 11인 드래프트를 반복해도 윙백 슬롯마다 자연 적합 카드가 안정적으로 나온다', () => {
    const rng = createSeededRng(2026);
    let wideSpins = 0;
    let wideSpinsWithNatural = 0;
    let wideReels = 0;
    let wideReelsWithNatural = 0;

    for (const formationId of BACK_THREE) {
      const formation = FORMATIONS[formationId];
      for (let run = 0; run < 12; run += 1) {
        const picked = new Set<string>();
        for (const slot of formation.slots) {
          const reels = spinClubRoulette(slot.subPosition, slot.position, picked, {
            legendRate: 0,
            rng,
          });
          expect(reels).toHaveLength(3);
          const isWide = slot.subPosition === 'LWB' || slot.subPosition === 'RWB';
          let best: Player | null = null;
          let spinHasNatural = false;
          for (const reel of reels) {
            const naturalInReel = reel.candidates.some(
              (p) => evaluatePositionFit(p, slot.subPosition).penalty === 0,
            );
            if (isWide) {
              wideReels += 1;
              if (naturalInReel) wideReelsWithNatural += 1;
            }
            if (naturalInReel) spinHasNatural = true;
            for (const p of reel.candidates) {
              const eff = evaluatePositionFit(p, slot.subPosition).effectiveOvr;
              if (!best || eff > evaluatePositionFit(best, slot.subPosition).effectiveOvr) {
                best = p;
              }
            }
          }
          if (isWide) {
            wideSpins += 1;
            if (spinHasNatural) wideSpinsWithNatural += 1;
          }
          if (best) picked.add(best.id);
        }
        expect(picked.size).toBe(11);
      }
    }

    // 5개 포메이션 × 12회 × 윙백 2슬롯 = 120 스핀 / 360 릴
    expect(wideSpins).toBe(120);
    expect(wideSpinsWithNatural).toBe(wideSpins);
    expect(wideReelsWithNatural / wideReels).toBeGreaterThanOrEqual(0.97);
  });

  it('(d) 96개 구단 모두 유효한 16인 스쿼드를 구성하고, 쓰리백 구단은 윙백 슬롯을 주포지션 선수로 채운다', () => {
    for (const { club, leagueId } of ALL_CLUBS_WITH_LEAGUE) {
      const squad = buildAiClubSquad16({ club, leagueId });
      expect(squad.starters, club.name).toHaveLength(11);
      expect(squad.all16, club.name).toHaveLength(16);
      expect(new Set(squad.all16.map((p) => p.id)).size, club.name).toBe(16);
      expect(squad.starters.filter((p) => p.position === 'GK'), club.name).toHaveLength(1);

      const formation = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];
      formation.slots.forEach((slot, idx) => {
        if (slot.subPosition !== 'LWB' && slot.subPosition !== 'RWB') return;
        const starter = squad.starters[idx];
        expect(starter.isGenerated ?? false, `${club.name} ${slot.label}`).toBe(false);
        expect(
          evaluatePositionFit(starter, slot.subPosition).penalty,
          `${club.name} ${slot.label} ${starter.name}`,
        ).toBe(0);
      });
    }
  });

  it('(d) 측면 자원은 기존 LB/RB/LW/RW 활용도를 잃지 않는다 (윙백↔풀백, 측면 미드↔윙어 최대 -3)', () => {
    const pairs: Array<[SubPosition, SubPosition]> = [
      ['LWB', 'LB'],
      ['RWB', 'RB'],
      ['LM', 'LW'],
      ['RM', 'RW'],
    ];
    for (const p of ACTIVE_PLAYERS) {
      for (const [added, original] of pairs) {
        if (!p.mainPositions.includes(added)) continue;
        expect(
          evaluatePositionFit(p, original).penalty,
          `${p.name} ${original}`,
        ).toBeGreaterThanOrEqual(-3);
      }
    }
  });

  it('유스 아카데미가 LWB / RWB / LM / RM 원석을 의미 있는 비중으로 배출한다', () => {
    const rng = createSeededRng(115);
    const counts = new Map<SubPosition, number>();
    let total = 0;
    for (let i = 0; i < 400; i += 1) {
      const candidates = generateYouthAcademyCandidates({
        leagueId: 'epl',
        userClubName: '아스널',
        squad: [],
        managerTraitId: null,
        seasonNumber: 2,
        rng,
      });
      for (const c of candidates) {
        const main = c.player.mainPositions[0];
        expect(getLineForSubPosition(main)).toBe(c.player.position);
        counts.set(main, (counts.get(main) ?? 0) + 1);
        total += 1;
      }
    }
    for (const sub of WIDE_FOUR) {
      expect((counts.get(sub) ?? 0) / total, sub).toBeGreaterThanOrEqual(0.02);
    }
    const wideShare = WIDE_FOUR.reduce((sum, sub) => sum + (counts.get(sub) ?? 0), 0) / total;
    // 빈 스쿼드라 1번 슬롯은 항상 GK → 나머지 2슬롯 기준 기대 비중 약 14%
    expect(wideShare).toBeGreaterThanOrEqual(0.1);
    expect(wideShare).toBeLessThanOrEqual(0.4);
  });
});
