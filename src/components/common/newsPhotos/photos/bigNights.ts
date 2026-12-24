import type { NewsHeroVisualMeta } from '../../../../types/dynasty';
import { oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, HOUSE, bands, crowd, hostedArt, mesh, mini, photoArt } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

/** a five-pointed star; squash below 1 lays it on the ground */
const star = (cx: number, cy: number, r: number, squash = 1): Shape =>
  poly(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 5 - 0.5) * Math.PI;
    const q = i % 2 ? r * 0.44 : r;
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q * squash] as const;
  }));

/** a rounded box, the shape of a bowl seen from above */
const bowl = (cx: number, cy: number, rx: number, ry: number): Shape => ({
  x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry,
  has: (x, y) => Math.abs((x + 0.5 - cx) / rx) ** 3 + Math.abs((y + 0.5 - cy) / ry) ** 3 <= 1,
});

/** somebody on his way, from behind; u is a twentieth of his height */
function walker(c: PixelCanvas, x: number, foot: number, u: number, lead: -1 | 1 = 1, scarf = ''): void {
  const r = (dx: number, dy: number, w: number, h: number, ink = '0') => c.rect(Math.round(x + dx * u), Math.round(foot - dy * u), Math.max(1, Math.round(w * u)), Math.max(1, Math.round(h * u)), ink);
  r(-1.5, 20.5, 3, 5);
  r(-2, 20, 4, 4);
  r(-2.5, 15.5, 5, 2);
  r(-3.5, 14.8, 7, 5.5);
  r(-2.5, 10, 5, 4);
  r(-2.5, 7, 2, lead > 0 ? 7 : 5.8);
  r(0.5, 7, 2, lead > 0 ? 5.8 : 7);
  if (scarf) r(-2, 16, 4, 1.6, scarf);
}

/** a volunteer in a bib with both hands on the hem */
function carrier(c: PixelCanvas, x: number, foot: number): void {
  c.rect(x - 2, foot - 15, 4, 4, 'd').rect(x - 3, foot - 11, 6, 6, 'y').rect(x - 4, foot - 10, 1, 4, 'x').rect(x + 3, foot - 10, 1, 4, 'x').rect(x - 2, foot - 5, 2, 5, '0').rect(x + 1, foot - 5, 2, 5, '0');
}

/** a photographer on one knee, a dark shape with a camera at his eye, looks to the right */
function photographer(c: PixelCanvas, x: number, foot: number): void {
  c.fill(oval(x, foot - 34, 7, 7.5), '0').rect(x - 8, foot - 37, 15, 3, '0').rect(x - 3, foot - 41, 6, 1, '3');
  c.fill(poly([[x - 12, foot - 23], [x - 5, foot - 28], [x + 5, foot - 27], [x + 8, foot - 10], [x - 13, foot - 8]]), '0').rect(x - 11, foot - 22, 1, 13, '3');
  c.rect(x - 14, foot - 12, 25, 7, '0').rect(x + 5, foot - 13, 7, 13, '0').rect(x + 5, foot - 2, 12, 2, '0').rect(x - 18, foot - 5, 15, 5, '0');
  // both elbows out, the camera, a flash gun on top
  c.fill(poly([[x + 1, foot - 26], [x + 8, foot - 18], [x + 16, foot - 27], [x + 11, foot - 30]]), '0');
  c.rect(x + 6, foot - 39, 17, 12, '0').rect(x + 7, foot - 38, 15, 10, '2').rect(x + 7, foot - 38, 15, 2, '5').rect(x + 9, foot - 34, 4, 3, '4');
  c.rect(x + 23, foot - 38, 7, 10, '0').rect(x + 24, foot - 37, 4, 8, '3').rect(x + 28, foot - 37, 2, 8, '6');
  c.rect(x + 11, foot - 47, 9, 8, '0').rect(x + 12, foot - 46, 7, 5, '7');
}

/** a shape and the row of dots around it */
const grown = (s: Shape): Shape => ({ x0: s.x0 - 1, y0: s.y0 - 1, x1: s.x1 + 1, y1: s.y1 + 1, has: (x, y) => s.has(x, y) || s.has(x - 1, y) || s.has(x + 1, y) || s.has(x, y - 1) || s.has(x, y + 1) });

/** he keeps his temper when he answered in a friendly way or not at all */
const isCool = (meta: NewsHeroVisualMeta) => meta.stance === 'warm' || meta.stance === 'calm' || meta.stance === 'silent';

/** before a European night: the round cloth with the stars over the centre circle */
const UCL_BANNER: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 34, '1');
    crowd(c, 0, 1, 360, 11, '54434P', 11, 56);
    c.rect(0, 13, 360, 3, '3');
    crowd(c, 0, 18, 360, 14, '54454Q', 12, 60);
    c.rect(0, 33, 360, 9, '0').rect(0, 34, 360, 7, '4');
    for (let x = 12; x < 360; x += 24) c.fill(star(x, 37.5, 3.5), '8');
    // the stripes run away from us
    c.rect(0, 42, 360, 102, 'g');
    for (let i = -5; i < 5; i++) c.fill(poly([[180 + i * 48, 42], [204 + i * 48, 42], [212 + i * 64, 144], [180 + i * 64, 144]]), 'h');
    c.rect(0, 48, 360, 1, '6').rect(179, 49, 2, 95, '7');
    const rim = (i: number): readonly [number, number] => [Math.round(180 + Math.cos(((i + 0.5) / 11) * Math.PI) * 126), Math.round(Math.sin(((i + 0.5) / 11) * Math.PI) * 36)];
    // the far half of the carriers, the cloth hides their legs
    for (let i = 0; i < 11; i++) { const [x, y] = rim(i); carrier(c, x, 98 - y); }
    c.fill(oval(180, 100, 124, 37), '0').fill(oval(180, 94, 124, 37), '7');
    const cloth = oval(180, 94, 120, 34);
    const panel = (x: number, y: number) => Math.floor((Math.atan2((y - 94) / 0.29, x - 180) / Math.PI + 1) * 5 + 0.5) % 2;
    c.fill(cloth, '4').fill({ ...cloth, has: (x, y) => cloth.has(x, y) && panel(x, y) === 0 }, '3');
    c.fill(star(180, 95, 38, 0.36), '8');
    for (let i = 0; i < 5; i++) { const a = (i / 5 + 0.25) * Math.PI * 2; c.fill(star(180 + Math.cos(a) * 82, 95 + Math.sin(a) * 23, 22, 0.36), '8'); }
    // one of them comes late, his piece of the hem hangs
    f.fill(poly([[250, 121], [293, 109], [289, 122], [276, 132], [258, 128]]), '7').fill(poly([[250, 118], [291, 107], [286, 120], [275, 128], [260, 125]]), '3').line(270, 116, 272, 127, '4', 2).line(281, 113, 283, 122, '4', 2);
    for (let i = 0; i < 11; i++) if (i !== 2) { const [x, y] = rim(i); carrier(f, x, 104 + y); }
    f.rect(318, 135, 9, 1, '0').rect(320, 118, 4, 4, 'd').rect(319, 122, 5, 7, 'y').rect(315, 123, 4, 1, 'x').rect(324, 124, 3, 1, 'x').rect(317, 129, 3, 2, '2').rect(315, 131, 2, 2, '2').rect(322, 129, 3, 2, '2').rect(324, 131, 3, 2, '2');
  }, [['hero-pixel-twinkle', (k) => { for (let i = 0; i < 14; i++) k.rect(scatter(i, 41, 350), 3 + scatter(i, 42, 26), 2, 2, 'a'); }], ['hero-pixel-twinkle-delayed', (k) => { for (let i = 0; i < 14; i++) k.rect(scatter(i, 43, 350), 3 + scatter(i, 44, 26), 2, 2, '8'); }]]),
};

