import type { NewsHeroVisualKind, NewsHeroVisualMeta } from '../../../types/dynasty';
import { BIG_NIGHT_PHOTOS } from './photos/bigNights';
import { CLUB_LIFE_PHOTOS } from './photos/clubLife';
import { DEFEAT_PHOTOS } from './photos/defeats';
import { DERBY_PHOTOS } from './photos/derbies';
import { GOAL_PHOTOS } from './photos/goals';
import { HONOUR_PHOTOS } from './photos/honours';
import { MATCH_STORY_PHOTOS } from './photos/matchStories';
import { MOVE_PHOTOS } from './photos/moves';
import { PRESS_NIGHT_PHOTOS } from './photos/pressNights';
import { RUMOUR_PHOTOS } from './photos/rumours';
import { scoreCells } from './photoKit';
import type { NewsPhoto, PhotoMoment } from './photoTypes';

const ALL_PHOTOS = {
  ...GOAL_PHOTOS,
  ...DEFEAT_PHOTOS,
  ...MOVE_PHOTOS,
  ...RUMOUR_PHOTOS,
  ...DERBY_PHOTOS,
  ...BIG_NIGHT_PHOTOS,
  ...HONOUR_PHOTOS,
  ...CLUB_LIFE_PHOTOS,
  ...MATCH_STORY_PHOTOS,
  ...PRESS_NIGHT_PHOTOS,
} as const;

export type NewsPhotoId = keyof typeof ALL_PHOTOS;
export const NEWS_PHOTOS: Readonly<Record<NewsPhotoId, NewsPhoto>> = ALL_PHOTOS;

/** what a story is about; the older names of a kind are read as one of these */
export type NewsStoryKind = Exclude<
  NewsHeroVisualKind,
  'transfer_deal' | 'big_match' | 'big_win' | 'shock_defeat' | 'training_boom' | 'tactics_alert' | 'rising_star' | 'last_dance' | 'golden_race'
>;

const won = (m: NewsHeroVisualMeta) => m.isWin === true;
const notLost = (m: NewsHeroVisualMeta) => m.isLoss !== true;
const lost = (m: NewsHeroVisualMeta) => m.isLoss === true;
/** a story told after the final whistle, not before the match */
const played = (m: NewsHeroVisualMeta) => m.isWin !== undefined || m.isLoss !== undefined;
/** without a name it is the save of our own man in goal */
const ourKeeperSaved = (m: NewsHeroVisualMeta) => !m.playerName || m.playerPosition === 'GK';
const atHome = (m: NewsHeroVisualMeta) => m.venue === undefined || m.venue === 'home';
/** lost on the pitch: a season that ended in second place has no other team in it */
const lostMatch = (m: NewsHeroVisualMeta) => lost(m) && scoreCells(m.scoreText) !== null;
/** the right-hand label is a club and not a place in the table */
const hasRival = (m: NewsHeroVisualMeta) => m.rightLabel !== undefined && m.rightColor !== undefined;
/** a keeper does not kick off, tackle at the line or go up for a header */
const outfield = (m: NewsHeroVisualMeta) => m.playerPosition !== 'GK';

// one kind of story covers several cases, and the badge tells them apart
const badge = (text: RegExp) => (m: NewsHeroVisualMeta) => text.test(m.badgeText ?? '');
const not = (test: (m: NewsHeroVisualMeta) => boolean) => (m: NewsHeroVisualMeta) => !test(m);
/** the man we wanted signs for a rival instead */
const lostDeal = badge(/^영입 무산/);
const released = (m: NewsHeroVisualMeta) => m.rightLabel === 'FA';
/** still a player of the left-hand club */
const stillThere = (m: NewsHeroVisualMeta) => !lostDeal(m) && !released(m);
const sale = badge(/매각/);
const callUp = badge(/^1군 콜업/);
const goldenBall = badge(/발롱도르/);
const gala = badge(/발롱도르|시상식/);
const titleInReach = badge(/^매직넘버/);
const ofTheMonth = badge(/^이달의/);
const managerOfTheMonth = badge(/^이달의 감독/);
const europeanCup = badge(/UCL|트레블/);
const undecided = badge(/거취 미정/);
const isYoung = (m: NewsHeroVisualMeta) => (m.playerAge !== undefined && m.playerAge <= 21) || badge(/유스|성장|유망주/)(m);

