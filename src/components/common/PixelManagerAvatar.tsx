import type {
  ManagerAvatarConfig,
  ManagerGenderId,
  ManagerHairColorId,
  ManagerHairStyleId,
  ManagerOutfitId,
  ManagerSkinToneId,
} from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { SdArtRamp } from '../../engine/sdArtDna';
import {
  SdPixelBuffer,
  paintSdBodyFrontBack,
  paintSdExpression,
  paintSdHead,
  paintSdHeadBehind,
  sdCapColors,
  sdHairArtKeyForManager,
  sdManagerHeadPalette,
  sdRampFromBase,
  sdRampFromTriad,
  type SdBodySpec,
  type SdHeadSpec,
  type SdShoeStyle,
  type SdTorsoStyle,
} from '../../engine/sdChibiArt';

export const GENDER_OPTIONS: {
  id: ManagerGenderId;
  label: string;
}[] = [
  { id: 'male', label: '남성' },
  { id: 'female', label: '여성' },
];

export const SKIN_TONE_OPTIONS: {
  id: ManagerSkinToneId;
  label: string;
  base: string;
  shadow: string;
  highlight: string;
  blush: string;
}[] = [
  // v12.38.0: base / shadow / highlight sit on the shared SD skin ramps (sdArtDna) so the
  // avatar, clubhouse sprite and every scene that reads this palette match exactly.
  { id: 'light', label: '밝은 톤', base: '#f9d0aa', shadow: '#de9c78', highlight: '#ffeeda', blush: '#f6a5ab' },
  { id: 'peach', label: '내추럴', base: '#f0b98b', shadow: '#cd855e', highlight: '#ffe0bd', blush: '#f09494' },
  { id: 'warm', label: '웜 톤', base: '#dc9e6a', shadow: '#b47044', highlight: '#f4c798', blush: '#e0837e' },
  { id: 'tan', label: '탠', base: '#bd7848', shadow: '#93522d', highlight: '#dc9c68', blush: '#c76e66' },
  { id: 'deep', label: '딥 톤', base: '#88502f', shadow: '#62341c', highlight: '#ae6e46', blush: '#9e504a' },
];

export const HAIR_COLOR_OPTIONS: {
  id: ManagerHairColorId;
  label: string;
  base: string;
  shadow: string;
  highlight: string;
}[] = [
  { id: 'brown', label: '다크 브라운', base: '#3d2b22', shadow: '#241813', highlight: '#614638' },
  { id: 'black', label: '제트 블랙', base: '#1e222d', shadow: '#11131a', highlight: '#3b4256' },
  { id: 'silver', label: '실버 그레이', base: '#cbd5e1', shadow: '#8596ab', highlight: '#f1f5f9' },
  { id: 'blonde', label: '골드 블론드', base: '#d9a441', shadow: '#a67421', highlight: '#f4d078' },
  { id: 'auburn', label: '체스트넛 레드', base: '#8b3a2b', shadow: '#5c2217', highlight: '#b85a46' },
  { id: 'crimson', label: '와인 레드', base: '#9f1239', shadow: '#680b25', highlight: '#e11d48' },
  { id: 'navy', label: '미드나잇 블루', base: '#1e3a8a', shadow: '#122359', highlight: '#3b82f6' },
  { id: 'ash_pink', label: '애쉬 핑크', base: '#d97ea8', shadow: '#9d4e74', highlight: '#f5b8d4' },
  { id: 'emerald', label: '딥 에메랄드', base: '#0f766e', shadow: '#084c47', highlight: '#2dd4bf' },
];

export interface HairStyleOption {
  id: ManagerHairStyleId;
  label: string;
  gender: ManagerGenderId;
}

