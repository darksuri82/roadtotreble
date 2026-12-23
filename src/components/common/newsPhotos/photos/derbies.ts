import { oval, poly } from '../../pixelEventScenes/pixelCanvas';
import type { PixelCanvas } from '../../pixelEventScenes/pixelCanvas';
import { scatter } from '../../pixelEventScenes/sceneTypes';
import { BALL, bands, boards, crowd, heads, hostedArt, lamps, mesh, mini, panes, photoArt, pitch } from '../photoKit';
import type { HostInks } from '../photoKit';
import type { NewsPhoto } from '../photoTypes';

type ClubInks = Omit<HostInks, 'crowd'>;

const OURS: ClubInks = { main: 'P', dark: 'p', light: '+', trim: 'S', trimDark: 's' };
const THEIRS: ClubInks = { main: 'Q', dark: 'q', light: 'R', trim: 'T', trimDark: 't' };

/** the club that comes to visit */
const guestsOf = (host: HostInks): ClubInks => (host.main === 'P' ? THEIRS : OURS);
/** whose colours fly on the left and on the right: the hosts on both sides, one club each on neutral ground */
const endsOf = (host: HostInks): readonly [ClubInks, ClubInks] => (host.main === 'P' ? [OURS, OURS] : host.main === 'Q' ? [THEIRS, THEIRS] : [OURS, THEIRS]);

/** a cloth in the wind: every column rides one wave and takes its tone from the slope; `lean` follows the pole */
function flag(c: PixelCanvas, x: number, y: number, w: number, h: number, club: ClubInks, dir: 1 | -1, lean: number, amp: number, phase: number, wave: number): void {
  for (let yy = y - amp * 2; yy < y + h + amp * 2; yy++)
    for (let xx = 0; xx < c.width; xx++) {
      const i = Math.round(dir * (xx - x - lean * (yy - y)));
      if (i < 0 || i >= w) continue;
      const j = yy - y - Math.round(Math.sin(phase + i / wave) * Math.min(1, i / 16) * amp);
      if (j < 0 || j >= h) continue;
      const slope = Math.cos(phase + i / wave);
      const trim = j >= h * 0.34 && j < h * 0.66;
      const [dark, base] = trim ? [club.trimDark, club.trim] : [club.dark, club.main];
      c.px(xx, yy, slope < 0.1 ? dark : base);
    }
}

/** the coach pulls in at night; the driver has both hands in the air, and none on the wheel */
const BUS_NIGHT: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    const guests = guestsOf(host);
    bands(c, 0, [['0', 26], ['1', 34]]);
    // the ground behind
    c.fill(poly([[0, 34], [60, 20], [300, 20], [360, 34], [360, 92], [0, 92]]), '2');
    panes(c, 8, 42, 29, 3, 8, 10, 4, '1', 'b', 9, 34);
    c.rect(0, 92, 360, 52, '1').rect(0, 92, 360, 2, '3');
    // the light of the headlamps lies flat on the wet road
    c.fill(oval(180, 132, 118, 20), '2').fill(oval(127, 129, 44, 9), '3').fill(oval(233, 129, 44, 9), '3');
    c.fill(oval(180, 131, 60, 8), '3').fill(oval(127, 126, 24, 4), '4').fill(oval(233, 126, 24, 4), '4');
    for (const x of [127, 233]) c.rect(x - 7, 122, 14, 1, 'a').rect(x - 6, 125, 12, 1, 'b').rect(x - 5, 129, 10, 1, 'b').rect(x - 3, 134, 6, 1, 'b');
    // the coach
    c.rect(110, 26, 140, 88, '0').rect(112, 24, 136, 88, guests.main).rect(112, 24, 136, 3, guests.light).rect(118, 30, 124, 42, '1');
    c.fill(poly([[126, 30], [150, 30], [132, 72], [118, 72], [118, 50]]), '3');
    c.rect(118, 66, 124, 6, '2').rect(150, 74, 60, 9, '0').rect(154, 76, 52, 5, 'y');
    // the driver throws up his hands
    c.rect(207, 45, 10, 11, '4').rect(206, 47, 12, 7, '4').rect(209, 44, 6, 1, '5').rect(210, 56, 4, 2, '4').rect(203, 58, 18, 8, '4').rect(201, 60, 22, 6, '4');
    c.rect(198, 49, 5, 13, '4').rect(197, 40, 5, 11, '4').rect(196, 34, 6, 6, '4').rect(221, 49, 5, 13, '4').rect(222, 40, 5, 11, '4').rect(222, 34, 6, 6, '4');
    c.rect(205, 61, 14, 2, '0').rect(202, 63, 4, 3, '0').rect(218, 63, 4, 3, '0');
    c.rect(112, 90, 136, 4, guests.trim).rect(112, 104, 136, 8, '3');
    for (const x of [118, 224]) c.rect(x, 86, 18, 9, '0').rect(x + 2, 87, 14, 6, 'a').rect(x + 4, 88, 8, 3, '8');
    c.rect(100, 40, 10, 16, '0').rect(250, 40, 10, 16, '0').rect(118, 112, 22, 8, '0').rect(220, 112, 22, 8, '0');
    heads(f, [[20, 98, 'one'], [50, 106], [78, 100, 'up'], [281, 100, 'up'], [322, 108, 'one'], [350, 102]]);
    // two flares
    for (const [x, y] of [[65, 84], [309, 94]] as const) f.rect(x - 1, y, 3, 6, 'x').rect(x - 2, y - 4, 5, 4, 'a').px(x, y - 6, 'y');
  }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[65, 84], [309, 94]] as const) c.rect(x - 4, y - 3, 9, 2, 'y').rect(x - 1, y - 8, 3, 3, 'y').rect(x - 1, y - 3, 3, 3, '8'); }]]),
};

