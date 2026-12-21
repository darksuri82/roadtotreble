export type Position = 'GK' | 'DF' | 'MF' | 'FW';

export type SubPosition =
  | 'GK'
  | 'LB'
  | 'CB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'ST';

export type PlaystyleId =
  | 'line_breaker'
  | 'complete_forward'
  | 'poacher'
  | 'inverted_winger'
  | 'classic_winger'
  | 'playmaker_10'
  | 'box_to_box'
  | 'deep_playmaker'
  | 'ball_winner'
  | 'attacking_wingback'
  | 'ball_playing_cb'
  | 'stopper_cb'
  | 'sweeper_keeper'
  | 'shot_stopper';

export type CardTier = 'common' | 'key' | 'worldclass' | 'superstar' | 'legend';

export type ClassicEra = '60s' | '70s' | '80s' | '90s' | '00s' | '10s';

export const CLASSIC_ERA_ORDER: readonly ClassicEra[] = [
  '60s',
  '70s',
  '80s',
  '90s',
  '00s',
  '10s',
] as const;

export interface ClassicEraVisualMeta {
  era: ClassicEra;
  shortLabel: string;
  badgeLabel: string;
  fullLabel: string;
  cardClass: string;
  badgeClass: string;
  inlineChipClass: string;
  ovrTextClass: string;
  posBadgeClass: string;
  shimmerViaClass: string;
  confirmBtnClass: string;
  reelSectionClass: string;
  accentHex: string;
}

export const CLASSIC_ERA_META: Record<ClassicEra, ClassicEraVisualMeta> = {
  '60s': {
    era: '60s',
    shortLabel: '60s',
    badgeLabel: '60s',
    fullLabel: '60s 클래식',
    cardClass: 'card-classic-60s',
    badgeClass:
      'bg-gradient-to-r from-amber-600 via-yellow-300 to-amber-500 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-amber-400/55 bg-amber-500/20 text-amber-200',
    ovrTextClass: 'text-amber-300',
    posBadgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
    shimmerViaClass: 'via-amber-200/20',
    confirmBtnClass: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
    reelSectionClass:
      'border-amber-400/55 bg-gradient-to-br from-amber-950/35 via-[#16120c] to-amber-950/20',
    accentHex: '#f59e0b',
  },
  '70s': {
    era: '70s',
    shortLabel: '70s',
    badgeLabel: '70s',
    fullLabel: '70s 클래식',
    cardClass: 'card-classic-70s',
    badgeClass:
      'bg-gradient-to-r from-orange-500 via-amber-300 to-orange-400 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-orange-400/55 bg-orange-500/20 text-orange-200',
    ovrTextClass: 'text-orange-300',
    posBadgeClass:
      'bg-orange-500/20 text-orange-200 border border-orange-400/40',
    shimmerViaClass: 'via-orange-200/20',
    confirmBtnClass: 'bg-orange-400 text-slate-950 hover:bg-orange-300',
    reelSectionClass:
      'border-orange-400/55 bg-gradient-to-br from-orange-950/35 via-[#18110c] to-orange-950/20',
    accentHex: '#fb923c',
  },
  '80s': {
    era: '80s',
    shortLabel: '80s',
    badgeLabel: '80s',
    fullLabel: '80s 클래식',
    cardClass: 'card-classic-80s',
    badgeClass:
      'bg-gradient-to-r from-amber-500 via-yellow-200 to-amber-400 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-yellow-400/55 bg-yellow-500/18 text-yellow-200',
    ovrTextClass: 'text-yellow-300',
    posBadgeClass:
      'bg-yellow-500/20 text-yellow-200 border border-yellow-400/40',
    shimmerViaClass: 'via-yellow-200/20',
    confirmBtnClass: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
    reelSectionClass:
      'border-yellow-400/55 bg-gradient-to-br from-yellow-950/30 via-[#17130a] to-amber-950/20',
    accentHex: '#facc15',
  },
  '90s': {
    era: '90s',
    shortLabel: '90s',
    badgeLabel: '90s',
    fullLabel: '90s 클래식',
    cardClass: 'card-classic-90s',
    badgeClass:
      'bg-gradient-to-r from-rose-400 via-pink-200 to-amber-300 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-rose-400/55 bg-rose-500/20 text-rose-200',
    ovrTextClass: 'text-rose-200',
    posBadgeClass: 'bg-rose-500/20 text-rose-200 border border-rose-400/40',
    shimmerViaClass: 'via-rose-200/20',
    confirmBtnClass: 'bg-rose-400 text-slate-950 hover:bg-rose-300',
    reelSectionClass:
      'border-rose-400/55 bg-gradient-to-br from-rose-950/35 via-[#190f15] to-rose-950/20',
    accentHex: '#fb7185',
  },
  '00s': {
    era: '00s',
    shortLabel: '00s',
    badgeLabel: '00s',
    fullLabel: '00s 클래식',
    cardClass: 'card-classic-00s',
    badgeClass:
      'bg-gradient-to-r from-slate-300 via-amber-100 to-slate-200 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-slate-300/55 bg-slate-200/18 text-slate-100',
    ovrTextClass: 'text-slate-100',
    posBadgeClass:
      'bg-slate-200/18 text-slate-100 border border-slate-300/40',
    shimmerViaClass: 'via-slate-100/20',
    confirmBtnClass: 'bg-slate-200 text-slate-950 hover:bg-white',
    reelSectionClass:
      'border-slate-300/50 bg-gradient-to-br from-slate-800/40 via-[#131822] to-slate-900/30',
    accentHex: '#e2e8f0',
  },
  '10s': {
    era: '10s',
    shortLabel: '10s',
    badgeLabel: '10s',
    fullLabel: '10s 클래식',
    cardClass: 'card-classic-10s',
    badgeClass:
      'bg-gradient-to-r from-violet-400 via-fuchsia-200 to-amber-300 text-slate-950 font-extrabold',
    inlineChipClass:
      'border border-violet-400/60 bg-violet-500/22 text-violet-200',
    ovrTextClass: 'text-violet-200',
    posBadgeClass:
      'bg-violet-500/22 text-violet-200 border border-violet-400/45',
    shimmerViaClass: 'via-violet-200/22',
    confirmBtnClass: 'bg-violet-400 text-slate-950 hover:bg-violet-300',
    reelSectionClass:
      'border-violet-400/55 bg-gradient-to-br from-violet-950/40 via-[#151126] to-indigo-950/25',
    accentHex: '#a78bfa',
  },
};