export const MALE_HAIR_STYLE_OPTIONS: HairStyleOption[] = [
  { id: 'fluffy', label: '내추럴 숏컷', gender: 'male' },
  { id: 'parted', label: '가르마 펌', gender: 'male' },
  { id: 'slick', label: '올백 포마드', gender: 'male' },
  { id: 'buzz', label: '스포츠 컷', gender: 'male' },
  { id: 'curly', label: '컬리 펌', gender: 'male' },
  { id: 'mohawk', label: '모히칸 페이드', gender: 'male' },
  { id: 'long_tied', label: '장발 묶음머리', gender: 'male' },
  { id: 'cap', label: '터치라인 캡', gender: 'male' },
  { id: 'bald', label: '대머리 (민머리)', gender: 'male' },
];

export const FEMALE_HAIR_STYLE_OPTIONS: HairStyleOption[] = [
  { id: 'bob', label: 'C컬 단발', gender: 'female' },
  { id: 'ponytail', label: '하이 포니테일', gender: 'female' },
  { id: 'long_wave', label: '웨이브 롱헤어', gender: 'female' },
  { id: 'updo_bun', label: '사이드뱅 올림머리', gender: 'female' },
  { id: 'pixie', label: '숏 픽시컷', gender: 'female' },
  { id: 'twintail', label: '로우 트윈테일', gender: 'female' },
  { id: 'half_up', label: '반묶음 롱헤어', gender: 'female' },
  { id: 'braid', label: '사이드 브레이드', gender: 'female' },
];

export const HAIR_STYLE_OPTIONS: HairStyleOption[] = [
  ...MALE_HAIR_STYLE_OPTIONS,
  ...FEMALE_HAIR_STYLE_OPTIONS,
];

export interface OutfitOption {
  id: ManagerOutfitId;
  label: string;
  previewColor: string;
  gender: ManagerGenderId;
  usesTeamColor?: boolean;
}

export const MALE_OUTFIT_OPTIONS: OutfitOption[] = [
  { id: 'classic_suit', label: '클래식 블랙 수트', previewColor: '#1e2430', gender: 'male' },
  { id: 'navy_coat', label: '네이비 코트 & 터틀넥', previewColor: '#1e3a5f', gender: 'male' },
  { id: 'team_tracksuit', label: '팀 컬러 트레이닝복', previewColor: '#10b981', gender: 'male', usesTeamColor: true },
  { id: 'casual_shirt', label: '캐주얼 셔츠', previewColor: '#e2e8f0', gender: 'male' },
  { id: 'puffer_jacket', label: '터치라인 패딩', previewColor: '#334155', gender: 'male' },
  { id: 'tuxedo', label: '갈라 턱시도', previewColor: '#151922', gender: 'male' },
  { id: 'sweater_vest', label: '니트 베스트 & 셔츠', previewColor: '#5b2333', gender: 'male' },
  { id: 'leather_jacket', label: '블랙 레더 재킷', previewColor: '#1b1f28', gender: 'male' },
  { id: 'team_polo', label: '팀 컬러 폴로셔츠', previewColor: '#10b981', gender: 'male', usesTeamColor: true },
];

export const FEMALE_OUTFIT_OPTIONS: OutfitOption[] = [
  { id: 'female_blazer', label: '테일러드 블레이저', previewColor: '#232938', gender: 'female' },
  { id: 'female_trench', label: '트렌치코트 & 원피스', previewColor: '#c49a6c', gender: 'female' },
  { id: 'female_tracksuit', label: '핏한 팀 트레이닝 셋업', previewColor: '#10b981', gender: 'female', usesTeamColor: true },
  { id: 'female_knit_skirt', label: '니트 & 스커트 코디', previewColor: '#f3e8d8', gender: 'female' },
  { id: 'female_coat_scarf', label: '울 코트 & 머플러', previewColor: '#334155', gender: 'female' },
  { id: 'female_puffer', label: '터치라인 패딩', previewColor: '#475569', gender: 'female' },
  { id: 'female_cardigan', label: '가디건 & 슬랙스', previewColor: '#9f5f7a', gender: 'female' },
  { id: 'female_team_polo', label: '팀 컬러 폴로 & 스커트', previewColor: '#10b981', gender: 'female', usesTeamColor: true },
];

export const OUTFIT_OPTIONS: OutfitOption[] = [
  ...MALE_OUTFIT_OPTIONS,
  ...FEMALE_OUTFIT_OPTIONS,
];