/** the coin is in the air, and the cards have fallen out of the referee's pocket */
const CAPTAINS_TOSS: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 24, '2');
    crowd(c, 0, 2, 360, 16, '76PQ54', 11, 50);
    c.rect(0, 20, 360, 1, '5').rect(0, 21, 360, 9, '4');
    for (let x = 10; x < 360; x += 70) c.rect(x, 24, 34, 3, '6').rect(x + 40, 24, 12, 3, '5');
    c.rect(0, 30, 360, 2, '1');
    // mown across, wider towards us
    let y = 32;
    for (const [i, h] of [8, 11, 15, 20, 26, 32].entries()) { c.rect(0, y, 360, h, i % 2 ? 'H' : 'G'); y += h; }
    // the roof throws its shade over the far half
    c.tint(poly([[0, 32], [360, 32], [360, 62], [0, 88]]), { G: 'g', H: 'h' });
    // half-way line and circle
    c.fill(poly([[186, 32], [188, 32], [196, 144], [191, 144]]), '7');
    for (let a = 0; a < 1400; a++) { const t = (a / 1400) * Math.PI * 2; const s = Math.sin(t); c.rect(Math.round(192 + Math.cos(t) * 214), Math.round(98 + s * 42), 2, s > 0.2 ? 2 : 1, '7'); }
    // long shadows of the afternoon
    for (const x of [142, 194, 244]) c.fill(poly([[x - 6, 112], [x + 6, 112], [x + 46, 122], [x + 30, 123]]), 'g');
    c.rect(212, 99, 6, 7, '0').rect(213, 100, 4, 5, 'y').rect(219, 104, 7, 6, '0').rect(220, 105, 5, 4, 'r');
    f.art(186, 110, BALL);
    // the coin
    f.rect(174, 46, 4, 6, 'y').rect(173, 47, 6, 4, 'y').rect(174, 47, 2, 3, 'a');
    // the photographer kneels close to us
    f.fill(poly([[16, 144], [18, 112], [26, 99], [38, 96], [50, 101], [53, 116], [50, 144]]), '0').rect(46, 122, 22, 8, '0').rect(61, 122, 8, 22, '0');
    f.rect(33, 80, 14, 15, '0').rect(31, 83, 2, 9, '0').rect(33, 78, 13, 3, '3').rect(46, 80, 7, 2, '3').rect(36, 94, 9, 4, '0');
    f.rect(44, 103, 12, 6, '0').rect(52, 93, 6, 14, '0').rect(50, 83, 12, 12, '1').rect(53, 80, 5, 3, '1').rect(62, 85, 17, 8, '0').rect(77, 84, 3, 10, '5').rect(64, 87, 10, 1, '3');
    f.rect(30, 98, 10, 1, '3').rect(24, 100, 5, 1, '3').rect(52, 122, 14, 1, '3');
  }, [['hero-pixel-twinkle', (c) => c.rect(181, 42, 1, 5, '8').rect(179, 44, 5, 1, '8')]]),
  people: [
    { who: 'star', shirt: 'own', x: 142, footY: 114, action: 'idle', frame: 1, view: 0, faceMood: 'determined' },
    { who: 5, shirt: 'theirs', x: 242, footY: 114, action: 'idle', frame: 1, view: 0, flip: true, faceMood: 'determined' },
    { who: 3, shirt: 'official', x: 194, footY: 110, action: 'corner_arm_raise_signal', frame: 4, view: 3 },
  ],
};

