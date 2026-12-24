import { box, oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, bands, heads, hostedArt, panes, photoArt } from '../photoKit';
import type { HostInks } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

/** a flat shape with a one dot edge around it, so that a black or a white club still stands out */
function cut(c: PixelCanvas, shape: Shape, ink: string, edge = '0'): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1)) c.px(x, y, edge);
  c.fill(shape, ink);
}

const ring = (cx: number, cy: number, r: number, thick: number): Shape => {
  const [out, hole] = [oval(cx, cy, r, r), oval(cx, cy, r - thick, r - thick)];
  return { ...out, has: (x, y) => out.has(x, y) && !hole.has(x, y) };
};

/** a shirt on a bust without a head, neck at (cx, y), 38 high */
function bust(c: PixelCanvas, cx: number, y: number, host: HostInks): void {
  c.rect(cx - 3, y - 5, 6, 6, '6').rect(cx - 3, y - 5, 6, 1, '7');
  cut(c, poly([[cx - 8, y], [cx + 8, y], [cx + 17, y + 7], [cx + 15, y + 16], [cx + 10, y + 13], [cx + 10, y + 36], [cx - 10, y + 36], [cx - 10, y + 13], [cx - 15, y + 16], [cx - 17, y + 7]]), host.main);
  c.tint(box(cx - 18, y + 12, 7, 6), { [host.main]: host.trim }).tint(box(cx + 11, y + 12, 7, 6), { [host.main]: host.trim });
  c.rect(cx + 6, y + 14, 4, 22, host.dark).rect(cx - 4, y, 8, 2, host.trim).rect(cx - 3, y + 2, 6, 1, host.trim).rect(cx - 7, y + 8, 3, 3, host.trim);
}

/** the back of a photographer's camera, held up over the heads */
function camera(c: PixelCanvas, x: number, y: number): void {
  c.rect(x, y, 16, 10, '0').rect(x + 2, y + 2, 7, 5, '5').rect(x + 11, y - 2, 4, 2, '8');
}

/** a flash gun going off */
const flash = (c: PixelCanvas, x: number, y: number) => void c.rect(x - 5, y, 11, 1, 'a').rect(x, y - 5, 1, 11, 'a').rect(x - 2, y - 2, 5, 5, '8');

/** arrivals: glass, a tail fin, one case */
const AIRPORT: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '2').rect(0, 0, 360, 16, '3');
    for (let x = 14; x < 360; x += 48) c.rect(x, 5, 30, 3, 'a');
    // the window wall at dusk
    c.rect(96, 24, 264, 70, 'u').rect(96, 52, 264, 20, 'v').rect(96, 66, 264, 8, 'x').rect(96, 74, 264, 20, '1');
    c.fill(poly([[280, 67], [294, 36], [308, 36], [306, 67]]), '7');
    c.tint(box(278, 36, 32, 18), { 7: '5' });
    c.fill(poly([[106, 73], [110, 69], [118, 66], [118, 78], [110, 77]]), '7').rect(118, 66, 174, 12, '7').fill(poly([[292, 66], [314, 66], [314, 69], [292, 78]]), '7').rect(114, 74, 178, 4, '6');
    c.rect(114, 69, 5, 2, '2');
    for (let x = 130; x < 280; x += 9) c.rect(x, 69, 3, 3, '2');
    for (let x = 96; x < 360; x += 44) c.rect(x, 24, 3, 70, '4');
    c.rect(96, 24, 264, 2, '5').rect(96, 92, 264, 3, '5');
    // the board
    c.rect(8, 24, 78, 44, '0').rect(10, 26, 74, 8, 'b');
    for (let i = 0; i < 4; i++) c.rect(12, 38 + i * 7, 26, 3, 'a').rect(42, 38 + i * 7, 18, 3, '6').rect(66, 38 + i * 7, 14, 3, i === 1 ? 'y' : '5');
    // floor with the light of the windows
    c.rect(0, 95, 360, 49, '3').rect(0, 95, 360, 2, '1');
    for (let x = 100; x < 360; x += 44) c.fill(poly([[x + 6, 97], [x + 38, 97], [x + 20, 144], [x - 22, 144]]), '4');
    // rope
    for (const x of [28, 74]) c.rect(x, 100, 3, 24, 'b').rect(x - 3, 123, 9, 2, 'b').rect(x - 1, 98, 5, 3, 'y');
    c.line(31, 104, 52, 110, 'r', 2).line(52, 110, 74, 104, 'r', 2);
    // his case
    f.rect(212, 106, 18, 24, '0').rect(213, 107, 16, 22, host.main).rect(217, 107, 2, 22, host.trim).rect(223, 107, 2, 22, host.trim).rect(217, 96, 1, 11, '6').rect(224, 96, 1, 11, '6').rect(217, 96, 8, 1, '6');
    heads(f, [[300, 112, 'one'], [334, 104]]);
    camera(f, 278, 94);
  }),
  people: [{ who: 'star', shirt: 'own', x: 188, footY: 130, action: 'call_for_ball', frame: 2, view: 1 }],
};

