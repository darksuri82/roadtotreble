import { box, capsule, join, oval, PixelCanvas, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import { bands, HOUSE, mesh, PHOTO_H, PHOTO_W, photoArt } from '../../../common/newsPhotos/photoKit';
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

/** a silver cup: x its middle, y its rim, r half the bowl, h down to the foot, ears to each side */
function silverCup(c: PixelCanvas, x: number, y: number, r: number, h: number, ears: number): void {
  const bowl = Math.round(h * 0.6);
  edged(c, (t) => {
    for (const s of [-1, 1]) t.fill(oval(x + 0.5 + s * r, y + 2 + bowl * 0.36, ears, bowl * 0.36), s < 0 ? '8' : '6').fill(oval(x + 0.5 + s * r, y + 2 + bowl * 0.36, ears - 2, bowl * 0.36 - 2), '');
    for (let j = 0; j < bowl; j++) {
      const half = Math.max(1, Math.round(r * Math.sqrt(1 - (j / bowl) ** 2.4)));
      t.rect(x - half, y + j, half * 2 + 1, 1, '7').rect(x + Math.ceil(half / 2), y + j, half - Math.ceil(half / 2) + 1, 1, '5');
      if (half > 2) t.rect(x - half + 1, y + j, Math.max(1, Math.round(half / 4)), 1, '8');
    }
    t.rect(x - r - 1, y, r * 2 + 3, 2, '8');
    t.rect(x - 1, y + bowl, 3, h - bowl - 3, '7').rect(x + 1, y + bowl, 1, h - bowl - 3, '5');
    t.rect(x - r + 2, y + h - 3, r * 2 - 3, 3, '5').rect(x - r + 2, y + h - 3, r * 2 - 3, 1, '8');
  });
}

/** rainy night: his own mirror image in the pane stands just where it can hold the cup */
const WINDOW_REFLECTION: ChroniclePicture = {
  label: '진열장 유리에 비친 자기 모습이 우승컵을 든 것처럼 보이는 선수',
  art: {
    ...photoArt((c, f) => {
      // the dark house next door
      c.rect(0, 0, 360, 144, '1');
      for (let i = 0; i < 26; i++) c.rect(scatter(i, 3, 11) * 8, 4 + scatter(i, 5, 18) * 6, 7, 2, '2');
      c.rect(72, 0, 5, 118, '3').rect(72, 0, 1, 118, '4').rect(70, 30, 9, 3, '3').rect(70, 84, 9, 3, '3');
      // the shop: a wooden front with one big window
      c.rect(88, 0, 260, 120, 'd').rect(88, 0, 260, 17, 'e').rect(88, 16, 260, 1, 'f');
      c.rect(120, 7, 74, 3, 'b').rect(242, 7, 74, 3, 'b').rect(214, 4, 9, 6, '7').rect(212, 5, 1, 3, '7').rect(224, 5, 1, 3, '7').rect(217, 10, 3, 2, '7').rect(215, 12, 7, 1, '7');
      c.rect(98, 22, 240, 92, 'b').rect(100, 24, 236, 88, 'w');
      for (let x = 104; x < 336; x += 18) c.rect(x, 24, 7, 80, 'c');
      // one lamp for one cup
      c.tint(poly([[178, 24], [198, 24], [236, 112], [140, 112]]), { w: 'c', c: 'o' });
      c.rect(179, 24, 18, 4, '0').rect(181, 27, 14, 2, 'a');
      c.rect(100, 104, 236, 8, 'c').rect(100, 104, 236, 1, 'o').fill(oval(188, 108, 48, 4), 'o');
      c.rect(94, 114, 248, 6, 'e').rect(94, 114, 248, 1, 'f');
      // wet pavement with the window in it
      c.rect(0, 120, 360, 24, '2').rect(0, 120, 360, 1, '4');
      for (let i = 0; i < 9; i++) {
        const w = 236 - i * 18 - scatter(i, 4, 14);
        c.rect(218 - Math.round(w / 2) + scatter(i, 9, 9), 123 + i * 2 + (i > 4 ? i - 4 : 0), w, 1, 'c');
      }
      for (const [y, w] of [[125, 20], [128, 28], [132, 18], [136, 26]] as const) c.rect(200 - Math.round(w / 2), y, w, 1, 'b');
      c.rect(8, 132, 46, 1, '3').rect(20, 137, 40, 1, '3');
      // the cat of the shop is not impressed
      edged(c, (t) => {
        t.fill(capsule(317, 107, 2, 303, 109, 1.6), 'x').fill(oval(313, 102, 7, 8), 'x').fill(poly([[307, 90], [317, 92], [320, 104], [306, 106]]), 'x').rect(306, 98, 5, 11, 'x').rect(305, 107, 6, 3, '8');
        t.fill(poly([[302, 86], [303, 79], [307, 83]]), 'x').fill(poly([[308, 83], [312, 79], [313, 86]]), 'x').fill(oval(307.5, 87.5, 6, 5), 'x').rect(302, 88, 4, 3, '8');
        t.rect(316, 95, 4, 2, 'f').rect(317, 99, 3, 2, 'f').rect(306, 83, 3, 2, 'f').rect(304, 86, 2, 2, '0').rect(306, 94, 3, 5, '8');
      });
      // the cup's velvet stand; the mirror image lies on the pane, so it is in front of the stand
      edged(c, (t) => t.rect(176, 88, 25, 3, 'v').rect(179, 91, 19, 21, 'u').rect(179, 91, 3, 21, 'v'));
      // two streaks of street light on the glass, across his shoulder
      f.fill(poly([[221, 24], [227, 24], [196, 112], [190, 112]]), '5').fill(poly([[231, 24], [233, 24], [202, 112], [200, 112]]), '5');
      silverCup(f, 188, 65, 8, 23, 6);
      // rain
      for (let i = 0; i < 52; i++) { const x = scatter(i, 5, 360); const y = scatter(i, 9, 138); if (!(x > 160 && x < 326 && y > 40)) f.rect(x, y, 1, 5, '5'); }
    }),
    palette: { ...HOUSE, w: '#3b1c28', o: '#7c3a3c' },
  },
  people: [
    { who: 'star', shirt: 'own', x: 188, footY: 95, action: 'idle', frame: 1, view: 3, shadow: false, within: [100, 24, 236, 88] },
    { who: 'star', shirt: 'own', x: 171, footY: 142, action: 'idle', frame: 1, view: 4 },
  ],
};

/** the soup is ready; on the wall it is a final */
const SOUP_POT: ChroniclePicture = {
  label: '벽 그림자로는 우승컵을 든 것처럼 보이는 선수',
  art: {
    ...photoArt((c, f) => {
      // white tiles, and only one fire to see them by
      c.rect(0, 0, 360, 144, 'e');
      for (let y = 21; y < 112; y += 22) c.rect(0, y, 360, 1, 'd');
      for (let x = 19; x < 360; x += 22) c.rect(x, 0, 1, 112, 'd');
      c.tint(oval(228, 48, 95, 74), { e: 'w', d: 'o' });
      // the shadow of a man with a great cup
      const m = 226;
      const bowl: Shape = { x0: m - 24, y0: 5, x1: m + 24, y1: 36, has: (x, y) => y >= 5 && y < 36 && Math.abs(x + 0.5 - m) <= 22 * Math.sqrt(1 - ((y - 5) / 32) ** 2.4) };
      const ear = (x: number): Shape => ({ ...oval(x, 15, 12, 9), has: (px, py) => oval(x, 15, 12, 9).has(px, py) && !oval(x, 15, 8, 5).has(px, py) });
      const arm = (d: number) => join(capsule(m + d * 19, 88, 4.6, m + d * 38, 28, 3.4), oval(m + d * 38, 23, 4.6, 5.6));
      const man = join(box(m - 25, 4, 50, 4), bowl, ear(m - 24), ear(m + 24), box(m - 3, 34, 6, 10), box(m - 12, 43, 24, 5), oval(m, 66, 14, 13.5), box(m - 5, 78, 10, 8), poly([[m - 19, 83], [m + 19, 83], [m + 23, 88], [m + 17, 113], [m - 17, 113], [m - 23, 88]]), arm(-1), arm(1));
      c.tint(man, { w: 'e', o: 'd' });
      c.rect(0, 112, 360, 32, '2').rect(0, 112, 360, 3, '1').rect(0, 126, 360, 1, '1');
      for (let x = 24; x < 360; x += 48) c.rect(x, 115, 1, 11, '1').rect(x - 20, 127, 1, 17, '1');
      // shelf
      c.rect(18, 34, 64, 3, 'f').rect(24, 37, 2, 5, 'd').rect(74, 37, 2, 5, 'd');
      edged(c, (t) => t.rect(24, 19, 20, 14, '5').rect(24, 19, 20, 2, '6').rect(38, 21, 6, 12, '4').rect(51, 23, 11, 10, 'x').rect(51, 23, 11, 2, 'v').rect(68, 17, 8, 16, '3').rect(68, 17, 8, 3, 'b'));
      // the old range with its door open
      c.fill(poly([[62, 128], [150, 144], [40, 144]]), 'e');
      edged(c, (t) => t.rect(-4, 94, 72, 46, '3').rect(-4, 92, 76, 5, '5').rect(-4, 92, 76, 1, '6').rect(8, 104, 48, 28, '0').rect(10, 106, 44, 24, 'x').rect(8, 100, 48, 2, '4').rect(2, 140, 6, 3, '1').rect(56, 140, 6, 3, '1'));
      for (const [x, h] of [[12, 14], [19, 20], [27, 15], [35, 21], [44, 16]] as const) c.fill(poly([[x, 130], [x + 4, 130 - h], [x + 9, 130]]), 'y').fill(poly([[x + 2, 130], [x + 4, 136 - h], [x + 7, 130]]), 'a');
      edged(c, (t) => t.rect(22, 76, 22, 15, '4').rect(22, 76, 5, 15, '5').rect(26, 73, 14, 3, '5').rect(31, 70, 4, 3, '6').fill(poly([[44, 80], [52, 74], [54, 77], [44, 87]]), '4'));
      // the pot in both hands, with oven gloves
      edged(f, (t) => {
        for (const x of [91, 126]) t.rect(x, 61, 8, 2, '7').rect(x < 100 ? x : x + 6, 61, 2, 9, '7').rect(x, 68, 8, 2, '5');
        t.rect(99, 54, 27, 26, '6').rect(98, 53, 29, 3, '8').rect(101, 57, 4, 21, '7').rect(118, 56, 8, 24, '5').rect(99, 78, 27, 2, '4');
      });
      edged(f, (t) => t.rect(93, 74, 9, 18, 'P').rect(94, 72, 7, 2, 'P').rect(102, 79, 3, 6, 'P').rect(92, 90, 11, 4, '7').rect(123, 71, 9, 18, 'P').rect(124, 69, 7, 2, 'P').rect(120, 76, 3, 6, 'P').rect(122, 87, 11, 4, '7'));
      for (const [x, y] of [[106, 44], [109, 39], [106, 33], [117, 47], [120, 42], [117, 36]] as const) f.rect(x, y, 3, 5, '6');
      // two cooks forget the potatoes
      for (const [x, y] of [[294, 98], [338, 90]] as const) {
        edged(f, (t) => t.rect(x - 7, y, 14, 12, '0').rect(x - 8, y + 2, 16, 6, '0').rect(x - 3, y + 11, 6, 4, '0').rect(x - 14, y + 15, 28, 40, '0').rect(x - 17, y + 18, 34, 40, '0'), '4');
        edged(f, (t) => t.rect(x - 8, y - 6, 16, 7, '6').fill(oval(x - 6, y - 11, 7, 6), '7').fill(oval(x + 6, y - 11, 7, 6), '6').fill(oval(x, y - 13, 7, 7), '7').rect(x - 4, y - 8, 1, 4, '5').rect(x + 3, y - 8, 1, 4, '5'));
      }
      edged(f, (t) => t.fill(capsule(309, 124, 5, 316, 106, 4), '0').fill(capsule(316, 106, 4, 315, 86, 3), '0').fill(oval(315, 82, 5, 4.4), '0').rect(310, 77, 2, 5, '0').rect(314, 75, 2, 5, '0').rect(318, 76, 2, 5, '0'), '4');
      f.fill(oval(309, 124, 6, 6), '0');
      // parsley
      for (const [x, y] of [[312, 68], [303, 60], [316, 56], [294, 50], [306, 44], [286, 58], [287, 38], [297, 30], [311, 32], [278, 46], [288, 20], [276, 28]] as const) f.rect(x, y, 3, 3, 'H').rect(x + 1, y - 1, 3, 2, 'G');
    }),
    palette: { ...HOUSE, w: '#78694a', o: '#5d4f36' },
  },
  people: [{ who: 'star', shirt: 'own', x: 111, footY: 135, action: 'celebrate_point_sky', frame: 2, view: 1, faceMood: 'joy' }],
};

/** a hen that has settled in for good */
function hen(c: PixelCanvas, x: number, y: number, [base, shade]: readonly [string, string], flip = false): void {
  const s = flip ? -1 : 1;
  const at = (dx: number) => x + s * dx;
  edged(c, (t) => {
    t.fill(poly([[at(5), y - 10], [at(14), y - 19], [at(15), y - 8], [at(9), y - 3]]), shade);
    t.fill(oval(x, y - 7, 11, 7), base).fill(poly([[at(-10), y - 9], [at(-11), y - 17], [at(-5), y - 18], [at(-1), y - 11]]), base).fill(oval(at(-8), y - 18, 4.4, 4.4), base);
    t.fill(oval(at(3), y - 7, 6, 4), shade).rect(x - 9, y - 2, 18, 2, shade);
    t.rect(Math.min(at(-12), at(-6)), y - 24, 7, 2, 'r').rect(at(-10), y - 25, 2, 2, 'r').rect(at(-7), y - 25, 2, 2, 'r');
    t.rect(flip ? at(-12) : at(-14), y - 18, 3, 2, 'y').rect(at(-11), y - 15, 2, 3, 'r').rect(flip ? at(-9) - 1 : at(-10), y - 19, 3, 1, '0');
  });
}

/** the cabinet was bought for cups; its tenants do not complain */
const VELVET_HENHOUSE: ChroniclePicture = {
  label: '암탉들이 차지한 트로피 진열장과 모이를 주는 선수',
  when: (s) => !!s.bare,
  art: { ...photoArt((c, f) => {
    bands(c, 0, [['4', 28], ['5', 8], ['x', 40]]);
    for (let i = 0; i < 15; i++) c.fill(oval(i * 27 - 6, 58 - scatter(i, 4, 6), 19, 15), i % 2 ? 'g' : 'h');
    // the fence of the garden
    c.rect(0, 62, 360, 24, 'g').rect(0, 66, 360, 2, 'd').rect(0, 78, 360, 2, 'd');
    for (let x = -4; x < 360; x += 15) c.rect(x, 60, 9, 26, 'e').rect(x + 2, 58, 5, 2, 'e').rect(x, 60, 1, 26, 'f');
    c.rect(0, 84, 360, 60, 'G');
    for (const [y, h] of [[96, 5], [124, 6]] as const) c.rect(0, y, 360, h, 'H');
    c.tint(poly([[154, 128], [332, 128], [360, 134], [360, 144], [204, 144]]), { G: 'g', H: 'g' });
    // the cabinet
    edged(c, (t) => {
      t.rect(146, 14, 190, 106, 'e').rect(140, 8, 202, 7, 'f').rect(140, 8, 202, 2, 'b').rect(140, 118, 202, 8, 'f').rect(140, 118, 202, 2, 'b').rect(150, 126, 10, 6, 'e').rect(322, 126, 10, 6, 'e');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const x = 152 + i * 61;
        const y = 19 + j * 50;
        const best = i === 1 && !j;
        t.rect(x, y, 56, 45, 'w').rect(x + 22, y, 12, 3, 'a');
        t.fill(poly([[x + 22, y + 3], [x + 34, y + 3], [x + (best ? 52 : 46), y + 45], [x + (best ? 4 : 10), y + 45]]), best ? 'x' : 'r').rect(x, y + 41, 56, 4, 'v');
      }
      // glass doors, wide open
      t.fill(poly([[146, 16], [126, 24], [126, 126], [146, 118]]), 'b').fill(poly([[143, 22], [129, 28], [129, 119], [143, 113]]), '3').fill(poly([[143, 48], [129, 62], [129, 74], [143, 60]]), '4');
      t.fill(poly([[336, 16], [356, 24], [356, 126], [336, 118]]), 'b').fill(poly([[339, 22], [353, 28], [353, 119], [339, 113]]), '3').fill(poly([[339, 60], [353, 74], [353, 86], [339, 72]]), '4');
    });
    // the best place
    edged(c, (t) => t.rect(230, 48, 22, 12, '6').rect(227, 46, 28, 3, '7').rect(246, 49, 6, 11, '5'));
    edged(c, (t) => t.fill(oval(241, 39.5, 4.6, 6), '8').rect(243, 40, 2, 4, '7'));
    hen(c, 182, 60, ['7', '6']);
    hen(c, 303, 60, ['x', 'c'], true);
    hen(c, 181, 110, ['b', 'f']);
    hen(c, 242, 110, ['7', '6'], true);
    hen(c, 302, 110, ['x', 'c']);
    // the ramp
    edged(f, (t) => {
      t.fill(poly([[176, 120], [200, 120], [168, 142], [138, 142]]), 'b');
      for (let i = 0; i < 4; i++) t.rect(166 - i * 7, 124 + i * 5, 26, 1, 'e');
    });
    // corn, and the bucket it came from
    for (const [x, y] of [[87, 101], [91, 104], [94, 100], [97, 107], [100, 112], [95, 116], [104, 120], [90, 124], [99, 129], [108, 132], [114, 127], [104, 137], [118, 138], [92, 136], [122, 132]] as const) f.rect(x, y, 2, 2, 'y');
    edged(f, (t) => t.fill(poly([[24, 118], [46, 118], [43, 138], [27, 138]]), '5').fill(poly([[24, 118], [31, 118], [32, 138], [27, 138]]), '6').rect(25, 115, 20, 4, 'y').rect(28, 113, 13, 2, 'y'));
  }), palette: { ...HOUSE, w: '#431f29' } },
  people: [{ who: 'star', shirt: 'own', x: 66, footY: 134, action: 'mate_point_thanks', frame: 2, view: 1, faceMood: 'joy' }],
};