export function getHairStyleOptionsForGender(
  gender: ManagerGenderId,
): HairStyleOption[] {
  return gender === 'female' ? FEMALE_HAIR_STYLE_OPTIONS : MALE_HAIR_STYLE_OPTIONS;
}

export function getOutfitOptionsForGender(
  gender: ManagerGenderId,
): OutfitOption[] {
  return gender === 'female' ? FEMALE_OUTFIT_OPTIONS : MALE_OUTFIT_OPTIONS;
}

const MALE_HAIR_IDS = new Set<ManagerHairStyleId>(
  MALE_HAIR_STYLE_OPTIONS.map((h) => h.id),
);
const FEMALE_HAIR_IDS = new Set<ManagerHairStyleId>(
  FEMALE_HAIR_STYLE_OPTIONS.map((h) => h.id),
);
const MALE_OUTFIT_IDS = new Set<ManagerOutfitId>(
  MALE_OUTFIT_OPTIONS.map((o) => o.id),
);
const FEMALE_OUTFIT_IDS = new Set<ManagerOutfitId>(
  FEMALE_OUTFIT_OPTIONS.map((o) => o.id),
);

function mapHairToGender(
  hairStyle: ManagerHairStyleId | undefined,
  gender: ManagerGenderId,
): ManagerHairStyleId {
  if (gender === 'female') {
    if (hairStyle && FEMALE_HAIR_IDS.has(hairStyle)) return hairStyle;
    if (hairStyle === 'parted' || hairStyle === 'curly') return 'long_wave';
    if (hairStyle === 'slick') return 'updo_bun';
    if (hairStyle === 'buzz' || hairStyle === 'mohawk') return 'pixie';
    if (hairStyle === 'long_tied') return 'braid';
    if (hairStyle === 'cap') return 'ponytail';
    return 'bob';
  }
  if (hairStyle && MALE_HAIR_IDS.has(hairStyle)) return hairStyle;
  if (hairStyle === 'long_wave' || hairStyle === 'half_up') return 'parted';
  if (hairStyle === 'updo_bun') return 'slick';
  if (hairStyle === 'ponytail' || hairStyle === 'pixie') return 'buzz';
  if (hairStyle === 'twintail') return 'curly';
  if (hairStyle === 'braid') return 'long_tied';
  return 'fluffy';
}

function mapOutfitToGender(
  outfit: ManagerOutfitId | undefined,
  gender: ManagerGenderId,
): ManagerOutfitId {
  if (gender === 'female') {
    if (outfit && FEMALE_OUTFIT_IDS.has(outfit)) return outfit;
    if (outfit === 'navy_coat') return 'female_trench';
    if (outfit === 'team_tracksuit') return 'female_tracksuit';
    if (outfit === 'team_polo') return 'female_team_polo';
    if (outfit === 'puffer_jacket') return 'female_puffer';
    if (outfit === 'sweater_vest') return 'female_cardigan';
    if (outfit === 'leather_jacket') return 'female_coat_scarf';
    if (outfit === 'casual_shirt') return 'female_knit_skirt';
    return 'female_blazer';
  }
  if (outfit && MALE_OUTFIT_IDS.has(outfit)) return outfit;
  if (outfit === 'female_trench' || outfit === 'female_coat_scarf') return 'navy_coat';
  if (outfit === 'female_tracksuit') return 'team_tracksuit';
  if (outfit === 'female_team_polo') return 'team_polo';
  if (outfit === 'female_puffer') return 'puffer_jacket';
  if (outfit === 'female_cardigan') return 'sweater_vest';
  if (outfit === 'female_knit_skirt') return 'casual_shirt';
  return 'classic_suit';
}

/**
 * Normalizes any partial or legacy ManagerAvatarConfig so gender-exclusive
 * hairstyles and outfits always match the active gender cleanly.
 */