/** signing day high over the city; the window cleaner has stopped working to have a look */
const SIGNING_DESK: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['4', 46], ['5', 54]]);
    for (const [x, y, w] of [[104, 20, 40], [200, 12, 52], [286, 30, 44]] as const) c.rect(x, y, w, 4, '6').rect(x + 8, y - 3, w - 20, 3, '6');
    // far roofs, near roofs
    for (const [x, w, y] of [[0, 30, 62], [30, 22, 50], [52, 40, 66], [100, 20, 54], [120, 34, 68], [154, 16, 46], [170, 30, 62], [260, 24, 58], [284, 30, 48], [314, 46, 64]] as const) c.rect(x, y, w, 100 - y, '4');
    for (const [x, w, y] of [[0, 20, 78], [20, 34, 84], [84, 26, 74], [110, 30, 84], [140, 26, 78], [250, 30, 82], [280, 24, 72], [304, 56, 80]] as const) c.rect(x, y, w, 100 - y, '3');
    panes(c, 88, 78, 4, 4, 2, 2, 3, '5');
    panes(c, 284, 76, 4, 4, 2, 2, 3, '5');
    // his new ground out there
    c.fill(poly([[186, 100], [186, 82], [194, 74], [250, 74], [258, 82], [258, 100]]), '2').rect(188, 82, 68, 4, host.main).rect(194, 74, 56, 1, '7');
    for (const x of [190, 252]) c.rect(x, 62, 1, 18, '2').rect(x - 3, 60, 7, 3, '7');
    // the cleaner in his cradle, his squeegee and what it leaves on the glass
    for (const x of [16, 78]) c.rect(x, 0, 2, 76, '1');
    c.rect(56, 12, 20, 22, '5').rect(56, 34, 4, 8, '5').rect(66, 34, 3, 5, '5').rect(54, 10, 24, 3, '1').rect(64, 13, 3, 8, '1');
    c.fill(poly([[50, 48], [55, 52], [68, 24], [63, 20]]), '1');
    c.rect(35, 44, 20, 34, '1').rect(35, 50, 20, 3, 'b').rect(35, 58, 20, 3, 'b').rect(28, 47, 7, 22, '1');
    c.rect(39, 30, 13, 13, '1').rect(38, 28, 14, 6, 'y').rect(38, 33, 20, 2, 'b').rect(42, 43, 6, 2, '1');
    c.rect(12, 66, 74, 3, '0').rect(12, 78, 74, 7, '0').rect(12, 78, 74, 1, '5').rect(12, 66, 3, 14, '0').rect(83, 66, 3, 14, '0').rect(26, 85, 1, 4, '0').rect(21, 88, 11, 9, '0').rect(22, 89, 9, 7, '5').rect(22, 89, 9, 2, '7');
    // frame and sill
    for (const x of [0, 90, 176, 266, 354]) c.rect(x, 0, 6, 100, '2').rect(x, 0, 1, 100, '3');
    c.rect(0, 0, 360, 5, '2').rect(0, 100, 360, 4, '3').rect(0, 100, 360, 1, '6').rect(0, 104, 360, 40, '1').rect(0, 132, 360, 12, '2');
    // the shirt that waits for him
    c.rect(302, 86, 4, 24, '6');
    bust(c, 304, 52, host);
    // desk
    f.fill(poly([[86, 106], [360, 106], [360, 124], [70, 124]]), 'f').rect(86, 106, 274, 1, 'b').rect(70, 124, 290, 20, 'e').rect(70, 124, 290, 2, 'd');
    for (const x of [82, 172, 262]) f.frame(x, 130, 80, 20, 'd');
    // the contract, signed
    f.fill(poly([[118, 108], [196, 108], [200, 122], [112, 122]]), host.dark).fill(poly([[122, 109], [156, 109], [155, 120], [118, 120]]), '7').fill(poly([[158, 109], [191, 109], [194, 120], [157, 120]]), '8');
    for (const [x, y, w] of [[125, 111, 26], [124, 113, 22], [123, 115, 26], [161, 111, 26]] as const) f.rect(x, y, w, 1, '5');
    f.art(162, 113, ['...0......0.....', '..0.0..0.0.0..00', '.0..0.0.0...00..', '0....0..........']);
    f.line(202, 118, 216, 112, '0', 2).rect(214, 111, 3, 2, 'y');
  }),
  people: [{ who: 'star', shirt: 'own', x: 136, footY: 125, action: 'mate_thumbs_up', frame: 4, view: 3, faceMood: 'joy', shadow: false }],
};