/** a sheep that looks up and forgets to chew */
function sheep(c: PixelCanvas, x: number, y: number, open: boolean): void {
  edged(c, (t) => {
    for (const lx of [x - 11, x - 6, x + 4, x + 9]) t.rect(lx, y - 10, 3, 10, '4');
    for (const [dx, dy, r] of [[-11, -16, 7], [-5, -20, 7], [2, -21, 7], [8, -17, 7], [-6, -13, 7], [3, -13, 7]] as const) t.fill(oval(x + dx, y + dy, r, r), '7');
    for (const [dx, dy, r] of [[-9, -11, 5], [-1, -9, 5], [6, -10, 5]] as const) t.fill(oval(x + dx, y + dy, r, r * 0.8), '6');
    if (open) {
      // chin up, the mouth stays open
      t.fill(poly([[x + 9, y - 20], [x + 12, y - 35], [x + 20, y - 39], [x + 27, y - 39], [x + 27, y - 35], [x + 21, y - 32], [x + 26, y - 28], [x + 24, y - 25], [x + 18, y - 22], [x + 15, y - 16]]), '5');
      t.fill(poly([[x + 27, y - 36], [x + 20, y - 32], [x + 25, y - 28]]), 'c').rect(x + 17, y - 35, 2, 2, '0').rect(x + 6, y - 32, 7, 3, '5').fill(oval(x + 13, y - 36, 4, 3), '7');
    } else {
      t.fill(poly([[x - 12, y - 18], [x - 17, y - 8], [x - 25, y - 3], [x - 22, y], [x - 14, y - 3], [x - 7, y - 12]]), '5').rect(x - 18, y - 6, 2, 2, '0').rect(x - 13, y - 12, 6, 3, '5');
    }
  });
}

