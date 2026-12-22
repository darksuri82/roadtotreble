import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GoalEventLine } from '../components/common/GoalEventNames';
import { formatPitchCardName } from '../components/dynasty/DynastyBestXiPitch';
import { CupBracketView } from '../components/league/CupBracketView';
import { stripCardName } from '../components/league/LiveStarterStrip';
import { UclBracketTree } from '../components/ucl/UclBracketTree';
import { FORMATION_LIST } from '../data/formations';
import type { CupMatchNode, DomesticCupState } from '../types/cup';
import type { Club, MatchEvent, MatchResult } from '../types/league';
import type { UclKnockoutTie } from '../types/ucl';
import { NAME_TAG_HEIGHT, nameTagWidth, placeNameTags } from '../utils/nameTagLayout';
import {
  PITCH_CARD_COL_GAP,
  PITCH_CARD_POINTS,
  PITCH_CARD_ROW_GAP,
  pitchCardPoint,
  pitchMinHeightClass,
} from '../utils/pitchCardLayout';
import { formatPitchPlayerShortName, pitchCardNameSizeClass, playerFamilyName, textWidthUnits } from '../utils/playerShortName';

const COMPONENTS = import.meta.glob<string>('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const src = (path: string): string => {
  const text = COMPONENTS[`../components/${path}`];
  expect(text, path).toBeTruthy();
  return text;
};

const club = (id: string, name: string): Club =>
  ({ id, name, shortName: id.toUpperCase(), primaryColor: '#123456', secondaryColor: '#ffffff' }) as Club;

/** Every pitch that draws player cards by formation. */
const PITCH_SOURCES = [
  'common/PitchBoard.tsx',
  'league/OpponentPitchView.tsx',
  'league/SeasonSummary.tsx',
  'dynasty/DynastyBestXiPitch.tsx',
  'multiplayer/PreKickoffRevealModal.tsx',
  'multiplayer/league/MpLeagueSeasonSummary.tsx',
  'multiplayer/league/MpLeagueTransferModal.tsx',
];

describe('v12.91 review: pitch cards never cover each other', () => {
  it('every formation has a card point per slot, and any two are a card apart', () => {
    expect(Object.keys(PITCH_CARD_POINTS).sort()).toEqual(FORMATION_LIST.map((f) => f.id).sort());
    for (const formation of FORMATION_LIST) {
      const points = formation.slots.map((_, i) => pitchCardPoint(formation.id, i));
      expect(PITCH_CARD_POINTS[formation.id]).toHaveLength(11);
      points.forEach((a, i) => {
        // half a card stays inside the pitch on every side
        expect(a.x, `${formation.id} #${i}`).toBeGreaterThanOrEqual(12);
        expect(a.x, `${formation.id} #${i}`).toBeLessThanOrEqual(88);
        points.slice(i + 1).forEach((b, k) => {
          const apart =
            Math.abs(a.x - b.x) >= PITCH_CARD_COL_GAP - 1e-9 || Math.abs(a.y - b.y) >= PITCH_CARD_ROW_GAP - 1e-9;
          expect(apart, `${formation.id} #${i} / #${i + 1 + k}`).toBe(true);
        });
      });
    }
  });

  it('a card with its tag fits the row gap at the smallest pitch height, with 0, 1 or 2 extra lines', () => {
    for (const extra of [0, 1, 2]) {
      const [small, large] = [...pitchMinHeightClass(extra).matchAll(/min-h-\[(\d+)px\]/g)].map((m) => Number(m[1]));
      expect((small! * PITCH_CARD_ROW_GAP) / 100).toBeGreaterThanOrEqual(48 + 11 + extra * 13 - 0.5);
      expect((large! * PITCH_CARD_ROW_GAP) / 100).toBeGreaterThanOrEqual(53 + 11 + extra * 13 - 0.5);
    }
  });

  it('the display points keep the shape of the tactic: same lines from keeper to striker', () => {
    for (const formation of FORMATION_LIST) {
      expect(pitchCardPoint(formation.id, 0).y).toBeGreaterThan(85);
      for (const [i, slot] of formation.slots.entries()) {
        const p = pitchCardPoint(formation.id, i);
        if (slot.x < 35) expect(p.x, `${formation.id} #${i}`).toBeLessThan(50);
        if (slot.x > 65) expect(p.x, `${formation.id} #${i}`).toBeGreaterThan(50);
      }
    }
  });

  it('all pitches share the points and the card parts, and keep their stacking to themselves', () => {
    for (const path of PITCH_SOURCES) {
      const text = src(path);
      expect(text, path).toContain('pitchCardPoint(');
      expect(text, path).toContain('pitchMinHeightClass(');
      expect(text, path).toContain('PITCH_NODE_CLASS');
      expect(text, path).toContain('isolate @container');
    }
    // the 46px strip that waited empty over the pitch is gone
    expect(src('common/PitchBoard.tsx')).not.toContain('h-[46px]" aria-hidden');
  });

  it('the league pick screen shows the small pitch card', () => {
    const text = src('league/LeagueSelect.tsx');
    const at = text.indexOf('<PitchBoard');
    expect(text.slice(at, text.indexOf('/>', at))).toMatch(/\bcompact\b/);
  });
});