/** the first morning in the new ground: he kisses the badge for the cameras, the man with the mower does not look up */
const SHIRT_REVEAL: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['4', 24], ['5', 46]]);
    c.rect(300, 40, 60, 3, '6').rect(312, 37, 30, 3, '6');
    c.rect(0, 66, 360, 78, 'H');
    // mown stripes run away to the right
    for (let i = -1; i < 7; i++) c.fill(poly([[250 + i * 18, 72], [259 + i * 18, 72], [i * 92 - 40, 144], [i * 92 - 90, 144]]), i % 2 ? 'H' : 'G');
    // the empty stand, big on the left, small on the right
    const at = (x: number, t: number) => Math.round((22 + x * 0.075) * (1 - t) + (90 - x * 0.05) * t);
    c.fill(poly([[0, 12], [360, 42], [360, at(360, 1)], [0, at(0, 1)]]), '2').fill(poly([[0, 12], [360, 42], [360, at(360, 0)], [0, at(0, 0)]]), '3');
    for (let j = 0; j < 9; j++) {
      if (j === 4) continue;
      let i = 0;
      for (let x = 2; x < 360; i++) {
        const w = Math.round(8 - x / 80);
        const y = at(x, 0.05 + j * 0.105);
        const h = Math.max(2, at(x, 0.05 + (j + 1) * 0.105) - y - 2);
        if (i % 13 !== 12) c.rect(x, y, w - 2, h, (i + j * 2) % 13 < 3 ? host.trim : j < 4 ? host.dark : host.main);
        x += w;
      }
    }
    for (let x = 0; x < 360; x++) c.rect(x, at(x, 0.47), 1, 4, '3').rect(x, at(x, 0.47), 1, 1, '6').rect(x, at(x, 1), 1, 2, '7');
    // roof
    const [top, eave] = [(x: number) => Math.max(-6, Math.round((x - 130) * 0.14)), (x: number) => Math.round(13 + x * 0.083)];
    c.fill(poly([[0, 0], [130, 1], [360, top(360) + 1], [360, eave(360)], [0, eave(0)]]), '1');
    for (let x = -10, i = 0; x < 360; i++) {
      const next = x + Math.round(26 - x / 30);
      c.line(x, i % 2 ? eave(x) : top(x), next, i % 2 ? top(next) : eave(next), '4', 2);
      x = next;
    }
    c.line(130, 0, 359, top(359), '5', 2).line(0, eave(0), 359, eave(359), '7', 2);
    // the groundsman
    c.rect(286, 92, 12, 6, 'r').rect(284, 96, 4, 4, '0').rect(295, 96, 4, 4, '0').rect(290, 89, 4, 3, '0').line(298, 92, 305, 87, '6').rect(305, 80, 5, 9, '3').rect(306, 75, 4, 4, 'x').rect(305, 73, 6, 2, 'y').rect(305, 89, 2, 8, '0').rect(308, 89, 2, 8, '0');
    c.fill(poly([[176, 116], [204, 116], [120, 126], [92, 124]]), 'g');
    heads(f, [[14, 110], [52, 118, 'one'], [92, 124], [236, 122], [276, 114, 'one'], [316, 122], [348, 112]]);
    camera(f, 30, 100);
    camera(f, 254, 96);
  }, [
    ['hero-pixel-twinkle', (m) => flash(m, 45, 98)],
    ['hero-pixel-twinkle-delayed', (m) => flash(m, 269, 94)],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 188, footY: 118, action: 'story_badge_kiss', frame: 5, view: 1, faceMood: 'joy', shadow: false }],
};

/** the medical: the light box shows a football where the heart is */
const MEDICAL_SCAN: NewsPhoto = {
  art: hostedArt((c, _f, host) => {
    c.rect(0, 0, 360, 144, '4').rect(0, 0, 360, 10, '2').rect(0, 10, 360, 1, '5');
    for (const x of [30, 150, 262]) c.rect(x, 3, 48, 4, '8');
    // tiled up to the shoulder
    c.rect(0, 62, 360, 46, '3').rect(0, 60, 360, 2, '5');
    for (let x = 20; x < 360; x += 40) c.rect(x, 62, 1, 46, '2');
    c.rect(0, 84, 360, 1, '2').rect(0, 108, 360, 36, '2').rect(0, 106, 360, 2, '1').rect(0, 126, 360, 1, '3');
    // light box
    c.rect(18, 24, 48, 58, '1').rect(20, 26, 44, 54, '2').rect(20, 26, 44, 2, '7');
    c.rect(41, 30, 3, 46, '6');
    for (let i = 0; i < 5; i++) c.fill(poly([[41, 33 + i * 7], [30 - Math.min(i, 3) * 2, 36 + i * 7], [28 - Math.min(i, 3) * 2, 41 + i * 7], [31 - Math.min(i, 3) * 2, 41 + i * 7], [33 - Math.min(i, 3) * 2, 38 + i * 7], [41, 36 + i * 7]]), '6').fill(poly([[44, 33 + i * 7], [55 + Math.min(i, 3) * 2, 36 + i * 7], [57 + Math.min(i, 3) * 2, 41 + i * 7], [54 + Math.min(i, 3) * 2, 41 + i * 7], [52 + Math.min(i, 3) * 2, 38 + i * 7], [44, 36 + i * 7]]), '6');
    c.art(44, 47, BALL);
    // heart monitor on its pole
    c.rect(92, 60, 3, 58, '5').rect(84, 117, 19, 3, '5').rect(84, 120, 19, 1, '1').rect(74, 34, 40, 28, '0').rect(76, 36, 36, 22, '1');
    c.line(77, 49, 84, 49, 'y').line(84, 49, 87, 42, 'y').line(87, 42, 91, 55, 'y').line(91, 55, 94, 49, 'y').line(94, 49, 111, 49, 'y').rect(105, 38, 4, 3, 'r');
    // the ring
    c.fill(oval(286, 124, 84, 6), '1');
    cut(c, poly([[250, 22], [332, 22], [346, 36], [346, 124], [230, 124], [230, 40]]), '5');
    cut(c, oval(274, 68, 54, 50), '6', '1');
    c.fill(ring(274, 68, 53, 3), '7').fill(oval(274, 68, 37, 35), '4').fill(oval(274, 68, 33, 31), '1').fill(oval(279, 69, 27, 26), '0').fill(ring(274, 68, 35, 1), 'y');
    c.rect(231, 112, 115, 12, '4').rect(231, 112, 115, 1, '6').rect(318, 28, 16, 5, host.main).rect(334, 60, 6, 3, 'y').rect(334, 66, 6, 3, '3');
    // the table comes out of it
    c.rect(192, 98, 34, 22, '4').rect(196, 98, 4, 22, '5').rect(186, 120, 46, 4, '1');
    c.rect(148, 88, 90, 4, '8').rect(148, 92, 90, 5, '6').rect(148, 97, 90, 1, '1');
    for (const [x, w, top, side] of [[238, 16, '6', '5'], [254, 18, '4', '3'], [272, 18, '2', '1']] as const) c.rect(x, 88, w, 4, top).rect(x, 92, w, 5, side);
    c.rect(154, 82, 20, 6, '7').rect(154, 82, 20, 1, '8').rect(216, 84, 34, 4, host.main).rect(216, 84, 34, 1, host.trim);
  }),
  people: [{ who: 'star', shirt: 'own', x: 132, footY: 128, action: 'mate_thumbs_up', frame: 2, view: 1, faceMood: 'joy' }],
};

