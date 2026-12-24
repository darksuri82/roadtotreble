import { PixelCanvas, box, capsule, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import { BALL, HOUSE, PHOTO_H, PHOTO_W, bands, crowd, photoArt, pitch } from '../../../common/newsPhotos/photoKit';
import type { ChroniclePicture } from '../pictureTypes';

type Draw = (c: PixelCanvas) => void;

/** paints something on a sheet of its own and lays it down with an edge of one dot around it */
function edged(c: PixelCanvas, draw: Draw, ink = '0'): void {
  const own = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(own);
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++)
      if (!own.at(x, y) && (own.at(x - 1, y) || own.at(x + 1, y) || own.at(x, y - 1) || own.at(x, y + 1))) c.px(x, y, ink);
  c.blit(own, 0, 0);
}

/** a dark figure with the light on one side of its outline (-1 left, 1 right) and on top */
function backlit(c: PixelCanvas, draw: Draw, rim: string, side: -1 | 1): void {
  const own = new PixelCanvas(PHOTO_W, PHOTO_H);
  draw(own);
  c.blit(own, 0, 0);
  const lit = (x: number, y: number) => own.at(x, y) === '0' && (!own.at(x + side, y) || (!own.at(x, y - 1) && own.at(x - side, y) !== ''));
  for (let y = 0; y < PHOTO_H; y++)
    for (let x = 0; x < PHOTO_W; x++) {
      if (!lit(x, y)) continue;
      // no single dots along a slope
      if ([-1, 0, 1].some((i) => lit(x + i, y - 1) || lit(x + i, y + 1)) || lit(x - 1, y) || lit(x + 1, y)) c.px(x, y, rim);
    }
}

/** a helper: a dark shape with a thin line of light on his left */
function helper(c: PixelCanvas, s: Shape, rim = '4'): void {
  c.fill(s, '0');
  for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) if (s.has(x, y) && (!s.has(x - 1, y) || (!s.has(x, y - 1) && s.has(x + 1, y)))) c.px(x, y, rim);
}

/** single bricks in a wall, only every third one shows */
function bricks(c: PixelCanvas, x: number, y: number, w: number, h: number, ink: string, salt = 4): void {
  for (let j = 0; j * 8 < h; j++)
    for (let i = 0; i * 20 < w; i++) if (scatter(i + j * 24, salt, 100) < 30) c.rect(x + i * 20 + (j % 2) * 10, y + j * 8, 14, 4, ink);
}

/** the caretaker has his coat on and his hand on the main lever: one mast is off already, and then that goal */
const SWITCH_ROOM: ChroniclePicture = {
  label: '조명 스위치 앞에서 멈춘 관리인과 창밖에서 달리는 선수',
  when: (s) => s.minute !== undefined,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 126, 'c');
    bricks(c, 4, 6, 340, 118, 'd');
    c.rect(0, 0, 360, 5, '0').rect(0, 126, 360, 18, 'd').rect(0, 122, 360, 4, '0');
    // the ground through the hatch
    c.rect(194, 20, 156, 86, '0').rect(198, 24, 148, 78, '1');
    c.rect(198, 42, 148, 16, '2');
    crowd(c, 198, 43, 148, 14, '654654y', 5, 40);
    c.rect(198, 57, 148, 5, '4').rect(198, 61, 148, 1, '0');
    c.rect(198, 62, 148, 40, 'G');
    for (let i = 0; i < 4; i++) c.rect(210 + i * 40, 62, 20, 40, 'H');
    c.rect(198, 72, 148, 1, '7');
    // the mast that is off, and its corner of the grass
    c.rect(213, 36, 3, 26, '0').rect(204, 27, 21, 10, '0').rect(316, 36, 3, 26, '0').rect(307, 27, 21, 10, '0');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) c.rect(206 + i * 5, 29 + j * 4, 3, 3, '3').rect(309 + i * 5, 29 + j * 4, 3, 3, 'a');
    c.tint(poly([[198, 42], [246, 42], [262, 102], [198, 102]]), { G: '1', H: '1', 7: '4', 4: '2', 6: '3', 5: '3', y: '3' });
    // the frame of the hatch
    f.rect(194, 20, 156, 4, '5').rect(194, 20, 4, 86, '5').rect(346, 20, 4, 86, '4').rect(190, 102, 164, 5, '6').rect(190, 107, 164, 2, '0');
    // the board with the levers: the first one is down
    c.rect(18, 44, 96, 66, '0').rect(20, 46, 92, 62, '3').rect(20, 46, 92, 2, '5');
    for (let i = 0; i < 4; i++) {
      const x = 28 + i * 22;
      c.rect(x, 50, 6, 5, '0').rect(x + 1, 51, 4, 3, i ? 'y' : '1').rect(x + 1, 60, 4, 42, '0');
      if (i < 3) c.rect(x - 1, i ? 62 : 90, 8, 10, '0').rect(x, i ? 63 : 91, 6, 8, 'r').rect(x + 1, i ? 72 : 84, 4, 7, '6');
    }
    // the clock
    c.rect(36, 12, 62, 26, '0').rect(37, 13, 60, 24, '5').rect(39, 15, 56, 20, '0');
    // light from the hatch on the floor
    c.fill(poly([[214, 126], [340, 126], [318, 144], [172, 144]]), 'e');
    // the caretaker
    f.rect(92, 60, 10, 12, '0').rect(93, 61, 8, 10, 'r');
    backlit(f, (o) => {
      o.fill(oval(160, 48, 11, 11), '0').rect(170, 47, 4, 4, '0').rect(150, 33, 21, 8, '0').rect(152, 31, 16, 3, '0').rect(168, 38, 11, 3, '0').rect(155, 57, 10, 8, '0');
      o.fill(poly([[146, 63], [174, 63], [181, 72], [184, 144], [136, 144], [139, 70]]), '0');
      o.fill(join(capsule(147, 70, 6, 128, 82, 5), capsule(128, 82, 5, 104, 70, 4)), '0').rect(92, 65, 13, 7, '0');
    }, '6', 1);
    f.line(166, 64, 146, 100, 'f', 3).rect(130, 99, 26, 22, '0').rect(131, 100, 24, 20, 'f').rect(131, 100, 24, 8, 'b').rect(141, 106, 5, 5, '0');
  }, [['hero-pixel-twinkle', (m) => m.rect(278, 48, 2, 2, '8').rect(332, 52, 2, 2, '8').rect(262, 45, 2, 2, '8')]]),
  clock: { x: 66, y: 25, dot: 3 },
  people: [{ who: 'star', shirt: 'own', x: 298, footY: 97, action: 'celebrate_point_sky', frame: 5, view: 1, faceMood: 'joy' }],
};

