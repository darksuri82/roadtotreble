import type { NewsHeroVisualMeta } from '../../types/dynasty';
import type { ManagerAvatarConfig } from '../../types/game';
import { resolveNewsHeroCast, type NewsHeroCastSources } from '../../engine/playerArtIdentity';
import { NewsPhotoView } from './newsPhotos/NewsPhotoView';
import { NEWS_PHOTOS, NEWS_STORY_KINDS, pickNewsPhoto, resolveStoryKind, type NewsPhotoId, type NewsStoryKind } from './newsPhotos/photoDesk';

interface NewsHeroVisualSvgProps {
  meta: NewsHeroVisualMeta;
  /** which picture of its kind; without it the one that fits the story first */
  photo?: NewsPhotoId;
  managerAvatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  /** the save's squads: finds the player the caption names. Without them only listed players are known. */
  castSources?: NewsHeroCastSources;
  className?: string;
}

export const NEWS_HERO_SCENE_IDS: readonly NewsStoryKind[] = NEWS_STORY_KINDS;

function shortLabel(text?: string, max = 14): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const AMBER = '#f59e0b';
const EMERALD = '#10b981';
const TEAL = '#14b8a6';
const ORANGE = '#fb923c';
const ROSE = '#e11d48';
const SKY = '#38bdf8';
const YELLOW = '#facc15';

/** the mark in front of the caption */
const ACCENT: Readonly<Record<NewsStoryKind, string>> = {
  transfer_here_we_go: AMBER,
  rival_betrayal: '#ef4444',
  transfer_war_hijack: '#f97316',
  fa_contract_drama: TEAL,
  summer_bosman: TEAL,
  training_awakening: ORANGE,
  wonderkid_rising: SKY,
  youth_debut_tunnel: EMERALD,
  tactical_bigmatch: EMERALD,
  tactical_pressure: '#f43f5e',
  crisis_press: ROSE,
  title_parade: AMBER,
  awards_gala: AMBER,
  veteran_farewell: '#fde047',
  hattrick_blitz: ORANGE,
  dramatic_comeback: YELLOW,
  rain_late_goal: '#60a5fa',
  gk_heroics: TEAL,
  cup_giant_killing: '#fde047',
  title_race_magic: AMBER,
  derby_clash: YELLOW,
  derby_flares: ORANGE,
  ucl_knockout_night: SKY,
  rivalry_tunnel: '#60a5fa',
  touchline_feud: '#ef4444',
  stadium_sellout: EMERALD,
  commercial_deal: AMBER,
  medical_injury_blow: ROSE,
  ex_player_goal: ORANGE,
  ex_player_wall: TEAL,
  press_night: '#fbbf24',
};

/** stories with a right-hand label that is no opponent: a title, a newspaper, a buyer */
const NO_MATCH: ReadonlySet<NewsStoryKind> = new Set(['title_parade', 'press_night', 'commercial_deal']);

/** The picture over the lead story: one of the news photos with the people of the story in it, and its caption. */
export function NewsHeroVisualSvg({
  meta,
  photo: photoId,
  managerAvatar,
  clubPrimaryColor,
  clubSecondaryColor = '#f8fafc',
  castSources,
  className = '',
}: NewsHeroVisualSvgProps) {
  const kind = resolveStoryKind(meta);
  const cast = resolveNewsHeroCast(
    { ...meta, kind },
    castSources ?? {
      starters: [],
      bench: [],
      clubName: '',
      clubPrimaryColor: clubPrimaryColor ?? meta.leftColor ?? '#38bdf8',
      clubSecondaryColor,
    },
  );
  const id = photoId ?? pickNewsPhoto(meta);
  const photo = NEWS_PHOTOS[id];
  const people = typeof photo.people === 'function' ? photo.people(meta) : photo.people;
  const showsStar = people?.some((p) => p.who === 'star') ?? false;

  // two men against each other, or two clubs where nobody is named, stand side by side in the caption
  const isDuel = kind === 'ex_player_wall';
  // a place in the table has no colour, a club has
  const twoClubs = !NO_MATCH.has(kind) && meta.rightColor !== undefined && !(showsStar && meta.playerName);
  const duel = isDuel ? [cast.playerName, meta.foeName] : twoClubs ? [meta.leftLabel, meta.rightLabel] : [];
  const goals = kind === 'hattrick_blitz' && meta.goalCount ? ` · ${meta.goalCount}골` : undefined;
  const caption =
    duel[0] && duel[1]
      ? `${shortLabel(duel[0], 16)} vs ${shortLabel(duel[1], 16)}`
      : cast.playerName && (showsStar || isDuel)
        ? `${shortLabel(cast.playerName.replace(/\s*\(\d0s\)$/, ''), 16)}${goals ?? (cast.playerOvr ? ` · OVR ${cast.playerOvr}` : '')}`
        : shortLabel(meta.leftLabel ?? (castSources?.clubName || '오늘의 뉴스'), 18);
  const captionSub =
    meta.leftLabel && meta.rightLabel && (kind === 'transfer_here_we_go' || kind === 'rival_betrayal')
      ? `${shortLabel(meta.leftLabel, 10)} → ${shortLabel(meta.rightLabel, 10)}`
      : (meta.statChip ?? shortLabel(meta.badgeText ?? '속보', 22));
  const captionScore = meta.scoreText ? shortLabel(meta.scoreText, 12) : null;

  return (
    <div className={`relative w-full overflow-hidden bg-canvas ${className}`}>
      <svg
        viewBox="0 0 360 144"
        role="img"
        aria-label={meta.badgeText ?? '뉴스 그림'}
        shapeRendering="crispEdges"
        className="pixel-crisp block w-full h-auto select-none"
        data-news-photo={id}
      >
        <NewsPhotoView photo={photo} meta={meta} cast={cast} managerAvatar={managerAvatar} />
      </svg>

      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5 bg-canvas">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-3 w-1 rounded-xs shrink-0" style={{ backgroundColor: ACCENT[kind] }} aria-hidden="true" />
          <span className="min-w-0 break-keep text-[11px] sm:text-xs font-extrabold leading-tight text-slate-100">{caption}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 min-w-0">
          {captionScore && (
            <span className="rounded border border-amber-400/40 bg-amber-500/12 px-1.5 py-px font-mono text-[10px] font-black text-amber-200 whitespace-nowrap tabular-nums">
              {captionScore}
            </span>
          )}
          <span className="text-[10px] sm:text-[11px] font-bold text-amber-300/95 truncate">{captionSub}</span>
        </div>
      </div>
    </div>
  );
}