/** a small jet at dusk; the man with the bats seems to wave back */
const JET_STEPS: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['1', 18], ['2', 22], ['u', 22], ['v', 12], ['x', 6]]);
    // hills, the tower
    c.fill(poly([[0, 80], [0, 70], [30, 66], [70, 72], [110, 70], [160, 80]]), '1');
    c.rect(24, 40, 6, 38, '0').rect(18, 32, 18, 9, '0').rect(20, 34, 14, 4, 'y').rect(26, 26, 1, 6, '0').rect(26, 24, 2, 2, 'r');
    c.rect(0, 80, 360, 64, '2').rect(0, 80, 360, 2, '1');
    // runway lights
    for (const i of [0, 1, 2, 5, 6]) c.rect(4 + i * 13, 84 + Math.round(i * 0.3), 2, 1, 'a').rect(-6 + i * 15, 90 + i, 3, 2, i % 3 === 2 ? 'r' : 'y');
    c.line(0, 134, 359, 134, '3');
    // jet
    c.fill(oval(250, 124, 130, 5), '1');
    c.fill(poly([[96, 74], [104, 60], [124, 46], [150, 38], [360, 38], [360, 96], [150, 96], [112, 90]]), '6').rect(150, 38, 210, 2, '7').line(124, 46, 149, 38, '7', 2);
    c.fill(poly([[97, 72], [360, 72], [360, 96], [150, 96], [112, 90]]), '4').rect(98, 70, 262, 2, '7');
    c.fill(poly([[108, 58], [124, 47], [138, 47], [134, 60]]), '1').line(123, 47, 122, 59, '5', 2);
    for (const x of [212, 240, 268, 296, 324]) c.fill(oval(x, 58, 7, 7), '3').fill(oval(x, 58, 5, 5), 'a');
    // wing towards us, wheels
    c.rect(262, 96, 4, 20, '5').rect(256, 113, 7, 12, '0').rect(265, 113, 7, 12, '0').rect(258, 118, 3, 3, '4').rect(267, 118, 3, 3, '4');
    c.fill(poly([[246, 84], [320, 84], [360, 104], [360, 114], [334, 110]]), '6').rect(246, 84, 74, 1, '7').fill(poly([[246, 84], [334, 107], [360, 112], [360, 116], [330, 112]]), '3');
    // door and steps
    c.rect(158, 44, 26, 50, '4').rect(160, 46, 22, 48, 'a').rect(160, 46, 6, 48, 'y');
    for (let i = 0; i < 6; i++) c.rect(158 - i * 8, 92 + i * 5, 26, 2, '8').rect(158 - i * 8, 94 + i * 5, 26, 3, '4');
    c.line(158, 78, 114, 106, '7', 2).line(184, 78, 142, 106, '7', 2);
    // carpet
    c.fill(poly([[116, 121], [146, 121], [104, 144], [14, 144]]), host.main).line(116, 121, 14, 143, host.trim, 3).line(146, 121, 104, 143, host.trim, 3);
    // he brings the jets in, a bat in each hand
    f.rect(45, 88, 6, 6, '0').rect(44, 89, 8, 3, '0').rect(43, 94, 10, 8, '0').rect(44, 95, 8, 6, 'y').rect(47, 95, 2, 6, 'b').rect(44, 102, 3, 7, '0').rect(49, 102, 3, 7, '0').rect(42, 108, 12, 2, '1');
    f.line(42, 95, 38, 90, '0', 2).line(53, 95, 57, 90, '0', 2).rect(36, 80, 3, 10, 'x').rect(57, 80, 3, 10, 'x').rect(37, 81, 1, 6, 'a').rect(58, 81, 1, 6, 'a');
  }, [['hero-pixel-twinkle-slow', (m) => m.rect(25, 23, 4, 4, 'r').rect(8, 90, 5, 4, 'a').rect(23, 91, 5, 4, 'a').rect(68, 94, 5, 4, 'a')]]),
  people: [{ who: 'star', shirt: 'own', x: 98, footY: 134, action: 'corner_arm_raise_signal', frame: 4, view: 3, faceMood: 'joy' }],
};