/** a scoreboard house by day: the old man hangs out of its hatch, and only his trousers are still on duty */
const HATCH_MAN: ChroniclePicture = {
  label: '점수판 창문으로 몸을 내밀고 만세 부르는 관리인과 두 팔 벌려 달리는 선수',
  when: (s) => s.minute !== undefined && !s.away && !s.neutral,
  art: photoArt((c) => {
    bands(c, 0, [['3', 20], ['4', 34], ['5', 20]]);
    for (const [x, y, w] of [[26, 18, 62], [98, 9, 40]] as const) c.rect(x, y, w, 4, '6').rect(x + 10, y - 3, w - 26, 3, '6');
    for (let i = 0; i < 14; i++) c.fill(oval(i * 28 - 2, 74 - scatter(i, 4, 7), 19, 13), i % 2 ? 'g' : 'h');
    c.rect(0, 74, 360, 10, '3').rect(0, 74, 360, 2, '6');
    for (let x = 6; x < 360; x += 22) c.rect(x, 74, 2, 10, '6');
    pitch(c, 84, 60, 'Gh', 80);
    // the house on its legs
    for (const x of [224, 262, 306]) c.rect(x, 74, 5, 36, '6').rect(x + 4, 74, 2, 36, '4').rect(x - 2, 109, 26, 2, 'g');
    c.line(228, 78, 262, 104, '5', 2).line(267, 104, 306, 78, '5', 2);
    c.rect(214, 24, 104, 50, '6').rect(312, 24, 6, 50, '5').rect(214, 72, 104, 3, '4');
    for (let y = 31; y < 72; y += 8) c.rect(214, y, 104, 1, '5');
    c.fill(poly([[204, 26], [224, 5], [308, 5], [328, 26]]), 'c').rect(204, 25, 124, 2, 'd').rect(224, 5, 84, 2, 'v');
    // clock and hatch
    c.rect(252, 33, 60, 32, 'e').rect(253, 34, 58, 30, '0');
    c.rect(216, 32, 34, 34, 'e').rect(218, 34, 30, 30, '1');
    for (let x = 222; x < 312; x += 12) c.rect(x, 27, 3, 3, 'y');
    // he hangs out of it with both arms in the air
    edged(c, (o) => o.fill(join(capsule(197, 46, 4, 199, 30, 3.5), capsule(199, 30, 3.5, 195, 16, 3)), '8').rect(191, 9, 7, 6, 'x'));
    edged(c, (o) => o.fill(capsule(220, 54, 8, 197, 47, 8), '8'));
    c.line(203, 40, 214, 46, 'y', 2).line(198, 45, 214, 53, 'y', 2);
    edged(c, (o) => {
      const seat = poly([[216, 45], [226, 44], [238, 47], [247, 53], [247, 64], [212, 64]]);
      o.fill(seat, '4').fill({ ...seat, has: (x, y) => seat.has(x, y) && seat.has(x, y - 2) }, '3');
    });
    edged(c, (o) => {
      o.rect(181, 42, 8, 5, 'x').fill(oval(181, 35, 7, 7.5), 'x').rect(171, 35, 4, 3, 'x').rect(174, 38, 7, 2, '7').rect(172, 39, 5, 2, '7').rect(179, 40, 3, 1, '7');
      o.fill(poly([[174, 32], [176, 25], [186, 25], [190, 33]]), '2').rect(167, 31, 11, 2, '2');
    });
    edged(c, (o) => o.fill(join(capsule(195, 51, 4, 172, 51, 3.5), capsule(172, 51, 3.5, 161, 33, 3)), '8').rect(156, 26, 7, 6, 'x'));
    c.rect(211, 64, 41, 3, 'f').rect(211, 67, 41, 1, '0');
    // lines and the flag
    c.rect(0, 112, 360, 2, '7').rect(146, 78, 2, 36, 'y').fill(poly([[148, 78], [166, 83], [148, 89]]), 'r');
    c.fill(oval(104, 135, 26, 3), 'g');
  }),
  clock: { x: 280, y: 49, dot: 4 },
  people: [{ who: 'star', shirt: 'own', x: 84, footY: 135, action: 'celebrate_airplane', frame: 2, view: 1, flip: true, faceMood: 'joy' }],
};

const BOOT = ['.000........', '08880.......', '0888800.....', '088888800...', '08888888800.', '07777777770.', '.0.00.00.00.'];

const MOUSE = ['.........66.', '..66666.666.', '.6666666666.', '666666666066', '666666666668', '.66666666...', '6..6..6.....'];