/** two teams in one line, seen from the knee of a cameraman */
const UCL_LINEUP: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 56, '0');
    for (let j = 0; j < 6; j++) for (let i = 0; i < 46; i++) if (scatter(j * 46 + i, 31, 100) < 52) c.rect(i * 8 + (j % 2) * 4, 14 + j * 6, 3, 3, '1232P3Q3'[scatter(j * 46 + i, 33, 8)]);
    for (let x = 14; x < 360; x += 78) c.rect(x, 3, 30, 5, 'a').rect(x + 8, 4, 14, 2, '8');
    c.rect(0, 52, 360, 64, '3').rect(0, 52, 360, 2, '6').rect(0, 112, 360, 4, '1');
    for (let x = 28; x < 380; x += 76) c.fill(star(x, 84, 26), '4').fill(star(x + 38, 66, 7), '7');
    c.rect(0, 116, 360, 28, 'h').rect(0, 116, 360, 3, 'g').rect(0, 133, 360, 3, '7');
    // the ball on its stand
    c.rect(213, 110, 16, 18, '0').rect(214, 110, 14, 17, '7').rect(214, 117, 14, 10, '4').rect(212, 127, 18, 2, '0').art(217, 102, BALL);
    // a cameraman at the end of the line, the star is on his little screen
    c.fill(poly([[0, 108], [8, 102], [44, 102], [52, 110], [52, 144], [0, 144]]), '0').line(8, 102, 44, 102, '3').fill(poly([[42, 108], [62, 97], [70, 101], [50, 122]]), '0');
    c.fill(oval(17, 90, 10, 12), '0').rect(12, 78, 10, 1, '4').rect(9, 80, 3, 1, '4').rect(24, 86, 5, 10, '4').rect(24, 87, 3, 8, '5');
    c.rect(29, 66, 52, 34, '0').rect(30, 67, 50, 31, '2').rect(30, 67, 50, 2, '5').rect(47, 71, 32, 25, '0').rect(49, 72, 28, 22, '1').rect(33, 73, 10, 2, '5').rect(33, 78, 10, 2, '4').rect(33, 83, 10, 2, '4').rect(33, 90, 4, 4, 'r');
    c.rect(81, 72, 7, 20, '0').rect(82, 74, 5, 16, '3').rect(88, 70, 3, 24, '0').rect(38, 58, 30, 4, '0').rect(38, 58, 30, 1, '5').rect(40, 61, 3, 6, '0').rect(63, 61, 3, 6, '0');
    for (let x = 0; x < 360; x += 5) f.rect(x, 140 - scatter(x, 7, 4), 2, 8, 'G');
    // one of them has not looked at his laces
    f.rect(291, 127, 3, 1, '8').rect(294, 128, 2, 1, '8').rect(296, 129, 4, 1, '8').rect(300, 128, 1, 1, '8').rect(290, 128, 1, 2, '8').rect(291, 130, 3, 1, '8');
  }),
  people: [
    { who: 4, shirt: 'ours', x: 130, footY: 129, action: 'idle', frame: 1, view: 3, faceMood: 'determined' },
    { who: 2, shirt: 'ours', x: 160, footY: 129, action: 'idle', frame: 2, view: 3, faceMood: 'confident' },
    { who: 'star', shirt: 'own', x: 190, footY: 129, action: 'idle', frame: 1, view: 3, faceMood: 'determined' },
    { who: 11, shirt: 'theirs', x: 252, footY: 129, action: 'idle', frame: 1, view: 3, faceMood: 'determined' },
    { who: 12, shirt: 'theirs', x: 283, footY: 129, action: 'idle', frame: 2, view: 3, faceMood: 'determined' },
    { who: 9, shirt: 'theirs', x: 314, footY: 129, action: 'idle', frame: 1, view: 3, faceMood: 'confident' },
    { who: 'star', shirt: 'own', x: 63, footY: 120, action: 'idle', frame: 1, view: 3, faceMood: 'determined', tone: 'screen', within: [49, 72, 28, 22], shadow: false },
  ],
};

