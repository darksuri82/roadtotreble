import { BALL, HOUSE, PHOTO_H, PHOTO_W, bands, mesh, photoArt } from '../../../common/newsPhotos/photoKit';
import { PixelCanvas, box, capsule, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import type { ChroniclePicture } from '../pictureTypes';

/** paints something with a dark edge of one dot around it, like the men have */
function edged(c: PixelCanvas, draw: (t: PixelCanvas) => void, ink = '0'): void {
  const t = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(t);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++)
      if (!t.at(x, y) && (t.at(x - 1, y) || t.at(x + 1, y) || t.at(x, y - 1) || t.at(x, y + 1))) c.px(x, y, ink);
  c.blit(t, 0, 0);
}

/** a heart-shaped leaf of the length `s`: its point at x y, `turn` the way it grows, `flat` how much we see it from the side */
function heart(x: number, y: number, turn: number, s: number, flat = 1): Shape {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    x0: Math.floor(x - s * 1.1), y0: Math.floor(y - s * 1.1), x1: Math.ceil(x + s * 1.1), y1: Math.ceil(y + s * 1.1),
    has: (px, py) => {
      const dx = px + 0.5 - x;
      const dy = (py + 0.5 - y) * flat;
      const u = (dx * cos + dy * sin) / s;
      const v = Math.abs(dy * cos - dx * sin) / s;
      return (u > 0 && u < 0.5 && v < u * 0.8) || (u >= 0.5 && u < 0.74 && v < 0.36) || (u - 0.72) ** 2 + (v - 0.25) ** 2 < 0.073;
    },
  };
}

/** from the side, on the ridge of the field: the groundsman on his mower lifts his cap */
const MOWER_MAN = [
  '.....00000................',
  '....0000000...............',
  '......00..................',
  '......00...0000...........',
  '......00..000000..........',
  '......000.000000..........',
  '.......00.000000..........',
  '.......0000000............',
  '........00000000..........',
  '.........00000000.........',
  '.........0000.0000...0....',
  '.........00000..0000.0....',
  '.........00000....000.....',
  '......0..00000.....00.....',
  '......0..00000000..00.....',
  '......000000000000.00.....',
  '......0000000..000.0000000',
  '....00000000000000000000000',
  '...000000000000000000000000',
  '...00000000000000000000000',
  '....0000..00000000.00000..',
  '...000000.000000000000000.',
  '...00000000000000000.00000',
  '...000000..........0.000..',
  '....0000..................',
];

/** early morning: the mown stripes run dead straight, only around the four-leaf clover they do not */
const LUCKY_CLOVER: ChroniclePicture = {
  label: '네잎클로버를 피해 깎은 잔디밭에서 공을 다루는 선수',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 22], ['5', 22], ['6', 8]]);
      c.fill(oval(178, 46, 19, 19), 'a');
      for (let i = 0; i < 24; i++) if (Math.abs(i * 16 - 178) > 24) c.fill(oval(i * 16, 52, 12, 5 + scatter(i, 4, 6)), 'h');
      c.rect(0, 50, 360, 94, 'h');
      for (let y = 50; y < 144; y++) for (let x = 0; x < 360; x++) {
        const t = y - 46;
        const gx = ((x - 178) / t) * 88 + 88;
        const gz = 290 * (88 / t - 1);
        const r2 = gx * gx + gz * gz;
        const a = 44;
        if (r2 < a * a) c.px(x, y, 'g');
        else if (((Math.floor((gx * (1 - (a * a) / r2)) / 58 + 0.62) % 2) + 2) % 2) c.px(x, y, 'G');
      }
      c.tint(box(0, 50, 360, 3), { G: 'h' });
      c.art(164, 27, MOWER_MAN);
      // the sun stands behind everything: shade falls towards us
      c.tint(poly([[280, 122], [292, 122], [334, 144], [300, 144]]), { G: 'g', h: 'g' });
      const stem = (dx: number, ink: string, w: number) => { for (let y = 62; y < 138; y++) f.rect(Math.round(84 + dx + Math.sin((y - 62) / 26) * 5), y, w, 1, ink); };
      stem(-1, '0', 6);
      stem(0, 'w', 4);
      stem(0, 'G', 1);
      edged(f, (l) => {
        for (const turn of [0.42, 1.99, 3.56, 5.13]) l.fill(heart(86 + Math.cos(turn) * 2, 58 + Math.sin(turn) * 2, turn, 46), 'w');
      });
      for (const turn of [0.42, 1.99, 3.56, 5.13]) {
        const at = (s: number) => heart(86 + Math.cos(turn) * 2, 58 + Math.sin(turn) * 2, turn, s);
        f.fill(at(29), 'z').fill(at(22), 'w');
        f.line(86, 58, Math.round(86 + Math.cos(turn) * 34), Math.round(58 + Math.sin(turn) * 34), 'G');
      }
      // dew
      for (const [x, y] of [[112, 48], [60, 74], [98, 92]] as const) f.rect(x, y, 3, 3, '7').rect(x, y, 2, 2, '8');
      for (const [x, h] of [[58, 12], [64, 18], [70, 10], [96, 14], [103, 20], [110, 11]] as const) f.fill(poly([[x, 144], [x + 2, 144 - h - 6], [x + 5, 144]]), 'h');
      f.art(302, 74, BALL);
    }),
    palette: { ...HOUSE, w: '#347a50', z: '#62a06c' },
  },
  people: [{ who: 'star', shirt: 'own', x: 286, footY: 122, action: 'dribble_run', frame: 2, view: 1, faceMood: 'joy' }],
};

const FLAT_CAP = [
  '......66666.....',
  '....666666666...',
  '..66666666666...',
  '.6655566666665..',
  '5555555555555555',
  '4444445555555555',
  '444444..........',
];

/** a man in a dark coat behind the rail; `lift` is how high he holds his cap over his head */
function saluter(c: PixelCanvas, x: number, y: number, lift: number, cap: Readonly<Record<string, string>>, wide = 0): void {
  c.rect(x - 5, y, 10, 12, '0').rect(x - 6, y + 2, 12, 8, '0').rect(x - 7, y + 4, 14, 3, '0').rect(x - 3, y + 12, 6, 2, '0');
  c.rect(x - 7 - wide, y + 13, 14 + wide * 2, 2, '0').rect(x - 9 - wide, y + 14, 18 + wide * 2, 3, '0').rect(x - 11 - wide, y + 16, 22 + wide * 2, 40, '0');
  // the sun on his left side
  c.rect(x - 6, y + 2, 1, 7, 'b').rect(x - 5, y, 1, 2, 'b').rect(x - 11 - wide, y + 17, 1, 40, 'b').rect(x - 10 - wide, y + 15, 2, 1, 'b').rect(x - 8 - wide, y + 13, 5 + wide, 1, 'b');
  if (lift > 0) {
    // elbow out, forearm up to the cap
    const elbow = y + 9 - Math.round(lift / 2);
    c.fill(capsule(x + 8, y + 18, 3.4, x + 14, elbow, 3), '0').fill(capsule(x + 14, elbow, 3, x + 7, y - lift, 2.6), '0');
  }
  c.art(x - 9, y - 5 - lift, FLAT_CAP, { inks: cap });
}