describe('v12.91 review: one family-name rule', () => {
  it('keeps particles and drops "Jr."', () => {
    const cases: Record<string, string> = {
      '마르턴 더 론': '더 론',
      '프렝키 더 용': '더 용',
      '미키 판 더 펜': '판 더 펜',
      '케빈 더 브라위너': '더 브라위너',
      '비니시우스 주니오르': '비니시우스',
      '랑달 콜로 무아니': '콜로 무아니',
      '에밀 스미스 로우': '스미스 로우',
      '페드루 네투': '네투',
      '엘링 홀란': '홀란',
      '스즈키 자이온': '스즈키',
      '파올로 말디니 (90s)': '말디니',
      로드리: '로드리',
    };
    for (const [full, short] of Object.entries(cases)) expect(playerFamilyName(full), full).toBe(short);
  });

  it('never leaves one syllable or a bare particle', () => {
    expect(playerFamilyName('루크 쇼')).toBe('루크 쇼');
    expect(playerFamilyName('요나탄 타')).toBe('요나탄 타');
    for (const name of ['마르턴 더 론', '프렝키 더 용', '미키 판 더 펜', '루크 쇼', '비니시우스 주니오르']) {
      for (const max of [4, 6, 7, 8]) {
        const short = formatPitchPlayerShortName(name, max);
        expect(short.length, `${name} ${max}`).toBeGreaterThan(1);
        expect(['주니오르', '론', '용', '펜', '쇼']).not.toContain(short);
      }
    }
  });

  it('every short-name helper answers with the same rule', () => {
    for (const name of ['미키 판 더 펜', '파올로 말디니', '비니시우스 주니오르', '루크 쇼']) {
      expect(stripCardName(name)).toBe(playerFamilyName(name));
      expect(formatPitchCardName(name).displayName).toBe(playerFamilyName(name));
    }
    for (const text of Object.values(COMPONENTS)) {
      expect(text).not.toMatch(/function (shortPitchName|shortPlayerName|lastName)\b/);
    }
  });

  it('a name up to six syllables stays at 11px on a pitch card', () => {
    expect(textWidthUnits('흐라벤베르흐')).toBe(6);
    for (const name of ['홀란', '바레네체아', '흐라벤베르흐']) expect(pitchCardNameSizeClass(name)).toContain('text-[11px]');
  });
});