/** the ground from a helicopter at night, all roads lead there */
const AERIAL_GROUND: NewsPhoto = {
  art: hostedArt((c, _f, host) => {
    c.rect(0, 0, 360, 144, '1');
    // roofs, streets, a few who stayed at home
    for (let j = 0; j < 7; j++) for (let i = -1; i < 12; i++) {
      const y = j * 22 - 4;
      const x = i * 34 - j * 7;
      const n = j * 13 + i;
      c.fill(poly([[x + 6, y], [x + 32, y], [x + 28, y + 15], [x + 2, y + 15]]), scatter(n, 8, 4) ? '2' : '3');
      if (scatter(n, 3, 3)) c.rect(x + 9 + scatter(n, 5, 14), y + 5 + scatter(n, 6, 6), 3, 2, 'b');
      c.rect(x + 34, y + 17, 1, 1, 'y');
    }
    // the river
    c.fill(poly([[64, 0], [118, 0], [98, 50], [70, 96], [52, 144], [0, 144], [0, 128], [24, 84], [50, 40]]), '3').fill(poly([[68, 0], [114, 0], [94, 50], [66, 96], [47, 144], [0, 144], [0, 136], [28, 84], [54, 40]]), '0');
    for (let i = 0; i < 20; i++) { const y = 6 + i * 7; c.rect(Math.round(80 - y * 0.42 + scatter(i, 9, 22)), y, 8, 1, '4'); }
    // the bridge, and the queue over it
    c.rect(0, 92, 150, 2, '0').rect(0, 80, 150, 12, '4').rect(0, 80, 150, 1, '6').rect(0, 91, 150, 1, '6');
    for (let x = 3; x < 124; x += 8) c.rect(x, 82, 4, 2, 'r').rect(x + 2, 87, 4, 2, scatter(x, 2, 3) ? 'a' : 'y');
    // the bowl
    c.fill(bowl(216, 88, 98, 52), '0').fill(bowl(216, 80, 94, 52), host.dark);
    const wall = bowl(216, 80, 94, 52);
    c.fill({ ...wall, has: (x, y) => x % 8 < 3 && wall.has(x, y) }, host.main);
    c.fill(bowl(216, 66, 94, 50), '5').fill(bowl(216, 68, 91, 48), '4');
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; c.line(Math.round(216 + Math.cos(a) * 66), Math.round(70 + Math.sin(a) * 34), Math.round(216 + Math.cos(a) * 86), Math.round(68 + Math.sin(a) * 44), '3'); }
    c.fill(bowl(216, 69, 68, 35), '7').fill(bowl(216, 70, 66, 33), '1');
    for (let y = 40; y < 102; y += 2) for (let x = 152 + (y / 2) % 2; x < 282; x += 3) if (bowl(216, 70, 65, 32).has(x, y) && scatter(y * 90 + x, 5, 10) < 7) c.px(x, y, host.crowd[scatter(y * 90 + x, 6, 6)]);
    c.fill(poly([[174, 51], [258, 51], [267, 90], [165, 90]]), '0').fill(poly([[177, 53], [255, 53], [263, 88], [169, 88]]), 'H');
    for (let i = 0; i < 4; i++) c.fill(poly([[177 + i * 19.5, 53], [186.75 + i * 19.5, 53], [180.75 + i * 23.5, 88], [169 + i * 23.5, 88]]), 'G');
    c.line(177, 53, 255, 53, '8').line(169, 88, 263, 88, '8').line(177, 53, 169, 88, '8').line(255, 53, 263, 88, '8').line(216, 53, 216, 88, '7');
    c.line(175, 62, 187, 62, '7').line(173, 78, 185, 78, '7').line(187, 62, 185, 78, '7').line(257, 62, 245, 62, '7').line(259, 78, 247, 78, '7').line(245, 62, 247, 78, '7');
    for (let a = 0; a < 40; a++) c.px(Math.round(216 + Math.cos(a / 6.4) * 9), Math.round(70 + Math.sin(a / 6.4) * 6), '7');
    // lamps under the edge of the roof
    for (let x = 177; x < 256; x += 12) c.rect(x, 35, 6, 2, 'a').rect(x, 102, 6, 2, 'a');
    // two of the neighbours play their own match in a cage
    c.rect(326, 106, 30, 26, '0').rect(328, 108, 26, 22, 'H').frame(327, 107, 28, 24, '6').rect(328, 119, 26, 1, '7').rect(334, 114, 2, 3, 'y').rect(344, 122, 2, 3, '8').px(340, 117, '8').rect(354, 100, 2, 8, '5').rect(351, 98, 6, 3, 'a');
  }, [['hero-pixel-twinkle', (k) => { for (let i = 0; i < 9; i++) k.px(162 + scatter(i, 61, 108), 40 + scatter(i, 62, 8), '8').px(162 + scatter(i, 63, 108), 92 + scatter(i, 64, 6), '8'); }]]),
};

/** the long walk to the ground */
const ARCH_WALK: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['u', 36], ['v', 28], ['x', 24]]);
    const arch = (x: number) => 10 + Math.round(((x - 200) / 104) ** 2 * 64);
    for (let x = 116; x < 292; x += 14) c.line(x, arch(x), Math.round(200 + (x - 200) * 0.75), 66, '5');
    for (let x = 98; x <= 302; x++) { const w = 4 + Math.round(Math.abs(x - 200) / 16); c.rect(x, arch(x), 1, w, '7').rect(x, arch(x) + w - 1, 1, 1, '5'); }
    c.fill(poly([[90, 76], [126, 62], [274, 62], [310, 76], [310, 92], [90, 92]]), '1').line(90, 76, 126, 62, '5', 2).rect(126, 62, 148, 2, '5').line(274, 62, 310, 76, '5', 2);
    for (let i = 0; i < 19; i++) c.rect(107 + i * 10, 78, 6, 9, scatter(i, 4, 3) ? 'y' : 'b');
    c.rect(0, 88, 360, 56, '2');
    for (let i = 0; i < 9; i++) c.fill(oval(i * 13 - 8, 78, 11, 11 - i * 0.6), '0').fill(oval(368 - i * 13, 78, 11, 11 - i * 0.6), '0');
    c.rect(0, 80, 104, 9, '0').rect(304, 80, 56, 9, '0');
    c.fill(poly([[186, 88], [214, 88], [334, 144], [46, 144]]), '3');
    // lamps and flags on both sides
    for (const k of [0.2, 0.34, 0.58, 1]) for (const side of [-1, 1] as const) {
      // this one would stand right behind the child
      if (k === 0.34 && side > 0) continue;
      const n = (v: number) => Math.max(1, Math.round(v * k));
      const x = Math.round(200 + side * 170 * k);
      const y = Math.round(88 + 46 * k);
      const top = y - n(116);
      c.fill(oval(x, y, n(30), n(6)), '4');
      c.rect(x - n(2), top, n(4), n(116), '0').rect(x - n(8), top, n(16), n(8), '0').rect(x - n(6), top + n(2), n(12), n(5), 'a');
      const fx = side < 0 ? x + n(2) : x - n(24);
      c.rect(fx, top + n(14), n(22), n(40), '0').rect(fx, top + n(15), n(22), n(38), host.main).rect(fx, top + n(29), n(22), n(9), host.trim);
    }
    for (let i = 0; i < 12; i++) { const x = 176 + i * 4 + scatter(i, 5, 2); const y = 93 + scatter(i, 6, 5); c.rect(x, y - 9, 2, 2, '0').rect(x - 1, y - 7, 4, 4, '0').rect(x - 1, y - 3, 1, 3, '0').rect(x + 2, y - 3, 1, 3, '0'); if (i % 3 === 0) c.rect(x, y - 7, 2, 1, 'P'); }
    for (const [x, y, s] of [[160, 110, 1], [172, 112, -1], [212, 107, 1], [230, 113, -1], [246, 111, 1]] as const) walker(c, x, y, 1.05, s, x % 4 ? 'P' : 'S');
    // two friends, and a father with the smallest supporter on his shoulders
    walker(f, 104, 138, 2, 1, 'P');
    walker(f, 124, 140, 2.1, -1, 'S');
    walker(f, 246, 160, 3.6, -1, 'S');
    f.fill(poly([[234, 98], [237, 80], [255, 80], [258, 98]]), '0').fill(poly([[236, 97], [239, 81], [253, 81], [256, 97]]), '5').rect(245, 82, 2, 15, '4');
    f.line(239, 83, 226, 62, '0', 7).line(251, 83, 264, 62, '0', 7).line(240, 84, 228, 63, '5', 4).line(252, 84, 266, 63, '5', 4);
    f.fill(oval(246, 72, 9, 9.5), '0').fill(oval(246, 71, 7.5, 8), 'P').rect(239, 73, 14, 4, 'S').rect(240, 77, 12, 3, 'd').rect(243, 59, 6, 6, '0').rect(244, 60, 4, 4, 'S');
    f.rect(214, 51, 64, 12, '0').rect(215, 52, 62, 10, 'P');
    for (let x = 221; x < 274; x += 13) f.rect(x, 52, Math.min(6, 277 - x), 10, 'S');
  }),
};

