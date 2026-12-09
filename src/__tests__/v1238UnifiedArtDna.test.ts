import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FEMALE_HAIR_STYLE_OPTIONS,
  FEMALE_OUTFIT_OPTIONS,
  MALE_HAIR_STYLE_OPTIONS,
  MALE_OUTFIT_OPTIONS,
  SKIN_TONE_OPTIONS,
  getManagerAvatarRects,
  type ManagerExpressionId,
  type ManagerPoseId,
} from '../components/common/PixelManagerAvatar';
import {
  PixelYouthPortraitSvg,
  resolveYouthPortraitTraits,
} from '../components/common/PixelYouthPortraitSvg';
import { PLAYER_BEARD_STYLE_MAP } from '../data/appearances/beards';
import {
  CHAR_SPRITE_H,
  CHAR_SPRITE_W,
  buildCharacterSpriteSheet,
  drawNpcPortraitCanvas,
  drawRestingInjuredNpc,
  resolveAiManagerAppearance,
  resolveManagerAppearance,
  resolvePlayerNpcAppearance,
  type LayeredCharAppearance,
} from '../engine/clubhouseCharacterSprites';
import { ALL_PLAYERS } from '../engine/dataLoader';
import { resolvePlayerAppearance } from '../engine/playerAppearanceEngine';
import { SD_SKIN_RAMPS } from '../engine/sdArtDna';
import {
  SD_HEAD_BOX_H,
  SD_HEAD_BOX_W,
  SdPixelBuffer,
  paintSdHead,
  paintSdHeadBehind,
  sdPlayerHeadPalette,
  type SdHairArtKey,
} from '../engine/sdChibiArt';
import {
  PLAYER_SKIN_PALETTES,
  type PlayerAppearance,
  type PlayerBeardStyleId,
  type PlayerEyeStyleId,
  type PlayerHairColorId,
  type PlayerHairStyleId,
  type PlayerSkinTone,
} from '../types/appearance';
import type { ManagerAvatarConfig, ManagerSkinToneId } from '../types/game';
import type { Player } from '../types/player';

const HAIRS: readonly PlayerHairStyleId[] = [
  'short_neat',
  'two_block',
  'parted',
  'spiky',
  'curly',
  'afro',
  'braids',
  'dreads',
  'long_flow',
  'ponytail',
  'buzz',
  'fade_top',
  'swept_back',
  'bald',
];
const EYES: readonly PlayerEyeStyleId[] = ['normal', 'wide', 'gentle', 'sharp', 'narrow'];
const BEARDS: readonly PlayerBeardStyleId[] = ['none', 'stubble', 'goatee', 'full_beard'];
const SKINS: readonly PlayerSkinTone[] = [1, 2, 3, 4, 5, 6];
const HAIR_COLORS: readonly PlayerHairColorId[] = [
  'black',
  'dark_brown',
  'light_brown',
  'blonde',
  'platinum',
  'ginger',
  'gray',
  'dyed_highlight',
];

// ---------------------------------------------------------------------------
// Pixel-recording canvas mock (fillRect with translate / mirror scale)
// ---------------------------------------------------------------------------

interface RecCanvas {
  width: number;
  height: number;
  pixels: Map<string, string>;
  getContext: () => CanvasRenderingContext2D;
}