export type PlayerLeagueId =
  | 'epl'
  | 'laliga'
  | 'seriea'
  | 'bundesliga'
  | 'ligue1'
  | 'LEGEND';

export interface GoalkeeperAttributes {
  div: number; // 다이빙 (40..99)
  han: number; // 핸들링 (40..99)
  ref: number; // 반사신경 (40..99)
  kic: number; // 킥/빌드업 (40..99)
  pos: number; // 위치선정 (40..99)
}

export interface PlayerAttributes {
  sho: number; // 슈팅/결정력 (40..99)
  pas: number; // 패스/시야 (40..99)
  cro: number; // 크로스/킥 정확도 (40..99)
  dri: number; // 드리블/볼컨트롤/돌파 (40..99)
  aer: number; // 헤더/공중볼 (40..99)
  def: number; // 수비/태클/위치선정 (40..99)
  /**
   * v12.53.0: 피지컬 — 힘·몸싸움·밸런스·점프 경합 (40..99). 스피드는 `pac`으로 분리됐다.
   * (스태미나는 별도 `Player.stamina`)
   */
  phy: number;
  /**
   * v12.53.0: 속도 — 최고속도·가속·첫걸음 (40..99). 구버전 세이브에는 없을 수 있어 optional이며,
   * `getPlayerAttributes`가 저장된 `phy`(옛 스피드+피지컬)를 포지션·체형·나이로 결정적으로 나눠 항상 채운다.
   */
  pac?: number;
  /**
   * v12.40.0: IQ (판단·침착) — 공 없이 읽는 공간·동료 인지, 선택지 판단, 압박 속 침착성 (40..99).
   * 구버전 세이브에는 없을 수 있어 optional이며, `getPlayerAttributes`가 결정적으로 보간해 항상 채운다.
   * 골키퍼도 같은 필드를 쓴다(GK 6대 능력치의 6번째).
   */
  iq?: number;
  gk?: GoalkeeperAttributes;
}

/** v12.40.0: `getPlayerAttributes` 결과 — `iq`(v12.53.0: `pac`도)가 항상 채워진 능력치 */
export type ResolvedPlayerAttributes = PlayerAttributes & { iq: number; pac: number };

