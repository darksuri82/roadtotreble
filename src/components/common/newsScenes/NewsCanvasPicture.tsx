import type { ReactNode } from 'react';
import { resolveAiManagerAppearance } from '../../../engine/clubhouseCharacterSprites';
import { standInSpritePlayer } from '../../../engine/matchSpriteArt';
import { resolveMeetingKits } from '../../../engine/playerArtIdentity';
import type { MatchKit, NewsHeroCast } from '../../../engine/playerArtIdentity';
import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import type { ManagerAvatarConfig } from '../../../types/game';
import { ManagerFigure, MatchPlayerFigure } from '../MatchFigures';
import type { ManagerFigureProps, MatchPlayerFigureProps } from '../MatchFigures';
import { ManagerProfile } from './ManagerProfile';
import { NewsCanvasScene } from './NewsCanvasScene';
import { resolveNewsSceneArt } from './newsSceneArts';
import type { NewsCanvasKind } from './newsSceneArts';

interface NewsCanvasPictureProps {
  kind: NewsCanvasKind;
  meta: NewsHeroVisualMeta;
  cast: NewsHeroCast;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
}

type Kit = Pick<MatchPlayerFigureProps, 'kitPrimary' | 'kitSecondary' | 'kitShorts'>;
type Pose = Pick<MatchPlayerFigureProps, 'x' | 'footY' | 'action' | 'frame' | 'view' | 'faceMood' | 'flip'>;

/** nobody in particular: the same faces in every picture, like the squad of the event scenes */
const extra = (n: number) => standInSpritePlayer(`squad-${n}`);

/** the fourth official: plain black, whoever plays */
const OFFICIAL: Kit = { kitPrimary: '#1b1f27', kitSecondary: '#e2e8f0', kitShorts: '#111827' };

type Stance = NonNullable<NewsHeroVisualMeta['stance']>;

/** how he sits there after the answer he gave */
const AT_THE_DESK: Readonly<Record<Stance, Pick<ManagerFigureProps, 'pose' | 'expression'>>> = {
  warm: { pose: 'default', expression: 'default' },
  calm: { pose: 'default', expression: 'default' },
  bold: { pose: 'arms_crossed_smug', expression: 'default' },
  silent: { pose: 'arms_crossed_smug', expression: 'grim' },
  edgy: { pose: 'arms_crossed_smug', expression: 'fierce_glare' },
};
/** answers that do not go with a glare and a raised arm */
const COOL: ReadonlySet<Stance> = new Set<Stance>(['warm', 'calm', 'silent']);