function makeRecCanvas(w = 1, h = 1): RecCanvas {
  const pixels = new Map<string, string>();
  let fill = '#000000';
  let a = 1;
  let e = 0;
  let f = 0;
  const stack: [number, number, number][] = [];
  const ctx = {
    imageSmoothingEnabled: true,
    get fillStyle() {
      return fill;
    },
    set fillStyle(v: string) {
      fill = v;
    },
    save: () => stack.push([a, e, f]),
    restore: () => {
      const s = stack.pop();
      if (s) [a, e, f] = s;
    },
    translate: (x: number, y: number) => {
      e += a * x;
      f += y;
    },
    scale: (sx: number) => {
      a *= sx;
    },
    clearRect: (x: number, y: number, rw: number, rh: number) => {
      for (let yy = y; yy < y + rh; yy += 1) for (let xx = x; xx < x + rw; xx += 1) pixels.delete(`${xx},${yy}`);
    },
    fillRect: (x: number, y: number, rw: number, rh: number) => {
      if (!fill.startsWith('#')) return;
      for (let yy = 0; yy < rh; yy += 1) {
        for (let xx = 0; xx < rw; xx += 1) {
          const px = a > 0 ? e + x + xx : e - (x + xx) - 1;
          pixels.set(`${px},${f + y + yy}`, fill);
        }
      }
    },
    drawImage: () => undefined,
  } as unknown as CanvasRenderingContext2D;
  return {
    width: w,
    height: h,
    pixels,
    getContext: () => ctx,
  };
}