/** at the height of the grass: one slides, one flies */
const SLIDE_DUEL: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 56, '0');
    // the stand behind it is nearly dark
    for (let j = 0; j < 7; j++) for (let i = 0; i < 46; i++) { const n = j * 46 + i; if (scatter(n, 37, 100) < 46) c.rect(i * 8 + (j % 2) * 4, 5 + j * 6, 3, 3, '22233pq'[scatter(n, 39, 7)]); }
    // the glowing board, very close
    c.rect(0, 52, 360, 52, '1').rect(0, 54, 360, 46, '4').rect(0, 54, 360, 1, '8').rect(0, 55, 360, 2, '6').rect(0, 98, 360, 2, '5');
    for (let i = -1; i < 6; i++) { const x = i * 74 - 6; c.fill(poly([[x, 63], [x + 20, 63], [x + 36, 78], [x + 20, 93], [x, 93], [x + 16, 78]]), '5'); }
    c.rect(0, 104, 360, 40, 'h').rect(0, 104, 360, 4, 'H').rect(0, 108, 360, 7, 'G').rect(0, 132, 360, 4, '7').rect(0, 136, 360, 8, 'g');
    // the shadow of the one in the air, the scar of the other in the turf
    c.fill(oval(188, 121, 13, 2), '0');
    c.fill(poly([[52, 125], [150, 122], [150, 127], [70, 128]]), 'e').rect(80, 126, 60, 1, 'd');
    // the ball boy has the best seat
    c.rect(302, 68, 13, 12, '0').rect(301, 66, 13, 4, '0').rect(294, 69, 8, 2, '0').rect(305, 80, 6, 3, '0').rect(301, 82, 15, 20, '0').rect(290, 97, 26, 6, '0').rect(289, 98, 6, 15, '0').rect(285, 111, 10, 3, '0');
    c.rect(298, 103, 20, 2, '1').rect(300, 105, 2, 9, '1').rect(314, 105, 2, 9, '1').art(289, 89, BALL).fill(poly([[302, 84], [308, 84], [304, 96], [296, 98], [294, 95]]), '0');
    f.art(214, 119, BALL);
    for (const [x, y, w, h] of [[182, 116, 8, 5], [194, 107, 7, 5], [207, 97, 7, 5], [216, 108, 5, 4], [214, 84, 5, 4], [229, 92, 6, 5], [240, 104, 5, 4], [236, 76, 4, 3], [200, 118, 5, 3]] as const) f.rect(x, y, w, h, 'f').rect(x, y - 1, w - 1, 2, 'H');
  }),
  people: [
    { who: 6, shirt: 'theirs', x: 176, footY: 103, action: 'header_jump', frame: 4, view: 0, shadow: false, faceMood: 'pain' },
    { who: 'star', shirt: 'own', x: 156, footY: 128, action: 'slide_tackle', frame: 4, view: 0, faceMood: 'determined' },
  ],
};

/** two heads, one ball, and the birds leave the wire */
const AIR_DUEL: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 46], ['v', 34], ['x', 28]]);
    c.fill(oval(286, 100, 17, 17), 'y');
    // houses and trees against the last light
    for (const [x, w, h] of [[0, 34, 20], [40, 28, 28], [108, 40, 18], [230, 30, 22], [318, 42, 26]] as const) {
      c.rect(x, 108 - h, w, h, '1').fill(poly([[x - 3, 108 - h], [x + w / 2, 96 - h], [x + w + 3, 108 - h]]), '1').rect(x + w - 9, 96 - h, 4, 10, '1');
      c.rect(x + 6, 113 - h, 5, 6, 'b');
      if (w > 30) c.rect(x + w - 14, 113 - h, 5, 6, '2');
    }
    for (const [x, r] of [[88, 15], [222, 13], [304, 10]] as const) c.fill(oval(x, 104 - r, r, r + 2), '0').rect(x - 1, 100, 3, 8, '0');
    // three who watch for nothing, and one hat
    for (const [x, y] of [[263, 95], [274, 92], [286, 96]] as const) c.rect(x, y, 6, 6, '0').rect(x - 1, y + 7, 8, 103 - y, '0').rect(x + 1, y + 6, 4, 1, '0');
    c.rect(272, 92, 10, 1, '0').rect(274, 89, 6, 3, '0');
    c.rect(0, 102, 360, 1, '3').rect(0, 106, 360, 1, '3').rect(0, 107, 360, 3, '1');
    for (let x = 6; x < 360; x += 16) c.rect(x, 101, 2, 9, '3');
    pitch(c, 110, 34, 'gh', 80);
    c.fill(poly([[0, 122], [360, 116], [360, 118], [0, 125]]), '6');
    c.fill(oval(158, 129, 16, 2), '0').fill(oval(200, 129, 16, 2), '0');
    // the wire and its birds
    c.rect(38, 6, 3, 96, '0').rect(28, 12, 23, 2, '0');
    for (const [y, sag] of [[12, 7], [18, 7]] as const) for (let x = 40; x < 360; x++) c.px(x, y + Math.round(sag * (1 - ((x - 200) / 160) ** 2)), '0');
    for (const x of [84, 95, 113, 262, 274]) { const y = 12 + Math.round(7 * (1 - ((x - 200) / 160) ** 2)); c.art(x, y - 6, ['.000...', '00000..', '.00000.', '..00000', '...0..0'], { flip: x > 200 }); }
    for (const [x, y] of [[150, 6], [206, 3], [232, 8]] as const) c.art(x, y, ['00.......00', '.000...000.', '...00000...', '....000....']);
    f.art(179, 41, BALL);
  }),
  people: [
    { who: 'foe', shirt: 'theirs', x: 200, footY: 116, action: 'header_jump', frame: 1, view: 0, flip: true, shadow: false, faceMood: 'shout' },
    { who: 'star', shirt: 'own', x: 162, footY: 112, action: 'header_jump', frame: 4, view: 0, shadow: false, faceMood: 'determined' },
  ],
};