/** two managers at the mouth of the tunnel */
const TUNNEL_TWO: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1');
    // our wall, their wall
    c.fill(poly([[0, 14], [84, 30], [84, 78], [0, 92]]), 'p').fill(poly([[360, 14], [276, 30], [276, 78], [360, 92]]), 'q');
    c.fill(poly([[0, 40], [84, 47], [84, 55], [0, 55]]), 'P').fill(poly([[360, 40], [276, 47], [276, 55], [360, 55]]), 'Q');
    c.fill(poly([[0, 92], [84, 78], [84, 80], [0, 96]]), 'S').fill(poly([[360, 92], [276, 78], [276, 80], [360, 96]]), 'T');
    c.fill(poly([[0, 96], [84, 80], [84, 107], [0, 144]]), '2').fill(poly([[360, 96], [276, 80], [276, 107], [360, 144]]), '2');
    c.fill(poly([[0, 136], [84, 103], [84, 107], [0, 144]]), '0').fill(poly([[360, 136], [276, 103], [276, 107], [360, 144]]), '0');
    c.fill(poly([[0, 0], [360, 0], [360, 14], [276, 30], [84, 30], [0, 14]]), '1');
    for (const s of [-1, 1]) for (const [a, b, y0, y1] of [[50, 68, 23, 14], [78, 104, 9, 0]] as const) c.fill(poly([[180 + s * a, y0], [180 + s * (a + 12), y0], [180 + s * (b + 18), y1], [180 + s * b, y1]]), 'a');
    // the pitch in the light
    c.rect(80, 28, 200, 80, '0').rect(84, 32, 192, 22, '2');
    crowd(c, 84, 33, 192, 14, 'PQ654', 14);
    c.rect(84, 48, 192, 5, '4').rect(84, 53, 192, 55, 'H');
    for (let x = 84; x < 276; x += 48) c.fill(poly([[x + 6, 53], [x + 30, 53], [x + 24, 108], [x, 108]]), 'G');
    c.rect(84, 59, 192, 1, '7').rect(84, 76, 192, 2, '7').rect(166, 39, 2, 20, '8').rect(192, 39, 2, 20, '8').rect(166, 39, 28, 2, '8');
    mesh(c, [[168, 41], [192, 41], [192, 58], [168, 58]], 4, '5');
    // light on the floor, two long shadows towards us
    c.fill(poly([[84, 108], [276, 108], [352, 144], [8, 144]]), '3').rect(80, 106, 200, 2, '5');
    c.fill(poly([[138, 126], [156, 126], [130, 144], [100, 144]]), '1').fill(poly([[204, 126], [222, 126], [260, 144], [230, 144]]), '1');
    // it is slippery between these two
    f.rect(168, 129, 24, 2, '1').fill(poly([[175, 99], [185, 99], [191, 130], [169, 130]]), '0').fill(poly([[176, 101], [184, 101], [189, 129], [171, 129]]), 'y');
    f.rect(180, 106, 3, 3, '0').rect(177, 110, 3, 6, '0').rect(180, 111, 5, 2, '0').rect(178, 116, 6, 2, '0').rect(183, 118, 2, 3, '0').rect(174, 118, 4, 2, '0').rect(174, 123, 12, 1, '0');
  }),
  people: (meta) => [
    { who: 'manager', side: true, x: 146, footY: 128, glare: !isCool(meta) },
    { who: 'rival', side: true, x: 214, footY: 128, flip: true, glare: !isCool(meta) },
  ],
};