function hashPixels(pixels: Map<string, string>): string {
  return [...pixels.entries()].sort(([k1], [k2]) => (k1 < k2 ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join(';');
}

function pixelBounds(pixels: Map<string, string>): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const key of pixels.keys()) {
    const comma = key.indexOf(',');
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

function pixelsOf(canvas: HTMLCanvasElement): Map<string, string> {
  return (canvas as unknown as RecCanvas).pixels;
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => makeRecCanvas() });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function findPlayer(id: string, fallback: Partial<Player>): Player {
  return (
    ALL_PLAYERS.find((p) => p.id === id) ??
    ({ id, nationalityCode: 'GB', position: 'MF', age: 28, ...fallback } as Player)
  );
}

function npcWithLook(look: PlayerAppearance, id = 'v1238-npc'): LayeredCharAppearance {
  const base = resolvePlayerNpcAppearance({
    player: findPlayer(id, {}),
    clubPrimary: '#c8102e',
    clubSecondary: '#ffffff',
    roleTag: 'starter',
    isAcademyYouth: false,
  });
  return {
    ...base,
    appearance: look,
    heightTier: look.height,
    playerHairStyle: look.hairStyle,
    playerHairColor: look.hairColor,
    eyeStyle: look.eyeStyle,
    beardStyle: look.beardStyle,
  };
}

function look(over: Partial<PlayerAppearance>): PlayerAppearance {
  return {
    height: 'M',
    skin: 2,
    hairStyle: 'short_neat',
    hairColor: 'dark_brown',
    eyeStyle: 'normal',
    beardStyle: 'none',
    ...over,
  };
}

function frontFrameHash(app: LayeredCharAppearance): string {
  const sheet = buildCharacterSpriteSheet(app);
  expect(sheet).not.toBeNull();
  return hashPixels(pixelsOf(sheet!.frames.down[0]));
}

describe('v12.38.0 unified SD art DNA — clubhouse, avatar, portraits, academy', () => {
  it('1. real bearded players carry beardStyle from the appearance DB into the clubhouse NPC', () => {
    for (const id of ['cls-10s-rw-01', 'leg-df-05', 'act-492'] as const) {
      expect(PLAYER_BEARD_STYLE_MAP[id]).toBe('full_beard');
      const app = resolvePlayerNpcAppearance({
        player: findPlayer(id, { age: 32, position: 'FW' }),
        clubPrimary: '#c8102e',
        clubSecondary: '#ffffff',
        roleTag: 'starter',
        isAcademyYouth: false,
      });
      expect(app.beardStyle).toBe('full_beard');
      expect(app.appearance?.beardStyle).toBe('full_beard');
    }
    // teen fallback players stay clean-shaven
    const teen = resolvePlayerNpcAppearance({
      player: { id: 'hg-youth-v1238', nationalityCode: 'ES', position: 'MF', age: 17 } as Player,
      clubPrimary: '#10b981',
      clubSecondary: '#ffffff',
      roleTag: 'starter',
      isAcademyYouth: true,
    });
    expect(teen.beardStyle).toBe('none');
  });

  it('2. every hair x eye x beard x skin head paints in all three views on the 16x14 box', () => {
    const keys = new Set<string>();
    for (const hair of HAIRS) {
      for (const eye of EYES) {
        for (const beard of BEARDS) {
          for (const skin of SKINS) {
            for (const view of ['front', 'side', 'back'] as const) {
              const buf = new SdPixelBuffer(24, 28);
              const spec = { view, hair, eye, beard, pal: sdPlayerHeadPalette(skin, HAIR_COLORS[skin]) };
              paintSdHeadBehind(buf, 4, 4, spec);
              paintSdHead(buf, 4, 4, spec);
              buf.outline();
              const runs = buf.toRuns();
              expect(runs.length).toBeGreaterThan(SD_HEAD_BOX_H);
              if (view === 'front' && skin === 2) keys.add(JSON.stringify(runs));
            }
          }
        }
      }
    }
    // hair x eye x beard all produce distinct front heads
    expect(keys.size).toBe(HAIRS.length * EYES.length * BEARDS.length);
    expect(SD_HEAD_BOX_W).toBe(16);
  });

  it('3. clubhouse walk sheets: 4 dirs x 4 frames, 28x40, distinct per beard / eye / hair', () => {
    expect(CHAR_SPRITE_W).toBe(28);
    expect(CHAR_SPRITE_H).toBe(40);
    const byBeard = new Set(BEARDS.map((b) => frontFrameHash(npcWithLook(look({ beardStyle: b, skin: 3 })))));
    expect(byBeard.size).toBe(BEARDS.length);
    const byEye = new Set(EYES.map((e) => frontFrameHash(npcWithLook(look({ eyeStyle: e })))));
    expect(byEye.size).toBe(EYES.length);
    const byHair = new Set(HAIRS.map((h) => frontFrameHash(npcWithLook(look({ hairStyle: h })))));
    expect(byHair.size).toBe(HAIRS.length);

    // sweep every look dimension across heights, GK / academy / bib kits
    HAIRS.forEach((hairStyle, i) => {
      const app = npcWithLook(
        look({
          hairStyle,
          eyeStyle: EYES[i % EYES.length],
          beardStyle: BEARDS[i % BEARDS.length],
          skin: SKINS[i % SKINS.length],
          hairColor: HAIR_COLORS[i % HAIR_COLORS.length],
          height: (['S', 'M', 'L'] as const)[i % 3],
        }),
      );
      const variants: LayeredCharAppearance[] = [
        app,
        { ...app, isGk: true, topMain: '#eab308' },
        { ...app, isAcademyYouth: true },
        { ...app, bibAccent: '#a855f7', topAccent: '#a855f7' },
      ];
      for (const v of variants) {
        const sheet = buildCharacterSpriteSheet(v);
        expect(sheet).not.toBeNull();
        for (const dir of ['down', 'up', 'left', 'right'] as const) {
          expect(sheet!.frames[dir]).toHaveLength(4);
          for (const frame of sheet!.frames[dir]) {
            const px = pixelsOf(frame);
            expect(px.size).toBeGreaterThan(200);
            const b = pixelBounds(px);
            expect(b.minX).toBeGreaterThanOrEqual(0);
            expect(b.maxX).toBeLessThan(CHAR_SPRITE_W);
            expect(b.minY).toBeGreaterThanOrEqual(0);
            expect(b.maxY).toBeLessThan(CHAR_SPRITE_H);
          }
        }
      }
    });
  });

  it('4. faces use the shared SD skin ramps (not the legacy 3-tone palettes)', () => {
    for (const skin of SKINS) {
      const px = new Set(
        pixelsOf(buildCharacterSpriteSheet(npcWithLook(look({ skin, hairStyle: 'bald' })))!.frames.down[0]).values(),
      );
      const ramp = SD_SKIN_RAMPS[skin];
      expect(px.has(ramp.base)).toBe(true);
      expect(px.has(ramp.sh)).toBe(true);
      expect(px.has(ramp.hi)).toBe(true);
      const legacy = PLAYER_SKIN_PALETTES[skin].base;
      if (![ramp.hi, ramp.base, ramp.sh, ramp.deep].includes(legacy)) expect(px.has(legacy)).toBe(false);
    }
    // manager skin swatches sit on the same ramps
    const toneMap: Record<ManagerSkinToneId, PlayerSkinTone> = { light: 1, peach: 2, warm: 3, tan: 4, deep: 5 };
    for (const opt of SKIN_TONE_OPTIONS) {
      const ramp = SD_SKIN_RAMPS[toneMap[opt.id]];
      expect(opt.base).toBe(ramp.base);
      expect(opt.shadow).toBe(ramp.sh);
      expect(opt.highlight).toBe(ramp.hi);
      const rects = getManagerAvatarRects({
        avatar: { gender: 'male', skinTone: opt.id, hairStyle: 'bald', hairColor: 'black', outfit: 'classic_suit' },
      });
      expect(rects.rects.some((r) => r.fill === ramp.base)).toBe(true);
    }
  });

  it('5. managers (indoor / outdoor, male / female, every hair + outfit) and the tunnel coach bake', () => {
    const combos: Partial<ManagerAvatarConfig>[] = [];
    for (const hair of MALE_HAIR_STYLE_OPTIONS) {
      for (const outfit of MALE_OUTFIT_OPTIONS) combos.push({ gender: 'male', skinTone: 'warm', hairStyle: hair.id, hairColor: 'black', outfit: outfit.id });
    }
    for (const hair of FEMALE_HAIR_STYLE_OPTIONS) {
      for (const outfit of FEMALE_OUTFIT_OPTIONS) combos.push({ gender: 'female', skinTone: 'light', hairStyle: hair.id, hairColor: 'blonde', outfit: outfit.id });
    }
    const outdoorHashes = new Set<string>();
    combos.forEach((avatar, i) => {
      for (const outdoor of [false, true]) {
        if (outdoor && i % 3 !== 0) continue;
        const app = resolveManagerAppearance({ avatar, clubPrimary: '#1d4ed8', clubSecondary: '#fde047', isOutdoorTracksuit: outdoor });
        const sheet = buildCharacterSpriteSheet(app);
        expect(sheet).not.toBeNull();
        expect(sheet!.frames.left).toHaveLength(4);
        if (outdoor) outdoorHashes.add(hashPixels(pixelsOf(sheet!.frames.down[0])));
      }
    });
    expect(outdoorHashes.size).toBeGreaterThan(10);

    const coach = resolveAiManagerAppearance({ name: 'Opponent Coach', clubPrimary: '#6cabdd', clubSecondary: '#1c2c5b' });
    const coachSheet = buildCharacterSpriteSheet(coach);
    expect(coachSheet).not.toBeNull();
    // walking frames differ (no frozen walk)
    const walk = coachSheet!.frames.right.map((c) => hashPixels(pixelsOf(c)));
    expect(new Set(walk).size).toBeGreaterThanOrEqual(3);
  });

  it('6. dialogue portraits, tunnel portraits and the injured bed render as close-ups', () => {
    const apps: LayeredCharAppearance[] = [
      resolvePlayerNpcAppearance({
        player: findPlayer('cls-10s-rw-01', { age: 32 }),
        clubPrimary: '#c8102e',
        clubSecondary: '#ffffff',
        roleTag: 'starter',
        isAcademyYouth: false,
      }),
      npcWithLook(look({ hairStyle: 'afro', skin: 6, hairColor: 'black', eyeStyle: 'wide' })),
      resolveManagerAppearance({
        avatar: { gender: 'female', skinTone: 'peach', hairStyle: 'twintail', hairColor: 'ash_pink', outfit: 'female_coat_scarf' },
        clubPrimary: '#10b981',
        clubSecondary: '#f8fafc',
        isOutdoorTracksuit: false,
      }),
      resolveAiManagerAppearance({ name: 'Coach', clubPrimary: '#ffffff', clubSecondary: '#00529f' }),
    ];
    const portraitHashes = new Set<string>();
    for (const app of apps) {
      for (const [w, h] of [[56, 64], [42, 48], [56, 56]] as const) {
        const canvas = makeRecCanvas(w, h);
        drawNpcPortraitCanvas(canvas as unknown as HTMLCanvasElement, app);
        expect(canvas.pixels.size).toBeGreaterThan(w * h * 0.35);
        const b = pixelBounds(canvas.pixels);
        expect(b.maxX).toBeLessThan(w);
        expect(b.maxY).toBeLessThan(h);
        if (w === 56 && h === 64) portraitHashes.add(hashPixels(canvas.pixels));
      }
      const bed = makeRecCanvas(64, 32);
      drawRestingInjuredNpc(bed.getContext(), app, 10, 4, 1.2);
      expect(bed.pixels.size).toBeGreaterThan(120);
    }
    expect(portraitHashes.size).toBe(apps.length);

    // bearded close-up keeps the beard (hair-ramp pixels under the mouth line)
    const salah = apps[0];
    const bearded = makeRecCanvas(56, 64);
    drawNpcPortraitCanvas(bearded as unknown as HTMLCanvasElement, salah);
    const shaved = makeRecCanvas(56, 64);
    drawNpcPortraitCanvas(shaved as unknown as HTMLCanvasElement, { ...salah, beardStyle: 'none' });
    expect(hashPixels(bearded.pixels)).not.toBe(hashPixels(shaved.pixels));
  });

  it('7. avatar rects keep the 28x34 contract for every expression and pose', () => {
    const expressions: ManagerExpressionId[] = ['default', 'cheer_grin', 'smug_wink', 'cool_shades', 'crying_wail', 'dizzy_shock', 'fierce_glare'];
    const poses: ManagerPoseId[] = ['default', 'arms_up_cheer', 'fist_pump', 'arms_crossed_smug', 'hands_on_head_despair'];
    const seen = new Set<string>();
    for (const gender of ['male', 'female'] as const) {
      const avatar: Partial<ManagerAvatarConfig> =
        gender === 'male'
          ? { gender, skinTone: 'tan', hairStyle: 'cap', hairColor: 'black', outfit: 'team_polo' }
          : { gender, skinTone: 'deep', hairStyle: 'braid', hairColor: 'emerald', outfit: 'female_trench' };
      for (const expression of expressions) {
        for (const pose of poses) {
          const sprite = getManagerAvatarRects({ avatar, expression, pose, clubPrimaryColor: '#7c3aed', clubSecondaryColor: '#fde047' });
          expect(sprite.width).toBe(28);
          expect(sprite.height).toBe(34);
          for (const r of sprite.rects) {
            expect(r.x + r.w).toBeLessThanOrEqual(28);
            expect(r.y).toBeLessThan(34);
          }
          seen.add(JSON.stringify(sprite.rects));
        }
      }
    }
    expect(seen.size).toBe(2 * expressions.length * poses.length);
  });

  it('8. academy portrait shares the clubhouse look of the same youth', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `hg-youth-v1238-${i}`);
    const nats = ['GB-ENG', 'ES', 'KR', 'NG', 'BR', 'NO'];
    const hairSeen = new Set<SdHairArtKey>();
    ids.forEach((id, i) => {
      const nat = nats[i % nats.length];
      const traits = resolveYouthPortraitTraits(id, nat, 'MF', 18);
      const expected = resolvePlayerAppearance({ id, nationalityCode: nat, position: 'MF', age: 18 });
      expect(traits.appearance).toEqual(expected);
      expect(traits.skin.base).toBe(SD_SKIN_RAMPS[expected.skin].base);
      hairSeen.add(expected.hairStyle);
      const html = renderToStaticMarkup(
        createElement(PixelYouthPortraitSvg, { playerId: id, nationalityCode: nat, position: i % 7 === 0 ? 'GK' : 'MF', isBreakthrough: i % 5 === 0 }),
      );
      expect(html).toContain('shape-rendering="crispEdges"');
      expect(html).toContain(SD_SKIN_RAMPS[expected.skin].base);
    });
    expect(hairSeen.size).toBeGreaterThanOrEqual(5);
  });
});