const TWEEDS = [{ 5: '4', 6: '5', 4: '3' }, { 5: 'f', 6: 'b', 4: 'e' }, {}] as const;

/** dust that hangs in the sunbeams under the roof */
function dust(c: PixelCanvas, from: number, n: number): void {
  for (let i = from; i < from + n; i++) {
    const beam = [14, 140, 266][i % 3];
    const y = 13 + scatter(i, 22, 17);
    c.px(beam + (y - 10) + scatter(i, 21, 50) - 30, y, 'y');
  }
}

/** an old wooden stand: the caps go up as he passes, down to the smallest */
const CAP_SALUTE: ChroniclePicture = {
  label: '옛날 나무 관중석 앞을 지나는 선수에게 모자를 들어 보이는 사람들',
  art: photoArt((c) => {
    c.rect(0, 0, 360, 100, 'e');
    for (let y = 18; y < 90; y += 12) c.rect(0, y, 360, 1, 'd');
    // the low sun comes in under the roof
    for (const x of [-30, 96, 222]) c.tint(poly([[x, 10], [x + 62, 10], [x + 150, 90], [x + 74, 90]]), { e: 'f', d: 'e' });
    c.rect(0, 0, 360, 9, 'd').rect(0, 9, 360, 2, '0').rect(0, 6, 360, 1, 'f');
    for (const x of [40, 178, 316]) c.rect(x, 9, 7, 82, 'd').rect(x, 9, 2, 82, 'b').fill(poly([[x + 7, 10], [x + 22, 10], [x + 7, 26]]), 'd').fill(poly([[x, 10], [x - 15, 10], [x, 26]]), 'd');
    const lifts = [0, 3, 9, 15, 17, 11, 5];
    lifts.forEach((lift, i) => saluter(c, 20 + i * 46, 46 + scatter(i, 23, 3) * 3, lift, TWEEDS[i % 3], [0, 3, 0, 1, 4, 0, 0][i]));
    for (const [x, y, len] of [[112, 46 + scatter(2, 23, 3) * 3, 26], [296, 46 + scatter(6, 23, 3) * 3, 26]] as const) c.rect(x - 6, y + 13, 12, 3, 'P').rect(x + 1, y + 15, 5, len, 'P').rect(x + 1, y + 21, 5, 3, 'S').rect(x + 1, y + 28, 5, 3, 'S');
    // the last one
    c.rect(333, 70, 9, 9, '0').rect(332, 71, 11, 6, '0').rect(330, 80, 15, 14, '0').rect(332, 71, 1, 6, 'b');
    c.fill(capsule(332, 84, 2, 325, 74, 2), '0').fill(capsule(325, 74, 2, 328, 62, 2), '0').fill(capsule(343, 84, 2, 349, 74, 2), '0').fill(capsule(349, 74, 2, 346, 62, 2), '0');
    edged(c, (t) => {
      t.fill(poly([[319, 64], [322, 58], [331, 53], [343, 49], [351, 51], [356, 58], [355, 64]]), '5').fill(poly([[325, 57], [333, 53], [343, 50], [348, 52], [340, 56], [329, 59]]), '6');
      t.rect(321, 61, 34, 3, '4').rect(313, 63, 20, 3, '4').rect(314, 66, 14, 1, '3').rect(341, 48, 4, 1, '5');
    });
    // the rail with its boards
    c.rect(0, 90, 360, 20, '4').rect(0, 98, 360, 1, '3').rect(0, 106, 360, 4, '1');
    for (let x = 14; x < 360; x += 52) c.rect(x, 90, 1, 17, '3');
    c.rect(0, 86, 360, 4, '7').rect(0, 89, 360, 1, '5');
    c.rect(0, 110, 360, 34, 'G').rect(0, 110, 360, 3, 'h');
    for (let x = -20; x < 360; x += 80) c.fill(poly([[x, 113], [x + 40, 113], [x + 60, 144], [x + 14, 144]]), 'H');
    c.rect(0, 118, 360, 2, '7');
    c.tint(poly([[140, 140], [152, 140], [212, 136], [208, 132]]), { G: 'h', H: 'h', 7: '6' });
    dust(c, 0, 6);
  }, [['hero-pixel-twinkle-slow', (c) => dust(c, 6, 5)], ['hero-pixel-twinkle-delayed', (c) => dust(c, 11, 5)]]),
  people: [{ who: 'star', shirt: 'own', x: 148, footY: 140, action: 'jog', frame: 1, view: 0, faceMood: 'joy' }],
};

/** a shell that stays shut */
function shut(c: PixelCanvas, x: number, foot: number, r: number): void {
  edged(c, (t) => {
    const top: Shape = { ...oval(x, foot, r, r * 0.8), has: (px, py) => py < foot - 2 && oval(x, foot, r, r * 0.8).has(px, py) };
    t.fill(top, '3');
    for (const k of [-0.55, 0, 0.55]) t.tint({ ...top, has: (px, py) => top.has(px, py) && Math.abs(px - x - k * (py - foot + r * 1.2)) < 1 }, { 3: '4' });
    t.rect(x - r + 1, foot - 3, r * 2 - 2, 3, '4').rect(x - r + 2, foot - 1, r * 2 - 4, 1, '3');
  }, '1');
}

const FISH = [
  '...........yyyy.........',
  '........yyyyyyyyy.......',
  'x......xxxxxxxxxxxx.....',
  'xxx..xxxxxxxxxxxxxxxx...',
  'xxxxxxxxxxxxxxx888xxxx..',
  '.xxxxxyyxxxxxx88888xxxx.',
  '.xxxxxxyyxxxxx88800xxxx.',
  '.xxxxxxyyxxxxx88800xx00.',
  '.xxxxxyyxxxxxx88888xx00.',
  'xxxxxxxxyyxxxxx888xxxxx.',
  'xxx..xxxxyyxxxxxxxxxxx..',
  'x......xxxxxxxxxxxxxx...',
  '.........xxxxxxxxxx.....',
  '...........yyyy.........',
];

