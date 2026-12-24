import type { PixelCanvas, Shape } from '../../../common/pixelEventScenes/pixelCanvas';
import { box, capsule, join, oval, poly } from '../../../common/pixelEventScenes/pixelCanvas';
import { scatter } from '../../../common/pixelEventScenes/sceneTypes';
import type { SceneArt, ScenePalette } from '../../../common/pixelEventScenes/sceneTypes';
import { BALL, bands, crowd, hostedArt, mesh, mini, photoArt } from '../../../common/newsPhotos/photoKit';
import type { HostedArt } from '../../../common/newsPhotos/photoTypes';
import type { ChroniclePicture } from '../pictureTypes';

/** a flat shape with a dark edge around it */
function cut(c: PixelCanvas, shape: Shape, ink: string, edge = '0'): void {
  for (let y = shape.y0 - 1; y <= shape.y1 + 1; y++)
    for (let x = shape.x0 - 1; x <= shape.x1 + 1; x++)
      if (!shape.has(x, y) && (shape.has(x - 1, y) || shape.has(x + 1, y) || shape.has(x, y - 1) || shape.has(x, y + 1))) c.px(x, y, edge);
  c.fill(shape, ink);
}

/** one more ink for a picture of a ground */
function withInk({ ours, theirs, neutral }: HostedArt, more: ScenePalette): HostedArt {
  const add = (art: SceneArt): SceneArt => ({ ...art, palette: { ...art.palette, ...more } });
  return { ours: add(ours), theirs: add(theirs), neutral: add(neutral) };
}

/** lap, socks and boots of a man who sits and looks at us; the sprite above is cut off at the hip */
function sitting(c: PixelCanvas, x: number, seat: number, foot: number, sock: string, shorts: string): void {
  c.rect(x - 10, seat - 4, 20, 9, '0').rect(x - 9, seat - 3, 8, 7, shorts).rect(x + 1, seat - 3, 8, 7, shorts);
  for (const [a, b] of [[x - 9, x - 10], [x + 3, x + 2]] as const) {
    c.rect(a, seat + 5, 6, foot - seat - 5, '0').rect(a + 1, seat + 5, 4, foot - seat - 8, sock).rect(b, foot - 5, 8, 5, '0').rect(b + 1, foot - 4, 6, 3, '7');
  }
}

/** a track top on its peg */
const JACKET = [
  '......000000......',
  '....00SSSSSS00....',
  '..00PPP0000PPP00..',
  '.0PPPPPPppPPPPPP0.',
  '.0PPPPPPppPPPPPP0.',
  '0PPPP0PPppPP0PPPP0',
  '0PPPP0PPppPP0PPPP0',
  '0PPP00PPppPP00PPP0',
  '0PPP00PPppPP00PPP0',
  '0PPP00PPppPP00PPP0',
  '0PPP00PPppPP00PPP0',
  '0PPP00PPppPP00PPP0',
  '0SSS00PPppPP00SSS0',
  '.000.0PPppPP0.000.',
  '.....0PPppPP0.....',
  '.....0PPPPPP0.....',
  '......000000......',
];

/** a woollen glove behind a back, thumb up: fist, white cuff, sleeve from the right */
const THUMB_UP = [
  '..0000...........',
  '.0wwww0..........',
  '.0wwww0..........',
  '.0wwww0..........',
  '.0wwww0..........',
  '.0wwwww000000000.',
  '0wwwwwwwwww077110',
  '0wwwwwwwwww077110',
  '0wwwww00000077110',
  '0wwwwwwwwww077110',
  '0wwwwwwwwww077110',
  '0wwwww0000007711.',
  '.0wwwwwwwww07700.',
  '..00000000000....',
];

/** his other hand, it hangs */
const GLOVE = ['.0000.', '077770', '0wwww0', '0wwww0', '0wwww0', '.0000.'];

const SPORTS_BAG = [
  '...........0000...........',
  '..........0....0..........',
  '.........0......0.........',
  '.......00........00.......',
  '......0............0......',
  '.....0..............0.....',
  '..0000000000000000000000..',
  '.0TTTTTTTTTTTTTTTTTTTTTT0.',
  '0QQQQQQQQQQQQQQQQQQQQQQQQ0',
  '0QQQQQQQQ00000000QQQQQQQQ0',
  '0QQQQQQQ0TTTTTTTT0QQQQQQQ0',
  '0QQQQQQQ0TTTTTTTT0QQQQQQQ0',
  '0QQQQQQQQ00000000QQQQQQQQ0',
  '0QQQQQQQQQQQQQQQQQQQQQQQQ0',
  '0QQQQQQQQQQQQQQQQQQQQQQQQ0',
  '0qqqqqqqqqqqqqqqqqqqqqqqq0',
  '.000000000000000000000000.',
];

/** the old dog of the club at full gallop, to the right, about 50 long */
function gallopingDog(c: PixelCanvas, x: number, y: number): void {
  // far legs, tail
  cut(c, join(capsule(x + 9, y + 14, 2.6, x, y + 20, 1.6), capsule(x + 27, y + 14, 2.6, x + 37, y + 19, 1.6)), '6');
  cut(c, capsule(x + 3, y + 7, 1.6, x - 4, y - 1, 1.2), '7');
  const body = join(oval(x + 10, y + 10, 9, 7.5), oval(x + 19, y + 10, 12, 7), oval(x + 27, y + 8, 7.5, 7.5));
  const near = join(capsule(x + 7, y + 14, 3.4, x - 4, y + 17, 1.8), capsule(x + 29, y + 13, 3, x + 40, y + 14, 1.8));
  cut(c, join(body, near), '7');
  c.fill(oval(x + 13, y + 8, 6, 4), 'f').rect(x + 9, y + 16, 16, 1, '6');
  // head, the muzzle has gone white
  cut(c, join(oval(x + 35, y + 1, 7, 6.5), capsule(x + 39, y + 3, 3.6, x + 45, y + 4, 2.8)), 'f');
  c.fill(join(capsule(x + 42, y + 4, 2.8, x + 45, y + 4, 2.8), box(x + 38, y - 5, 2, 3)), '8');
  c.rect(x + 46, y + 1, 3, 3, '0').rect(x + 37, y - 1, 2, 3, '0').px(x + 38, y - 1, '8').rect(x + 38, y + 7, 7, 1, '0').rect(x + 39, y + 8, 5, 5, '0').rect(x + 40, y + 8, 3, 4, 'r');
  // the collar and the ears in the wind
  c.fill(poly([[x + 28, y + 2], [x + 31, y], [x + 35, y + 7], [x + 32, y + 10]]), 'P').line(x + 27, y + 2, x + 31, y + 10, '0').line(x + 31, y, x + 35, y + 8, '0');
  cut(c, join(capsule(x + 32, y - 1, 2, x + 25, y - 5, 2.4), capsule(x + 25, y - 5, 2.4, x + 22, y - 4, 1.6)), 'e');
}