/** he has no idea what he is wearing */
const STADIUM_CROWN: ChroniclePicture = {
  label: '노을 속 먼 경기장이 왕관처럼 얹힌 선수',
  art: { ...photoArt((c, f) => {
    bands(c, 0, [['u', 24], ['v', 22], ['x', 28]]);
    for (const [x, y, w] of [[34, 18, 60], [126, 34, 44], [296, 26, 50]] as const) c.rect(x, y, w, 3, 'v').rect(x + 10, y - 3, w - 26, 3, 'v');
    // the town below, and the road out to the ground
    c.rect(0, 72, 360, 72, '2');
    for (let i = 0; i < 40; i++) { const x = i * 9; const h = x > 196 && x < 262 ? 1 : 3 + scatter(i, 7, 8); c.rect(x, 74 - h, 9, h, '2'); if (h > 1 && scatter(i, 3, 4) === 0) c.fill(poly([[x - 1, 74 - h], [x + 4, 67 - h], [x + 10, 74 - h]]), '2'); }
    c.rect(66, 52, 7, 22, '2').fill(poly([[65, 53], [69, 38], [74, 53]]), '2');
    for (let i = 0; i < 30; i++) c.rect(scatter(i, 13, 356), 78 + scatter(i, 17, 4) * 6, 2, 2, i % 3 ? 'b' : 'y');
    // the ground: a bowl, five masts, five lamps, all in the last sun
    edged(c, (t) => {
      for (const [x, y] of [[208, 47], [220, 41], [233, 35], [246, 41], [258, 47]] as const) {
        t.fill(poly([[x - 5, 62], [x - 1, y], [x + 2, y], [x + 6, 62]]), 'y').fill(poly([[x - 2, 62], [x, y + 6], [x + 1, y + 6], [x + 3, 62]]), 'b');
        t.rect(x - 4, y - 5, 9, 5, 'e');
        for (const i of [-3, 1]) t.rect(x + i, y - 4, 3, 3, 'a');
      }
      t.fill(poly([[206, 60], [260, 60], [255, 80], [211, 80]]), 'b').rect(204, 58, 58, 4, 'y').rect(204, 58, 58, 1, 'a');
      for (let i = 0; i < 6; i++) t.rect(211 + i * 8, 65, 4, 8, 'e').rect(212 + i * 8, 64, 2, 1, 'e');
      t.rect(209, 75, 48, 2, 'y');
    }, 'c');
    // the hill
    c.fill(oval(210, 212, 300, 104), 'h').fill(oval(210, 216, 300, 104), 'g');
    for (let i = 0; i < 40; i++) c.rect(scatter(i, 21, 356), 120 + scatter(i, 23, 22), 1, 3, 'h');
    c.tint(poly([[221, 131], [245, 131], [262, 144], [222, 144]]), { h: '0', g: '0' });
    c.tint(poly([[122, 129], [146, 129], [138, 144], [104, 144]]), { h: '0', g: '0' });
    c.tint(poly([[26, 133], [50, 133], [38, 144], [6, 144]]), { h: '0', g: '0' });
    sheep(c, 134, 131, true);
    // grass falls out
    for (const [x, y] of [[163, 98], [166, 103], [162, 108], [167, 113], [161, 118]] as const) f.rect(x, y, 2, 3, 'w').rect(x + 1, y - 1, 2, 2, 'w');
    sheep(c, 38, 135, false);
  }), palette: { ...HOUSE, w: '#3f7d4c' } },
  people: [{ who: 'star', shirt: 'own', x: 233, footY: 132, action: 'idle', frame: 1, view: 3 }],
};

