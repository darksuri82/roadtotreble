import { bands, HOUSE, mesh, photoArt } from '../../../common/newsPhotos/photoKit';
import { box, capsule, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import type { PixelCanvas, Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import type { ChroniclePicture } from '../pictureTypes';

/** a flat shape with a dark line round it */
function cut(c: PixelCanvas, shape: Shape, ink: string, edge = '0'): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (!shape.has(x, y) && (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1))) c.px(x, y, edge);
  c.fill(shape, ink);
}

const EGG = ['.....00.....', '....0SS0....', '...00SS00...', '..0PPPPPP0..', '.0PPPPPPPP0.', '.0PPPPPPPP0.', '0SSPSSPSSPS0', '0SSPSSPSSPS0', '.0888888870.', '088888888770', '088888888770', '088888887770', '.0888888770.', '055555555550', '055555555550', '.0555555550.', '..00555500..', '.0555555550.', '.0000000000.'];

/** the morning after: a hill of blanket, two shoes, two eyes over the sheet; somebody has put breakfast on the floor */
const BLANKET_HILL: ChroniclePicture = {
  label: '경기 다음 날 아침 이불 위로 두 눈만 내놓은 감독',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '3').rect(0, 106, 360, 3, '2');
    // drawn curtains, a strip of grey day between them
    c.rect(84, 4, 152, 3, 'f').rect(80, 3, 6, 5, 'b').rect(234, 3, 6, 5, 'b');
    c.rect(94, 8, 132, 78, '5');
    for (let i = 0; i < 11; i++) c.rect(94 + i * 12, 8, 4, 78, '4');
    c.fill(poly([[105, 8], [113, 8], [118, 86], [102, 86]]), '7');
    // the floor, and the door that is still ajar
    c.rect(0, 109, 360, 35, 'e');
    for (const y of [118, 130]) c.rect(0, y, 360, 1, 'd');
    c.rect(0, 22, 22, 90, '0').rect(0, 24, 8, 88, 'e').rect(10, 24, 10, 88, 'y').rect(20, 22, 3, 90, 'f');
    c.fill(poly([[10, 112], [20, 112], [150, 144], [66, 144]]), 'f');
    // headboard, mattress, legs
    c.rect(48, 100, 232, 14, '1').rect(56, 112, 6, 8, '0').rect(268, 112, 6, 8, '0');
    cut(c, join(box(278, 46, 8, 70), box(276, 43, 12, 4)), 'f');
    c.rect(52, 86, 226, 16, '6').rect(52, 86, 226, 2, '7').rect(52, 101, 226, 1, '0');
    cut(c, join(oval(256, 70, 21, 12), box(238, 72, 38, 14)), '7');
    c.rect(238, 82, 38, 4, '6');
    // bedside table
    c.rect(294, 88, 52, 32, '0').rect(295, 89, 50, 4, 'b').rect(297, 94, 46, 24, 'f').rect(316, 100, 8, 2, 'b').rect(297, 105, 46, 1, 'd').rect(298, 118, 4, 5, '0').rect(338, 118, 4, 5, '0');
    // the radio, gagged with a pillow
    c.rect(318, 46, 1, 22, '6').rect(317, 44, 3, 3, '7');
    c.rect(297, 70, 26, 19, '0').rect(298, 71, 24, 17, 'x').rect(300, 78, 12, 8, '0').rect(315, 79, 5, 5, 'a');
    for (const y of [79, 81, 83]) c.rect(301, y, 10, 1, 'b');
    cut(c, join(oval(310, 68, 17, 8), box(296, 65, 28, 9)), '7');
    c.rect(297, 74, 26, 1, '6').rect(308, 60, 2, 28, 'r').rect(304, 57, 4, 4, 'r').rect(310, 57, 4, 4, 'r');
    // the alarm clock looks at the wall
    c.fill(oval(329.5, 71.5, 3.5, 2.5), '6').fill(oval(341.5, 71.5, 3.5, 2.5), '6').rect(335, 69, 1, 4, '0').rect(333, 68, 5, 2, '6');
    c.rect(329, 86, 4, 3, '0').rect(338, 86, 4, 3, '0');
    cut(c, oval(335.5, 80, 8, 8), 'b');
    // the key that winds it up
    c.rect(330, 77, 11, 4, '0').rect(331, 78, 9, 2, '7').rect(334, 80, 3, 5, '0').rect(335, 80, 1, 4, '7');

    // the hill, up to the head on the pillow
    const hill = join(oval(150, 104, 76, 54), box(66, 84, 60, 20), poly([[196, 62], [214, 72], [234, 77], [275, 80], [275, 105], [190, 105]]));
    const blanket: Shape = { ...hill, y1: 106, has: (x, y) => y < 105 && hill.has(x, y) };
    cut(f, blanket, 'v');
    f.fill({ ...blanket, has: (x, y) => blanket.has(x, y) && x > 176 + (y - 50) * 0.35 }, 'u');
    for (const [ax, ay, bx, by] of [[104, 80, 92, 102], [138, 70, 130, 102], [170, 76, 174, 102]] as const) f.line(ax, ay, bx, by, 'u', 2);
    // the sheet turned over its edge, pulled up to his nose
    cut(f, poly([[226, 74], [275, 74], [275, 86], [226, 86]]), '7');
    // shoes, toes up
    for (const [x, y] of [[62, 59], [48, 63]] as const) {
      cut(f, poly([[x, y + 4], [x + 3, y], [x + 8, y], [x + 11, y + 4], [x + 11, y + 11], [x + 19, y + 13], [x + 19, y + 22], [x, y + 22]]), '1');
      cut(f, join(box(x - 3, y + 2, 2, 20), box(x - 5, y + 16, 4, 6)), 'b');
      f.rect(x + 4, y + 2, 2, 5, '7').rect(x + 8, y + 11, 4, 1, '6').rect(x + 10, y + 14, 4, 1, '6').rect(x + 1, y + 19, 9, 1, '3');
    }
    // breakfast
    f.fill(oval(116, 134, 32, 7), '0').fill(oval(116, 133, 30, 6), '7').fill(oval(116, 133, 22, 4), '6');
    f.art(121, 117, EGG);
    cut(f, join(box(94, 124, 18, 9), oval(99, 124, 6, 4), oval(107, 124, 6, 4)), 'b');
    f.rect(96, 125, 14, 6, 'a').rect(100, 126, 6, 3, 'y');
  }),
  people: [{ who: 'manager', x: 256, footY: 111, shadow: false, within: [232, 50, 44, 30] }],
};