/** a big roo in the last light, looks to the right and up */
function kangaroo(c: PixelCanvas, x: number, foot: number): void {
  // tail and hind legs
  cut(c, join(capsule(x - 4, foot - 14, 5, x - 20, foot - 4, 3), capsule(x - 20, foot - 4, 3, x - 32, foot - 2, 1.6)), 'f');
  const body = join(oval(x + 1, foot - 18, 12, 14), capsule(x + 2, foot - 24, 9, x + 8, foot - 42, 5), capsule(x + 8, foot - 42, 4.6, x + 10, foot - 52, 3.6));
  const head = join(oval(x + 13, foot - 56, 6, 5), capsule(x + 15, foot - 56, 4, x + 23, foot - 57, 2.4));
  const ears = join(capsule(x + 9, foot - 59, 2, x + 5, foot - 70, 1.5), capsule(x + 13, foot - 60, 2, x + 13, foot - 71, 1.5));
  cut(c, ears, 'f');
  cut(c, join(body, head), 'f');
  c.rect(x + 24, foot - 59, 2, 2, '0').rect(x + 16, foot - 58, 2, 2, '0');
  // the pale chest
  const chest = join(capsule(x + 14, foot - 44, 2.4, x + 13, foot - 22, 5), oval(x + 12, foot - 20, 5, 9));
  c.fill({ ...chest, has: (px, py) => chest.has(px, py) && body.has(px, py) }, 'b');
  // haunch and the long foot
  cut(c, join(oval(x - 3, foot - 13, 9, 9), capsule(x - 4, foot - 3, 2.4, x + 15, foot - 2, 1.8)), 'f');
  // the pouch and what lies in it
  c.art(x + 4, foot - 38, POUCH_BALL);
  const pouch = oval(x + 9, foot - 26, 8, 13);
  cut(c, { ...pouch, y0: foot - 28, has: (px, py) => py >= foot - 29 && pouch.has(px, py) }, 'b');
  c.rect(x + 2, foot - 29, 15, 2, 'e');
  // the short arms
  cut(c, join(capsule(x + 8, foot - 44, 2.2, x + 17, foot - 42, 1.8), capsule(x + 17, foot - 42, 1.8, x + 21, foot - 38, 1.5)), 'f');
}

/** a shirt on two pegs: only the body and the outer sleeve, the inner one hangs on its own */
function hangingShirt(c: PixelCanvas, x: number, y: number, [main, dark, trim]: readonly [string, string, string], outer: -1 | 1): void {
  const sleeve = outer < 0 ? poly([[x, y + 2], [x + 1, y + 16], [x - 11, y + 34], [x - 19, y + 28], [x - 8, y + 5]]) : poly([[x + 30, y + 2], [x + 29, y + 16], [x + 41, y + 34], [x + 49, y + 28], [x + 38, y + 5]]);
  // the light comes from the right
  cut(c, sleeve, outer < 0 ? dark : main);
  cut(c, poly([[x, y], [x + 30, y], [x + 31, y + 46], [x - 1, y + 46]]), main);
  c.rect(x + 9, y, 12, 4, '0').rect(x + 10, y, 10, 3, trim).rect(x, y + 42, 31, 2, trim).rect(x, y + 4, 4, 38, dark);
}

/** boots, socks, shorts and shirt he used to wear, upside down in the water; the shore cuts him off at the collar */
const OLD_KIT = [
  '...0000...............0000.....',
  '..077770.............0777770...',
  '..0777770............07777770..',
  '..0777770............07777770..',
  '..07777770...........07777770..',
  '...0777770...........0777770...',
  '....0BBBB0..........0BBBBA0....',
  '....0BBBBA0.........0BBBBA0....',
  '....0BBBBA0.........0BBBBA0....',
  '....0LLLLL0.........0LLLLL0....',
  '.....0vvvvv0.......0vvvvv0.....',
  '.....0vvvvv0.......0vvvvv0.....',
  '.....0vvvvv0......0vvvvvv0.....',
  '.....0vvvvvv0.....0vvvvv0......',
  '......0lllll0.....0lllll0......',
  '......0lllll0.....0lllll0......',
  '......0lllll000000llllll0.000..',
  '.000..0lllllllllllllllll00vvv0.',
  '0vvv0..0lllllllllllllll0.0vvv0.',
  '0vvv0..0lllllllllllllll0.0vvv0.',
  '0vvvv0.0lllllllllllllll0.0vvv0.',
  '.0vvv0..0lllllllllllll0.0vvvv0.',
  '.0vvv0..0lllllllllllll0.0vvv0..',
  '.0vvvv0.0AAAAAAAAAAAAA0.0vvv0..',
  '..0vvv0.0BBBBBBBBBBBAA0.0vvv0..',
  '..0vvv0.0BBBBBBBBBBBAA0.0vvv0..',
  '..0vvvv0BBBBBBBBBBBBBAA0vvvv0..',
  '..0vvvv0BBBBBBBBBBBBBAA0vvvv0..',
  '..0LLLL0BBBBBBBBBBBBBAA0LLLL0..',
  '..0LLLL0BBBBBBBBBBBBBAA0LLLL0..',
  '..0LLLLABBBBBBBBBBBBBBAABLLL0..',
  '..0LLLLABBBBBBBBBBBBBBAABLLL0..',
  '..0BBBBABBBBBBBBBBBBBBAAABBA0..',
  '..0BBBBABBBBBBBBBBBBBBAAABBA0..',
  '...0BBBABBBBBBBBBBBBBBBAAABA0..',
  '...0BBBABBBBBBBBBBBBBBBAAABA0..',
  '...0BBBBABBBBBBBBBBBBBBAAAA0...',
  '...0BBBBABBBBBBBBBBBBBBAAAA0...',
  '...0BBBBBBBBBLLLLLBBBBBAAAA0...',
  '....0BBBBBBBLLvvvLLBBBBAAA0....',
  '.....0BBBBBBLvvvvvLBBBBA00.....',
];

/** the lead of the dog in the wind, from the collar to the loop */
const LEAD = [[180, 113], [172, 105], [161, 104], [152, 109], [143, 107], [135, 111], [128, 118], [121, 121], [115, 117], [108, 118], [107, 124], [113, 126], [118, 121]] as const;