/** the bottom of the sea: every shell is shut but one, and there is no pearl in it */
const OYSTER_PEARL: ChroniclePicture = {
  label: '바닷속 조개껍데기 안에 진주 대신 앉아 있는 선수',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 12], ['3', 34], ['2', 72]]);
      c.rect(0, 118, 360, 26, '3').fill(oval(70, 120, 90, 8), '3').fill(oval(330, 121, 100, 9), '3');
      // the one shaft of light
      c.tint(poly([[186, 0], [252, 0], [298, 124], [134, 124]]), { 4: '5', 3: '4', 2: '3' });
      c.fill(oval(216, 128, 92, 12), '4').fill(oval(216, 128, 74, 8), '5');
      // weed at the sides
      for (const [x, h, k] of [[10, 66, 1], [20, 44, 2], [338, 58, 1], [349, 78, 3]] as const) for (let y = 0; y < h; y++) c.rect(x + Math.round(Math.sin(y / 7 + k) * 3), 130 - y, 4, 1, 'h');
      shut(c, 44, 134, 17);
      shut(c, 92, 141, 12);
      shut(c, 318, 138, 20);
      // the upper half stands open like a fan
      edged(c, (t) => {
        const ribs = 9;
        for (let i = 0; i < ribs; i++) {
          const a = Math.PI * (1.04 + (i / (ribs - 1)) * 0.92);
          t.fill(oval(216 + Math.cos(a) * 57, 108 + Math.sin(a) * 66, 13, 13), '5');
        }
        t.fill(oval(216, 108, 62, 70), '5');
        for (let i = 0; i < ribs; i++) {
          const a = Math.PI * (1.04 + (i / (ribs - 1)) * 0.92);
          t.fill(oval(216 + Math.cos(a) * 51, 108 + Math.sin(a) * 60, 11, 11), 'w');
        }
        t.fill(oval(216, 108, 55, 63), 'w');
        for (let i = 0; i < ribs - 1; i++) {
          const a = Math.PI * (1.04 + ((i + 0.5) / (ribs - 1)) * 0.92);
          t.line(216, 108, Math.round(216 + Math.cos(a) * 57), Math.round(108 + Math.sin(a) * 66), 'z', 1);
        }
        t.fill(oval(216, 108, 34, 30), 'z');
        t.rect(130, 107, 180, 60, '').fill(oval(216, 107, 65, 11), 'z').fill(oval(216, 109, 58, 7), 'w');
      });
      // the lower half hides his legs
      edged(f, (t) => {
        for (let i = 0; i < 9; i++) {
          const k = (i - 4) / 4;
          t.fill(oval(216 + k * 56, 124 - k * k * 14, 10, 7), '5');
        }
        t.fill(oval(216, 107, 66, 22), '6');
        for (let i = 0; i < 8; i++) {
          const k = (i - 3.5) / 4;
          t.line(216 + Math.round(k * 40), 109, 216 + Math.round(k * 58), 128 - Math.round(k * k * 15), '5');
        }
        t.fill(oval(216, 107, 66, 12), '7').fill(oval(216, 105, 64, 11), '').rect(140, 84, 160, 23, '');
      });
      edged(f, (t) => t.art(106, 80, FISH));
      // it has forgotten to breathe out more than once
      f.fill(oval(124, 64, 5, 5), '7').fill(oval(124, 64, 4, 4), '4').rect(121, 61, 2, 2, '8');
    }, [['hero-pixel-twinkle-slow', (c) => { for (const [x, y] of [[290, 84], [294, 66], [288, 50]] as const) c.fill(oval(x, y, 2, 2), '6').px(x - 1, y - 1, '8'); }]]),
    palette: { ...HOUSE, w: '#b8969f', z: '#8f6c80' },
  },
  people: [{ who: 'star', shirt: 'own', x: 216, footY: 131, action: 'mate_thumbs_up', frame: 1, view: 3, faceMood: 'joy', shadow: false, within: [150, 50, 132, 66] }],
};

/** the treasure on the velvet cushion; a gold bar has to hold the door */
const VAULT_DOORSTOP: ChroniclePicture = {
  label: '은행 금고 한가운데 방석에 앉은 선수와 문을 받친 금괴',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 8, '1').rect(0, 126, 360, 18, '1').rect(0, 126, 360, 1, '3');
    // locked boxes
    c.rect(0, 14, 96, 104, '0');
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
      const x = 1 + i * 24 - 2;
      const y = 15 + j * 21;
      c.rect(x, y, 22, 19, '3').rect(x, y, 22, 1, '5').rect(x + 15, y + 8, 3, 4, '0').rect(x + 4, y + 5, 7, 3, '6').rect(x + 4, y + 12, 7, 1, '2');
    }
    // the round way in
    c.fill(oval(178, 68, 66, 66), '0').fill(oval(178, 68, 65, 65), '5').fill(oval(178, 68, 61, 61), '4').fill(oval(178, 68, 55, 55), '0');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      c.rect(Math.round(177 + Math.cos(a) * 63), Math.round(67 + Math.sin(a) * 63), 2, 2, '7');
    }
    const inside = oval(178, 68, 54, 54);
    c.fill(inside, 'f');
    const lit = (s: Shape, ink: string) => c.fill({ ...s, has: (x, y) => inside.has(x, y) && s.has(x, y) }, ink);
    lit(poly([[168, 14], [188, 14], [226, 104], [130, 104]]), 'b');
    lit(box(120, 100, 116, 30), 'e');
    lit(box(120, 100, 116, 2), 'd');
    c.rect(168, 15, 20, 3, 'a');
    // the light falls out over the sill as far as the gold
    c.fill(poly([[140, 126], [222, 126], [304, 140], [304, 144], [112, 144]]), 'e');
    // the cushion on its plinth
    edged(c, (t) => {
      t.rect(152, 118, 52, 14, '2').rect(148, 116, 60, 4, '4').rect(148, 116, 60, 1, '6').rect(152, 126, 52, 1, '3');
      t.fill(join(oval(178, 110, 28, 6), box(154, 105, 48, 10)), 'r').fill(oval(178, 106, 22, 3), 'v').rect(156, 114, 44, 1, 'c');
      for (const x of [149, 203]) t.rect(x, 104, 4, 4, 'y').rect(x, 113, 4, 4, 'y');
    });
    // the door, wide open, with its bolts
    edged(f, (t) => {
      for (const [x, y] of [[262, 40], [256, 66], [262, 92], [284, 14], [284, 120]] as const) t.rect(x - 8, y - 3, 18, 7, '7').rect(x - 8, y + 2, 18, 2, '5');
      t.fill(oval(306, 68, 46, 64), '4').fill(oval(312, 68, 46, 64), '3').fill(oval(314, 68, 38, 54), '5').fill(oval(316, 68, 34, 49), '4');
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      f.rect(Math.round(313 + Math.cos(a) * 42), Math.round(67 + Math.sin(a) * 59), 2, 3, '7');
    }
    edged(f, (t) => {
      t.fill(oval(314, 68, 20, 27), '7').fill(oval(314, 68, 16, 22), '');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - 1.57;
        t.line(314, 68, Math.round(314 + Math.cos(a) * 19), Math.round(68 + Math.sin(a) * 25), '7', 3);
      }
      t.fill(oval(314, 68, 6, 8), '8');
    });
    // the doorstop
    edged(f, (t) => t.fill(poly([[250, 138], [256, 127], [282, 127], [288, 138]]), 'y').fill(poly([[256, 127], [260, 123], [278, 123], [282, 127]]), 'a').rect(262, 131, 14, 3, 'b'));
  }, [['hero-pixel-twinkle-slow', (c) => { c.rect(281, 118, 1, 7, '8').rect(278, 121, 7, 1, '8'); }]]),
  people: [{ who: 'star', shirt: 'own', x: 178, footY: 112, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'joy', shadow: false }],
};

