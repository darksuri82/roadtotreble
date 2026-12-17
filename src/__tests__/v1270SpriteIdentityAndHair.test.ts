import { afterAll, describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import awakeningSrc from '../components/common/AwakeningCelebrationModal.tsx?raw';
import spriteSvgSrc from '../components/common/PixelPlayerSpriteSvg.tsx?raw';
import { PIXEL_SPRITE_BACKLIT } from '../components/common/PixelPlayerSpriteSvg';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import mpDashboardSrc from '../components/multiplayer/league/MpLeagueDashboard.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  BOOT_CANDIDATES,
  BOOT_MIN_SOCK_DISTANCE,
  GK_SHIRT_CANDIDATES,
  PITCH_GRASS_REFERENCE_HEX,
  PITCH_SPRITE_ACTION_SPECS,
  USER_MARK_SKY,
  colorDistanceHex,
  poseForFrameView,
  resolveBootColor,
  resolveGkPrimaryColor,
  resolvePitchKitPalette,
  resolveSdCharacterSpec,
} from '../engine/pitchPixelSprites';
import rigSrc from '../engine/pitchSdSpriteRig.ts?raw';
import {
  SD_HAIR_BRIDGE_MAX_PX,
  SD_SPRITE_CELL,
  renderSdCharacterFrame,
  resolveSdCrestColor,
  setSdKeepHairStrands,
} from '../engine/pitchSdSpriteRig';
import type { SdFrameRenderInfo } from '../engine/pitchSdSpriteRig';
import simEngineSrc from '../engine/pitchSimEngine.ts?raw';
import { PITCH_SPRITE_ACTIONS } from '../engine/pitchSimTypes';
import type { PitchSpriteAction } from '../engine/pitchSimTypes';
import { makePlayerAppearance } from '../types/appearance';
import type { PlayerHairStyleId, PlayerHeightTier } from '../types/appearance';
import { RELEASE_DEFAULT_TAB_STATE, RELEASE_LATEST, RELEASE_RANGE, RELEASE_TAB_IDS_QUOTED, isInReleaseWindow } from './releaseWindow';

/** Hair that hangs or sticks out from the head: the styles the old cleanup cut off. */
const STRAND_HAIRS: readonly PlayerHairStyleId[] = ['braids', 'dreads', 'long_flow', 'ponytail', 'spiky'];

function render(
  hair: PlayerHairStyleId,
  tier: PlayerHeightTier,
  action: PitchSpriteAction,
  frame: number,
  view: number,
): SdFrameRenderInfo {
  const spec = resolveSdCharacterSpec({
    appearance: makePlayerAppearance(tier, 5, hair, 'black', 'normal'),
    kitPrimary: '#c8102e',
    kitSecondary: '#ffffff',
    isGk: action.startsWith('gk_'),
    playerId: `v1270:${hair}`,
  });
  const start = PITCH_SPRITE_ACTION_SPECS[action].startFrame;
  return renderSdCharacterFrame(spec, poseForFrameView(start + frame, view));
}

/** Painted pixels that cannot be reached from the largest 4-connected blob. */
function strayPixels(info: SdFrameRenderInfo): number {
  const w = SD_SPRITE_CELL;
  const seen = new Uint8Array(w * w);
  let best = 0;
  let total = 0;
  for (let i = 0; i < w * w; i += 1) {
    if (seen[i] || !info.grid.get(i % w, Math.floor(i / w))) continue;
    let size = 0;
    const stack = [i];
    seen[i] = 1;
    while (stack.length > 0) {
      const c = stack.pop() as number;
      size += 1;
      const x = c % w;
      const y = Math.floor(c / w);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= w) continue;
        const n = ny * w + nx;
        if (seen[n] || !info.grid.get(nx, ny)) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    total += size;
    best = Math.max(best, size);
  }
  return total - best;
}

