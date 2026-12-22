/**
 * v12.91 review pass on player notes, playstyle lines and the short labels around them.
 * Guards the wording rules the reviewers asked for, not any single sentence.
 */
import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_SQUADS } from '../data/historicalSquadsData';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import legendPlayersRaw from '../data/legendPlayers.json';
import { PLAYSTYLES } from '../data/playstyles';
import { STORY_SCENARIOS } from '../data/story/storyRegistry';
import uclTeamsRaw from '../data/uclTeams.json';
import { getDynastyGrowthLabel } from '../components/dynasty/DynastyBestXiPitch';
import { getPlayerArchetypeProfile } from '../engine/attributeEngine';
import {
  TARGET_GOAL_X,
  createClubhouseDrillWorld,
  stepClubhouseDrillWorld,
} from '../engine/clubhouseDrillEngine';
import type { ClubhouseDrillWorld } from '../engine/clubhouseDrillEngine';
import { CUP_META_BY_LEAGUE } from '../engine/cupEngine';
import { evaluateDynastyHallOfFame } from '../engine/dynastyHallOfFameEngine';
import { createInitialState } from '../store/GameContext';
import type { DynastyGrowthBadge, DynastyPlayerCareerRecord } from '../types/dynasty';
import type { Player } from '../types/player';
import { getDisplayScoutNote } from '../utils/scoutNoteDisplay';

const ACTIVE = activePlayersRaw as unknown as Player[];
const LEGENDS = legendPlayersRaw as unknown as Player[];
const SHOWN = ACTIVE.filter((p) => getDisplayScoutNote(p.scoutNote) !== null);
const byId = (id: string): Player => {
  const hit = ACTIVE.find((p) => p.id === id);
  if (!hit) throw new Error(`missing ${id}`);
  return hit;
};

const CLICHE =
  /강력한|날카로운|왕성한|탁월한|안정적|겸비|보유|제공|폭발적|압도|완벽|철벽|수호신|사령관|파수꾼|엔진|동물적|최상급|월드클래스|역대급|교과서|지배|괴물|파괴자|창출/;

describe('v12.91 active player notes on screen', () => {
  it('uses none of the worn adjectives or report wording', () => {
    for (const p of SHOWN) expect(p.scoutNote, p.name).not.toMatch(CLICHE);
  });

  it('never states a club, a season record or a squad rank that a transfer or a new season breaks', () => {
    const clubs = [...new Set(ACTIVE.map((p) => p.club))];
    for (const p of SHOWN) {
      for (const club of clubs) expect(p.scoutNote.includes(club), `${p.name}: ${p.scoutNote}`).toBe(false);
      expect(p.scoutNote, p.name).not.toMatch(
        /맨시티|레알|바르사|뮌헨|인테르|밀란|첼시|리버풀|맨유|아스널|토트넘|나폴리|유벤투스|PSG|최다|최고|기록|득점왕|주전|주장|캡틴|핵심|이적|시즌/,
      );
    }
  });

  it('writes one action per player: no repeated sentence and no shared opening', () => {
    const notes = SHOWN.map((p) => p.scoutNote);
    expect(new Set(notes).size).toBe(notes.length);
    const openings = new Map<string, string[]>();
    for (const n of notes) {
      const key = n.split(' ').slice(0, 3).join(' ');
      openings.set(key, [...(openings.get(key) ?? []), n]);
    }
    for (const [key, list] of openings) expect(list, key).toHaveLength(1);
  });

  it('stays short enough for one or two lines on a phone', () => {
    for (const p of SHOWN) expect(p.scoutNote.length, p.scoutNote).toBeLessThanOrEqual(32);
  });

  it('keeps quiet about backups with nothing certain to say', () => {
    for (const id of [
      'p-om-blanco',
      'act-1134',
      'p-ang-aholou',
      'p-ang-capelle',
      'p-mal-scastel',
      'p-par-balogh',
      'p-m05-hanche',
    ]) {
      expect(getDisplayScoutNote(byId(id).scoutNote), id).toBeNull();
    }
  });

  it('hides the one sentence shared by every club in uclTeams.json', () => {
    const roster = (uclTeamsRaw as unknown as { roster: Player[] }[]).flatMap((t) => t.roster);
    expect(roster.length).toBeGreaterThan(100);
    for (const p of roster) expect(getDisplayScoutNote(p.scoutNote), p.name).toBeNull();
  });
});

