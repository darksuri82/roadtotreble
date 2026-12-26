import { useMemo } from 'react';
import { HERO_CELL, renderHeroFrame } from '../../engine/pitchHeroSpriteRig';
import { PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from '../../engine/pitchPixelSprites';
import type { PitchSpriteAction } from '../../engine/pitchSimTypes';
import { makePlayerAppearance, type PlayerAppearance } from '../../types/appearance';
import { MatchPlayerFigure } from './MatchFigures';

/** The art's own colours, one path each: a frame of the 2D match, dot for dot. */
function heroPaths(pixels: Int32Array): { fill: string; d: string }[] {
  const byFill = new Map<number, string[]>();
  for (let y = 0; y < HERO_CELL; y += 1) {
    let x = 0;
    while (x < HERO_CELL) {
      const c = pixels[y * HERO_CELL + x];
      let w = 1;
      while (x + w < HERO_CELL && pixels[y * HERO_CELL + x + w] === c) w += 1;
      if (c >= 0) {
        const run = `M${x} ${y}h${w}v1h-${w}z`;
        const runs = byFill.get(c);
        if (runs) runs.push(run);
        else byFill.set(c, [run]);
      }
      x += w;
    }
  }
  return [...byFill].map(([c, runs]) => ({ fill: `#${c.toString(16).padStart(6, '0')}`, d: runs.join('') }));
}

interface Shot {
  readonly label: string;
  readonly action: PitchSpriteAction;
  readonly frame: number;
  readonly look: PlayerAppearance;
  readonly isGk?: boolean;
}

const KIT = '#b4232c';
const KIT_TRIM = '#f4f4f5';
const LOOKS = {
  tidy: makePlayerAppearance('M', 2, 'short_neat', 'dark_brown', 'normal'),
  long: makePlayerAppearance('L', 1, 'long_flow', 'blonde', 'sharp'),
  dreads: makePlayerAppearance('M', 5, 'dreads', 'black', 'normal', 'goatee'),
  spiky: makePlayerAppearance('M', 3, 'spiky', 'black', 'gentle'),
  buzz: makePlayerAppearance('L', 4, 'buzz', 'black', 'normal', 'stubble'),
} as const;

const SHOTS: readonly Shot[] = [
  { label: '슛', action: 'power_kick', frame: 3, look: LOOKS.tidy },
  { label: '발리', action: 'volley_kick', frame: 3, look: LOOKS.dreads },
  { label: '헤딩', action: 'header_jump', frame: 4, look: LOOKS.long },
  { label: '태클', action: 'slide_tackle', frame: 3, look: LOOKS.spiky },
  { label: '선방', action: 'gk_dive', frame: 3, look: LOOKS.buzz, isGk: true },
  { label: '세리머니', action: 'celebrate', frame: 2, look: LOOKS.tidy },
];

/** v15.1 eight of the bodies staged again */
const BODIES: readonly Shot[] = [
  { label: '젖히기', action: 'header_jump', frame: 3, look: LOOKS.long },
  { label: '헤딩', action: 'header_jump', frame: 4, look: LOOKS.long },
  { label: '발재간', action: 'skill_croqueta', frame: 4, look: LOOKS.dreads },
  { label: '몸싸움', action: 'def_shoulder_charge_win', frame: 3, look: LOOKS.spiky },
  { label: '펀칭', action: 'gk_double_punch', frame: 3, look: LOOKS.buzz, isGk: true },
  { label: '대자 선방', action: 'gk_starfish_jump', frame: 3, look: LOOKS.buzz, isGk: true },
  { label: '다리 선방', action: 'gk_foot_save_kick', frame: 3, look: LOOKS.buzz, isGk: true },
  { label: '세리머니', action: 'celebrate_fist_pump', frame: 1, look: LOOKS.tidy },
];

function ShotCard({ shot }: { shot: Shot }) {
  return (
    <figure className="overflow-hidden rounded-md border border-line bg-[#24512f]">
      <HeroShot shot={shot} />
      <figcaption className="bg-raised py-1">{shot.label}</figcaption>
    </figure>
  );
}

function HeroShot({ shot }: { shot: Shot }) {
  const paths = useMemo(() => {
    const spec = resolveSdCharacterSpec({
      appearance: shot.look,
      kitPrimary: KIT,
      kitSecondary: KIT_TRIM,
      isGk: shot.isGk === true,
      playerId: `whats-new-${shot.action}`,
    });
    const strip = PITCH_SPRITE_ACTION_SPECS[shot.action];
    return heroPaths(renderHeroFrame(spec, poseForFrameView(strip.startFrame + Math.min(strip.frameCount - 1, shot.frame), 0)).pixels);
  }, [shot]);
  return (
    <svg viewBox={`0 0 ${HERO_CELL} ${HERO_CELL}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
      {paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}

const BEFORE: Shot = { label: '예전', action: 'idle', frame: 0, look: LOOKS.long };

/** v15.0 the same man in the old picture and the new one, and six of the actions. Loaded with the popup only. */
export default function MatchMotionStrip({ set = 'art' }: { set?: 'art' | 'bodies' }) {
  if (set === 'bodies') {
    return (
      <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-200">
        {BODIES.map((shot) => (
          <ShotCard key={shot.label} shot={shot} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] font-bold text-slate-200">
      <figure className="overflow-hidden rounded-md border border-line bg-[#24512f]">
        <svg viewBox="0 0 64 64" className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
          <MatchPlayerFigure
            x={32}
            footY={60}
            shadow={false}
            player={{ id: 'whats-new-idle', isGk: false, appearance: BEFORE.look }}
            kitPrimary={KIT}
            kitSecondary={KIT_TRIM}
            action={BEFORE.action}
          />
        </svg>
        <figcaption className="bg-raised py-1 text-slate-400">예전</figcaption>
      </figure>
      <figure className="overflow-hidden rounded-md border border-emerald-400/45 bg-[#24512f]">
        <HeroShot shot={BEFORE} />
        <figcaption className="bg-raised py-1 text-emerald-300">지금</figcaption>
      </figure>
      {SHOTS.map((shot) => (
        <ShotCard key={shot.action} shot={shot} />
      ))}
    </div>
  );
}
