import { useMemo } from 'react';
import { heroFrameGrid, renderHeroFrame } from '../../engine/pitchHeroSpriteRig';
import { bakeClubhousePlayerFrameGrid, PITCH_SPRITE_ACTION_SPECS, poseForFrameView, resolveSdCharacterSpec } from '../../engine/pitchPixelSprites';
import { renderSdCharacterFrame } from '../../engine/pitchSdSpriteRig';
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

/** v15.3 four outfits each: a suit, a coat, one for the training ground and one opened by a mastery */
const COACHES: readonly { readonly label: string; readonly avatar: ManagerAvatarConfig }[] = [
  { label: '클래식 수트', avatar: { gender: 'male', skinTone: 'light', hairStyle: 'parted', hairColor: 'black', outfit: 'classic_suit' } },
  { label: '네이비 코트', avatar: { gender: 'male', skinTone: 'peach', hairStyle: 'slick', hairColor: 'brown', outfit: 'navy_coat' } },
  { label: '트레이닝복', avatar: { gender: 'male', skinTone: 'warm', hairStyle: 'fluffy', hairColor: 'blonde', outfit: 'team_tracksuit' } },
  { label: '골드 라펠', avatar: { gender: 'male', skinTone: 'tan', hairStyle: 'buzz', hairColor: 'black', outfit: 'gold_lapel_suit' } },
  { label: '블레이저', avatar: { gender: 'female', skinTone: 'light', hairStyle: 'long_wave', hairColor: 'black', outfit: 'female_blazer' } },
  { label: '트렌치', avatar: { gender: 'female', skinTone: 'peach', hairStyle: 'ponytail', hairColor: 'brown', outfit: 'female_trench' } },
  { label: '니트 스커트', avatar: { gender: 'female', skinTone: 'light', hairStyle: 'updo_bun', hairColor: 'auburn', outfit: 'female_knit_skirt' } },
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

/** One frame, dot for dot: the 2D match's own, or (`old`) as the figures were drawn before v15.0. */
function FrameShot({ shot, old = false }: { shot: Shot; old?: boolean }) {
  const { size, paths } = useMemo(() => {
    const spec = resolveSdCharacterSpec({
      appearance: shot.look,
      kitPrimary: KIT,
      kitSecondary: KIT_TRIM,
      isGk: shot.isGk === true,
      playerId: `whats-new-${shot.action}`,
    });
    const strip = PITCH_SPRITE_ACTION_SPECS[shot.action];
    const pose = poseForFrameView(strip.startFrame + Math.min(strip.frameCount - 1, shot.frame), 0);
    const grid = old ? renderSdCharacterFrame(spec, pose).grid : heroFrameGrid(renderHeroFrame(spec, pose));
    return { size: grid.w, paths: colourPaths(grid.w, (x, y) => grid.get(x, y)) };
  }, [shot, old]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden>
      {paths.map((p) => (
        <path key={p.fill} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}

const PHOTO: Shot = { label: '뉴스', action: 'celebrate_fist_pump', frame: 1, look: LOOKS.spiky };
const BEFORE: Shot = { label: '예전', action: 'idle', frame: 0, look: LOOKS.long };

/** v15.0 the same man in the old picture and the new one, and six of the actions. Loaded with the popup only. */
export default function MatchMotionStrip({ set = 'art' }: { set?: 'art' | 'bodies' | 'places' | 'managers' }) {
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
        <FrameShot shot={BEFORE} old />
        <figcaption className="bg-raised py-1 text-slate-400">예전</figcaption>
      </figure>
      <figure className="overflow-hidden rounded-md border border-emerald-400/45 bg-[#24512f]">
        <FrameShot shot={BEFORE} />
        <figcaption className="bg-raised py-1 text-emerald-300">지금</figcaption>
      </figure>
      {SHOTS.map((shot) => (
        <ShotCard key={shot.action} shot={shot} />
      ))}
    </div>
  );
}
