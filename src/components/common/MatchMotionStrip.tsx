import { useMemo } from 'react';
import { heroFrameGrid, renderHeroFrame } from '../../engine/pitchHeroSpriteRig';
import { bakeClubhousePlayerFrameGrid, PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from '../../engine/pitchPixelSprites';
import type { PitchSpriteAction } from '../../engine/pitchSimTypes';
import { makePlayerAppearance, type PlayerAppearance } from '../../types/appearance';
import type { ManagerAvatarConfig } from '../../types/game';
import { PixelManagerAvatar } from './PixelManagerAvatar';
import { PixelSenderPortrait } from './PixelSenderPortrait';

/** One path per colour of a `size` x `size` picture. */
function colourPaths(size: number, at: (x: number, y: number) => string | null): { fill: string; d: string }[] {
  const byFill = new Map<string, string[]>();
  for (let y = 0; y < size; y += 1) {
    let x = 0;
    while (x < size) {
      const c = at(x, y);
      let w = 1;
      while (x + w < size && at(x + w, y) === c) w += 1;
      if (c) {
        const run = `M${x} ${y}h${w}v1h-${w}z`;
        const runs = byFill.get(c);
        if (runs) runs.push(run);
        else byFill.set(c, [run]);
      }
      x += w;
    }
  }
  return [...byFill].map(([fill, runs]) => ({ fill, d: runs.join('') }));
}

interface Shot {
  readonly label: string;
  readonly action: PitchSpriteAction;
  readonly frame: number;
  readonly look: PlayerAppearance;
}

const KIT = '#b4232c';
const KIT_TRIM = '#f4f4f5';
const LOOKS = {
  tidy: makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'),
  long: makePlayerAppearance('L', 1, 'long_flow', 'blonde', 'sharp'),
  dreads: makePlayerAppearance('M', 5, 'dreads', 'black', 'normal', 'goatee'),
  spiky: makePlayerAppearance('M', 3, 'spiky', 'black', 'gentle'),
} as const;

const KEEPER_KIT = '#7c3aed';
const SCENE_W = 168;
const SCENE_H = 104;

interface Finish {
  readonly label: string;
  /** the scorer and the keeper: their frame, and where their picture starts in the scene */
  readonly man: Shot & { readonly x: number };
  readonly keeper: Shot & { readonly x: number };
  /** the way the ball goes, 0..1 along it */
  readonly way: (t: number) => readonly [number, number];
  /** the ball is this far along it */
  readonly ballAt: number;
}

const bez = (a: readonly [number, number], c: readonly [number, number], b: readonly [number, number]) => (t: number): readonly [number, number] => [
  (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t ** 2 * b[0],
  (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t ** 2 * b[1],
];

/** v15.5 the three finishes of a man through on goal: the ball's way tells them apart */
const FINISHES: readonly Finish[] = [
  {
    label: '구석으로',
    man: { label: '', action: 'shot_side_foot_place', frame: 3, look: LOOKS.tidy, x: -24 },
    keeper: { label: '', action: 'gk_dive', frame: 4, look: LOOKS.long, x: 46 },
    way: bez([38, 92], [90, 99], [156, 91]),
    ballAt: 0.94,
  },
  {
    label: '칩슛',
    man: { label: '', action: 'shot_chip_scoop', frame: 3, look: LOOKS.long, x: -24 },
    keeper: { label: '', action: 'gk_one_v_one_spread', frame: 4, look: LOOKS.tidy, x: 42 },
    way: bez([36, 88], [92, -62], [154, 82]),
    ballAt: 0.6,
  },
  {
    label: '키퍼 제치기',
    man: { label: '', action: 'sprint', frame: 2, look: LOOKS.dreads, x: 58 },
    keeper: { label: '', action: 'gk_dive', frame: 8, look: LOOKS.spiky, x: -2 },
    way: bez([8, 66], [58, 116], [130, 92]),
    ballAt: 1,
  },
];

const BALL = [
  '...ooooo...',
  '..owwwwwo..',
  '.owwwkwwwo.',
  'okwwkkkwwko',
  'owwwkkkwwwo',
  'owwwwwwwwwo',
  'owkwwwwwkwo',
  'okkkwwwkkko',
  '.okwwwwwko.',
  '..owwkwwo..',
  '...ooooo...',
] as const;
const BALL_FILL: Readonly<Record<string, string>> = { o: '#0f172a', w: '#f8fafc', k: '#334155' };

/** A figure of the match in the scene; the keeper looks the other way. */
function SceneFigure({ shot, x, keeper = false }: { shot: Shot; x: number; keeper?: boolean }) {
  const { size, paths } = useMemo(() => {
    const spec = resolveSdCharacterSpec({
      appearance: shot.look,
      kitPrimary: keeper ? KEEPER_KIT : KIT,
      kitSecondary: KIT_TRIM,
      isGk: keeper,
      playerId: `whats-new-${keeper ? 'gk' : 'man'}-${shot.action}`,
    });
    const strip = PITCH_SPRITE_ACTION_SPECS[shot.action];
    const grid = heroFrameGrid(renderHeroFrame(spec, poseForFrameView(strip.startFrame + Math.min(strip.frameCount - 1, shot.frame), 0)));
    return { size: grid.w, paths: colourPaths(grid.w, (px, py) => grid.get(px, py)) };
  }, [shot, keeper]);
  return (
    <g transform={keeper ? `translate(${x + size} 4) scale(-1 1)` : `translate(${x} 4)`}>
      {paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </g>
  );
}

function FinishCard({ finish }: { finish: Finish }) {
  const dots: (readonly [number, number])[] = [];
  let last: readonly [number, number] = finish.way(0);
  for (let t = 0; t <= finish.ballAt; t += 0.01) {
    const at = finish.way(t);
    if (t === 0 || Math.hypot(at[0] - last[0], at[1] - last[1]) >= 7) {
      dots.push(at);
      last = at;
    }
  }
  const [bx, by] = finish.way(finish.ballAt).map(Math.round);
  return (
    <figure className="overflow-hidden rounded-md border border-line bg-[#24512f]">
      <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
        {/* the goal */}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={`h${i}`} x={148} y={38 + i * 10} width={20} height={1} fill="#ffffff" opacity={0.28} />
        ))}
        {[0, 1, 2].map((i) => (
          <rect key={`v${i}`} x={153 + i * 6} y={32} width={1} height={64} fill="#ffffff" opacity={0.28} />
        ))}
        <rect x={146} y={30} width={22} height={3} fill="#f8fafc" />
        <rect x={146} y={30} width={3} height={68} fill="#f8fafc" />
        <SceneFigure shot={finish.keeper} x={finish.keeper.x} keeper />
        {dots.map(([x, y]) => (
          <rect key={`${x}:${y}`} x={Math.round(x) - 1} y={Math.round(y) - 1} width={3} height={3} fill="#fde68a" />
        ))}
        <SceneFigure shot={finish.man} x={finish.man.x} />
        {BALL.map((row, y) =>
          [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}:${y}`} x={bx - 5 + x} y={by - 5 + y} width={1} height={1} fill={BALL_FILL[c]} />)),
        )}
      </svg>
      <figcaption className="bg-raised py-1">{finish.label}</figcaption>
    </figure>
  );
}

/** v15.2 a clubhouse walker in a training bib */
function ClubhouseShot() {
  const { size, paths } = useMemo(() => {
    const grid = bakeClubhousePlayerFrameGrid(
      { appearance: LOOKS.dreads, kitPrimary: KIT, kitSecondary: KIT_TRIM, isGk: false, playerId: 'whats-new-bib', bib: '#38bdf8' },
      'front',
      1,
    );
    return { size: grid.w, paths: colourPaths(grid.w, (x, y) => grid.get(x, y)) };
  }, []);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
      {paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}

const PHONE_FACES = [
  { label: '휴대폰', channel: 'player', mood: 'pleased', look: LOOKS.long },
  { label: '주장', channel: 'captain', mood: 'stern', look: LOOKS.tidy },
] as const;

/** v15.3 four outfits each; hers show two of the new ones */
const COACHES: readonly { readonly label: string; readonly avatar: ManagerAvatarConfig }[] = [
  { label: '클래식 수트', avatar: { gender: 'male', skinTone: 'light', hairStyle: 'parted', hairColor: 'black', outfit: 'classic_suit' } },
  { label: '네이비 코트', avatar: { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'brown', outfit: 'navy_coat' } },
  { label: '트레이닝복', avatar: { gender: 'male', skinTone: 'warm', hairStyle: 'fluffy', hairColor: 'blonde', outfit: 'team_tracksuit' } },
  { label: '골드 라펠', avatar: { gender: 'male', skinTone: 'tan', hairStyle: 'buzz', hairColor: 'black', outfit: 'gold_lapel_suit' } },
  { label: '블레이저', avatar: { gender: 'female', skinTone: 'light', hairStyle: 'long_wave', hairColor: 'black', outfit: 'female_blazer' } },
  { label: '크롭 티', avatar: { gender: 'female', skinTone: 'peach', hairStyle: 'ponytail', hairColor: 'brown', outfit: 'female_crop_denim' } },
  { label: '드레스', avatar: { gender: 'female', skinTone: 'light', hairStyle: 'updo_bun', hairColor: 'auburn', outfit: 'female_evening_dress' } },
  { label: '머플러 코트', avatar: { gender: 'female', skinTone: 'warm', hairStyle: 'bob', hairColor: 'black', outfit: 'female_heritage_scarf_coat' } },
];

function ShotCard({ shot }: { shot: Shot }) {
  return (
    <figure className="overflow-hidden rounded-md border border-line bg-[#24512f]">
      <FrameShot shot={shot} />
      <figcaption className="bg-raised py-1">{shot.label}</figcaption>
    </figure>
  );
}

/** One frame, dot for dot: the 2D match's own. */
function FrameShot({ shot }: { shot: Shot }) {
  const { size, paths } = useMemo(() => {
    const spec = resolveSdCharacterSpec({
      appearance: shot.look,
      kitPrimary: KIT,
      kitSecondary: KIT_TRIM,
      isGk: false,
      playerId: `whats-new-${shot.action}`,
    });
    const strip = PITCH_SPRITE_ACTION_SPECS[shot.action];
    const pose = poseForFrameView(strip.startFrame + Math.min(strip.frameCount - 1, shot.frame), 0);
    const grid = heroFrameGrid(renderHeroFrame(spec, pose));
    return { size: grid.w, paths: colourPaths(grid.w, (x, y) => grid.get(x, y)) };
  }, [shot]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
      {paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}

const PHOTO: Shot = { label: '뉴스', action: 'celebrate_fist_pump', frame: 1, look: LOOKS.spiky };

/** The pictures of the update popup, drawn by the match's own figures. Loaded with the popup only. */
export default function MatchMotionStrip({ set }: { set: 'finishes' | 'places' | 'managers' }) {
  if (set === 'managers') {
    return (
      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-200">
        {COACHES.map(({ label, avatar }) => (
          <figure key={label} className="overflow-hidden rounded-md border border-line bg-[#24512f]">
            <PixelManagerAvatar avatar={avatar} clubPrimaryColor={KIT} clubSecondaryColor={KIT_TRIM} size={96} className="mx-auto block h-auto w-full max-w-32 px-1 pt-1.5" />
            <figcaption className="truncate bg-raised py-1">{label}</figcaption>
          </figure>
        ))}
      </div>
    );
  }
  if (set === 'places') {
    return (
      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-200">
        <figure className="overflow-hidden rounded-md border border-line bg-[#24512f]">
          <ClubhouseShot />
          <figcaption className="bg-raised py-1">클럽하우스</figcaption>
        </figure>
        <ShotCard shot={PHOTO} />
        {PHONE_FACES.map((face) => (
          <figure key={face.label} className="flex flex-col overflow-hidden rounded-md border border-line bg-canvas">
            <div className="flex flex-1 items-center justify-center py-1">
              <PixelSenderPortrait
                channel={face.channel}
                seed={`whats-new-${face.label}`}
                mood={face.mood}
                size={64}
                accentColor={KIT}
                player={{ id: `whats-new-${face.label}`, isGk: false, appearance: face.look, kitSecondary: KIT_TRIM }}
              />
            </div>
            <figcaption className="bg-raised py-1">{face.label}</figcaption>
          </figure>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-bold text-slate-200">
      {FINISHES.map((finish) => (
        <FinishCard key={finish.label} finish={finish} />
      ))}
    </div>
  );
}