/** the third time round: the car is clean, he stays in */
const THIRD_WASH: ChroniclePicture = {
  label: '세차장 안에서 나오지 않는 감독의 차',
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '1').rect(0, 118, 360, 26, '2');
      // the dark hall behind, lamps under the roof
      c.rect(84, 0, 192, 118, '2').rect(120, 14, 120, 104, '1');
      for (let y = 14; y < 118; y += 16) c.rect(84, y, 36, 1, '1').rect(240, y, 36, 1, '1');
      c.rect(0, 0, 360, 6, '0').rect(98, 6, 164, 5, 'w').rect(98, 8, 164, 1, 'z');
      // wet floor
      for (const [x, y, w] of [[40, 138, 40], [120, 140, 110], [270, 137, 50], [150, 136, 70]] as const) c.rect(x, y, w, 2, 'w');

      // car body
      c.rect(94, 130, 172, 5, '0');
      for (const x of [104, 226]) c.rect(x, 112, 30, 24, '0').rect(x + 4, 130, 22, 2, '3');
      cut(c, poly([[130, 32], [140, 26], [220, 26], [230, 32], [248, 80], [112, 80]]), 'p', '0');
      cut(c, poly([[98, 92], [106, 80], [254, 80], [262, 92], [264, 122], [96, 122]]), 'p', '0');
      // windscreen
      c.fill(poly([[136, 34], [224, 34], [240, 78], [120, 78]]), '0');
      c.fill(poly([[138, 36], [222, 36], [237, 77], [123, 77]]), '2');
      c.rect(148, 40, 64, 12, '4');
      // two seats, one of them empty
      for (const x of [146, 194]) {
        cut(c, join(box(x + 1, 55, 22, 22), box(x, 57, 24, 20)), '3');
        cut(c, join(box(x + 5, 43, 14, 7), box(x + 4, 44, 16, 5)), '3');
        c.rect(x + 7, 50, 2, 4, '0').rect(x + 15, 50, 2, 4, '0').rect(x + 5, 60, 1, 17, '2').rect(x + 18, 60, 1, 17, '2');
      }

      // the steering wheel, the dashboard
      for (let a = 0; a < 90; a++) f.rect(Math.round(206 + Math.cos((a / 90) * Math.PI) * 13), Math.round(80 - Math.sin((a / 90) * Math.PI) * 11), 3, 3, '0');
      f.rect(196, 70, 21, 1, '5');
      f.fill(poly([[118, 82], [123, 74], [237, 74], [242, 82]]), '0').rect(123, 74, 114, 1, '4');
      // the little sunflower that used to dance
      f.line(136, 66, 137, 53, 'H', 2).rect(139, 51, 6, 2, 'H').rect(138, 52, 2, 2, 'H').rect(145, 52, 2, 4, 'H').rect(132, 59, 4, 2, 'H').rect(131, 58, 2, 2, 'H').rect(138, 62, 3, 2, 'H');
      cut(f, poly([[131, 67], [142, 67], [140, 75], [133, 75]]), 'x');
      f.rect(131, 67, 11, 2, 'r');
      cut(f, join(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => oval(146.5 + Math.cos(i * 0.785) * 5.5, 61.5 + Math.sin(i * 0.785) * 5, 2.4, 2.4)), oval(146.5, 61.5, 5, 5)), 'y');
      f.fill(oval(146.5, 63.5, 4.5, 3.6), 'f').fill(oval(146.5, 64.5, 3, 2), 'd');
      // one little tree for every wash
      f.rect(172, 36, 18, 5, '0').rect(173, 37, 16, 3, '5');
      for (const [x, y, ink] of [[170, 47, 'H'], [178, 50, 'y'], [186, 46, 'z']] as const) f.rect(x + 2, 41, 1, y - 41, '0').rect(x + 2, y, 1, 1, ink).rect(x + 1, y + 1, 3, 2, ink).rect(x, y + 3, 5, 2, ink).rect(x + 1, y + 5, 3, 1, ink).rect(x, y + 6, 5, 2, ink).rect(x + 2, y + 8, 1, 2, 'f');
      // bonnet
      f.fill(poly([[98, 92], [106, 81], [254, 81], [262, 92]]), 'p').rect(106, 80, 148, 1, '0').rect(98, 92, 164, 1, '0').rect(98, 93, 164, 2, 'P').rect(136, 31, 88, 2, 'P');
      // lamps, grille, plate, bumper
      for (const x of [108, 238]) f.fill(oval(x + 7, 102, 9, 8), '0').fill(oval(x + 7, 102, 7, 6), 'a').rect(x + 3, 99, 4, 2, '8');
      f.rect(136, 98, 88, 9, '0').rect(138, 100, 84, 1, '5').rect(138, 103, 84, 1, '5').rect(94, 114, 172, 8, '0').rect(95, 115, 170, 2, '6').rect(162, 111, 36, 9, '0').rect(163, 112, 34, 7, '7').rect(168, 114, 24, 3, '4');
      // foam runs down
      const drips = [[132, 28, 12], [144, 28, 7], [216, 28, 9], [222, 28, 16], [110, 86, 14], [120, 86, 8], [246, 86, 10]] as const;
      const foam = join(
        ...([[128, 24, 30, 6], [150, 22, 40, 6], [186, 23, 38, 7], [104, 80, 26, 8], [232, 80, 24, 7]] as const).flatMap(([x, y, w, h]) => [oval(x + w * 0.25, y + h / 2, w * 0.3, h * 0.8), oval(x + w * 0.7, y + h / 2, w * 0.32, h * 0.7), box(x, y + h / 2, w, h / 2)]),
        ...drips.map(([x, y, h]) => box(x, y, 3, h)),
      );
      f.fill({ ...foam, y1: foam.y1 + 1, has: (x, y) => foam.has(x, y) || foam.has(x, y - 1) }, '5').fill(foam, '8');
      // the brushes
      for (const [x0, x1] of [[16, 86], [274, 344]] as const) {
        f.rect((x0 + x1) / 2 - 5, 0, 10, 8, '6').rect((x0 + x1) / 2 - 14, 126, 28, 5, '0');
        for (let y = 8; y < 128; y++) {
          const k = Math.floor(y / 3);
          const left = x0 - scatter(k, x0, 6);
          const right = x1 + scatter(k, x1, 6);
          for (let x = left; x < right; x++) f.px(x, y, x === left || x === right - 1 ? '0' : (y + Math.floor((x - x0) / 3)) % 28 < 15 ? 'u' : '2');
        }
      }
    }, [
      ['hero-pixel-twinkle', (m) => m.rect(214, 85, 9, 1, '8').rect(218, 81, 1, 9, '8')],
      ['hero-pixel-twinkle-delayed', (m) => m.rect(139, 86, 7, 1, '8').rect(142, 83, 1, 7, '8')],
    ]),
    palette: { ...HOUSE, w: '#1f6470', z: '#7cc4bd' },
  },
  people: [{ who: 'manager', x: 207, footY: 98, expression: 'grim', shadow: false, within: [140, 36, 82, 42] }],
};

/** a rolled newspaper: 25 wide, one end towards us */
function roll(c: PixelCanvas, x: number, y: number): void {
  cut(c, join(box(x + 4, y + 1, 19, 7), box(x + 4, y + 2, 20, 5)), '7');
  c.rect(x + 4, y + 6, 19, 2, '6').rect(x + 13, y + 1, 3, 7, 'r');
  for (const [dx, w] of [[9, 3], [17, 5]] as const) c.rect(x + dx, y + 2, w, 1, '4').rect(x + dx, y + 4, w, 1, '4');
  cut(c, oval(x + 4.5, y + 4.5, 3.5, 3.5), '8');
  c.rect(x + 3, y + 3, 3, 1, '5').rect(x + 5, y + 3, 1, 3, '5').rect(x + 3, y + 5, 2, 1, '5');
}

