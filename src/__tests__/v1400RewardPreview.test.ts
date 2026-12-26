import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasteryRewardPreview } from '../components/legacy/MasteryRewardPreview';
import { MASTERY_DEFINITIONS } from '../data/masteryCodex';
import type { ManagerAvatarConfig, ManagerGenderId, ManagerHairStyleId } from '../types/game';

const REWARDS = MASTERY_DEFINITIONS.flatMap((m) => (m.reward ? [m.reward] : []));
/** the inner side of the box in the codex, in css pixels */
const BOX = 56;
const LOOKS: readonly (readonly [ManagerGenderId, ManagerHairStyleId])[] = [
  ['male', 'fluffy'],
  ['male', 'buzz'],
  ['female', 'long_wave'],
  ['female', 'pixie'],
];

function markup(reward: (typeof REWARDS)[number], locked: boolean, [gender, hairStyle] = LOOKS[0]): string {
  const avatar: ManagerAvatarConfig = {
    gender,
    skinTone: 'peach',
    hairStyle,
    hairColor: 'brown',
    outfit: gender === 'female' ? 'female_blazer' : 'classic_suit',
  };
  return renderToStaticMarkup(
    createElement(MasteryRewardPreview, { reward, locked, avatar, clubPrimaryColor: '#c8102e', clubSecondaryColor: '#ffffff' }),
  );
}

/** The coach of v15.3 is taller than the box: he is scaled to its height, so he is read a dot an entry. */
function paintCoach(html: string): { readonly cols: number; readonly dots: string[] } {
  const num = (name: string) => Number(new RegExp(`${name}="(\\d+)"`).exec(html)?.[1]);
  const [cols, rows] = (/viewBox="0 0 (\d+) (\d+)"/.exec(html) ?? []).slice(1).map(Number);
  expect(num('width')).toBeLessThanOrEqual(BOX);
  expect(num('height')).toBeLessThanOrEqual(BOX);
  expect(num('width') / num('height')).toBeCloseTo(cols / rows, 1);
  const dots = Array.from({ length: cols * rows }, () => '');
  for (const [tag] of html.matchAll(/<path[^>]*>/g)) {
    const ink = /fill="(#[0-9a-f]{6})"/.exec(tag)?.[1] ?? '';
    for (const [, x, y, w] of tag.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
      for (let i = 0; i < Number(w); i++) {
        expect(Number(x) + i < cols && Number(y) < rows, `${x},${y} is cut off`).toBe(true);
        dots[Number(y) * cols + Number(x) + i] = ink;
      }
    }
  }
  return { cols, dots };
}

/** The picture as it lands in the box, one entry a css pixel; a dot outside the box is an error. */
function paint(html: string): string[] {
  const num = (name: string) => Number(new RegExp(`${name}="(\\d+)"`).exec(html)?.[1]);
  const [cols, rows] = (/viewBox="0 0 (\d+) (\d+)"/.exec(html) ?? []).slice(1).map(Number);
  const dot = num('width') / cols;
  expect(Number.isInteger(dot)).toBe(true);
  expect(num('height')).toBe(rows * dot);
  const left = (BOX - cols * dot) / 2;
  const top = (BOX - rows * dot) / 2;
  const box = Array.from({ length: BOX * BOX }, () => '');
  for (const [tag] of html.matchAll(/<path[^>]*>/g)) {
    const ink = /fill="(#[0-9a-f]{6})"/.exec(tag)?.[1] ?? '';
    for (const [, x, y, w, h] of tag.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)/g)) {
      for (let py = top + Number(y) * dot; py < top + (Number(y) + Number(h)) * dot; py++) {
        for (let px = left + Number(x) * dot; px < left + (Number(x) + Number(w)) * dot; px++) {
          expect(px >= 0 && py >= 0 && px < BOX && py < BOX, `${px},${py} is cut off`).toBe(true);
          box[py * BOX + px] = ink;
        }
      }
    }
  }
  return box;
}

const inksOf = (picture: readonly string[]) => new Set(picture.filter((ink) => ink !== ''));

describe('v14.0 reward previews of the codex', () => {
  it.each(LOOKS)('no two locked rewards look alike and none is cut off (%s, %s)', (...look) => {
    const pictures = REWARDS.map((reward) => (reward.kind === 'outfit' ? paintCoach(markup(reward, true, look)).dots : paint(markup(reward, true, look))));
    pictures.forEach((a, i) => {
      for (let j = i + 1; j < pictures.length; j++) {
        // an outfit and a swatch are not drawn on the same grid
        if (a.length !== pictures[j].length) continue;
        const other = a.filter((ink, k) => ink !== pictures[j][k]).length;
        expect(other, `${REWARDS[i].label} / ${REWARDS[j].label}`).toBeGreaterThan(150);
      }
    });
  });

  it('a locked outfit keeps its cut in three dark tones', () => {
    for (const look of LOOKS) {
      for (const reward of REWARDS) {
        if (reward.kind !== 'outfit') continue;
        // below the head: shirt, scarf and hands, cloth and lapels, dark cloth
        const { cols, dots } = paintCoach(markup(reward, true, look));
        const clothes = dots.slice(45 * cols);
        expect(inksOf(clothes).size, reward.label).toBe(3);
        for (const ink of inksOf(clothes)) {
          expect(clothes.filter((c) => c === ink).length, `${reward.label} ${ink}`).toBeGreaterThan(10);
        }
      }
    }
  });

  it('each locked cabinet carries its own mark on the same frame', () => {
    const cabinets = REWARDS.filter((r) => r.kind === 'cabinet').map((r) => paint(markup(r, true)));
    expect(cabinets).toHaveLength(3);
    const marks = cabinets.map((c) => c.map((ink) => (ink === '#465673' ? 1 : 0)));
    for (const [i, mark] of marks.entries()) {
      expect(mark.filter(Boolean).length).toBeGreaterThan(150);
      for (const other of marks.slice(i + 1)) expect(mark.filter((m, k) => m !== other[k]).length).toBeGreaterThan(250);
    }
    const frames = cabinets.map((c) => c.map((ink) => ink !== ''));
    expect(frames[1]).toEqual(frames[0]);
    expect(frames[2]).toEqual(frames[0]);
  });

  it('open cabinets differ in their drawing, not only in their inks', () => {
    const cabinets = REWARDS.filter((r) => r.kind === 'cabinet').map((r) => paint(markup(r, false)));
    for (const [i, a] of cabinets.entries()) {
      for (const b of cabinets.slice(i + 1)) {
        // each ink of one read as the ink of the other it covers most
        const pairs = new Map<string, Map<string, number>>();
        a.forEach((ink, k) => {
          const row = pairs.get(ink) ?? new Map<string, number>();
          pairs.set(ink, row.set(b[k], (row.get(b[k]) ?? 0) + 1));
        });
        const same = [...pairs.values()].reduce((sum, row) => sum + Math.max(...row.values()), 0);
        expect(a.length - same).toBeGreaterThan(200);
      }
    }
  });

  it('a locked relic shows the lines inside it, in one tone', () => {
    for (const reward of REWARDS) {
      if (reward.kind !== 'relic') continue;
      const [open, locked] = [false, true].map((l) => paint(markup(reward, l)));
      expect(inksOf(locked).size, reward.label).toBe(1);
      // it lies inside the drawing, and at least the outline is left out
      expect(locked.every((ink, i) => ink === '' || open[i] !== ''), reward.label).toBe(true);
      expect(open.every((ink, i) => ink !== '#141016' || locked[i] === ''), reward.label).toBe(true);
    }
  });
});