export function normalizeAvatarForGender(
  avatar?: Partial<ManagerAvatarConfig> | null,
  forcedGender?: ManagerGenderId,
): ManagerAvatarConfig {
  const gender: ManagerGenderId =
    forcedGender ?? (avatar?.gender === 'female' ? 'female' : 'male');
  const validSkin = SKIN_TONE_OPTIONS.some((s) => s.id === avatar?.skinTone)
    ? (avatar?.skinTone as ManagerSkinToneId)
    : DEFAULT_MANAGER_AVATAR.skinTone;
  const validHairColor = HAIR_COLOR_OPTIONS.some(
    (h) => h.id === avatar?.hairColor,
  )
    ? (avatar?.hairColor as ManagerHairColorId)
    : DEFAULT_MANAGER_AVATAR.hairColor;

  return {
    gender,
    skinTone: validSkin,
    hairStyle: mapHairToGender(avatar?.hairStyle, gender),
    hairColor: validHairColor,
    outfit: mapOutfitToGender(avatar?.outfit, gender),
  };
}

export type ManagerExpressionId =
  | 'default'
  | 'cheer_grin'
  | 'smug_wink'
  | 'cool_shades'
  | 'crying_wail'
  | 'dizzy_shock'
  | 'fierce_glare';

export type ManagerPoseId =
  | 'default'
  | 'arms_up_cheer'
  | 'fist_pump'
  | 'arms_crossed_smug'
  | 'hands_on_head_despair';