/** a picture of the pool, or one with what the story must be for it to stand here */
type Choice = NewsPhotoId | readonly [NewsPhotoId, (meta: NewsHeroVisualMeta) => boolean];

/** Every kind of story has its own set of pictures. */
const POOLS: Readonly<Record<NewsStoryKind, readonly [Choice, ...Choice[]]>> = {
  transfer_here_we_go: ['signing_desk', 'airport', 'shirt_reveal', 'medical_scan', 'scarf_gate', 'jet_steps', 'shop_window'],
  rival_betrayal: ['mural_over', 'shirt_reveal', 'scarf_gate'],
  transfer_war_hijack: ['front_page', 'gate_car', ['scouts_stand', stillThere], ['phone_feed', not(lostDeal)], ['trains_alone', stillThere], 'kiosk', 'screen_office', ['fan_banner', stillThere], 'news_studio', ['door_left', released]],
  fa_contract_drama: ['contract_night', 'trains_alone', 'front_page', 'kiosk'],
  summer_bosman: ['contract_night', 'phone_feed', 'kiosk', 'news_studio'],
  training_awakening: ['training_day', 'gym', 'snow_training', ['night_extra', outfield], 'jog_mist'],
  wonderkid_rising: [['ground_kick', outfield], 'front_page', ['academy', isYoung], ['scouts_stand', outfield], 'mixed_zone', ['night_extra', outfield], 'phone_feed'],
  youth_debut_tunnel: ['youth_tunnel', ['sub_board', not(callUp)], 'academy'],
  tactical_bigmatch: ['board_talk', 'aerial_ground', ['captains_toss', hasRival], 'half_time', ['scoreboard_night', played], ['slide_duel', (m) => hasRival(m) && outfield(m)], 'video_room'],
  tactical_pressure: ['video_room', 'press_backs', 'board_talk', 'viewfinder'],
  crisis_press: ['press_backs', ['dugout_loss', lost], ['locker_quiet', lost], 'viewfinder', ['scoreboard_night', lostMatch], ['grass_alone', lostMatch], ['seats_after', atHome], ['tunnel_alone', lost], 'rain_street', ['restart', (m) => lostMatch(m) && outfield(m)]],
  title_parade: ['bus_parade', ['trophy_lift', europeanCup], 'town_balcony', 'cabinet'],
  awards_gala: [['gala_stage', goldenBall], ['monthly_award', ofTheMonth], ['red_carpet', gala], ['news_studio', not(managerOfTheMonth)], ['front_page', not(managerOfTheMonth)], ['mixed_zone', (m) => !!m.playerName], ['press_corridor', managerOfTheMonth]],
  veteran_farewell: [['last_walk', not(undecided)], ['boots_peg', not(undecided)], ['statue', not(undecided)], 'end_stand_back', ['mixed_zone', undecided], ['night_extra', (m) => undecided(m) && outfield(m)]],
  hattrick_blitz: ['net_goal', 'grass_huddle', 'mixed_zone', 'corner_slide', 'camera_run', 'end_stand_back', 'ground_kick'],
  dramatic_comeback: ['clock_late', 'bench_hug', 'net_goal', 'grass_huddle', 'corner_slide', ['fans_heads', atHome]],
  rain_late_goal: ['rain_late', ['bench_hug', notLost], 'corner_slide', 'grass_huddle', ['fans_heads', (m) => atHome(m) && notLost(m)]],
  gk_heroics: ['keeper_dive', 'keeper_knees', 'keeper_claim', 'mixed_zone'],
  cup_giant_killing: [['small_ground', atHome], ['pitch_invasion', (m) => won(m) && atHome(m)], ['scoreboard_night', played], 'aerial_ground', ['grass_huddle', won]],
  title_race_magic: [['trophy_case', titleInReach], 'phones_stand', 'pub_screen', 'giant_flag'],
  derby_clash: ['captains_toss', 'bus_night', 'old_town', ['slide_duel', outfield], 'pub_screen', 'split_stand', ['air_duel', outfield], 'giant_flag'],
  derby_flares: ['smoke_end', 'flag_wave', 'giant_flag', 'split_stand'],
  ucl_knockout_night: ['ucl_banner', 'ucl_lineup', ['scoreboard_night', played], 'aerial_ground', 'old_town', 'giant_flag', 'captains_toss', ['arch_walk', atHome]],
  rivalry_tunnel: ['tunnel_two', 'handshake', 'bus_night', 'split_stand'],
  touchline_feud: ['touchline_two', 'touchline_board', 'press_corridor'],
  stadium_sellout: ['ticket_window', 'full_house', 'arch_walk', 'aerial_ground'],
  commercial_deal: ['boardroom_deal', ['sign_lift', not(sale)], ['gate_car', sale], ['screen_office', sale]],
  medical_injury_blow: ['medical_room', 'physio_pitch', 'rehab_pool'],
  // nobody said how he behaved: he raises his hands to the people who used to sing his name
  ex_player_goal: [['ex_respect', (m) => m.attitude !== 'provoke'], ['mixed_zone', (m) => m.attitude !== 'provoke'], 'news_studio', ['ex_provoke', (m) => m.attitude === 'provoke'], ['camera_run', (m) => m.attitude === 'provoke']],
  ex_player_wall: [['wall_save', ourKeeperSaved], ['wall_block', (m) => !ourKeeperSaved(m)]],
  press_night: ['press_desk_night', 'press_corridor', 'phone_night'],
};

