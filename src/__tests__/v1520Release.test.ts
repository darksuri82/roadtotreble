import { describe, expect, it } from 'vitest';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { bakeMatchSpriteGrid, MATCH_SPRITE_CELL } from '../engine/matchSpriteArt';
import { getPhonePortraitArt, PHONE_PORTRAIT_PLAYER_CELL } from '../engine/phonePortraitPixels';
import { HERO_CELL } from '../engine/pitchHeroSpriteRig';
import { bakeClubhousePlayerFrameGrid } from '../engine/pitchPixelSprites';
import { makePlayerAppearance } from '../types/appearance';
import { CLICHE, wrongParticle } from './newsBankLint';
import { isInReleaseWindow, RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED } from './releaseWindow';

describe('v15.2.0 release', () => {
  const idx = PATCH_NOTES.findIndex((note) => note.version === 'v15.2.0');
  const n = PATCH_NOTES[idx];

  it("patch notes and the What's New window", () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(n.tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v15.1.0');
    expect(PATCH_NOTES.filter((x) => x.tag === 'LATEST')).toHaveLength(1);
    expect([WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT]).toEqual([5, 5]);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v15.2.0"')).toBe(isInReleaseWindow('v15.2.0'));
    expect(whatsNewSrc).not.toContain('version="v14.1.0"'); // rolled off with v15.2.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
  });

  it('the note is written for players', () => {
    const lines = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])];
    expect(lines.join('\n')).not.toMatch(/\bAI\b|봇|컴퓨터|워커|스레드|프레임|\.tsx?\b|`|[—–]/);
    for (const line of lines) {
      expect(line).not.toMatch(CLICHE);
      expect(wrongParticle(line), line).toBeFalsy();
    }
  });

  it('the match, the pictures, the clubhouse and the phone draw one art', () => {
    const appearance = makePlayerAppearance('M', 3, 'two_block', 'black', 'normal');
    const player = { id: 'one-art', isGk: false, appearance };
    const kit = { kitPrimary: '#c8102e', kitSecondary: '#ffffff' };
    expect(MATCH_SPRITE_CELL).toBe(HERO_CELL);
    expect(bakeMatchSpriteGrid({ player, ...kit, action: 'idle' }).w).toBe(HERO_CELL);
    expect(bakeClubhousePlayerFrameGrid({ appearance, ...kit, isGk: false, playerId: player.id }, 'front', 0).w).toBe(HERO_CELL);
    // the phone's bust is a cut of the same picture: 48 of its 96 columns
    const phone = getPhonePortraitArt({ channel: 'player', seed: 'one-art', accentColor: kit.kitPrimary, player: { ...player, kitSecondary: kit.kitSecondary } });
    expect([phone.size, PHONE_PORTRAIT_PLAYER_CELL]).toEqual([HERO_CELL / 2, HERO_CELL / 2]);
  });

  it('bright shirts keep a shade of their own colour', () => {
    const shirt = (kitPrimary: string, kitSecondary: string) => {
      const look = { id: 'bright', isGk: false, appearance: makePlayerAppearance('M', 2, 'short_neat', 'black', 'normal') };
      const grid = bakeMatchSpriteGrid({ player: look, kitPrimary, kitSecondary, action: 'idle' });
      const inks = new Set<string>();
      for (let y = 0; y < grid.h; y += 1) for (let x = 0; x < grid.w; x += 1) if (grid.get(x, y)) inks.add(grid.get(x, y) as string);
      return inks;
    };
    // the mid shade of a yellow shirt: orange, not khaki (its red stays far above its green)
    const yellow = [...shirt('#fde100', '#000000')].map((c) => Number.parseInt(c.slice(1), 16));
    const shades = yellow.filter((v) => v >> 16 > 190 && ((v >> 8) & 255) > 120 && ((v >> 8) & 255) < 200 && (v & 255) < 40);
    expect(shades.length).toBeGreaterThan(0);
    for (const v of shades) expect((v >> 16) - ((v >> 8) & 255)).toBeGreaterThan(15);
  });
});