export function getHexColorLuminance(hex: string): number {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return 128;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Guarantees crisp 1px readability on both very dark (black/navy) and very bright (white/ivory)
 * user club kits without mutating the primary hue itself.
 */
export function guardClubKitContrast(
  clubPrimaryColor: string,
  clubSecondaryColor: string,
): {
  primary: string;
  secondary: string;
  shade: string;
  highlight: string;
  trim: string;
  outline: string;
} {
  const pLum = getHexColorLuminance(clubPrimaryColor);
  const sLum = getHexColorLuminance(clubSecondaryColor);
  const isVeryDarkPrimary = pLum < 45;
  const isVeryBrightPrimary = pLum > 220;

  // Pick trim/accent that never disappears into primary
  let trim = clubSecondaryColor;
  if (Math.abs(pLum - sLum) < 34) {
    trim = isVeryBrightPrimary ? '#334155' : '#e2e8f0';
  } else if (isVeryDarkPrimary && sLum < 55) {
    trim = '#cbd5e1';
  }

  const shade = isVeryDarkPrimary
    ? '#2b3648'
    : isVeryBrightPrimary
      ? '#94a3b8'
      : '#151c26';
  const highlight = isVeryDarkPrimary
    ? '#64748b'
    : isVeryBrightPrimary
      ? '#cbd5e1'
      : trim;

  return {
    primary: clubPrimaryColor,
    secondary: trim,
    shade,
    highlight,
    trim,
    outline: '#141016',
  };
}

export function resolveManagerPalette(
  avatar?: Partial<ManagerAvatarConfig> | null,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
) {
  const cfg = normalizeAvatarForGender(avatar);
  const isFemale = cfg.gender === 'female';
  const skin =
    SKIN_TONE_OPTIONS.find((s) => s.id === cfg.skinTone) ?? SKIN_TONE_OPTIONS[1];
  const hair =
    HAIR_COLOR_OPTIONS.find((h) => h.id === cfg.hairColor) ??
    HAIR_COLOR_OPTIONS[0];
  const guardedKit = guardClubKitContrast(clubPrimaryColor, clubSecondaryColor);

  let topMain = isFemale ? '#232938' : '#1e2430';
  let topShade = isFemale ? '#141824' : '#12161f';
  let topHighlight = isFemale ? '#3b455e' : '#364156';
  let bottomMain = isFemale ? '#1e2432' : '#1e2530';
  let shoeMain = '#1b1d24';

  if (cfg.outfit === 'female_trench') {
    topMain = '#c89e70';
    topShade = '#9b7247';
    topHighlight = '#e0bd94';
    bottomMain = '#c89e70';
    shoeMain = '#3b241c';
  } else if (
    cfg.outfit === 'female_tracksuit' ||
    cfg.outfit === 'team_tracksuit'
  ) {
    topMain = guardedKit.primary;
    topShade = guardedKit.shade;
    topHighlight = guardedKit.highlight;
    bottomMain = '#19202c';
    shoeMain = '#f1f5f9';
  } else if (cfg.outfit === 'female_team_polo' || cfg.outfit === 'team_polo') {
    topMain = guardedKit.primary;
    topShade = guardedKit.shade;
    topHighlight = guardedKit.highlight;
    bottomMain = '#1e293b';
    shoeMain = '#f1f5f9';
  } else if (cfg.outfit === 'female_knit_skirt') {
    topMain = '#f3e8d8';
    topShade = '#d6c3a8';
    topHighlight = '#ffffff';
    bottomMain = '#1e3454';
    shoeMain = '#261b18';
  } else if (cfg.outfit === 'female_coat_scarf') {
    topMain = '#334155';
    topShade = '#1e293b';
    topHighlight = '#475569';
    bottomMain = '#1e2430';
    shoeMain = '#261b18';
  } else if (cfg.outfit === 'female_puffer') {
    topMain = '#3b475c';
    topShade = '#222b3a';
    topHighlight = '#64748b';
    bottomMain = '#181e29';
    shoeMain = '#f1f5f9';
  } else if (cfg.outfit === 'female_cardigan') {
    topMain = '#9f5f7a';
    topShade = '#743e56';
    topHighlight = '#c78aa4';
    bottomMain = '#252c3b';
    shoeMain = '#261b18';
  } else if (cfg.outfit === 'navy_coat') {
    topMain = '#1f365c';
    topShade = '#142440';
    topHighlight = '#345891';
    bottomMain = '#202630';
  } else if (cfg.outfit === 'casual_shirt') {
    topMain = '#e2e8f0';
    topShade = '#cbd5e1';
    topHighlight = '#ffffff';
    bottomMain = '#2b3445';
  } else if (cfg.outfit === 'puffer_jacket') {
    topMain = '#2d3748';
    topShade = '#1a202c';
    topHighlight = '#4a5568';
    bottomMain = '#1a202c';
  } else if (cfg.outfit === 'tuxedo') {
    topMain = '#151922';
    topShade = '#0b0e14';
    topHighlight = '#334155';
    bottomMain = '#151922';
  } else if (cfg.outfit === 'sweater_vest') {
    topMain = '#5b2333';
    topShade = '#3b1520';
    topHighlight = '#82354a';
    bottomMain = '#27303f';
  } else if (cfg.outfit === 'leather_jacket') {
    topMain = '#1b1f28';
    topShade = '#0f1218';
    topHighlight = '#475569';
    bottomMain = '#1e2430';
  }

  return {
    cfg,
    isFemale,
    skin,
    hair,
    topMain,
    topShade,
    topHighlight,
    bottomMain,
    shoeMain,
  };
}

interface PixelManagerAvatarProps {
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  size?: number;
  className?: string;
  expression?: ManagerExpressionId;
  pose?: ManagerPoseId;
}

export interface PixelManagerAvatarRects {
  width: number;
  height: number;
  rects: { x: number; y: number; w: number; fill: string }[];
}

/** Collar / tie / scarf colours per outfit (shared by the avatar and the clubhouse sprite). */
export function resolveManagerOutfitDetail(
  outfit: ManagerOutfitId,
  kit: { primary: string; trim: string },
): { innerMain: string; topAccent: string } {
  switch (outfit) {
    case 'female_coat_scarf':
      return { innerMain: '#be123c', topAccent: '#fb7185' };
    case 'female_knit_skirt':
      return { innerMain: '#ffffff', topAccent: '#b91c1c' };
    case 'female_trench':
      return { innerMain: '#27232c', topAccent: '#78522d' };
    case 'female_cardigan':
      return { innerMain: '#f8fafc', topAccent: '#fde68a' };
    case 'female_blazer':
      return { innerMain: '#f8fafc', topAccent: '#f43f5e' };
    case 'navy_coat':
      return { innerMain: '#1e293b', topAccent: '#94a3b8' };
    case 'classic_suit':
    case 'tuxedo':
      return { innerMain: '#f8fafc', topAccent: kit.primary };
    default:
      return { innerMain: '#f8fafc', topAccent: kit.trim };
  }
}

interface ManagerOutfitShape {
  readonly torso: SdTorsoStyle;
  readonly shoes: SdShoeStyle;
  readonly skirt?: boolean;
  readonly coatLen?: number;
}

const MANAGER_OUTFIT_SHAPES: Readonly<Record<ManagerOutfitId, ManagerOutfitShape>> = {
  classic_suit: { torso: 'suit', shoes: 'dress' },
  navy_coat: { torso: 'coat', shoes: 'dress', coatLen: 2 },
  team_tracksuit: { torso: 'track', shoes: 'sneaker' },
  casual_shirt: { torso: 'shirt', shoes: 'dress' },
  puffer_jacket: { torso: 'puffer', shoes: 'sneaker', coatLen: 1 },
  tuxedo: { torso: 'tux', shoes: 'dress' },
  sweater_vest: { torso: 'vest', shoes: 'dress' },
  leather_jacket: { torso: 'leather', shoes: 'dress' },
  team_polo: { torso: 'polo', shoes: 'sneaker' },
  female_blazer: { torso: 'blazer', shoes: 'flat', skirt: true },
  female_trench: { torso: 'trench', shoes: 'flat', skirt: true, coatLen: 3 },
  female_tracksuit: { torso: 'track', shoes: 'sneaker' },
  female_knit_skirt: { torso: 'knit', shoes: 'flat', skirt: true },
  female_coat_scarf: { torso: 'scarf_coat', shoes: 'flat', skirt: true, coatLen: 2 },
  female_puffer: { torso: 'puffer', shoes: 'sneaker', coatLen: 1 },
  female_cardigan: { torso: 'cardigan', shoes: 'flat' },
  female_team_polo: { torso: 'polo', shoes: 'sneaker', skirt: true },
};

const TEAM_COLOUR_TOPS = new Set<ManagerOutfitId>([
  'team_tracksuit',
  'female_tracksuit',
  'team_polo',
  'female_team_polo',
]);

/** Shirt sleeves under the knit vest (kept exact so raised-arm poses show white sleeves). */
const VEST_SLEEVE = '#f1f5f9';

/** Shared SD figure spec for a manager outfit (avatar + clubhouse walk sprite). */
export function buildManagerBodySpec(input: {
  outfit: ManagerOutfitId;
  female: boolean;
  skin: SdArtRamp;
  topMain: string;
  topShade: string;
  topHighlight: string;
  innerMain: string;
  topAccent: string;
  bottomMain: string;
  shoeMain: string;
}): SdBodySpec {
  const shape = MANAGER_OUTFIT_SHAPES[input.outfit] ?? MANAGER_OUTFIT_SHAPES.classic_suit;
  return {
    torso: shape.torso,
    legs: shape.skirt ? 'skirt' : 'trousers',
    shoes: shape.shoes,
    female: input.female,
    skin: input.skin,
    top: TEAM_COLOUR_TOPS.has(input.outfit)
      ? sdRampFromBase(input.topMain)
      : sdRampFromTriad(input.topHighlight, input.topMain, input.topShade),
    inner: input.innerMain,
    accent: input.topAccent,
    bottom: sdRampFromBase(input.bottomMain),
    shoe: sdRampFromBase(input.shoeMain),
    sleeve: input.outfit === 'sweater_vest' ? sdRampFromBase(VEST_SLEEVE) : undefined,
    shortSleeve: input.outfit === 'team_polo' || input.outfit === 'female_team_polo',
    coatLen: shape.coatLen,
    scarf:
      input.outfit === 'female_coat_scarf'
        ? { main: input.innerMain, stripe: input.topAccent }
        : undefined,
  };
}

/** Avatar grid: head box at (6,3), collar on row 17, soles on row 32. */
const AVATAR_HEAD_X = 6;
const AVATAR_HEAD_Y = 3;
const AVATAR_TORSO_TOP = 17;
const AVATAR_FOOT_Y = 32;

/**
 * Pure pixel-grid builder for the 28x34 chibi pixel manager so both
 * PixelManagerAvatar and RoadToTrebleHeroSvg share one pixel-accurate source.
 * v12.38.0: painted with the shared SD chibi art (sdChibiArt) — the same head,
 * jewel eyes, clustered hair and 4-tone outfits as the clubhouse walk sprite.
 */
export function getManagerAvatarRects({
  avatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  expression = 'default',
  pose = 'default',
}: Pick<
  PixelManagerAvatarProps,
  'avatar' | 'clubPrimaryColor' | 'clubSecondaryColor' | 'expression' | 'pose'
>): PixelManagerAvatarRects {
  const cfg = normalizeAvatarForGender(avatar);
  const isFemale = cfg.gender === 'female';
  const pal = resolveManagerPalette(cfg, clubPrimaryColor, clubSecondaryColor);
  const kit = guardClubKitContrast(clubPrimaryColor, clubSecondaryColor);
  const headPal = sdManagerHeadPalette(cfg.skinTone, cfg.hairColor);
  const hair = sdHairArtKeyForManager(cfg.hairStyle);
  const { innerMain, topAccent } = resolveManagerOutfitDetail(cfg.outfit, kit);

  const W = 28;
  const H = 34;
  const buf = new SdPixelBuffer(W, H);
  const head: SdHeadSpec = {
    view: 'front',
    hair,
    eye: isFemale ? 'gentle' : 'normal',
    beard: 'none',
    pal: headPal,
    female: isFemale,
    cap: hair === 'mgr_cap' ? sdCapColors(kit.primary, kit.trim) : undefined,
    noFace: expression !== 'default',
  };
  const body = buildManagerBodySpec({
    outfit: cfg.outfit,
    female: isFemale,
    skin: headPal.skin,
    topMain: pal.topMain,
    topShade: pal.topShade,
    topHighlight: pal.topHighlight,
    innerMain,
    topAccent,
    bottomMain: pal.bottomMain,
    shoeMain: pal.shoeMain,
  });

  paintSdHeadBehind(buf, AVATAR_HEAD_X, AVATAR_HEAD_Y, head);
  paintSdBodyFrontBack(
    buf,
    { ox: AVATAR_HEAD_X, torsoTop: AVATAR_TORSO_TOP, torsoRows: 8 },
    body,
    'front',
    { frame: 0, footY: AVATAR_FOOT_Y, pose: pose === 'default' ? 'down' : pose },
  );
  paintSdHead(buf, AVATAR_HEAD_X, AVATAR_HEAD_Y, head);
  paintSdExpression(buf, AVATAR_HEAD_X, AVATAR_HEAD_Y, expression, headPal);
  buf.outline();

  return { width: W, height: H, rects: buf.toRuns() };
}

/**
 * 2-head-tall chibi pixel-art football manager avatar (28x34 pixel grid)
 * with strictly separated Male/Female silhouettes, faces, hairstyles, outfits,
 * plus optional dynamic facial expressions and celebration/despair arm poses.
 */
export function PixelManagerAvatar({
  avatar,
  clubPrimaryColor = '#10b981',
  clubSecondaryColor = '#f8fafc',
  size = 84,
  className = '',
  expression = 'default',
  pose = 'default',
}: PixelManagerAvatarProps) {
  const { width: W, height: H, rects } = getManagerAvatarRects({
    avatar,
    clubPrimaryColor,
    clubSecondaryColor,
    expression,
    pose,
  });

  return (
    <svg
      width={size}
      height={Math.round((size * H) / W)}
      viewBox={`0 0 ${W} ${H}`}
      shapeRendering="crispEdges"
      className={`pixel-crisp select-none ${className}`}
      aria-label="감독 도트 캐릭터"
    >
      {rects.map((r, idx) => (
        <rect
          key={idx}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.fill}
        />
      ))}
    </svg>
  );
}