/** hands before the match */
const HANDSHAKE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['3', 14], ['4', 26]]);
    c.rect(196, 12, 52, 4, '5').rect(208, 9, 28, 3, '5');
    for (let i = 0; i < 16; i++) c.fill(oval(i * 25 - 4, 40 - scatter(i, 4, 6), 17, 12), i % 2 ? 'g' : 'h');
    // a small ground: a wall, a rail, nobody in yet
    c.rect(0, 42, 360, 48, '3').rect(0, 42, 360, 2, '6').rect(176, 62, 184, 16, '0').rect(176, 64, 184, 12, host.main);
    for (let x = 192; x < 360; x += 44) c.rect(x, 68, 24, 3, host.trim);
    c.rect(0, 88, 360, 3, '2').rect(0, 91, 360, 53, 'h');
    for (let x = 30; x < 360; x += 88) c.fill(poly([[x, 91], [x + 40, 91], [x + 24, 144], [x - 24, 144]]), 'G');
    c.rect(0, 100, 360, 2, '8');
    // the dugout
    c.fill(bowl(84, 62, 80, 36), '0').rect(4, 62, 160, 34, '0');
    c.fill(bowl(84, 63, 77, 34), '7').rect(7, 62, 154, 33, '7').fill(bowl(84, 65, 74, 33), '2').rect(10, 64, 148, 30, '2');
    c.fill(poly([[34, 33], [58, 33], [30, 66], [12, 66], [12, 52]]), '3');
    for (let i = 0; i < 6; i++) c.rect(16 + i * 24, 62, 17, 16, host.main).rect(16 + i * 24, 62, 17, 2, host.light).rect(16 + i * 24, 78, 17, 6, host.dark).rect(22 + i * 24, 84, 5, 10, '0');
    c.rect(4, 94, 160, 4, '0').rect(4, 94, 160, 3, '5');
    // the photographer
    photographer(f, 150, 137);
    // that is a firm grip
    f.rect(255, 93, 2, 5, 'y').line(247, 95, 250, 98, 'y', 2).line(264, 95, 261, 98, 'y', 2);
  }, [['hero-pixel-twinkle-slow', (k) => { k.rect(157, 92, 17, 3, 'a').rect(164, 85, 3, 16, 'a').rect(161, 89, 9, 9, 'a').rect(163, 91, 5, 5, '8'); }]]),
  people: (meta) => [
    // only the outstretched arm of each, then the man himself over his own shoulder
    { who: 'manager', side: true, x: 232, footY: 136, arm: 'point', within: [242, 96, 14, 24] },
    { who: 'rival', side: true, x: 280, footY: 136, flip: true, arm: 'point', within: [256, 96, 14, 24] },
    { who: 'manager', side: true, x: 236, footY: 128, glare: !isCool(meta) },
    { who: 'rival', side: true, x: 276, footY: 128, flip: true, glare: !isCool(meta) },
  ],
};

/** the two technical areas from the upper tier */
const TOUCHLINE_TWO: NewsPhoto = {
  art: photoArt((c) => {
    c.rect(0, 0, 360, 46, 'H');
    for (let i = -1; i < 7; i++) c.fill(poly([[i * 64 + 20, 0], [i * 64 + 52, 0], [i * 64 + 40, 46], [i * 64 + 6, 46]]), 'G');
    c.rect(0, 46, 360, 98, 'G');
    const dashes = (ax: number, ay: number, bx: number, by: number) => {
      const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (let t = 0; t < len; t += 12) c.line(Math.round(ax + ((bx - ax) * t) / len), Math.round(ay + ((by - ay) * t) / len), Math.round(ax + ((bx - ax) * Math.min(len, t + 6)) / len), Math.round(ay + ((by - ay) * Math.min(len, t + 6)) / len), '7', 2);
    };
    for (const s of [-1, 1]) { dashes(180 + s * 30, 58, 180 + s * 152, 58); dashes(180 + s * 30, 58, 180 + s * 34, 120); dashes(180 + s * 152, 58, 180 + s * 164, 120); }
    // the shadow of the main stand
    c.tint(poly([[0, 52], [0, 20], [360, 72], [360, 144], [0, 144]]), { G: 'h', H: 'g', 7: '6' });
    c.rect(0, 44, 360, 3, '8');
    // the roofs of the two shelters
    c.fill(poly([[0, 128], [146, 128], [141, 144], [0, 144]]), '0').fill(poly([[0, 131], [142, 131], [138, 144], [0, 144]]), 'P').rect(0, 131, 142, 2, '+').rect(0, 140, 139, 4, 'p');
    c.fill(poly([[214, 128], [360, 128], [360, 144], [219, 144]]), '0').fill(poly([[218, 131], [360, 131], [360, 144], [222, 144]]), 'Q').rect(218, 131, 142, 2, 'R').rect(221, 140, 139, 4, 'q');
    for (let i = 0; i < 5; i++) c.rect(20 + i * 28, 133, 3, 11, 'p').rect(232 + i * 28, 133, 3, 11, 'q');
    for (const x of [130, 180, 230]) c.fill(oval(x, 103, 13, 2.5), 'g');
    // what flew on the way there: a plan, and the ice out of the cool box
    c.fill(poly([[58, 74], [80, 71], [83, 91], [61, 94]]), '0').fill(poly([[59, 74], [79, 72], [82, 90], [62, 92]]), '7').line(63, 78, 74, 77, '4').line(64, 82, 70, 81, '4').line(66, 88, 77, 81, 'r', 2).rect(75, 79, 3, 3, 'r');
    c.fill(oval(283, 109, 20, 3), 'g');
    for (const x of [277, 288]) c.rect(x - 1, 81, 6, 10, '0').rect(x, 85, 4, 6, '7').rect(x, 82, 4, 3, 'y');
    for (const [x, y] of [[270, 88], [283, 86], [293, 87]] as const) c.rect(x - 1, y - 1, 6, 4, '0').rect(x, y, 4, 3, '8');
    c.rect(266, 90, 34, 5, '0').rect(267, 91, 32, 3, '8').rect(268, 94, 30, 16, '0').rect(269, 95, 28, 14, '4').rect(269, 106, 28, 3, '3');
    c.rect(274, 95, 2, 6, '7').rect(290, 95, 2, 6, '7').rect(274, 100, 18, 2, '7');
    for (const [x, y] of [[262, 104], [256, 99], [255, 107], [247, 104], [250, 111]] as const) c.rect(x, y, 3, 3, '8').rect(x, y + 2, 3, 1, '6');
    c.rect(276, 115, 30, 5, '0').rect(277, 116, 28, 2, '8').rect(277, 118, 28, 1, '6');
    c.rect(306, 104, 10, 7, '0').rect(307, 105, 8, 5, '7').rect(307, 109, 8, 1, '6').rect(315, 105, 5, 5, '0').rect(315, 106, 1, 3, '7').rect(316, 106, 3, 3, 'y');
    c.fill(oval(303, 40, 7, 2), 'g').art(302, 30, BALL);
  }),
  people: (meta) => [
    { who: 40, shirt: 'official', x: 180, footY: 101, action: isCool(meta) ? 'idle' : 'react_arms_appeal', frame: 1, view: 3, shadow: false },
    { who: 'manager', side: true, x: 128, footY: 104, step: 1, arm: isCool(meta) ? 'down' : 'point', glare: !isCool(meta) },
    { who: 'rival', side: true, x: 232, footY: 104, flip: true, step: 1, arm: isCool(meta) ? 'down' : 'plead', glare: !isCool(meta) },
  ],
};