export const NEWS_STORY_KINDS = Object.keys(POOLS) as readonly NewsStoryKind[];

export function resolveStoryKind({ kind, isLoss }: NewsHeroVisualMeta): NewsStoryKind {
  switch (kind) {
    case 'transfer_deal':
      return 'transfer_here_we_go';
    case 'training_boom':
      return 'training_awakening';
    case 'tactics_alert':
      return 'tactical_pressure';
    case 'golden_race':
      return 'awards_gala';
    case 'shock_defeat':
      return 'crisis_press';
    case 'last_dance':
      return 'veteran_farewell';
    case 'rising_star':
      return 'wonderkid_rising';
    case 'big_win':
      return 'hattrick_blitz';
    case 'big_match':
      return isLoss ? 'crisis_press' : 'derby_clash';
    default:
      // a kind of a newer version than this one
      return kind in POOLS ? kind : 'tactical_bigmatch';
  }
}

const SOME_DAY: PhotoMoment = { round: 0, competition: 'league' };

const idOf = (choice: Choice): NewsPhotoId => (typeof choice === 'string' ? choice : choice[0]);
const isTrueOf = (choice: Choice, meta: NewsHeroVisualMeta, at: PhotoMoment) =>
  (typeof choice === 'string' || choice[1](meta)) && (NEWS_PHOTOS[idOf(choice)].when?.(meta, at) ?? true);

/** every picture that is true of this story */
export function photosFor(meta: NewsHeroVisualMeta, at: PhotoMoment = SOME_DAY): readonly NewsPhotoId[] {
  return POOLS[resolveStoryKind(meta)].filter((choice) => isTrueOf(choice, meta, at)).map(idOf);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** One picture for a story: the same one every time it is opened, and none of `seen` as long as another fits. */
export function pickNewsPhoto(meta: NewsHeroVisualMeta, at: PhotoMoment = SOME_DAY, seen: readonly NewsPhotoId[] = []): NewsPhotoId {
  const pool = POOLS[resolveStoryKind(meta)];
  // the set turns by one picture each round; if today's does not fit, the one furthest from it, whose round is a long way off
  const today = (hash(`${meta.kind}|${meta.leftLabel ?? ''}`) + at.round) % pool.length;
  const away = (i: number) => Math.min(Math.abs(i - today), pool.length - Math.abs(i - today));
  const turn = pool
    .map((choice, i) => ({ choice, i }))
    .filter(({ choice }) => isTrueOf(choice, meta, at))
    .sort((a, b) => Number(b.i === today) - Number(a.i === today) || away(b.i) - away(a.i) || a.i - b.i)
    .map(({ choice }) => idOf(choice));
  // all of them were in the paper lately: the one from longest ago
  return turn.find((id) => !seen.includes(id)) ?? turn.reduce((old, id) => (seen.lastIndexOf(id) < seen.lastIndexOf(old) ? id : old));
}

export interface LeadStory extends PhotoMoment {
  readonly meta: NewsHeroVisualMeta;
}

/** the pictures of the last lead stories, oldest first: each round looks at the ones before it */
export function photosOfLeads(leads: readonly LeadStory[]): readonly NewsPhotoId[] {
  const seen: NewsPhotoId[] = [];
  for (const { meta, ...at } of leads) seen.push(pickNewsPhoto(meta, at, seen));
  return seen;
}