/** higher than everybody, but for one */
const GOAT_SUMMIT: ChroniclePicture = {
  label: '염소가 차지한 산꼭대기 바로 아래에 앉은 선수',
  when: (s) => !!s.near,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['2', 40], ['3', 30], ['v', 16], ['x', 60]]);
      c.fill(oval(300, 100, 21, 21), 'y').fill(oval(300, 100, 16, 16), 'a');
      // other peaks, far below
      for (const [x, y, w] of [[34, 86, 34], [232, 92, 24], [350, 82, 28]] as const) c.fill(poly([[x - w, 122], [x, y], [x + w, 122]]), '3').fill(poly([[x - 7, y + 9], [x, y], [x + 7, y + 9], [x + 2, y + 7], [x - 2, y + 10]]), '6');
      // the sea of clouds
      for (let i = 0; i < 16; i++) c.fill(oval(i * 25 - 6, 112 - scatter(i, 5, 7), 20, 9), 'w');
      c.rect(0, 111, 360, 33, 'v');
      for (let i = 0; i < 14; i++) c.fill(oval(i * 29 - 2, 119 - scatter(i, 8, 5), 22, 9), 'v');
      for (let i = 0; i < 12; i++) c.fill(oval(i * 34 - 8, 138 - scatter(i, 12, 5), 24, 9), 'u');
      c.rect(0, 138, 360, 6, 'u');
      // the peak: its left side is still blue, the sun has found the right one
      const inRock = poly([[56, 144], [80, 120], [94, 96], [112, 80], [118, 58], [126, 50], [156, 50], [162, 64], [164, 90], [204, 90], [210, 104], [205, 120], [222, 144]]);
      c.fill(inRock, '2');
      c.fill(poly([[56, 144], [80, 120], [94, 96], [112, 80], [118, 58], [126, 50], [140, 50], [134, 66], [140, 88], [122, 108], [128, 126], [112, 144]]), '4');
      c.fill(poly([[56, 144], [80, 120], [94, 96], [112, 80], [118, 58], [126, 50], [129, 50], [121, 70], [116, 88], [102, 104], [90, 126], [72, 144]]), '3');
      c.fill(poly([[150, 50], [156, 50], [162, 64], [164, 90], [158, 90], [154, 72]]), 'x').fill(poly([[190, 91], [205, 91], [210, 104], [205, 120], [222, 144], [204, 144], [197, 122], [200, 106]]), 'x');
      c.fill(poly([[184, 92], [190, 92], [200, 106], [197, 122], [204, 144], [194, 144], [188, 124], [192, 108]]), 'c');
      // the sky behind it is as warm as the rock: a dark line keeps them apart
      for (let y = 51; y < 144; y++) for (let x = 224; x > 140; x--) if ('xc2'.includes(c.at(x, y)) && inRock.has(x, y)) { c.px(x, y, 'd'); break; }
      c.rect(126, 49, 30, 2, '8').rect(164, 90, 38, 3, '8').rect(166, 102, 12, 2, '1').rect(150, 112, 16, 2, '1').rect(164, 124, 14, 2, '1').rect(144, 66, 6, 2, '1');
      // all the way up
      for (const [x, y] of [[92, 138], [98, 132], [97, 125], [104, 119], [104, 111], [111, 106], [114, 99], [120, 94], [120, 86], [126, 81], [124, 73]] as const) c.rect(x, y, 3, 2, '2');
      for (const [x, y, w] of [[46, 143, 26], [92, 140, 34], [146, 142, 22], [186, 139, 30], [232, 143, 24]] as const) f.fill(oval(x, y, w, 8), 'u');
      f.rect(20, 141, 230, 3, 'u').fill(oval(84, 135, 17, 3), 'v').fill(oval(192, 134, 14, 3), 'v');
      // the owner of the place
      edged(c, (t) => {
        for (const [x, h] of [[131, 12], [135, 11], [145, 11], [149, 12]] as const) t.rect(x, 49 - h, 3, h, x < 140 ? '5' : '7').rect(x, 47, 3, 2, '0');
        t.fill(oval(141, 33, 12, 7), '6').rect(130, 28, 5, 9, '6').fill(oval(146, 32, 8, 5), '7').fill(poly([[126, 26], [130, 27], [132, 31], [128, 32]]), '6').rect(132, 37, 13, 3, '5');
        t.fill(poly([[147, 34], [150, 20], [157, 20], [155, 34]]), '7').fill(poly([[150, 15], [158, 14], [166, 21], [165, 25], [158, 24], [150, 24]]), '7');
        t.rect(160, 25, 2, 6, '6').rect(155, 18, 2, 2, '0').rect(146, 19, 5, 2, '6').fill(poly([[152, 15], [148, 10], [142, 8], [147, 13], [150, 18]]), 'b').rect(163, 21, 2, 1, '0');
      });
      // breakfast
      c.rect(165, 24, 6, 1, 'H').art(170, 21, ['.88.', '8yy8', '8yy8', '.88.']);
    }),
    palette: { ...HOUSE, w: '#a5707c' },
  },
  people: [{ who: 'star', shirt: 'own', x: 188, footY: 91, action: 'slip_sit_fall', frame: 4, view: 0, faceMood: 'joy', shadow: false }],
};