/** a cat from behind on a wall, its tail hangs down */
const CAT = [
  '..0.......0....',
  '..00.....00....',
  '..000...000....',
  '..000000000....',
  '.00000000000...',
  '.00000000000...',
  '.00000000000...',
  '.00000000000...',
  '..000000000....',
  '...0000000.....',
  '...000000......',
  '...0000000.....',
  '..000000000....',
  '..0000000000...',
  '..00000000000..',
  '.000000000000..',
  '.0000000000000.',
  '.0000000000000.',
  '.0000000000000.',
  '.0000000000000.',
  '...........00..',
  '...........00..',
  '...........00..',
  '...........00..',
  '...........00..',
  '...........00..',
  '...........000.',
  '............000',
  '.............0.',
];

/** two shelters and a table between them */
const TOUCHLINE_BOARD: NewsPhoto = {
  art: { ...photoArt((c) => {
    bands(c, 0, [['u', 26], ['v', 20], ['x', 18]]);
    c.fill(oval(180, 60, 25, 25), 'y').fill(oval(180, 60, 21, 21), 'a');
    // roofs of the town, a wall
    for (const [x, y, w] of [[0, 44, 34], [34, 48, 40], [96, 48, 22], [118, 55, 30], [214, 54, 30], [244, 47, 26], [270, 49, 50], [320, 43, 40]] as const) c.rect(x, y, w, 20, 'u');
    c.rect(0, 62, 360, 38, '2').rect(0, 62, 360, 2, 'v');
    for (const x of [140, 219]) c.rect(x, 64, 1, 34, '1');
    // the cat of the ground, right in the line of fire
    c.art(172, 42, CAT);
    c.rect(0, 98, 360, 46, 'g').rect(0, 98, 360, 2, '1');
    for (let x = 0; x < 360; x += 60) c.rect(x, 100, 30, 44, 'h');
    c.rect(0, 130, 360, 2, '6');
    // a shelter for each of them
    for (const [x, seat, dark, light] of [[-10, 'P', 'p', '+'], [276, 'Q', 'q', 'R']] as const) {
      c.rect(x, 54, 94, 50, '0').rect(x + 2, 56, 90, 44, '1').rect(x - 2, 52, 98, 4, '5').rect(x - 2, 52, 98, 1, 'x').rect(x, 100, 94, 4, '5');
      for (let i = 0; i < 4; i++) c.rect(x + 7 + i * 22, 72, 16, 16, seat).rect(x + 7 + i * 22, 72, 16, 2, light).rect(x + 7 + i * 22, 88, 16, 5, dark).rect(x + 12 + i * 22, 93, 6, 7, '0');
    }
    // the table of the fourth official
    c.rect(154, 101, 52, 4, 'f').rect(154, 101, 52, 1, 'b').rect(158, 105, 3, 16, 'e').rect(199, 105, 3, 16, 'e').rect(158, 111, 44, 2, 'e');
    c.rect(156, 76, 48, 25, '0').frame(156, 76, 48, 25, '5').rect(179, 78, 2, 21, '4');
    // one off, one on: nobody has said who
    c.rect(165, 79, 6, 9, 'r').rect(189, 89, 6, 9, 'w');
    for (let i = 0; i < 5; i++) c.rect(158 + i * 2, 88 + i * 2, 20 - i * 4, 2, 'r').rect(182 + i * 2, 87 - i * 2, 20 - i * 4, 2, 'w');
    // the low sun throws everything at us
    c.fill(poly([[158, 121], [202, 121], [212, 140], [148, 140]]), '0');
    c.fill(poly([[106, 123], [122, 123], [112, 144], [84, 144]]), '0').fill(poly([[238, 123], [254, 123], [276, 144], [248, 144]]), '0');
  }), palette: { ...HOUSE, w: '#3f9a63' } },
  people: (meta) => [
    { who: 'manager', side: true, x: 114, footY: 124, glare: !isCool(meta) },
    { who: 'rival', side: true, x: 246, footY: 124, flip: true, glare: !isCool(meta) },
  ],
};

/** one evening before the whiteboard */
const BOARD_TALK: NewsPhoto = {
  art: { ...photoArt((c) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 120, 360, 24, '1').rect(0, 116, 360, 4, '3');
    // the lamp over it
    c.rect(130, 0, 2, 6, '0').rect(88, 5, 86, 4, '0').rect(92, 9, 78, 2, 'a');
    // the board on its wheels
    for (const x of [54, 204]) c.rect(x, 104, 4, 32, '4').rect(x - 10, 134, 24, 3, '4').rect(x - 8, 137, 4, 3, '0').rect(x + 8, 137, 4, 3, '0');
    c.rect(26, 16, 210, 94, '0').rect(28, 18, 206, 90, '5').rect(28, 18, 206, 2, '7').rect(31, 21, 200, 82, 'w').rect(28, 105, 206, 4, '4').rect(80, 103, 14, 3, 'r').rect(98, 103, 14, 3, '1').rect(140, 100, 18, 6, '3').rect(140, 104, 18, 2, '5');
    c.frame(38, 26, 186, 72, '4').rect(130, 26, 2, 72, '4').frame(38, 42, 28, 40, '4').frame(196, 42, 28, 40, '4');
    for (let a = 0; a < 90; a++) c.px(Math.round(131 + Math.cos(a / 14.3) * 14), Math.round(62 + Math.sin(a / 14.3) * 14), '4');
    const magnet = (x: number, y: number, ink: string, light: string) => c.fill(oval(x, y, 6, 6), '0').fill(oval(x, y, 5, 5), ink).rect(x - 2, y - 3, 3, 1, light);
    for (const [x, y] of [[80, 35], [73, 53], [73, 71], [80, 89], [106, 43], [100, 62], [106, 81], [144, 34], [150, 62], [144, 89]] as const) magnet(x, y, 'P', '+');
    for (const [x, y] of [[213, 62], [192, 36], [186, 62], [190, 86], [166, 48], [168, 76]] as const) magnet(x, y, 'Q', 'R');
    // two arrows
    c.line(152, 32, 170, 29, 'r', 3).fill(poly([[168, 24], [181, 28], [170, 36]]), 'r');
    c.line(152, 91, 196, 97, '1', 3).fill(poly([[194, 92], [207, 98], [194, 104]]), '1');
    // a magnet is lost, his lunch keeps the goal
    c.art(44, 57, ['.........000.', '.........0b0.', '........0yy0.', '.......0yy0..', '000..00yyy0..', '0b000yyyy0...', '0yyyyyyy0....', '.0yyyy00.....', '..0000.......']);
    // late: the clock, and the balls long back in their net
    c.fill(oval(284, 36, 13, 13), '0').fill(oval(284, 36, 11, 11), '7').rect(283, 28, 2, 9, '0').rect(276, 35, 8, 2, '0').px(284, 26, '4').px(284, 45, '4').px(293, 36, '4').px(274, 36, '4');
    const net = poly([[317, 102], [327, 102], [342, 114], [350, 130], [347, 138], [297, 138], [294, 130], [302, 114]]);
    c.fill(grown(net), '5').fill(net, '3').rect(321, 90, 2, 11, '5').rect(318, 99, 8, 3, '6');
    for (const [x, y] of [[318, 105], [308, 113], [318, 114], [328, 113], [299, 122], [309, 122], [319, 123], [329, 122], [338, 122], [303, 131], [313, 131], [323, 131], [333, 131]] as const) c.art(x, y, BALL);
  }), palette: { ...HOUSE, w: '#5d7192' } },
  people: [{ who: 'manager', side: true, x: 248, footY: 134, flip: true, arm: 'point' }],
};