/** One of the painted news pictures with its people in it, as a group for the banner's svg. */
export function NewsCanvasPicture({ kind, meta, cast, managerAvatar }: NewsCanvasPictureProps) {
  // two teams in one picture wear what they wore in the match; seats, scarves and coats keep the colours of the club
  const kits = resolveMeetingKits(cast.left, cast.right, meta.venue === 'away');
  const kitOf = ({ primary, secondary, shorts }: MatchKit): Kit => ({ kitPrimary: primary, kitSecondary: secondary, kitShorts: shorts });
  const ours = kitOf(kits.ours);
  const theirs = kitOf(kits.theirs);
  const { player } = cast;
  const man = (who: MatchPlayerFigureProps['player'], kit: Kit, pose: Pose) => (
    <MatchPlayerFigure key={`${who.id}-${pose.x}`} player={who} {...kit} {...pose} shadow={false} />
  );
  // the rival dresses like his bench
  const managers = (pose: 'silent' | 'loud') => {
    const loud = pose === 'loud';
    const cool = meta.stance !== undefined && COOL.has(meta.stance);
    const rival = resolveAiManagerAppearance({
      name: meta.rivalManager ?? meta.rightLabel ?? 'rival',
      clubPrimary: cast.right.primary,
      clubSecondary: cast.right.secondary,
    });
    return (
      <>
        <ManagerProfile x={loud ? 131 : 165} footY={loud ? 133 : 134} avatar={managerAvatar} {...cast.left} glare={!cool} step={loud && !cool ? 3 : 0} arm={loud && !cool ? 'point' : 'down'} />
        <ManagerProfile x={loud ? 230 : 195} footY={loud ? 133 : 134} flip avatar={rival.avatarConfig} {...cast.right} glare step={loud ? 1 : 0} arm={loud ? 'plead' : 'down'} />
      </>
    );
  };

  const people = (): ReactNode => {
    switch (kind) {
      case 'rivalry_tunnel':
        return managers('silent');
      case 'touchline_feud':
        return (
          <>
            {managers('loud')}
            {man(extra(8), OFFICIAL, { x: 180, footY: 134, action: 'react_arms_appeal', frame: 3, view: 3, faceMood: 'determined' })}
          </>
        );
      case 'press_night':
        return (
          <ManagerFigure x={132} footY={103} avatar={managerAvatar} clubPrimaryColor={cast.left.primary} clubSecondaryColor={cast.left.secondary} {...AT_THE_DESK[meta.stance ?? 'bold']} shadow={false} />
        );
      case 'derby_flares':
        return meta.playerName ? man(player, ours, { x: 228, footY: 136, action: 'react_fist_clench', frame: 1, view: 3 }) : null;
      case 'ex_player_goal':
        return meta.attitude === 'provoke'
          ? man(player, theirs, { x: 152, footY: 134, action: 'celebrate_knee_slide', frame: 4, view: 3, faceMood: 'shout' })
          : [
              man(extra(2), theirs, { x: 300, footY: 126, action: 'idle', frame: 0, view: 0, flip: true }),
              man(extra(6), theirs, { x: 342, footY: 133, action: 'celebrate_teammate_clap', frame: 3, view: 0, flip: true }),
              man(player, theirs, { x: 206, footY: 132, action: 'react_innocent_palms', frame: 3, view: 3, faceMood: 'confident' }),
            ];
      case 'ex_player_wall':
        return [
          man(extra(3), theirs, { x: 338, footY: 125, action: 'react_hands_on_head', frame: 3, view: 3 }),
          cast.keeper ? man(cast.keeper, ours, { x: 100, footY: 131, action: 'gk_low_collapse_save', frame: 5, view: 0 }) : null,
          player.isGk
            ? man(player, ours, { x: 156, footY: 122, action: 'gk_dive', frame: 4, view: 0 })
            : man(player, ours, { x: 168, footY: 135, action: 'block_lunge', frame: 4, view: 0, faceMood: 'determined' }),
          man(cast.foe ?? extra(1), theirs, { x: 262, footY: 134, action: 'power_kick', frame: 5, view: 0, flip: true }),
        ];
      case 'rain_late_goal':
        return [
          man(extra(4), ours, { x: 48, footY: 126, action: 'celebrate_airplane', frame: 4, view: 0 }),
          man(extra(7), ours, { x: 187, footY: 103, action: 'celebrate_point_sky', frame: 3, view: 3 }),
          man(extra(2), ours, { x: 158, footY: 128, action: 'celebrate_teammate_clap', frame: 2, view: 0 }),
          man(extra(9), ours, { x: 214, footY: 129, action: 'celebrate_teammate_clap', frame: 0, view: 0, flip: true }),
          man(player, ours, { x: 186, footY: 132, action: 'celebrate', frame: 7, view: 3, faceMood: 'shout' }),
          man(extra(5), ours, { x: 114, footY: 136, action: 'celebrate_knee_slide', frame: 4, view: 0 }),
        ];
    }
  };

  return (
    <NewsCanvasScene
      art={resolveNewsSceneArt(kind, meta, cast)}
      ours={{ club: cast.left, kit: kits.ours }}
      theirs={{ club: cast.right, kit: kits.theirs }}
    >
      {people()}
    </NewsCanvasScene>
  );
}