/** a pale afternoon on the lake: the big one has bitten on the smallest rod */
const ICE_FISHING: ChroniclePicture = {
  label: '얼어붙은 호수의 얼음 구멍에서 선수를 낚은 감독과 옆 구멍에서 구경하는 물범',
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 20], ['4', 14], ['v', 14], ['x', 10]]);
    // the far shore
    for (let i = 0; i < 46; i++) {
      const x = i * 8 + scatter(i, 31, 5);
      const h = 12 + scatter(i, 32, 14);
      if (i > 32 && i < 38) continue;
      c.fill(poly([[x - 5, 58], [x, 58 - h], [x + 5, 58]]), i % 3 ? '1' : '2').fill(poly([[x - 4, 52], [x, 58 - h - 3], [x + 4, 52]]), i % 3 ? '1' : '2');
    }
    c.rect(0, 54, 360, 5, '1').rect(260, 54, 48, 4, '2');
    c.rect(0, 58, 360, 86, '4').rect(0, 58, 360, 2, '6');
    // snow at the edges
    c.fill(join(oval(26, 147, 90, 9), oval(336, 149, 100, 16)), '5').fill(join(oval(4, 149, 54, 8), oval(356, 153, 52, 11)), '6');
    for (const [x, y, w] of [[0, 67, 84], [118, 74, 62], [262, 69, 98], [286, 92, 74]] as const) c.rect(x, y, w, 2, '5');
    // cracks
    c.line(284, 132, 262, 122, '3').line(262, 122, 246, 117, '3').line(274, 127, 318, 119, '3').line(0, 112, 26, 106, '3').line(318, 119, 330, 122, '3');
    // blue shade to the right
    c.fill(poly([[136, 126], [148, 126], [196, 136], [182, 137]]), '3').fill(poly([[72, 124], [94, 124], [126, 132], [102, 132]]), '3');
    // the hole with its white rim
    c.fill(oval(216, 116, 34, 10), '7').fill(oval(216, 116, 29, 7), '0').fill(oval(216, 118, 26, 5), '1');
    // the folding stool
    c.line(74, 106, 94, 125, '0', 3).line(94, 106, 74, 125, '0', 3).rect(70, 101, 28, 6, '0').rect(71, 102, 26, 3, 'r');
    // a seal has come up through a hole of its own to see what he has got
    c.fill(oval(40, 113, 25, 8), '7').fill(oval(40, 113, 21, 5), '0');
    edged(c, (t) => {
      t.fill(join(oval(40, 100, 11, 10), poly([[29, 100], [51, 100], [54, 113], [26, 113]])), '5').fill(oval(38, 95, 7, 3), '6').fill(oval(46, 104, 7, 5), '7');
      t.rect(45, 100, 4, 3, '0').rect(46, 103, 1, 3, '0').rect(38, 97, 3, 3, '0').rect(48, 96, 2, 3, '0').px(42, 106, '5').px(50, 106, '5');
    });
    c.fill({ ...oval(40, 113, 25, 8), has: (x, y) => y > 113 && oval(40, 113, 25, 8).has(x, y) && !oval(40, 112, 21, 6).has(x, y) }, '7');
    // the front rim before him
    f.fill({ ...oval(216, 116, 34, 10), has: (x, y) => y > 118 && oval(216, 116, 34, 10).has(x, y) && !oval(216, 115, 29, 8).has(x, y) }, '7');
    for (const x of [193, 234] as const) f.rect(x, 114, 7, 1, '5');
    // a toy rod, bent to the last
    f.line(157, 92, 168, 84, '0', 3).line(168, 84, 182, 74, 'y', 2).line(182, 74, 193, 71, 'y', 2).line(193, 71, 200, 74, 'y', 2).rect(162, 90, 4, 5, '7').px(163, 92, '0');
    f.line(201, 76, 203, 109, '8');
    f.rect(203, 109, 1, 5, '7').rect(204, 113, 3, 1, '7').rect(206, 111, 1, 2, '7');
  }),
  people: [
    { who: 'manager', x: 147, footY: 127, side: true, arm: 'point' },
    { who: 'star', shirt: 'own', x: 216, footY: 138, action: 'corner_arm_raise_signal', frame: 5, view: 1, flip: true, faceMood: 'joy', shadow: false, within: [170, 60, 100, 59] },
  ],
};

/** a low car under its cover, `x` the tail and `foot` the ground; it looks to the right */
function covered(c: PixelCanvas, x: number, foot: number, inks: string): void {
  edged(c, (t) => {
    for (const w of [16, 62]) t.fill(oval(x + w, foot - 7, 7, 7), '1').fill(oval(x + w, foot - 7, 3, 3), '5');
    t.fill(poly([[x, foot - 22], [x + 12, foot - 25], [x + 27, foot - 35], [x + 44, foot - 35], [x + 58, foot - 23], [x + 78, foot - 17], [x + 81, foot - 7], [x + 78, foot - 5], [x + 2, foot - 5], [x - 1, foot - 14]]), inks[0]);
    t.fill(poly([[x + 27, foot - 35], [x + 44, foot - 35], [x + 58, foot - 23], [x + 78, foot - 17], [x + 79, foot - 14], [x + 56, foot - 19], [x + 42, foot - 31], [x + 27, foot - 31]]), inks[1]);
    for (const [dx, y] of [[22, 28], [47, 24], [66, 16]] as const) t.line(x + dx, foot - y, x + dx - 5, foot - 7, inks[2], 2);
    t.rect(x + 1, foot - 6, 78, 1, inks[2]);
  });
}

const ring = (x: number, y: number, r: number, w: number): Shape => ({ ...oval(x, y, r, r), has: (px, py) => oval(x, y, r, r).has(px, py) && !oval(x, y, r - w, r - w).has(px, py) });