/** six screens and a cold coffee */
const VIDEO_ROOM: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 0, 360, 98, '0').rect(28, 0, 304, 94, '1');
    const at = (i: number, j: number) => [36 + i * 98, 5 + j * 44] as const;
    const men = (x: number, y: number, list: readonly (readonly [number, number, string])[]) => { for (const [dx, dy, ink] of list) c.rect(x + dx, y + dy + 3, 3, 1, 'g').rect(x + dx, y + dy, 2, 3, ink).rect(x + dx, y + dy - 1, 2, 1, 'x'); };
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
      const [x, y] = at(i, j);
      c.rect(x - 2, y - 2, 96, 42, '4').rect(x, y, 92, 38, 'H');
      for (let k = 0; k < 4; k++) c.rect(x + k * 23, y, 12, 38, 'G');
    }
    // the kick-off
    const [ax, ay] = at(0, 0);
    c.rect(ax + 45, ay, 1, 38, '6');
    for (let a = 0; a < 60; a++) c.px(Math.round(ax + 45 + Math.cos(a / 9.5) * 13), Math.round(ay + 19 + Math.sin(a / 9.5) * 9), '6');
    men(ax, ay, [[42, 17, 'B'], [48, 19, 'B'], [30, 8, 'B'], [26, 28, 'B'], [62, 10, 'V'], [66, 24, 'V'], [58, 30, 'V'], [80, 16, 'V']]);
    // the scene he cannot leave alone: stopped, one man alone at the far post
    const [bx, by] = at(1, 0);
    c.rect(bx, by + 6, 92, 1, '7').rect(bx + 14, by + 26, 64, 1, '6').rect(bx + 14, by + 7, 1, 19, '6').rect(bx + 78, by + 7, 1, 19, '6').rect(bx + 34, by - 2, 26, 9, 'H').rect(bx + 34, by, 26, 7, '3').frame(bx + 33, by, 28, 8, '8').rect(bx + 34, by + 7, 26, 1, '7');
    men(bx, by, [[44, 9, 'y'], [30, 14, 'V'], [38, 17, 'B'], [52, 15, 'V'], [46, 21, 'B'], [24, 22, 'V'], [70, 12, 'B']]);
    c.frame(bx + 65, by + 8, 12, 12, 'y').frame(bx + 64, by + 9, 14, 10, 'y').rect(bx + 5, by + 28, 3, 7, '8').rect(bx + 10, by + 28, 3, 7, '8');
    // a corner
    const [dx, dy] = at(2, 0);
    c.line(dx, dy + 30, dx + 91, dy + 12, '6').line(dx + 60, dy + 18, dx + 91, dy + 34, '6').rect(dx + 59, dy + 8, 1, 11, '8').rect(dx + 60, dy + 8, 5, 3, 'y');
    men(dx, dy, [[52, 18, 'B'], [20, 12, 'V'], [30, 18, 'B'], [14, 20, 'V'], [36, 28, 'V'], [24, 30, 'B']]);
    // no signal
    const [ex, ey] = at(0, 1);
    ['6', 'b', '5', 'H', 'v', 'r', '3'].forEach((ink, i) => c.rect(ex + i * 13, ey, 14, 28, ink));
    c.rect(ex, ey + 28, 92, 10, '1').rect(ex + 20, ey + 28, 14, 10, '6').rect(ex + 58, ey + 28, 14, 10, '2').rect(ex + 91, ey, 1, 38, '3').rect(ex + 92, ey, 2, 38, '4');
    // a keeper in his goal, and the way the ball went
    const [gx, gy] = at(1, 1);
    c.rect(gx + 18, gy + 6, 56, 22, '2').rect(gx + 18, gy + 6, 56, 2, '8').rect(gx + 18, gy + 6, 2, 24, '8').rect(gx + 72, gy + 6, 2, 24, '8').rect(gx, gy + 30, 92, 1, '7');
    mini(c, gx + 45, gy + 30, 'keeper');
    // the whole pitch with a line from man to man
    const [hx, hy] = at(2, 1);
    c.frame(hx + 6, hy + 4, 80, 30, '6').rect(hx + 46, hy + 4, 1, 30, '6').line(hx + 20, hy + 26, hx + 38, hy + 12, 'y', 2).line(hx + 38, hy + 12, hx + 60, hy + 18, 'y', 2).line(hx + 60, hy + 18, hx + 74, hy + 10, 'y', 2);
    for (const [px, py] of [[20, 26], [38, 12], [60, 18], [74, 10]] as const) c.rect(hx + px - 2, hy + py - 2, 6, 6, '8').rect(hx + px - 1, hy + py - 1, 4, 4, 'B');
    // the glow on the floor, the long desk
    c.fill(poly([[60, 116], [300, 116], [346, 144], [14, 144]]), '2');
    c.rect(10, 100, 340, 16, '0').rect(10, 100, 340, 3, '5').rect(12, 103, 336, 11, '3');
    for (let x = 34; x < 300; x += 76) c.rect(x, 106, 40, 1, '1').rect(x + 18, 109, 4, 2, '5');
    // so many nights: a tower of paper cups
    for (const [x, y] of [[262, 91], [271, 91], [280, 91], [289, 91], [266, 81], [275, 81], [284, 81], [271, 71], [280, 71], [275, 61]] as const) c.rect(x, y, 8, 9, '0').rect(x + 1, y + 1, 6, 8, '7').rect(x + 1, y + 1, 6, 1, '8').rect(x + 1, y + 4, 6, 2, 'x');
    // the empty chair of the analyst
    f.fill(bowl(212, 122, 19, 17), '0').rect(199, 106, 26, 1, '4').rect(195, 108, 3, 1, '4').rect(226, 108, 3, 1, '4').rect(186, 126, 8, 3, '0').rect(186, 126, 3, 12, '0').rect(230, 126, 8, 3, '0').rect(235, 126, 3, 12, '0').rect(209, 138, 6, 6, '0');
    for (let y = 111; y < 132; y += 5) f.rect(199, y, 26, 1, '2');
  }),
  people: [{ who: 'manager', x: 131, footY: 140, facing: 'back' }],
};