/** away day in the old town: the founder on his plinth has been dressed up */
const OLD_TOWN: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['4', 50], ['5', 42]]);
    c.rect(126, 14, 26, 4, '5').rect(134, 11, 12, 3, '5').rect(196, 24, 22, 3, '5');
    // gabled houses
    const house = (x: number, w: number, top: number, wall: string, roof: string, steps: boolean) => {
      c.rect(x, top, w, 92 - top, wall);
      if (steps) for (let i = 0; i < 4; i++) c.rect(x + i * (w / 8), top - 5 - i * 5, w - i * (w / 4), 6, wall);
      else c.fill(poly([[x - 2, top], [x + w / 2, top - 22], [x + w + 2, top]]), roof);
      for (let yy = top + 6; yy < 72; yy += 16) for (let i = 0; i < 3; i++) c.rect(x + 5 + i * 12, yy, 7, 9, '1').rect(x + 5 + i * 12, yy + 9, 7, 1, '6');
      c.rect(x + w / 2 - 3, top - 11, 6, 6, '1').rect(x + w - 1, top, 1, 92 - top, '1').rect(x + w / 2 - 4, 80, 8, 12, '1');
    };
    house(-6, 40, 38, 'x', 'c', true);
    house(34, 40, 46, '5', 'c', false);
    house(74, 40, 34, 'f', 'c', true);
    house(204, 40, 50, 'v', '3', false);
    house(284, 40, 40, 'c', '2', false);
    house(324, 40, 46, 'e', 'c', true);
    c.rect(114, 78, 90, 14, '3').rect(114, 78, 90, 1, '5');
    for (const x of [126, 196]) c.fill(oval(x, 74, 11, 9), 'h');
    // clock tower
    c.rect(244, 26, 40, 66, '3').rect(244, 26, 9, 66, '4').rect(242, 24, 44, 3, '6').fill(poly([[244, 24], [264, -8], [284, 24]]), 'c');
    c.fill(oval(264, 40, 11, 11), '0').fill(oval(264, 40, 9, 9), '7').rect(263, 34, 2, 7, '0').rect(264, 40, 5, 2, '0');
    c.rect(257, 57, 5, 12, '1').rect(268, 57, 5, 12, '1').rect(257, 77, 14, 15, '0');
    // paving
    c.rect(0, 92, 360, 52, '3').rect(0, 92, 360, 2, '2');
    for (const [y, step] of [[100, 30], [110, 42], [124, 58]] as const) { c.rect(0, y, 360, 1, '2'); for (let x = (y * 7) % step; x < 360; x += step) c.rect(x, y, 1, y > 120 ? 20 : 12, '2'); }
    // the founder
    c.rect(138, 104, 52, 10, '5').rect(138, 104, 52, 2, '7').rect(146, 74, 36, 30, '5').rect(146, 74, 7, 30, '6').rect(143, 70, 42, 5, '7').rect(157, 84, 14, 8, 'b');
    c.rect(156, 57, 6, 13, '1').rect(166, 57, 6, 13, '1').fill(poly([[154, 36], [174, 36], [178, 60], [150, 60]]), '1').rect(159, 24, 11, 11, '1').rect(172, 36, 15, 4, '1').rect(184, 31, 4, 8, '1').rect(150, 38, 4, 15, '1');
    c.rect(155, 22, 19, 3, 'x').fill(poly([[159, 22], [163, 4], [166, 4], [170, 22]]), 'x').rect(161, 12, 7, 4, '8');
    c.rect(156, 34, 17, 5, 'P').rect(166, 39, 6, 14, 'P').rect(160, 34, 4, 5, 'S').rect(166, 42, 6, 3, 'S').rect(166, 48, 6, 3, 'S');
    // the railing with the colours of both
    c.rect(0, 100, 126, 2, '1').rect(0, 126, 126, 2, '1');
    for (let x = 4; x < 126; x += 10) c.rect(x, 100, 1, 26, '1');
    for (const [x, main, trim] of [[4, 'P', 'S'], [46, 'Q', 'T'], [88, 'S', 'P']] as const) c.rect(x, 101, 34, 20, '0').rect(x + 1, 102, 32, 18, main).rect(x + 1, 108, 32, 6, trim);
    // café
    for (const [x, main, trim] of [[236, 'T', 'Q'], [318, 'Q', 'T']] as const) {
      f.rect(x - 1, 94, 2, 40, '0').fill(poly([[x - 32, 98], [x, 82], [x + 32, 98]]), main).fill(poly([[x - 12, 98], [x, 82], [x + 10, 98]]), trim).rect(x - 32, 98, 64, 2, '0');
      f.rect(x - 15, 119, 30, 3, '6').rect(x - 15, 122, 30, 1, '0');
      for (const dx of [-9, 4]) f.rect(x + dx, 111, 5, 8, 'y').rect(x + dx, 110, 5, 2, '8');
    }
    heads(f, [[212, 112], [262, 114], [292, 110], [346, 114]]);
  }),
};