/** nightfall on the players' car park, and the only lamp shines on the one with the bicycle */
const BIKE_RACK: ChroniclePicture = {
  label: '덮개를 씌운 고급 차들을 지나 가로등 아래 자전거로 걸어가는 선수',
  when: (s) => !s.dear,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['u', 30], ['v', 28]]);
      c.rect(0, 58, 360, 18, 'g').rect(0, 56, 360, 4, 'h');
      for (let x = 0; x < 360; x += 45) c.rect(x, 60, 1, 14, '0');
      c.rect(0, 74, 360, 70, '3').rect(0, 74, 360, 3, '5').rect(0, 77, 360, 1, '1');
      for (const x of [30, 122, 214]) c.fill(poly([[x + 10, 78], [x + 13, 78], [x - 25, 144], [x - 30, 144]]), '5');
      // the lamp, its cone and the pool under it
      c.tint(join(poly([[272, 14], [296, 14], [366, 126], [196, 126]]), oval(281, 126, 85, 15)), { u: 'w', v: 'z', g: 'h', h: 'G', 3: '4', 5: '6' }).tint(oval(290, 127, 62, 9), { 4: '5' });
      c.rect(262, 6, 4, 72, '0').rect(262, 5, 34, 4, '0').rect(270, 8, 28, 5, '0').rect(272, 12, 24, 3, 'a');
      c.fill(poly([[230, 125], [246, 125], [226, 131], [206, 131]]), '3').rect(280, 126, 70, 2, '3');
      // the cars stand outside in the blue
      c.fill(join(box(0, 111, 218, 7), oval(218, 114, 8, 4)), '2');
      for (const x of [-40, 52, 144]) covered(c, x, 116, '465');
      // the rack
      for (const x of [276, 296, 316, 336]) c.rect(x, 98, 2, 26, '6').rect(x + 10, 98, 2, 26, '6').rect(x, 96, 12, 2, '7');
      c.rect(270, 122, 84, 3, '6').rect(270, 125, 84, 1, '1');
      // the bicycle
      edged(f, (t) => {
        for (const x of [292, 334]) t.fill(ring(x, 114, 13, 2), '1').fill(ring(x, 114, 11, 1), '6').rect(x - 1, 113, 3, 3, '7');
        t.line(292, 114, 310, 114, 'x', 2).line(292, 114, 304, 96, 'x', 2).line(310, 114, 303, 92, 'x', 2).line(310, 114, 327, 96, 'x', 2).line(304, 97, 326, 94, 'x', 2).line(325, 88, 334, 114, 'x', 2);
        t.rect(296, 89, 14, 3, 'd').rect(320, 86, 9, 2, '7').rect(317, 86, 4, 2, 'd').rect(307, 114, 6, 6, '7').rect(311, 119, 6, 2, 'd');
        // the ball rides in front, the scarf keeps it there
        const leather = oval(343, 78, 9, 9);
        const patches = join(oval(343, 78, 2.6, 2.6), ...Array.from({ length: 5 }, (_, i) => oval(343 + Math.sin(i * 1.257) * 8, 78 - Math.cos(i * 1.257) * 8, 2.3, 2.3)));
        t.fill(leather, '8').fill({ ...leather, has: (x, y) => leather.has(x, y) && patches.has(x, y) }, '0');
        t.rect(331, 84, 21, 13, 'b').rect(331, 84, 21, 2, 'y');
        for (const y of [89, 93]) t.rect(331, y, 21, 1, 'f');
        t.rect(335, 74, 4, 23, 'P').rect(335, 79, 4, 3, 'S').rect(335, 86, 4, 3, 'S').rect(335, 92, 4, 3, 'S').rect(334, 97, 5, 9, 'P').rect(334, 101, 5, 3, 'S').rect(336, 72, 3, 2, 'P');
      });
    }),
    palette: { ...HOUSE, w: '#483a66', z: '#83506a' },
  },
  people: [{ who: 'star', shirt: 'own', x: 238, footY: 127, action: 'celebrate_fist_pump', frame: 2, view: 1, faceMood: 'joy' }],
};

/** a head of lettuce */
function lettuce(c: PixelCanvas, x: number, y: number): void {
  c.fill(oval(x, y, 7, 4), 'g').fill(oval(x, y - 1, 6, 4), 'H').rect(x - 2, y - 4, 4, 3, 'w').rect(x - 5, y - 2, 2, 1, 'w').rect(x + 3, y - 2, 2, 1, 'w');
}

/** the seed cost next to nothing, and nobody knows how far up it goes */
const BEAN_GIANT: ChroniclePicture = {
  label: '작은 화분에서 하늘까지 자란 콩 줄기에 앉은 선수',
  when: (s) => !s.dear,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 40], ['5', 44]]);
      for (const [x, y, w] of [[30, 22, 52], [286, 14, 44]] as const) c.rect(x, y, w, 4, '6').rect(x + 10, y - 3, w - 24, 3, '6');
      // railway bank, hedge, sheds
      c.rect(0, 74, 360, 16, 'h');
      for (let i = 0; i < 24; i++) c.fill(oval(i * 16 + 4, 76, 11, 5 + scatter(i, 41, 5)), 'h');
      for (const [x, w, wall, roof] of [[14, 34, 'c', '2'], [74, 28, '3', 'd'], [318, 30, '3', 'c']] as const) {
        c.rect(x, 66, w, 26, wall).fill(poly([[x - 4, 67], [x + 3, 56], [x + w - 3, 56], [x + w + 4, 67]]), roof).rect(x + w - 12, 74, 8, 18, 'd').rect(x + 4, 73, 10, 8, '6').rect(x + 5, 74, 8, 6, '4').rect(x + 8, 73, 1, 8, '6');
      }
      c.rect(0, 90, 360, 54, 'e');
      for (const [y, h] of [[90, 3], [103, 4], [119, 5], [138, 6]] as const) c.rect(0, y, 360, h, 'd');
      c.rect(0, 89, 360, 2, 'g');
      for (let i = 0; i < 24; i++) if (Math.abs(i * 16 - 186) > 26) lettuce(c, i * 16 + 2, 100);
      for (let i = 0; i < 19; i++) if (Math.abs(i * 20 - 176) > 40) lettuce(c, i * 20 + 2, 116);
      // rain barrel
      edged(c, (t) => t.fill(join(box(112, 72, 18, 22), oval(121, 83, 11, 11)), 'f').rect(111, 77, 20, 2, '5').rect(111, 88, 20, 2, '5').rect(112, 71, 18, 2, '4'));
      // the stalk: two strands that wind round each other
      const way = (y: number) => 196 + Math.sin(y / 23) * 6;
      for (let y = 0; y < 122; y++) {
        const x = Math.round(way(y));
        const k = Math.sin(y / 7) * 4;
        c.rect(x - 8, y, 17, 1, '0').rect(x - 7, y, 15, 1, 'H').rect(Math.round(x - 3 + k), y, 6, 1, 'w').rect(Math.round(x - 4 + k), y, 1, 1, 'g').rect(x + 6, y, 2, 1, 'G');
      }
      // leaves; the biggest is a bench
      edged(c, (t) => {
        t.fill(heart(190, 22, 3.5, 50), 'H').fill(heart(190, 22, 3.5, 42), 'w').line(190, 22, 150, 6, 'G', 2);
        t.fill(heart(190, 72, 3.3, 38), 'H').fill(heart(190, 72, 3.3, 31), 'w').line(190, 72, 160, 67, 'G', 2);
        t.fill(heart(206, 10, -0.5, 34), 'H').fill(heart(206, 10, -0.5, 27), 'w');
      });
      edged(c, (t) => t.fill(heart(202, 61, 0.02, 92, 2.6), 'G').fill(heart(204, 58, 0.02, 90, 2.8), 'w').line(204, 58, 284, 59, 'H', 1));
      // the pot
      edged(f, (t) => t.fill(poly([[180, 122], [212, 122], [208, 140], [184, 140]]), 'x').rect(177, 117, 38, 6, 'x').rect(177, 122, 38, 1, 'c').fill(poly([[204, 123], [212, 123], [208, 140], [202, 140]]), 'c'));
      edged(f, (t) => t.fill(ring(157, 121, 7, 2), '7').rect(148, 122, 17, 8, '').rect(151, 122, 13, 11, '6').rect(151, 122, 3, 11, '7').line(164, 131, 172, 122, '6', 3).rect(170, 119, 5, 4, '7'));
      // what it all came out of
      edged(f, (t) => t.rect(232, 126, 2, 14, 'b').rect(227, 113, 12, 15, '7').rect(229, 116, 8, 6, 'G').rect(231, 118, 4, 2, 'w').rect(229, 124, 8, 1, '5'));
    }),
    palette: { ...HOUSE, w: '#3f8a55' },
  },
  people: [
    { who: 'star', shirt: 'own', x: 246, footY: 66, action: 'slip_sit_fall', frame: 5, view: 1, faceMood: 'joy', shadow: false },
    { who: 'manager', x: 148, footY: 138, facing: 'back' },
  ],
};