/** good boy: he has brought the paper, all four of them */
const LOYAL_NEWSPAPER: ChroniclePicture = {
  label: '신문을 물고 온 개와 소파 뒤로 숨은 감독',
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 104, 'e').rect(0, 98, 360, 6, 'd').rect(0, 104, 360, 40, 'd').rect(0, 104, 360, 1, '0');
    // the sun has found him
    c.fill(poly([[96, 0], [204, 0], [232, 62], [124, 62]]), 'b');
    c.fill(poly([[146, 0], [152, 0], [180, 62], [174, 62]]), 'e').fill(poly([[106, 24], [214, 24], [216, 29], [108, 29]]), 'e');
    // picture, lamp
    c.rect(24, 18, 52, 34, '0').rect(26, 20, 48, 30, 'f').rect(29, 23, 42, 24, '3').rect(29, 41, 42, 6, 'G');
    for (let i = 0; i < 5; i++) c.rect(33 + i * 7, 30, 4, 4, 'x').rect(32 + i * 7, 34, 6, 6, 'P').rect(33 + i * 7, 40, 4, 4, '1');
    c.rect(318, 40, 3, 74, '0').rect(308, 112, 23, 4, '0').fill(poly([[306, 20], [332, 20], [342, 42], [296, 42]]), '0').fill(poly([[307, 21], [331, 21], [340, 41], [298, 41]]), 'x');
    // carpet
    c.fill(poly([[50, 114], [330, 114], [356, 144], [22, 144]]), 'c').fill(poly([[62, 118], [318, 118], [322, 122], [57, 122]]), 'r');

    // the sofa stands in front of him
    cut(f, box(96, 62, 180, 34), 'G');
    f.rect(96, 62, 180, 2, 'H').rect(185, 64, 1, 28, '0');
    f.tint(poly([[124, 62], [232, 62], [244, 88], [136, 88]]), { G: 'H' });
    cut(f, box(102, 88, 168, 12), 'H');
    f.rect(185, 88, 1, 12, '0').rect(98, 100, 176, 12, 'G').rect(98, 100, 176, 1, '0').rect(98, 112, 176, 1, '0');
    for (const x of [84, 268]) {
      cut(f, join(box(x, 78, 20, 34), oval(x + 10, 78, 11, 7)), 'G');
      f.rect(x + 4, 74, 12, 1, 'H').rect(x + 3, 113, 5, 5, '0').rect(x + 12, 113, 5, 5, '0');
    }
    // three he fetched before
    for (const x of [72, 106, 140]) roll(f, x, 126);
    // the dog
    cut(f, join(capsule(232, 98, 8, 240, 124, 11), oval(244, 126, 13, 10), box(222, 100, 8, 36), oval(224, 88, 11, 9), box(206, 87, 16, 7), box(218, 132, 12, 4), box(234, 132, 16, 4)), 'y');
    f.fill(poly([[232, 100], [242, 104], [256, 124], [254, 136], [236, 136], [238, 118]]), 'b').rect(229, 112, 1, 24, '0').rect(230, 132, 5, 4, '0').rect(222, 100, 13, 3, 'r').rect(224, 103, 3, 3, 'a');
    f.fill(poly([[226, 80], [235, 82], [237, 96], [231, 99], [227, 92]]), 'b').rect(217, 84, 2, 3, '0').rect(204, 85, 4, 4, '0');
    f.rect(218, 92, 6, 6, 'y');
    roll(f, 198, 93);
    f.line(256, 125, 264, 112, '0', 5).line(257, 126, 264, 114, 'y', 3);
  }, [
    // it wags
    ['hero-pixel-twinkle', (m) => m.rect(252, 108, 2, 3, '6').rect(253, 106, 2, 2, '6').rect(255, 104, 3, 2, '6')],
    ['hero-pixel-twinkle-delayed', (m) => m.rect(271, 121, 2, 3, '6').rect(270, 124, 2, 2, '6').rect(267, 126, 3, 2, '6')],
  ]),
  people: [{ who: 'manager', x: 158, footY: 100, expression: 'dizzy_shock', shadow: false, within: [138, 36, 40, 28] }],
};

/** rain on the promenade, three men who do not talk; the telescope has seen enough as well */
const SEAFRONT_SHELTER: ChroniclePicture = {
  label: '비 오는 바닷가 쉼터에 말없이 앉은 세 사람',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['3', 14], ['4', 80], ['2', 50]]);
      // the hotels are closed for the winter
      for (const [x, y, w] of [[0, 30, 66], [66, 40, 40], [236, 26, 56], [292, 38, 68], [106, 22, 130]] as const) {
        c.rect(x, y, w, 70, '3').rect(x, y, w, 2, '2').rect(x + w - 1, y, 1, 70, '2');
        for (let j = 0; j < 3; j++) for (let i = 0; i < Math.floor((w - 8) / 16); i++) c.rect(x + 8 + i * 16, y + 8 + j * 17, 7, 10, '2');
      }
      c.rect(260, 51, 7, 10, 'y');
      // the shelter
      c.rect(98, 44, 146, 50, '1').rect(102, 48, 138, 40, '2');
      for (const x of [136, 171, 206]) c.rect(x, 46, 2, 46, '1');
      c.fill(poly([[108, 50], [118, 50], [104, 80], [104, 60]]), '3').fill(poly([[222, 48], [232, 48], [216, 86], [206, 86]]), '3');
      c.rect(104, 74, 134, 4, 'f').rect(104, 81, 134, 4, 'f').rect(104, 78, 134, 1, 'd').rect(104, 85, 134, 1, 'd');
      cut(c, poly([[88, 44], [106, 28], [236, 28], [254, 44]]), 'w');
      c.rect(106, 28, 130, 1, 'z').rect(88, 44, 166, 3, '7').rect(168, 22, 6, 6, 'w').rect(170, 19, 2, 3, '0');
      for (let x = 90; x < 252; x += 8) c.rect(x, 47, 4, 2, '7');

      // sea wall with its rail
      f.rect(0, 92, 360, 34, '2').rect(0, 91, 360, 1, '0').rect(0, 92, 360, 3, '5');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 13; i++) f.rect(i * 30 + (j % 2) * 15, 95 + j * 9, 1, 9, '1').rect(0, 103 + j * 9, 360, 1, '1');
      for (const [x0, x1] of [[0, 96], [246, 360]] as const) {
        f.rect(x0, 76, x1 - x0, 2, '6').rect(x0, 84, x1 - x0, 1, '6');
        for (let x = x0 + 6; x < x1; x += 22) f.rect(x, 74, 3, 18, '6');
      }
      for (const x of [96, 244]) f.rect(x, 46, 4, 46, '7').rect(x + 3, 46, 1, 46, '6');
      // the front of the shelter: they sit behind it
      f.rect(100, 82, 144, 10, 'w').rect(100, 81, 144, 1, '0').rect(100, 82, 144, 2, 'z');
      for (let x = 112; x < 244; x += 12) f.rect(x, 85, 1, 7, '1');
      // coin telescope, looking at the ground
      f.rect(282, 72, 6, 20, '0').rect(283, 72, 4, 20, '4').rect(278, 90, 14, 3, '0');
      cut(f, capsule(290, 60, 7, 276, 72, 7), '6');
      f.fill(capsule(290, 58, 4, 278, 68, 4), '7').fill(oval(273, 76, 5, 4), '0').rect(284, 62, 5, 5, 'r');
      // a deckchair, blown over: rails, sagging cloth, legs in the air
      f.line(318, 72, 336, 50, '0', 4).line(319, 72, 337, 50, 'b', 2).line(338, 66, 322, 48, '0', 4).line(339, 66, 323, 48, 'b', 2);
      const cloth = (from: number, to: number): Shape => ({ x0: 304, y0: 58, x1: 352, y1: 96, has: (x, y) => { const v = y - 78 + (x - 304) * 0.3; return x >= 304 && x < 350 && v >= from && v < to; } });
      cut(f, cloth(0, 13), 'P');
      f.fill(cloth(3, 5), 'S').fill(cloth(8, 10), 'S');
      f.line(301, 77, 353, 61, '0', 4).line(302, 78, 352, 62, 'b', 2).line(301, 90, 353, 74, '0', 4).line(302, 91, 352, 75, 'b', 2);
      // the sea
      f.rect(0, 118, 360, 26, 'w');
      for (let i = 0; i < 9; i++) f.fill(oval(20 + i * 42, 120, 22, 4), 'w').rect(8 + i * 42, 117, 16, 1, 'z');
      for (const [x, y, w] of [[130, 126, 34], [210, 132, 44], [300, 127, 30], [160, 138, 26], [320, 139, 28], [90, 134, 24]] as const) f.rect(x, y, w, 2, 'z');
      // the big wave comes over
      f.fill(oval(6, 124, 82, 82), 'z').fill(oval(-4, 130, 80, 76), 'w');
      f.rect(0, 119, 108, 25, 'w');
      for (const [r, from, to] of [[60, 10, 34], [60, 46, 60], [44, 28, 54], [28, 12, 30]] as const)
        for (let a = from; a < to; a++) f.rect(Math.round(-2 + Math.sin(a / 50) * r), Math.round(126 - Math.cos(a / 50) * r), 3, 2, 'z');
      f.fill(join(...([[-2, 46, 15, 9], [16, 42, 14, 9], [34, 46, 13, 8], [50, 54, 12, 8], [64, 64, 10, 8], [75, 76, 9, 8], [82, 88, 8, 8], [88, 102, 9, 9], [78, 112, 9, 6], [100, 112, 10, 7]] as const).map(([x, y, rx, ry]) => oval(x, y, rx, ry))), '6');
      f.fill(join(oval(-1, 43, 10, 5), oval(15, 39, 11, 5), oval(34, 43, 9, 4), oval(51, 51, 8, 4), oval(64, 60, 6, 4), oval(76, 73, 5, 4), oval(87, 98, 6, 5), oval(102, 109, 6, 3)), '7');
      for (const [x, y] of [[66, 46], [80, 58], [54, 34], [38, 28], [92, 72], [16, 24], [104, 92], [98, 84], [72, 36], [116, 106]] as const) f.rect(x, y, 3, 3, '8');
      for (let i = 0; i < 46; i++) f.rect(scatter(i, 3, 360), scatter(i, 7, 110), 1, 5 + scatter(i, 5, 3), i % 3 ? '6' : '7');
    }),
    palette: { ...HOUSE, w: '#20413e', z: '#45706a' },
  },
  people: [
    { who: 0, shirt: 'ours', x: 128, footY: 109, action: 'idle', frame: 0, view: 3, faceMood: 'dejected', shadow: false },
    { who: 'manager', x: 171, footY: 109, expression: 'grim', shadow: false },
    { who: 4, shirt: 'ours', x: 214, footY: 106, action: 'idle', frame: 0, view: 3, faceMood: 'dejected', shadow: false },
  ],
};