describe('v12.91 playstyle lines', () => {
  const lines = Object.values(PLAYSTYLES).map((s) => s.description);

  it('has 14 different plain lines without the old hype words', () => {
    expect(lines).toHaveLength(14);
    expect(new Set(lines).size).toBe(14);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(line.length, line).toBeLessThanOrEqual(34);
    }
  });

  it('does not say what the archetype line in the same popup already says', () => {
    const words = (s: string) =>
      new Set(
        s
          .replace(/[·,.]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 2),
      );
    // role nouns name the player, not the action
    const nouns = /^(골키퍼|센터백|수비수|공격수|미드필더|윙어|풀백|윙백|10번|9번|수비형|박스)$/;
    for (const p of ACTIVE) {
      const archetype = words(getPlayerArchetypeProfile(p).description);
      for (const id of p.playstyles) {
        const line = PLAYSTYLES[id].description;
        const shared = [...words(line)].filter((w) => archetype.has(w) && !nouns.test(w));
        expect(shared.length, `${p.name}: ${line}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('v12.91 wording in history and story data', () => {
  it('nobody "wins a league" as an object: 리그를/UCL을 우승', () => {
    const wrong = /(리그|컵|UCL|포칼|대회)(을|를) (모두 )?우승/;
    const texts = [
      JSON.stringify(STORY_SCENARIOS),
      JSON.stringify(HISTORICAL_BENCHMARK_TEAMS),
      ...LEGENDS.map((p) => p.scoutNote),
    ];
    for (const t of texts) expect(t).not.toMatch(wrong);
  });

  it('spells Solskjaer the same way in the 98-99 note and in the squad list', () => {
    const squadText = JSON.stringify(HISTORICAL_SQUADS);
    const noteText = JSON.stringify(HISTORICAL_BENCHMARK_TEAMS);
    expect(squadText).toContain('올레 군나르 솔샤르');
    expect(noteText).toContain('솔샤르');
    expect(squadText + noteText).not.toContain('솔셰르');
  });

  it('calls the English cup by the same name on the story list, the history cards and in the season', () => {
    const inSeason = CUP_META_BY_LEAGUE.epl.koreanName;
    expect(inSeason).toBe('FA 컵');
    const english = STORY_SCENARIOS.filter((s) => s.leagueId === 'epl');
    expect(english.length).toBeGreaterThan(0);
    for (const s of english) expect(s.cupLabel, s.id).toBe(inSeason);
    for (const data of [STORY_SCENARIOS, HISTORICAL_BENCHMARK_TEAMS, HISTORICAL_SQUADS]) {
      expect(JSON.stringify(data)).not.toMatch(/FA컵|레지스타/);
    }
    expect(JSON.stringify(STORY_SCENARIOS)).not.toContain('베스트 XI');
    expect(JSON.stringify(ERA_BEST_XI_DREAM_TEAMS)).not.toMatch(/레지스타|교과서/);
  });
});

describe('v12.91 training drill pop-up text', () => {
  const seen = (world: ClubhouseDrillWorld, into: Set<string>) => {
    for (const t of world.floatingTexts) into.add(t.text);
  };

  it('prints plain results without emoji, combo talk or a bonus that hides the real points', () => {
    const state = createInitialState();
    const texts = new Set<string>();

    const rondo = createClubhouseDrillWorld('rondo', state, 12345);
    const mate = rondo.npcs.find((n) => n.id === rondo.activeTargetNpcId)!;
    const def = rondo.npcs.find((n) => n.id === 'rondo_def_0')!;
    def.x = 120;
    def.y = 210;
    const dx = mate.x - rondo.manager.x;
    const dy = mate.y - rondo.manager.y;
    const len = Math.hypot(dx, dy) || 1;
    rondo.manager.facingX = dx / len;
    rondo.manager.facingY = dy / len;
    stepClubhouseDrillWorld(rondo, { moveX: dx / len, moveY: dy / len, kickPressed: true }, 0.016);
    for (let i = 0; i < 60 && rondo.score === 0; i += 1) {
      stepClubhouseDrillWorld(rondo, { moveX: 0, moveY: 0, kickPressed: false }, 0.02);
    }
    seen(rondo, texts);
    // 100 for the pass and 50 for the first touch are one number on screen
    expect(rondo.score).toBe(150);
    expect([...texts]).toContain('원터치 +150');

    rondo.hitstopTimer = 0;
    rondo.respawnTimer = 0;
    rondo.ball.x = def.x + 2;
    rondo.ball.y = def.y + 2;
    rondo.ball.z = 2;
    rondo.ball.lastKickedAt = -5;
    for (let i = 0; i < 500 && !rondo.finished; i += 1) {
      stepClubhouseDrillWorld(rondo, { moveX: 0, moveY: 0, kickPressed: false }, 0.05);
      seen(rondo, texts);
    }

    const target = createClubhouseDrillWorld('target', state, 54321);
    const mannequin = target.mannequins[0];
    const shoot = (x: number, y: number) => {
      target.hitstopTimer = 0;
      target.respawnTimer = 0;
      Object.assign(target.ball, { x, y, z: 4, vx: 360, vy: 0, vz: 12, owner: 'manager', shotResolved: false });
      for (let i = 0; i < 12; i += 1) {
        stepClubhouseDrillWorld(target, { moveX: 0, moveY: 0, kickPressed: false }, 0.02);
        seen(target, texts);
      }
    };
    mannequin.y = target.targetZones.goldIsTop ? 190 : 96;
    shoot(TARGET_GOAL_X - 40, (target.targetZones.goldTop + target.targetZones.goldBottom) / 2);
    mannequin.y = target.targetZones.goldIsTop ? 96 : 190;
    shoot(TARGET_GOAL_X - 30, (target.targetZones.normalTop + target.targetZones.normalBottom) / 2);
    shoot(mannequin.x - 4, mannequin.y);
    for (let i = 0; i < 500 && !target.finished; i += 1) {
      stepClubhouseDrillWorld(target, { moveX: 0, moveY: 0, kickPressed: false }, 0.05);
      seen(target, texts);
    }

    const all = [...texts];
    expect(all).toContain('뺏겼다!');
    expect(all).toContain('마네킹에 막혔다!');
    expect(all).toContain('수비가 한 명 더 붙습니다');
    expect(all).toContain('마네킹이 하나 더 섭니다');
    expect(all.some((t) => /^구석 골! \+\d+$/.test(t))).toBe(true);
    expect(all.some((t) => /^골! \+\d+$/.test(t))).toBe(true);
    for (const t of all) {
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(t).not.toMatch(/콤보|완벽|퍼펙트|초기화|차단|투입/);
    }
  });
});

describe('v12.91 hall of fame badges', () => {
  const record = (
    playerId: string,
    goals: number,
    assists: number,
    avgRating: number,
    clutchHighlight?: string,
  ): DynastyPlayerCareerRecord => {
    const season = {
      apps: 150,
      starts: 148,
      goals,
      assists,
      cleanSheets: 0,
      ratingSum: Number((150 * avgRating).toFixed(2)),
      ratedApps: 150,
      avgRating,
      motm: 14,
    };
    return {
      playerId,
      name: `선수 ${playerId}`,
      position: 'FW',
      primaryPosition: 'ST',
      positions: ['ST'],
      mainPositions: ['ST'],
      nationality: '잉글랜드',
      nationalityCode: 'GB',
      isHomegrownYouth: false,
      ageAtStart: 22,
      ageAtEnd: 25,
      seasonsPresent: [1, 2, 3],
      joinedSeason: 1,
      leftBeforeEnd: false,
      statusAtEnd: 'active',
      initialOvr: 85,
      peakOvr: 88,
      finalOvr: 88,
      ovrGrowth: 3,
      seasonBreakdown: [],
      bySeason: { 1: { season: 1, ...season, ovrStart: 85, ovrEnd: 88 } },
      ...season,
      ...(clutchHighlight ? { clutchPoints: 26, clutchHighlights: [clutchHighlight] } : {}),
    };
  };
  // the rival takes the scoring, assist and rating badges so the big-match badge has room
  const badgeFor = (highlight: string) =>
    evaluateDynastyHallOfFame(
      { hero: record('hero', 90, 30, 7.7, highlight), rival: record('rival', 120, 50, 8.1) },
      { trophyCabinet: [] },
    )
      .top3Players.find((p) => p.record.playerId === 'hero')
      ?.honors.find((h) => h.iconKind === 'clutch_flame')?.label;

  it('names a final only when the goal came in a final', () => {
    expect(badgeFor('S3 UCL 결승 역전 멀티골·MOM')).toBe('결승전 활약');
    expect(badgeFor('S2 컵 결승 결승포')).toBe('결승전 활약');
    // 결승골 = the winning goal, scored here in a semi-final
    expect(badgeFor('S2 컵 4강 극장 결승골')).toBe('큰 경기 활약');
    expect(badgeFor('S1 UCL 8강 역전골')).toBe('역전골');
  });

  it('shows plain growth labels while the stored keys stay as they were', () => {
    const keys: DynastyGrowthBadge[] = ['성골 신화', '언더독의 반란', '폭풍 성장'];
    const labels = keys.map(getDynastyGrowthLabel);
    expect(new Set(labels).size).toBe(3);
    for (const label of labels) expect(label).not.toMatch(/신화|반란|폭풍|성골/);
  });
});
