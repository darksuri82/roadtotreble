import { describe, expect, it } from 'vitest';
import activePlayersData from '../data/activePlayers.json';
import {
  BUNDESLIGA_APPEARANCES,
  EPL_APPEARANCES,
  LALIGA_APPEARANCES,
  LIGUE1_APPEARANCES,
  PLAYER_APPEARANCE_MAP,
  SERIEA_APPEARANCES,
  UCL_AND_LEGENDS_APPEARANCES,
} from '../data/appearances';
import legendPlayersData from '../data/legendPlayers.json';
import uclTeamsData from '../data/uclTeams.json';
import {
  getCharacterHeadTopOffset,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
} from '../engine/clubhouseCharacterSprites';
import {
  generateFallbackPlayerAppearance,
  getPlayerAppearanceVisualTokens,
  hasCuratedPlayerAppearance,
  resolvePlayerAppearance,
} from '../engine/playerAppearanceEngine';
import {
  PLAYER_EYE_STYLE_IDS,
  PLAYER_HAIR_COLOR_IDS,
  PLAYER_HAIR_COLOR_PALETTES,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_PIXEL_METRICS,
  PLAYER_HEIGHT_TIERS,
  PLAYER_SKIN_PALETTES,
  PLAYER_SKIN_TONES,
} from '../types/appearance';
import type { Player } from '../types/player';

interface UclTeamJsonEntry {
  roster: Player[];
}

const activePlayers = activePlayersData as Player[];
const legendPlayers = legendPlayersData as Player[];
const uclTeams = uclTeamsData as UclTeamJsonEntry[];
const uclPlayers = uclTeams.flatMap((t) => t.roster);

const activePlayerById = new Map<string, Player>(
  activePlayers.map((p) => [p.id, p]),
);
const legendAndUclIdSet = new Set<string>([
  ...legendPlayers.map((p) => p.id),
  ...uclPlayers.map((p) => p.id),
]);

const allDbPlayers = [...activePlayers, ...legendPlayers, ...uclPlayers];
const allDbPlayerById = new Map<string, Player>(
  allDbPlayers.map((p) => [p.id, p]),
);

const validHeights = new Set<string>(PLAYER_HEIGHT_TIERS);
const validSkins = new Set<number>(PLAYER_SKIN_TONES);
const validHairStyles = new Set<string>(PLAYER_HAIR_STYLE_IDS);
const validHairColors = new Set<string>(PLAYER_HAIR_COLOR_IDS);
const validEyeStyles = new Set<string>(PLAYER_EYE_STYLE_IDS);