/** far enough away for today */
const FAR_SIDE: ChroniclePicture = {
  label: '달에 의자를 놓고 전화 수화기까지 내려놓은 감독',
  art: {
    ...photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '0');
      for (let i = 0; i < 40; i++) c.px(scatter(i, 3, 360), scatter(i, 7, 60), i % 4 ? '6' : '8');
      // home
      cut(c, oval(272, 30, 17, 17), 'w', '1');
      c.tint(oval(280, 36, 16, 16), { w: '3' });
      c.fill(poly([[262, 18], [272, 16], [276, 22], [270, 28], [264, 26]]), 'H').fill(poly([[266, 32], [274, 32], [272, 42], [268, 40]]), 'H').rect(258, 28, 12, 2, '8').rect(272, 22, 12, 2, '7').rect(262, 38, 8, 2, '8');
      // the ground
      c.fill(poly([[0, 62], [50, 58], [84, 62], [130, 55], [190, 58], [236, 64], [300, 58], [360, 63], [360, 144], [0, 144]]), 'z');
      c.fill(poly([[0, 62], [50, 58], [84, 62], [130, 55], [190, 58], [236, 64], [300, 58], [360, 63], [360, 66], [300, 61], [236, 67], [190, 61], [130, 58], [84, 65], [50, 61], [0, 65]]), '7');
      for (const [x, y, rx, ry] of [[50, 76, 26, 5], [318, 78, 32, 6], [204, 72, 14, 3], [290, 114, 38, 12], [38, 110, 30, 8], [350, 138, 28, 7], [118, 73, 9, 2], [92, 92, 11, 3], [252, 87, 11, 3], [196, 139, 16, 3]] as const) {
        c.fill(oval(x, y, rx + 3, ry + 2), '6').fill(oval(x, y, rx, ry), '3').fill(oval(x + rx * 0.14, y + ry * 0.35, rx * 0.8, ry * 0.62), '4');
      }
      for (let i = 0; i < 30; i++) {
        const [x, y] = [scatter(i, 13, 350), 84 + scatter(i, 17, 54)];
        if ((x > 150 || y < 106) && [-3, 2, 8].every((dx) => c.at(x + dx, y - 2) === 'z' && c.at(x + dx, y + 3) === 'z')) c.rect(x, y, 5, 2, '3').rect(x, y, 3, 1, '6');
      }
      // his way here, and none back
      for (let i = 0; i < 11; i++) {
        const x = 2 + i * 12;
        const y = Math.round(140 - i * 1.8) + (i % 2 ? 4 : 0);
        c.rect(x, y, 5, 2, '2').rect(x + 6, y, 2, 2, '2');
      }
      // long hard shadow
      c.fill(poly([[146, 121], [170, 121], [240, 131], [234, 135]]), '1');
      // folding chair
      for (const x of [140, 171]) f.rect(x, 78, 3, 26, '0').rect(x + 1, 79, 1, 24, '7');
      f.rect(139, 80, 36, 15, '0').rect(140, 81, 34, 13, 'P').rect(155, 81, 4, 13, 'S');
      f.rect(140, 103, 34, 5, '0').rect(141, 104, 32, 2, '7');
      f.line(142, 107, 170, 121, '0', 3).line(170, 107, 142, 121, '0', 3).line(143, 108, 169, 121, '6').line(170, 108, 144, 121, '6');
      // off the hook, and nothing falls here
      c.fill(poly([[200, 116], [226, 116], [262, 124], [256, 128]]), '1');
      for (let i = 0; i < 44; i++) f.rect(Math.round(214 + i * 0.32 + Math.sin(i * 0.72) * 4), 99 - i, 2, 2, i % 9 < 4 ? '7' : '8');
      cut(f, join(poly([[202, 116], [205, 104], [221, 104], [224, 116]]), box(200, 113, 26, 4), box(205, 99, 4, 6), box(217, 99, 4, 6)), 'r');
      f.rect(200, 115, 26, 2, 'c').fill(oval(213, 109, 5, 4), '8').fill(oval(213, 109, 2, 1.6), 'r');
      cut(f, join(capsule(220, 52, 2.2, 240, 44, 2.2), oval(220, 54, 4.4, 4), oval(242, 46, 4.4, 4)), 'r');
      f.line(222, 49, 238, 43, 'x', 1);
    }),
    palette: { ...HOUSE, w: '#3d78b0', z: '#555b68' },
  },
  people: [{ who: 'manager', x: 157, footY: 121, facing: 'back', pose: 'arms_crossed_smug', shadow: false, within: [130, 50, 54, 54] }],
};

