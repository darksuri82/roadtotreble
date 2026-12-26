import { useEffect, useMemo, useState } from 'react';
import { PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from '../../engine/pitchPixelSprites';
import { HERO_ART_SCALE, HERO_CELL, heroFrameGrid, renderHeroFrame } from '../../engine/pitchHeroSpriteRig';
import type { PitchSpriteAction } from '../../engine/pitchSimTypes';
import type { PixelGrid } from '../../engine/pixelGrid';
import { resolvePlayerAppearance } from '../../engine/playerAppearanceEngine';
import type { PlayerAppearance } from '../../types/appearance';
import type { Position, SubPosition } from '../../types/player';

/**
 * The player's own match sprite (the same appearance as on the pitch, the youth portrait and the locker
 * room) drawn as crisp SVG, cropped to the figure.
 *
 * `look="backlit"` draws him as a dark figure lit from above (a bright rim on every top edge, a dim one on
 * the sides) - the awakening stage, where a full-colour chibi read as a toy.
 */
export interface PixelPlayerSpriteSvgProps {
  playerId: string;
  nationalityCode: string;
  position: Position;
  /** his main position and age: a generated player's height, hair and beard depend on them */
  mainPosition?: SubPosition;
  age?: number;
  kitPrimary: string;
  kitSecondary: string;
  action?: PitchSpriteAction;
  /** camera view of the strip (0 side, 4 from behind) */
  view?: number;
  look?: 'color' | 'backlit';
  /** how big he stands: 1 = the size of the figure in the news pictures, 64 CSS px for the whole cell */
  scale?: 1 | 2 | 3;
  /** ms per frame while animating */
  frameMs?: number;
  /** the figure fades in after this long (0 = shown straight away) */
  revealDelayMs?: number;
  /** draw this look instead of the player's own (the guide's examples) */
  appearance?: PlayerAppearance;
  className?: string;
}

/** Backlit palette: the rim the light from above catches, the dim side edge, the body in shadow. */
export const PIXEL_SPRITE_BACKLIT = { top: '#fecdd3', side: '#e11d48', body: '#050208' } as const;

interface FrameRuns {
  readonly runs: readonly { x: number; y: number; w: number; c: string }[];
}

/**
 * The backlit figure: every pixel the open air outside him cannot reach is body (holes between braids or
 * under an arm are filled, so no stray light shows inside him); the light from above catches each top
 * edge, the sides keep a dim rim.
 */
function backlitCells(grid: PixelGrid): (string | null)[] {
  const n = HERO_CELL;
  const outside = new Uint8Array(n * n);
  const stack: number[] = [];
  for (let i = 0; i < n; i += 1) {
    for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) {
      const k = y * n + x;
      if (!outside[k] && !grid.get(x, y)) {
        outside[k] = 1;
        stack.push(k);
      }
    }
  }
  while (stack.length > 0) {
    const k = stack.pop() as number;
    const x = k % n;
    const y = (k - x) / n;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const nk = ny * n + nx;
      if (outside[nk] || grid.get(nx, ny)) continue;
      outside[nk] = 1;
      stack.push(nk);
    }
  }
  const out = (x: number, y: number) => x < 0 || y < 0 || x >= n || y >= n || outside[y * n + x] === 1;
  const cells: (string | null)[] = Array.from({ length: n * n }, () => null);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (out(x, y)) continue;
      cells[y * n + x] = out(x, y - 1)
        ? PIXEL_SPRITE_BACKLIT.top
        : out(x - 1, y) || out(x + 1, y)
          ? PIXEL_SPRITE_BACKLIT.side
          : PIXEL_SPRITE_BACKLIT.body;
    }
  }
  return cells;
}

/** One frame as horizontal runs of one colour (a few hundred rects instead of ~2,000 pixels). */
function frameToRuns(grid: PixelGrid, look: 'color' | 'backlit'): FrameRuns {
  const runs: { x: number; y: number; w: number; c: string }[] = [];
  const lit = look === 'backlit' ? backlitCells(grid) : null;
  const colorAt = (x: number, y: number): string | null => (lit ? lit[y * HERO_CELL + x] : grid.get(x, y));
  for (let y = 0; y < HERO_CELL; y += 1) {
    let x = 0;
    while (x < HERO_CELL) {
      const c = colorAt(x, y);
      if (!c) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < HERO_CELL && colorAt(x + w, y) === c) w += 1;
      runs.push({ x, y, w, c });
      x += w;
    }
  }
  return { runs };
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function PixelPlayerSpriteSvg({
  playerId,
  nationalityCode,
  position,
  mainPosition,
  age,
  kitPrimary,
  kitSecondary,
  action = 'idle',
  view = 0,
  look = 'color',
  scale = 2,
  frameMs = 120,
  revealDelayMs = 0,
  appearance: appearanceOverride,
  className,
}: PixelPlayerSpriteSvgProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [frame, setFrame] = useState(0);
  const [revealed, setRevealed] = useState(() => revealDelayMs <= 0 || prefersReducedMotion());

  const frames = useMemo(() => {
    const actionSpec = PITCH_SPRITE_ACTION_SPECS[action];
    const spec = resolveSdCharacterSpec({
      appearance: appearanceOverride ?? resolvePlayerAppearance({
        id: playerId,
        nationalityCode,
        position,
        mainPositions: mainPosition ? [mainPosition] : undefined,
        age,
      }),
      kitPrimary,
      kitSecondary,
      isGk: position === 'GK',
      playerId,
    });
    const out: FrameRuns[] = [];
    let minX = HERO_CELL;
    let maxX = 0;
    let minY = HERO_CELL;
    let maxY = 0;
    for (let f = 0; f < actionSpec.frameCount; f += 1) {
      const grid = heroFrameGrid(renderHeroFrame(spec, poseForFrameView(actionSpec.startFrame + f, view)));
      const fr = frameToRuns(grid, look);
      for (const r of fr.runs) {
        if (r.x < minX) minX = r.x;
        if (r.x + r.w - 1 > maxX) maxX = r.x + r.w - 1;
        if (r.y < minY) minY = r.y;
        if (r.y > maxY) maxY = r.y;
      }
      out.push(fr);
    }
    if (minX > maxX) {
      minX = 0;
      maxX = HERO_CELL - 1;
      minY = 0;
      maxY = HERO_CELL - 1;
    }
    return { list: out, box: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } };
  }, [action, view, look, playerId, nationalityCode, position, mainPosition, age, kitPrimary, kitSecondary, appearanceOverride]);

  useEffect(() => {
    if (reduced || frames.list.length <= 1) return undefined;
    const id = window.setInterval(() => setFrame((f) => (f + 1) % frames.list.length), frameMs);
    return () => window.clearInterval(id);
  }, [reduced, frames.list.length, frameMs]);

  useEffect(() => {
    if (revealed) return undefined;
    const id = window.setTimeout(() => setRevealed(true), revealDelayMs);
    return () => window.clearTimeout(id);
  }, [revealed, revealDelayMs]);

  const { box } = frames;
  const current = frames.list[reduced ? 0 : frame % frames.list.length];
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      width={(box.w * scale) / HERO_ART_SCALE}
      height={(box.h * scale) / HERO_ART_SCALE}
      shapeRendering="crispEdges"
      className={className}
      style={{ opacity: revealed ? 1 : 0, transition: reduced ? undefined : 'opacity 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      aria-hidden="true"
    >
      {current.runs.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />
      ))}
    </svg>
  );
}