describe('Player Unique Appearance System (v12.25.0)', () => {
  it('1) All PLAYER_APPEARANCE_MAP keys exist in activePlayers, legendPlayers, or uclTeams with zero orphans, zero cross-file duplicates, and 100% league alignment across all 6 files', () => {
    const mapKeys = Object.keys(PLAYER_APPEARANCE_MAP);
    expect(mapKeys.length).toBeGreaterThan(0);

    for (const id of mapKeys) {
      expect(allDbPlayerById.has(id)).toBe(true);
    }

    const leagueFiles = [
      { leagueId: 'epl', map: EPL_APPEARANCES },
      { leagueId: 'laliga', map: LALIGA_APPEARANCES },
      { leagueId: 'bundesliga', map: BUNDESLIGA_APPEARANCES },
      { leagueId: 'seriea', map: SERIEA_APPEARANCES },
      { leagueId: 'ligue1', map: LIGUE1_APPEARANCES },
    ] as const;

    const seen = new Set<string>();
    let sumCount = 0;

    for (const { leagueId, map } of leagueFiles) {
      const keys = Object.keys(map);
      sumCount += keys.length;
      for (const id of keys) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
        expect(activePlayerById.get(id)?.leagueId).toBe(leagueId);
      }
    }

    const uclLegKeys = Object.keys(UCL_AND_LEGENDS_APPEARANCES);
    sumCount += uclLegKeys.length;
    for (const id of uclLegKeys) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      expect(activePlayerById.has(id)).toBe(false);
      expect(legendAndUclIdSet.has(id)).toBe(true);
    }

    expect(mapKeys.length).toBe(sumCount);
    expect(seen.size).toBe(mapKeys.length);
  });

  it('2) Curated count is >= 1,300 across all 5 major leagues + UCL + Legends, covers 100% of OVR 78+ across all 5 leagues, and all entries use valid schema values', () => {
    const eplCount = Object.keys(EPL_APPEARANCES).length;
    const laCount = Object.keys(LALIGA_APPEARANCES).length;
    const buliCount = Object.keys(BUNDESLIGA_APPEARANCES).length;
    const serieACount = Object.keys(SERIEA_APPEARANCES).length;
    const ligue1Count = Object.keys(LIGUE1_APPEARANCES).length;
    const uclLegCount = Object.keys(UCL_AND_LEGENDS_APPEARANCES).length;
    const totalCount = Object.keys(PLAYER_APPEARANCE_MAP).length;

    expect(eplCount).toBeGreaterThanOrEqual(350);
    expect(laCount).toBeGreaterThanOrEqual(260);
    expect(buliCount).toBeGreaterThanOrEqual(220);
    expect(serieACount).toBeGreaterThanOrEqual(260);
    expect(ligue1Count).toBeGreaterThanOrEqual(200);
    expect(uclLegCount).toBeGreaterThanOrEqual(270);
    expect(totalCount).toBeGreaterThanOrEqual(1300);

    // 100% coverage of all 5 major leagues OVR >= 78, all Legends, and all UCL 16-club players
    const targetLeagues = new Set([
      'epl',
      'laliga',
      'bundesliga',
      'seriea',
      'ligue1',
    ]);
    for (const p of activePlayers) {
      if (targetLeagues.has(p.leagueId) && p.ovr >= 78) {
        expect(hasCuratedPlayerAppearance(p.id)).toBe(true);
      }
    }
    for (const leg of legendPlayers) {
      expect(hasCuratedPlayerAppearance(leg.id)).toBe(true);
    }
    for (const uclP of uclPlayers) {
      expect(hasCuratedPlayerAppearance(uclP.id)).toBe(true);
    }

    for (const [, app] of Object.entries(PLAYER_APPEARANCE_MAP)) {
      expect(validHeights.has(app.height)).toBe(true);
      expect(validSkins.has(app.skin)).toBe(true);
      expect(validHairStyles.has(app.hairStyle)).toBe(true);
      expect(validHairColors.has(app.hairColor)).toBe(true);
      expect(validEyeStyles.has(app.eyeStyle)).toBe(true);
      expect(PLAYER_SKIN_PALETTES[app.skin]).toBeDefined();
      expect(PLAYER_HAIR_COLOR_PALETTES[app.hairColor]).toBeDefined();
      expect(PLAYER_HEIGHT_PIXEL_METRICS[app.height]).toBeDefined();
    }
  });

  it('3) Deterministic fallback engine generates valid, repeatable, position- & region-aware appearances for unregistered lower-rotation & youth players', () => {
    const unregisteredActive = activePlayers.filter(
      (p) => !hasCuratedPlayerAppearance(p.id),
    );
    expect(unregisteredActive.length).toBeGreaterThan(400);

    for (const p of unregisteredActive) {
      expect(p.ovr).toBeLessThan(78);
    }

    const stride = Math.max(1, Math.floor(unregisteredActive.length / 60));
    const sample = unregisteredActive.filter((_, idx) => idx % stride === 0).slice(0, 60);
    for (const p of sample) {
      const a1 = resolvePlayerAppearance(p);
      const a2 = resolvePlayerAppearance(p);
      expect(a1).toEqual(a2);
      expect(validHeights.has(a1.height)).toBe(true);
      expect(validSkins.has(a1.skin)).toBe(true);
      expect(validHairStyles.has(a1.hairStyle)).toBe(true);
      expect(validHairColors.has(a1.hairColor)).toBe(true);
      expect(validEyeStyles.has(a1.eyeStyle)).toBe(true);
    }

    // Synthetic Homegrown Youth Academy player determinism
    const youthPlayer: Player = {
      id: 'youth-homegrown-s1-01',
      name: '김성골',
      position: 'FW',
      mainPositions: ['LW'],
      secondaryPositions: ['RW'],
      ovr: 76,
      nationality: '대한민국',
      nationalityCode: 'KR',
      leagueId: 'epl',
      club: '아스널',
      att: 78,
      mid: 73,
      def: 46,
      stamina: 82,
      playstyles: ['inverted_winger'],
      scoutNote: '아카데미 유스',
      isLegend: false,
      isHomegrownYouth: true,
      age: 17,
    };
    const y1 = resolvePlayerAppearance(youthPlayer);
    const y2 = generateFallbackPlayerAppearance(youthPlayer);
    expect(y1).toEqual(y2);
    expect([1, 2, 3]).toContain(y1.skin);
    expect(['black', 'dark_brown']).toContain(y1.hairColor);

    // Position height weighting sanity check: GK/CB skew 'L', LW/RW skew 'S'/'M'
    const gkCbSample = activePlayers
      .filter((p) => p.mainPositions[0] === 'GK' || p.mainPositions[0] === 'CB')
      .slice(0, 120);
    const wingerSample = activePlayers
      .filter((p) => p.mainPositions[0] === 'LW' || p.mainPositions[0] === 'RW')
      .slice(0, 120);
    const gkCbTall = gkCbSample.filter(
      (p) => generateFallbackPlayerAppearance(p).height === 'L',
    ).length;
    const wingerTall = wingerSample.filter(
      (p) => generateFallbackPlayerAppearance(p).height === 'L',
    ).length;
    const gkCbShort = gkCbSample.filter(
      (p) => generateFallbackPlayerAppearance(p).height === 'S',
    ).length;
    const wingerShort = wingerSample.filter(
      (p) => generateFallbackPlayerAppearance(p).height === 'S',
    ).length;
    expect(gkCbTall).toBeGreaterThan(wingerTall);
    expect(wingerShort).toBeGreaterThan(gkCbShort);
  });

  it('4) Representative star spot checks reflect real-world physical & hairstyle traits across all 5 leagues + Phase 1 height fixes', () => {
    const haaland = resolvePlayerAppearance(allDbPlayerById.get('act-006')!);
    expect(haaland.height).toBe('L');
    expect(haaland.hairColor).toBe('blonde');
    expect(['ponytail', 'long_flow']).toContain(haaland.hairStyle);

    const saliba = resolvePlayerAppearance(allDbPlayerById.get('act-014')!);
    expect(saliba.height).toBe('L');
    expect(saliba.skin).toBeGreaterThanOrEqual(4);

    const vanDijk = resolvePlayerAppearance(allDbPlayerById.get('act-025')!);
    expect(vanDijk.height).toBe('L');
    expect(vanDijk.hairStyle).toBe('ponytail');

    const vanDijkLegend = resolvePlayerAppearance(
      allDbPlayerById.get('cls-10s-cb-01')!,
    );
    expect(vanDijkLegend.height).toBe('L');
    expect(vanDijkLegend.hairStyle).toBe('ponytail');

    const courtois = resolvePlayerAppearance(allDbPlayerById.get('act-010')!);
    expect(courtois.height).toBe('L');

    const lewandowski = resolvePlayerAppearance(
      allDbPlayerById.get('leg-fw-10')!,
    );
    expect(lewandowski.height).toBe('L');

    const pedri = resolvePlayerAppearance(allDbPlayerById.get('act-022')!);
    expect(pedri.height).toBe('S');

    // Phase 1 height boundary calibrations
    const yamal = resolvePlayerAppearance(allDbPlayerById.get('act-004')!);
    expect(yamal.height).toBe('M');
    expect(yamal.hairStyle).toBe('curly');

    const bardghji = resolvePlayerAppearance(allDbPlayerById.get('act-0268')!);
    expect(bardghji.height).toBe('S');

    const bouaddi = resolvePlayerAppearance(allDbPlayerById.get('act-507')!);
    expect(bouaddi.height).toBe('L');

    const mitoma = resolvePlayerAppearance(allDbPlayerById.get('act-243')!);
    expect(mitoma.height).toBe('S');
    expect(mitoma.eyeStyle).toBe('narrow');

    const messi = resolvePlayerAppearance(allDbPlayerById.get('leg-fw-01')!);
    expect(messi.height).toBe('S');

    const vini = resolvePlayerAppearance(allDbPlayerById.get('act-016')!);
    expect(vini.skin).toBeGreaterThanOrEqual(4);
    expect(['braids', 'dreads']).toContain(vini.hairStyle);

    const saka = resolvePlayerAppearance(allDbPlayerById.get('act-027')!);
    expect(saka.skin).toBeGreaterThanOrEqual(4);

    const zidane = resolvePlayerAppearance(allDbPlayerById.get('leg-mf-03')!);
    expect(zidane.hairStyle).toBe('bald');

    const robben = resolvePlayerAppearance(
      allDbPlayerById.get('cls-10s-rw-02')!,
    );
    expect(robben.hairStyle).toBe('bald');

    const gullit = resolvePlayerAppearance(
      allDbPlayerById.get('cls-80s-mf-01')!,
    );
    expect(gullit.height).toBe('L');
    expect(gullit.hairStyle).toBe('dreads');

    const son = resolvePlayerAppearance(allDbPlayerById.get('leg-fw-09')!);
    expect(son.hairStyle).toBe('two_block');
    expect(son.eyeStyle).toBe('narrow');

    const leeKangIn = resolvePlayerAppearance(allDbPlayerById.get('act-155')!);
    expect(leeKangIn.height).toBe('S');
    expect(leeKangIn.hairStyle).toBe('two_block');
    expect(leeKangIn.eyeStyle).toBe('narrow');

    // Bundesliga spot checks
    const kane = resolvePlayerAppearance(allDbPlayerById.get('act-002')!);
    expect(kane.height).toBe('L');
    expect(kane.hairColor).toBe('blonde');

    const olise = resolvePlayerAppearance(allDbPlayerById.get('act-017')!);
    expect(olise.height).toBe('M');
    expect(olise.skin).toBeGreaterThanOrEqual(4);
    expect(olise.hairStyle).toBe('braids');

    const kimMinJae = resolvePlayerAppearance(allDbPlayerById.get('act-096')!);
    expect(kimMinJae.height).toBe('L');
    expect(kimMinJae.hairStyle).toBe('two_block');
    expect(kimMinJae.eyeStyle).toBe('narrow');

    const neuer = resolvePlayerAppearance(allDbPlayerById.get('act-134')!);
    const neuerLegend = resolvePlayerAppearance(allDbPlayerById.get('cls-10s-gk-01')!);
    expect(neuer.height).toBe('L');
    expect(neuer.hairColor).toBe('blonde');
    expect(neuer.height).toBe(neuerLegend.height);
    expect(neuer.hairColor).toBe(neuerLegend.hairColor);

    // Serie A spot checks
    const lautaro = resolvePlayerAppearance(allDbPlayerById.get('act-018')!);
    expect(lautaro.height).toBe('S');

    const bastoni = resolvePlayerAppearance(allDbPlayerById.get('act-026')!);
    expect(bastoni.height).toBe('L');

    const barella = resolvePlayerAppearance(allDbPlayerById.get('act-032')!);
    expect(barella.height).toBe('S');

    const maignan = resolvePlayerAppearance(allDbPlayerById.get('act-074')!);
    expect(maignan.height).toBe('L');
    expect(maignan.skin).toBeGreaterThanOrEqual(5);
    expect(maignan.hairStyle).toBe('buzz');

    const rabiot = resolvePlayerAppearance(allDbPlayerById.get('act-0537')!);
    expect(rabiot.height).toBe('L');
    expect(rabiot.hairStyle).toBe('long_flow');

    const modric = resolvePlayerAppearance(allDbPlayerById.get('act-106')!);
    const modricLegend = resolvePlayerAppearance(allDbPlayerById.get('cls-10s-cm-01')!);
    expect(modric.height).toBe('S');
    expect(modric.hairStyle).toBe('long_flow');
    expect(modric).toEqual(modricLegend);

    const kdb = resolvePlayerAppearance(allDbPlayerById.get('act-050')!);
    const kdbLegend = resolvePlayerAppearance(allDbPlayerById.get('cls-10s-cam-01')!);
    expect(kdb.height).toBe('M');
    expect(kdb.hairColor).toBe('ginger');
    expect(kdb).toEqual(kdbLegend);

    const vanja = resolvePlayerAppearance(allDbPlayerById.get('act-0520')!);
    expect(vanja.height).toBe('L');
    expect(vanja.hairStyle).toBe('bald');

    // Ligue 1 spot checks
    const vitinha = resolvePlayerAppearance(allDbPlayerById.get('act-007')!);
    expect(vitinha.height).toBe('S');

    const dembele = resolvePlayerAppearance(allDbPlayerById.get('act-005')!);
    expect(dembele.height).toBe('M');
    expect(dembele.skin).toBeGreaterThanOrEqual(5);

    const kvara = resolvePlayerAppearance(allDbPlayerById.get('act-009')!);
    expect(kvara.height).toBe('M');
    expect(kvara.hairStyle).toBe('curly');

    const joaoNeves = resolvePlayerAppearance(allDbPlayerById.get('act-044')!);
    expect(joaoNeves.height).toBe('S');

    const giroud = resolvePlayerAppearance(allDbPlayerById.get('act-492')!);
    expect(giroud.height).toBe('L');
    expect(giroud.hairStyle).toBe('swept_back');

    const minamino = resolvePlayerAppearance(allDbPlayerById.get('act-1159')!);
    expect(minamino.height).toBe('S');
    expect(minamino.eyeStyle).toBe('narrow');

    const ueda = resolvePlayerAppearance(allDbPlayerById.get('act-493')!);
    expect(ueda.height).toBe('M');
    expect(ueda.eyeStyle).toBe('narrow');
  });

  it('5) Chibi sprite appearance resolver integrates height S/M/L metrics, palettes, matchdayKit, and manager compatibility', () => {
    const haaland = allDbPlayerById.get('act-006')!;
    const pedri = allDbPlayerById.get('act-022')!;

    const haalandSprite = resolvePlayerNpcAppearance({
      player: haaland,
      clubPrimary: '#6cabdd',
      clubSecondary: '#ffffff',
      roleTag: 'star',
      isAcademyYouth: false,
    });
    const pedriSprite = resolvePlayerNpcAppearance({
      player: pedri,
      clubPrimary: '#a50044',
      clubSecondary: '#004d98',
      roleTag: 'focused',
      isAcademyYouth: false,
      matchdayKit: true,
    });

    expect(haalandSprite.isPlayerKit).toBe(true);
    expect(haalandSprite.heightTier).toBe('L');
    expect(haalandSprite.playerHairStyle).toBe('ponytail');
    expect(haalandSprite.playerHairColor).toBe('blonde');

    expect(pedriSprite.isPlayerKit).toBe(true);
    expect(pedriSprite.heightTier).toBe('S');
    expect(pedriSprite.bibAccent).toBeNull();

    // Ground-anchored head offset strictly preserves S < M < L height separation
    expect(getCharacterHeadTopOffset('S')).toBeLessThan(
      getCharacterHeadTopOffset('M'),
    );
    expect(getCharacterHeadTopOffset('M')).toBeLessThan(
      getCharacterHeadTopOffset('L'),
    );

    const tokens = getPlayerAppearanceVisualTokens(haalandSprite.appearance!);
    expect(tokens.heightScale).toBe(1.08);
    expect(tokens.skin.base).toBe(PLAYER_SKIN_PALETTES[1].base);
    expect(tokens.hair.base).toBe(PLAYER_HAIR_COLOR_PALETTES.blonde.base);

    // Manager appearance remains untouched
    const mgr = resolveManagerAppearance({
      avatar: {
        gender: 'female',
        skinTone: 'light',
        hairStyle: 'long_wave',
        hairColor: 'silver',
        outfit: 'female_knit_skirt',
      },
      clubPrimary: '#dc2626',
      clubSecondary: '#ffffff',
      isOutdoorTracksuit: false,
    });
    expect(mgr.isPlayerKit).toBe(false);
    expect(mgr.heightTier).toBe('M');
    expect(mgr.isSkirtOrDress).toBe(true);
  });
});