export interface PlayerAwakeningRecord {
  originalOvr: number;
  ovrGain: number; // +2 .. +10 (+2 fixed for baseOvr >= 88)
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  /** Dynasty season number (1..3) when this player awakened (prevents prior-season carry-over in "this season" UI) */
  awakenedSeasonNumber?: 1 | 2 | 3;
  /** Top boosted sub-attribute deltas for celebration UI & detail modal */
  statDeltas: { key: string; label: string; before: number; after: number }[];
  /** v12.43.0: user matches played this season when the awakening fired (growth log ordering) */
  matchIndex?: number;
}

/** v12.43.0: 성장 기록 유형 — 역할 실전 스탯 · 스타일 해금 · 포텐 각성 · 유스/시즌 성장 */
export type PlayerGrowthLogKind =
  | 'role_stat'
  | 'playstyle_unlock'
  | 'awakening'
  | 'youth_or_season';

/** v12.43.0: 성장 시점 — 시즌 중 실전 · 전반기 아카데미 점검 · 오프시즌 */
export type PlayerGrowthLogPhase = 'in_season' | 'midseason' | 'offseason';

/** v12.43.0: 유스/시즌 성장의 출처 */
export type PlayerGrowthLogSource = 'youth_match' | 'academy' | 'offseason';

export interface PlayerGrowthStatDelta {
  key: string;
  label: string;
  before: number;
  after: number;
}

/**
 * v12.43.0: 선수 1명의 성장 이력 1건 (유저 구단 선수 전용, 선수당 최근 40건).
 * `id`는 결정적이어서 같은 사건을 두 번 기록해도 1건으로 합쳐진다.
 */
export interface PlayerGrowthLogEntry {
  id: string;
  kind: PlayerGrowthLogKind;
  /** 왕조 시즌 번호 (1..3) */
  season: number;
  /** 라운드 (오프시즌은 0) */
  round: number;
  /** 시즌 내 유저 경기 순번 — 시간순 정렬용 (없으면 라운드로 대체) */
  matchIndex?: number;
  competition?: 'league' | 'cup' | 'ucl';
  phase: PlayerGrowthLogPhase;
  ovrBefore?: number;
  ovrAfter?: number;
  statDeltas?: PlayerGrowthStatDelta[];
  roleLabel?: string;
  playstyleId?: PlaystyleId;
  playstyleName?: string;
  avgRating?: number;
  source?: PlayerGrowthLogSource;
  /** 세부 내역 없이 횟수만 남은 역할 성장(구버전 이전 시즌 합계) */
  gainCount?: number;
  /** 구버전 세이브에서 기존 필드로 복원한 기록 */
  legacy?: boolean;
}

export type RoleGrowthBracket = 'youth' | 'prime_entry' | 'late_bloomer' | 'complete';

export type RoleGrowableStatKey =
  | 'sho'
  | 'pas'
  | 'cro'
  | 'dri'
  | 'aer'
  | 'def'
  | 'pac'
  | 'phy'
  | 'iq'
  // v12.41.0: GK 역할(스위퍼 키퍼 · 라인 샷스토퍼) 성장 — `attrs.gk.*`
  | 'gk_div'
  | 'gk_han'
  | 'gk_ref'
  | 'gk_kic'
  | 'gk_pos';

export interface PlayerRoleMasteryEntry {
  matches: number;
  qualityPoints: number;
  ratingSum: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  momCount: number;
  highRating75Count: number;
  highRating74Count: number;
  highRating73Count: number;
}

export interface PlayerRoleDevelopmentState {
  /** Accumulated role growth progress toward next +1 key stat (threshold: 5.5 since v12.43.0) */
  progress: number;
  /** Sub-stat increments gained this season via role growth (hard cap: 3) */
  seasonStatGains: number;
  /** Per-stat increments gained this season via role growth (hard cap: 2 per stat) */
  seasonStatGainsByKey: Partial<Record<RoleGrowableStatKey, number>>;
  /** Dynasty cumulative sub-stat increments via role growth (hard cap: 6) */
  careerStatGains: number;
  /** Non-youth OVR gain via role growth this season (hard cap: 1) */
  seasonOvrGain: number;
  /** Playstyles permanently unlocked via role mastery across dynasty (hard cap: 1) */
  unlockedPlaystylesCount: number;
  /** Playstyle IDs permanently unlocked via role mastery */
  unlockedPlaystyles?: PlaystyleId[];
  /** Performance-gated playstyle mastery progress per PlayerRoleId */
  masteryByRole: Partial<Record<import('./tactics').PlayerRoleId, PlayerRoleMasteryEntry>>;
  /** Count of high-pressure big-match breakthroughs achieved */
  pressureBreakthroughs?: number;
}