/** the only cup in town grows in a garden; in winter it is full to the brim */
const HEDGE_CUP: ChroniclePicture = {
  label: '눈이 거품처럼 쌓인 우승컵 모양 나무 아래에서 두 팔을 든 선수',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['2', 30], ['3', 32], ['4', 26]]);
      for (const [x, y, w] of [[14, 30, 62], [296, 44, 50]] as const) c.rect(x, y, w, 4, '4').rect(x + 12, y - 3, w - 28, 3, '4');
      // trees under snow, a white lawn
      for (let i = 0; i < 14; i++) { const y = 88 - scatter(i, 3, 6); c.fill(oval(i * 28, y, 18, 12), '5').fill(oval(i * 28 + 1, y + 4, 18, 12), 'g'); }
      c.rect(0, 88, 360, 34, '4').rect(0, 88, 360, 2, '5').rect(0, 108, 360, 14, '3');
      c.fill(oval(320, 109, 96, 7), '4').fill(oval(40, 109, 120, 6), '4');
      // the masterpiece
      const big = new PixelCanvas(PHOTO_W, PHOTO_H);
      const m = 176;
      for (const s of [-1, 1]) big.fill(oval(m + s * 46, 42, 19, 17), s < 0 ? 'H' : 'G').fill(oval(m + s * 46, 42, 10, 9), '');
      for (let y = 24; y < 66; y++) { const h = Math.round(47 * Math.sqrt(1 - ((y - 24) / 43) ** 2.3)); big.rect(m - h, y, h * 2, 1, 'H').rect(m + Math.round(h * 0.4), y, h - Math.round(h * 0.4), 1, 'G'); }
      big.rect(m - 49, 22, 98, 5, 'w').rect(m - 8, 64, 16, 12, 'H').rect(m + 2, 64, 6, 12, 'G').rect(m - 26, 75, 52, 5, 'w').rect(m - 30, 79, 60, 12, 'H').rect(m + 8, 79, 22, 12, 'G');
      edged(c, (t) => t.blit(big, 0, 0), 'g');
      for (let i = 0; i < 100; i++) { const x = m - 70 + scatter(i, 31, 140); const y = 34 + scatter(i, 37, 54); const ink = c.at(x, y); if (ink === 'H') c.rect(x, y, 3, 1, 'w'); else if (ink === 'G') c.rect(x, y, 3, 1, 'H'); }
      // snow: on the ears, on the foot, and like froth over the brim
      for (const s of [-1, 1]) { const ear = oval(m + s * 46, 42, 20, 18); c.fill({ ...ear, has: (x, y) => ear.has(x, y) && !ear.has(x, y - 5) && y < 42 }, '7'); }
      c.rect(m - 31, 76, 62, 4, '7').rect(m - 33, 79, 66, 2, '7').rect(m - 24, 74, 48, 2, '7');
      const froth = join(oval(m - 34, 23, 17, 8), oval(m - 13, 21, 18, 8), oval(m + 14, 19, 17, 9), oval(m + 36, 24, 15, 7), box(m - 50, 22, 100, 5));
      edged(c, (t) => {
        t.fill(froth, '7');
        for (const [x, w, h] of [[-46, 8, 6], [-24, 10, 11], [2, 7, 5], [20, 9, 8]] as const) t.rect(m + x, 26, w, h, '7').rect(m + x + 1, 26 + h, w - 2, 1, '7');
        t.fill({ ...froth, has: (x, y) => froth.has(x, y) && !froth.has(x + 1, y - 2) }, '8');
      }, 'g');
      // the path, trodden
      c.rect(0, 121, 360, 23, '4').rect(0, 120, 360, 1, '6').rect(0, 121, 360, 2, '3');
      for (let i = 0; i < 9; i++) c.rect(14 + i * 15, 130 + (i % 2) * 5, 5, 2, '3');
      c.fill(oval(178, 142, 26, 3), '3').rect(282, 141, 26, 3, '3');
      // the gardener on his ladder
      edged(c, (t) => { t.line(284, 141, 244, 31, 'b', 3).line(302, 141, 262, 31, 'b', 3); for (let i = 0; i < 9; i++) t.rect(251 + Math.round(i * 4.1), 40 + i * 11, 17, 2, 'f'); });
      const body = (t: PixelCanvas) => {
        t.fill(oval(270, 18, 6, 6.5), '0').fill(capsule(272, 30, 7, 278, 50, 7), '0').fill(capsule(275, 54, 4, 270, 66, 3.4), '0').fill(capsule(270, 66, 3.4, 275, 82, 3), '0').fill(capsule(281, 54, 4, 284, 70, 3.4), '0').fill(capsule(284, 70, 3.4, 279, 92, 3), '0');
        t.rect(266, 82, 12, 4, '0').rect(270, 92, 12, 4, '0').fill(capsule(268, 28, 3.4, 254, 30, 3), '0').fill(capsule(254, 30, 3, 246, 20, 2.6), '0').fill(capsule(270, 32, 3.4, 262, 44, 3), '0').fill(capsule(262, 44, 3, 256, 51, 2.6), '0');
      };
      edged(c, body, '6');
      // a woolly hat, and a hand brush instead of the shears
      edged(c, (t) => t.fill(oval(270, 12, 7, 6), 'P').rect(263, 12, 14, 4, 'S').rect(268, 3, 4, 4, 'S'));
      edged(c, (t) => t.fill(poly([[246, 16], [250, 20], [238, 26], [234, 22]]), 'f').fill(poly([[236, 20], [241, 27], [231, 31], [227, 24]]), 'y'));
      // what he sweeps comes down on somebody
      for (const [x, y, w, h] of [[226, 36, 7, 5], [236, 44, 4, 4], [227, 56, 6, 5], [237, 68, 5, 4], [229, 82, 8, 6], [235, 100, 5, 4]] as const) f.rect(x, y, w, h, '8').rect(x + 1, y + h - 1, w - 1, 1, '6');
      c.fill({ ...oval(232, 128, 18, 9), has: (x, y) => y < 128 && oval(232, 128, 18, 9).has(x, y) }, '7').rect(214, 128, 36, 1, '3');
      // somebody sits in it up to his tail
      edged(c, (t) => t.fill(oval(166, 13, 8, 5), '0').fill(oval(158, 9, 4, 4), '0').fill(poly([[171, 11], [184, 5], [184, 8], [175, 15]]), '0').rect(151, 9, 3, 2, 'y').rect(157, 8, 1, 1, '8'), '6');
      c.fill(oval(165, 19, 15, 4), '7').rect(153, 15, 5, 1, '8').rect(172, 16, 6, 1, '8');
    }),
    palette: { ...HOUSE, w: '#3a7446' },
  },
  people: [{ who: 'star', shirt: 'own', x: 175, footY: 142, action: 'celebrate_point_sky', frame: 1, view: 3, faceMood: 'joy' }],
};

