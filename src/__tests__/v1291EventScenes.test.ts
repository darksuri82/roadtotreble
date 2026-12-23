import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { PixelEventSceneBanner, SCENE_META } from '../components/common/PixelEventSceneBanner';
import bannerSrc from '../components/common/PixelEventSceneBanner.tsx?raw';
import { PixelEventScene } from '../components/common/pixelEventScenes/PixelEventScene';
import { SCENE_ARTS } from '../components/common/pixelEventScenes/sceneArts';
import type { SceneMood, ScenePlane } from '../components/common/pixelEventScenes/sceneTypes';
import type { ManagerEventSceneId } from '../types/condition';

const ALL_IDS: ManagerEventSceneId[] = [
  'press_official', 'press_ucl_night', 'press_mixed_zone', 'tv_broadcast_studio', 'press_rainy_pitch',
  'club_boardroom', 'locker_home', 'stadium_tunnel', 'manager_office', 'training_pitch',
  'celebration_locker', 'team_bus_away', 'video_analysis_room', 'medical_rehab_room', 'press_hostile_away',
  'press_night_flash', 'locker_prematch_tactics', 'locker_defeat_silence', 'training_rainy_ground', 'team_charter_lounge',
  'club_trophy_corridor', 'fan_open_training', 'commercial_boardroom', 'commercial_sponsor_wall', 'commercial_stadium_vip',
  'commercial_megastore', 'commercial_ott_studio', 'commercial_finance_desk', 'commercial_concert_pitch', 'commercial_tour_stage',
];

/** six requested scenes; the contract table comes as a signing and as a board meeting. The tunnel has pictures of its own since v13.3.0 */
const REPAINTED: ManagerEventSceneId[] = [
  'training_rainy_ground', 'manager_office', 'locker_defeat_silence', 'press_night_flash',
  'commercial_boardroom', 'club_boardroom', 'medical_rehab_room',
];

const MAX_COLORS = 20;
const MAX_NODES = 900;
const CLUBS = [
  ['#dc2626', '#f8fafc'],
  ['#111111', '#ffffff'],
  ['#ffffff', '#1e3a8a'],
  ['#fd0', '#1d4ed8'],
] as const;

function plane(sceneId: ManagerEventSceneId, which: ScenePlane, club: readonly [string, string] = CLUBS[0], mood?: SceneMood): string {
  return renderToStaticMarkup(createElement(PixelEventScene, { sceneId, plane: which, primary: club[0], secondary: club[1], mood }));
}

function whole(sceneId: ManagerEventSceneId, club?: readonly [string, string], mood?: SceneMood): string {
  return plane(sceneId, 'back', club, mood) + plane(sceneId, 'front', club, mood);
}