/** one minute to twelve: he comes down the palace steps, his coach is half a pumpkin already */
const MIDNIGHT_STAIRS: ChroniclePicture = {
  label: '자정 직전 궁전 계단을 공과 함께 뛰어 내려오는 선수',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['1', 34], ['2', 44], ['3', 66]]);
      for (let i = 0; i < 16; i++) c.rect(scatter(i, 3, 260), scatter(i, 8, 54), 1 + (i % 5 === 0 ? 1 : 0), 1, '6');
      // the moon and the clock tower
      c.fill(oval(122, 40, 31, 31), 'a').fill(oval(134, 30, 5, 5), 'y').fill(oval(108, 54, 4, 4), 'y');
      for (let i = 0; i < 9; i++) c.rect(i * 26, 96 - scatter(i, 5, 14), 22, 50, '1').fill(poly([[i * 26 - 3, 97 - scatter(i, 5, 14)], [i * 26 + 11, 86 - scatter(i, 5, 14)], [i * 26 + 25, 97 - scatter(i, 5, 14)]]), '1');
      c.rect(108, 26, 28, 90, '0').fill(poly([[104, 27], [122, 2], [140, 27]]), '0').rect(104, 48, 36, 3, '0');
      c.fill(oval(122, 37, 10, 10), '7').fill(oval(122, 37, 8, 8), '8').rect(121, 30, 2, 8, '0').line(119, 31, 121, 38, '0');
      // the palace
      c.rect(262, 0, 98, 144, '4').rect(262, 0, 3, 60, '6');
      for (const x of [272, 340]) c.rect(x, 0, 12, 60, '6').rect(x + 9, 0, 3, 60, '5').rect(x - 2, 55, 16, 5, '7');
      c.fill(join(oval(312, 20, 21, 20), box(291, 20, 42, 40)), '3').fill(join(oval(312, 20, 18, 17), box(294, 20, 36, 40)), 'y').rect(311, 4, 2, 56, 'b').fill(join(oval(312, 20, 11, 10), box(301, 20, 22, 40)), 'a').rect(311, 10, 2, 50, 'y');
      // ten steps, the light of the door on the upper ones
      c.rect(262, 60, 98, 84, '5').rect(256, 60, 104, 3, '8').rect(256, 63, 104, 2, '4');
      for (let i = 0; i < 10; i++) {
        const x = 239 - i * 17;
        const y = 67 + i * 7;
        c.rect(x, y, 122 + i * 17, 144 - y, '5').rect(x - 2, y, 20, 3, i < 3 ? '8' : '7').rect(x, y + 3, 17, 1, '4');
      }
      c.fill(poly([[86, 144], [262, 72], [360, 72], [360, 144]]), '4').fill(poly([[104, 144], [262, 80], [360, 80], [360, 144]]), '3');
      c.rect(0, 137, 100, 7, '1').rect(0, 137, 100, 1, '4');
      
      // the coach: a wheel and a lamp on the left, a pumpkin on the right
      edged(f, (o) => {
        o.fill(oval(44, 113, 31, 23), 'x').fill(oval(44, 113, 21, 23), 'o').fill(oval(44, 113, 9, 23), 'x');
        o.rect(42, 84, 5, 7, 'H').rect(45, 82, 5, 4, 'H');
      });
      edged(f, (o) => o.art(84, 134, MOUSE));
      edged(f, (o) => o.rect(24, 98, 20, 30, 'c').rect(27, 101, 14, 13, 'y').rect(24, 98, 20, 2, 'b').rect(40, 118, 2, 2, 'y'));
      f.rect(8, 120, 10, 3, 'b');
      const wheel = oval(20, 128, 11, 11);
      f.fill(wheel, '0').fill(oval(20, 128, 10, 10), 'y').fill(oval(20, 128, 7.5, 7.5), '1').rect(19, 119, 2, 18, 'y').rect(11, 127, 18, 2, 'y').fill(oval(20, 128, 2.5, 2.5), 'b');
      f.art(173, 87, BALL);
      c.art(239, 60, BOOT);
      for (const x of [226, 290]) c.fill(join(oval(x + 17, 124, 17, 14), box(x, 124, 34, 20)), '2').fill(join(oval(x + 18, 124, 14, 11), box(x + 4, 124, 28, 20)), '1');
    }),
    palette: { ...HOUSE, o: '#cf7a34' },
  },
  people: [{ who: 'star', shirt: 'own', x: 200, footY: 88, action: 'dribble_run', frame: 2, view: 1, flip: true, faceMood: 'determined', shadow: false }],
};

/** first light over the village: somebody has crowed already, the cock takes it badly, and one neighbour doubts his clock */
const BARN_ROOSTER: ChroniclePicture = {
  label: '새벽 지붕 위에서 수탉보다 먼저 마을을 깨운 선수와 창밖으로 내민 자명종',
  art: photoArt((c) => {
    bands(c, 0, [['u', 30], ['v', 34], ['x', 40]]);
    c.rect(40, 16, 70, 3, 'v').rect(60, 13, 36, 3, 'v').rect(280, 24, 60, 3, 'v');
    c.fill(oval(148, 92, 17, 17), 'y').fill(oval(148, 92, 13, 13), 'a');
    for (const [x, y, rx] of [[70, 100, 90], [210, 98, 80], [330, 98, 70]] as const) c.fill(oval(x, y, rx, 12), 'c');
    c.rect(0, 98, 360, 46, '1');
    // two houses, one light after the other
    c.rect(-4, 82, 62, 62, '2').fill(poly([[-12, 84], [14, 56], [40, 56], [66, 84]]), '1').rect(20, 46, 8, 14, '1');
    c.rect(74, 100, 52, 44, '2').fill(poly([[66, 102], [88, 80], [114, 80], [134, 102]]), '1');
    for (const [x, y, w, h] of [[20, 90, 18, 20], [8, 124, 18, 20], [79, 110, 18, 20]] as const) c.rect(x - 2, y - 2, w + 4, h + 4, '3').rect(x, y, w, h, 'y').rect(x + (w >> 1) - 1, y, 2, h, '3');
    c.rect(36, 120, 16, 24, '1');
    // the shutters fly open
    for (const [ax, bx] of [[18, 8], [39, 49]] as const) {
      edged(c, (o) => o.fill(poly([[ax, 88], [bx, 92], [bx, 115], [ax, 111]]), '5'));
      for (let y = 94; y < 110; y += 4) c.rect(Math.min(ax, bx) + 2, y, 7, 1, '2');
    }
    // it cannot be that late: an arm in a nightshirt, and the alarm clock at the end of it
    const sleeve = join(capsule(80, 126, 4, 104, 126, 4), capsule(104, 126, 4, 114, 123, 4));
    edged(c, (o) => o.fill({ ...sleeve, has: (x, y) => x > 79 && sleeve.has(x, y) }, '7'));
    edged(c, (o) => o.fill(oval(113, 100, 4, 3.5), 'y').fill(oval(126, 100, 4, 3.5), 'y').rect(119, 96, 1, 6, '7').rect(117, 95, 5, 2, '7'));
    edged(c, (o) => o.fill(oval(119.5, 110, 9, 9), 'r'));
    c.fill(oval(119.5, 110, 7, 7), '8').rect(119, 105, 1, 6, '0').rect(119, 110, 4, 1, '0');
    edged(c, (o) => o.rect(114, 118, 10, 7, 'x').rect(117, 118, 1, 4, 'v').rect(120, 118, 1, 4, 'v'));
    // the barn
    c.fill(poly([[172, 88], [360, 88], [360, 144], [146, 144]]), '2');
    for (let j = 0; j < 4; j++) c.rect(167 - j * 5, 98 + j * 12, 220, 2, '1');
    c.rect(168, 86, 192, 4, '4').rect(168, 86, 192, 1, 'x');
    // the hens have opened their hatch to see him
    c.fill(poly([[242, 114], [265, 101], [288, 114]]), '0').fill(poly([[245, 113], [265, 102], [285, 113]]), '3').rect(248, 113, 34, 24, '3').rect(251, 115, 28, 20, 'y').rect(246, 135, 38, 3, '4');
    for (const x of [257, 270]) c.rect(x, 121, 6, 6, '0').rect(x - 1, 126, 9, 9, '0').rect(x - 3, 123, 3, 2, 'x').rect(x + 1, 118, 4, 3, 'r').px(x + 1, 122, 'a');
    edged(c, (o) => {
      // tail, body, neck, head
      o.fill(join(capsule(300, 74, 4, 314, 58, 4), capsule(314, 58, 4, 320, 64, 3)), 'h').fill(join(capsule(300, 76, 4, 316, 68, 4), capsule(316, 68, 3, 320, 76, 3)), 'H');
      o.fill(oval(294, 74, 12, 8), 'f').fill(capsule(287, 72, 6, 282, 58, 4), 'b').fill(oval(281, 55, 5, 5), 'b').fill(oval(298, 73, 7, 5), 'e');
      o.rect(277, 47, 3, 4, 'r').rect(281, 45, 3, 6, 'r').rect(285, 47, 3, 4, 'r').rect(276, 60, 3, 5, 'r');
      o.fill(poly([[277, 53], [268, 50], [277, 56]]), 'y').fill(poly([[277, 57], [270, 61], [277, 60]]), 'y').rect(279, 54, 2, 2, '0').rect(278, 52, 4, 1, '0');
      o.rect(290, 81, 2, 5, 'y').rect(287, 85, 6, 1, 'y').rect(298, 81, 2, 5, 'y').rect(295, 85, 6, 1, 'y');
    });
  }),
  people: [{ who: 'star', shirt: 'own', x: 226, footY: 87, action: 'react_arms_appeal', frame: 4, view: 3, faceMood: 'shout', shadow: false }],
};