/** every other club has a cup for this photo */
const TEAPOT_PHOTO: ChroniclePicture = {
  label: '트로피 자리에 주전자를 놓고 찍는 단체 사진',
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 68], ['5', 26]]);
    // the old pavilion
    c.fill(poly([[52, 24], [92, 3], [268, 3], [308, 24]]), '2').rect(92, 3, 176, 1, '5').rect(48, 23, 264, 4, '5').rect(60, 27, 240, 64, 'e').rect(60, 27, 240, 5, 'd');
    for (const x of [60, 296]) c.rect(x, 27, 4, 64, '5');
    for (const [x, r] of [[14, 32], [348, 34]] as const) { c.rect(x - 3, 60, 7, 32, 'd').fill(oval(x, 46, r, 24), 'c').fill(oval(x - 12, 32, r - 12, 16), 'c').fill(oval(x + 10, 30, r - 13, 17), 'c'); for (let i = 0; i < 26; i++) { const lx = x - r + 4 + scatter(i, x, r * 2 - 10); const ly = 18 + scatter(i, x + 1, 48); if (c.at(lx, ly) === 'c' && c.at(lx + 5, ly) === 'c') c.rect(lx, ly, 5, 2, i % 3 ? 'x' : 'b'); } }
    c.rect(0, 88, 360, 56, 'G').rect(0, 87, 360, 2, 'g');
    for (const y of [98, 122]) c.rect(0, y, 360, 7, 'H');
    for (let i = 0; i < 18; i++) c.rect(scatter(i, 5, 356), 100 + scatter(i, 7, 42), 3, 2, i % 2 ? 'x' : 'b');
    // the bench of the back row
    c.rect(88, 94, 184, 5, 'f').rect(88, 94, 184, 1, 'b').rect(95, 99, 5, 10, 'e').rect(260, 99, 5, 10, 'e');
    // the table with its velvet and the pot
    edged(f, (t) => t.rect(154, 108, 52, 4, 'v').rect(152, 112, 56, 28, 'u').rect(164, 112, 4, 28, 'v').rect(192, 112, 4, 28, 'v').rect(152, 138, 56, 2, 'b'));
    edged(f, (t) => {
      t.fill(oval(197, 96, 8, 8), '6').fill(oval(197, 96, 5, 5), '').fill(poly([[173, 102], [158, 89], [161, 86], [177, 92]]), '7');
      t.fill(oval(181, 97, 15, 11), '7').fill(oval(186, 99, 10, 8), '6').rect(171, 90, 4, 8, '8').rect(173, 85, 16, 3, '8').rect(179, 81, 5, 4, '6').rect(172, 106, 18, 2, '5');
    });
    // the photographer: legs, jacket, head under the cloth, one hand on the bulb
    for (const [ax, bx] of [[64, 52], [66, 66], [68, 82]] as const) edged(f, (t) => t.line(ax, 98, bx, 143, 'f', 2));
    edged(f, (t) => t.rect(10, 112, 9, 28, '1').rect(22, 112, 9, 28, '1').rect(9, 139, 13, 5, '0').rect(22, 139, 13, 5, '0'), '5');
    edged(f, (t) => t.fill(join(capsule(21, 111, 11, 27, 92, 11), box(10, 108, 22, 8)), '2').rect(14, 100, 2, 16, '3'), '5');
    edged(f, (t) => t.rect(56, 78, 17, 20, 'e').rect(56, 78, 17, 2, 'b').rect(56, 96, 17, 2, 'b').rect(73, 82, 5, 12, 'f').rect(78, 80, 4, 16, 'b').rect(82, 84, 2, 8, '8'));
    edged(f, (t) => {
      t.fill(poly([[22, 101], [22, 86], [28, 76], [38, 72], [58, 74], [58, 101]]), '4').fill(poly([[22, 88], [28, 76], [38, 72], [58, 74], [58, 76], [38, 75], [30, 79], [24, 90]]), '5');
      t.rect(50, 80, 1, 21, '3').rect(41, 84, 1, 17, '3').rect(22, 99, 36, 2, 'P');
    });
    edged(f, (t) => t.fill(join(capsule(18, 96, 4, 8, 84, 3.4), capsule(8, 84, 3.4, 14, 71, 2.8)), '2').rect(11, 66, 6, 4, '7').rect(11, 59, 6, 6, 'r').rect(12, 60, 2, 2, 'x'), '5');
  }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[166, 82], [198, 84]] as const) c.rect(x - 2, y, 5, 1, 'a').rect(x, y - 2, 1, 5, 'a'); }]]),
  people: [
    { who: 2, shirt: 'ours', x: 100, footY: 95, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false },
    { who: 4, shirt: 'ours', x: 140, footY: 95, action: 'idle', frame: 1, view: 3, shadow: false },
    { who: 'star', shirt: 'own', x: 180, footY: 95, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false },
    { who: 7, shirt: 'ours', x: 220, footY: 95, action: 'idle', frame: 1, view: 3, shadow: false },
    { who: 9, shirt: 'ours', x: 260, footY: 95, action: 'idle', frame: 1, view: 3, faceMood: 'confident', shadow: false },
    { who: 1, shirt: 'ours', x: 122, footY: 128, action: 'story_hands_on_knees', frame: 6, view: 3, faceMood: 'confident' },
    { who: 3, shirt: 'ours', x: 238, footY: 128, action: 'story_hands_on_knees', frame: 6, view: 3, faceMood: 'confident' },
  ],
};

/** one small firework: spokes of single dots */
function burst(c: PixelCanvas, x: number, y: number, r: number, ink: string): void {
  c.rect(x - 1, y - 1, 2, 2, '8');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; for (const q of i % 2 ? [0.55, 0.85] : [0.4, 0.7, 1]) c.rect(Math.round(x + Math.cos(a) * r * q), Math.round(y + Math.sin(a) * r * q), q > 0.8 ? 2 : 1, q > 0.8 ? 2 : 1, ink); }
}