export interface YouthScoutProfile {
  /** Initial scouting bias (-6..+6; 80% normal -1..+1, 10% over +4..+6, 10% under -4..-6) */
  bias: number;
  /** Concise deterministic Korean scouting note */
  note: string;
  /** Cumulative 1st-team matches played under user club (drives scout confidence convergence) */
  seniorMatchesScouted?: number;
}

export interface Player {
  id: string;
  name: string;
  position: Position;
  mainPositions: SubPosition[];
  secondaryPositions: SubPosition[];
  ovr: number;
  nationality: string;
  nationalityCode: string;
  leagueId: PlayerLeagueId;
  club: string;
  att: number;
  mid: number;
  def: number;
  stamina: number; // 60..99
  playstyles: PlaystyleId[];
  scoutNote: string;
  /** True for Era Classic cards (internal compatibility flag shared across engines & RPC) */
  isLegend: boolean;
  /** Era tag for classic cards ('60s'..'10s'); omitted on active players */
  classicEra?: ClassicEra;
  /** Representative peak year/season tag for classic cards (e.g. '2018', '1998') */
  classicSeasonTag?: string;
  isGenerated?: boolean;
  /** Player age as of current season start (e.g. 2026-27 opening season) */
  age?: number;
  /** Realistic development ceiling OVR (up to 94) for youth growth & AI breakouts */
  potentialCap?: number;
  /** True when promoted from the user's Youth Academy */
  isYouthAcademy?: boolean;
  /** Phase 2: True for Homegrown Youth Academy players (0 adaptation, +30% training, upkeep/renewal exempt, rapid growth) */
  isHomegrownYouth?: boolean;
  /** Phase 2: Starting OVR when generated in the academy (for cumulative delta display e.g. 73 -> 77 ▲+4) */
  academyInitialOvr?: number;
  /** Phase 2: Special breakthrough badge when academy residual youth hits rare surge */
  academyBreakthroughTag?: string;
  /** Phase 2: Concise academy scouting report line */
  academyReportLine?: string;
  /** Phase 2: Season number (1..3) when this youth entered the academy */
  academyJoinedSeason?: number;
  /** Phase 2: Most recent OVR delta applied while in academy */
  academyLastGrowthDelta?: number;
  /** Phase 2: Season number (1..3) when promoted to the 1st team */
  promotedSeasonNumber?: number;
  /** v12.5.0: Accumulated real-match experience for homegrown youth (4.0 pts -> immediate OVR +1 & core sub-stats) */
  youthMatchExp?: number;
  /** v12.5.0: In-season OVR gained via real-match experience this season (capped at +5/season) */
  youthInSeasonOvrGain?: number;
  /** v12.6.2: OVR baseline at the start of the current season (reset on new season kickoff to prevent prior-season delta bleed) */
  seasonStartOvr?: number;
  /** True when a veteran is scheduled to retire at the end of the current season (locked from transfer) */
  isRetiringThisSeason?: boolean;
  attrs?: PlayerAttributes;
  formerClubs?: string[];
  /** Permanent potential breakthrough growth stored strictly on cloned roster instances (never mutating static DB) */
  awakening?: PlayerAwakeningRecord;
  /**
   * v11.5.0: Set when a player the user's club awakened leaves for another club. The ember record is
   * dropped there (grown stats stay) and this lock keeps the once-per-lifetime awakening rule if he returns.
   */
  awakeningSpent?: boolean;
  /** Phase 1 cash transfer: true while player is on a 6-month short-term winter loan at user's club */
  isLoanedIn?: boolean;
  loanOriginClubId?: string;
  loanOriginClubName?: string;
  loanOriginLeagueId?: Exclude<PlayerLeagueId, 'LEGEND'>;
  loanFeeM?: number;
  /** v12.12.0: Acquisition origin tracked for short-term resale (flipping) depreciation */
  acquiredSeasonNumber?: number;
  acquiredVia?: 'draft' | 'fa' | 'bargain' | 'transfer' | 'bosman' | 'buyout' | 'youth';
  /** v12.14.0: Age-open role-specialized sub-stat development & playstyle mastery state (cloned roster only) */
  roleDev?: PlayerRoleDevelopmentState;
  /** v12.15.0: Hidden-ceiling homegrown youth scouting profile & 1st-team validation counter */
  youthScout?: YouthScoutProfile;
  /** v12.40.0: 드문 '축구 도사/천재' 잠재 유스 — 17세 전후부터 높은 IQ(판단·침착)로 등장 */
  youthIqProdigy?: boolean;
  /** v12.43.0: 성장 기록 (유저 구단 선수 전용 · 최근 40건) — 없으면 `resolvePlayerGrowthSummary`가 기존 필드에서 복원 */
  growthLog?: PlayerGrowthLogEntry[];
}