/** closing time in the pie kiosk: the shutter stops where it is, and the last pie may wait */
const HALF_SHUTTER: ChroniclePicture = {
  label: '반쯤 내린 매점 셔터 틈으로 보이는 골 세리머니',
  art: photoArt((c, f) => {
    // the ground in the slot
    c.rect(0, 50, 360, 24, '3');
    crowd(c, 0, 56, 360, 16, '765465', 11, 44);
    c.rect(0, 74, 360, 6, '5').rect(0, 79, 360, 1, '0');
    pitch(c, 80, 64, 'GH', 72);
    c.rect(0, 88, 360, 1, '7');
    // the shutter
    c.rect(0, 0, 360, 54, '2');
    for (let y = 0; y < 54; y += 8) c.rect(0, y, 360, 1, '3').rect(0, y + 7, 360, 1, '0');
    c.rect(0, 54, 360, 5, '4').rect(0, 54, 360, 1, '6').rect(0, 59, 360, 1, '0').rect(268, 50, 28, 4, '0').rect(270, 51, 24, 2, '5');
    // the counter
    f.rect(0, 118, 360, 26, 'd').rect(0, 118, 360, 9, 'f').rect(0, 118, 360, 2, 'b').rect(0, 127, 360, 2, '0');
    // the cord, and the baker from behind, who has forgotten to pull it
    f.rect(52, 0, 2, 82, '7').rect(50, 81, 6, 6, '0').rect(51, 82, 4, 4, 'b');
    edged(f, (o) => {
      o.fill(join(capsule(70, 134, 8, 57, 106, 6), capsule(57, 106, 6, 53, 78, 5)), '5').fill(poly([[80, 122], [112, 122], [129, 130], [135, 144], [58, 144], [62, 130]]), '5');
      o.rect(47, 74, 12, 4, '6').rect(48, 64, 10, 10, 'x').rect(48, 67, 10, 1, 'v').rect(48, 70, 10, 1, 'v');
      o.rect(90, 114, 12, 8, 'x').rect(86, 121, 20, 3, '6');
    });
    f.line(76, 126, 71, 143, '3');
    // the strings of his apron cross on his back
    for (const [ax, bx] of [[83, 105], [107, 85]] as const) f.line(ax, 124, bx, 144, '7', 3);
    edged(f, (o) => {
      o.fill({ ...oval(96, 106, 11, 11), has: (x, y) => y < 116 && oval(96, 106, 11, 11).has(x, y) }, 'd').rect(83, 104, 3, 6, 'x').rect(106, 104, 3, 6, 'x');
      o.fill(join(oval(87, 84, 7, 6), oval(96, 81, 9, 8), oval(105, 84, 7, 6), box(85, 84, 22, 12)), '7').rect(85, 94, 22, 6, '6').rect(85, 94, 22, 1, '5');
      o.rect(92, 86, 2, 8, '6').rect(99, 86, 2, 8, '6');
    });
    // the last pie
    edged(f, (o) => o.fill({ ...oval(296, 114, 17, 13), has: (x, y) => y < 114 && oval(296, 114, 17, 13).has(x, y) }, 'b').rect(277, 112, 38, 3, 'y').rect(280, 115, 32, 3, 'f').rect(288, 106, 2, 4, 'e').rect(295, 104, 2, 4, 'e').rect(302, 106, 2, 4, 'e'));
    for (const [x, y] of [[287, 88], [296, 84], [305, 89]] as const) f.rect(x, y, 2, 4, '7').rect(x + 2, y + 4, 2, 4, '7').rect(x, y + 8, 2, 3, '7');
  }, [
    ['hero-pixel-twinkle', (m) => m.rect(150, 61, 3, 3, '8').rect(322, 65, 3, 3, '8')],
    ['hero-pixel-twinkle-delayed', (m) => m.rect(246, 66, 3, 3, '8').rect(118, 64, 3, 3, '8')],
  ]),
  people: [{ who: 'star', shirt: 'own', x: 204, footY: 114, action: 'celebrate_point_sky', frame: 4, view: 0, faceMood: 'joy' }],
};