/** upside down it is a bowl again */
const BOWL = [
  '....000000000000000000....',
  '...07777777777777777770...',
  '...00000000000000000000...',
  '..0PPPPPPPPPPPPPPPPPPPP0..',
  '..0PPPPPSSPPPPPPSSPPPPP0..',
  '.0PPPPPSSSSSSSSSSSSPPPPP0.',
  '.0PPPPPSSSSSSSSSSSSPPPPP0.',
  '.0PPPPPPSSPPPPPPSSPPPPPP0.',
  '0PPPPPPPPPPPPPPPPPPPPPPPP0',
  '0pppppppppppppppppppppppp0',
  '00000000000000000000000000',
];

const SLIPPERS = [
  ['......000.', '.....0II0.', '0000IIIII0', '0777IIIII0', '0eeeeeeee0', '.00000000.'],
  ['.......0000.', '......0IIII0', '00000IIIIII0', '07777IIIIII0', '07777IIIIII0', '0eeeeeeeeee0', '.0000000000.'],
  ['....000.', '...0III0', '0000III0', '0777III0', '0eeeeee0', '.000000.'],
] as const;

/** one pair, side by side, big, middle or small */
function slippers(c: PixelCanvas, x: number, foot: number, size: 0 | 1 | 2, ink: string): void {
  const rows = SLIPPERS[size];
  c.art(x + 4, foot - rows.length - 4, rows, { inks: { I: ink } }).art(x, foot - rows.length, rows, { inks: { I: ink } });
}

/** a football that looks out of a pouch */
const POUCH_BALL = ['...00000...', '.008000880.', '.088888880.', '08888088880', '00880008800', '00880008800', '08888888880', '08888888880'];

const APPLE = ['.....e.GG..', '.....eGGG..', '..rr.e.rr..', '.rrrrrrrrr.', 'rr7rrrrrrrr', 'r77rrrrrrrc', 'rr7rrrrrrrc', 'rrrrrrrrrrc', '.rrrrrrrrc.', '..rrrrrrc..', '...cc.cc...'];

/** a desk for eight-year-olds and its chair, from the side */
function schoolDesk(c: PixelCanvas, x: number, foot: number): void {
  c.rect(x + 28, foot - 22, 36, 5, '0').rect(x + 29, foot - 21, 34, 3, 'b').rect(x + 32, foot - 17, 28, 6, '0').rect(x + 33, foot - 17, 26, 5, 'f');
  c.rect(x + 34, foot - 11, 3, 11, '0').rect(x + 56, foot - 11, 3, 11, '0').rect(x + 34, foot - 2, 25, 2, '0');
  schoolChair(c, x, foot);
}

function schoolChair(c: PixelCanvas, x: number, foot: number): void {
  c.rect(x, foot - 26, 4, 26, '0').rect(x + 1, foot - 25, 2, 10, 'b').rect(x, foot - 14, 22, 4, '0').rect(x + 1, foot - 13, 20, 2, 'b').rect(x + 18, foot - 10, 3, 10, '0');
}

/** one sticker: a frame with a dark bust in it */
function sticker(c: PixelCanvas, x: number, y: number, lit: boolean): void {
  c.rect(x, y, 34, 46, '0').rect(x + 1, y + 1, 32, 44, lit ? '6' : '4').rect(x + 3, y + 3, 28, 40, lit ? '3' : '2');
  c.rect(x + 12, y + 11, 10, 12, lit ? '1' : '0').rect(x + 11, y + 13, 12, 8, lit ? '1' : '0').rect(x + 15, y + 23, 4, 3, lit ? '1' : '0');
  c.rect(x + 8, y + 26, 18, 17, lit ? '1' : '0').rect(x + 6, y + 28, 22, 15, lit ? '1' : '0');
}

/** specks in the light of the classroom windows */
const DUST = [[118, 34], [128, 48], [121, 62], [140, 58], [150, 74], [132, 76], [112, 78], [147, 66], [96, 80], [124, 42], [136, 66], [144, 78], [116, 70], [152, 68]] as const;