/** before the gates of the new ground; one stone ball has come down from its post */
const SCARF_GATE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    bands(c, 0, [['4', 38], ['5', 20]]);
    c.rect(16, 12, 40, 4, '5').rect(26, 9, 20, 3, '5').rect(296, 26, 50, 4, '5');
    // brick front with a stepped gable
    c.rect(0, 46, 360, 72, 'c').rect(84, 30, 192, 20, 'c').rect(120, 16, 120, 20, 'c').rect(148, 6, 64, 12, 'c');
    for (const [x, y, w] of [[0, 44, 84], [84, 28, 36], [120, 14, 28], [148, 4, 64], [212, 14, 28], [240, 28, 36], [276, 44, 84]] as const) c.rect(x, y, w, 3, '6');
    for (let i = 0; i < 90; i++) { const y = 18 + scatter(i, 3, 33) * 3; const x = scatter(i, 5, 90) * 4; if (c.at(x, y) === 'c' && c.at(x + 5, y + 1) === 'c') c.rect(x, y, 5, 2, i % 3 ? 'e' : 'v'); }
    for (const x of [14, 50, 296, 332]) c.rect(x, 58, 18, 30, '5').rect(x + 2, 60, 14, 26, '1').rect(x + 8, 60, 2, 26, '5').rect(x + 2, 70, 14, 2, '5').rect(x - 1, 88, 20, 2, '6');
    c.rect(0, 102, 128, 16, 'e').rect(232, 102, 128, 16, 'e').rect(0, 100, 128, 2, '5').rect(232, 100, 128, 2, '5');
    // banners
    for (const x of [79, 267]) c.rect(x, 50, 14, 46, '0').rect(x + 1, 51, 12, 44, host.main).rect(x + 5, 51, 4, 44, host.trim);
    // arch and what lies behind it
    c.fill(oval(180, 72, 52, 46), '5').rect(128, 72, 104, 50, '5').fill(oval(180, 72, 46, 41), '6').rect(134, 72, 92, 50, '6').fill(oval(180, 73, 44, 39), '4').rect(136, 73, 88, 45, '4');
    c.rect(136, 70, 88, 26, '2').rect(136, 70, 88, 3, '7');
    for (let j = 0; j < 4; j++) for (let x = 138; x < 222; x += 6) c.rect(x, 75 + j * 5, 4, 3, j < 3 ? host.dark : host.main);
    c.rect(136, 96, 88, 22, 'G').rect(136, 100, 88, 1, '7');
    cut(c, oval(180, 24, 11, 11), host.main);
    c.art(176, 20, BALL);
    // the pavement, the open gates, two posts with stone balls
    c.rect(0, 118, 360, 26, '2').rect(0, 118, 360, 2, '1').rect(0, 131, 360, 1, '3');
    for (const [a, b] of [[136, 112], [224, 248]] as const) for (let i = 0; i < 4; i++) { const x = a + Math.round(((b - a) * i) / 4); c.rect(x, 74 + i, 2, 46 + i, '0').px(x, 73 + i, 'y'); }
    for (const x of [100, 246]) { c.rect(x, 78, 14, 44, '5').rect(x, 78, 3, 44, '6').rect(x + 11, 78, 3, 44, '4').rect(x - 2, 75, 18, 4, '7'); }
    c.art(103, 67, BALL).fill(oval(272, 125, 8, 2), '1').art(265, 117, BALL);
    // the scarf over his hands
    const [x, y] = [180, 100];
    f.rect(x - 25, y, 50, 10, '0').rect(x - 24, y + 1, 48, 8, host.main);
    for (let i = x - 20; i < x + 20; i += 9) f.rect(i, y + 1, 4, 8, host.trim);
    for (const s of [x - 27, x + 20]) { f.rect(s, y, 8, 21, '0').rect(s + 1, y + 1, 6, 17, host.main).rect(s + 1, y + 12, 6, 3, host.trim); for (let i = 0; i < 6; i += 2) f.rect(s + 1 + i, y + 18, 1, 3, host.trim); }
  }),
  people: [{ who: 'star', shirt: 'own', x: 180, footY: 132, action: 'react_innocent_palms', frame: 1, view: 3, faceMood: 'joy' }],
};

/** a dark figure in a queue, 50 high; the child is 34 */
function waiting(c: PixelCanvas, x: number, foot: number, child = false, scarf = ''): void {
  const [h, w] = child ? [34, 12] : [50, 16];
  const legs = Math.round(h * 0.4);
  c.rect(x - 4, foot - h, 9, 10, '0').rect(x - 5, foot - h + 2, 11, 6, '0').rect(x - w / 2, foot - h + 12, w, h - legs - 11, '0').rect(x - w / 2 + 2, foot - h + 10, w - 4, 3, '0');
  c.rect(x - 5, foot - legs, 4, legs, '0').rect(x + 2, foot - legs, 4, legs, '0').rect(x - 6, foot - 2, 5, 2, '0').rect(x + 2, foot - 2, 5, 2, '0');
  if (scarf) c.rect(x - 6, foot - h + 9, 12, 4, scarf[0]).rect(x - 2, foot - h + 9, 3, 4, scarf[1]).rect(x + 2, foot - h + 13, 4, 10, scarf[0]).rect(x + 2, foot - h + 19, 4, 2, scarf[1]);
}