const HORSESHOE = [
  '..7777....6666..',
  '.77777....66666.',
  '.7777......6666.',
  '7777........6666',
  '7707........6066',
  '7777........6666',
  '7777........6666',
  '7707........6066',
  '7777........6666',
  '77777......66666',
  '.770777..666066.',
  '.77777777666666.',
  '...7777066666...',
  '.....777666.....',
];
const OLD_BOOT = [
  '.eeeeeeeee......',
  '.bffffffff......',
  '.bfffffff.......',
  '.bffff7f77......',
  '.bfffff7ff......',
  '.bffff7f77......',
  '.bfffff7ff......',
  '.bffffffffff....',
  '.bffffffffffff..',
  '.bfffffffffffff.',
  '.bffffffffffffff',
  '.eeeeeeeeeeeeeee',
  '.dddddddddddddd.',
  '.dddd...ddddddd.',
];
/** a gull that has sat down, it looks to the left */
const GULL = [
  '...7888......',
  '..788888.....',
  '..808888.....',
  'yyy88888.....',
  '.yy888888....',
  '...8888877...',
  '...88866667..',
  '...788666667.',
  '....7886666600',
  '.....7777....',
  '......y.y....',
  '......y.y....',
];

/** the detector was right this time: an old treasure chest, and he sits in it like in a bath */
const BEACH_DETECTOR: ChroniclePicture = {
  label: '바닷가에서 찾은 보물 상자 안에 느긋하게 앉은 선수와 금속 탐지기를 든 감독',
  when: (s) => !s.dear,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['3', 15], ['4', 41], ['5', 6]]);
      for (const [x, y, w] of [[24, 16, 60], [282, 24, 48]] as const) c.rect(x, y, w, 4, '5').rect(x + 12, y - 3, w - 30, 3, '5');
      // two gulls
      for (const [x, y] of [[118, 32], [136, 24]] as const) c.rect(x, y, 3, 1, '8').rect(x + 3, y + 1, 2, 1, '8').rect(x + 5, y, 3, 1, '8');
      c.rect(0, 62, 360, 26, '2').rect(0, 62, 360, 1, '5');
      for (const [x, y, w] of [[104, 67, 30], [284, 70, 40], [14, 66, 30], [330, 65, 22], [120, 74, 22]] as const) c.rect(x, y, w, 1, '4');
      // wet sand, then dry; the last wave runs out in two bows
      c.rect(0, 80, 360, 64, 'w').rect(0, 80, 360, 13, 'z');
      for (let x = 0; x < 360; x++) {
        const y = Math.round(79 + 3 * Math.abs(Math.sin((x + 90) / 62)));
        c.rect(x, 79, 1, y - 79, '2').rect(x, y, 1, 2, '7');
      }
      for (const [x, y, w] of [[290, 100, 44], [18, 104, 40], [306, 137, 40], [30, 138, 40]] as const) c.rect(x, y, w, 1, 'z').rect(x + 6, y + 3, w - 16, 1, 'z');
      // an old breakwater
      for (const t of [9, 12, 16, 21, 28, 38, 51]) {
        const h = Math.round(t * 0.5);
        const w = Math.max(2, Math.round(t * 0.13));
        c.rect(Math.round(86 - t * 1.9), 66 + t - h, w, h, '0').rect(Math.round(86 - t * 1.9) + w - 1, 66 + t - h, 1, h, 'f');
      }
      // shade to the right
      c.fill(oval(252, 124, 34, 8), 'z').fill(poly([[90, 127], [104, 127], [124, 134], [108, 135]]), 'z');
      // the open lid
      edged(c, (t) => {
        const lid = join(oval(206, 60, 48, 14), box(158, 60, 96, 38));
        const hollow = join(oval(206, 61, 42, 10), box(164, 61, 84, 38));
        t.fill(lid, 'f').fill(hollow, 'v').fill({ ...hollow, has: (x, y) => hollow.has(x, y) && !hollow.has(x, y - 5) }, 'u');
        for (const x of [174, 232]) t.fill({ ...box(x, 44, 7, 55), has: (px, py) => px >= x && px < x + 7 && lid.has(px, py) }, 'b').fill({ ...box(x, 44, 7, 55), has: (px, py) => px >= x && px < x + 7 && lid.has(px, py) && !lid.has(px, py - 3) }, 'y');
        t.rect(160, 90, 92, 8, 'd');
      });
      // a gull has come to see it too
      edged(c, (t) => t.art(214, 35, GULL));
      // the front of the chest, half in the sand
      edged(f, (t) => {
        t.rect(156, 98, 100, 40, 'f').rect(156, 110, 100, 1, 'e').rect(156, 122, 100, 1, 'e').rect(154, 94, 104, 5, 'f').rect(154, 94, 104, 1, 'x');
        for (const x of [170, 235]) t.rect(x, 94, 9, 44, 'b').rect(x, 94, 9, 2, 'y').rect(x, 96, 2, 42, 'y').rect(x + 4, 102, 2, 2, 'e').rect(x + 4, 115, 2, 2, 'e');
        t.rect(200, 97, 13, 14, 'y').rect(200, 109, 13, 2, 'b').rect(205, 101, 3, 3, '0').rect(206, 104, 1, 4, '0');
      });
      const heap = join(poly([[136, 134], [156, 122], [186, 128], [226, 122], [260, 113], [274, 119], [288, 134]]), oval(212, 134, 76, 7));
      f.fill(heap, 'z').fill({ ...heap, has: (x, y) => heap.has(x, y) && !heap.has(x, y - 2) && y < 124 && x < 262 }, 'w');
      for (const [x, y, w] of [[166, 131, 12], [240, 122, 14], [212, 133, 10], [190, 135, 16], [254, 132, 12]] as const) f.rect(x, y, w, 1, 'w');
      // what he had before: it lies beside its little heaps
      for (const [x, y] of [[306, 110], [344, 123]] as const) c.fill({ ...oval(x, y, 14, 11), has: (px, py) => py < y + 2 && oval(x, y, 14, 11).has(px, py) }, 'z').fill(oval(x, y + 2, 16, 3), 'z').rect(x - 7, y - 5, 6, 1, 'w').rect(x - 2, y - 8, 5, 1, 'w').rect(x + 2, y - 2, 6, 1, 'w');
      edged(c, (t) => t.art(281, 109, HORSESHOE).art(316, 120, OLD_BOOT, { flip: true }));
      // the detector is down: cuff, pole, box, disc
      edged(f, (t) => {
        t.line(118, 93, 135, 126, '7', 2).fill(oval(137, 129, 12, 3), '5').fill(oval(137, 128, 10, 2), '7');
        t.rect(120, 101, 9, 7, 'y').rect(123, 103, 3, 3, 'r');
      });
      // the grip in his fist
      f.rect(117, 90, 8, 4, '0').rect(118, 91, 6, 1, '4').rect(118, 94, 3, 3, '0');
    }, [['hero-pixel-twinkle-slow', (c) => { c.rect(253, 88, 1, 9, '8').rect(249, 92, 9, 1, '8'); }]]),
    palette: { ...HOUSE, w: '#4c3e2b', z: '#352a1f' },
  },
  people: [
    { who: 'star', shirt: 'own', x: 206, footY: 115, action: 'story_applause_overhead', frame: 5, view: 1, faceMood: 'joy', shadow: false },
    { who: 'manager', x: 109, footY: 128, side: true, arm: 'point' },
  ],
};