/** the last bus is late, and over there somebody has won something */
const LAKE_FIREWORKS: ChroniclePicture = {
  label: '호수 건너 남의 불꽃놀이를 바라보는 선수와 감독',
  art: photoArt((c, f) => {
    bands(c, 0, [['2', 34], ['3', 30]]);
    for (let i = 0; i < 26; i++) c.px(60 + scatter(i, 3, 300), 18 + scatter(i, 6, 20), '6');
    // the far bank
    c.fill(oval(70, 66, 130, 16), '1').fill(oval(310, 66, 130, 13), '1').rect(0, 58, 360, 6, '1');
    for (let i = 0; i < 22; i++) c.rect(98 + i * 6 + scatter(i, 2, 4), 58 + scatter(i, 4, 3), 2, 1, i % 3 ? 'b' : 'y');
    burst(c, 164, 35, 11, 'y');
    burst(c, 192, 44, 7, 'x');
    burst(c, 138, 45, 7, '6');
    // the water
    c.rect(0, 64, 360, 52, '3').rect(0, 64, 360, 1, '5');
    for (let i = 0; i < 26; i++) c.rect(scatter(i, 11, 340), 68 + scatter(i, 13, 11) * 4, 12, 1, '4');
    for (let i = 0; i < 11; i++) {
      const y = 67 + i * 4;
      c.rect(155 + scatter(i, 5, 8), y, 15 - (i % 3) * 3, 2, 'y');
      if (i < 9) c.rect(188 + scatter(i, 7, 5), y + 1, 7, 1, 'x').rect(134 + scatter(i, 8, 5), y + 1, 7, 1, '6');
    }
    // the shore
    c.rect(0, 116, 360, 28, '0').rect(0, 116, 360, 1, '4');
    // shelter: roof, posts, floor
    c.rect(0, 0, 300, 13, 'd').rect(0, 12, 304, 4, 'e').rect(0, 15, 304, 1, 'f');
    for (const x of [44, 274]) edged(c, (t) => t.rect(x, 16, 9, 122, 'e').rect(x + (x < 100 ? 7 : 0), 16, 2, 122, 'f'));
    c.rect(0, 137, 304, 7, 'd').rect(0, 137, 304, 1, 'f');
    // the third passenger
    edged(f, (t) => {
      t.fill(oval(162, 103, 8.4, 8.4), '7').rect(158, 97, 3, 2, '8').rect(160, 100, 5, 1, '0').rect(159, 101, 7, 3, '0').rect(160, 104, 5, 1, '0').rect(161, 95, 3, 2, '0').rect(154, 99, 2, 4, '0').rect(169, 99, 2, 4, '0');
      t.rect(153, 106, 18, 5, 'P').rect(156, 106, 3, 5, 'S').rect(163, 106, 3, 5, 'S');
    });
    // the bench, from behind
    edged(f, (t) => { for (const y of [110, 120]) t.rect(66, y, 194, 7, 'f').rect(66, y, 194, 1, 'b').rect(66, y + 6, 194, 1, 'e'); for (const x of [84, 236]) t.rect(x, 108, 6, 34, 'e').rect(x, 108, 1, 34, 'f'); });
    edged(f, (t) => t.rect(164, 109, 6, 14, 'P').rect(164, 113, 6, 3, 'S').rect(164, 120, 6, 1, 'S'));
    // the stop
    edged(c, (t) => t.rect(324, 40, 3, 92, '5').rect(314, 26, 24, 22, '6').rect(316, 28, 20, 18, '3').rect(319, 33, 14, 8, '7').rect(320, 41, 3, 2, '7').rect(329, 41, 3, 2, '7').rect(320, 34, 12, 3, '3'));
    for (const x of [342, 348, 355]) c.rect(x, 90 + (x % 5) * 2, 1, 30, '0').rect(x - 1, 86 + (x % 5) * 2, 3, 8, '0');
  }, [
    ['hero-pixel-twinkle', (c) => burst(c, 214, 32, 6, 'y')],
    ['hero-pixel-twinkle-delayed', (c) => burst(c, 116, 34, 6, 'x')],
  ]),
  people: [
    { who: 'star', shirt: 'own', x: 116, footY: 131, action: 'idle', frame: 1, view: 4, shadow: false, within: [60, 60, 100, 58] },
    { who: 'manager', x: 210, footY: 134, facing: 'back', shadow: false, within: [180, 60, 80, 58] },
  ],
};