/** the club shop on the evening of the news: one shirt is gone already, and the queue goes round the corner */
const SHOP_WINDOW: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1');
    panes(c, 10, 0, 12, 1, 14, 8, 15, '2', 'b', 4, 20);
    c.rect(0, 112, 360, 32, '2').rect(0, 112, 360, 2, '1').rect(0, 138, 360, 6, '1').rect(0, 137, 360, 1, '4');
    // sign and awning
    c.rect(0, 12, 360, 15, '0').rect(0, 13, 360, 12, '2').rect(42, 17, 48, 3, '6').rect(126, 17, 48, 3, '6');
    cut(c, oval(108, 19, 8, 8), host.main);
    c.rect(104, 16, 8, 6, host.trim);
    for (let x = 0; x < 360; x += 20) c.rect(x, 27, 7, 8, host.main).rect(x + 7, 27, 13, 8, host.dark).rect(x + 1, 35, 5, 2, host.main).rect(x + 8, 35, 11, 2, host.dark);
    // big window with its lamps
    c.rect(4, 38, 212, 70, '0').rect(7, 38, 206, 12, 'e').rect(7, 50, 206, 47, 'f').rect(7, 98, 206, 7, 'e').rect(7, 96, 206, 2, 'y');
    for (const x of [32, 71, 159, 194]) c.rect(x - 5, 39, 10, 2, 'a');
    // the big print of him
    c.rect(92, 41, 46, 55, '0').rect(94, 43, 42, 53, '5').fill(oval(115, 72, 20, 24), '6');
    for (const x of [32, 71, 159]) bust(c, x, 56, host);
    // sold out
    c.rect(191, 51, 6, 6, '6').fill(poly([[186, 56], [202, 56], [206, 62], [203, 74], [204, 92], [184, 92], [185, 74], [182, 62]]), '6').rect(200, 62, 3, 30, '5').rect(193, 92, 3, 4, '5');
    for (const x of [32, 71, 159]) c.rect(x - 1, 93, 3, 3, '5');
    c.rect(4, 105, 212, 7, '2').rect(4, 105, 212, 1, '5');
    // door, its light on the pavement, the window beyond
    c.rect(228, 38, 44, 74, '0').rect(231, 40, 38, 72, 'b').rect(235, 45, 13, 32, 'a').rect(252, 45, 13, 32, 'a').rect(249, 40, 2, 72, 'f').rect(235, 82, 13, 26, 'f').rect(252, 82, 13, 26, 'f');
    c.fill(poly([[231, 114], [269, 114], [282, 137], [218, 137]]), 'f');
    c.rect(284, 38, 76, 70, '0').rect(287, 38, 73, 67, 'e').rect(287, 60, 73, 2, 'b').rect(287, 38, 73, 2, 'f');
    for (let i = 0; i < 5; i++) c.rect(292 + i * 15, 50, 10, 10, i % 2 ? '6' : host.main);
    // the queue
    const inks = host.main + host.trim;
    waiting(f, 262, 128);
    waiting(f, 284, 130, true, inks);
    waiting(f, 303, 130);
    waiting(f, 327, 131, false, inks);
    waiting(f, 350, 130);
  }),
  people: [{ who: 'star', shirt: 'own', x: 115, footY: 103, action: 'react_fist_clench', frame: 4, view: 3, tone: 'print', within: [94, 43, 42, 53], shadow: false }],
};