const DUCK = ['..000.....', '.0yyy0....', '.0y0y0..0.', 'bbyyy000y0', '.0yyyyyyy0', '.0yyybbyy0', '.0yyyyyyb0', '..0bbbbb0.', '...00000..'];
const BOOT = ['.555.....', '.5555....', '.55555555', '.77777777', '.0.0..0.0'];

/** fifteen minutes in the dressing room */
const HALF_TIME: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'e').rect(0, 0, 360, 8, 'd');
    // open lockers, a small lamp in each
    for (let i = 0; i < 7; i++) {
      const x = i * 54 - 10;
      c.rect(x, 8, 50, 88, 'd').rect(x + 50, 6, 4, 92, 'f').rect(x, 26, 50, 3, 'f').rect(x + 15, 9, 20, 2, 'a').fill(poly([[x + 14, 11], [x + 36, 11], [x + 42, 26], [x + 8, 26]]), 'e');
      if (i === 3) { c.art(172, 17, DUCK); continue; }
      // his shirt on the hook
      c.rect(x + 24, 31, 2, 4, '6').fill(poly([[x + 16, 35], [x + 34, 35], [x + 44, 45], [x + 38, 51], [x + 35, 48], [x + 35, 66], [x + 15, 66], [x + 15, 48], [x + 12, 51], [x + 6, 45]]), '0');
      c.fill(poly([[x + 17, 36], [x + 33, 36], [x + 42, 45], [x + 38, 49], [x + 34, 46], [x + 34, 65], [x + 16, 65], [x + 16, 46], [x + 12, 49], [x + 8, 45]]), 'P').rect(x + 21, 36, 8, 2, 'S').rect(x + 16, 62, 18, 1, 'S');
      if (i % 2) c.rect(x + 10, 20, 12, 6, '7').rect(x + 10, 23, 12, 1, '5'); else c.rect(x + 30, 20, 5, 6, '5').rect(x + 31, 18, 3, 2, '8');
    }
    c.rect(0, 92, 360, 6, 'f').rect(0, 92, 360, 1, 'b').rect(0, 98, 360, 8, 'd').rect(0, 106, 360, 38, '2').rect(0, 106, 360, 1, '0');
    for (let x = -40; x < 400; x += 52) c.line(180 + (x - 180) * 0.8 | 0, 107, x, 143, '1');
    c.rect(0, 122, 360, 1, '1');
    // the board he draws on
    c.line(124, 84, 116, 120, '5', 2).line(172, 84, 180, 120, '5', 2).rect(116, 42, 64, 44, '0').rect(118, 44, 60, 40, '7').frame(122, 48, 52, 32, '5').rect(148, 48, 1, 32, '5');
    for (const [x, y] of [[128, 56], [130, 70], [140, 63], [154, 54]] as const) c.rect(x - 1, y - 1, 5, 5, '0').rect(x, y, 3, 3, 'P');
    for (const [x, y] of [[164, 58], [162, 72]] as const) c.rect(x - 1, y - 1, 5, 5, '0').rect(x, y, 3, 3, 'Q');
    c.line(145, 66, 155, 66, 'r', 2).fill(poly([[154, 62], [160, 67], [154, 72]]), 'r');
    // boots under the bench, one of them fell over
    c.art(40, 100, BOOT).art(27, 100, BOOT).art(306, 100, BOOT).art(322, 101, [...BOOT].reverse());
    // the bench in front
    f.rect(0, 136, 360, 8, 'f').rect(0, 136, 360, 2, 'b');
    // orange quarters on a tray
    f.rect(150, 132, 50, 4, '5').rect(148, 130, 54, 2, '7');
    for (let i = 0; i < 6; i++) f.rect(152 + i * 8, 125, 7, 5, 'y').rect(153 + i * 8, 124, 5, 1, 'y').rect(152 + i * 8, 129, 7, 1, 'x');
    f.rect(226, 122, 6, 14, '0').rect(227, 123, 4, 12, '6').rect(227, 120, 4, 3, '8').rect(228, 118, 2, 2, '8');
    // a towel round his neck
    const towel = poly([[273, 115], [278, 118], [290, 118], [295, 115], [299, 120], [297, 126], [291, 128], [277, 128], [271, 126], [269, 120]]);
    f.fill(grown(towel), '0').fill(towel, '7').line(272, 119, 278, 123, '6').line(278, 123, 290, 123, '6').line(290, 123, 296, 119, '6').rect(278, 118, 12, 1, '8');
  }),
  people: [
    { who: 'manager', x: 208, footY: 120, pose: 'fist_pump', expression: 'fierce_glare' },
    { who: 4, shirt: 'ours', x: 84, footY: 152, action: 'idle', frame: 2, view: 4, shadow: false },
    { who: 9, shirt: 'ours', x: 284, footY: 152, action: 'idle', frame: 2, view: 4, shadow: false },
  ],
};

export const BIG_NIGHT_PHOTOS = {
  ucl_banner: UCL_BANNER,
  ucl_lineup: UCL_LINEUP,
  aerial_ground: AERIAL_GROUND,
  arch_walk: ARCH_WALK,
  tunnel_two: TUNNEL_TWO,
  handshake: HANDSHAKE,
  touchline_two: TOUCHLINE_TWO,
  touchline_board: TOUCHLINE_BOARD,
  board_talk: BOARD_TALK,
  video_room: VIDEO_ROOM,
  half_time: HALF_TIME,
} as const satisfies Record<string, NewsPhoto>;
