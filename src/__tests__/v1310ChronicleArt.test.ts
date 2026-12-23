import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PixelDynastyEpilogueSvg } from '../components/dynasty/PixelDynastyEpilogueSvg';
import { resolveMeetingKits } from '../engine/playerArtIdentity';
import type { ManagerAvatarConfig } from '../types/game';

// the pictures of the chronicle cards: see v1330ChroniclePictures.test.ts
const MANAGER: ManagerAvatarConfig = { gender: 'female', skinTone: 'warm', hairStyle: 'long_wave', hairColor: 'black', outfit: 'female_blazer' };

describe('v13.1 the last film of a dynasty follows its match', () => {
  type FilmProps = Parameters<typeof PixelDynastyEpilogueSvg>[0];
  const film = (sceneId: FilmProps['sceneId'], over: Partial<FilmProps> = {}) =>
    renderToStaticMarkup(createElement(PixelDynastyEpilogueSvg, { sceneId, managerAvatar: MANAGER, clubPrimaryColor: '#ef0107', clubSecondaryColor: '#ffffff', ...over }));
  const label = (html: string) => /aria-label="([^"]*)"/.exec(html)?.[1] ?? '';

  it('rains only when the story does not know the match', () => {
    for (const id of ['dynasty_title_clash', 'dynasty_rainy_final_tears'] as const) {
      const [wet, dry] = [film(id), film(id, { dry: true })];
      expect(dry === wet, id).toBe(false);
      expect(label(dry)).not.toMatch(/비|폭우|우중/);
    }
  });

  it('two alike shirts meet: the visitors change, and it matters who they were', () => {
    const [ours, theirs] = [{ primary: '#ef0107', secondary: '#ffffff' }, { primary: '#c8102e', secondary: '#f6eb61' }];
    const at = (away: boolean) => film('dynasty_title_clash', { rivalColor: theirs.primary, rivalSecondary: theirs.secondary, away });
    const [home, visit] = [at(false).toLowerCase(), at(true).toLowerCase()];
    expect(home === visit).toBe(false);
    expect(home).toContain(resolveMeetingKits(ours, theirs, false).theirs.primary.toLowerCase());
    expect(visit).toContain(resolveMeetingKits(ours, theirs, true).ours.primary.toLowerCase());
  });

  it('nobody smiles after a defeat', () => {
    expect(film('dynasty_title_clash', { mood: 'somber' }) === film('dynasty_title_clash')).toBe(false);
  });
});