/** everybody in the pub watches, the dog too */
const PUB_SCREEN: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'e').rect(0, 0, 360, 8, 'd');
    for (let x = 0; x < 360; x += 40) c.rect(x, 8, 1, 90, 'd');
    c.rect(0, 92, 360, 52, 'd').rect(0, 92, 360, 2, 'f');
    // the screen
    c.rect(94, 10, 164, 88, '0').rect(98, 14, 156, 80, 'H');
    for (let x = 98; x < 254; x += 39) c.rect(x, 26, 20, 68, 'G');
    c.rect(98, 14, 156, 10, '2').rect(98, 24, 156, 2, '7');
    crowd(c, 99, 15, 154, 9, '7654', 3);
    c.rect(98, 34, 156, 1, '7').line(124, 34, 100, 93, '7').rect(206, 34, 1, 60, '7').rect(119, 47, 36, 1, '7').line(154, 47, 140, 80, '7').rect(105, 80, 36, 1, '7');
    mini(c, 176, 64, 'ours', 'run', true); mini(c, 194, 60, 'theirs', 'run', true); mini(c, 166, 86, 'ours', 'run', true); mini(c, 226, 80, 'theirs'); mini(c, 142, 62, 'theirs', 'run'); mini(c, 238, 52, 'ours', 'run', true); mini(c, 118, 68, 'keeper');
    c.rect(168, 63, 2, 2, '8');
    // scarves on the wall
    for (const [y, main, trim] of [[22, 'P', 'S'], [40, 'Q', 'T'], [58, 'S', 'P']] as const) { c.rect(14, y, 64, 9, '0').rect(15, y + 1, 62, 7, main); for (let x = 22; x < 72; x += 14) c.rect(x, y + 1, 5, 7, trim); c.rect(12, y + 2, 2, 5, trim).rect(78, y + 2, 2, 5, trim); }
    // the bar shelf
    c.rect(276, 16, 84, 74, 'd').rect(278, 18, 82, 70, 'f');
    for (const y of [40, 64, 88]) c.rect(276, y, 84, 3, 'd');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) { const ink = 'gbx5yhr6'[scatter(j * 8 + i, 6, 8)]; const x = 282 + i * 10; const y = 40 + j * 24; c.rect(x, y - 13, 6, 13, ink).rect(x + 2, y - 18, 2, 5, ink).rect(x, y - 8, 6, 3, 'a'); }
    for (const x of [48, 318]) c.rect(x, 0, 1, 6, '0').rect(x - 7, 6, 15, 4, 'a').rect(x - 4, 3, 9, 3, 'b');
    heads(f, [[14, 108], [46, 100, 'one'], [134, 108], [172, 104], [212, 110], [252, 102, 'one'], [294, 110], [334, 104]], '0', 'f');
    for (const x of [32, 238]) f.rect(x, 80, 8, 10, 'y').rect(x, 78, 8, 3, '8').rect(x + 8, 82, 2, 6, 'y');
    // the dog on his stool
    f.fill(poly([[74, 144], [72, 130], [80, 119], [93, 118], [97, 126], [98, 144]]), '0').rect(81, 104, 14, 16, '0').rect(83, 102, 11, 3, '0').rect(94, 105, 9, 7, '0').rect(101, 104, 3, 3, '0');
    f.fill(poly([[80, 101], [85, 102], [84, 115], [77, 114]]), 'e').rect(80, 118, 16, 3, 'P').rect(80, 118, 16, 1, '+').rect(94, 121, 3, 3, 'y').rect(84, 101, 9, 1, 'f').rect(92, 106, 2, 2, 'a').rect(60, 138, 50, 6, '0');
  }),
};