/** somebody on holiday, far away */
function stroller(c: PixelCanvas, x: number, y: number, top: string, legs: string, hat?: string): void {
  c.rect(x + 1, y - 17, 4, 4, 'x').rect(x + 1, y - 18, 4, 2, hat ?? 'd').rect(x, y - 13, 6, 7, top).rect(x + 1, y - 6, 4, 2, legs).rect(x + 1, y - 4, 1, 4, legs).rect(x + 4, y - 4, 1, 4, legs).rect(x - 1, y - 12, 1, 5, 'x').rect(x + 6, y - 12, 1, 5, 'x').rect(x - 1, y, 10, 1, 'd');
  if (hat) c.rect(x - 1, y - 16, 8, 1, hat);
}

/** a beautiful Sunday for everybody else */
const PRIVATE_CLOUD: ChroniclePicture = {
  label: '맑은 바닷가에서 혼자 비를 맞는 감독과 그 웅덩이에서 뛰노는 아이',
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['4', 41], ['5', 11]]);
      c.fill(oval(112, 20, 12, 12), 'y').fill(oval(112, 20, 10, 10), 'a');
      c.rect(0, 50, 360, 17, 'w');
      for (const [x, y, w] of [[98, 53, 26], [104, 57, 16], [100, 61, 22], [150, 60, 14], [240, 55, 18]] as const) c.rect(x, y, w, 1, '7');
      c.fill(poly([[148, 30], [148, 47], [160, 47]]), '8').fill(poly([[146, 34], [146, 47], [138, 47]]), 'P').rect(136, 48, 26, 3, 'c');
      c.rect(0, 67, 360, 4, 'b');
      // the promenade, the shade of the palms
      c.rect(0, 73, 360, 71, 'z').rect(0, 100, 360, 1, 'e').rect(0, 114, 360, 1, 'e');
      c.rect(0, 71, 360, 2, '6').rect(0, 84, 360, 2, '5').rect(0, 86, 360, 2, 'e');
      for (let x = 4; x < 360; x += 12) c.rect(x, 75, 3, 9, '5');
      c.rect(0, 137, 360, 7, 'e');
      c.fill(poly([[262, 100], [346, 100], [360, 108], [360, 114], [284, 114]]), 'e');
      // the lemonade stall, run off the picture
      c.fill(poly([[270, 120], [360, 120], [360, 132], [296, 132]]), 'e');
      c.rect(280, 34, 80, 88, '0').rect(283, 46, 77, 72, 'e').rect(288, 47, 72, 1, 'd').rect(288, 57, 72, 2, 'f').rect(283, 79, 77, 4, 'b').rect(283, 83, 77, 35, 'e').rect(283, 83, 77, 2, 'd');
      for (let x = 298; x < 360; x += 16) c.rect(x, 85, 2, 33, 'd');
      for (const [x, ink] of [[292, 'x'], [299, '5'], [306, 'v'], [350, '5']] as const) c.rect(x, 51, 4, 6, ink).rect(x + 1, 49, 2, 2, ink);
      c.rect(327, 54, 11, 11, '0').rect(326, 56, 13, 7, '0').rect(325, 52, 15, 3, '0').rect(330, 65, 5, 2, '0').rect(321, 67, 23, 12, '0').rect(328, 51, 9, 1, '5');
      for (let i = 0; i < 4; i++) c.rect(290 + i * 7, 74, 5, 5, i % 2 ? 'x' : 'y').rect(292 + i * 7, 73, 1, 1, 'H');
      c.rect(348, 69, 7, 10, '6').rect(348, 72, 7, 7, 'y');
      for (let i = 0; i < 9; i++) c.fill(poly([[278 + i * 10, 28], [288 + i * 10, 28], [285 + i * 11, 44], [274 + i * 11, 44]]), i % 2 ? 'S' : 'P').rect(274 + i * 11, 44, 11, 3, i % 2 ? 'S' : 'P');
      c.rect(277, 27, 83, 1, '0').rect(273, 47, 87, 1, '0');
      for (const [x, top, legs, hat] of [[52, 'y', '3', undefined], [64, '8', 'c', 'a'], [246, 'x', '2', undefined], [130, 'P', '2', undefined], [258, '7', '4', 'y']] as const) stroller(c, x, 97, top, legs, hat);
      // wet where he has been
      for (const [x, rx] of [[70, 15], [110, 19], [152, 15], [206, 30]] as const) c.fill(oval(x, 131, rx + 1, 4), 'd').fill(oval(x, 131, rx, 3), '4').rect(x - 6, 130, 10, 1, '6');
      // we stand in the shade ourselves
      f.fill(poly([[14, 144], [20, 60], [22, 10], [32, 10], [32, 60], [34, 144]]), 'd');
      for (let y = 14; y < 144; y += 9) for (let x = 12; x < 38; x++) if (f.at(x, y) === 'd') f.px(x, y, '0');
      for (const list of [
        [[26, 12], [44, 0], [70, 0], [88, 14], [92, 30], [74, 18], [50, 12]], [[26, 12], [44, 14], [62, 30], [68, 50], [50, 34], [32, 20]],
        [[26, 12], [10, 0], [0, 0], [0, 26], [10, 16]], [[26, 12], [12, 20], [0, 42], [0, 58], [14, 38], [28, 20]],
      ] as const) f.fill(poly(list), 'g');
      f.fill(poly([[282, 0], [360, 0], [360, 16], [346, 9], [348, 19], [330, 9], [318, 18], [310, 7], [292, 10]]), 'g').line(290, 4, 359, 2, '0', 1);
      for (let x = 0; x < 360; x += 9) f.fill(oval(x + scatter(x, 3, 5), 144, 7, 4 + scatter(x, 5, 4)), scatter(x, 7, 3) ? 'g' : 'd');
      f.line(28, 11, 60, 5, '0', 1).line(60, 5, 88, 22, '0', 1).line(28, 14, 64, 42, '0', 1).line(24, 12, 2, 10, '0', 1).line(24, 14, 2, 46, '0', 1);

      // his cloud
      const cloud = join(oval(188, 40, 13, 9), oval(204, 34, 15, 12), oval(222, 39, 14, 9), box(178, 40, 56, 9));
      cut(f, cloud, '6', '3');
      f.fill(join(oval(201, 29, 9, 5), oval(220, 35, 7, 3)), '7').rect(177, 45, 58, 4, '4');
      for (let i = 0; i < 66; i++) f.rect(181 + (i % 11) * 5, 51 + Math.floor(i / 11) * 13 + scatter(i, 5, 9), 1, 5, i % 2 ? '7' : '6');
      for (const x of [184, 192, 220, 228]) f.rect(x, 128, 1, 2, '8').rect(x - 1, 130, 3, 1, '7');
      // and the one who is glad about it, both feet in the air
      const child = join(oval(110, 95, 6.5, 6.5), poly([[107, 90], [110, 85], [114, 91]]), poly([[105, 101], [115, 101], [120, 116], [100, 116]]), capsule(106, 104, 2, 95, 98, 2), capsule(114, 104, 2, 125, 98, 2), box(103, 116, 4, 4), box(113, 116, 4, 4));
      cut(f, child, '4');
      f.tint(poly([[113, 86], [130, 86], [130, 122], [113, 122]]), { 4: '3' });
      f.rect(105, 101, 11, 1, '1').rect(109, 104, 1, 12, '1').rect(103, 117, 4, 3, '1').rect(113, 117, 4, 3, '1').rect(92, 95, 2, 3, 'x').rect(126, 95, 2, 3, 'x');
      cut(f, poly([[101, 118], [107, 118], [107, 126], [98, 126], [98, 123], [101, 122]]), 'y');
      cut(f, poly([[119, 118], [113, 118], [113, 126], [122, 126], [122, 123], [119, 122]]), 'y');
      f.rect(98, 125, 9, 1, 'b').rect(113, 125, 9, 1, 'b');
      c.rect(100, 131, 20, 1, '1');
      for (const [x, y, h] of [[88, 124, 4], [92, 119, 3], [96, 129, 2], [122, 129, 2], [126, 119, 3], [130, 124, 4]] as const) f.rect(x, y, 2, h, '7');
    }),
    palette: { ...HOUSE, w: '#1a4957', z: '#42291e' },
  },
  people: [{ who: 'manager', x: 206, footY: 131, side: true, step: 1 }],
};