/** ten to twelve, a bin full of paper, and the line on the last sheet is still empty */
const CONTRACT_NIGHT: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 96, 360, 48, '0').rect(0, 94, 360, 2, '2');
    // the city
    c.rect(206, 10, 140, 76, '3').rect(209, 13, 134, 70, '0').rect(209, 13, 134, 26, '1').rect(209, 38, 134, 14, '2');
    c.fill(oval(230, 26, 7, 7), 'a').fill(oval(233, 24, 6, 6), '1');
    for (const [x, w, y] of [[209, 22, 52], [231, 16, 40], [247, 26, 58], [273, 20, 46], [293, 22, 54], [315, 28, 42]] as const) {
      c.rect(x, y, w, 83 - y, '0');
      panes(c, x + 3, y + 4, Math.floor((w - 3) / 5), Math.floor((78 - y) / 6), 2, 3, 3, '1', 'y', x, 34);
    }
    c.rect(275, 13, 2, 70, '3').rect(202, 86, 148, 3, '4');
    // clock
    c.fill(oval(168, 30, 14, 14), '0').fill(oval(168, 30, 12, 12), '7').rect(167, 20, 2, 2, '3').rect(167, 38, 2, 2, '3').rect(158, 29, 2, 2, '3').rect(176, 29, 2, 2, '3');
    c.line(168, 30, 160, 25, '0', 2).line(168, 30, 166, 23, '0', 2);
    // light of the lamp on the wall
    c.fill(poly([[52, 40], [92, 40], [146, 104], [0, 104], [0, 98]]), '2');
    c.rect(116, 60, 22, 28, 'b').rect(118, 62, 18, 24, '1');
    cut(c, poly([[123, 66], [131, 66], [135, 69], [133, 73], [131, 72], [131, 82], [123, 82], [123, 72], [121, 73], [119, 69]]), host.main);
    // desk
    f.fill(poly([[0, 100], [176, 100], [196, 128], [0, 128]]), 'e').fill(poly([[14, 100], [146, 100], [160, 128], [0, 128], [0, 110]]), 'f').rect(0, 128, 196, 16, 'd').rect(0, 128, 196, 1, 'b');
    // lamp
    f.rect(26, 102, 24, 4, '0').rect(36, 58, 3, 46, '5').line(38, 58, 62, 34, '5', 3);
    cut(f, poly([[56, 26], [74, 26], [92, 42], [48, 42]]), host.main);
    f.rect(48, 42, 44, 2, 'a');
    // the paper and the pen
    f.fill(poly([[76, 104], [126, 104], [134, 124], [72, 124]]), '8').rect(82, 107, 38, 1, '5').rect(82, 110, 30, 1, '5').rect(81, 113, 40, 1, '5').rect(98, 120, 28, 1, '0').rect(90, 118, 3, 3, 'r');
    f.line(142, 120, 158, 112, '0', 2).rect(156, 111, 3, 2, 'y');
    // bin
    f.fill(poly([[208, 116], [228, 116], [225, 138], [211, 138]]), '3').rect(207, 115, 22, 2, '5');
    for (const [x, y] of [[210, 109], [217, 107], [222, 110], [236, 134], [244, 138], [200, 136]] as const) f.fill(oval(x + 3, y + 3, 3.4, 3.4), '7').px(x + 4, y + 4, '5').px(x + 2, y + 3, '5');
  }),
  people: [{ who: 'star', shirt: 'own', x: 296, footY: 132, action: 'idle', frame: 5, view: 1, faceMood: 'dejected' }],
};

/** he leaves by the side door; one nail on the wall has nothing to hold any more */
const DOOR_LEFT: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 0, 360, 10, '1').rect(0, 10, 360, 2, '4');
    // panels
    c.rect(0, 78, 360, 40, 'e').rect(0, 76, 360, 3, 'f').rect(0, 114, 360, 4, 'd');
    for (let x = 6; x < 270; x += 44) c.frame(x, 84, 36, 26, 'd');
    // the pictures of the house
    const frame = (x: number) => c.rect(x, 26, 40, 34, '0').rect(x + 1, 27, 38, 32, 'b').rect(x + 4, 30, 32, 26, '2');
    frame(10);
    c.rect(23, 34, 14, 9, 'y').rect(20, 35, 3, 5, 'b').rect(37, 35, 3, 5, 'b').rect(28, 43, 4, 5, 'y').rect(24, 48, 12, 3, 'b');
    frame(64);
    c.rect(68, 48, 32, 8, 'h');
    for (let i = 0; i < 5; i++) c.rect(70 + i * 6, 40, 4, 6, host.main).rect(71 + i * 6, 37, 2, 3, 'x').rect(70 + i * 6, 46, 4, 3, '7');
    frame(118);
    c.rect(122, 46, 32, 10, 'H').rect(126, 36, 20, 1, '8').rect(126, 36, 1, 13, '8').rect(145, 36, 1, 13, '8').art(140, 44, BALL);
    // the gap
    c.rect(174, 28, 36, 30, '4').rect(191, 25, 2, 3, '8');
    frame(226);
    cut(c, poly([[242, 34], [250, 34], [255, 37], [253, 42], [250, 41], [250, 53], [242, 53], [242, 41], [239, 42], [237, 37]]), host.main);
    // floor
    c.rect(0, 118, 360, 26, '1');
    // the open door, daylight, a cab
    c.rect(282, 34, 58, 84, 'd').rect(285, 37, 52, 81, '6').rect(285, 37, 52, 30, '7').rect(285, 98, 52, 20, '5');
    c.rect(285, 78, 52, 6, 'H').rect(300, 74, 37, 6, 'H');
    c.rect(312, 92, 25, 16, 'y').fill(poly([[318, 92], [324, 82], [337, 82], [337, 92]]), 'y').fill(poly([[322, 92], [326, 85], [337, 85], [337, 92]]), '2').rect(328, 79, 8, 3, '8').rect(312, 99, 25, 2, 'b').fill(oval(325, 108, 6, 6), '0').fill(oval(325, 108, 2, 2), '6');
    c.fill(poly([[340, 30], [360, 24], [360, 128], [340, 118]]), 'f').rect(344, 74, 3, 6, 'y').rect(296, 24, 30, 8, '0').rect(298, 26, 26, 4, 'H');
    c.fill(poly([[285, 118], [337, 118], [320, 144], [196, 144]]), '5').fill(poly([[290, 118], [320, 118], [290, 144], [222, 144]]), '6');
    // his bag with the picture in it
    f.rect(191, 88, 30, 32, '0').rect(192, 89, 28, 30, 'b').rect(195, 92, 22, 24, '2').rect(202, 96, 8, 14, host.main).rect(198, 96, 16, 5, host.main).rect(204, 96, 4, 1, '2');
    cut(f, poly([[182, 116], [186, 112], [222, 112], [226, 116], [226, 132], [182, 132]]), host.main);
    f.rect(182, 121, 44, 2, host.trim).rect(198, 109, 12, 2, '0').rect(197, 110, 2, 8, '0').rect(209, 110, 2, 8, '0').rect(182, 129, 44, 3, host.dark);
  }),
  people: [{ who: 'star', shirt: 'own', x: 250, footY: 134, action: 'gait_walk_back', frame: 1, view: 0 }],
};