/** a flag as big as the stand, and a beach ball that rides on it */
const GIANT_FLAG: NewsPhoto = {
  art: hostedArt((c, _f, host) => {
    const [cloth] = endsOf(host);
    c.rect(0, 0, 360, 116, '1').rect(0, 0, 360, 7, '0').rect(0, 7, 360, 1, '4');
    for (let y = 18; y < 116; y += 10) c.rect(0, y, 360, 1, '0');
    crowd(c, 0, 10, 360, 106, host.crowd, 21, 38);
    boards(c, 0, 116, 360, '3', 8);
    pitch(c, 124, 20, 'gh', 60);
    c.rect(0, 134, 360, 1, '7');
    // the cloth lies over the people: slanted folds, a plain diamond
    for (let x = 46; x < 318; x++) {
      const top = Math.round(33 - (x - 42) * 0.04 + Math.sin(x / 19) * 2.4);
      const foot = Math.round(95 - (x - 42) * 0.02 + Math.sin(x / 15 + 1) * 3);
      for (let y = top - 1; y <= foot; y++) {
        const edge = Math.round(Math.sin(y / 9) * 2);
        if (x < 49 + edge || x > 314 + edge) continue;
        const fold = Math.cos((x + (y - top) * 0.6) / 16);
        const d = Math.abs(x - 182) / 78 + Math.abs(y - 63) / 28;
        const trim = (d < 1 && d > 0.46) || Math.abs(x - 182) > 114;
        const lit = fold > 0.92;
        c.px(x, y, y < top || y === foot || x < 50 + edge || x > 313 + edge ? '0' : trim ? (lit ? cloth.trim : cloth.trimDark) : lit ? cloth.main : cloth.dark);
      }
      // hands along both edges
      if (x % 8 === 3) c.rect(x, foot, 2, 4, 'x');
      if (x % 11 === 2) c.rect(x, top - 4, 2, 3, 'x');
    }
    c.fill(oval(258, 17, 10, 10), '0').fill(oval(258, 17, 9, 9), '7').fill(poly([[256, 9], [260, 9], [263, 17], [260, 25], [256, 25], [253, 17]]), 'y').rect(249, 15, 5, 4, 'r').rect(262, 15, 5, 4, 'r');
  }, [['hero-pixel-twinkle-delayed', (c) => { for (const [x, y] of [[22, 40], [344, 66], [96, 108], [146, 14], [300, 106]] as const) c.rect(x, y, 2, 2, '8'); }]]),
};

/** nobody can see the goal, so he waits; one steward has brought a bucket */
const SMOKE_END: NewsPhoto = {
  art: hostedArt((c, _f, host) => {
    const [left, right] = endsOf(host);
    c.rect(0, 0, 360, 90, '1').rect(0, 0, 360, 8, '0');
    crowd(c, 0, 10, 360, 78, host.crowd, 31, 50);
    // three plumes, all drifting the same way
    for (const [x, y, dark, base] of [[34, 76, left.dark, left.main], [252, 74, right.dark, right.main], [150, 42, '4', '5']] as const) {
      for (const [dx, dy, rx, ry] of [[1, -4, 5, 6], [5, -14, 11, 9], [12, -27, 18, 12], [28, -42, 27, 17], [58, -52, 28, 16], [20, -62, 26, 16]] as const) c.fill(oval(x + dx, y + dy, rx, ry), dark);
      for (const [dx, dy, rx, ry] of [[8, -29, 9, 6], [21, -46, 16, 9], [52, -58, 17, 8]] as const) c.fill(oval(x + dx, y + dy, rx, ry), base);
      c.rect(x - 1, y, 3, 9, 'x').rect(x - 3, y - 5, 7, 6, 'a').rect(x - 1, y - 4, 3, 3, '8');
    }
    boards(c, 0, 90, 360, '3', 7);
    pitch(c, 97, 47, 'gh', 90);
    c.rect(0, 114, 360, 1, '7');
    mesh(c, [[72, 62], [236, 62], [236, 113], [72, 113]], 9, '5');
    c.rect(69, 58, 170, 4, '8').rect(69, 58, 3, 57, '8').rect(236, 58, 3, 57, '8');
    c.art(264, 125, BALL);
    // the steward
    mini(c, 30, 111, 'keeper', 'run');
    c.rect(35, 103, 6, 6, 'r').rect(35, 103, 6, 1, '7').rect(36, 101, 4, 1, '5');
  }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[34, 76], [252, 74], [150, 42]] as const) c.rect(x - 5, y - 3, 11, 2, 'y').rect(x - 1, y - 7, 3, 9, 'y').rect(x - 1, y - 4, 3, 3, '8'); }]]),
  people: (meta) => meta.playerName ? [{ who: 'star', shirt: 'own', x: 292, footY: 132, action: 'react_innocent_palms', frame: 3, view: 1, flip: true }] : [],
};