/** a paper label on a string */
function label(c: PixelCanvas, x: number, y: number, drop = 5): void {
  c.rect(x + 3, y, 1, drop, '7').rect(x, y + drop, 7, 9, '0').rect(x + 1, y + drop, 5, 8, '7').rect(x + 3, y + drop + 1, 1, 1, '0').rect(x + 2, y + drop + 4, 3, 1, '5').rect(x + 2, y + drop + 6, 3, 1, '5');
}

/** one mitten each: the other hand has the other one */
const MITTEN = ['...7777....', '...7777....', '...3333....', '..333333...', '..333333.33', '..333333333', '..33333333.', '..3333333..', '..333333...', '..333333...', '..333333...', '...3333....'];

/** nobody ever came to ask for him */
const LOST_PROPERTY: ChroniclePicture = {
  label: '분실물 보관소 선반에 앉아 손을 흔드는 선수',
  when: (s) => !!s.free,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '2');
    // the shelves
    c.rect(8, 0, 242, 106, 'd').rect(12, 0, 234, 106, '1');
    c.fill({ ...poly([[180, 14], [214, 14], [262, 106], [120, 106]]), has: (x, y) => x >= 12 && x < 246 && poly([[180, 14], [214, 14], [270, 106], [112, 106]]).has(x, y) }, 'e');
    for (const y of [30, 76]) c.rect(12, y, 234, 4, 'f').rect(12, y, 234, 1, 'b').rect(12, y + 4, 234, 2, '0');
    // top shelf
    edged(c, (t) => {
      t.rect(24, 14, 34, 16, 'c').rect(24, 17, 34, 2, 'x').rect(36, 11, 10, 3, 'd').rect(30, 14, 3, 16, 'b').rect(49, 14, 3, 16, 'b');
      t.fill(poly([[74, 26], [128, 21], [128, 27], [74, 29]]), '4').rect(126, 23, 14, 2, 'b').rect(138, 20, 3, 5, 'b').rect(70, 27, 5, 1, '7');
      t.rect(222, 14, 14, 13, '0').rect(218, 27, 22, 3, '0').rect(222, 23, 14, 3, 'r');
    });
    // tuba
    edged(c, (t) => {
      t.fill(oval(42, 60, 15, 15), 'b').fill(oval(42, 60, 11, 11), 'y').fill(oval(42, 60, 7, 7), 'b').fill(oval(42, 60, 4, 4), '1');
      t.fill(poly([[44, 60], [52, 60], [55, 46], [66, 37], [38, 37], [44, 46]]), 'y').rect(37, 36, 30, 3, 'a').rect(46, 44, 3, 16, 'a').rect(26, 44, 4, 14, 'y').rect(22, 42, 8, 3, 'a');
    });
    // birdcage
    edged(c, (t) => t.fill(oval(100, 52, 15, 13), 'b').rect(85, 52, 30, 21, 'b').rect(83, 72, 34, 4, 'y').rect(98, 36, 4, 3, 'y'));
    for (const [x, y] of [[88, 47], [93, 43], [98, 42], [103, 43], [108, 47]] as const) c.rect(x, y, 4, 71 - y, '1');
    c.rect(93, 60, 14, 1, 'f');
    // two cases
    edged(c, (t) => t.rect(196, 58, 44, 18, 'f').rect(196, 58, 44, 2, 'b').rect(204, 58, 4, 18, 'd').rect(228, 58, 4, 18, 'd').rect(202, 44, 32, 13, '4').rect(202, 44, 32, 2, '6').rect(213, 40, 10, 4, '5'));
    // below, half hidden by the counter
    edged(c, (t) => t.rect(24, 88, 40, 20, 'e').rect(24, 92, 40, 1, 'd').rect(76, 92, 26, 16, '3').rect(76, 92, 26, 2, '5').rect(206, 90, 32, 18, 'c').rect(206, 90, 32, 2, 'x'));
    for (const [x, y, d] of [[56, 24, 4], [52, 60, 2], [112, 58, 3], [222, 62, 2], [84, 26, 3]] as const) label(c, x, y, d);
    // one ski
    edged(c, (t) => t.fill(poly([[262, 106], [269, 106], [269, 20], [266, 10], [258, 6], [260, 12], [262, 20]]), 'r').rect(265, 20, 1, 84, 'x').rect(261, 62, 9, 8, '6'));
    label(c, 269, 62, 4);
    // the wall with one mitten of each pair
    c.rect(282, 30, 78, 1, '6');
    ['r', 'b', '5', 'H'].forEach((ink, i) => c.rect(289 + i * 17, 28, 2, 5, 'b').art(285 + i * 17, 33, MITTEN, { inks: { 3: ink } }));
    // counter
    c.rect(0, 106, 360, 5, 'b').rect(0, 106, 360, 1, 'y').rect(0, 111, 360, 2, 'd').rect(0, 113, 360, 22, 'e').rect(0, 134, 360, 10, 'd');
    for (let x = 8; x < 360; x += 58) c.rect(x, 117, 48, 14, 'd').rect(x + 1, 118, 46, 12, 'f');
    // the bell
    edged(c, (t) => t.fill({ ...oval(271, 105, 8, 9), has: (x, y) => y < 104 && oval(271, 105, 8, 9).has(x, y) }, 'y').rect(266, 98, 2, 4, 'a').rect(270, 94, 3, 2, 'a').rect(262, 104, 19, 2, 'b'));
    // the lamp
    f.rect(196, 0, 2, 6, '0').fill(poly([[190, 5], [204, 5], [218, 15], [176, 15]]), '0').rect(179, 13, 36, 1, 'G').rect(188, 15, 18, 3, 'a');
    // his own label, and nothing on it
    f.line(170, 90, 175, 92, '7').rect(172, 92, 10, 12, '0').rect(173, 93, 8, 10, 'a').rect(176, 94, 2, 1, '0');
  }),
  people: [
    { who: 'star', shirt: 'own', x: 158, footY: 93, action: 'corner_arm_raise_signal', frame: 4, view: 3, faceMood: 'joy', shadow: false },
    { who: 'manager', x: 292, footY: 137, side: true, flip: true, arm: 'plead' },
  ],
};