const GLASS_X = 132;
/** half the width of the hourglass on a row; the neck is at 68 */
const waist = (y: number): number => 10 + 38 * Math.sqrt(1 - (1 - Math.min(1, Math.abs(y - 68) / 50)) ** 2);
const bulb = (top: number, end: number, less = 0): Shape => ({
  x0: GLASS_X - 50, x1: GLASS_X + 50, y0: top, y1: end - 1,
  has: (x, y) => y >= top && y < end && Math.abs(x + 0.5 - GLASS_X) <= waist(y + 0.5) - less,
});

/** time has nearly run out, and he sits in the neck of it like a cork */
const HOURGLASS_PLUG: ChroniclePicture = {
  label: '모래가 거의 다 떨어진 모래시계의 목을 몸으로 막은 선수',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, 'd');
    c.fill(oval(GLASS_X, 66, 128, 92), 'e');
    c.rect(0, 118, 360, 26, 'e').rect(0, 118, 360, 2, 'f').fill(oval(GLASS_X, 134, 100, 10), 'f');
    // the glass with the lamp behind it
    c.fill(bulb(12, 126), '7').fill(bulb(12, 126, 2), 'f').fill(oval(GLASS_X, 36, 34, 22), 'b');
    // the sand that is through
    c.fill({ ...bulb(94, 126, 2), has: (x, y) => bulb(94, 126, 2).has(x, y) && y > 98 + Math.abs(x - GLASS_X) * 0.34 }, 'y');
    c.tint({ ...bulb(94, 126, 2), has: (x, y) => bulb(94, 126, 2).has(x, y) && x - GLASS_X > 14 + (y - 98) * 0.3 }, { y: 'b' });
    // what he holds back
    f.fill({ ...bulb(56, 70, 2), has: (x, y) => bulb(56, 70, 2).has(x, y) && y > 70 - Math.abs(x - GLASS_X) * 0.34 }, 'y');
    f.fill({ ...bulb(12, 126), has: (x, y) => bulb(12, 126).has(x, y) && !bulb(12, 126, 2).has(x, y) }, '7');
    f.rect(GLASS_X - 38, 22, 3, 18, '8').rect(GLASS_X - 38, 43, 3, 4, '8').rect(GLASS_X - 38, 96, 3, 8, '8');
    // top, foot and the two posts
    for (const y of [4, 126]) f.rect(GLASS_X - 62, y, 124, 9, '0').rect(GLASS_X - 61, y + 1, 122, 7, 'f').rect(GLASS_X - 61, y + 1, 122, 2, 'b');
    for (const x of [GLASS_X - 58, GLASS_X + 52]) f.rect(x, 13, 6, 113, '0').rect(x + 1, 13, 4, 113, 'f').rect(x + 1, 13, 1, 113, 'b');
    // one got past him
    f.rect(GLASS_X + 15, 88, 3, 3, 'a');
    // the whistle that has to wait
    edged(c, (o) => {
      o.fill(join(oval(256, 110, 22, 22), box(256, 88, 58, 17)), '6').fill(oval(256, 110, 13, 13), '5').fill(oval(256, 110, 9, 9), '3');
      o.rect(256, 88, 58, 3, '8').rect(268, 88, 12, 9, '0').rect(306, 88, 8, 17, '7').fill(oval(230, 98, 5, 5), 'b');
    });
    c.fill(oval(230, 98, 2, 2), 'e');
    c.line(226, 101, 214, 122, 'r', 3).line(214, 122, 226, 134, 'r', 3).line(226, 134, 330, 136, 'r', 3).line(330, 136, 360, 126, 'r', 3);
  }),
  people: [{ who: 'star', shirt: 'own', x: GLASS_X, footY: 84, action: 'react_innocent_palms', frame: 4, view: 3, faceMood: 'joy', shadow: false }],
};

/** somebody who has left the sofa, from behind: head, arms, legs, all in the air */
function jumper(c: PixelCanvas, x: number, y: number, legs: -1 | 1): void {
  c.fill(oval(x, y, 5.5, 5.5), '0').rect(x - 5, y + 6, 10, 12, '0');
  c.line(x - 6, y + 7, x - 10, y - 5, '0', 3).line(x + 4, y + 7, x + 8, y - 5, '0', 3).rect(x - 11, y - 8, 4, 4, '0').rect(x + 8, y - 8, 4, 4, '0');
  c.rect(x - 5, y + 17, 4, 6, '0').rect(x + 1, y + 17, 4, 6, '0').rect(x + (legs > 0 ? 3 : -8), y + 21, 5, 3, '0');
}

const JUMPING_DOG = [
  '..............00.......',
  '..............000.00...',
  '00.............000000..',
  '000.............0000000',
  '.000............00000000',
  '..000..........000000000',
  '...00........00000000...',
  '....0000000000rrr000....',
  '....0000000000000rr.....',
  '....00000000000000......',
  '...0000000000000000.....',
  '..0000000..00000.000....',
  '..000.000....0000.000...',
  '.000..00......000.......',
  '000..00........000......',
  '....00..................',
];