/** two big flags in the front row, one very small one, and a set piece under all that noise */
const FLAG_WAVE: NewsPhoto = {
  art: hostedArt((c, f, host) => {
    const [left, right] = endsOf(host);
    c.rect(0, 0, 360, 34, '1');
    crowd(c, 0, 2, 360, 28, host.crowd, 41, 50);
    boards(c, 0, 34, 360, '3', 6);
    pitch(c, 40, 104, 'hG', 72);
    c.rect(0, 47, 360, 1, '6');
    pitch(c, 98, 46, 'gh', 72);
    c.rect(0, 98, 360, 2, '7');
    mini(c, 142, 60, 'theirs'); mini(c, 160, 80, 'ours', 'run'); mini(c, 180, 58, 'ours'); mini(c, 246, 60, 'theirs', 'stand', true); mini(c, 258, 84, 'ours', 'run', true);
    // poles, fists, cloth
    f.line(104, 133, 74, 0, 'f', 3).line(270, 136, 296, 30, 'f', 3);
    flag(f, 75, 6, 110, 72, left, -1, 0.2, 7, 0.4, 15);
    flag(f, 293, 38, 100, 60, { main: right.trim, dark: right.trimDark, light: right.trim, trim: right.main, trimDark: right.dark }, 1, -0.22, 6, 2.2, 13);
    for (const [x, y, s] of [[102, 118, -1], [272, 121, 1]] as const) {
      f.fill(poly([[x - 4 + s, y + 6], [x + 4 + s, y + 6], [x + 4 + s * 13, 144], [x - 4 + s * 13, 144]]), '0');
      f.rect(x - 6, y + 1, 12, 7, '0').rect(x - 5, y, 10, 9, '0').rect(x - 4, y + 3, 9, 1, '2').rect(x - 4, y + 6, 9, 1, '2');
    }
    c.art(230, 94, BALL);
    // the smallest fan
    f.rect(152, 112, 1, 26, '7').fill(poly([[153, 112], [170, 117], [153, 122]]), left.main).fill(poly([[153, 115], [161, 117], [153, 119]]), left.trim).rect(149, 130, 7, 6, '0').fill(poly([[150, 135], [155, 135], [151, 144], [145, 144]]), '0');
    f.fill(oval(139, 136, 7, 7), '0').rect(136, 128, 6, 1, '2').rect(133, 142, 13, 2, '0');
  }),
  people: (meta) => meta.playerName ? [{ who: 'star', shirt: 'own', x: 208, footY: 112, action: 'corner_arm_raise_signal', frame: 4, view: 4 }] : [],
};

const PAPER_PLANE = [
  '8.........................',
  '8888......................',
  '.8888888..................',
  '.88888888888..............',
  '..88888888888888..........',
  '..888888888888888888......',
  '...66666888888888888888...',
  '...6666666668888888888888.',
  '....66666666666...........',
  '....66666666..............',
  '.....66666................',
  '.....66...................',
];

/** one stand, two worlds, one paper plane */
const SPLIT_STAND: NewsPhoto = {
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 110, '1').rect(0, 0, 360, 12, '0').rect(0, 11, 360, 1, '4');
    for (let x = 12; x < 360; x += 48) c.rect(x, 5, 24, 3, 'a');
    // every second row in the colours of its half
    const lane = poly([[176, 12], [232, 12], [216, 110], [132, 110]]);
    for (let y = 17; y < 106; y += 10) {
      if (y % 20 === 17) c.rect(0, y + 3, 188, 3, 'p').rect(188, y + 3, 172, 3, 'q');
      crowd(c, 0, y, 188, 6, 'PPS76', 51 + y, 58);
      crowd(c, 188, y, 172, 6, 'QQT76', 53 + y, 58);
    }
    // nobody's land
    c.fill(lane, '2');
    for (let y = 17, r = 0; y < 106; y += 10, r++) for (let x = 130 + (r % 2) * 3; x < 236; x += 11) if (lane.has(x - 1, y) && lane.has(x + 8, y + 6)) c.rect(x, y, 8, 4, '4').rect(x, y + 4, 8, 2, '3');
    for (const [x, y] of [[204, 35], [196, 55], [188, 75], [178, 95]] as const) mini(c, x, y, 'keeper');
    // a few small flags on both sides, edged so that a black stripe does not sink into the crowd
    for (const [x, y] of [[24, 32], [70, 58], [40, 84]] as const) f.rect(x, y - 1, 15, 10, '5').rect(x, y, 1, 13, '7').rect(x + 1, y, 13, 8, 'P').rect(x + 1, y + 3, 13, 2, 'S');
    for (const [x, y] of [[330, 38], [286, 62], [322, 86]] as const) f.rect(x, y - 1, 15, 10, '5').rect(x, y, 1, 13, '7').rect(x + 1, y, 13, 8, 'Q').rect(x + 5, y, 4, 8, 'T');
    c.rect(0, 108, 360, 2, '6').rect(0, 110, 360, 12, '0');
    for (let x = 6; x < 130; x += 32) c.rect(x - 1, 108, 30, 13, '5').rect(x, 108, 28, 12, 'P').rect(x + 10, 108, 8, 12, 'S');
    for (let x = 222; x < 360; x += 32) c.rect(x - 1, 108, 30, 13, '5').rect(x, 108, 28, 12, 'Q').rect(x, 112, 28, 4, 'T');
    c.rect(0, 122, 360, 22, 'h').rect(0, 122, 360, 2, 'G').rect(0, 136, 360, 1, '7');
    // the plane and its way
    for (const [x, y] of [[100, 58], [110, 52], [121, 47], [133, 44], [145, 43]] as const) f.rect(x, y, 5, 2, '8');
    f.art(155, 38, PAPER_PLANE);
    for (let i = 0; i < 9; i++) f.rect(scatter(i, 3, 356), 100 + scatter(i, 9, 40), 3, 2, '7');
  }),
};