const fills = (html: string) => new Set([...html.matchAll(/ fill="([^"]*)"/g)].map((m) => m[1]));
const shapes = (html: string) => [...html.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);

// Read the CSS from disk: vitest stubs .css imports, and the app tsconfig has no @types/node.
let indexCss = '';
beforeAll(async () => {
  const fsModule = 'node:fs';
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(/* @vite-ignore */ fsModule);
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

describe('v12.91 event scenes repainted on one pixel grid', () => {
  it('keeps the 30 scene ids, each with a plain label', () => {
    expect(Object.keys(SCENE_META).sort()).toEqual([...ALL_IDS].sort());
    for (const { label } of Object.values(SCENE_META)) {
      expect(label.length).toBeGreaterThan(1);
      expect(label).not.toMatch(/\p{Extended_Pictographic}/u);
    }
    expect(new Set(Object.values(SCENE_META).map((m) => m.label)).size).toBe(30);
  });

  it('repaints exactly the requested scenes', () => {
    expect(Object.keys(SCENE_ARTS).sort()).toEqual([...REPAINTED].sort());
  });

  it.each(REPAINTED)('%s: crisp flat pixels, no gradient, filter or translucency', (id) => {
    const html = whole(id);
    expect(html).toContain('viewBox="0 0 360 144"');
    expect(html).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(html).toContain('shape-rendering="crispEdges"');
    expect(html).not.toMatch(/gradient|filter|blur|opacity|shape-rendering="auto"|<text|<image|<ellipse|<circle|stroke/i);
  });

  it.each(REPAINTED)('%s: stays inside the colour and node budgets in every kit and mood', (id) => {
    const moods: Array<SceneMood | undefined> = [undefined, 'dawn', 'night'];
    for (const club of CLUBS)
      for (const mood of moods) {
        const html = whole(id, club, mood);
        const used = [...fills(html)];
        expect(used.length).toBeGreaterThan(10);
        expect(used.length).toBeLessThanOrEqual(MAX_COLORS);
        for (const f of used) expect(f).toMatch(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i);
        // a path without a fill would mean an ink missing from the palette
        expect((html.match(/<path/g) ?? []).length).toBe((html.match(/ fill="/g) ?? []).length);
        expect((html.match(/<[a-z]/g) ?? []).length).toBeLessThanOrEqual(MAX_NODES);
      }
  });

  it.each(REPAINTED)('%s: every rectangle sits on the integer 360x144 grid', (id) => {
    for (const d of shapes(whole(id))) {
      const rects = [...d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-(\d+)z/g)];
      expect(rects.map((r) => r[0]).join('')).toBe(d);
      for (const [, x, y, w, h, back] of rects) {
        expect(Number(x) + Number(w)).toBeLessThanOrEqual(360);
        expect(Number(y) + Number(h)).toBeLessThanOrEqual(144);
        expect(back).toBe(w);
      }
    }
  });

  it('paints the same picture every time and covers the whole back plane', () => {
    for (const id of REPAINTED) {
      const art = SCENE_ARTS[id];
      expect(art).toBeDefined();
      if (!art) continue;
      const [first, second] = [art.paint(), art.paint()];
      expect(second.map((l) => [...l.canvas.bake()])).toEqual(first.map((l) => [...l.canvas.bake()]));
      const back = first[0];
      expect(back.plane).toBe('back');
      expect(back.motion).toBeUndefined();
      let holes = 0;
      for (let y = 0; y < 144; y++) for (let x = 0; x < 360; x++) if (!back.canvas.at(x, y)) holes++;
      expect(holes).toBe(0);
    }
  });

  it('mood changes colours only, and the default stays what it was without the prop', () => {
    expect(whole('manager_office', CLUBS[0], 'dawn')).toBe(whole('manager_office'));
    const night = whole('manager_office', CLUBS[0], 'night');
    expect(night).not.toBe(whole('manager_office'));
    expect(shapes(night)).toEqual(shapes(whole('manager_office')));
    expect(shapes(whole('training_rainy_ground', CLUBS[0], 'dawn'))).toEqual(shapes(whole('training_rainy_ground')));
  });

  it('moving layers use opacity classes that reduced motion switches off', () => {
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    const classes = new Set(REPAINTED.flatMap((id) => SCENE_ARTS[id]?.paint().flatMap((l) => (l.motion ? [l.motion] : [])) ?? []));
    expect(classes.size).toBeGreaterThan(0);
    for (const cls of classes) expect(reduced.slice(0, reduced.indexOf('display: none'))).toContain(`.${cls}`);
  });

  it('renders all 30 banners in a calm frame: no emoji badge, coloured chip or soft glow', () => {
    for (const id of ALL_IDS)
      for (const compact of [false, true]) {
        const html = renderToStaticMarkup(createElement(PixelEventSceneBanner, { sceneId: id, managerName: '홍길동', compact }));
        expect(html).toContain(SCENE_META[id].label);
        expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(html).not.toMatch(/drop-shadow|shadow-\[|backdrop-blur|zoom:|border-(rose|amber|sky|emerald|indigo|violet|cyan|teal|yellow|fuchsia)-/);
      }
    expect(bannerSrc).not.toContain('viewBox="0 0 160');
  });
});
