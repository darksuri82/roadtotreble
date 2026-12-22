/**
 * v12.91.0 2차 심사: 같은 성 구분, 구단 약칭·리그 이름, 팀 스타일 칸, 명예의 전당 카드.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PitchCardName } from '../components/common/PitchCard';
import { ResponsivePlayerName } from '../components/common/ResponsivePlayerName';
import activePlayers from '../data/activePlayers.json';
import { HISTORICAL_BENCHMARK_TEAMS } from '../data/historicalTeams';
import { LEAGUE_SHORT_LABELS } from '../data/leagueShortLabels';
import leagues from '../data/leagues.json';
import { formatPitchPlayerShortName, playerFamilyName, squadCardNames, textWidthUnits } from '../utils/playerShortName';

const COMPONENTS = import.meta.glob('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const src = (name: string) => COMPONENTS[`../components/${name}`]!;

describe('2-critic-7: players who share a family name', () => {
  it('the first name stands in only where the family name is shared', () => {
    const name = squadCardNames(['이냐키 윌리엄스', '니코 윌리엄스', '오이안 산세트', null, undefined]);
    expect(name('이냐키 윌리엄스')).toBe('이냐키');
    expect(name('니코 윌리엄스')).toBe('니코');
    expect(name('오이안 산세트')).toBe('산세트');
    expect(squadCardNames(['니코 윌리엄스', '오이안 산세트'])('니코 윌리엄스')).toBe('윌리엄스');
  });

  it('a player from outside the squad (market candidate) is told apart from the squad too', () => {
    expect(squadCardNames(['라우타로 마르티네스'])('호세프 마르티네스')).toBe('호세프');
  });

  it('name order, one-name players, "Jr." and two equal first names', () => {
    const jp = squadCardNames(['스즈키 자이온', '스즈키 유이토']);
    expect(jp('스즈키 자이온')).toBe('자이온');
    const r9 = squadCardNames(['호나우두 (R9)', '크리스티아누 호나우두']);
    expect(r9('호나우두 (R9)')).toBe('호나우두');
    expect(r9('크리스티아누 호나우두')).toBe('크리스티아누');
    expect(squadCardNames(['비니시우스 주니오르', '카를로스 비니시우스'])('비니시우스 주니오르')).toBe('비니시우스');
    const nicos = squadCardNames(['니코 윌리엄스', '이냐키 윌리엄스', '니코 곤살레스', '페드로 곤살레스']);
    expect(nicos('니코 윌리엄스')).toBe('니코 윌리엄스');
    expect(nicos('니코 곤살레스')).toBe('니코 곤살레스');
    expect(nicos('이냐키 윌리엄스')).toBe('이냐키');
  });

  it('every club in the data: one label per player, unchanged without a clash, short enough for a card', () => {
    const byClub = new Map<string, string[]>();
    for (const p of activePlayers as { name: string; club: string }[]) {
      byClub.set(p.club, [...(byClub.get(p.club) ?? []), p.name]);
    }
    let clashes = 0;
    for (const [club, names] of byClub) {
      const label = squadCardNames(names);
      const unique = [...new Set(names)];
      expect(new Set(unique.map(label)).size, club).toBe(unique.length);
      for (const name of unique) {
        const family = playerFamilyName(name);
        if (unique.filter((n) => playerFamilyName(n) === family).length === 1) expect(label(name)).toBe(family);
        else {
          clashes += 1;
          expect(textWidthUnits(label(name)), `${club} ${name}`).toBeLessThanOrEqual(6);
        }
      }
    }
    expect(clashes).toBeGreaterThanOrEqual(20);
  });

  it('the pitch card shows the label it gets; the phone name uses it only for a shared family name', () => {
    expect(renderToStaticMarkup(createElement(PitchCardName, { name: '니코 윌리엄스', label: '니코' }))).toContain('>니코<');
    expect(renderToStaticMarkup(createElement(PitchCardName, { name: '니코 윌리엄스' }))).toContain('>윌리엄스<');
    const squad = ['니코 윌리엄스', '이냐키 윌리엄스'];
    expect(renderToStaticMarkup(createElement(ResponsivePlayerName, { name: '이냐키 윌리엄스', squad }))).toContain('>이냐키<');
    const alone = renderToStaticMarkup(createElement(ResponsivePlayerName, { name: '안데르 바레네체아', squad: ['안데르 바레네체아'] }));
    expect(alone).toContain(`>${formatPitchPlayerShortName('안데르 바레네체아', 7)}<`);
  });

  it('every pitch passes the squad label to its cards', () => {
    for (const [path, text] of Object.entries(COMPONENTS)) {
      if (path.endsWith('/PitchCard.tsx')) continue;
      for (const card of text.match(/<PitchCardName\b[^>]*>/g) ?? []) expect(card, path).toContain('label={');
      // a list of players goes through squadCardNames; the bare family name cannot tell two of them apart
      expect(text.match(/\{playerFamilyName\(/g), path).toBeNull();
    }
  });
});

describe('2-modes-20 · 2-critic-20: one spelling per club and league', () => {
  it('a historical side wears the short name its club has in the season', () => {
    const shortByClub = new Map(leagues.flatMap((l) => l.clubs.map((c) => [c.name, c.shortName] as const)));
    let compared = 0;
    for (const team of HISTORICAL_BENCHMARK_TEAMS) {
      const club = team.userClub.name.replace(/^\d\d-\d\d /, '');
      const short = shortByClub.get(club);
      if (!short) continue;
      compared += 1;
      expect(team.userClub.shortName, team.userClub.name).toBe(short);
    }
    expect(compared).toBeGreaterThanOrEqual(20);
    expect(HISTORICAL_BENCHMARK_TEAMS.filter((t) => t.userClub.shortName === 'FCB')).toEqual([]);
  });

  it('리그 1 and 개인 기록 are spelled the same everywhere', () => {
    for (const league of leagues) expect(LEAGUE_SHORT_LABELS[league.id as keyof typeof LEAGUE_SHORT_LABELS]).toBe(
      league.id === 'epl' ? 'EPL' : league.koreanName,
    );
    for (const [path, text] of Object.entries(COMPONENTS)) expect(text, path).not.toMatch(/리그1[^0-9]|개인기록/);
    // "리그 1 0" would read as one number
    expect(src('legacy/ManagerCareerBanner.tsx')).toContain('{LEAGUE_SHORT[lid]} {cnt}회');
  });
});

describe('2-critic-10 · 2-critic-11: phone layout', () => {
  it('the detail orders keep the side padding that lets 만들어 넣기 fit a 360px phone', () => {
    const text = src('tactics/TeamStylePanel.tsx');
    const at = text.indexOf('id={`team-style-${axis}-${lv + 1}`}', text.indexOf('team-style-detail-orders'));
    expect(text.slice(at, at + 900)).toMatch(/border px-0\.5 text-\[11px\]/);
  });

  it('hall of fame cards put their lines across the whole card on phones', () => {
    const text = src('legacy/LegacyHubModal.tsx');
    expect(text.match(/col-span-3 mt-1\.5 sm:col-span-1 sm:col-start-2/g)).toHaveLength(2);
  });
});
