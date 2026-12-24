import type { ReactNode } from 'react';
import { resolveAiManagerAppearance } from '../../../engine/clubhouseCharacterSprites';
import { standInSpritePlayer } from '../../../engine/matchSpriteArt';
import { resolveMeetingKits } from '../../../engine/playerArtIdentity';
import type { ClubKitColors, NewsHeroCast } from '../../../engine/playerArtIdentity';
import type { NewsHeroVisualMeta } from '../../../types/dynasty';
import type { ManagerAvatarConfig } from '../../../types/game';
import { ManagerFigure, MatchPlayerFigure } from '../MatchFigures';
import type { MatchPlayerFigureProps } from '../MatchFigures';
import { ManagerProfile } from '../newsScenes/ManagerProfile';
import { NewsCanvasScene } from '../newsScenes/NewsCanvasScene';
import { getHexColorLuminance } from '../PixelManagerAvatar';
import type { SceneArt } from '../pixelEventScenes/sceneTypes';
import { scoreCells } from './photoKit';
import type { ManagerFromTheSide, ManagerInPhoto, NewsPhoto, PersonInPhoto, PhotoMan, PhotoShirt, PhotoTone } from './photoTypes';

interface NewsPhotoViewProps {
  photo: NewsPhoto;
  meta: NewsHeroVisualMeta;
  cast: NewsHeroCast;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  /** the other manager, where his look is known already */
  rivalAvatar?: Partial<ManagerAvatarConfig> | null;
}

type Kit = Pick<MatchPlayerFigureProps, 'kitPrimary' | 'kitSecondary' | 'kitShorts'>;

const OFFICIAL: Kit = { kitPrimary: '#1b1f27', kitSecondary: '#e2e8f0', kitShorts: '#111827' };
const BIB: Kit = { kitPrimary: '#d9a93a', kitSecondary: '#1d2f4f', kitShorts: '#1d2f4f' };

/** four steps from shadow to light */
const TONES: Readonly<Record<PhotoTone, readonly string[]>> = {
  bronze: ['#2b1d14', '#5b3d20', '#8f6530', '#c79a4e'],
  print: ['#1d2f4f', '#4a6288', '#7d93b2', '#c9d3e0'],
  screen: ['#0f1d38', '#2b5285', '#5b8fc4', '#a9cdec'],
};
const inTone = (tone: PhotoTone) => (fill: string) => TONES[tone][Math.min(3, Math.floor(getHexColorLuminance(fill) / 56))];

const isManager = (p: PersonInPhoto): p is ManagerInPhoto | ManagerFromTheSide => p.who === 'manager' || p.who === 'rival';

/** whose place the picture shows: the hosts of a match; without one the club whose shirt the star has on */
export function placeOf(meta: NewsHeroVisualMeta, cast: Pick<NewsHeroCast, 'wears'>): 'ours' | 'theirs' | 'neutral' {
  if (meta.venue) return meta.venue === 'home' ? 'ours' : meta.venue === 'away' ? 'theirs' : 'neutral';
  return cast.wears === 'right' ? 'theirs' : 'ours';
}

/** One news picture with its people in it, as a group for the banner's svg. */
export function NewsPhotoView({ photo, meta, cast, managerAvatar, rivalAvatar }: NewsPhotoViewProps) {
  // two teams in one picture wear what they wore in the match; seats, scarves and coats keep the colours of the club
  const kits = resolveMeetingKits(cast.left, cast.right, meta.venue === 'away');
  const kitOf = ({ primary, secondary, shorts }: ClubKitColors & { readonly shorts?: string }): Kit => ({ kitPrimary: primary, kitSecondary: secondary, kitShorts: shorts });
  const shirtOf = (which: PhotoShirt): Kit => {
    if (which === 'official') return OFFICIAL;
    if (which === 'bib') return BIB;
    if (which === 'theirs' || (which === 'own' && cast.wears === 'right' && meta.venue)) return kitOf(kits.theirs);
    if (which === 'ours' || meta.venue) return kitOf(kits.ours);
    return kitOf(cast[cast.wears]);
  };
  const playerOf = (who: PhotoMan) => {
    if (who === 'star') return cast.player;
    if (who === 'foe') return cast.foe ?? standInSpritePlayer(`${meta.kind}:foe`);
    if (who === 'keeper') return cast.keeper ?? standInSpritePlayer(`${meta.kind}:keeper`, true);
    // nobody in particular: the same faces in every picture, like the squad of the event scenes
    return standInSpritePlayer(`squad-${who}`);
  };

  const figure = (p: PersonInPhoto): ReactNode => {
    if (isManager(p)) {
      const club = p.who === 'rival' ? cast.right : cast.left;
      const avatar = p.who === 'rival'
        ? rivalAvatar ?? resolveAiManagerAppearance({ name: meta.rivalManager ?? meta.rightLabel ?? 'rival', clubPrimary: club.primary, clubSecondary: club.secondary }).avatarConfig
        : managerAvatar;
      return p.side ? (
        <ManagerProfile x={p.x} footY={p.footY} flip={p.flip} avatar={avatar} primary={club.primary} secondary={club.secondary} glare={p.glare} step={p.step} arm={p.arm} />
      ) : (
        <ManagerFigure x={p.x} footY={p.footY} pose={p.pose} expression={p.expression} facing={p.facing} shadow={p.shadow} avatar={avatar} clubPrimaryColor={club.primary} clubSecondaryColor={club.secondary} />
      );
    }
    return (
      <MatchPlayerFigure
        x={p.x} footY={p.footY} flip={p.flip} shadow={p.shadow} action={p.action} frame={p.frame} view={p.view} faceMood={p.faceMood}
        player={playerOf(p.who)} {...shirtOf(p.shirt)} tint={p.tone && inTone(p.tone)}
      />
    );
  };
  const person = (p: PersonInPhoto, i: number) => {
    if (!p.within) return <g key={i}>{figure(p)}</g>;
    const [x, y, w, h] = p.within;
    return (
      <svg key={i} x={x} y={y} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`} overflow="hidden">
        {figure(p)}
      </svg>
    );
  };

  const people = typeof photo.people === 'function' ? photo.people(meta) : photo.people;
  const art: SceneArt = 'paint' in photo.art ? photo.art : photo.art[placeOf(meta, cast)];
  const cells = photo.score ? scoreCells(meta.scoreText) : null;
  return (
    <NewsCanvasScene art={art} ours={{ club: cast.left, kit: kits.ours }} theirs={{ club: cast.right, kit: kits.theirs }}>
      {photo.score && cells && (
        <g transform={`translate(${photo.score.x} ${photo.score.y}) scale(${photo.score.dot})`} data-news-score="">
          {cells.map(([x, y, side]) => (
            <rect key={`${x}:${y}`} x={x - 0.5} y={y - 0.5} width={1} height={1} fill={side === 'dash' ? '#7d93b2' : '#fbe7a1'} />
          ))}
        </g>
      )}
      {people?.map(person)}
    </NewsCanvasScene>
  );
}