/** nobody in this street sleeps: joy on the ground floor, a broom on the first */
const NEIGHBOUR_BROOM: ChroniclePicture = {
  label: '골이 터진 밤, 환하게 불 켜진 집과 화난 윗집',
  art: photoArt((c, f) => {
    // three fronts, the one in the middle a little lighter
    c.rect(0, 0, 360, 144, '2').rect(94, 0, 160, 132, 'c').rect(94, 0, 4, 132, '1').rect(250, 0, 4, 132, '1');
    bricks(c, 100, 2, 126, 130, 'd', 9);
    c.rect(94, 69, 160, 4, '4').rect(0, 66, 94, 3, '1').rect(254, 66, 106, 3, '1');
    for (const [x, y] of [[14, 20], [56, 20], [276, 20], [318, 20]] as const) c.rect(x - 2, y - 2, 30, 36, '3').rect(x, y, 26, 32, '0').rect(x + 12, y, 2, 32, '3').rect(x, y + 14, 26, 2, '3').rect(x - 4, y + 34, 34, 3, '4');
    // a door, and the bottles for the milkman
    c.rect(18, 80, 36, 52, '3').rect(20, 82, 32, 50, '0').rect(22, 84, 28, 48, '1').rect(44, 108, 3, 3, 'b').rect(14, 129, 44, 4, '4');
    for (const x of [62, 69]) c.rect(x, 124, 5, 9, '6').rect(x + 1, 121, 3, 3, '7');
    // upstairs
    c.rect(116, 14, 116, 46, '6').rect(119, 17, 110, 43, 'b').rect(112, 60, 124, 4, '4');
    c.tint({ ...oval(136, 36, 26, 24), has: (x, y) => x >= 119 && y >= 17 && y < 60 && oval(136, 36, 26, 24).has(x, y) }, { b: 'y' });
    c.rect(133, 40, 3, 12, '0').fill(poly([[126, 40], [130, 30], [139, 30], [143, 40]]), 'a').rect(126, 51, 17, 9, 'e');
    c.rect(150, 36, 3, 24, 'e').rect(153, 47, 34, 13, '3').rect(153, 47, 34, 2, '5').rect(154, 42, 11, 5, '8');
    // the broom, its handle comes down on the boards
    f.rect(218, 30, 3, 30, 'e').rect(217, 26, 5, 4, 'e').fill(poly([[216, 26], [223, 26], [226, 18], [213, 18]]), 'd');
    f.fill(oval(204, 33, 5.5, 5.5), '0').fill(poly([[199, 38], [210, 38], [214, 57], [194, 57]]), '0').rect(197, 57, 4, 3, '0').rect(207, 57, 4, 3, '0');
    f.line(208, 40, 219, 36, '0', 4).line(208, 46, 219, 46, '0', 4);
    f.fill(poly([[198, 31], [210, 31], [207, 22], [201, 22]]), '8').line(202, 23, 194, 30, '8', 3).rect(191, 31, 4, 4, 'r').rect(198, 30, 12, 2, 'r');
    f.rect(212, 57, 3, 2, 'a').rect(224, 57, 3, 2, 'a').rect(226, 52, 2, 3, 'a');
    // downstairs
    c.rect(107, 80, 134, 50, '6').rect(110, 83, 128, 47, 'y').rect(103, 130, 142, 3, '4');
    f.rect(188, 85, 48, 2, '0').rect(188, 85, 2, 35, '0').rect(234, 85, 2, 35, '0').rect(188, 118, 48, 3, '0').rect(184, 121, 54, 9, 'e').rect(184, 121, 54, 1, '0').rect(210, 122, 1, 8, '0').rect(205, 125, 3, 1, 'b').rect(213, 125, 3, 1, 'b');
    c.rect(188, 85, 48, 35, 'G').rect(190, 87, 44, 8, '2').rect(190, 110, 44, 1, '7');
    c.rect(114, 119, 66, 11, 'r').rect(114, 119, 66, 2, 'x').rect(146, 119, 1, 11, 'c');
    jumper(f, 123, 95, -1);
    jumper(f, 148, 92, 1);
    jumper(f, 173, 96, 1);
    // popcorn, and what comes off the ceiling
    f.fill(poly([[131, 101], [139, 98], [141, 107], [135, 110]]), 'r').line(134, 101, 137, 108, '8', 2);
    for (const [x, y] of [[135, 93], [134, 86], [121, 85], [160, 95], [160, 86], [171, 86], [182, 101], [112, 101]] as const) f.rect(x, y, 3, 3, '8').px(x + 2, y + 2, 'b');
    // the dog next door
    c.rect(280, 86, 40, 36, '3').rect(283, 89, 34, 30, 'b').rect(277, 122, 46, 3, '4');
    f.art(288, 93, JUMPING_DOG);
    // the pavement
    c.rect(0, 133, 360, 11, '3').rect(0, 133, 360, 1, '5').fill(poly([[112, 134], [238, 134], [252, 144], [98, 144]]), 'b').fill(poly([[283, 134], [317, 134], [325, 144], [275, 144]]), 'f');
  }),
  people: [{ who: 'star', shirt: 'own', x: 212, footY: 146, action: 'celebrate_point_sky', frame: 4, view: 3, faceMood: 'joy', shadow: false, within: [190, 87, 44, 31] }],
};

const FISH = ['....000......', '..00yyy00..00', '.0yyyyyyy00y0', '0y0yyyybyyyy0', '0yyyyyybyyyy0', '.0yyyyyyy00y0', '..00yyy00..00', '....000......'];
const SHOE = ['.0000......', '0bb70......', '0bbbb00....', '0bbbbbb000.', '0bbbbbbbyb0', '0bbbbbbbbb0', '0ff00ffffb0', '.00..00000.'];

/** the boat was going down; now he sits on the hole */
const CORK_BALL: ChroniclePicture = {
  label: '가라앉던 배의 구멍을 공으로 막은 선수',
  when: (s) => !!s.level,
  art: photoArt((c, f) => {
    bands(c, 0, [['u', 18], ['v', 24], ['x', 22]]);
    // the far shore and the bridge
    for (let i = 0; i < 9; i++) c.fill(oval(i * 46, 66, 30, 6 + scatter(i, 3, 5)), '2');
    const arches = join(oval(244, 66, 15, 14), oval(280, 66, 15, 14), oval(316, 66, 15, 14), oval(352, 66, 15, 14));
    c.fill({ ...box(222, 46, 138, 18), has: (i, j) => box(222, 46, 138, 18).has(i, j) && !arches.has(i, j) }, '1').rect(218, 44, 142, 3, '3');
    // the river, and a cut through it
    c.rect(0, 64, 360, 40, 'u').rect(0, 64, 360, 2, 'v');
    for (let i = 0; i < 20; i++) c.rect(scatter(i, 5, 350), 70 + scatter(i, 9, 30), 10 + scatter(i, 2, 14), 1, 'v');
    for (const [x, y, w] of [[30, 68, 26], [96, 71, 14], [150, 68, 18], [237, 68, 14], [273, 70, 12], [310, 68, 14], [48, 74, 12]] as const) c.rect(x, y, w, 1, 'x');
    c.rect(0, 104, 360, 40, '2').rect(0, 104, 360, 2, '6').rect(0, 106, 360, 5, '3');
    // the boat, cut open
    const hull = poly([[80, 100], [286, 92], [272, 118], [258, 128], [112, 128], [96, 119]]);
    const inner = poly([[86, 100], [280, 92], [266, 114], [254, 123], [115, 123], [101, 115]]);
    c.fill(hull, 'f').fill(inner, 'e').line(80, 99, 286, 91, 'b', 2);
    f.fill({ ...inner, has: (x, y) => y >= 113 && inner.has(x, y) }, '4').rect(100, 113, 166, 1, '7');
    f.art(196, 114, FISH);
    // the ball in the hole, and the last of the splash
    f.rect(148, 122, 28, 2, '0').rect(150, 124, 24, 5, '0');
    ball(f, 162, 122, 9);
    for (const [x, y, h] of [[138, 100, 4], [143, 92, 3], [186, 98, 4], [181, 90, 3], [134, 108, 3], [191, 107, 3]] as const) f.rect(x, y, 2, h, '7');
    for (const [x, y, w] of [[158, 134, 3], [167, 137, 2], [161, 140, 2]] as const) f.rect(x, y, w, w, '5');
    // his shoes hang from his hand by the laces and stay dry
    f.line(218, 89, 211, 95, '7').line(219, 89, 222, 97, '7').art(203, 94, SHOE, { flip: true }).art(219, 96, SHOE);
  }),
  people: [
    { who: 'star', shirt: 'own', x: 162, footY: 122, action: 'slip_sit_fall', frame: 4, view: 3, faceMood: 'joy', shadow: false },
    { who: 'manager', x: 244, footY: 120, side: true, flip: true, arm: 'point', shadow: false },
  ],
};