const NEAR_LEAF = ['....xx', '..xxxx', '.xxxxx', 'xxxxx.', 'xxxx..', 'x.....'];
const LEAF = ['..xx', '.xxx', 'xxx.', 'x...'];
const FAR_LEAF = ['.xx', 'xx.'];
const HIS_LEAF = ['....y....', '.y.yyy.y.', '.yyyyyyy.', '..yybyy..', 'yyyybyyyy', '.yyybyyy.', '..yybyy..', '....b....', '....b....'];

/** autumn has buried the whole pitch and got nothing past him */
const LEAF_KEEPER: ChroniclePicture = {
  label: '낙엽에 파묻힌 경기장에서 골문만 깨끗이 지킨 골키퍼',
  when: (s) => !!s.keeper,
  art: photoArt((c, f) => {
    bands(c, 0, [['2', 12], ['u', 28], ['v', 24], ['x', 16]]);
    // the bare wood
    for (const [x, h, w] of [[16, 76, 7], [52, 64, 4], [84, 74, 6], [128, 60, 4], [168, 68, 5], [214, 60, 4], [262, 78, 7], [300, 62, 4], [334, 72, 6]] as const) {
      c.rect(x, 80 - h, w, h, 'd');
      for (let i = 0; i < 4; i++) {
        const y = 80 - Math.round(h * (0.42 + i * 0.15));
        const len = Math.round(h * (0.28 - i * 0.05));
        // the wind bends every branch the same way
        c.line(x + (i % 2 ? w - 1 : 0), y, x + (i % 2 ? w + len : -(len >> 1)), y - (len >> 1) - 2, 'd', 2);
      }
    }
    for (let i = 0; i < 26; i++) c.fill(oval(i * 15, 74, 12, 3 + scatter(i, 54, 6)), 'e');
    c.rect(0, 74, 360, 8, 'e');
    // leaves over everything
    c.rect(0, 80, 360, 64, 'c');
    for (let i = 0; i < 250; i++) {
      const y = 79 + Math.round(scatter(i, 51, 64) ** 1.02);
      c.art(scatter(i, 52, 364) - 4, y, y > 118 ? NEAR_LEAF : y > 94 ? LEAF : FAR_LEAF, { flip: i % 2 === 0, inks: { x: 'xfbxf'[scatter(i, 57, 5)] } });
    }
    // his part of it
    c.fill(poly([[100, 104], [114, 86], [242, 86], [256, 104], [262, 119], [94, 119]]), 'H');
    c.fill(poly([[139, 86], [165, 86], [166, 119], [130, 119]]), 'G').fill(poly([[191, 86], [217, 86], [232, 119], [198, 119]]), 'G');
    c.rect(100, 104, 156, 2, '7');
    // the goal
    mesh(c, [[101, 43], [255, 43], [255, 86], [101, 86]], 8, '5');
    c.line(101, 102, 114, 86, '6').line(254, 102, 242, 86, '6').rect(114, 86, 129, 1, '6');
    c.rect(98, 40, 160, 3, '8').rect(98, 40, 3, 66, '8').rect(255, 40, 3, 66, '8');
    // the drift that stops at his line, and beside both posts
    for (let i = 0; i < 76; i++) f.art(86 + scatter(i, 58, 180), 117 + scatter(i, 53, 6), NEAR_LEAF, { flip: i % 2 === 0, inks: { x: 'xfbxc'[scatter(i, 59, 5)] } });
    for (let i = 0; i < 44; i++) c.art((i % 2 ? 78 : 256) + scatter(i, 55, 16), 94 + scatter(i, 56, 24), NEAR_LEAF, { flip: i % 3 === 0, inks: { x: 'xfbxc'[scatter(i, 60, 5)] } });
    // on the wind
    for (let i = 0; i < 22; i++) {
      const x = scatter(i, 61, 350);
      const y = 6 + scatter(i, 62, 66);
      if ((Math.abs(x - 178) < 24 && y > 46) || i === 18) continue;
      f.art(x, y, i % 3 ? LEAF : NEAR_LEAF, { flip: i % 2 === 0, inks: { x: 'yby'[i % 3] } });
    }
    edged(f, (t) => t.art(173, 88, HIS_LEAF));
  }),
  people: [{ who: 'star', shirt: 'own', x: 178, footY: 115, action: 'gk_clap_rally', frame: 4, view: 3, faceMood: 'confident' }],
};

export const BARGAIN_PICTURES = {
  lucky_clover: LUCKY_CLOVER,
  cap_salute: CAP_SALUTE,
  oyster_pearl: OYSTER_PEARL,
  vault_doorstop: VAULT_DOORSTOP,
  ice_fishing: ICE_FISHING,
  bike_rack: BIKE_RACK,
  bean_giant: BEAN_GIANT,
  beach_detector: BEACH_DETECTOR,
  lost_property: LOST_PROPERTY,
  leaf_keeper: LEAF_KEEPER,
} as const satisfies Record<string, ChroniclePicture>;