export type PositionFitLevel = 'main' | 'secondary' | 'out_of_pos' | 'severe';

export interface PositionFitResult {
  fit: PositionFitLevel;
  penalty: number; // 0, -1/-3, -3/-6, or -15
  effectiveOvr: number;
  label: string;
}

export const SUPERSTAR_MIN_OVR = 90;
export const WORLDCLASS_MIN_OVR = 86;
export const KEY_MIN_OVR = 82;

/**
 * Strictly separates Era Classic vs Active Superstar via `isLegend` boolean flag first,
 * NOT raw OVR thresholds.
 */
export function getCardTier(player: Pick<Player, 'ovr' | 'isLegend'>): CardTier {
  if (player.isLegend) return 'legend';
  if (player.ovr >= SUPERSTAR_MIN_OVR) return 'superstar';
  if (player.ovr >= WORLDCLASS_MIN_OVR) return 'worldclass';
  if (player.ovr >= KEY_MIN_OVR) return 'key';
  return 'common';
}

export function getClassicEra(
  player: Pick<Player, 'isLegend' | 'classicEra'> | null | undefined,
): ClassicEra | null {
  if (!player) return null;
  if (player.classicEra && player.classicEra in CLASSIC_ERA_META) {
    return player.classicEra;
  }
  return player.isLegend ? '00s' : null;
}

export function getClassicEraMeta(
  era: ClassicEra | null | undefined,
): ClassicEraVisualMeta {
  if (era && era in CLASSIC_ERA_META) {
    return CLASSIC_ERA_META[era];
  }
  return CLASSIC_ERA_META['00s'];
}

export function formatNameWithClassicEra(
  name: string,
  classicEra?: ClassicEra | null,
  isLegend?: boolean,
): string {
  const tag = classicEra ?? (isLegend ? 'CL' : null);
  if (!tag) return name;
  const suffix = `(${tag})`;
  if (name.endsWith(suffix)) return name;
  return `${name} ${suffix}`;
}

/** v12.88 splits a stored record name like '라울 (00s)' into the name and its era/legend tag */
export function splitRecordNameTag(name: string): { base: string; tag: string | null } {
  const m = /^(.*\S)\s+\(((?:60|70|80|90|00|10)s|CL)\)$/.exec(name);
  return m ? { base: m[1], tag: m[2] } : { base: name, tag: null };
}

export function formatPlayerRecordName(
  player: Pick<Player, 'name' | 'isLegend' | 'classicEra'>,
): string {
  if (!player.isLegend && !player.classicEra) return player.name;
  return formatNameWithClassicEra(player.name, player.classicEra, player.isLegend);
}

export function getClassicClubSubtitle(
  player: Pick<Player, 'club' | 'isLegend' | 'classicEra' | 'classicSeasonTag'>,
): string {
  if (!player.isLegend && !player.classicEra) return player.club;
  const era = getClassicEra(player) ?? '00s';
  return player.classicSeasonTag
    ? `${era} 클래식 · ${player.classicSeasonTag}`
    : `${era} 클래식`;
}

export const TIER_LABELS: Record<CardTier, string> = {
  common: '일반',
  key: '핵심',
  worldclass: '월드클래스',
  superstar: '슈퍼스타',
  legend: 'CLASSIC',
};

export const LEAGUE_LABELS: Record<PlayerLeagueId, string> = {
  epl: '프리미어리그',
  laliga: '라리가',
  seriea: '세리에 A',
  bundesliga: '분데스리가',
  ligue1: '리그 1',
  LEGEND: 'CLASSIC',
};

export const POSITION_LABELS: Record<Position, string> = {
  GK: '골키퍼',
  DF: '수비수',
  MF: '미드필더',
  FW: '공격수',
};