/** a musician in his cap with a plume, down to the chest */
function bandsman(c: PixelCanvas, x: number, y: number): void {
  backlit(c, (o) => {
    o.fill(oval(x, y, 7, 7), '0').rect(x - 3, y + 6, 6, 4, '0').fill(poly([[x - 9, y + 9], [x + 9, y + 9], [x + 13, y + 14], [x + 14, 90], [x - 14, 90], [x - 13, y + 14]]), '0');
    o.rect(x - 7, y - 8, 14, 7, '0').rect(x - 8, y - 2, 16, 2, '0');
  }, '4', 1);
  c.rect(x - 7, y - 4, 14, 2, 'Q').rect(x - 1, y - 15, 3, 8, 'R');
}

/** ready to blow, but nobody does */
function trumpet(c: PixelCanvas, x: number, y: number): void {
  edged(c, (o) => o.rect(x, y, 20, 2, 'y').fill(poly([[x + 18, y], [x + 26, y - 5], [x + 26, y + 7], [x + 18, y + 2]]), 'y').rect(x + 5, y + 2, 9, 4, 'b').rect(x + 7, y - 3, 1, 3, 'y').rect(x + 10, y - 3, 1, 3, 'y'));
}

/** a football as wide as twice r */
function ball(c: PixelCanvas, x: number, y: number, r: number): void {
  c.fill(oval(x, y, r, r), '0').fill(oval(x, y, r - 1, r - 1), '8').tint({ ...oval(x, y, r - 1, r - 1), has: (i, j) => oval(x, y, r - 1, r - 1).has(i, j) && !oval(x - 2, y - 2, r - 1, r - 1).has(i, j) }, { 8: '7' });
  c.fill(oval(x, y, r * 0.36, r * 0.36), '0');
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const at = (d: number): [number, number] => [Math.round(x + Math.sin(a) * d - 0.5), Math.round(y - Math.cos(a) * d - 0.5)];
    c.line(...at(r * 0.4), ...at(r * 0.7), '6').rect(...at(r * 0.8), 2, 2, '0');
  }
}

/** the outline of a shape, some dots thick */
function ringOf(c: PixelCanvas, outer: Shape, inner: Shape, ink: string): void {
  c.fill({ ...outer, has: (x, y) => outer.has(x, y) && !inner.has(x, y) }, ink);
}

const SPARROW = [
  '.......000...',
  '......0fff0..',
  '.....0ff0f00.',
  '0....0f77f0y0',
  '00..00f777000',
  '0f00ff777770.',
  '.0ffbbf7770..',
  '..00ffff70...',
  '....00000....',
  '.....0.0.....',
];

/** the home band had the victory tune ready; the biggest horn has swallowed the ball */
const TUBA_BALL: ChroniclePicture = {
  label: '상대 응원단의 튜바에 박힌 공과 지나가는 선수',
  when: (s) => !!s.away,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 96, '2');
    for (let j = 0; j < 4; j++) c.rect(0, 14 + j * 20, 360, 3, '1');
    crowd(c, 0, 2, 360, 76, 'QT65', 7, 12);
    // the band behind the front wall
    for (const [i, x] of [30, 120, 228, 262, 318, 350].entries()) bandsman(c, x, 52 + (i % 2) * 2);
    for (const x of [30, 120, 262]) trumpet(c, x + 4, 66);
    // the big horn round its man
    bandsman(c, 176, 66);
    ringOf(c, oval(176, 82, 24, 21), oval(176, 82, 18, 15), 'b');
    c.fill(capsule(197, 78, 4, 194, 52, 5), 'b').line(199, 78, 198, 54, 'y');
    edged(c, (o) => o.fill(oval(180, 35, 31, 29), 'y').fill(oval(180, 35, 28, 26), 'b').fill(oval(180, 35, 18, 17), 'f').fill(oval(180, 35, 12, 12), 'd'));
    ball(c, 180, 35, 10);
    for (const x of [152, 192]) c.rect(x, 78, 7, 7, '0').rect(x + 1, 79, 5, 5, 'x');
    // the wall and the grass
    c.rect(0, 88, 360, 13, 'q').rect(0, 88, 360, 2, 'R').rect(0, 100, 360, 1, '0');
    pitch(c, 101, 43, 'gh', 60);
    c.rect(0, 112, 360, 2, '7');
    // the conductor
    f.rect(48, 126, 44, 12, '0').rect(49, 127, 42, 3, 'f').rect(49, 130, 42, 7, 'e');
    backlit(f, (o) => {
      o.fill(oval(70, 58, 8, 8), '0').rect(66, 65, 8, 5, '0').fill(poly([[58, 69], [82, 69], [84, 100], [79, 108], [70, 98], [61, 108], [56, 100]]), '0');
      o.rect(62, 98, 7, 28, '0').rect(72, 98, 7, 28, '0').fill(join(capsule(60, 73, 4, 46, 66, 4), capsule(46, 66, 4, 42, 52, 3), capsule(80, 73, 4, 94, 66, 4), capsule(94, 66, 4, 98, 52, 3)), '0');
    }, '5', 1);
    f.rect(40, 46, 6, 6, 'x').rect(96, 46, 6, 6, 'x').line(99, 45, 118, 30, '8', 2);
    f.art(112, 19, SPARROW);
  }),
  people: [{ who: 'star', shirt: 'own', x: 290, footY: 134, action: 'mate_thumbs_up', frame: 2, view: 1, faceMood: 'joy' }],
};

