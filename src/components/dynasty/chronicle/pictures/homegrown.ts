import { PixelCanvas, box, capsule, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import { BALL, BALL_SMALL, HOUSE, PHOTO_H, PHOTO_W, bands, mesh, photoArt } from '../../../common/newsPhotos/photoKit';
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

/** what stands before a man although it belongs to the back plane */
function cover(front: PixelCanvas, back: PixelCanvas, shape: Shape, but?: Shape): void {
  for (let y = shape.y0; y <= shape.y1; y++)
    for (let x = shape.x0; x <= shape.x1; x++) {
      const ink = back.at(x, y);
      if (ink && shape.has(x, y) && !but?.has(x, y)) front.px(x, y, ink);
    }
}

/** a birdhouse on its rope: x its middle, y the tip of the roof, w and h the box below it */
function birdhouse(c: PixelCanvas, x: number, y: number, w: number, h: number, hole: number, wall: string, side: string, roof: string): void {
  const r = Math.round(w * 0.3);
  const cy = y + r + Math.round(h * 0.4);
  const thick = w > 40 ? 3 : 2;
  c.rect(x - 1, 12, thick, y - 10, 'b').rect(x - 3, 9, thick + 4, 4, 'b');
  edged(c, (t) => {
    t.rect(x - w / 2, y + r + 3, w, h - 3, wall).fill(poly([[x - w / 2, y + r + 4], [x, y + 4], [x + w / 2, y + r + 4]]), wall);
    for (let i = x - w / 2 + 11; w > 40 && i < x + w / 2; i += 26) t.tint(box(i, y, 15, r + h), { [wall]: side });
    if (w <= 40) t.rect(x + w / 2 - 3, y + r, 3, h, side);
    // the roof shades the wall below it
    if (w > 40) t.tint(poly([[x, y + 5], [x + w / 2, y + r + 5], [x + w / 2, y + r + 22], [x, y + 23], [x - w / 2, y + r + 22], [x - w / 2, y + r + 5]]), { [wall]: side });
    t.fill(poly([[x, y], [x + w / 2 + 4, y + r + 3], [x + w / 2 + 4, y + r + 8], [x, y + 5], [x - w / 2 - 4, y + r + 8], [x - w / 2 - 4, y + r + 3]]), roof);
    t.rect(x - w / 2 - 2, y + r + h, w + 4, 3, roof);
    if (w > 40) t.fill(oval(x, cy, hole + 3, hole + 3), roof);
    t.fill(oval(x, cy, hole, hole), '0');
    // one is lived in: warm wood behind the man
    if (w > 40) t.fill(oval(x, cy, hole - 2, hole - 2), 'e').fill(oval(x + 1, cy - 5, hole - 9, hole - 9), 'f');
    if (w <= 40) t.rect(x - 1, cy + hole + 2, 2, 3, 'b');
  });
}

/** a bunch of oak leaves around the end of a twig */
function leaves(c: PixelCanvas, x: number, y: number, wide = 1): void {
  for (const [dx, dy, r] of [[-9, 0, 6], [8, 2, 6], [0, 5, 7], [-3, -4, 6], [14, -3, 4], [-15, 4, 4]] as const) c.fill(oval(x + dx * wide, y + dy, r * wide, r * 0.7), 'h');
  for (const [dx, dy, r] of [[-8, -2, 4], [7, 0, 4], [-1, 3, 5], [13, -4, 3]] as const) c.fill(oval(x + dx * wide, y + dy, r * wide, r * 0.6), 'H');
}

const TIT = ['....00000....', '..005555500..', '.05555555550.', '.08888888880.', '.00000000000.', '.08888880800b', '.08888880880bb', '.0088888880bb.', '..0000000000..', '..0yyyyyyy0..', '..0yyyyyyy0..', '...0yyyyy0...', '....00000....'];

type Spots = readonly (readonly [number, number])[];

/** a bent line through all the points, for roots and garlands */
function curve(points: Spots): [number, number][] {
  const out: [number, number][] = [];
  const p = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++)
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const mix = (n: 0 | 1) => 0.5 * (2 * p(i)[n] + (p(i + 1)[n] - p(i - 1)[n]) * t + (2 * p(i - 1)[n] - 5 * p(i)[n] + 4 * p(i + 1)[n] - p(i + 2)[n]) * t * t + (3 * p(i)[n] - p(i - 1)[n] - 3 * p(i + 1)[n] + p(i + 2)[n]) * t ** 3);
      out.push([mix(0), mix(1)]);
    }
  out.push([...points[points.length - 1]]);
  return out;
}

const OLD_BOOT = ['..00000000..............', '.0bffffff0..............', '.0bbbbbbb0..............', '.0bbbbbb800.............', '.0bbbbbbb8b00...........', '.0bbbbbb8bbbb00.........', '.0bbbbbbb8bbbbb0000.....', '.0bbbbbbbb8bbbbfffff00..', '.0bbbbbbbbbbbbbbffffff0.', '.0fffffffffffffffffffff0', '.0dddddddddddddddddddd0.', '.0000000000000000000000.', '..000..000......000.000.', '..000..000......000.000.'];

/** head and shoulders of a relative in the stand, down to the seats of the row before him */
function kin(c: PixelCanvas, x: number, y: number, arms: '' | 'left' | 'right' | 'both' = ''): void {
  c.rect(x - 4, y + 1, 8, 8, '0').rect(x - 3, y, 6, 10, '0').rect(x - 1, y + 10, 3, 2, '0').rect(x - 7, y + 12, 14, 2, '0').rect(x - 8, y + 13, 16, 84 - y - 13, '0');
  if (arms === 'left' || arms === 'both') c.rect(x - 11, y + 1, 3, 15, '0').rect(x - 10, y + 13, 4, 4, '0').rect(x - 12, y - 2, 4, 4, '0');
  if (arms === 'right' || arms === 'both') c.rect(x + 8, y + 1, 3, 15, '0').rect(x + 6, y + 13, 4, 4, '0').rect(x + 8, y - 2, 4, 4, '0');
}

/** a painted toy doll with a ball on its belly: x its middle, foot the bench, w its waist */
function doll(c: PixelCanvas, x: number, foot: number, w: number, h: number): void {
  const at = (k: number) => Math.round(foot - h * k);
  const head = w * 0.36;
  const chin = foot - h + head;
  edged(c, (t) => {
    t.fill(join(oval(x, at(0.3), w / 2, h * 0.34), box(Math.round(x - w * 0.34), at(0.16), Math.round(w * 0.68), foot - at(0.16))), 'P').rect(x - w, foot, w * 2, PHOTO_H - foot, '');
    t.tint(oval(x + w * 0.52, at(0.3), w * 0.28, h * 0.4), { P: 'p' });
    t.rect(Math.round(x - w * 0.34), at(0.07), Math.round(w * 0.68), foot - at(0.07), '3');
    // the hood with its rim, and the face that somebody has painted on the wood
    const face = head * (w > 12 ? 0.7 : 0.8);
    t.fill(join(oval(x, chin, head, head), oval(x, chin + head * 0.7, head * 1.15, head * 0.5)), 'p');
    if (w > 12) t.fill(oval(x, chin + 1, face + 1, face + 1), 'S');
    t.fill(oval(x, chin + 1, face, face), 'w');
    const eye = w > 30 ? 3 : w > 18 ? 2 : 1;
    const gap = Math.max(1, Math.round(face * 0.42));
    const y = Math.round(chin);
    t.rect(x - gap - eye, y, eye, eye, '0').rect(x + gap, y, eye, eye, '0');
    if (w > 18) t.rect(x - gap - eye, y + eye + 1, 2, 2, 'x').rect(x + gap + eye - 2, y + eye + 1, 2, 2, 'x').rect(x - 2, y + eye + 2, 4, 1, 'c').px(x - 3, y + eye + 1, 'c').px(x + 2, y + eye + 1, 'c');
    else if (w > 12) t.rect(x - 1, y + 2, 2, 1, 'c');
    if (w > 18) t.art(x - 4, at(0.36), BALL);
    else if (w > 12) t.art(x - 2, at(0.32), BALL_SMALL);
  });
}