/** second best, and it looks far better on somebody else */
const MEDAL_CHILD: ChroniclePicture = {
  label: '선수에게 받은 은메달을 두 손으로 들고 들여다보는 아이',
  when: (s) => !!s.runnerUp,
  art: photoArt((c) => {
    bands(c, 0, [['2', 26], ['3', 90]]);
    // the ground behind the fence
    c.fill(poly([[0, 36], [250, 20], [360, 38], [360, 106], [0, 106]]), '1').fill(poly([[0, 34], [250, 18], [250, 22], [0, 38]]), '4').fill(poly([[250, 18], [360, 36], [360, 40], [250, 22]]), '4');
    c.rect(186, 60, 34, 46, '3').rect(189, 63, 28, 43, 'b').rect(202, 63, 2, 43, '3');
    // wet asphalt
    c.rect(0, 104, 360, 40, '3').rect(0, 104, 360, 1, '5');
    for (let i = 0; i < 6; i++) c.rect(190 + scatter(i, 5, 6), 108 + i * 3, 24 - i * 2, 1, 'b');
    // the fence and its gate
    for (const [x, w] of [[0, 178], [228, 132]] as const) mesh(c, [[x, 58], [x + w, 58], [x + w, 104], [x, 104]], 9, '3');
    for (const x of [14, 122, 176, 228, 288, 344]) c.rect(x, 52, 3, 54, '5');
    c.rect(0, 56, 178, 2, '5').rect(228, 56, 132, 2, '5');
    edged(c, (t) => t.fill(poly([[230, 54], [250, 60], [250, 114], [230, 105]]), '5').fill(poly([[233, 58], [247, 63], [247, 109], [233, 103]]), ''));
    c.rect(233, 80, 14, 1, '5').rect(240, 60, 1, 46, '5');
    // lamp, its cone and its pool on the wet ground
    c.tint(poly([[68, 18], [88, 18], [140, 126], [16, 126]]), { 1: '2', 2: '3', 3: '4', 4: '5', 5: '6' });
    c.tint({ ...oval(78, 126, 74, 13), has: (x, y) => y > 125 && oval(78, 126, 74, 13).has(x, y) }, { 3: '4' }).tint(oval(80, 129, 44, 7), { 4: '5' });
    for (const [x, y, w] of [[50, 128, 12], [104, 127, 14], [58, 133, 10], [98, 132, 12], [72, 136, 26]] as const) c.rect(x, y, w, 1, 'b');
    c.rect(24, 10, 4, 104, '0').rect(24, 10, 58, 3, '0').rect(66, 11, 24, 6, '0').rect(69, 16, 18, 3, 'a').rect(21, 112, 10, 4, '0');
    // what is left of the party
    for (let i = 0; i < 44; i++) { const x = scatter(i, 61, 356); const y = 108 + scatter(i, 63, 34); if (x < 66 || x > 114 || y > 134) c.rect(x, y, 3, 1, 'PS7y'[scatter(i, 67, 4)]); }
    // the child: far arm up with the ribbon, round coat, hat pulled down to the cheek, near hand under the medal
    c.fill(oval(86, 131, 16, 3), '3');
    edged(c, (t) => t.fill(capsule(88, 108, 3, 102, 99, 2.6), 'f').rect(102, 95, 6, 5, 'r').rect(103, 94, 4, 1, 'r'));
    edged(c, (t) => t.rect(78, 124, 6, 7, 'c').rect(87, 124, 7, 7, 'c').rect(78, 130, 6, 1, '0').rect(87, 130, 7, 1, '0'));
    edged(c, (t) => t.fill(join(oval(85, 118, 9.5, 7), oval(85, 120, 10, 7.5)), 'b').fill({ ...oval(85, 120, 10, 7.5), y0: 125 }, 'f').fill({ ...oval(85, 120, 10, 7.5), x1: 77 }, 'f'));
    edged(c, (t) => {
      t.fill(join(box(79, 104, 14, 6), box(79, 110, 13, 2), box(93, 107, 1, 2), box(94, 108, 1, 1)), 'x').fill(join(box(74, 104, 6, 6), box(76, 110, 4, 2)), 'd');
      t.rect(79, 112, 12, 3, 'P').rect(81, 112, 2, 3, 'S').rect(86, 112, 2, 3, 'S');
      t.fill({ ...oval(84, 103, 10, 10), y1: 102 }, 'P').rect(74, 102, 20, 4, 'S').rect(81, 88, 6, 5, 'S');
    });
    for (let x = 76; x < 93; x += 4) c.rect(x, 102, 1, 4, 's');
    edged(c, (t) => t.fill(poly([[102, 100], [108, 100], [107, 108], [103, 108]]), 'P').rect(104, 100, 2, 8, 'S'));
    edged(c, (t) => t.fill(oval(105, 113, 6, 6), '7').fill(oval(105, 113, 4, 4), '6').fill(oval(104.5, 112.5, 3, 3), '8'));
    edged(c, (t) => t.fill(capsule(88, 119, 3, 98, 121, 2.6), 'b').rect(88, 116, 5, 1, 'y').rect(100, 118, 5, 5, 'r').rect(105, 119, 1, 3, 'r'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 290, footY: 134, action: 'corner_arm_raise_signal', frame: 4, view: 0 }],
};

/** the morning after: a forgotten bottle has won, he is second, a sparrow is third */
const SECOND_STEP: ChroniclePicture = {
  label: '빈 시상대 둘째 칸에 은메달을 걸고 앉아 맨 위에 남은 물병을 보는 선수',
  when: (s) => !!s.runnerUp,
  art: photoArt((c, f) => {
    bands(c, 0, [['3', 20], ['4', 26], ['5', 16], ['x', 14]]);
    for (const [x, y, w] of [[20, 10, 56], [214, 14, 44]] as const) c.rect(x, y, w, 3, '5').rect(x + 12, y - 2, w - 28, 2, '5');
    for (let i = 0; i < 5; i++) c.fill(oval(290 + i * 19, 78, 14, 9 - (i % 3)), 'g');
    // the empty stand, still in the shade
    c.fill(poly([[0, 24], [286, 38], [286, 86], [0, 86]]), '2').fill(poly([[0, 18], [294, 34], [294, 39], [0, 25]]), '1');
    for (let j = 0; j < 5; j++) for (let i = 0; i < 40; i++) if (i % 10 !== 9) c.rect(4 + i * 7, 45 + j * 8, 5, 4, '3');
    c.rect(0, 84, 288, 5, '1');
    c.rect(284, 38, 5, 51, '1').rect(289, 78, 71, 11, '1').rect(289, 78, 71, 1, '4');
    // dew on fresh stripes
    c.rect(0, 89, 360, 55, 'G');
    for (let i = -2; i < 7; i++) c.fill(poly([[70 + i * 48, 89], [94 + i * 48, 89], [70 + i * 76, 144], [32 + i * 76, 144]]), 'H');
    c.rect(0, 94, 360, 1, '6');
    c.rect(302, 66, 50, 2, '8').rect(302, 66, 2, 28, '8').rect(350, 66, 2, 28, '8');
    mesh(c, [[304, 68], [350, 68], [350, 93], [304, 93]], 6, '5');
    // the podium
    c.fill(poly([[30, 136], [246, 136], [226, 144], [0, 144], [0, 142]]), 'h');
    const step = (x: number, y: number, disc: number, ink: string, rim: string) => edged(c, (t) => t.rect(x, y, 64, 134 - y, '4').rect(x, y - 9, 64, 9, '5').rect(x, y, 64, 1, '6').rect(x, y + 1, 3, 133 - y, '3').fill(oval(x + 32, disc, 7, 7), ink).fill(oval(x + 31, disc - 1, 4, 4), rim));
    step(46, 92, 122, '6', '7');
    step(174, 108, 121, 'c', 'x');
    step(110, 66, 98, 'b', 'y');
    edged(c, (t) => t.rect(38, 132, 208, 5, 'p').rect(38, 132, 208, 2, 'P'));
    // the first sun comes round the corner of the stand and picks the winner
    c.tint(poly([[360, 4], [360, 38], [174, 70], [174, 45]]), { 1: '2', 2: '3', 3: '4', 4: '5', 5: '6' });
    c.tint(poly([[174, 45], [174, 70], [110, 81], [110, 56]]), { 2: '3', 3: '4', 4: '6', 5: '8', 6: '8' });
    f.fill(poly([[139, 63], [121, 66], [112, 66], [112, 64], [139, 60]]), '6');
    edged(f, (t) => t.rect(138, 45, 9, 18, '8').rect(144, 46, 3, 17, '7').rect(138, 51, 9, 6, 'P').rect(140, 42, 5, 3, '7').rect(140, 39, 5, 3, 'P'));
    // a sparrow has come third
    edged(f, (t) => t.fill(oval(212, 98, 6, 4.4), 'f').fill(oval(207, 94, 3.6, 3.6), 'f').rect(217, 95, 6, 2, 'e').rect(209, 97, 6, 2, 'e').rect(205, 96, 4, 3, '7').rect(202, 94, 2, 1, 'b').rect(206, 93, 1, 1, '0'));
    f.rect(210, 102, 1, 3, 'b').rect(214, 102, 1, 3, 'b');
    // his legs hang down over the edge; second place round his neck
    for (const x of [67, 80]) edged(f, (t) => t.rect(x, 85, 10, 10, 'l').rect(x + 2, 95, 6, 11, 'B').rect(x + 2, 96, 6, 2, '8').rect(x + 1, 105, 9, 4, '8'));
    edged(f, (t) => t.line(72, 72, 77, 77, '5', 2).line(85, 72, 80, 77, '5', 2));
    edged(f, (t) => t.fill(oval(79, 80, 3.4, 3.4), '7').rect(77, 78, 2, 2, '8'));
  }),
  people: [{ who: 'star', shirt: 'own', x: 78, footY: 105, action: 'idle', frame: 2, view: 1, shadow: false, within: [50, 40, 60, 47] }],
};

export const UNCROWNED_PICTURES = {
  window_reflection: WINDOW_REFLECTION,
  soup_pot: SOUP_POT,
  velvet_henhouse: VELVET_HENHOUSE,
  stadium_crown: STADIUM_CROWN,
  goat_summit: GOAT_SUMMIT,
  hedge_cup: HEDGE_CUP,
  teapot_photo: TEAPOT_PHOTO,
  lake_fireworks: LAKE_FIREWORKS,
  medal_child: MEDAL_CHILD,
  second_step: SECOND_STEP,
} as const satisfies Record<string, ChroniclePicture>;