/** a match below, and everyone looks at the other one; the old man has brought his radio */
const PHONES_STAND: NewsPhoto = {
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 18], ['v', 13], ['x', 11]]);
    lamps(c, 52, 6, 34);
    lamps(c, 282, 6, 34);
    c.rect(0, 40, 360, 104, '1').fill(poly([[0, 26], [70, 36], [290, 36], [360, 26], [360, 44], [0, 44]]), '1');
    crowd(c, 0, 40, 360, 16, 'P654', 61, 40);
    for (let i = 0; i < 34; i++) c.rect(scatter(i, 13, 356), 40 + scatter(i, 17, 16), 2, 2, 'a');
    // the pitch, far down
    c.fill(poly([[74, 58], [286, 58], [350, 112], [10, 112]]), 'H').fill(poly([[116, 58], [158, 58], [146, 112], [78, 112]]), 'G').fill(poly([[200, 58], [243, 58], [282, 112], [214, 112]]), 'G');
    c.line(74, 58, 10, 112, '7').line(286, 58, 350, 112, '7').rect(74, 58, 212, 1, '7').rect(180, 58, 1, 54, '7');
    mini(c, 150, 76, 'ours', 'run'); mini(c, 200, 72, 'theirs', 'run', true); mini(c, 116, 86, 'theirs'); mini(c, 228, 82, 'ours');
    // rail and steps of the upper tier
    c.rect(0, 112, 360, 32, '3').rect(0, 112, 360, 2, '6').rect(0, 118, 360, 1, '5').rect(0, 128, 360, 2, '2');
    for (let x = 12; x < 360; x += 48) c.rect(x, 112, 2, 16, '6');
    heads(f, [[24, 100], [70, 108], [118, 98], [164, 108], [256, 98], [306, 108], [346, 100]]);
    // what they look at: the table or the other match
    const phone = (x: number, y: number, show: 'table' | 'match', side: 1 | -1) => {
      f.rect(x - 1, y - 1, 12, 17, '0').rect(x, y, 10, 14, show === 'table' ? '8' : 'H');
      if (show === 'table') f.rect(x + 1, y + 1, 8, 3, 'y').rect(x + 1, y + 6, 8, 1, '5').rect(x + 1, y + 8, 6, 1, '5').rect(x + 1, y + 10, 7, 1, '5');
      else f.rect(x + 5, y, 1, 14, '7').rect(x + 2, y + 4, 2, 2, 'P').rect(x + 7, y + 8, 2, 2, 'Q').rect(x, y, 10, 2, '2');
      f.rect(x + 5 - side * 5 - 4, y + 9, 8, 6, '0').rect(x + 5 - side * 9 - 5, y + 13, 10, 7, '0');
    };
    phone(41, 104, 'table', 1); phone(91, 110, 'match', 1); phone(139, 102, 'table', 1); phone(184, 112, 'table', 1); phone(281, 104, 'match', -1); phone(320, 106, 'table', -1);
    // cap, radio, aerial
    heads(f, [[216, 92]]);
    f.rect(209, 89, 15, 5, 'f').rect(211, 87, 11, 2, 'f').rect(205, 93, 8, 2, 'e').rect(223, 95, 15, 11, '0').rect(224, 96, 13, 9, 'b').rect(225, 98, 5, 5, 'd').rect(232, 98, 4, 2, 'a').line(236, 95, 250, 66, '8').rect(249, 64, 3, 3, '8').rect(227, 105, 7, 20, '0');
  }, [['hero-pixel-twinkle-slow', (c) => { for (let i = 0; i < 18; i++) c.rect(scatter(i, 23, 356), 40 + scatter(i, 27, 15), 2, 2, '8'); }]]),
};

export const DERBY_PHOTOS = {
  bus_night: BUS_NIGHT,
  captains_toss: CAPTAINS_TOSS,
  slide_duel: SLIDE_DUEL,
  air_duel: AIR_DUEL,
  old_town: OLD_TOWN,
  pub_screen: PUB_SCREEN,
  giant_flag: GIANT_FLAG,
  smoke_end: SMOKE_END,
  flag_wave: FLAG_WAVE,
  split_stand: SPLIT_STAND,
  phones_stand: PHONES_STAND,
} as const satisfies Record<string, NewsPhoto>;