/** three in the morning: the bus can wait one more ride */
const COIN_ELEPHANT: ChroniclePicture = {
  label: '새벽 휴게소에서 코끼리 놀이기구를 탄 감독',
  when: (s) => !!s.away,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1').rect(0, 100, 360, 44, '2');
    for (let i = 0; i < 14; i++) c.px(scatter(i, 3, 360), scatter(i, 7, 22), '5');
    // the service station: shutters down, one tube left on
    c.rect(0, 24, 128, 78, '3').rect(0, 14, 140, 12, '0').rect(0, 16, 138, 8, '4').rect(10, 26, 116, 2, '8').rect(6, 34, 118, 66, '2');
    for (let y = 38; y < 100; y += 6) c.rect(8, y, 114, 1, '3');
    c.rect(66, 34, 4, 68, '3');
    // the coffee is closed as well
    c.rect(13, 34, 32, 26, '0').rect(15, 36, 28, 22, '4').art(19, 38, ['....7..7......', '...7..7.......', '....7..7......', '..............', '.88888888888..', '.888888888888.', '.88888888888.8', '.88888888888.8', '.888888888888.', '..888888888...', '...8888888....', '..............', '888888888888..']);
    // the bus
    c.rect(170, 22, 190, 82, '0').rect(172, 24, 188, 78, '3').rect(172, 70, 188, 12, 'P').rect(172, 82, 188, 2, 'S').rect(172, 24, 188, 3, '5');
    for (let i = 0; i < 6; i++) {
      const x = 180 + i * 32;
      c.rect(x, 34, 28, 26, '0').rect(x + 1, 35, 26, 24, 'y').rect(x + 1, 35, 26, 3, 'a');
      if (i !== 3) c.fill(oval(x + 14, 44, 5.5, 5.5), '0').rect(x + 12, 48, 4, 5, '0').fill(poly([[x + 11, 51], [x + 17, 51], [x + 23, 55], [x + 24, 59], [x + 4, 59], [x + 5, 55]]), '0');
    }
    for (const x of [274, 340]) c.fill(oval(x, 102, 13, 13), '0').fill(oval(x, 102, 6, 6), '5');
    c.rect(170, 114, 190, 2, '0');
    // light on the ground
    c.fill(oval(128, 130, 88, 12), '3');
    // the ride: base, post
    c.fill(oval(122, 136, 56, 5), '0');
    cut(c, join(box(74, 122, 94, 12)), 'r');
    c.rect(74, 122, 94, 2, 'x');
    for (let i = 0; i < 9; i++) c.rect(79 + i * 10, 127, 4, 4, i % 2 ? 'y' : 'a');
    c.rect(116, 108, 8, 14, '0').rect(118, 108, 4, 14, '6');
    // coin box
    c.rect(206, 116, 6, 20, '0').rect(200, 134, 18, 3, '0');
    cut(c, box(199, 90, 20, 26), 'y');
    c.rect(202, 94, 12, 6, '0').rect(207, 95, 2, 4, 'a').rect(202, 108, 12, 3, 'b').rect(219, 104, 2, 6, '0');

    // the elephant
    const body = join(oval(118, 92, 33, 20), box(94, 94, 14, 24), box(130, 94, 14, 24));
    cut(f, body, '6');
    f.fill({ ...oval(118, 92, 33, 20), has: (x, y) => y > 104 && oval(118, 92, 33, 20).has(x, y) }, '5').rect(94, 114, 14, 4, '7').rect(130, 114, 14, 4, '7').line(86, 88, 78, 98, '0', 3).line(86, 89, 79, 97, '6');
    cut(f, join(oval(154, 82, 17, 17), capsule(166, 90, 6, 174, 102, 5), capsule(174, 102, 5, 184, 100, 4)), '6');
    cut(f, oval(142, 84, 14, 17), '5');
    f.fill(oval(142, 85, 9, 12), 'v').rect(160, 76, 4, 5, '0').rect(161, 76, 1, 2, '8').rect(163, 90, 5, 3, '8');
    f.fill(poly([[96, 78], [128, 78], [132, 94], [92, 94]]), '0').fill(poly([[97, 79], [127, 79], [130, 92], [94, 92]]), 'P').rect(94, 90, 37, 2, 'S');
    // he sits sideways: two legs over the blanket
    for (const x of [106, 114]) { cut(f, box(x, 72, 5, 19), '1', '5'); cut(f, box(x - (x < 110 ? 2 : 0), 91, 7, 3), '0', '5'); }
  }, [
    // up and down
    ['hero-pixel-twinkle', (m) => m.rect(72, 70, 2, 4, '6').rect(70, 74, 2, 9, '6').rect(72, 83, 2, 4, '6')],
    ['hero-pixel-twinkle-delayed', (m) => m.rect(65, 66, 2, 5, '5').rect(63, 71, 2, 15, '5').rect(65, 86, 2, 5, '5')],
  ]),
  people: [
    { who: 'manager', x: 112, footY: 92, pose: 'arms_crossed_smug', expression: 'grim', shadow: false, within: [92, 30, 40, 50] },
    { who: 5, shirt: 'ours', x: 240, footY: 136, action: 'mate_point_thanks', frame: 1, view: 0, flip: true },
  ],
};

/** one of the penguins, looking down to the left */
const PENGUIN = [
  '....00000.....', '...0000000....', '..000000000...', '..0880000000..', '..0800000000..', '.y0000000000..', 'yyy000000000..', 'yy.70000000...', '...777000000..', '..77777000000.', '..777777000000', '.0777777000000',
  '.0777777700000', '.0777777700000', '.0777777700000', '.0777777700000', '.0777777700000', '.0777777700000', '..777777700000', '..777777700000', '..77777770000.', '...7777770000.', '....777700000.', '...yyy.yyyy.00',
];
/** the smallest one bows its head */
const PENGUIN_CHICK = ['...00000...', '..0555550..', '.055555550.', '.0885555550', '.0855555550', '.0555555550', 'yy555555550', 'y.077755550', '.0777775550', '.0777775550', '.0777775550', '..077755550', '...yy0yy00.'];

