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
  getPhonePortraitArt,
  phonePortraitCacheSize,
  resolvePhonePortraitChannel,
  type PhonePortraitArt,
} from '../engine/phonePortraitPixels';
import { PLAYER_BEARD_STYLE_IDS, PLAYER_HAIR_STYLE_IDS, PLAYER_SKIN_TONES, makePlayerAppearance } from '../types/appearance';
import type { PhoneChannelId } from '../types/managerPhone';

const SEEDS = ['리버풀', 'FC 바르셀로나', '김민수', 'p_1024', ''];

function diff(a: PhonePortraitArt, b: PhonePortraitArt): number {
  return a.cells.reduce((n, c, i) => n + (c === b.cells[i] ? 0 : 1), 0);
}

describe('v12.91 sender portraits on the phone', () => {
  it('every channel wears six moods that stay apart by 20 pixels or more', () => {
    for (const channel of PHONE_PORTRAIT_CHANNELS) {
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

  it('moods also stay apart on every player hairstyle, skin tone and beard', () => {
    PLAYER_HAIR_STYLE_IDS.forEach((hair, i) => {
      const skin = PLAYER_SKIN_TONES[i % PLAYER_SKIN_TONES.length];
      const beard = PLAYER_BEARD_STYLE_IDS[i % PLAYER_BEARD_STYLE_IDS.length];
      const appearance = makePlayerAppearance('M', skin, hair, 'black', 'normal', beard);
      const arts = PHONE_PORTRAIT_MOODS.map((mood) => getPhonePortraitArt({ channel: 'player', seed: 'x', mood, appearance }));
      for (let a = 0; a < arts.length; a += 1) {
        // the rig's own eye white is gone: its face was wiped before the mood was drawn
        expect(arts[a].cells, hair).not.toContain('#e6e1ea');
        for (let b = a + 1; b < arts.length; b += 1) expect(diff(arts[a], arts[b]), hair).toBeGreaterThanOrEqual(20);
      }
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

  it('keeps the colour budget and draws one path per colour on the 32x32 grid', () => {
    expect(PHONE_PORTRAIT_COLOR_LIMIT).toBeLessThanOrEqual(36);
    for (const channel of PHONE_PORTRAIT_CHANNELS) {
      for (const accentColor of [undefined, '#ffffff', '#050507', '#f7d117', '#c8102e']) {
        for (const mood of PHONE_PORTRAIT_MOODS) {
          const art = getPhonePortraitArt({ channel, seed: '색', mood, accentColor });
          const used = new Set(art.cells.filter((c) => c !== null));
          expect(art.cells).toHaveLength(PHONE_PORTRAIT_CELL * PHONE_PORTRAIT_CELL);
          expect(used.size).toBeLessThanOrEqual(PHONE_PORTRAIT_COLOR_LIMIT);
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