export const EX_PLAYER_PICTURES = {
  // sheer habit: he ties his boots where he always did, and the manager shows him the door
  old_place: {
    label: '다른 팀 옷을 입고 예전 자리에 앉은 옛 제자',
    when: (s) => (!!s.score || !!s.silent) && !s.away && !s.neutral,
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, 'd');
      for (let x = 0; x < 360; x += 20) c.rect(x, 0, 19, 116, 'e');
      c.rect(0, 116, 360, 28, '1');
      // the lamp and what it reaches
      c.tint(poly([[104, 14], [132, 14], [262, 116], [-26, 116]]), { e: 'f', d: 'e' });
      c.fill(oval(118, 130, 146, 13), '2').rect(0, 114, 360, 2, '0');
      c.rect(117, 0, 2, 6, '0').fill(poly([[108, 6], [128, 6], [138, 15], [98, 15]]), '0').rect(100, 15, 36, 2, 'a');
      // pegs and the things on them, his is crooked
      c.rect(6, 32, 232, 6, '0').rect(6, 33, 232, 3, 'b');
      for (const x of [34, 76, 160, 202]) c.rect(x - 1, 36, 3, 6, '0').art(x - 9, 40, JACKET);
      c.line(117, 36, 123, 44, '0', 4).art(110, 42, SPORTS_BAG);
      // the bench
      c.rect(8, 104, 230, 6, '0').rect(9, 105, 228, 3, 'b');
      for (const x of [16, 96, 138, 222]) c.rect(x, 110, 5, 16, '0');
      // the open door, a cool corridor behind it
      c.rect(290, 30, 58, 88, '0').rect(294, 34, 50, 84, '4').rect(294, 34, 50, 10, '3').rect(294, 70, 50, 8, 'q').rect(294, 69, 50, 1, '0').rect(294, 78, 50, 1, '0');
      c.rect(312, 37, 16, 3, '8').rect(294, 108, 50, 10, '5');
      c.fill(poly([[294, 118], [344, 118], [330, 144], [262, 144]]), '3');
      c.fill(poly([[344, 34], [360, 26], [360, 128], [344, 118]]), 'f').rect(344, 34, 1, 84, '0').rect(349, 74, 3, 5, 'y');
      for (const x of [34, 76, 160, 202]) sitting(f, x, 106, 128, 'B', 'l');
    }),
    people: [
      { who: 3, shirt: 'ours', x: 34, footY: 123, action: 'idle', frame: 1, view: 0, shadow: false, within: [10, 50, 48, 54] },
      { who: 6, shirt: 'ours', x: 76, footY: 123, action: 'idle', frame: 1, view: 0, faceMood: 'shout', shadow: false, within: [52, 50, 48, 54] },
      { who: 8, shirt: 'ours', x: 160, footY: 123, action: 'idle', frame: 1, view: 0, flip: true, shadow: false, within: [136, 50, 48, 54] },
      { who: 4, shirt: 'ours', x: 202, footY: 123, action: 'idle', frame: 1, view: 0, flip: true, faceMood: 'joy', shadow: false, within: [178, 50, 48, 54] },
      { who: 'star', shirt: 'own', x: 118, footY: 129, action: 'story_sock_pull_up', frame: 4, view: 3, faceMood: 'confident' },
      { who: 'manager', side: true, arm: 'point', x: 258, footY: 134 },
    ],
  },

  // the dog of the club does not look at shirts
  loyal_dog: {
    label: '옛 제자를 알아보고 달려오는 구단의 개',
    when: (s) => (!!s.score || !!s.silent) && !s.away && !s.neutral,
    art: hostedArt((c, _, host) => {
      bands(c, 0, [['3', 14], ['4', 24], ['5', 18]]);
      for (const [x, y, w] of [[62, 11, 46], [206, 8, 60]] as const) c.rect(x, y, w, 4, '5').rect(x + 10, y - 3, w - 24, 3, '5');
      // the small stand on the far side
      c.rect(0, 24, 150, 4, '2').rect(0, 28, 146, 26, '1');
      for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) c.rect(i * 10 + 2, 33 + j * 7, 7, 4, host.dark);
      for (const x of [48, 98, 144]) c.rect(x, 26, 3, 28, '3');
      for (let i = 0; i < 14; i++) c.fill(oval(160 + i * 17, 52, 12, 9 + scatter(i, 5, 5)), i % 2 ? 'g' : 'h');
      c.rect(0, 52, 360, 8, '0').rect(0, 53, 360, 5, host.dark);
      for (let x = 20; x < 360; x += 56) c.rect(x, 55, 24, 1, '7');
      c.rect(0, 60, 360, 84, 'h');
      for (const [y, h] of [[68, 10], [90, 14], [120, 24]] as const) c.rect(0, y, 360, h, 'G');
      // the corner: both lines, the arc, the flag
      c.line(260, 108, 316, 60, '7', 2).rect(0, 108, 262, 2, '8');
      for (let a = 0; a <= 44; a++) { const t = (a / 44) * 2.3; c.rect(Math.round(260 - Math.cos(t) * 24), Math.round(108 - Math.sin(t) * 15), 2, 1, '7'); }
      c.rect(260, 66, 3, 43, '0').rect(261, 66, 1, 42, 'y').fill(poly([[263, 66], [286, 72], [263, 79]]), '0').fill(poly([[263, 68], [282, 72], [263, 77]]), 'P');
      // where he lay a moment ago: his bowl, and the brakes that did not work
      c.fill(oval(34, 130, 27, 6), '5').rect(44, 131, 12, 1, '7').rect(18, 133, 14, 1, '7');
      c.art(12, 116, [...BOWL].reverse());
      for (const [x, y, w] of [[62, 128, 44], [70, 135, 52]] as const) c.rect(x, y, w, 3, 'd').rect(x + 4, y, w - 10, 2, 'e').rect(x - 6, y + 1, 5, 1, 'e').rect(x + w + 2, y, 4, 2, 'e');
      for (const [x, y] of [[104, 122], [110, 126], [98, 118], [116, 134]] as const) c.rect(x, y, 3, 2, 'e');
      c.rect(154, 136, 38, 2, 'g').rect(160, 135, 26, 1, 'g');
      gallopingDog(c, 150, 111);
      // the lead comes along
      LEAD.slice(1).forEach(([x, y], i) => c.line(LEAD[i][0], LEAD[i][1], x, y, 'x', 2));
    }),
    people: [
      { who: 'manager', side: true, x: 338, footY: 108, flip: true },
      { who: 'star', shirt: 'own', x: 222, footY: 134, action: 'foul_get_up', frame: 4, view: 0, flip: true, faceMood: 'joy' },
    ],
  },

  // thrown away long ago; what is well thrown comes back
  boomerang_ride: {
    label: '부메랑을 타고 돌아오는 옛 제자와 기다리는 감독',
    art: photoArt((c, f) => {
      bands(c, 0, [['u', 54], ['v', 27], ['x', 17]]);
      c.fill(oval(222, 66, 33, 33), 'y');
      // table mountains and the plain
      c.fill(poly([[290, 98], [300, 62], [346, 62], [360, 98]]), 'c').fill(poly([[0, 98], [0, 82], [24, 82], [34, 98]]), 'c');
      c.rect(0, 96, 360, 48, 'e').rect(0, 96, 360, 12, 'c').rect(0, 96, 360, 1, 'd').rect(184, 97, 76, 2, 'x').rect(198, 101, 48, 1, 'x');
      c.fill(oval(222, 118, 40, 3), 'd');
      for (const [x, y] of [[146, 128], [298, 124], [330, 136]] as const) c.rect(x, y, 12, 3, 'd').rect(x + 3, y - 3, 2, 4, 'd').rect(x + 8, y - 4, 2, 5, 'd');
      // the way back, once around the mountain
      for (const [x, y] of [[294, 41], [304, 37], [314, 34], [324, 34], [333, 37], [339, 43], [341, 50], [338, 57]] as const) c.rect(x, y, 5, 2, 'x');
      kangaroo(c, 36, 138);
      // the boomerang, he sits in the bend of it
      const wood = join(capsule(166, 38, 7, 220, 66, 9), capsule(220, 66, 9, 280, 50, 7));
      cut(f, wood, 'f');
      f.fill(join(capsule(166, 36, 4, 220, 63, 5), capsule(220, 63, 5, 280, 47, 4)), 'b');
      for (const [a, b] of [[172, 41], [182, 46], [270, 52], [259, 55]] as const) f.tint(box(a - 2, b - 14, 5, 28), { f: 'P', b: 'P' });
      for (const x of [212, 224]) f.rect(x - 1, 60, 8, 20, '0').rect(x, 60, 6, 16, 'V').rect(x - 2, 75, 10, 6, '0').rect(x - 1, 76, 8, 4, '8');
      // his lap lies over the edge of the wood
      f.rect(210, 55, 23, 6, '0').rect(211, 54, 21, 1, 'j').rect(211, 55, 21, 5, 'j').rect(212, 60, 19, 2, '0').rect(221, 57, 1, 4, '0');
    }),
    people: [
      { who: 'manager', x: 96, footY: 138, facing: 'back' },
      { who: 'star', shirt: 'own', x: 221, footY: 79, action: 'corner_arm_raise_signal', frame: 4, view: 1, faceMood: 'joy', shadow: false, within: [186, 0, 70, 62] },
    ],
  },

  // the water has not heard of the move yet
  puddle_shirt: {
    label: '물웅덩이에 비친 옛 유니폼을 내려다보는 옛 제자',
    art: photoArt((c) => {
      bands(c, 0, [['4', 9], ['5', 7], ['x', 8]]);
      for (let i = 0; i < 20; i++) c.fill(oval(i * 20, 28, 14, 7 + scatter(i, 4, 5)), '0');
      c.rect(0, 26, 360, 14, '0').rect(268, 0, 4, 40, '0');
      c.rect(0, 40, 360, 104, 'h').rect(0, 40, 360, 6, 'g').rect(0, 52, 360, 3, '7').rect(0, 55, 360, 1, 'g');
      for (let i = 0; i < 30; i++) c.rect(scatter(i, 6, 356), 60 + scatter(i, 2, 80), 3, 1, 'G');
      // the puddle holds the evening the other way up
      const pool = (r: number): Shape => ({
        ...box(0, 60, 360, 84),
        has: (x, y) => {
          const bow = Math.sqrt(Math.max(0, 1 - (Math.min(0, x - 110) / (92 + r)) ** 2));
          const open = Math.max(0, Math.min(1, (x - 146) / 110));
          return x > 18 - r && y >= 86 - (21 + r - Math.sin(x / 34) * 1.5) * bow && y < 86 + (20 + r) * bow + 46 * open * open * (3 - 2 * open);
        },
      });
      const water = pool(0);
      c.fill(pool(3), 'd').fill(water, '3');
      const layer = (y: number, h: number): Shape => ({ ...box(0, y, 360, h), has: (x, yy) => yy >= y && yy < y + h && water.has(x, yy) });
      c.fill(layer(60, 11), '0').fill(layer(71, 7), 'x').fill(layer(78, 15), '5').fill(layer(93, 29), '4');
      for (let i = 0; i < 20; i++) c.fill({ ...oval(i * 20, 70, 14, 4 + scatter(i, 4, 4)), has: (x, y) => water.has(x, y) && oval(i * 20, 70, 14, 4 + scatter(i, 4, 4)).has(x, y) }, '0');
      // clouds that move off
      for (const [x, y, w] of [[196, 101, 46], [306, 98, 34]] as const) c.rect(x, y, w, 4, '5').rect(x + 8, y + 4, w - 20, 3, '5');
      // the mast over there is out of the picture, its lamps are down here
      c.rect(268, 70, 4, 48, '0').rect(255, 118, 30, 12, '0');
      for (let i = 0; i < 4; i++) c.rect(257 + i * 7, 120, 5, 7, 'a');
      for (const [x, y, w] of [[44, 88, 30], [300, 114, 34], [230, 137, 26], [312, 134, 24]] as const) c.rect(x, y, w, 1, '6');
      // what he sees: every wave pushes it a little to the side
      OLD_KIT.forEach((row, j) => {
        const push = [0, 0, 1, 1, 1, 0, 0, -1, -1][j % 9];
        if (j !== 12 && j !== 28) for (let i = 0; i < row.length; i++) if (row[i] !== '.' && water.has(115 + push + i, 66 + j)) c.px(115 + push + i, 66 + j, row[i]);
      });
      for (const [x, y, w] of [[100, 78, 14], [148, 94, 16]] as const) c.rect(x, y, w, 1, '6');
      // the last drop of the rain
      for (const [rx, ry, ink] of [[9, 2, '7'], [22, 5, '6']] as const)
        for (let a = 0; a < 160; a++) c.px(Math.round(222 + Math.cos(a / 25.5) * rx), Math.round(120 + Math.sin(a / 25.5) * ry), ink);
    }),
    people: [{ who: 'star', shirt: 'own', x: 130, footY: 64, action: 'idle', frame: 1, view: 3, faceMood: 'dejected' }],
  },

  // he did not want to come off the old page
  sticker_move: {
    label: '선수 스티커 앨범에서 다른 쪽으로 옮겨 붙은 옛 제자',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 144, '1');
      for (const [x, w] of [[0, 30], [330, 40], [300, 18]] as const) c.fill(poly([[x, 0], [x + w, 0], [x + w - 24, 144], [x - 30, 144]]), '2');
      const torch = oval(182, 64, 124, 66);
      c.fill(oval(182, 64, 152, 84), '2').fill(torch, '3');
      // the open album
      c.rect(44, 8, 272, 130, '0').rect(46, 10, 268, 126, 'e').rect(50, 13, 128, 119, '2').rect(182, 13, 128, 119, '2').rect(178, 10, 4, 126, '0');
      c.tint(torch, { 2: 'p' });
      c.tint({ ...torch, x0: 182 }, { p: 'q' });
      for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
        const lit = i === 1 || !j;
        if (i !== 1 || j) sticker(c, 56 + i * 41, 19 + j * 54, lit || i === 2);
        if (i || j) sticker(c, 189 + i * 41, 19 + j * 54, lit ? i < 2 || !j : i === 0);
      }
      // the old place: pale, and one corner of him stayed
      c.rect(97, 19, 34, 46, '0').rect(98, 20, 32, 44, '7').fill(poly([[111, 64], [116, 59], [118, 54], [124, 52], [126, 46], [130, 44], [130, 64]]), '0').fill(poly([[113, 64], [118, 59], [120, 55], [125, 53], [127, 47], [130, 45], [130, 64]]), '8').fill(poly([[117, 61], [120, 58], [122, 55], [126, 54], [127, 50], [127, 61]]), '4');
      c.rect(188, 18, 38, 49, '0').rect(189, 19, 36, 47, '8').rect(191, 21, 32, 43, '4');
      // sticking plaster
      for (const [x, y, d] of [[219, 20, 1], [190, 63, 1]] as const) {
        cut(f, poly([[x - 9 * d, y - 6], [x - 5, y - 10], [x + 11, y + 4], [x + 7, y + 8]]), 'x');
        f.fill(poly([[x - 3, y - 3], [x, y - 6], [x + 5, y - 1], [x + 2, y + 3]]), '7');
      }
      // a small hand in a striped pyjama sleeve holds the torch
      cut(f, poly([[322, 116], [344, 94], [366, 116], [344, 138]]), 'r');
      cut(f, poly([[312, 110], [338, 84], [345, 93], [321, 117]]), '6');
      cut(f, poly([[308, 107], [335, 80], [339, 84], [312, 111]]), 'a');
      cut(f, poly([[334, 142], [360, 116], [360, 144], [334, 144]]), '5');
      for (const x of [340, 350, 360]) f.fill(poly([[x, 144], [x + 24, 120], [x + 24, 125], [x + 5, 144]]), '7');
      cut(f, join(oval(346, 122, 11, 11), capsule(336, 124, 3, 328, 117, 2.6)), 'x');
      for (const [x, y] of [[340, 114], [345, 118], [350, 122]] as const) f.line(x, y, x + 6, y - 6, 'v', 1);
    }),
    people: [{ who: 'star', shirt: 'own', x: 208, footY: 80, action: 'corner_arm_raise_signal', frame: 4, view: 1, faceMood: 'joy', shadow: false, within: [176, 10, 47, 54] }],
  },

  // some things were always this small, one just did not notice
  old_desk: {
    label: '작아진 책상을 무릎으로 들어 올린 옛 제자와 칠판을 가리키는 감독',
    art: photoArt((c, f) => {
      c.rect(0, 0, 360, 102, '4').rect(0, 0, 360, 6, '3').rect(0, 84, 360, 18, 'e').rect(0, 83, 360, 2, 'f');
      c.rect(0, 102, 360, 42, 'd').rect(0, 101, 360, 1, '0');
      for (const y of [112, 126]) c.rect(0, y, 360, 1, '0');
      // two tall windows and what they throw in
      for (const x of [14, 70]) c.rect(x - 3, 9, 44, 62, '2').rect(x, 12, 38, 56, '6').rect(x, 54, 38, 14, '7').rect(x + 18, 12, 2, 56, '2').rect(x, 32, 38, 2, '2').rect(x - 5, 70, 48, 3, '7');
      const beam = (x: number) => poly([[x + 38, 12], [x + 130, 92], [x + 162, 144], [x + 104, 144], [x, 69]]);
      const light = join(beam(14), beam(70));
      const panes = join(box(11, 9, 44, 65), box(67, 9, 44, 65));
      c.tint({ ...light, has: (x, y) => light.has(x, y) && !panes.has(x, y) }, { 4: '5', 3: '4', e: 'f', d: 'e', f: 'b' });
      for (const [x, y] of DUST.slice(0, 9)) c.px(x, y, '7');
      // the board
      c.rect(166, 14, 124, 68, '0').rect(167, 15, 122, 66, 'f').rect(170, 18, 116, 60, 'h').rect(168, 80, 120, 3, 'b');
      c.frame(176, 24, 104, 46, '6').rect(227, 24, 1, 46, '6').frame(176, 36, 16, 22, '6').frame(264, 36, 16, 22, '6');
      for (const [x, y] of [[202, 30], [208, 46], [200, 60], [236, 34], [240, 58]] as const) c.fill(oval(x, y, 3, 3), '8').px(x - 1, y, 'h').px(x, y - 1, 'h').px(x - 1, y - 1, 'h').px(x, y, 'h');
      c.rect(212, 46, 34, 2, 'y').fill(poly([[245, 41], [254, 47], [245, 53]]), 'y');
      // the teacher's desk
      c.rect(196, 92, 66, 5, '0').rect(197, 93, 64, 2, 'b').rect(200, 97, 58, 20, '0').rect(201, 97, 56, 18, 'f').rect(206, 101, 20, 11, 'e').rect(232, 101, 20, 11, 'e');
      c.art(240, 82, APPLE).rect(204, 88, 22, 4, '0').rect(205, 89, 20, 2, 'P').rect(206, 84, 18, 4, '0').rect(207, 85, 16, 2, '7');
      schoolDesk(c, -14, 140);
      schoolDesk(c, 166, 140);
      schoolChair(c, 84, 140);
      // his legs do not go under it: the desk stands on his knees
      const up = (x: number) => Math.round((144 - x) / 3);
      const slant = (x: number, y: number, w: number, h: number, ink: string) => { for (let i = x; i < x + w; i++) f.rect(i, y - up(i), 1, h, ink); };
      slant(111, 123, 28, 7, '0');
      slant(112, 123, 26, 6, 'f');
      f.rect(109, 117, 3, 15, '0').rect(136, 126, 3, 14, '0');
      const thigh = (knee: number) => capsule(knee - 22, 122, 3.6, knee, 120, 3.6);
      for (const knee of [127, 118]) {
        cut(f, join(capsule(knee, 120, 3.6, knee, 136, 2.8), thigh(knee)), 'V');
        f.rect(knee - 3, 134, 13, 7, '0').rect(knee - 2, 135, 11, 4, '8');
      }
      f.fill({ ...thigh(118), x1: 112 }, 'j').rect(93, 118, 12, 2, 'j');
      slant(107, 118, 37, 5, '0');
      slant(108, 119, 35, 3, 'b');
      // the exercise book is on its way down
      slant(124, 115, 15, 3, '0');
      slant(125, 116, 13, 2, '8');
    }, [['hero-pixel-twinkle-slow', (c) => { for (const [x, y] of DUST.slice(9)) c.px(x, y, '8'); }]]),
    people: [
      { who: 'manager', side: true, arm: 'point', x: 312, footY: 112, flip: true },
      { who: 'star', shirt: 'own', x: 98, footY: 138, action: 'idle', frame: 1, view: 0, shadow: false, within: [60, 60, 64, 58] },
    ],
  },

  // both shirts are dry long ago, nobody takes them in
  tangled_sleeves: {
    label: '빨랫줄에서 소매가 얽힌 두 유니폼과 발코니의 옛 제자',
    art: photoArt((c, f) => {
      bands(c, 0, [['1', 34], ['2', 26], ['3', 18], ['4', 30]]);
      for (const [x, y] of [[24, 14], [70, 30], [108, 10], [150, 40], [40, 50]] as const) c.px(x, y, '6');
      // the town down there
      for (let i = 0; i < 20; i++) { const h = 8 + scatter(i, 3, 18); c.rect(i * 18 - 6, 96 - h, 18, 60, i % 3 ? '2' : '3'); if (i % 4 === 1) c.rect(i * 18, 90 - h, 5, 8, '2'); }
      for (let i = 0; i < 15; i++) {
        const top = 92 + scatter(i, 8, 14);
        c.rect(i * 24 - 6, top, 24, 60, i % 2 ? '0' : '1');
        for (let j = 0; j < 8; j++) if (scatter(i * 8 + j, 2, 10) < 5) c.rect(i * 24 - 2 + (j % 4) * 5, top + 5 + (j >> 2) * 8, 2, 3, j % 3 ? 'b' : 'y');
      }
      // railing and floor
      c.rect(0, 126, 360, 18, '3').rect(0, 126, 360, 1, '5');
      for (let x = 4; x < 332; x += 12) c.rect(x, 96, 2, 28, '4');
      c.rect(0, 92, 332, 4, '5').rect(0, 95, 332, 1, '0').rect(0, 122, 332, 2, '4');
      // the balcony door, the only light
      c.rect(330, 0, 30, 130, '0').rect(336, 0, 24, 128, 'b').rect(342, 0, 18, 128, 'y');
      c.fill(poly([[334, 128], [360, 128], [360, 144], [270, 144]]), 'f');
      // the line and the two of them
      for (let x = 0; x < 332; x++) c.rect(x, 12 + Math.round(Math.sin((x / 331) * Math.PI) * 8), 1, 1, '6');
      const inner = (...pts: readonly (readonly [number, number])[]) => join(...pts.slice(1).map((p, i) => capsule(pts[i][0], pts[i][1], 5 - i * 0.6, p[0], p[1], 4.4 - i * 0.6)));
      cut(c, inner([186, 28], [212, 44], [235, 52], [239, 60], [234, 66]), 'p');
      cut(c, inner([276, 28], [252, 44], [229, 50], [220, 58], [224, 66]), 'Q');
      c.rect(222, 67, 6, 4, '0').rect(223, 66, 5, 4, 'T').rect(229, 67, 8, 5, '0').rect(230, 66, 6, 5, 's');
      hangingShirt(c, 162, 21, ['p', 'p', 's'], -1);
      hangingShirt(c, 270, 21, ['Q', 'q', 'T'], 1);
      for (const x of [164, 190, 272, 298]) c.rect(x, 16, 3, 8, '0').rect(x + 1, 17, 1, 6, 'y');
      c.rect(181, 51, 9, 9, '0').rect(182, 52, 7, 7, '6').rect(184, 54, 3, 3, '5');
      // an old crate to sit on
      f.rect(214, 123, 36, 18, '0').rect(215, 124, 34, 4, 'b').rect(215, 129, 34, 5, 'f').rect(215, 135, 34, 5, 'f').rect(218, 124, 3, 16, 'e').rect(243, 124, 3, 16, 'e');
      cut(f, oval(232, 121, 11, 4.4), 'j');
      f.rect(232, 120, 1, 5, '0');
    }, [['hero-pixel-twinkle-slow', (c) => { for (const [x, y] of [[37, 100], [99, 104], [147, 108], [283, 103]] as const) c.rect(x, y, 2, 3, 'a'); }]]),
    people: [{ who: 'star', shirt: 'own', x: 232, footY: 137, action: 'idle', frame: 2, view: 4, shadow: false, within: [202, 60, 60, 61] }],
  },

  // he scored and lifts his hands; behind the back of the manager, where only we can see it, a thumb goes up
  dugout_glass: {
    label: '장갑 낀 엄지를 등 뒤로 세운 감독과 벤치 유리 너머 두 손을 든 옛 제자',
    when: (s) => !!s.scored && !!s.score,
    art: withInk(hostedArt((c, f, host) => {
      c.rect(0, 0, 360, 144, '1');
      crowd(c, 0, 14, 360, 30, host.crowd, 6);
      c.rect(0, 46, 360, 9, '0').rect(0, 47, 360, 6, host.dark);
      c.rect(0, 55, 360, 89, 'g');
      for (let x = 10; x < 360; x += 80) c.rect(x, 55, 40, 89, 'h');
      c.rect(0, 64, 360, 1, '6').rect(0, 122, 360, 2, '7');
      mini(c, 306, 88, 'theirs', 'run', true);
      mini(c, 326, 96, 'theirs', 'run', true);
      mini(c, 290, 80, 'theirs', 'run', true);
      // frame of the shelter
      f.rect(0, 0, 360, 8, '0').rect(0, 8, 360, 2, '3').rect(0, 0, 8, 144, '0').rect(346, 0, 14, 144, '0').rect(344, 8, 2, 136, '3');
      // rain runs down the pane, but not over the two of them
      for (let i = 0; i < 14; i++) {
        const x = 18 + i * 23 + scatter(i, 4, 12);
        const y = 12 + scatter(i, 9, 60);
        const h = 10 + scatter(i, 2, 34);
        if ((x > 214 && x < 266) || (x > 92 && x < 144)) continue;
        c.rect(x, y, 1, h, '4').rect(x, y + h, 2, 3, '6').px(x, y + h + 1, '8');
      }
      for (let i = 0; i < 16; i++) c.rect(14 + scatter(i, 14, 326), 12 + scatter(i, 21, 116), 2, 2, '5');
      // what only we can see
      f.art(115, 111, THUMB_UP).art(106, 117, GLOVE);
      for (let i = 0; i < 5; i++) f.rect(32 + i * 68, 129, 40, 15, '0').rect(30 + i * 68, 131, 44, 13, '0').rect(33 + i * 68, 130, 38, 14, host.dark).rect(31 + i * 68, 132, 42, 12, host.dark).rect(33 + i * 68, 130, 38, 2, host.main).rect(36 + i * 68, 137, 32, 1, '0');
    }), { w: '#7a8cab' }),
    people: [
      { who: 'star', shirt: 'own', x: 240, footY: 118, action: 'react_innocent_palms', frame: 1, view: 3, faceMood: 'dejected' },
      { who: 'manager', x: 118, footY: 140, facing: 'back', shadow: false },
    ],
  },

  // a guest knows how to behave
  goal_doormat: {
    label: '옛 골문 앞 매트에 신발을 터는 옛 제자',
    when: (s) => !!s.silent,
    art: photoArt((c, f) => {
      bands(c, 0, [['1', 22], ['2', 20], ['u', 40]]);
      for (let i = 0; i < 20; i++) c.fill(oval(i * 20, 82, 14, 5 + scatter(i, 7, 6)), '0');
      c.rect(0, 80, 360, 6, '0').rect(0, 84, 360, 60, 'g');
      for (let x = 24; x < 360; x += 72) c.rect(x, 84, 36, 60, 'h');
      mesh(c, [[88, 32], [280, 32], [280, 90], [88, 90]], 8, '4');
      // the porch lamp and as far as it reaches
      c.tint(oval(97, 58, 34, 32), { u: 'v', 2: 'v', 1: 'u', 0: '1', g: 'h', h: 'G', 4: '5' });
      c.tint(oval(97, 58, 20, 19), { v: 'x', 5: '6' });
      c.tint(oval(120, 112, 96, 24), { g: 'h', h: 'G', G: 'H' });
      c.rect(84, 28, 196, 4, '8').rect(84, 28, 4, 78, '8').rect(276, 28, 4, 78, '8').rect(0, 105, 360, 2, '7');
      // slippers for everybody, one pair is put a little closer
      for (const [x, s, ink] of [[182, 1, 'P'], [212, 1, '5'], [231, 2, 'x'], [246, 0, 'v'], [262, 2, 'b']] as const) slippers(c, x, 102, s, ink);
      // the mat
      c.fill(poly([[126, 112], [184, 112], [190, 124], [120, 124]]), '0').fill(poly([[128, 113], [182, 113], [187, 122], [123, 122]]), 'b');
      for (let x = 126; x < 186; x += 4) c.rect(x, 114, 2, 7, 'f');
      c.rect(122, 124, 67, 2, 'd');
      for (const [x, y] of [[142, 119], [166, 117], [172, 120], [149, 121], [193, 126], [116, 127]] as const) c.rect(x, y, 3, 2, 'd');
      f.art(138, 86, BALL);
      // the lantern
      f.rect(88, 46, 10, 2, '0').rect(96, 46, 2, 5, '0').fill(poly([[91, 56], [94, 51], [100, 51], [103, 56]]), '0').rect(91, 56, 12, 14, '0').rect(93, 57, 8, 11, 'y').rect(95, 59, 4, 8, 'a').rect(93, 70, 8, 2, '0');
    }),
    people: [{ who: 'star', shirt: 'own', x: 154, footY: 120, action: 'walk_scan', frame: 2, view: 1 }],
  },

  // he comes out into the rain and fetches his old boss
  shared_umbrella: {
    label: '비 오는 원정 구장 앞에서 감독을 마중 나온 옛 제자',
    when: (s) => !!s.away,
    art: photoArt((c, f) => {
      bands(c, 0, [['1', 24], ['2', 40], ['3', 50]]);
      // their ground and its gate
      c.fill(poly([[204, 114], [204, 40], [360, 10], [360, 114]]), '1').fill(poly([[200, 36], [360, 4], [360, 9], [200, 41]]), '4');
      c.rect(236, 34, 24, 82, '0').rect(238, 36, 20, 80, 'q').rect(324, 34, 24, 82, '0').rect(326, 36, 20, 80, 'q');
      c.rect(230, 20, 124, 18, '0').rect(232, 22, 120, 14, 'Q').rect(232, 33, 120, 2, 'T').fill(oval(292, 27, 13, 13), '0').fill(oval(292, 27, 11, 11), 'T').fill(oval(292, 27, 7, 7), 'Q');
      c.rect(260, 41, 64, 75, 'f').fill(poly([[260, 116], [272, 60], [312, 60], [324, 116]]), 'e').rect(272, 41, 40, 60, 'b').rect(280, 56, 24, 45, 'y');
      for (const x of [260, 266, 272, 310, 316, 322]) c.rect(x, 52, 2, 64, '0');
      for (const y of [58, 104]) c.rect(260, y, 14, 2, '0').rect(310, y, 14, 2, '0');
      c.rect(284, 41, 16, 3, '0').rect(286, 44, 12, 5, 'a');
      // wet ground
      c.rect(0, 114, 360, 30, '1').rect(0, 114, 360, 1, '4');
      c.fill(poly([[262, 115], [322, 115], [330, 144], [236, 144]]), 'e');
      for (const [y, w, ink] of [[118, 40, 'b'], [122, 30, 'y'], [127, 36, 'b'], [133, 24, 'y'], [139, 32, 'b']] as const) c.rect(292 - (w >> 1), y, w, 2, ink);
      for (const [x, y, w] of [[92, 136, 40], [206, 134, 26]] as const) c.fill(oval(x, y, w, 4), '3').rect(x - 12, y, 18, 1, '5');
      // our bus has just stopped
      c.rect(0, 36, 34, 84, '0').rect(0, 38, 31, 80, '2').rect(0, 44, 31, 34, '4').rect(0, 84, 31, 5, 'P').rect(26, 38, 2, 42, '0');
      c.fill(poly([[34, 98], [130, 106], [130, 130], [34, 108]]), '4');
      c.fill(oval(28, 103, 7, 7), '0').fill(oval(28, 103, 5, 5), 'a').fill(oval(10, 120, 13, 13), '0').fill(oval(10, 120, 6, 6), '5');
      // the shaft goes up behind the manager, the canopy is over him alone
      c.line(155, 101, 183, 62, '0', 3).line(156, 101, 184, 62, '7', 1);
      const canopy = (r: number): Shape => ({ ...oval(188, 66, 34 + r, 24 + r), has: (x, y) => y < 66 + r && oval(188, 66, 34 + r, 24 + r).has(x, y) });
      f.fill(canopy(1), '0').fill(canopy(0), 'Q');
      f.tint({ ...oval(188, 66, 34, 24), has: (x, y) => { const u = (x - 188) / Math.sqrt(Math.max(0.05, 1 - ((66 - y) / 24) ** 2)); return Math.abs(u) > 12 && Math.abs(u) < 25; } }, { Q: 'T' });
      f.rect(187, 38, 3, 4, '0');
      for (const x of [160, 176, 200, 216]) f.fill(oval(x, 68, 7, 4), '0');
      // rain on everybody else
      for (let i = 0; i < 120; i++) {
        const x = scatter(i, 5, 372);
        const y = scatter(i, 17, 136);
        if (x > 150 && x < 226 && y > 34 && y < 126) continue;
        f.rect(x, y, 1, 4, '5').rect(x - 1, y + 4, 1, 4, i % 3 ? '4' : '6');
      }
      for (const x of [122, 151]) f.rect(x, 130, 3, 1, '7');
    }, [['hero-pixel-twinkle', (c) => { for (const [x, y] of [[110, 133], [222, 131], [118, 128], [157, 128]] as const) c.rect(x, y, 2, 1, '7'); }]]),
    people: [
      { who: 'star', shirt: 'own', x: 138, footY: 128, action: 'mate_point_thanks', frame: 4, view: 0 },
      { who: 'manager', side: true, step: 2, x: 188, footY: 128 },
    ],
  },
} as const satisfies Record<string, ChroniclePicture>;