/** a moment of silence for three scoops */
const PENGUIN_SILENCE: ChroniclePicture = {
  label: '떨어진 아이스크림 앞에 선 감독과 펭귄들',
  when: (s) => !!s.turned,
  art: {
    ...photoArt((c, f) => {
      bands(c, 0, [['3', 18], ['4', 42], ['3', 84]]);
      c.rect(24, 14, 60, 4, '5').rect(38, 11, 30, 3, '5').rect(140, 22, 50, 3, '5');
      // autumn behind the fence
      for (const [x, y, r, ink] of [[4, 46, 26, 'c'], [48, 50, 20, 'f'], [86, 46, 22, 'c'], [122, 52, 16, 'f'], [350, 44, 20, 'c']] as const) c.fill(oval(x, y, r, r * 0.85), ink).rect(x - 2, y + 8, 4, 18, 'd');
      c.rect(0, 62, 360, 34, '2').rect(0, 62, 360, 2, '4');
      for (let x = 6; x < 360; x += 12) c.rect(x, 62, 2, 34, '3');
      // the rock, three steps of it
      for (const [x0, x1, y, h, lean] of [[226, 306, 40, 30, 6], [170, 346, 64, 28, 8], [124, 366, 86, 20, 10]] as const) {
        c.fill(poly([[x0, y], [x1, y], [x1 + lean, y + h], [x0 - lean, y + h]]), '5').fill(poly([[x1 - 22, y], [x1, y], [x1 + lean, y + h], [x1 - 16, y + h]]), '3').rect(x0 - 1, y, x1 - x0 + 2, 4, '6').rect(x0 + 2, y + 4, x1 - x0 - 26, 1, '4');
        for (let x = x0 + 30; x < x1 - 26; x += 46) c.rect(x, y + 10, 14, 1, '4').rect(x + 8, y + 14, 12, 1, '4');
      }
      // water
      c.rect(0, 98, 360, 8, 'w');
      for (const [x, y, w] of [[20, 100, 30], [92, 100, 26], [150, 100, 30], [220, 103, 46], [300, 100, 34]] as const) c.rect(x, y, w, 1, '6');
      // the low wall, the path
      c.rect(0, 104, 360, 14, '2').rect(0, 103, 360, 3, '6').rect(0, 107, 360, 1, '0');
      for (let x = 24; x < 360; x += 40) c.rect(x, 108, 1, 10, '1');
      c.rect(0, 118, 360, 26, '3').rect(0, 118, 360, 1, '1');
      for (let i = 0; i < 12; i++) c.rect(scatter(i, 3, 350), 122 + scatter(i, 7, 18), 4, 2, i % 2 ? 'x' : 'b');
      // nine in evening dress
      for (const [x, y] of [[238, 42], [276, 42], [180, 66], [212, 66], [298, 66], [134, 88], [250, 88], [328, 88]] as const) c.art(x, y - 23, PENGUIN);
      c.art(158, 76, PENGUIN_CHICK);
      // what is left of three scoops
      f.fill(oval(130, 138, 34, 4), '0').fill(oval(130, 138, 33, 3), 'x').fill(oval(134, 138, 20, 2), 'a');
      for (const [x, y, ink, lit, foot] of [[112, 129, 'x', '8', 'v'], [148, 130, 'f', 'x', 'e'], [130, 127, 'a', '8', 'y']] as const) {
        cut(f, join(oval(x, y, 9, 9), ...[-8, -3, 2, 7].map((dx) => oval(x + dx + 0.5, y + 7, 3.4, 3))), ink);
        for (const dx of [-6, -1, 4]) f.rect(x + dx, y + 5, 2, 1, foot);
        f.rect(x - 5, y - 6, 4, 2, lit).rect(x - 6, y - 4, 2, 3, lit);
      }
      for (const [x, y, ink] of [[130, 121, 'r'], [134, 125, 'H'], [127, 128, 'r'], [133, 130, 'r'], [124, 123, 'H']] as const) f.rect(x, y, 2, 1, ink);
      // the cone in his hand
      f.fill(poly([[86, 91], [103, 91], [95, 113]]), '0').fill(poly([[88, 92], [101, 92], [95, 110]]), 'b').rect(87, 90, 15, 3, 'y').line(91, 95, 97, 101, 'f').line(98, 95, 93, 101, 'f');
    }),
    palette: { ...HOUSE, w: '#2b6470' },
  },
  people: [{ who: 'manager', x: 74, footY: 136, side: true, arm: 'plead' }],
};

/** a little too high */
const MOON_PENALTY: ChroniclePicture = {
  label: '공을 달까지 차 올리고 페널티 지점에 주저앉은 승부차기 키커',
  when: (s) => !!s.shootout,
  art: photoArt((c, f) => {
    c.rect(0, 0, 360, 144, '1');
    for (let i = 0; i < 34; i++) c.px(scatter(i, 3, 360), scatter(i, 7, 66), i % 4 ? '5' : '7');
    // the moon, and what is new on it
    const [mx, my] = [262, 54];
    c.fill(oval(mx, my, 58, 58), '2').fill(oval(mx, my, 48, 48), '7');
    for (const [x, y, rx, ry] of [[32, -20, 6, 5], [16, -34, 9, 5], [28, 4, 9, 6], [-20, 8, 7, 5], [2, -4, 5, 4]] as const) c.fill(oval(mx + x, my + y, rx, ry), '6').fill(oval(mx + x + 1, my + y + 1, rx - 2, ry - 2), '5');
    c.fill(oval(mx - 30, 28, 14, 11), '6').fill(oval(mx - 31, 27, 11, 9), '4');
    for (const [x, y, w, h] of [[249, 30, 5, 2], [244, 41, 3, 3], [234, 42, 2, 5], [249, 20, 4, 2]] as const) c.rect(x, y, w, h, '6');
    c.art(224, 12, ['....000000....', '..0088800800..', '.088880000880.', '.088888008880.', '08888888888880', '00088800088800', '00088000008800', '00888000008870', '08888800088870', '08888888888870', '.080888888070.', '.000888887000.', '..0077777000..', '....000000....']);
    for (const [x, y] of [[217, 12], [213, 25], [240, 7], [221, 5], [208, 38]] as const) c.rect(x, y, 3, 2, '7');
    // empty stands, the lamps are off
    c.rect(0, 74, 360, 20, '0').rect(0, 74, 360, 1, '3');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 60; i++) c.rect(i * 6 + (j % 2) * 3, 78 + j * 5, 4, 2, '2');
    c.rect(17, 18, 2, 56, '3').rect(6, 10, 24, 12, '3').rect(7, 11, 22, 10, '0');
    for (let i = 0; i < 8; i++) c.rect(9 + (i % 4) * 5, 12 + (i >> 2) * 5, 3, 3, '3');
    // the pitch, the goal area
    c.rect(0, 92, 360, 52, 'g');
    for (let i = 0; i < 5; i++) c.rect(0, 92 + i * 11, 360, 5, 'h');
    c.rect(0, 97, 360, 1, '6');
    c.fill(poly([[204, 98], [208, 98], [224, 109], [218, 109]]), '6').fill(poly([[28, 98], [32, 98], [18, 109], [12, 109]]), '6').rect(14, 107, 208, 2, '6');
    // goal
    mesh(c, [[42, 56], [194, 56], [194, 97], [42, 97]], 7, '4');
    c.rect(39, 53, 158, 3, '8').rect(39, 53, 3, 45, '8').rect(194, 53, 3, 45, '8');
    // the spot he sits on
    c.fill(oval(118, 131, 19, 4), '0').fill(oval(118.5, 132.5, 8, 2.9), '7');
    // the back of his shirt
    f.fill(poly([[114, 121], [123, 121], [127, 124], [126, 129], [112, 129], [111, 124]]), 'B').rect(115, 121, 7, 1, '0').rect(112, 129, 14, 1, '0');
    // the way it took
    for (let i = 0; i < 15; i++) { const t = i / 15; c.rect(Math.round(134 + 86 * t), Math.round(113 - 124 * t + 34 * t * t), 2, 2, '7'); }
  }),
  people: [{ who: 2, shirt: 'ours', x: 118, footY: 135, action: 'slip_sit_fall', frame: 2, view: 4, shadow: false }],
};