/** they paint him over; the cat has been in the bucket */
const MURAL_OVER: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 8], ['5', 8]]);
    c.rect(0, 14, 360, 102, 'c').rect(0, 12, 360, 3, '6').rect(0, 15, 360, 1, 'd');
    for (let i = 0; i < 120; i++) { const j = scatter(i, 3, 16); c.rect(scatter(i, 5, 36) * 10 + (j % 2) * 5, 20 + j * 6, 8, 4, i % 3 ? 'e' : 'v'); }
    // the picture on the wall
    const wall = box(114, 22, 136, 94);
    c.rect(112, 20, 140, 96, '0').fill(wall, '2');
    for (let i = 0; i < 9; i++) {
      const [a, b] = [(i * 2 * Math.PI) / 9, ((i + 0.4) * 2 * Math.PI) / 9];
      const ray = poly([[182, 80], [182 + Math.cos(a) * 150, 80 + Math.sin(a) * 150], [182 + Math.cos(b) * 150, 80 + Math.sin(b) * 150]]);
      c.fill({ ...ray, has: (x, y) => ray.has(x, y) && wall.has(x, y) }, 'p');
    }
    c.fill(oval(182, 78, 36, 36), 'P').fill(oval(182, 78, 31, 31), '7');
    c.rect(0, 116, 360, 28, '2').rect(0, 116, 360, 2, '1').rect(0, 138, 360, 1, '4');
    // grey over it, one stroke next to the other, the last one still wet
    for (const [x, y, h] of [[186, 23, 70], [198, 20, 88], [210, 22, 78], [222, 20, 90]] as const) f.rect(x, y, 13, h, '4').rect(x + 3 + (x % 5), y + h, 2, 5, '4');
    f.rect(234, 21, 14, 60, '5').rect(237, 81, 1, 4, '5').rect(232, 81, 18, 7, '0').rect(233, 82, 16, 5, '7').line(250, 84, 253, 84, '0', 2).line(253, 84, 253, 92, '0', 2).line(253, 92, 244, 95, '0', 2).line(244, 95, 236, 128, 'b', 2);
    // ladder
    for (const x of [262, 286]) f.line(x, 34, x - 10, 126, 'b', 3);
    for (let i = 0; i < 8; i++) f.rect(263 - Math.round(i * 1.2), 42 + i * 11, 24, 2, 'f');
    // bucket
    f.rect(300, 114, 16, 14, '0').rect(301, 115, 14, 12, '5').rect(300, 113, 16, 3, '7').rect(306, 116, 3, 7, '7').fill(oval(292, 130, 14, 3), '7');
    for (const [x, y] of [[270, 132], [248, 134], [226, 131], [205, 127], [184, 130], [163, 133], [141, 129], [119, 124]] as const) f.art(x, y, ['.7.7.', '7...7', '.777.', '.777.']);
    // the cat
    f.art(94, 108, ['.0....0.........', '.00..00.........', '.000000.........', '.0y00y0.......00', '.000000........0', '.0077000.......0', '..00000000.....0', '..000000000...00', '..00000000000.0.', '..00000000000000', '..00.000000000..', '..00.00..00000..', '..77.77..7777...']);
    // bike
    for (const x of [30, 72]) f.fill(ring(x, 118, 12, 2), '0').rect(x - 1, 117, 2, 2, '6');
    f.line(30, 118, 42, 98, 'x', 2).line(42, 98, 64, 98, 'x', 2).line(42, 98, 50, 118, 'x', 2).line(50, 118, 64, 98, 'x', 2).line(30, 118, 50, 118, 'x', 2).line(72, 118, 63, 92, 'x', 2).rect(60, 91, 9, 2, '0').rect(38, 95, 10, 3, '0');
  }),
  people: [{ who: 'star', shirt: 'ours', x: 182, footY: 112, action: 'story_badge_kiss', frame: 1, view: 3, tone: 'print', shadow: false }],
};

export const MOVE_PHOTOS = {
  airport: AIRPORT,
  signing_desk: SIGNING_DESK,
  shirt_reveal: SHIRT_REVEAL,
  medical_scan: MEDICAL_SCAN,
  jet_steps: JET_STEPS,
  scarf_gate: SCARF_GATE,
  shop_window: SHOP_WINDOW,
  contract_night: CONTRACT_NIGHT,
  door_left: DOOR_LEFT,
  mural_over: MURAL_OVER,
} as const satisfies Record<string, NewsPhoto>;
