import { describe, expect, it } from 'vitest';
import matchSrc from '../components/league/PitchMatch2D.tsx?raw';
import rendererSrc from '../engine/pitchStadiumRenderer.ts?raw';
import type { PitchCameraProjection } from '../engine/pitchCameraEngine';
import {
  drawStadiumLiveDetails,
  LED_GOAL_BOARD_SEC,
  LED_ROTATE_SEC,
  LED_WIPE_SEC,
  resolveLedBoardColor,
  resolveLedRotation,
} from '../engine/pitchStadiumRenderer';

type Call = { style: string; x: number; y: number; w: number; h: number };

function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  let style = '';
  const ctx = {
    imageSmoothingEnabled: true,
    save() {},
    restore() {},
    set fillStyle(v: string) {
      style = v;
    },
    get fillStyle() {
      return style;
    },
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ style, x, y, w, h });
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const proj = {
  pixelScale: 1,
  scaleX: 1,
  scaleY: 1,
  originWorldX: 0,
  originWorldY: 0,
  shakeOffsetX: 0,
  shakeOffsetY: 0,
  halfViewX: 0.5,
  halfViewY: 0.5,
  viewMinPitchX: 0,
  viewMaxPitchX: 1,
  viewMinPitchY: 0,
  viewMaxPitchY: 1,
  worldToScreen: (x: number, y: number) => ({ x, y }),
  pitchToScreen: (x: number, y: number) => ({ x, y }),
} as unknown as PitchCameraProjection;

/** LED board rows only (top band y < 6, bottom band near the world's lower edge) */
const boardRows = (calls: Call[]) => calls.filter((c) => c.y >= 2 && c.y < 5 && c.w >= 1);

describe('v12.85 LED boards: campaigns rotate and a goal takes every board', () => {
  it('rotation slots and wipe are a pure function of the match clock', () => {
    expect(resolveLedRotation(0)).toEqual({ step: 0, prevStep: 3, wipe: 1 });
    expect(resolveLedRotation(LED_ROTATE_SEC - 0.01).step).toBe(0);
    const mid = resolveLedRotation(LED_ROTATE_SEC + LED_WIPE_SEC / 2);
    expect(mid.step).toBe(1);
    expect(mid.prevStep).toBe(0);
    expect(mid.wipe).toBeCloseTo(0.5, 5);
    expect(resolveLedRotation(LED_ROTATE_SEC + LED_WIPE_SEC + 0.01).wipe).toBe(1);
    // four slots, then back to the baked boards (with a wipe in from slot 3)
    const lap = resolveLedRotation(LED_ROTATE_SEC * 4 + 0.1);
    expect(lap.step).toBe(0);
    expect(lap.prevStep).toBe(3);
    expect(lap.wipe).toBeLessThan(1);
    expect(resolveLedRotation(-5)).toEqual({ step: 0, prevStep: 3, wipe: 1 });
    const colors = ['#a', '#b', '#c', '#d'];
    expect(resolveLedBoardColor(colors, 0, 0)).toBe('#a');
    expect(resolveLedBoardColor(colors, 1, 0)).toBe('#b');
    expect(resolveLedBoardColor(colors, 1, 1)).toBe('#c');
    expect(resolveLedBoardColor(colors, 3, 2)).toBe('#b');
  });

  it('draws nothing extra on the baked slot, panels on later slots, and stays deterministic', () => {
    const base = { theme: 'none' as const, speedMult: 1 as const, homeColor: '#dc2626', awayColor: '#2563eb' };
    const settled = recordingCtx();
    drawStadiumLiveDetails(settled.ctx, proj, { ...base, simTime: 3 });
    const rotated = recordingCtx();
    drawStadiumLiveDetails(rotated.ctx, proj, { ...base, simTime: LED_ROTATE_SEC + 2 });
    expect(boardRows(rotated.calls).length).toBeGreaterThan(boardRows(settled.calls).length + 30);
    const again = recordingCtx();
    drawStadiumLiveDetails(again.ctx, proj, { ...base, simTime: LED_ROTATE_SEC + 2 });
    expect(again.calls).toEqual(rotated.calls);
    // 4x stays light: no live details at all
    const fast = recordingCtx();
    drawStadiumLiveDetails(fast.ctx, proj, { ...base, speedMult: 4, simTime: LED_ROTATE_SEC + 2 });
    expect(fast.calls).toHaveLength(0);
  });

  it('a goal paints the scoring colour with marching chevrons, then lets go', () => {
    const base = { theme: 'none' as const, speedMult: 1 as const, homeColor: '#dc2626', awayColor: '#2563eb' };
    const goal = recordingCtx();
    drawStadiumLiveDetails(goal.ctx, proj, { ...base, simTime: 3, goalBoard: { color: '#dc2626', age: 2.5 } });
    const styles = new Set(goal.calls.map((c) => c.style));
    expect([...styles].some((s) => s.startsWith('rgba(220, 38, 38'))).toBe(true);
    const chevA = goal.calls.filter((c) => c.w === 2 && c.h === 1).map((c) => c.x);
    const later = recordingCtx();
    drawStadiumLiveDetails(later.ctx, proj, { ...base, simTime: 3.1, goalBoard: { color: '#dc2626', age: 2.6 } });
    const chevB = later.calls.filter((c) => c.w === 2 && c.h === 1).map((c) => c.x);
    expect(chevA.length).toBeGreaterThan(40);
    expect(chevB).not.toEqual(chevA);
    const over = recordingCtx();
    drawStadiumLiveDetails(over.ctx, proj, {
      ...base,
      simTime: 3,
      goalBoard: { color: '#dc2626', age: LED_GOAL_BOARD_SEC + 0.1 },
    });
    expect([...new Set(over.calls.map((c) => c.style))].some((s) => s.startsWith('rgba(220, 38, 38'))).toBe(false);
  });

  it('render source: wired into the match screen, no randomness, name pill widths cached', () => {
    const renderer = rendererSrc;
    const ledBlock = renderer.slice(renderer.indexOf('export const LED_ROTATE_SEC'), renderer.indexOf('export function drawStadiumLiveDetails'));
    expect(ledBlock.length).toBeGreaterThan(1000);
    expect(ledBlock).not.toMatch(/Math\.random|nextSimRng/);
    const match = matchSrc;
    expect(match).toMatch(/goalBoard: ledGoalAge >= 0 && ledGoalAge < LED_GOAL_BOARD_SEC \? ledGoalBoard : null/);
    expect(match).toMatch(/ledGoalIsHome = sim\.director\.isHomeAttack/);
    expect(match).toMatch(/const measureNamePillText = /);
    const pillBlock = match.slice(match.indexOf('const measureNamePillText'), match.indexOf('const drawRealNameRolePill'));
    expect((pillBlock.match(/measureText\(/g) ?? []).length).toBe(1);
  });
});