/** thirty covers, one guest */
const PARTY_HALL: ChroniclePicture = {
  label: '텅 빈 연회장 긴 식탁 끝에 혼자 앉은 감독과 문 앞의 종업원',
  when: (s) => !!s.neutral,
  art: {
    ...photoArt((c, f) => {
      // the hall, most of its lamps are out
      c.rect(0, 0, 360, 112, 'w').rect(0, 88, 360, 24, '2').rect(0, 86, 360, 2, '3').rect(0, 112, 360, 32, 'd').rect(0, 112, 360, 1, '0');
      for (let x = 66; x < 360; x += 42) c.rect(x, 0, 2, 86, '1').rect(x, 90, 2, 20, '1');
      c.fill(poly([[290, 0], [320, 0], [360, 88], [360, 112], [238, 112]]), 'v').rect(294, 0, 22, 6, '0').rect(296, 3, 18, 4, 'a');
      c.fill(oval(300, 128, 72, 14), 'e');
      // the waiter in the door
      c.rect(14, 44, 42, 68, '0').rect(17, 47, 36, 65, 'y').fill(poly([[17, 112], [53, 112], [84, 144], [10, 144]]), 'b').fill(poly([[25, 112], [43, 112], [62, 144], [30, 144]]), 'e');
      c.fill(join(oval(33.5, 59, 5.5, 5.5), box(32, 63, 4, 5), poly([[30, 67], [38, 67], [43, 71], [42, 80], [39, 87], [40, 95], [28, 95], [29, 87], [26, 80], [25, 71]]), box(28, 94, 5, 20), box(35, 94, 5, 20), box(25, 113, 8, 3), box(35, 113, 8, 3), capsule(27, 72, 2.4, 25, 88, 2), capsule(40, 72, 2.4, 47, 79, 2.2), capsule(47, 79, 2.2, 55, 76, 2)), '0');
      c.rect(31, 69, 2, 2, '7').rect(35, 69, 2, 2, '7').px(33, 70, '7').px(34, 70, '7');
      for (const [r, ink] of [[13, '0'], [11, '6']] as const) c.fill({ ...oval(62, 72, r, r - 2), has: (x, y) => y < 72 && oval(62, 72, r, r - 2).has(x, y) }, ink);
      c.rect(46, 71, 33, 5, '0').rect(47, 72, 31, 2, '7').rect(60, 60, 4, 4, '0').rect(61, 61, 2, 2, '7').rect(55, 66, 4, 3, '8');
      // chairs
      for (let i = 0; i < 8; i++) {
        const x = 86 + i * 29;
        const lit = i > 5;
        if (i === 7) { cut(c, join(box(287, 66, 32, 22), oval(303, 66, 16, 5)), 'b'); continue; }
        cut(c, join(box(x, 62, 20, 26), oval(x + 10, 62, 10, 5)), lit ? 'b' : 'e');
        c.rect(x + 4, 64, 12, 20, lit ? 'r' : '3');
      }
      // the one that came down by itself
      c.rect(270, 80, 1, 12, '7');
      cut(c, oval(270, 68, 10, 12), 'P');
      c.fill(oval(267, 63, 3, 4), '+').rect(268, 80, 5, 2, 'P');
      // the table
      f.fill(poly([[78, 86], [334, 86], [342, 94], [70, 94]]), '5').rect(70, 94, 272, 26, '4').rect(70, 94, 272, 1, '3').rect(70, 119, 272, 1, '0');
      for (let x = 80; x < 340; x += 16) f.rect(x, 97, 2, 22, '3');
      f.tint(poly([[250, 80], [345, 80], [345, 122], [230, 122]]), { 5: '7', 4: '6', 3: '5' });
      for (let i = 0; i < 9; i++) {
        const x = 96 + i * 29;
        const lit = x > 250;
        f.fill(oval(x, 91, 9, 2), '0').fill(oval(x, 90, 9, 2), lit ? '8' : '6');
        f.fill(poly([[x - 4, 90], [x + 4, 90], [x, 81]]), lit ? '8' : '6');
        if (i < 8) f.rect(x + 12, 82, 4, 5, lit ? '8' : '5').rect(x + 13, 87, 2, 4, lit ? '7' : '4');
      }
      for (const x of [82, 326]) f.rect(x, 120, 5, 12, '0');
      // balloons that nobody let go, and the net that holds them
      const sag = (x: number) => (x < 0 || x > 247 ? 0 : Math.round(6 + 32 * (1 - ((x % 124) / 62 - 1) ** 2)));
      const net: Shape = { x0: 0, y0: 0, x1: 247, y1: 40, has: (x, y) => y >= 0 && y < sag(x) };
      f.fill(net, '1');
      const inside = (r: Shape): Shape => ({ ...r, has: (x, y) => r.has(x, y) && net.has(x, y) });
      for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
        const [x, y] = [i * 24 + (j % 2) * 12 - 8, 27 - j * 17];
        f.fill(inside(oval(x, y, 10, 10)), 'pf4p5P4p'[scatter(i, j + 4, 8)]).fill(inside(box(x - 5, y - 6, 3, 2)), '6');
      }
      for (let x = 0; x < 248; x++) {
        for (let y = 0; y < sag(x); y++) if ((x + y + 3) % 24 === 0 || (x - y + 247) % 24 === 0) f.px(x, y, '4');
        f.rect(x, sag(x), 1, 2, 'b');
      }
      f.rect(246, 0, 2, 10, 'b').rect(250, 0, 2, 26, 'b').rect(249, 26, 4, 3, 'b');
    }),
    palette: { ...HOUSE, w: '#271e3d' },
  },
  people: [{ who: 'manager', x: 303, footY: 104, expression: 'grim', shadow: false }],
};

export const NIGHTMARE_PICTURES = {
  blanket_hill: BLANKET_HILL,
  third_wash: THIRD_WASH,
  loyal_newspaper: LOYAL_NEWSPAPER,
  seafront_shelter: SEAFRONT_SHELTER,
  far_side: FAR_SIDE,
  private_cloud: PRIVATE_CLOUD,
  coin_elephant: COIN_ELEPHANT,
  penguin_silence: PENGUIN_SILENCE,
  moon_penalty: MOON_PENALTY,
  party_hall: PARTY_HALL,
} as const satisfies Record<string, ChroniclePicture>;
