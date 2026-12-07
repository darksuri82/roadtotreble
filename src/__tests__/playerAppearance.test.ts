import { describe, expect, it } from 'vitest';
import activePlayersData from '../data/activePlayers.json';
import {
  EPL_APPEARANCES,
  LALIGA_APPEARANCES,
  PLAYER_APPEARANCE_MAP,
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

const allDbPlayers = [...activePlayers, ...legendPlayers, ...uclPlayers];
const allDbPlayerById = new Map<string, Player>(
  allDbPlayers.map((p) => [p.id, p]),
);

const validHeights = new Set<string>(PLAYER_HEIGHT_TIERS);
const validSkins = new Set<number>(PLAYER_SKIN_TONES);
const validHairStyles = new Set<string>(PLAYER_HAIR_STYLE_IDS);
const validHairColors = new Set<string>(PLAYER_HAIR_COLOR_IDS);
const validEyeStyles = new Set<string>(PLAYER_EYE_STYLE_IDS);

describe('Player Unique Appearance System (v12.24.0)', () => {
  it('1) All PLAYER_APPEARANCE_MAP keys exist in activePlayers, legendPlayers, or uclTeams with zero orphans or cross-file duplicates', () => {
    const mapKeys = Object.keys(PLAYER_APPEARANCE_MAP);
    expect(mapKeys.length).toBeGreaterThan(0);

    for (const id of mapKeys) {
      expect(allDbPlayerById.has(id)).toBe(true);
    }

    const eplKeys = new Set(Object.keys(EPL_APPEARANCES));
    const laKeys = new Set(Object.keys(LALIGA_APPEARANCES));
    const uclLegKeys = new Set(Object.keys(UCL_AND_LEGENDS_APPEARANCES));

    for (const id of eplKeys) {
      expect(laKeys.has(id)).toBe(false);
      expect(uclLegKeys.has(id)).toBe(false);
      expect(allDbPlayerById.get(id)?.leagueId).toBe('epl');
    }
    for (const id of laKeys) {
      expect(uclLegKeys.has(id)).toBe(false);
      expect(allDbPlayerById.get(id)?.leagueId).toBe('laliga');
    }
    expect(mapKeys.length).toBe(eplKeys.size + laKeys.size + uclLegKeys.size);
  });

  it('2) Curated count is >= 550 across EPL / LaLiga / UCL+Legends, covers all targets, and all entries use valid schema values', () => {
    const eplCount = Object.keys(EPL_APPEARANCES).length;
    const laCount = Object.keys(LALIGA_APPEARANCES).length;
    const uclLegCount = Object.keys(UCL_AND_LEGENDS_APPEARANCES).length;
    const totalCount = Object.keys(PLAYER_APPEARANCE_MAP).length;

    expect(eplCount).toBeGreaterThanOrEqual(260);
    expect(laCount).toBeGreaterThanOrEqual(220);
    expect(uclLegCount).toBeGreaterThanOrEqual(200);
    expect(totalCount).toBeGreaterThanOrEqual(550);

    // 100% coverage of EPL OVR >= 78, LaLiga OVR >= 78, all Legends, and all UCL 16-club players
    for (const p of activePlayers) {
      if ((p.leagueId === 'epl' || p.leagueId === 'laliga') && p.ovr >= 78) {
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

  it('3) Deterministic fallback engine generates valid, repeatable, position- & region-aware appearances for unregistered & youth players', () => {
    const unregisteredBundesliga = activePlayers.filter(
      (p) => p.leagueId === 'bundesliga' && !hasCuratedPlayerAppearance(p.id),
    );
    expect(unregisteredBundesliga.length).toBeGreaterThan(300);

    for (const p of unregisteredBundesliga.slice(0, 60)) {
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

  it('4) Representative star spot checks reflect real-world physical & hairstyle traits', () => {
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

    const yamal = resolvePlayerAppearance(allDbPlayerById.get('act-004')!);
    expect(yamal.height).toBe('S');
    expect(yamal.hairStyle).toBe('curly');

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