describe('v12.70.0 sprite identity: hair kept whole, club keepers, boots, crest, the awakening hero', () => {
  afterAll(() => setSdKeepHairStrands(true));

  it('1. braids, dreads, long hair, ponytails and spikes keep every strand on every frame', () => {
    let frames = 0;
    let droppedHair = 0;
    let bridged = 0;
    let stray = 0;
    let maxBridgedPerFrame = 0;
    for (const hair of STRAND_HAIRS) {
      for (const tier of ['M', 'L'] as const) {
        for (const action of PITCH_SPRITE_ACTIONS) {
          for (let f = 0; f < PITCH_SPRITE_ACTION_SPECS[action].frameCount; f += 1) {
            for (const view of [0, 4]) {
              const info = render(hair, tier, action, f, view);
              frames += 1;
              droppedHair += info.cleanup.droppedHair;
              bridged += info.cleanup.bridged;
              maxBridgedPerFrame = Math.max(maxBridgedPerFrame, info.cleanup.bridged);
              stray += strayPixels(info);
            }
          }
        }
      }
    }
    expect(frames).toBeGreaterThan(5000);
    expect(droppedHair).toBe(0);
    expect(bridged).toBeGreaterThan(0);
    // a frame closes short gaps (a crown seam seen from behind fills whole), never paints a rope of hair
    expect(maxBridgedPerFrame).toBeLessThanOrEqual(32);
    expect(SD_HAIR_BRIDGE_MAX_PX).toBe(3);
    // the figure is still one silhouette
    expect(stray).toBe(0);
  }, 60_000);

  it('2. the old cleanup really did cut those strands off (the switch compares both)', () => {
    let oldDropped = 0;
    let newDropped = 0;
    for (const keep of [false, true]) {
      setSdKeepHairStrands(keep);
      for (const hair of ['braids', 'dreads', 'ponytail'] as const) {
        for (const action of ['idle', 'jog', 'sprint', 'slide_tackle'] as const) {
          for (let f = 0; f < PITCH_SPRITE_ACTION_SPECS[action].frameCount; f += 1) {
            for (const view of [0, 2, 4]) {
              const d = render(hair, 'M', action, f, view).cleanup.droppedHair;
              if (keep) newDropped += d;
              else oldDropped += d;
            }
          }
        }
      }
    }
    setSdKeepHairStrands(true);
    expect(oldDropped).toBeGreaterThan(200);
    expect(newDropped).toBe(0);
  }, 30_000);

  it('3. bald, buzz and neat cuts are untouched (nothing to bridge)', () => {
    for (const hair of ['bald', 'buzz', 'short_neat'] as const) {
      let bridged = 0;
      for (const action of ['idle', 'jog', 'sprint'] as const) {
        for (let f = 0; f < PITCH_SPRITE_ACTION_SPECS[action].frameCount; f += 1) {
          bridged += render(hair, 'M', action, f, 0).cleanup.bridged;
        }
      }
      expect(bridged).toBe(0);
    }
  });

  it('4. every club keeper wears a shirt picked from his own club colour: stable, varied, readable', () => {
    for (const c of GK_SHIRT_CANDIDATES) {
      expect(colorDistanceHex(c, PITCH_GRASS_REFERENCE_HEX)).toBeGreaterThanOrEqual(60);
      expect(colorDistanceHex(c, USER_MARK_SKY)).toBeGreaterThanOrEqual(60);
    }
    const clubShirts = [
      '#c8102e', '#6cabdd', '#ffffff', '#fde100', '#004d98', '#000000', '#132257', '#e30613',
      '#034694', '#7a263a', '#fbee23', '#00a650', '#97c1e7', '#ef0107', '#da291c', '#1b458f',
    ];
    const picks = clubShirts.map((shirt) => resolveGkPrimaryColor(shirt));
    clubShirts.forEach((shirt, i) => {
      expect(resolveGkPrimaryColor(shirt)).toBe(picks[i]);
      expect(resolveGkPrimaryColor(shirt.toUpperCase())).toBe(picks[i]);
      expect(colorDistanceHex(shirt, picks[i])).toBeGreaterThanOrEqual(85);
    });
    expect(new Set(picks).size).toBeGreaterThanOrEqual(4);
    // the keeper's gloves are trimmed in his own shirt, outfielders keep the sky cuff
    const gk = resolvePitchKitPalette('#c8102e', '#ffffff', true, 'gk-1');
    expect(gk.topMain).toBe(resolveGkPrimaryColor('#c8102e'));
    expect(gk.gloveTrim).toBe(gk.topMain);
    expect(resolvePitchKitPalette('#c8102e', '#ffffff', false, 'out-1').gloveTrim).toBe('#0ea5e9');
  });

  it('5. boots vary per player, never melt into the socks and are never the user sky blue', () => {
    const socks = ['#c8102e', '#ffffff', '#000000', '#fde100', '#004d98', '#6cabdd', '#f97316', '#1e293b', '#f8fafc'];
    const seen = new Set<string>();
    for (const sock of socks) {
      for (let h = 0; h < 40; h += 1) {
        const boot = resolveBootColor(sock, h * 2654435761 >>> 0);
        seen.add(boot);
        expect(colorDistanceHex(boot, USER_MARK_SKY)).toBeGreaterThanOrEqual(60);
        const anyOk = BOOT_CANDIDATES.some((c) => colorDistanceHex(c, sock) >= BOOT_MIN_SOCK_DISTANCE);
        if (anyOk) expect(colorDistanceHex(boot, sock)).toBeGreaterThanOrEqual(BOOT_MIN_SOCK_DISTANCE);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    const kit = resolvePitchKitPalette('#ffffff', '#00529f', false, 'boot-1');
    expect(colorDistanceHex(kit.shoeMain, kit.sockMain)).toBeGreaterThanOrEqual(BOOT_MIN_SOCK_DISTANCE);
  });

  it('6. no invented squad numbers: the back carries a name strip only', () => {
    expect(rigSrc).toMatch(/export type SdNumberGlyph = 'name';/);
    expect(rigSrc).not.toMatch(/GLYPHS\s*=\s*\{[^}]*'7'/);
  });

  it('7. the chest crest stays readable on gold and white shirts', () => {
    expect(resolveSdCrestColor('#fde100')).toBe('#1e293b');
    expect(resolveSdCrestColor('#facc15')).toBe('#1e293b');
    expect(resolveSdCrestColor('#ffffff')).toBe('#1e293b');
    expect(resolveSdCrestColor('#c8102e')).toBe('#facc15');
    expect(resolveSdCrestColor('#004d98')).toBe('#facc15');
  });

  it('8. a whistle walk toward the camera steps at its real screen speed', () => {
    const beat = simEngineSrc.slice(simEngineSrc.indexOf('function stepWhistleBeat'));
    const body = beat.slice(0, beat.indexOf('\nfunction '));
    expect(body).toContain('Math.hypot(a.vx, a.vy * LOCO_SCREEN_DEPTH_RATIO) * dt');
  });

  it('9. the awakening shows the player himself as a backlit figure under his own light (no colour chibi)', () => {
    expect(spriteSvgSrc).toContain('renderSdCharacterFrame');
    expect(spriteSvgSrc).toContain('prefers-reduced-motion');
    expect(spriteSvgSrc).toContain('crispEdges');
    expect(spriteSvgSrc).not.toMatch(/ref\.current/);
    expect(awakeningSrc).toContain('<PixelPlayerSpriteSvg');
    expect(awakeningSrc).toContain('look="backlit"');
    expect(awakeningSrc).toContain('view={4}');
    expect(awakeningSrc).not.toContain('action="celebrate"');
    expect(awakeningSrc).not.toMatch(/backdrop-blur|zoom:/);
    expect(appSrc).toContain('club={state.userClub}');
    expect(mpDashboardSrc).toContain('club={myHuman?.profile}');
    // the backlit palette: a pale top rim, a dim side rim, a body darker than the night sky behind it
    expect(PIXEL_SPRITE_BACKLIT.top).toBe('#fecdd3');
    expect(colorDistanceHex(PIXEL_SPRITE_BACKLIT.body, '#170811')).toBeGreaterThan(15);
    expect(colorDistanceHex(PIXEL_SPRITE_BACKLIT.top, PIXEL_SPRITE_BACKLIT.body)).toBeGreaterThan(300);
  });

  it('10. patch notes, What\'s New window, guide and tutorial card', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.70.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.69.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.70.0"')).toBe(isInReleaseWindow('v12.70.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.65.0"'); // rolled off with v12.70.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['머리카락', '골키퍼', '축구화', '각성']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('구단마다 다른 골키퍼 · 잘리지 않는 머리카락 (v12.70)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.70.0: 잘리지 않는 머리카락'),
      tutorialSrc.indexOf('v12.69.0: 개인기 뒤에도 이어지는 질주'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