const KID = ['...0000...', '..0hhhh0..', '.0hhhhhh0.', '.0hhxxxx0.', '.0hxxxxx0.', '..0xxxx0..', '.00BBBB000', '0kBBBB0880', '0kBBBx8858', '0kBBBB0880', '.0BBBB000.', '.0llll0...', '.0llll0...'];
const KID_LEGS = [['.0x00x0...', '.0x0.0x0..', '.080.080..', '.000.000..'], ['..0xx0....', '..0xx0....', '..0880....', '..0000....']];

const NEW_HOLE = oval(268, 81, 19, 19);

export const HOMEGROWN_PICTURES = {
  // the oak by the training pitch: one of its birdhouses is his, and the blue tit next door has seen it
  birdhouse_row: {
    label: '나뭇가지에 걸린 새집에서 손을 흔드는 유스 출신 선수',
    art: photoArt((c, f) => {
      bands(c, 0, [['4', 56], ['5', 8]]);
      // far below: woods in the mist, meadows, the training pitch
      for (let i = 0; i < 20; i++) c.fill(oval(i * 20 - 4, 66, 13, 5 + scatter(i, 3, 5)), 'g');
      c.rect(0, 64, 360, 80, 'h').rect(0, 63, 360, 3, '5').rect(60, 71, 170, 2, '5').rect(0, 78, 70, 2, '5');
      c.fill(poly([[74, 88], [178, 88], [208, 126], [34, 126]]), 'H');
      for (let i = 0; i < 4; i++) c.fill(poly([[74 + i * 26, 88], [87 + i * 26, 88], [56 + i * 43, 126], [34 + i * 43, 126]]), 'G');
      c.rect(74, 88, 105, 1, '7').rect(34, 126, 175, 1, '7').line(74, 88, 34, 126, '7').line(178, 88, 208, 126, '7').line(126, 88, 121, 126, '7');
      for (const [x, far] of [[50, 60], [198, 190]] as const) c.line(x, 103, far, 94, '8').rect(x, 103, 1, 8, '8').rect(far, 94, 1, 8, '8');
      for (const [x, y, ink] of [[84, 104, 'B'], [104, 98, 'y'], [112, 112, 'B'], [142, 101, 'y'], [156, 114, 'B'], [150, 94, 'y']] as const) c.rect(x, y, 2, 3, ink).rect(x + 2, y + 3, 4, 1, 'g');
      // round tree tops from above, each with its shade
      for (const [x, y] of [[20, 96], [8, 118], [24, 138], [226, 134], [348, 90], [336, 122], [352, 136]] as const) c.fill(oval(x + 4, y + 3, 11, 8), 'g').fill(oval(x, y, 10, 8), 'G').fill(oval(x - 2, y - 2, 5, 3), 'H');
      // the branch
      c.fill(poly([[0, 2], [110, 7], [230, 5], [360, -6], [360, 12], [250, 20], [120, 21], [0, 19]]), 'e');
      c.rect(0, 2, 40, 2, 'f').rect(40, 4, 90, 2, 'f').rect(150, 5, 90, 2, 'f').rect(240, 3, 60, 2, 'f');
      for (const [x, y, w] of [[20, 11, 22], [66, 14, 30], [128, 13, 24], [196, 14, 26], [304, 8, 30]] as const) c.rect(x, y, w, 1, 'd');
      c.line(80, 18, 74, 27, 'e', 2).line(212, 18, 222, 28, 'e', 2).line(336, 10, 342, 24, 'e', 2);
      leaves(c, 74, 30);
      leaves(c, 222, 31);
      leaves(c, 340, 27, 1.3);
      leaves(c, 6, 24, 1.2);
      birdhouse(c, 44, 38, 26, 28, 5, 'f', 'e', 'c');
      birdhouse(c, 110, 32, 24, 26, 5, '4', '3', 'e');
      birdhouse(c, 176, 34, 36, 34, 8, 'f', 'e', 'G');
      birdhouse(c, 268, 28, 76, 75, 19, 'P', 'p', 's');
      c.art(169, 51, TIT);
      cover(f, c, box(224, 82, 84, 58), NEW_HOLE);
    }),
    people: [{ who: 'star', shirt: 'own', x: 264, footY: 118, action: 'corner_arm_raise_signal', frame: 5, view: 1, faceMood: 'joy', shadow: false }],
  },
  // his first bed in the academy, and how much of him fits into it today
  short_bunk: {
    label: '작아진 유스 숙소 침대에서 자는 선수',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 10, '1').rect(0, 112, 360, 3, '3').rect(0, 115, 360, 29, '1');
      for (let y = 123; y < 144; y += 9) c.rect(0, y, 360, 1, '0');
      // the moon comes in: a slanting patch on the wall and the floor
      c.tint(poly([[262, 18], [322, 18], [212, 144], [96, 144]]), { 2: '3', 1: '2', 3: '4' });
      c.rect(258, 14, 68, 62, '0').rect(262, 18, 60, 54, '4').rect(262, 54, 60, 18, '3');
      c.fill(oval(300, 34, 9, 9), 'a').fill(oval(304, 31, 8, 8), '4');
      for (const [x, r] of [[272, 7], [286, 9], [302, 6], [313, 8]] as const) c.fill(oval(x, 62, r, r), '1');
      c.rect(262, 62, 60, 10, '1').rect(290, 18, 3, 54, '0').rect(262, 42, 60, 2, '0').rect(254, 76, 76, 4, '4');
      // pennant
      edged(c, (t) => { t.fill(poly([[204, 30], [204, 50], [240, 40]]), 'P').tint(box(200, 28, 10, 24), { P: 'S' }); });
      // three hooks: his school bag still hangs on one
      c.rect(16, 46, 46, 4, 'f').rect(16, 46, 46, 1, 'b');
      for (const x of [22, 37, 52]) c.rect(x, 50, 2, 4, 'b');
      edged(c, (t) => { t.rect(32, 58, 14, 17, '4').rect(33, 57, 12, 1, '4').rect(32, 58, 14, 6, '5').rect(38, 63, 2, 3, 'y').rect(34, 68, 10, 6, '3'); });
      c.rect(35, 53, 1, 4, '0').rect(41, 53, 1, 4, '0').rect(36, 52, 5, 1, '0');
      // the little desk with his chair
      c.rect(262, 98, 70, 4, 'f').rect(262, 97, 70, 1, 'b').rect(264, 102, 4, 24, 'e').rect(326, 102, 4, 24, 'e').rect(304, 102, 22, 10, 'e').rect(313, 106, 4, 2, 'b');
      c.rect(268, 93, 20, 4, 'r').rect(270, 89, 17, 4, '6').rect(300, 88, 7, 9, '4').rect(301, 81, 1, 7, 'y').rect(304, 83, 1, 5, 'x').rect(306, 82, 1, 6, '7');
      edged(c, (t) => { t.rect(280, 110, 18, 3, 'f').rect(280, 113, 2, 14, 'e').rect(296, 113, 2, 14, 'e').rect(296, 92, 2, 18, 'f').rect(293, 92, 5, 3, 'f'); });
      // the bunk
      c.rect(84, 60, 78, 4, '0').rect(84, 64, 78, 34, '1');
      edged(c, (t) => {
        t.rect(76, 24, 5, 104, 'f').rect(76, 24, 1, 104, 'b').rect(163, 24, 5, 104, 'f').rect(163, 24, 1, 104, 'b');
        t.rect(81, 48, 82, 8, '7').rect(120, 48, 43, 8, '5').rect(116, 48, 4, 8, '6').rect(81, 56, 82, 6, 'f').rect(81, 56, 82, 1, 'b').rect(81, 36, 60, 3, 'f').rect(138, 36, 3, 20, 'f').rect(138, 36, 1, 20, 'b');
        t.rect(81, 96, 82, 8, '6').rect(81, 104, 82, 7, 'f').rect(81, 104, 82, 1, 'b');
      });
      c.fill(oval(96, 90, 12, 9), '7').fill(oval(94, 88, 8, 5), '8');
      // a hill of footballs for the rest of him
      edged(c, (t) => {
        for (const [x, y] of [[180, 119], [189, 119], [198, 119], [207, 119], [216, 119], [185, 111], [194, 111], [203, 111], [212, 111]] as const) t.art(x, y, BALL);
      });
      // his boots, waiting
      for (const x of [96, 112]) edged(c, (t) => { t.rect(x, 126, 5, 7, 'P').rect(x, 131, 11, 4, 'P').rect(x, 135, 11, 1, '8').rect(x + 5, 131, 3, 1, 'S'); });
      // blanket, ball and the legs that found no room
      edged(f, (t) => {
        t.fill(capsule(166, 99, 4, 212, 98, 3.4), 'p').fill(capsule(212, 98, 3.4, 215, 88, 3), 'p').rect(176, 95, 4, 8, 's').rect(184, 95, 4, 8, 's');
      });
      edged(f, (t) => {
        t.fill(capsule(166, 105, 4.6, 203, 105, 4), 'P').fill(capsule(203, 105, 4, 206, 94, 3.6), 'P').rect(172, 100, 4, 10, 'S').rect(181, 100, 4, 10, 'S');
      });
      edged(f, (t) => {
        t.fill(poly([[108, 112], [109, 94], [116, 87], [134, 84], [150, 88], [163, 94], [163, 112]]), 'P').rect(108, 108, 55, 4, 'p').fill(poly([[108, 112], [109, 94], [116, 87], [121, 86], [116, 96], [115, 112]]), 'S');
      });
      f.art(113, 82, BALL);
      f.rect(163, 86, 5, 40, 'f').rect(163, 86, 1, 40, 'b').rect(162, 86, 1, 40, '0').rect(168, 86, 1, 12, '0');
    }),
    people: [{ who: 'star', shirt: 'own', x: 118, footY: 107, action: 'slide_tackle', frame: 4, view: 0, faceMood: 'joy', shadow: false }],
  },

  // home stands right at the corner flag: dinner is ready, and one sock is still on the line
  corner_house: {
    label: '코너 깃발 옆 벽돌집 창문의 국자를 보고 집으로 달려오는 선수',
    art: photoArt((c, f) => {
      bands(c, 0, [['4', 66], ['5', 16]]);
      for (const [x, y, w] of [[30, 24, 58], [142, 38, 44]] as const) c.rect(x, y, w, 4, '5').rect(x + 10, y - 3, w - 26, 3, '5');
      for (let i = 0; i < 20; i++) c.fill(oval(i * 19 - 2, 79, 15, 12 + scatter(i, 6, 7)), 'g');
      // the pitch and its corner
      c.rect(0, 80, 360, 64, 'G').rect(0, 80, 360, 2, 'g');
      for (let x = -340; x < 200; x += 56) c.fill(poly([[86 + x * 0.52, 82], [100 + x * 0.52, 82], [188 + x, 130], [160 + x, 130]]), 'H');
      c.fill(poly([[172, 82], [360, 82], [360, 144], [0, 144], [0, 132], [198, 132]]), 'h').rect(0, 130, 200, 2, '8').line(172, 82, 197, 130, '8', 2);
      c.line(180, 130, 186, 123, '8').line(186, 123, 192, 121, '8');
      // the house
      c.rect(246, 122, 114, 3, 'g');
      edged(c, (t) => t.rect(312, 14, 14, 30, 'c').rect(310, 12, 18, 4, 'x'));
      edged(c, (t) => t.fill(poly([[250, 124], [250, 58], [299, 22], [348, 58], [348, 124]]), 'c'));
      for (let i = 0; i < 26; i++) { const x = 252 + scatter(i, 3, 12) * 8; const y = 50 + (i % 12) * 6; if (c.at(x, y) === 'c' && c.at(x + 7, y) === 'c') c.rect(x, y, 7, 2, i % 4 ? 'd' : 'x'); }
      edged(c, (t) => t.fill(poly([[299, 14], [360, 58], [360, 66], [299, 24], [240, 66], [240, 58]]), '3').fill(poly([[299, 14], [360, 58], [360, 60], [299, 17], [240, 60], [240, 58]]), '5'));
      // the kitchen window, wide open
      edged(c, (t) => t.rect(258, 72, 42, 32, '7').rect(261, 75, 36, 27, 'a').rect(255, 102, 48, 4, '6').fill(poly([[300, 72], [310, 69], [310, 108], [300, 104]]), '7').fill(poly([[302, 75], [308, 73], [308, 103], [302, 101]]), '5'));
      c.fill(join(oval(281, 85, 6.5, 6.5), oval(287, 78, 3.5, 3.5), box(279, 90, 4, 4), poly([[274, 94], [288, 94], [292, 102], [270, 102]])), '0').rect(283, 79, 2, 3, 'r');
      f.fill(join(capsule(275, 97, 3, 262, 98, 2.8), capsule(262, 98, 2.8, 250, 90, 2.5)), '0');
      edged(f, (t) => t.line(249, 88, 243, 74, '7', 2).fill(oval(242, 71, 5, 4.5), '7').fill(oval(242, 70, 3, 2), '5'));
      // the door and what waits before it
      edged(c, (t) => t.rect(318, 76, 22, 48, 'G').rect(318, 76, 22, 1, 'H').rect(322, 80, 14, 14, '5').rect(328, 80, 2, 14, 'G').rect(322, 98, 9, 20, 'h').rect(334, 101, 3, 3, 'y'));
      c.fill(oval(321, 6, 5, 3), '5').fill(oval(329, 1, 7, 3), '5').rect(314, 123, 30, 4, '6').rect(314, 127, 30, 1, '0');
      // the flag at the corner holds one end of the line
      edged(c, (t) => t.rect(196, 68, 3, 62, 'y').rect(181, 69, 15, 5, 'P').rect(185, 74, 11, 4, 'P'));
      for (let x = 198; x < 250; x++) c.px(x, Math.round(68 - (x - 198) * 0.16 + 5 * Math.sin(((x - 198) / 52) * Math.PI)), '8');
      edged(c, (t) => t.rect(212, 71, 12, 28, 'P').rect(212, 75, 12, 3, 'S').rect(212, 81, 12, 3, 'S').fill(join(oval(225, 101, 10, 7), box(212, 94, 12, 14)), 'P').rect(212, 106, 2, 2, '').rect(212, 101, 4, 5, 'S'));
      c.rect(213, 66, 2, 6, 'b').rect(221, 66, 2, 6, 'b');
      f.art(93, 103, BALL);
    }),
    people: [{ who: 'star', shirt: 'own', x: 100, footY: 126, action: 'sprint', frame: 1, view: 0, faceMood: 'joy' }],
  },
  // high over the ground at first light: the nest on the floodlight, and the first of the brood on its rim
  floodlight_nest: {
    label: '조명탑 둥지에서 날아오르려는 유스 출신 선수',
    art: photoArt((c, f) => {
      bands(c, 0, [['2', 22], ['3', 46], ['4', 76]]);
      // clouds with the sun under them
      for (const [x, y, w] of [[236, 26, 74], [18, 34, 58], [300, 60, 60], [-20, 84, 66], [232, 92, 50]] as const)
        c.rect(x, y, w, 5, '5').rect(x + 10, y - 4, w - 26, 4, '5').rect(x + 4, y + 5, w - 10, 2, 'x').rect(x + 16, y + 7, w - 40, 1, 'v');
      // the ground, very far below
      c.rect(0, 118, 360, 26, 'v').rect(0, 121, 360, 23, '3').rect(0, 119, 360, 1, 'x');
      for (let i = 0; i < 40; i++) c.rect(i * 9 + scatter(i, 3, 5), 123 + scatter(i, 5, 18), 6, 4, i % 5 ? '2' : '4');
      edged(c, (t) => {
        t.fill(oval(292, 128, 52, 17), 'p').fill(oval(292, 124, 52, 17), '6').fill(oval(292, 124, 50, 15), '5').fill(oval(292, 124, 41, 11), 'P').fill(oval(292, 124, 33, 8), 'p');
        t.fill(poly([[272, 118], [312, 118], [318, 130], [266, 130]]), 'H').rect(272, 118, 40, 1, '7').rect(266, 129, 52, 1, '7').rect(292, 118, 1, 12, '7');
      });
      for (const [x, y] of [[246, 108], [336, 108]] as const) c.rect(x, y, 1, 12, '0').rect(x - 3, y - 3, 7, 4, '0').rect(x - 2, y - 2, 5, 1, '7');
      // the lamps still burn
      c.rect(118, 128, 6, 16, '0').rect(162, 128, 6, 16, '0').line(120, 143, 166, 132, '0', 2).line(120, 132, 166, 143, '0', 2);
      edged(c, (t) => {
        t.rect(68, 88, 150, 46, '2').rect(68, 88, 150, 2, '4').rect(68, 111, 150, 1, '1');
        for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) t.fill(oval(81 + i * 20.6, 100 + j * 23, 9, 9), '0').fill(oval(81 + i * 20.6, 100 + j * 23, 8, 8), 'y').fill(oval(81 + i * 20.6, 100 + j * 23, 4.6, 4.6), 'a');
      });
      // the bowl of the nest behind the eggs
      c.fill(oval(142, 63, 76, 11), '0').fill(oval(142, 63, 74, 9), 'd');
      const egg = (t: PixelCanvas, x: number, ink: string, shade: string) => t.fill(join(oval(x, 57, 10, 12), oval(x, 52, 7, 10)), shade).fill(join(oval(x - 1, 57, 9, 11), oval(x - 1, 52, 6, 9)), ink);
      edged(c, (t) => { egg(t, 100, '7', '6'); for (const [x, y] of [[96, 50], [102, 54], [97, 58]] as const) t.rect(x, y, 2, 2, '5'); });
      edged(c, (t) => { egg(t, 150, '7', '6'); for (const [x, y] of [[147, 48], [152, 53], [146, 57]] as const) t.rect(x, y, 2, 2, '5'); });
      edged(c, (t) => { egg(t, 125, '8', '7'); t.fill(oval(124.5, 54, 4, 4), '0').rect(118, 48, 2, 3, '0').rect(129, 48, 2, 3, '0').rect(123, 44, 3, 2, '0').rect(117, 60, 2, 3, '0').rect(131, 60, 2, 3, '0'); });
      edged(f, (t) => {
        const bowl = poly([[62, 60], [72, 66], [104, 69], [144, 70], [184, 69], [212, 66], [224, 60], [222, 74], [212, 85], [194, 93], [168, 97], [118, 97], [92, 94], [74, 86], [64, 75]]);
        t.fill(bowl, 'e');
        // twigs, laid this way and that
        for (let i = 0; i < 90; i++) {
          const x = 62 + scatter(i, 6, 150);
          const y = 64 + scatter(i, 2, 32);
          const w = 9 + scatter(i, 9, 10);
          const dip = scatter(i, 15, 7) - 3;
          if (bowl.has(x, y) && bowl.has(x + w, y + dip)) t.line(x, y, x + w, y + dip, 'fdbfd'[scatter(i, 12, 5)], i % 3 ? 1 : 2);
        }
        for (const [ax, ay, bx, by] of [[50, 54, 76, 68], [54, 72, 80, 74], [204, 72, 236, 56], [208, 80, 232, 76], [80, 86, 66, 98], [196, 90, 212, 102], [112, 94, 96, 104], [166, 94, 184, 103], [60, 62, 50, 64]] as const) t.line(ax, ay, bx, by, 'f', 2);
      });
      // a bootlace went into it, and a rag of an old goal net
      curve([[92, 70], [94, 82], [103, 86], [109, 78], [103, 74], [106, 88], [111, 104]]).forEach(([x, y], i, all) => i && f.line(Math.round(all[i - 1][0]), Math.round(all[i - 1][1]), Math.round(x), Math.round(y), '8', 2));
      f.rect(111, 104, 2, 4, 'y');
      mesh(f, [[178, 76], [206, 74], [202, 98], [186, 104]], 5, '7', 2);
    }),
    people: [{ who: 'star', shirt: 'own', x: 188, footY: 67, action: 'celebrate_airplane', frame: 2, view: 1, faceMood: 'joy', shadow: false }],
  },

  // his roots go deep under this pitch
  roots_below: {
    label: '발밑으로 금빛 뿌리를 깊이 내린 선수',
    art: photoArt((c, f) => {
      bands(c, 0, [['1', 32], ['2', 32]]);
      // the ground at night, small and thin behind him
      c.fill(poly([[196, 62], [196, 48], [214, 40], [316, 40], [334, 48], [334, 62]]), '1').rect(214, 40, 102, 1, '4');
      for (const x of [204, 325]) c.rect(x, 24, 2, 38, '3').rect(x - 5, 20, 12, 5, '3').rect(x - 4, 21, 10, 2, '6');
      for (let i = 0; i < 26; i++) c.rect(scatter(i, 3, 350), scatter(i, 5, 34), 1, 1, '6');
      c.rect(0, 62, 360, 5, 'H').rect(0, 66, 360, 3, 'h');
      for (let x = 0; x < 360; x += 5) c.rect(x, 61, 2, 1, 'H');
      c.rect(0, 69, 360, 75, 'e');
      c.fill(poly([[0, 122], [90, 116], [200, 124], [360, 114], [360, 144], [0, 144]]), 'd');
      for (const [x, y, w, h] of [[26, 82, 10, 6], [96, 128, 14, 8], [214, 118, 13, 8], [176, 84, 6, 4], [344, 84, 9, 6], [246, 74, 6, 4]] as const) c.fill(oval(x, y, w, h), '3').fill(oval(x - 2, y - 2, w * 0.6, h * 0.45), '4');
      // the mole's room: half a leather ball for a bed, his lamp on a root
      c.fill(oval(300, 119, 45, 24), '0').fill(oval(300, 119, 43, 22), 'e').fill(oval(318, 120, 25, 19), 'f');
      const roots: readonly (readonly [number, Spots])[] = [
        [5.5, [[140, 70], [132, 79], [104, 86], [70, 86], [34, 98], [-8, 96]]],
        [5, [[146, 70], [150, 84], [140, 102], [150, 124], [144, 150]]],
        [5.5, [[152, 70], [168, 80], [208, 82], [250, 92], [304, 94], [368, 88]]],
        [3, [[70, 86], [50, 104], [48, 122]]],
        [3, [[104, 86], [96, 104], [112, 122], [104, 150]]],
        [3, [[208, 82], [226, 98], [218, 116], [238, 134], [236, 150]]],
        [2.4, [[150, 84], [176, 101], [178, 122], [194, 150]]],
        [2, [[34, 98], [14, 112], [18, 128], [6, 146]]],
        [2, [[250, 92], [284, 78], [326, 80]]],
        [2, [[70, 86], [44, 78], [18, 80]]],
        [2, [[60, 131], [74, 134], [80, 150]]],
      ];
      const run = (grow: number, ink: string, from = 0) => {
        for (const [r, points] of roots) {
          const line = curve(points);
          const at = (k: number) => Math.max(0.9, r * (1 - (0.85 * k) / line.length));
          for (let i = 1; i < line.length; i++) if (at(i) > from) c.fill(capsule(...line[i - 1], at(i - 1) + grow, ...line[i], at(i) + grow), ink);
        }
      };
      run(1.3, '0');
      run(0, 'b');
      run(-1.1, 'y', 1.9);
      run(-2.6, 'a', 3.8);
      c.art(38, 116, OLD_BOOT);
      c.rect(328, 92, 1, 12, '0').rect(324, 104, 9, 2, '0').rect(323, 106, 11, 10, '0').rect(325, 107, 7, 8, 'a').rect(328, 107, 1, 8, 'y').rect(325, 116, 7, 1, 'b');
      edged(c, (t) => {
        t.fill(oval(307, 122, 19, 12), '4').fill(oval(289, 119, 11, 8), '4').fill(box(290, 112, 12, 10), '4').fill(poly([[282, 113], [271, 119], [282, 126]]), '4').rect(298, 110, 18, 1, '5').rect(284, 111, 8, 1, '5');
        t.fill(oval(271, 119, 2.6, 2.6), 'x').rect(282, 118, 4, 1, '0').rect(281, 117, 1, 1, '0').rect(286, 117, 1, 1, '0');
      });
      edged(c, (t) => {
        t.fill(oval(302, 125, 24, 18), '7');
        for (let y = 104; y < 125; y++) t.rect(270, y, 64, 1, '');
        t.fill(oval(303, 135, 6, 5), '0').rect(278, 125, 48, 1, '8').line(281, 131, 297, 134, '5').line(309, 134, 323, 131, '5').rect(303, 140, 1, 4, '5');
        t.fill(oval(289, 126, 6, 3), 'x').rect(284, 128, 1, 2, '8').rect(287, 129, 1, 2, '8').rect(290, 129, 1, 2, '8').rect(293, 128, 1, 2, '8');
      });
      c.rect(0, 62, 360, 4, 'H').rect(0, 66, 360, 2, 'h');
      f.art(155, 56, BALL);
    }),
    people: [{ who: 'star', shirt: 'own', x: 146, footY: 64, action: 'idle', frame: 1, view: 1, faceMood: 'joy', shadow: false }],
  },

  // an hour before kick-off: one row is full already, and everybody in it is family
  family_row: {
    label: '빈 관중석 한 줄을 가득 채운 가족에게 인사하는 선수',
    art: photoArt((c) => {
      c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 9, '1').rect(0, 9, 360, 2, '2');
      for (let x = 20; x < 360; x += 64) c.rect(x, 0, 3, 14, '2');
      // empty seats, row after row
      const seats = (y: number, w: number, h: number, gap: number, off: number) => {
        c.rect(0, y + h, 360, 3, '2');
        for (let x = off; x < 360; x += w + gap) if ((x + w < 84 || x > 98) && (x + w < 262 || x > 276)) c.rect(x, y, w, h, 'p').rect(x, y, w, y > 40 ? 2 : 1, 'P');
      };
      seats(16, 9, 6, 3, -4);
      seats(27, 10, 7, 3, -8);
      c.rect(0, 38, 360, 46, '5').rect(0, 38, 360, 1, '6');
      edged(c, (t) => {
        kin(t, 14, 48, 'right');
        t.rect(8, 47, 12, 3, '0').rect(10, 44, 8, 4, '0');
        kin(t, 36, 53);
        t.rect(33, 48, 6, 6, '0').rect(29, 63, 14, 4, 'P').rect(37, 67, 4, 8, 'P').rect(37, 71, 4, 2, 'S');
        kin(t, 58, 59, 'both');
        // the postman
        kin(t, 82, 47, 'left');
        t.rect(77, 45, 10, 4, '0').rect(75, 49, 6, 1, '0').rect(77, 48, 10, 1, 'y').rect(64, 38, 12, 8, '8').rect(66, 40, 5, 1, '6').rect(72, 40, 2, 2, 'r');
        for (let i = 0; i < 12; i++) t.rect(76 + i, 61 + i, 3, 1, 'b');
        // the teacher and his pointer
        kin(t, 108, 50, 'right');
        t.line(119, 50, 136, 30, 'b', 2).rect(100, 66, 15, 11, 'b').rect(101, 67, 13, 9, 'G').rect(103, 70, 3, 1, '8').rect(108, 72, 3, 1, '8').rect(106, 71, 2, 1, '8');
        kin(t, 134, 57);
        kin(t, 156, 49, 'left');
        t.rect(151, 47, 10, 3, '0').rect(149, 50, 4, 1, '0');
        // grandmother, with the cake
        kin(t, 186, 53, 'both');
        t.rect(182, 52, 8, 4, '6').rect(183, 48, 6, 5, '6').rect(182, 65, 8, 3, 'S');
        t.rect(174, 47, 24, 2, '8').rect(177, 38, 18, 9, 'x').rect(177, 38, 18, 3, '8').rect(180, 41, 2, 2, '8').rect(186, 41, 2, 3, '8').rect(191, 41, 2, 1, '8');
        for (const x of [180, 186, 192]) t.rect(x, 34, 1, 4, '7').rect(x, 32, 1, 2, 'a');
        // father in his cap, with the smallest one on his shoulders
        kin(t, 218, 61);
        t.rect(213, 60, 10, 4, 'H').rect(214, 59, 8, 1, 'H').rect(209, 63, 14, 1, 'G');
        t.rect(215, 41, 6, 6, '0').rect(216, 40, 4, 8, '0').rect(214, 49, 8, 9, 'P').rect(214, 53, 8, 1, 'S').rect(210, 49, 4, 2, '0').rect(222, 49, 4, 2, '0').rect(209, 42, 2, 9, '0').rect(225, 42, 2, 9, '0');
        t.rect(211, 73, 3, 6, 'P').rect(222, 73, 3, 6, 'P').rect(210, 79, 4, 2, '8').rect(222, 79, 4, 2, '8');
        // the aunt in her good hat
        kin(t, 246, 52);
        t.rect(236, 53, 20, 2, 'v').rect(240, 48, 12, 5, 'v').rect(249, 48, 3, 3, 'y');
        kin(t, 268, 60, 'right');
        // the uncle takes a picture
        kin(t, 292, 48);
        t.rect(284, 51, 15, 9, '6').rect(284, 51, 15, 2, '7').rect(286, 49, 4, 2, '7').fill(oval(292.5, 56, 3.5, 3.5), '0').rect(291, 54, 2, 2, '7').rect(281, 54, 3, 5, '0').rect(299, 54, 3, 5, '0').rect(281, 57, 3, 7, '0').rect(300, 57, 3, 7, '0');
        kin(t, 318, 54, 'both');
        t.rect(306, 47, 25, 5, 'P').rect(311, 47, 4, 5, 'S').rect(321, 47, 4, 5, 'S');
        kin(t, 343, 50, 'left');
        t.rect(338, 48, 10, 5, 'r').rect(341, 45, 4, 3, '8');
      });
      seats(82, 14, 9, 3, -6);
      c.rect(0, 94, 360, 10, '1').rect(0, 94, 360, 1, '4').rect(0, 103, 360, 1, '0');
      for (let x = 20; x < 360; x += 62) c.rect(x, 97, 34, 4, 'P').rect(x + 6, 98, 22, 1, 'S');
      c.rect(0, 104, 360, 40, 'h');
      for (let x = 0; x < 360; x += 60) c.fill(poly([[x, 104], [x + 30, 104], [x + 26 + (x - 150) * 0.14, 144], [x - 6 + (x - 150) * 0.14, 144]]), 'G');
      c.rect(0, 120, 360, 2, '7');
      c.fill(poly([[134, 140], [148, 138], [196, 124], [178, 124]]), 'g');
    }, [['hero-pixel-twinkle', (c) => { c.rect(299, 47, 3, 3, '8').px(297, 45, 'a').px(303, 45, 'a').px(303, 51, 'a').px(297, 51, 'a'); }]]),
    people: [{ who: 'star', shirt: 'own', x: 134, footY: 139, action: 'story_high_five', frame: 2, view: 4, shadow: false }],
  },

  // the toymaker's row of dolls, and the one he did not carve
  nesting_dolls: {
    label: '나무 인형 줄 끝에서 나온 진짜 선수',
    art: { ...photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '2');
      for (let x = 24; x < 360; x += 48) c.rect(x, 0, 1, 108, '1');
      // his tools on the wall
      c.rect(20, 34, 96, 4, 'e').rect(20, 34, 96, 1, 'f');
      for (const [x, l, w] of [[28, 13, 3], [42, 17, 4], [56, 11, 2], [70, 15, 5], [84, 12, 3], [100, 16, 4]] as const) c.rect(x, 20, 4, 14, 'f').rect(x, 20, 1, 14, 'b').rect(x + 2 - (w >> 1), 38, w, l, '5');
      // one lamp
      c.tint(poly([[196, 24], [232, 24], [330, 108], [96, 108]]), { 2: '3', 1: '2' });
      c.rect(213, 0, 2, 12, '0').fill(poly([[206, 12], [222, 12], [238, 26], [190, 26]]), '0').fill(poly([[208, 13], [212, 13], [202, 25], [194, 25]]), '3').rect(194, 26, 40, 2, 'a');
      // the bench
      c.rect(0, 108, 360, 36, 'e').rect(0, 108, 360, 5, 'f').rect(0, 108, 360, 1, 'b').rect(0, 113, 360, 2, 'd');
      c.tint(box(92, 108, 242, 4), { f: 'b' });
      c.rect(26, 122, 74, 22, 'd').frame(26, 122, 74, 23, 'f').rect(58, 129, 10, 3, 'b').rect(130, 128, 90, 1, 'd').rect(250, 134, 80, 1, 'd').rect(180, 138, 40, 1, 'd');
      doll(c, 34, 109, 11, 13);
      c.art(43, 105, BALL_SMALL);
      doll(c, 64, 109, 16, 23);
      doll(c, 98, 109, 22, 34);
      doll(c, 138, 109, 28, 45);
      doll(c, 184, 109, 36, 57);
      // the open one: rim and hollow behind him, its lower half before him
      c.fill(oval(246, 82, 26, 6), '0').fill(oval(246, 82, 24, 4), 'd');
      edged(f, (t) => {
        t.fill(join(oval(246, 84, 25, 23), box(228, 98, 36, 11)), 'P').tint(oval(272, 88, 14, 26), { P: 'p' }).rect(228, 104, 36, 5, '3');
        for (let y = 56; y < 82; y++) t.rect(200, y, 90, 1, '');
        for (let y = 109; y < 120; y++) t.rect(200, y, 90, 1, '');
        t.fill(oval(246, 81, 24, 4), '').art(242, 92, BALL);
        for (let x = 221; x < 271; x++) for (let y = 82; y < 90; y++) if (t.at(x, y) && !t.at(x, y - 1)) t.rect(x, y, 1, 2, 'w');
      });
      // its upper half, put aside: nobody in there
      edged(c, (t) => {
        const lid = join(oval(316, 85, 18, 23), oval(328, 88, 18, 19));
        t.fill(lid, 'P').tint(oval(338, 88, 14, 26), { P: 'p' }).tint(box(300, 101, 50, 10), { P: 'p' }).rect(300, 109, 60, 4, '');
        t.fill(oval(309, 85, 15, 23), 'w').fill(oval(308.5, 85, 12, 20), 'd').fill(oval(305, 85, 8, 17), '0');
      });
      // shavings
      for (const [x, y] of [[80, 106], [117, 106], [158, 106], [212, 106], [280, 106], [16, 106]] as const) c.rect(x, y + 1, 5, 2, 'y').rect(x + 4, y - 1, 3, 2, 'b').px(x + 1, y, 'b');
    }), palette: { ...HOUSE, w: '#c08a52' } },
    people: [
      { who: 'star', shirt: 'own', x: 246, footY: 107, action: 'corner_arm_raise_signal', frame: 5, view: 1, faceMood: 'joy', shadow: false },
    ],
  },

  // the way from the small pitch to the big ground: everybody holds hands with a ball, and one is not on the list
  duckling_crossing: {
    label: '꼬마 선수들을 이끌고 경기장으로 길을 건너는 선수',
    art: photoArt((c) => {
      bands(c, 0, [['4', 62], ['5', 26]]);
      for (const [x, y, w] of [[92, 14, 46], [216, 10, 30]] as const) c.rect(x, y, w, 4, '6').rect(x + 8, y - 3, w - 20, 3, '6');
      // the academy on the left
      for (let i = 0; i < 6; i++) c.fill(oval(i * 20, 64, 15, 13 + scatter(i, 4, 5)), 'h');
      c.rect(0, 68, 112, 18, 'G').rect(14, 50, 50, 2, '8').rect(14, 50, 2, 24, '8').rect(62, 50, 2, 24, '8');
      mesh(c, [[16, 52], [62, 52], [62, 74], [16, 74]], 6, '6');
      c.rect(0, 78, 116, 2, '7');
      for (let x = 4; x < 116; x += 14) c.rect(x, 74, 2, 14, '7');
      // the big ground on the right
      c.fill(poly([[250, 88], [250, 34], [276, 18], [360, 10], [360, 88]]), '2').fill(poly([[244, 34], [276, 14], [360, 5], [360, 12], [276, 21], [250, 37]]), '6');
      for (let i = 0; i < 6; i++) c.rect(262 + i * 18, 32 - i, 10, 40 + i, '3');
      c.rect(298, 26, 22, 44, 'P').rect(306, 26, 6, 44, 'S').rect(250, 72, 110, 3, '4').rect(266, 78, 16, 10, '0').rect(336, 78, 16, 10, '0');
      // pavements, road, stripes
      c.rect(0, 88, 360, 56, '2').rect(0, 87, 360, 1, '5');
      c.fill(poly([[0, 88], [112, 88], [40, 144], [0, 144]]), '3').fill(poly([[252, 88], [360, 88], [360, 144], [318, 144]]), '3');
      c.line(112, 88, 40, 143, '6', 1).line(252, 88, 318, 143, '6', 1);
      for (let i = 0; i < 7; i++) {
        const at = (x: number, y: number) => 182 + (x - 182) * (0.62 + (y - 88) * 0.011);
        const x = 78 + i * 31;
        c.fill(poly([[at(x, 106), 106], [at(x + 17, 106), 106], [at(x + 17, 132), 132], [at(x, 132), 132]]), '6');
      }
      // the team coach has to wait
      c.rect(136, 94, 92, 6, '1');
      edged(c, (t) => {
        t.rect(136, 24, 92, 70, 'P').rect(136, 24, 92, 48, 'p').rect(138, 22, 88, 3, 'p').rect(140, 28, 84, 36, '1').fill(poly([[150, 64], [176, 28], [194, 28], [168, 64]]), '2').rect(162, 23, 40, 5, '0').rect(166, 25, 32, 2, 'y');
        t.rect(136, 72, 92, 3, 'S').rect(136, 86, 92, 8, '2').rect(142, 78, 14, 6, 'a').rect(208, 78, 14, 6, 'a').rect(166, 79, 32, 5, 'p').rect(142, 94, 14, 5, '0').rect(208, 94, 14, 5, '0').rect(128, 34, 6, 16, '0').rect(230, 34, 6, 16, '0');
        t.rect(181, 28, 2, 36, '0');
      });
      // the driver, elbows on the wheel
      c.rect(196, 44, 10, 10, '0').rect(195, 46, 12, 7, '0').rect(190, 55, 22, 9, '0').rect(196, 43, 10, 1, '4').rect(188, 60, 26, 2, '3');
      // the man with the paddle
      edged(c, (t) => {
        t.rect(108, 58, 9, 10, '0').rect(106, 58, 13, 2, '0').rect(108, 55, 9, 3, '0').rect(105, 70, 15, 20, 'y').rect(105, 76, 15, 2, '8').rect(106, 90, 5, 14, '0').rect(114, 90, 5, 14, '0').rect(101, 71, 4, 14, '0').rect(119, 71, 4, 6, '0').rect(121, 64, 4, 10, '0');
        t.rect(123, 34, 2, 40, 'b').fill(oval(124, 30, 10, 10), 'r').rect(117, 28, 14, 4, '8');
      }, '1');
      c.rect(105, 105, 16, 2, '1');
      const LINE: readonly (readonly [number, string, string])[] = [[262, '0', 'G'], [240, 'b', '4'], [218, 'd', 'r'], [196, 'f', 'u'], [174, '0', 'b'], [152, 'e', 'G']];
      LINE.forEach(([x, hair, pack], i) => {
        c.rect(x - 1, 126, 12, 2, '1');
        c.art(x, 110 - (i % 2), KID, { inks: { h: hair, k: pack } }).art(x, 123 - (i % 2), KID_LEGS[i % 2]);
      });
      c.rect(126, 126, 11, 2, '1');
      edged(c, (t) => { t.rect(132, 114, 5, 5, 'y').rect(137, 116, 2, 2, 'x').rect(127, 119, 9, 5, 'y').rect(126, 118, 2, 3, 'y').px(134, 115, '0').rect(129, 124, 1, 2, 'x').rect(133, 124, 1, 2, 'x').rect(129, 121, 4, 1, 'b'); });
    }),
    people: [{ who: 'star', shirt: 'own', x: 300, footY: 127, action: 'walk_scan', frame: 1, view: 0, faceMood: 'joy' }],
  },

  // the neighbour gives everything back that ever came over his fence, except for one
  returned_balls: {
    label: '담장을 넘어갔던 공들을 한 수레 돌려받는 선수',
    art: photoArt((c, f) => {
      bands(c, 0, [['4', 34], ['5', 10]]);
      for (const [x, y, r, ink] of [[58, 38, 17, 'f'], [78, 44, 12, 'f'], [4, 22, 20, 'c'], [26, 28, 18, 'c'], [2, 16, 16, 'x'], [22, 23, 14, 'x'], [38, 34, 12, 'x'], [286, 40, 16, 'f'], [302, 34, 14, 'f'], [322, 30, 20, 'c'], [350, 26, 22, 'c'], [318, 24, 15, 'x'], [342, 15, 17, 'x'], [357, 26, 14, 'x'], [334, 31, 13, 'x']] as const) c.fill(oval(x, y, r, r * 0.75), ink);
      for (const [x, y] of [[8, 14], [26, 24], [320, 20], [344, 12], [352, 24], [334, 30]] as const) c.rect(x, y, 5, 2, 'b');
      // a goal looks over the fence
      c.rect(118, 14, 104, 3, '8').rect(118, 14, 3, 40, '8').rect(219, 14, 3, 40, '8');
      mesh(c, [[121, 17], [219, 17], [219, 50], [121, 50]], 7, '6');
      c.rect(0, 42, 360, 50, 'c');
      for (let i = 0; i < 36; i++) c.rect(scatter(i, 3, 30) * 12 + (i % 2) * 6, 48 + (i % 9) * 5, 11, 3, i % 5 ? 'd' : 'v');
      c.rect(0, 38, 360, 4, '4').rect(0, 38, 360, 1, '6').rect(0, 42, 360, 2, 'd');
      // grass path and beds
      c.rect(0, 90, 360, 54, 'h').rect(0, 90, 360, 2, 'g').rect(0, 94, 360, 12, 'e').rect(0, 104, 360, 2, 'd').rect(0, 134, 360, 10, 'e');
      const cabbage = (x: number, y: number, r: number) => { c.fill(oval(x, y + 1, r + 1, r * 0.75 + 1), 'g').fill(oval(x, y, r, r * 0.75), 'G').fill(oval(x, y - 1, r * 0.66, r * 0.5), 'H').rect(x, y - (r >> 1) + 1, 1, r - 4, 'G').line(x, y + 1, x - (r >> 1) + 1, y - 2, 'G').line(x, y + 1, x + (r >> 1) - 1, y - 2, 'G').rect(x - (r >> 2), y - (r >> 1) - 1, r >> 1, 1, '6'); };
      for (let i = 0; i < 13; i++) cabbage(12 + i * 28, 97, 9);
      for (let i = 0; i < 9; i++) cabbage(4 + i * 46, 142, 13);
      // the wheelbarrow and what it carries
      c.rect(136, 129, 86, 2, '0');
      edged(c, (t) => { for (const [n, y, x0] of [[6, 92, 152], [5, 85, 156], [4, 78, 160], [2, 71, 168]] as const) for (let i = 0; i < n; i++) t.art(x0 + i * 9, y, BALL); });
      edged(c, (t) => {
        t.fill(poly([[144, 98], [216, 98], [205, 116], [154, 116]]), '4').rect(144, 98, 72, 2, '7').rect(152, 113, 54, 2, '3');
        t.line(148, 104, 116, 98, 'b', 3).rect(158, 116, 3, 13, '6').rect(166, 116, 3, 13, '6').rect(200, 114, 14, 3, '6').fill(oval(214, 121, 9, 9), '3').fill(oval(214, 121, 5, 5), '6');
      });
      // the neighbour
      edged(c, (t) => {
        t.rect(94, 78, 12, 12, '0').rect(98, 90, 5, 3, '0').rect(90, 92, 18, 22, '0').rect(91, 113, 7, 16, '0').rect(101, 113, 7, 16, '0').rect(89, 128, 10, 3, '0').rect(101, 128, 10, 3, '0').fill(capsule(104, 95, 3, 118, 99, 2.5), '0');
        t.rect(86, 77, 29, 3, 'y').rect(92, 70, 16, 7, 'y').rect(92, 75, 16, 2, 'r').rect(92, 104, 15, 10, 'G').rect(94, 92, 2, 12, 'G').rect(103, 92, 2, 12, 'G');
      }, '1');
      // the flat one stays: somebody lives in it
      edged(f, (t) => {
        t.fill(oval(314, 126, 20, 13), '7').rect(290, 132, 50, 8, '').rect(300, 131, 28, 1, '6').rect(304, 114, 8, 2, '8');
        t.fill(oval(327, 121, 4, 4), '0').rect(312, 114, 7, 3, '0').rect(295, 122, 5, 5, '0');
      });
      edged(f, (t) => {
        t.fill(oval(309, 126, 9, 7), '0');
        t.fill(oval(307, 127, 7, 5), 'f').rect(302, 132, 14, 3, '').fill(poly([[304, 124], [294, 130], [304, 132]]), 'b').rect(293, 129, 2, 2, '0').rect(301, 126, 1, 2, '0');
        for (const [x, y] of [[304, 120], [307, 119], [310, 120], [313, 122], [306, 123], [309, 124], [312, 126]] as const) t.rect(x, y, 1, 2, 'x').px(x + 1, y + 2, 'd');
      });
      for (let i = 0; i < 22; i++) f.rect(scatter(i, 31, 350), scatter(i, 37, 134), 3, 2, 'xbxy'[i % 4]);
    }),
    people: [{ who: 'star', shirt: 'own', x: 256, footY: 130, action: 'react_hands_on_head', frame: 2, view: 1, flip: true, faceMood: 'joy' }],
  },

  // the first shirt of the first team: still too long, but the mirror knows better
  tailor_stool: {
    label: '아직 긴 1군 유니폼을 줄여 입는 유스 출신 선수',
    // the shirt on the stool is an outfield shirt, a goalkeeper would see another one in the mirror
    when: (story) => !story.keeper,
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, 'e').rect(0, 0, 360, 6, 'd');
      // bolts of cloth
      c.rect(84, 8, 144, 58, 'd');
      for (let j = 0; j < 2; j++) {
        c.rect(80, 34 + j * 29, 152, 4, 'f').rect(80, 34 + j * 29, 152, 1, 'b');
        for (let i = 0; i < 8; i++) {
          const ink = 'P4SGpb6vPGbS2PS4'[j * 8 + i];
          const x = 94 + i * 18;
          c.fill(oval(x, 25 + j * 29, 9, 9), '0').fill(oval(x, 25 + j * 29, 8, 8), ink).fill(oval(x, 25 + j * 29, 3, 3), '0').fill(oval(x, 25 + j * 29, 2, 2), 'b');
          // a loose end over the edge of the shelf
          if ((i + j * 3) % 4 === 1) c.rect(x + 4, 25 + j * 29, 6, 20, '0').rect(x + 5, 25 + j * 29, 4, 19, ink);
        }
      }
      c.rect(0, 122, 360, 22, 'f').rect(0, 119, 360, 3, 'd');
      for (let y = 129; y < 144; y += 7) c.rect(0, y, 360, 1, 'e');
      // the green lamp on his table, and the pool it throws
      c.tint(oval(34, 78, 70, 46), { e: 'f' });
      edged(c, (t) => {
        t.rect(0, 100, 98, 5, 'b').rect(88, 105, 5, 30, 'e').rect(4, 105, 5, 30, 'e').rect(9, 108, 79, 3, 'e');
        t.rect(21, 74, 3, 23, 'b').rect(14, 97, 17, 3, 'b').fill(poly([[8, 60], [38, 60], [46, 74], [0, 74]]), 'H').rect(10, 62, 12, 2, '7').rect(3, 74, 41, 2, 'a');
      });
      // the sewing machine
      c.rect(48, 95, 40, 5, '0').rect(48, 94, 40, 1, 'b').rect(74, 78, 10, 17, '0').rect(50, 76, 36, 7, '0').rect(50, 83, 7, 6, '0').rect(53, 89, 1, 5, '7').fill(oval(88, 80, 4, 6), '0').fill(oval(88, 80, 2, 3), 'b').rect(54, 79, 18, 1, 'b').rect(62, 71, 5, 5, 'P').rect(63, 70, 3, 1, 'b');
      c.rect(42, 92, 16, 2, 'P').rect(38, 93, 5, 7, 'P').rect(36, 99, 4, 9, 'P').rect(36, 106, 4, 2, 'S');
      // the mirror
      edged(c, (t) => {
        t.fill(join(oval(286, 44, 34, 30), box(252, 44, 68, 80)), 'b').fill(join(oval(286, 44, 30, 26), box(256, 44, 60, 76)), '3');
        t.rect(244, 124, 84, 4, 'b').rect(246, 128, 8, 4, 'f').rect(318, 128, 8, 4, 'f');
      });
      c.tint(poly([[262, 144], [300, 10], [316, 10], [278, 144]]), { 3: '4' });
      // the stool, here and there
      edged(c, (t) => { t.rect(166, 107, 32, 4, 'b').rect(169, 111, 4, 21, 'f').rect(191, 111, 4, 21, 'f').rect(173, 121, 18, 2, 'f'); });
      c.rect(272, 112, 28, 3, 'b').rect(274, 115, 3, 5, 'f').rect(295, 115, 3, 5, 'f');
      // the shirt he will grow into
      edged(f, (t) => { t.fill(poly([[173, 80], [191, 80], [195, 84], [198, 105], [166, 105], [169, 84]]), 'B').rect(166, 103, 32, 2, 'L').rect(191, 82, 2, 21, 'A').rect(175, 88, 1, 14, 'A').rect(183, 92, 1, 10, 'A'); });
      f.rect(173, 79, 18, 1, '');
      edged(f, (t) => { t.fill(capsule(169, 84, 3.4, 162, 103, 3.8), 'B').rect(158, 104, 9, 2, 'L').rect(158, 106, 9, 3, ''); });
      edged(f, (t) => { t.fill(capsule(195, 84, 3.4, 202, 103, 3.8), 'A').rect(198, 104, 9, 2, 'L').rect(198, 106, 9, 3, ''); });
      // the tailor on one knee, pins in the hem
      f.fill(oval(225, 93, 7, 7.5), '0').rect(216, 93, 3, 3, '0').rect(222, 99, 7, 4, '0');
      f.fill(poly([[218, 101], [231, 101], [238, 112], [238, 124], [219, 124]]), '0').fill(capsule(222, 105, 3.2, 209, 107, 2), '0');
      f.fill(capsule(228, 121, 5, 216, 119, 4), '0').rect(212, 119, 6, 13, '0').rect(208, 129, 10, 3, '0').fill(capsule(233, 125, 5, 234, 128, 4), '0').rect(230, 127, 14, 5, '0');
      f.rect(228, 88, 4, 7, '6').rect(226, 86, 4, 2, '6');
      f.rect(221, 101, 2, 15, 'y').rect(229, 101, 2, 11, 'y').rect(221, 104, 2, 1, '0').rect(221, 108, 2, 1, '0').rect(221, 112, 2, 1, '0').rect(229, 104, 2, 1, '0').rect(229, 108, 2, 1, '0').rect(213, 103, 4, 3, 'r');
      f.rect(203, 107, 5, 1, '8');
      for (const x of [172, 180, 188]) f.rect(x, 105, 1, 3, '8').rect(x, 108, 1, 1, 'y');
    }),
    people: [
      { who: 'manager', x: 128, footY: 134, pose: 'arms_crossed_smug' },
      { who: 'star', shirt: 'own', x: 286, footY: 113, action: 'mate_thumbs_up', frame: 2, view: 1, flip: true, faceMood: 'joy', shadow: false, within: [256, 18, 60, 102] },
      { who: 'star', shirt: 'own', x: 182, footY: 108, action: 'idle', frame: 1, view: 1, faceMood: 'joy', shadow: false },
    ],
  },
} as const satisfies Record<string, ChroniclePicture>;
