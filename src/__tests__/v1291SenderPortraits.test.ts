import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import portraitComponentSrc from '../components/common/PixelSenderPortrait.tsx?raw';
import { PixelSenderPortrait } from '../components/common/PixelSenderPortrait';
import portraitEngineSrc from '../engine/phonePortraitPixels.ts?raw';
import {
  PHONE_PORTRAIT_CACHE_MAX,
  PHONE_PORTRAIT_CELL,
  PHONE_PORTRAIT_CHANNELS,
  PHONE_PORTRAIT_COLOR_LIMIT,
  PHONE_PORTRAIT_MOODS,
  PHONE_PORTRAIT_PLAYER_CELL,
  PHONE_PORTRAIT_PLAYER_COLOR_LIMIT,
  getPhonePortraitArt,
  phonePortraitCacheSize,
  resolvePhonePortraitChannel,
  type PhonePortraitArt,
} from '../engine/phonePortraitPixels';
import { HERO_CELL, heroFrameGrid, renderHeroFrame } from '../engine/pitchHeroSpriteRig';
import { PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from '../engine/pitchPixelSprites';
import type { PixelGrid } from '../engine/pixelGrid';
import {
  PLAYER_BEARD_STYLE_IDS,
  PLAYER_HAIR_STYLE_IDS,
  PLAYER_HEIGHT_TIERS,
  PLAYER_SKIN_TONES,
  makePlayerAppearance,
} from '../types/appearance';
import type { PhoneChannelId } from '../types/managerPhone';

const SEEDS = ['리버풀', 'FC 바르셀로나', '김민수', 'p_1024', ''];

/** Share of the pitch figure's pixels found in the portrait at the crop where they line up best. */
function bestCropMatch(art: PhonePortraitArt, pitch: PixelGrid): number {
  let best = 0;
  for (let y0 = 0; y0 <= 24; y0 += 1) {
    for (let x0 = 12; x0 <= HERO_CELL - art.size - 12; x0 += 1) {
      let drawn = 0;
      let same = 0;
      for (let i = 0; i < art.cells.length; i += 1) {
        if (art.cells[i] === null) continue; // the rounded corners
        const c = pitch.get(x0 + (i % art.size), y0 + Math.floor(i / art.size));
        if (!c) continue;
        drawn += 1;
        if (c === art.cells[i]) same += 1;
      }
      // head and shoulders, not an empty corner of the cell
      if (drawn > 900) best = Math.max(best, same / drawn);
    }
  }
  return best;
}

function diff(a: PhonePortraitArt, b: PhonePortraitArt): number {
  return a.cells.reduce((n, c, i) => n + (c === b.cells[i] ? 0 : 1), 0);
}

describe('v12.91 sender portraits on the phone', () => {
  it('every channel wears six moods that stay apart by 20 pixels or more', () => {
    for (const channel of PHONE_PORTRAIT_CHANNELS.filter((c) => c !== 'player' && c !== 'captain')) {
      for (const seed of SEEDS) {
        const arts = PHONE_PORTRAIT_MOODS.map((mood) => getPhonePortraitArt({ channel, seed, mood }));
        for (let i = 0; i < arts.length; i += 1) {
          for (let j = i + 1; j < arts.length; j += 1) {
            const label = `${channel}/${seed}/${PHONE_PORTRAIT_MOODS[i]}-${PHONE_PORTRAIT_MOODS[j]}`;
            expect(diff(arts[i], arts[j]), label).toBeGreaterThanOrEqual(20);
          }
        }
      }
    }
  });

  it('a player is a crop of the frame he stands in on the match pitch, pixel for pixel', () => {
    PLAYER_HAIR_STYLE_IDS.forEach((hair, i) => {
      const height = PLAYER_HEIGHT_TIERS[i % PLAYER_HEIGHT_TIERS.length];
      const skin = PLAYER_SKIN_TONES[i % PLAYER_SKIN_TONES.length];
      const beard = PLAYER_BEARD_STYLE_IDS[i % PLAYER_BEARD_STYLE_IDS.length];
      const look = {
        id: `p_${i}`,
        isGk: i % 5 === 0,
        appearance: makePlayerAppearance(height, skin, hair, 'black', 'normal', beard),
        kitSecondary: '#f6eb61',
      };
      const spec = resolveSdCharacterSpec({
        appearance: look.appearance,
        kitPrimary: '#c8102e',
        kitSecondary: look.kitSecondary,
        isGk: look.isGk,
        playerId: look.id,
      });
      const pitch = heroFrameGrid(renderHeroFrame(spec, poseForFrameView(PITCH_SPRITE_ACTION_SPECS.idle.startFrame, 0)));
      const art = getPhonePortraitArt({ channel: 'player', seed: look.id, accentColor: '#c8102e', player: look });
      expect(bestCropMatch(art, pitch), hair).toBe(1);

      const arts = PHONE_PORTRAIT_MOODS.map((mood) =>
        getPhonePortraitArt({ channel: 'player', seed: look.id, mood, accentColor: '#c8102e', player: look }),
      );
      for (let a = 0; a < arts.length; a += 1) {
        for (let b = a + 1; b < arts.length; b += 1) expect(diff(arts[a], arts[b]), hair).toBeGreaterThanOrEqual(4);
      }
    });
  });

  it('the captain is the same picture with an armband', () => {
    const look = {
      id: 'cap',
      isGk: false,
      appearance: makePlayerAppearance('L', 3, 'short_neat', 'dark_brown', 'normal', 'stubble'),
      kitSecondary: '#ffffff',
    };
    const player = getPhonePortraitArt({ channel: 'player', seed: 'cap', accentColor: '#c8102e', player: look });
    const captain = getPhonePortraitArt({ channel: 'captain', seed: 'cap', accentColor: '#c8102e', player: look });
    // a golden band on the sleeve, where the player's shirt is red
    const gold = (art: PhonePortraitArt) =>
      art.cells.slice(36 * art.size).filter((c) => {
        const v = Number.parseInt((c ?? '#000000').slice(1), 16);
        return v >> 16 > 200 && ((v >> 8) & 255) > 150 && (v & 255) < 90;
      }).length;
    expect(gold(captain)).toBeGreaterThanOrEqual(gold(player) + 8);
    // head and collar are untouched: only the backdrop and the sleeve differ
    const head = (art: PhonePortraitArt) => art.cells.slice(0, 36 * PHONE_PORTRAIT_PLAYER_CELL);
    const backdrop = new Set([...captain.cells].filter((c) => !player.cells.includes(c)));
    head(captain).forEach((c, i) => {
      if (!backdrop.has(c)) expect(c).toBe(head(player)[i]);
    });
  });

  it('no two channels share a picture, even with the same seed and mood', () => {
    for (const mood of PHONE_PORTRAIT_MOODS) {
      const pictures = PHONE_PORTRAIT_CHANNELS.map((channel) => getPhonePortraitArt({ channel, seed: '같은 사람', mood }).cells.join());
      expect(new Set(pictures).size).toBe(PHONE_PORTRAIT_CHANNELS.length);
    }
  });

  it('is deterministic, and the seed varies the other club, players and the press office', () => {
    const input = { channel: 'club', seed: '첼시', mood: 'stern', accentColor: '#034694' };
    const first = getPhonePortraitArt(input).cells.join();
    // push the entry out of the cache, then bake it again
    for (let i = 0; i < PHONE_PORTRAIT_CACHE_MAX + 4; i += 1) {
      getPhonePortraitArt({ channel: 'staff', seed: 'x', accentColor: `#${(0x102030 + i).toString(16)}` });
    }
    expect(phonePortraitCacheSize()).toBeLessThanOrEqual(PHONE_PORTRAIT_CACHE_MAX);
    expect(getPhonePortraitArt(input).cells.join()).toBe(first);
    const looks = (channel: PhoneChannelId) =>
      new Set(Array.from({ length: 24 }, (_, i) => getPhonePortraitArt({ channel, seed: `sender ${i}` }).cells.join())).size;
    expect(looks('club')).toBe(3);
    expect(looks('media_office')).toBe(2);
    expect(looks('player')).toBeGreaterThanOrEqual(4);
    expect(looks('board')).toBe(1);
    expect(looks('sponsor')).toBe(1);
  });

  it('an unknown channel, mood or colour from a newer save falls back safely', () => {
    expect(resolvePhonePortraitChannel('hologram')).toBe('staff');
    expect(resolvePhonePortraitChannel('toString')).toBe('staff');
    const plain = getPhonePortraitArt({ channel: 'staff', seed: 'a' });
    expect(getPhonePortraitArt({ channel: 'hologram', seed: 'a', mood: 'smug', accentColor: 'not a colour' })).toBe(plain);
    expect(getPhonePortraitArt({ channel: 'staff', seed: 'a', accentColor: '#fff' })).toBe(
      getPhonePortraitArt({ channel: 'staff', seed: 'a', accentColor: '#FFFFFF' }),
    );
  });

  it('keeps the colour budget and draws one path per colour, 32x32 for the staff and 48x48 for a player', () => {
    expect(PHONE_PORTRAIT_COLOR_LIMIT).toBeLessThanOrEqual(36);
    expect(PHONE_PORTRAIT_PLAYER_COLOR_LIMIT).toBeLessThanOrEqual(72);
    for (const channel of PHONE_PORTRAIT_CHANNELS) {
      for (const accentColor of [undefined, '#ffffff', '#050507', '#f7d117', '#c8102e']) {
        for (const mood of PHONE_PORTRAIT_MOODS) {
          const art = getPhonePortraitArt({ channel, seed: '색', mood, accentColor });
          const used = new Set(art.cells.filter((c) => c !== null));
          const isPlayer = channel === 'player' || channel === 'captain';
          expect(art.size).toBe(isPlayer ? PHONE_PORTRAIT_PLAYER_CELL : PHONE_PORTRAIT_CELL);
          expect(art.cells).toHaveLength(art.size * art.size);
          expect(used.size).toBeLessThanOrEqual(isPlayer ? PHONE_PORTRAIT_PLAYER_COLOR_LIMIT : PHONE_PORTRAIT_COLOR_LIMIT);
          expect(art.paths.map((p) => p.fill).sort()).toEqual([...used].sort());
          expect([...used].every((c) => /^#[0-9a-f]{6}$/.test(c as string))).toBe(true);
        }
      }
    }
  });

  it('the tie, scarf and kit take the accent colour', () => {
    for (const channel of ['sponsor', 'club', 'staff', 'captain', 'player'] as const) {
      const red = getPhonePortraitArt({ channel, seed: 'k', accentColor: '#c8102e' });
      const blue = getPhonePortraitArt({ channel, seed: 'k', accentColor: '#0057b8' });
      expect(red.cells, channel).toContain('#c8102e');
      expect(blue.cells, channel).toContain('#0057b8');
    }
  });

  it('renders a plain decorative svg: crisp edges, no gradients or filters', () => {
    const html = renderToStaticMarkup(
      createElement(PixelSenderPortrait, { channel: 'agent', seed: '에이전트', mood: 'hopeful', size: 64 }),
    );
    expect(html).toContain('width="64" height="64" viewBox="0 0 32 32"');
    expect(html).toContain('shape-rendering="crispEdges"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/<(text|image|defs)/);
    for (const src of [portraitComponentSrc, portraitEngineSrc]) {
      expect(src).not.toMatch(/Gradient|filter|auto|Math\.random/);
    }
    expect(portraitComponentSrc).toContain('size: 32 | 64 | 96;');
  });
});