/** white hair around the back of a bald head */
const WREATH = [
  '.............77...',
  '.............777..',
  '............7777..',
  '............77777.',
  '...........777777.',
  '..........7777777.',
  '.........77777777.',
  '........777777777.',
  '........777777777.',
  '......77777777777.',
  '.....77777777777..',
  '....77777777777...',
  '....7777777777....',
  '.....77777776.....',
  '......666666......',
];
const MOUSTACHE = ['...777777..', '.777777777.', '7777777777.', '7777....7..', '.77........'];

/** under the stand: the plate on the cup is still empty, and the engraver waits with his tool in the air */
const ENGRAVER_WAITS: ChroniclePicture = {
  label: '우승컵에 이름을 새기려다 창밖의 세리머니를 바라보는 세공사',
  when: (s) => !!s.neutral,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 110, '1');
    // the light of the lamp on the wall and the bench
    c.fill(poly([[164, 14], [200, 14], [292, 108], [92, 108]]), '2');
    // the old man behind it: a bald head, a wreath of white hair, a moustache, a loupe
    helper(c, join(oval(283, 60, 12, 12), oval(270.5, 63, 4.5, 3.5), box(278, 70, 10, 8), poly([[277, 76], [289, 76], [303, 82], [311, 92], [313, 108], [258, 108], [261, 90], [267, 81]])));
    c.art(280, 54, WREATH).art(266, 66, MOUSTACHE).rect(270, 45, 8, 8, '0').rect(271, 46, 6, 6, 'b').rect(270, 45, 2, 7, 'y');
    c.rect(0, 106, 360, 38, 'e').rect(0, 106, 360, 3, 'f').fill(oval(180, 124, 104, 15), 'f');
    c.rect(180, 0, 3, 8, '0').fill(poly([[174, 6], [190, 6], [204, 18], [160, 18]]), 'H').rect(160, 17, 44, 2, '0').rect(170, 19, 24, 3, 'a');
    // the round window and the match in it
    const pane = oval(62, 50, 31, 31);
    c.fill(oval(62, 50, 36, 36), '0').fill(oval(62, 50, 35, 35), '5').fill(oval(62, 50, 32, 32), '0').fill(pane, 'G');
    c.tint({ ...pane, has: (x, y) => y < 42 && pane.has(x, y) }, { G: '3' });
    c.tint({ ...pane, has: (x, y) => y < 30 && pane.has(x, y) }, { G: '1', 3: '1' });
    c.rect(36, 42, 52, 3, '6').rect(80, 26, 2, 16, '0').rect(76, 24, 10, 4, 'a').rect(38, 24, 10, 4, 'a').rect(42, 28, 2, 14, '0');
    // the cup on its side: mouth, bowl, stem, foot
    edged(c, (o) => ringOf(o, oval(158, 58, 23, 19), oval(158, 58, 18, 14), '7'));
    edged(c, (o) => {
      o.fill(poly([[126, 58], [178, 60], [200, 72], [212, 84], [212, 92], [200, 104], [178, 116], [126, 118]]), '6');
      o.fill(poly([[126, 62], [178, 64], [198, 75], [126, 76]]), '8').fill(poly([[126, 104], [200, 102], [178, 116], [126, 118]]), '5');
      o.rect(212, 84, 14, 8, '6').rect(212, 84, 14, 2, '8').fill(oval(217, 88, 5, 9), '7').fill(poly([[226, 82], [238, 66], [244, 66], [244, 112], [238, 112], [226, 94]]), '6').rect(238, 66, 6, 46, '7');
      o.fill(oval(126, 88, 10, 31), '7').fill(oval(126, 88, 7, 27), '4').fill(oval(128, 90, 4, 20), '3');
    });
    // his little hammer
    edged(f, (o) => o.rect(62, 128, 40, 3, 'b').rect(54, 123, 9, 13, '6').rect(54, 123, 9, 2, '8'));
    // the plate for the name
    edged(f, (o) => o.rect(142, 80, 42, 20, 'f').rect(142, 80, 41, 19, 'y').rect(143, 81, 40, 18, 'b').rect(145, 89, 2, 2, 'e').rect(179, 89, 2, 2, 'e').line(155, 95, 164, 86, 'y', 2).line(161, 95, 170, 86, 'y'), 'e');
    // one hand steadies the foot of the cup
    helper(f, join(capsule(302, 104, 7, 282, 114, 6), capsule(282, 114, 6, 254, 110, 4.5)));
    f.rect(242, 104, 10, 10, '0').rect(243, 105, 8, 8, 'x').rect(243, 109, 5, 1, 'v');
    // the other one holds the graver in the air
    helper(f, join(capsule(272, 90, 7, 257, 94, 6), capsule(257, 94, 6, 243, 63, 4.5)));
    edged(f, (o) => o.fill(capsule(219, 71, 1.4, 238, 54, 1.8), '7').rect(218, 71, 3, 2, '8').fill(capsule(243, 50, 3.4, 254, 40, 3.4), 'b').fill(capsule(253, 41, 3.6, 255, 39, 3.6), 'f'));
    f.rect(234, 48, 13, 12, '0').rect(235, 49, 11, 10, 'x').rect(235, 53, 6, 1, 'v');
  }),
  people: [{ who: 'star', shirt: 'own', x: 62, footY: 73, action: 'celebrate_knee_slide', frame: 4, view: 3, faceMood: 'joy' }],
};

export const LATE_HERO_PICTURES = {
  switch_room: SWITCH_ROOM,
  hatch_man: HATCH_MAN,
  midnight_stairs: MIDNIGHT_STAIRS,
  barn_rooster: BARN_ROOSTER,
  half_shutter: HALF_SHUTTER,
  hourglass_plug: HOURGLASS_PLUG,
  neighbour_broom: NEIGHBOUR_BROOM,
  cork_ball: CORK_BALL,
  tuba_ball: TUBA_BALL,
  engraver_waits: ENGRAVER_WAITS,
} as const satisfies Record<string, ChroniclePicture>;