describe('v12.91 review: bracket tags stand beside the score', () => {
  const clubs = [club('aaa', '에이 FC'), club('bbb', '비 FC')];
  const cup = (node: Partial<CupMatchNode>, extraTime: unknown): DomesticCupState =>
    ({
      meta: { leagueId: 'epl', id: 'fa', name: 'FA Cup', koreanName: 'FA 컵', accentColor: '#fff' },
      triggerRounds: [8, 16, 24, 32],
      participantIds: [],
      currentStage: 'qf',
      pendingStage: null,
      rounds: {
        r16: [
          {
            id: 'n1',
            stage: 'r16',
            matchIndex: 0,
            homeTeamId: 'aaa',
            awayTeamId: 'bbb',
            played: true,
            result: { homeGoals: 1, awayGoals: 1, extraTime } as unknown as MatchResult,
            ...node,
          },
        ],
        qf: [],
        sf: [],
        final: [],
      },
      userEliminatedAt: null,
      championTeamId: null,
      completed: false,
    }) as DomesticCupState;

  it('cup: "PK n" on both lines, "연장" on the winner only, nothing on top of a number', () => {
    const pens = renderToStaticMarkup(
      createElement(CupBracketView, {
        cup: cup({ winnerId: 'bbb' }, { penalties: { homePenGoals: 3, awayPenGoals: 4 } }),
        clubs,
      }),
    );
    expect(pens).toContain('PK 3');
    expect(pens).toContain('PK 4');
    expect(pens).not.toMatch(/absolute right-2 -top-2/);
    const et = renderToStaticMarkup(createElement(CupBracketView, { cup: cup({ winnerId: 'aaa' }, {}), clubs }));
    expect(et.match(/>연장</g)).toHaveLength(1);
    expect(et.indexOf('에이 FC')).toBeLessThan(et.indexOf('>연장<'));
    expect(et.indexOf('>연장<')).toBeLessThan(et.indexOf('비 FC'));
  });

  it('Champions League: shoot-out, extra time and first-leg notes sit in the team lines', () => {
    const leg = { homeGoals: 1, awayGoals: 1 } as MatchResult;
    const html = (tie: Partial<UclKnockoutTie>) =>
      renderToStaticMarkup(
        createElement(UclBracketTree, {
          ucl: {
            stage: 'qf',
            knockoutLeg: 1,
            championTeamId: null,
            ties: {
              playoff: [],
              r16: [],
              qf: [
                { id: 't', stage: 'qf', tieIndex: 0, teamAId: 'aaa', teamBId: 'bbb', aggTeamA: 2, aggTeamB: 2, winnerId: 'bbb', leg1: leg, leg2: leg, ...tie },
              ],
              sf: [],
              final: [],
            },
          },
          clubsById: { aaa: clubs[0]!, bbb: clubs[1]! },
        }),
      );
    const pens = html({ decidedBy: 'penalties', penaltyScoreA: 3, penaltyScoreB: 4 });
    expect(pens).toContain('>PK 3<');
    expect(pens).toContain('>PK 4<');
    expect(pens).not.toMatch(/absolute right-2 -top-2/);
    expect(html({ decidedBy: 'et' })).toContain('>연장<');
    expect(html({ decidedBy: 'regular', leg2: undefined, winnerId: null })).toContain('>1차전<');
  });
});

describe('v12.91 review: names in narrow places', () => {
  it('the live role strip puts the position over an uncut family name', () => {
    const text = src('tactics/LiveRoleQuickPanel.tsx');
    expect(text.indexOf('{e.slotLabel}')).toBeLessThan(text.indexOf('{cardName(e.player.name)}'));
    expect(text).toMatch(/whitespace-nowrap[^>]*>\s*\{cardName\(e\.player\.name\)\}/);
  });

  it('set-piece takers stand one per line', () => {
    expect(src('tactics/PlayerTacticsPanel.tsx')).toContain('grid grid-cols-1 gap-1');
  });

  it('the assist says what it is right before the name', () => {
    const line = (event: object): string =>
      renderToStaticMarkup(
        createElement(GoalEventLine, {
          event: { type: 'goal', scorerId: 'p2', scorerName: '파티', ...event } as unknown as MatchEvent,
          minute: '13',
          side: 'home',
          minuteClass: '',
          scorerClass: '',
          assistClass: '',
          onSelectPlayer: () => {},
        }),
      );
    expect(line({ assistId: 'p1', assistName: '추키' }).replace(/<[^>]*>/g, '')).toBe('13파티도움 추키');
    expect(line({}).replace(/<[^>]*>/g, '')).toBe('13파티');
  });

  it('the candidate card has no text under 11px', () => {
    expect(src('common/PlayerCard.tsx')).not.toMatch(/text-\[(?:[0-9](?:\.\d+)?)px\]/);
  });

  it('name tags in a room keep clear of buttons and each other, and one without room hides', () => {
    const row = NAME_TAG_HEIGHT + 1;
    const names = ['로날드 아라우호', '대니얼 밸러드', '뱅자맹 파바르', '아르센 쿠아시'].map(playerFamilyName);
    const tags = names.map((name, i) => ({
      id: name,
      cx: 100 + i * 14,
      top: 100,
      width: nameTagWidth(name),
      offsets: [0, row, -row, row * 2, row * 3],
    }));
    const button = { left: 60, right: 140, top: 102, bottom: 112 };
    const moves = placeNameTags(tags, [button]);
    const rects = tags
      .filter((t) => moves.get(t.id) !== null)
      .map((t) => {
        const top = t.top + (moves.get(t.id) ?? 0);
        return { left: t.cx - t.width / 2, right: t.cx + t.width / 2, top, bottom: top + NAME_TAG_HEIGHT };
      });
    expect(rects.length).toBe(tags.length);
    const all = [button, ...rects];
    all.forEach((a, i) =>
      all.slice(i + 1).forEach((b) => {
        expect(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top).toBe(false);
      }),
    );
    expect(placeNameTags([{ ...tags[0]!, offsets: [0] }], [button]).get(names[0]!)).toBeNull();
  });
});
