import type { Player, PlaystyleId, RoleGrowableStatKey, SubPosition } from './player';

export const PLAYER_ROLE_IDS = [
  // Midfielders
  'regista',
  'ball_winner_anchor',
  'mezzala',
  'free_roam_10',
  'box_to_box',
  // Defenders
  'overlapping_wb',
  'inverted_fb',
  'ball_playing_cb',
  'covering_stopper',
  'tuck_in_fb',
  // Forwards
  'touchline_winger',
  'inside_forward',
  'target_man',
  'line_breaker_st',
  'false_nine',
  'shadow_striker',
  // Goalkeepers (v12.41.0)
  'sweeper_keeper',
  'line_shot_stopper',
] as const;

export type PlayerRoleId = (typeof PLAYER_ROLE_IDS)[number];

export type PlayerRoleLineGroup = 'GK' | 'MF' | 'DF' | 'FW';

/** v12.41.0: 골키퍼 전용 개별 역할 (GK 선발에게만 배정 가능) */
export const GOALKEEPER_ROLE_IDS = ['sweeper_keeper', 'line_shot_stopper'] as const;

export function isGoalkeeperRoleId(roleId: PlayerRoleId): boolean {
  return (GOALKEEPER_ROLE_IDS as readonly string[]).includes(roleId);
}

export interface PlayerIndividualRoleAssignment {
  playerId: string;
  roleId: PlayerRoleId;
}

export const FOCAL_POINT_MODES = [
  'finish',
  'playmaking',
  'iso_crack',
  'line_marshal',
  'breakwater',
] as const;

export type FocalPointMode = (typeof FOCAL_POINT_MODES)[number];

/**
 * v12.84.0 the team's core axis can also be a defensive leader: the line commander (back line,
 * offside steps, the space behind; a starting keeper may take it) and the breakwater (shuts the
 * opposing ace and the box entry down). Attacking modes keep their old behaviour everywhere.
 */
export const DEFENSIVE_FOCAL_POINT_MODES = ['line_marshal', 'breakwater'] as const;

export type DefensiveFocalPointMode = (typeof DEFENSIVE_FOCAL_POINT_MODES)[number];

export function isDefensiveFocalMode(
  mode: FocalPointMode | null | undefined,
): mode is DefensiveFocalPointMode {
  return mode === 'line_marshal' || mode === 'breakwater';
}

/** v12.84.0 the only core axis a starting keeper can hold (organising the line in front of him). */
export function isKeeperFocalMode(mode: FocalPointMode | null | undefined): boolean {
  return mode === 'line_marshal';
}

export interface PlayerFocalPointConfig {
  playerId: string;
  mode: FocalPointMode;
}

export interface SetPieceTakersConfig {
  penaltyPlayerId: string | null;
  directFkPlayerId: string | null;
  cornerFkPlayerId: string | null;
}

export const SUBSTITUTION_FREQUENCIES = [
  'conservative',
  'balanced',
  'aggressive',
] as const;

export type SubstitutionFrequency = (typeof SUBSTITUTION_FREQUENCIES)[number];

export const SUBSTITUTION_PRIORITIES = [
  'stamina',
  'tactical',
  'youth_dev',
] as const;

export type SubstitutionPriority = (typeof SUBSTITUTION_PRIORITIES)[number];

export interface SubstitutionPolicy {
  frequency: SubstitutionFrequency;
  priority: SubstitutionPriority;
  protectedPlayerIds: string[];
}

export interface PlayerTacticsConfig {
  /** Max 3 individual role instructions */
  individualRoles: PlayerIndividualRoleAssignment[];
  /** Max 1 offensive focal point */
  focalPoint: PlayerFocalPointConfig | null;
  /** Designated set-piece takers (PK / Direct FK / Corner) */
  setPieceTakers: SetPieceTakersConfig;
  /** Automatic substitution cadence, priority, and protected players */
  substitutionPolicy: SubstitutionPolicy;
}

export const MAX_INDIVIDUAL_ROLES = 3;
export const MAX_PROTECTED_PLAYERS = 2;
export const PROTECTED_STAMINA_OVERRIDE_THRESHOLD = 42;

/** Starting familiarity (%) when a player is newly assigned a role or focal point */
export const ROLE_FAMILIARITY_INITIAL = 75;
export const ROLE_FAMILIARITY_MAX = 100;

/** Maps `role:<playerId>:<roleId>` or `focal:<playerId>:<mode>` -> familiarity (0..100) */
export type RoleFamiliarityMap = Record<string, number>;

export function getRoleFamiliarityKey(playerId: string, roleId: PlayerRoleId): string {
  return `role:${playerId}:${roleId}`;
}

export function getFocalFamiliarityKey(playerId: string, mode: FocalPointMode): string {
  return `focal:${playerId}:${mode}`;
}

export interface PostMatchRoleStatGainItem {
  playerId: string;
  playerName: string;
  roleLabel: string;
  statKey: RoleGrowableStatKey;
  statLabel: string;
  before: number;
  after: number;
  ovrBefore?: number;
  ovrAfter?: number;
}

export interface PostMatchPressureEventItem {
  playerId: string;
  playerName: string;
  roleLabel: string;
  outcome: 'breakthrough' | 'strain';
  rating: number;
  summary: string;
}

export interface PostMatchPlaystyleUnlockItem {
  id: string;
  playerId: string;
  playerName: string;
  roleId: PlayerRoleId;
  roleLabel: string;
  playstyleId: PlaystyleId;
  playstyleName: string;
  avgRating: number;
  matches: number;
  headline: string;
}

/** v12.41.0: role-vs-role counter turning point surfaced in the post-match report */
export interface TacticalTurningPoint {
  kind: 'counter_hit' | 'counter_struggle';
  playerId: string;
  playerName: string;
  roleId: PlayerRoleId;
  oppPlayerName: string;
  oppRoleId: PlayerRoleId;
  /** Normalized counter edge (-0.3..+0.3) */
  delta: number;
}

/** v12.78 one touchline moment (interventions in the same minute together) and the play either side of it. */
export interface InterventionImpactItem {
  minute: number;
  kinds: import('./league').LiveInterventionKind[];
  labels: string[];
  /** minutes counted before / after (up to 15 each) */
  windowBefore: number;
  windowAfter: number;
  /** key chances (goals · saves · misses) for / against */
  chancesForBefore: number;
  chancesAgainstBefore: number;
  chancesForAfter: number;
  chancesAgainstAfter: number;
  goalsForBefore: number;
  goalsAgainstBefore: number;
  goalsForAfter: number;
  goalsAgainstAfter: number;
  /** after minus before, (chances + 2 × goals) for minus against, per 15 minutes */
  swing: number;
  /** v12.79 expected goals in each window (older saves omit them) */
  xgForBefore?: number;
  xgAgainstBefore?: number;
  xgForAfter?: number;
  xgAgainstAfter?: number;
  /** v12.79 a substitution in this moment: what the player who came on did afterwards */
  joker?: { playerName: string; goals: number; assists: number };
  /** v12.83 the score when the call was made (my goals / theirs before that minute; older saves omit it) */
  scoreForAt?: number;
  scoreAgainstAt?: number;
  /** v12.83 an ace mark in this moment: what the marked player did from then to the end */
  mark?: { targetName: string; targetGoalsAfter: number; targetChancesAfter: number };
}

export interface PostMatchTacticsGrowthReport {
  round: number;
  competition: 'league' | 'cup' | 'ucl';
  /** v12.83.1 the match this report belongs to (older saves omit it and match by round) */
  fixtureId?: string;
  resonanceTone: 'resonance' | 'dissonance' | 'neutral';
  resonanceSummary: string;
  resonanceXgDelta: number;
  statGains: PostMatchRoleStatGainItem[];
  pressureEvents: PostMatchPressureEventItem[];
  playstyleUnlocks: PostMatchPlaystyleUnlockItem[];
  /** v12.41.0: optional (older saves omit it) */
  turningPoints?: TacticalTurningPoint[];
  /** v12.78 the touchline moments of a live match and what followed (none = section hidden) */
  interventionImpacts?: InterventionImpactItem[];
  /** v12.82.0 what the 2D pitch showed of the attacking focal point (live-played halves only) */
  tacticTrace?: PostMatchTacticTrace | null;
}

/** v12.82.0 the attacking focal point on the 2D pitch: his share of the side's touches and his output. */
export interface PostMatchTacticTrace {
  playerId: string;
  playerName: string;
  mode: FocalPointMode;
  /** % of the side's outfield touches that were his. */
  touchSharePct: number;
  shots: number;
  /** The side's open-play shots (his share is shots / teamShots). */
  teamShots: number;
  takeOns: number;
  passes: number;
  /** v12.84.0 a defensive core axis: what he and his line did against them (null for attacking cores) */
  defense?: PostMatchDefensiveCoreTrace | null;
}

/** v12.84.0 the defensive core axis on the 2D pitch: his regains, the line's steps, their ace. */
export interface PostMatchDefensiveCoreTrace {
  regains: number;
  /** Regains in our own third. */
  deepRegains: number;
  /** Offside-trap steps of our line / offsides drawn from them. */
  trapSteps: number;
  oppOffsides: number;
  /** Their open-play shots. */
  oppShots: number;
  aceName: string | null;
  aceShots: number;
  /** % of their outfield touches that were their ace's (an outfielder averages ~10 %). */
  aceTouchSharePct: number;
}

export type RoleAttributeKey =
  | 'sho'
  | 'pas'
  | 'cro'
  | 'dri'
  | 'aer'
  | 'def'
  | 'pac'
  | 'phy'
  | 'stamina'
  | 'iq'
  | 'gk_div'
  | 'gk_han'
  | 'gk_kic'
  | 'gk_ref'
  | 'gk_pos';

export interface PlayerRoleDefinition {
  id: PlayerRoleId;
  name: string;
  shortName: string;
  lineGroup: PlayerRoleLineGroup;
  allowedSubPositions: readonly SubPosition[];
  keyStats: readonly RoleAttributeKey[];
  prefStats: readonly RoleAttributeKey[];
  affinityPlaystyles: readonly PlaystyleId[];
  conflictPlaystyles: readonly PlaystyleId[];
  staminaMult: number;
  ipSummary: string;
  oopTradeoff: string;
}

export const PLAYER_ROLE_DEFINITIONS: Record<PlayerRoleId, PlayerRoleDefinition> = {
  // ── Midfielders ──
  regista: {
    id: 'regista',
    name: '딥라잉 조율사',
    shortName: '레지스타',
    lineGroup: 'MF',
    allowedSubPositions: ['CDM', 'CM'],
    keyStats: ['pas', 'dri'],
    prefStats: ['cro', 'def'],
    affinityPlaystyles: ['deep_playmaker', 'playmaker_10'],
    conflictPlaystyles: ['poacher', 'stopper_cb'],
    staminaMult: 0.98,
    ipSummary: '후방 전개·탈압박 템포 조율·대각선 반대전환 및 킬패스 주도',
    oopTradeoff: '강한 전방 압박에 드리블·탈압박 열세 시 위험 지역 턴오버 실점 리스크',
  },
  ball_winner_anchor: {
    id: 'ball_winner_anchor',
    name: '홀딩 앵커',
    shortName: '홀딩 앵커',
    lineGroup: 'MF',
    allowedSubPositions: ['CDM', 'CM'],
    keyStats: ['def', 'phy'],
    prefStats: ['aer', 'stamina'],
    affinityPlaystyles: ['ball_winner', 'stopper_cb'],
    conflictPlaystyles: ['playmaker_10', 'poacher'],
    staminaMult: 0.90,
    ipSummary: '포백 앞 차단·역습 저지 및 오버래핑 풀백 뒷공간 커버',
    oopTradeoff: '공격 가담 최소화(전진 패스·박스 침투 볼륨 감소)',
  },
  mezzala: {
    id: 'mezzala',
    name: '하프스페이스 침투 8번',
    shortName: '메찰라',
    lineGroup: 'MF',
    allowedSubPositions: ['CM', 'CAM', 'LM', 'RM'],
    keyStats: ['pas', 'dri', 'pac'],
    prefStats: ['sho', 'stamina'],
    affinityPlaystyles: ['box_to_box', 'playmaker_10'],
    conflictPlaystyles: ['stopper_cb', 'shot_stopper'],
    staminaMult: 1.14,
    ipSummary: '측면-중앙 하프스페이스 침투·늦은 박스 쇄도 및 삼자 연계 강화',
    oopTradeoff: '전진 성향으로 측면·중원 전환 수비 공백 및 체력 소모 ×1.14',
  },
  free_roam_10: {
    id: 'free_roam_10',
    name: '프리롤 플레이메이커',
    shortName: '프리롤 10번',
    lineGroup: 'MF',
    allowedSubPositions: ['CAM', 'CM', 'LW', 'RW'],
    keyStats: ['pas', 'dri'],
    prefStats: ['sho', 'cro'],
    affinityPlaystyles: ['playmaker_10', 'inverted_winger'],
    conflictPlaystyles: ['ball_winner', 'stopper_cb'],
    staminaMult: 1.04,
    ipSummary: '볼 사이드 포켓 자유 이동·볼 매그넷·창의적 최종 패스 집중',
    oopTradeoff: '수비 복귀·전방 압박 가담 감소로 중앙 수비 밀도 저하',
  },
  // v12.54.0
  box_to_box: {
    id: 'box_to_box',
    name: '박스 투 박스',
    shortName: '박스투박스',
    lineGroup: 'MF',
    allowedSubPositions: ['CM', 'CDM', 'CAM'],
    keyStats: ['stamina', 'pas', 'def'],
    prefStats: ['sho', 'phy'],
    affinityPlaystyles: ['box_to_box', 'ball_winner'],
    conflictPlaystyles: ['poacher', 'stopper_cb'],
    staminaMult: 1.18,
    ipSummary: '양 박스를 오가는 활동량·늦은 박스 쇄도와 전환 수비 복귀 동시 수행',
    oopTradeoff: '체력 소모 ×1.18 — 후반 활동량 저하 및 포지션 규율 이탈 리스크',
  },

  // ── Defenders ──
  overlapping_wb: {
    id: 'overlapping_wb',
    name: '오버래핑 윙백',
    shortName: '오버래핑 WB',
    lineGroup: 'DF',
    allowedSubPositions: ['LB', 'RB', 'LWB', 'RWB'],
    keyStats: ['cro', 'pac', 'stamina'],
    prefStats: ['dri', 'def'],
    affinityPlaystyles: ['attacking_wingback', 'classic_winger'],
    conflictPlaystyles: ['stopper_cb', 'poacher'],
    staminaMult: 1.20,
    ipSummary: '터치라인 깊숙한 오버래핑·얼리/바이라인 크로스 및 측면 수적 우위',
    oopTradeoff: '전환 순간 측면 뒷공간 노출 및 체력 소모 ×1.20 (커버 앵커 미배치 시 역습 취약)',
  },
  inverted_fb: {
    id: 'inverted_fb',
    name: '인버티드 풀백',
    shortName: '인버티드 FB',
    lineGroup: 'DF',
    allowedSubPositions: ['LB', 'RB', 'LWB', 'RWB'],
    keyStats: ['pas', 'def'],
    prefStats: ['dri', 'phy'],
    affinityPlaystyles: ['deep_playmaker', 'ball_playing_cb'],
    conflictPlaystyles: ['classic_winger', 'poacher'],
    staminaMult: 1.05,
    ipSummary: '공격 시 중앙 하프스페이스 가담·중원 빌드업 삼각형 및 전환 수비 안정',
    oopTradeoff: '터치라인 오버래핑 폭 축소(측면 크로스 화력 감소)',
  },
  ball_playing_cb: {
    id: 'ball_playing_cb',
    name: '볼플레잉 CB',
    shortName: '빌드업 CB',
    lineGroup: 'DF',
    allowedSubPositions: ['CB'],
    keyStats: ['pas', 'def'],
    prefStats: ['dri', 'aer'],
    affinityPlaystyles: ['ball_playing_cb', 'deep_playmaker'],
    conflictPlaystyles: ['poacher', 'classic_winger'],
    staminaMult: 0.96,
    ipSummary: '후방 전진 패스·라인 브레이킹 전개 및 상대 압박 회피력 강화',
    oopTradeoff: '고압박 상대 시 후방 볼 소유·패스 미스 치명적 실점 리스크',
  },
  covering_stopper: {
    id: 'covering_stopper',
    name: '커버링 스토퍼',
    shortName: '커버링 CB',
    lineGroup: 'DF',
    allowedSubPositions: ['CB'],
    keyStats: ['def', 'aer', 'pac'],
    prefStats: ['stamina', 'pas'],
    affinityPlaystyles: ['stopper_cb', 'ball_winner'],
    conflictPlaystyles: ['playmaker_10', 'inverted_winger'],
    staminaMult: 0.90,
    ipSummary: '수비 뒷공간 커버·공중볼 장악 및 오버래핑 풀백 배후 보호',
    oopTradeoff: '후방 빌드업 전진 패스 기여 축소 및 볼 순환 둔화',
  },
  // v12.54.0
  tuck_in_fb: {
    id: 'tuck_in_fb',
    name: '턱인 풀백',
    shortName: '턱인 FB',
    lineGroup: 'DF',
    allowedSubPositions: ['LB', 'RB', 'LWB', 'RWB'],
    keyStats: ['def', 'pac'],
    prefStats: ['phy', 'pas'],
    affinityPlaystyles: ['stopper_cb', 'ball_playing_cb'],
    conflictPlaystyles: ['attacking_wingback', 'classic_winger'],
    staminaMult: 0.96,
    ipSummary: '빌드업 시 센터백 옆으로 좁혀 3백 형성·반대 측면 윙백 전진 뒷공간 커버',
    oopTradeoff: '측면 공격 가담·크로스 공급 거의 없음(측면 폭은 윙어 몫)',
  },

  // ── Forwards ──
  touchline_winger: {
    id: 'touchline_winger',
    name: '터치라인 윙어',
    shortName: '터치라인 윙',
    lineGroup: 'FW',
    allowedSubPositions: ['LW', 'RW', 'LM', 'RM'],
    keyStats: ['cro', 'dri', 'pac'],
    prefStats: ['pas', 'stamina'],
    affinityPlaystyles: ['classic_winger', 'attacking_wingback'],
    conflictPlaystyles: ['poacher', 'stopper_cb'],
    staminaMult: 1.12,
    ipSummary: '측면 끝까지 벌린 1v1 돌파·바이라인 크로스 및 컷백 공급 극대화',
    oopTradeoff: '직접 슈팅 각도 축소 및 중앙 연계 가담 감소(체력 소모 ×1.12)',
  },
  inside_forward: {
    id: 'inside_forward',
    name: '인사이드 포워드',
    shortName: '인사이드 FW',
    lineGroup: 'FW',
    allowedSubPositions: ['LW', 'RW', 'LM', 'RM', 'CAM'],
    keyStats: ['sho', 'dri'],
    prefStats: ['pac', 'pas'],
    affinityPlaystyles: ['inverted_winger', 'line_breaker'],
    conflictPlaystyles: ['classic_winger', 'ball_winner'],
    staminaMult: 1.08,
    ipSummary: '하프스페이스 대각선 컷인 슈팅·감아차기 및 바깥 오버래핑 공간 개방',
    oopTradeoff: '측면 수비 복귀 감소 및 밀집 박스 상대 시 슈팅 각도 봉쇄 리스크',
  },
  target_man: {
    id: 'target_man',
    name: '타겟맨',
    shortName: '타겟맨',
    lineGroup: 'FW',
    allowedSubPositions: ['ST'],
    keyStats: ['aer', 'phy', 'sho'],
    prefStats: ['pas', 'dri'],
    affinityPlaystyles: ['complete_forward', 'poacher'],
    conflictPlaystyles: ['classic_winger', 'deep_playmaker'],
    staminaMult: 0.97,
    ipSummary: '등지고 버티는 볼 홀딩·2선 리턴패스 벽 연계 및 문전 공중볼 헤더 집중',
    oopTradeoff: '전방 뒷공간 스프린트 역습 속도 둔화(강력한 공중볼 CB 상대 시 고립 리스크)',
  },
  line_breaker_st: {
    id: 'line_breaker_st',
    name: '배후 침투 스트라이커',
    shortName: '라인 브레이커',
    lineGroup: 'FW',
    allowedSubPositions: ['ST', 'LW', 'RW'],
    keyStats: ['pac', 'sho'],
    prefStats: ['dri', 'stamina'],
    affinityPlaystyles: ['line_breaker', 'poacher'],
    conflictPlaystyles: ['deep_playmaker', 'stopper_cb'],
    staminaMult: 1.12,
    ipSummary: '수비 최종 라인 뒷공간 직선 침투·스루패스 1대1 및 고속 역습 마무리',
    oopTradeoff: '후방 연계 참여 감소 및 로우블록 밀집 수비 상대 시 공간 부족(체력 ×1.12)',
  },
  // v12.54.0
  false_nine: {
    id: 'false_nine',
    name: '폴스 나인',
    shortName: '폴스 9',
    lineGroup: 'FW',
    allowedSubPositions: ['ST', 'CAM'],
    keyStats: ['pas', 'dri'],
    prefStats: ['sho', 'iq'],
    affinityPlaystyles: ['playmaker_10', 'complete_forward'],
    conflictPlaystyles: ['poacher', 'stopper_cb'],
    staminaMult: 1.04,
    ipSummary: '최전방에서 2선으로 내려와 센터백을 끌어내고 라인 사이 연계·침투 공간 개방',
    oopTradeoff: '박스 안 상주 감소로 크로스 타깃·문전 마무리 볼륨 축소',
  },
  shadow_striker: {
    id: 'shadow_striker',
    name: '섀도 스트라이커',
    shortName: '섀도 ST',
    lineGroup: 'FW',
    allowedSubPositions: ['CAM', 'ST', 'CM'],
    keyStats: ['sho', 'pac'],
    prefStats: ['dri', 'iq'],
    affinityPlaystyles: ['poacher', 'line_breaker'],
    conflictPlaystyles: ['deep_playmaker', 'ball_winner'],
    staminaMult: 1.08,
    ipSummary: '최전방 공격수 뒤에서 늦게 박스로 파고들어 세컨볼·컷백 마무리',
    oopTradeoff: '전방 압박·수비 복귀 가담 감소 및 연계 패스 볼륨 축소(체력 ×1.08)',
  },

  // ── Goalkeepers (v12.41.0) ──
  sweeper_keeper: {
    id: 'sweeper_keeper',
    name: '스위퍼 키퍼',
    shortName: '스위퍼 키퍼',
    lineGroup: 'GK',
    allowedSubPositions: ['GK'],
    keyStats: ['gk_kic', 'gk_pos', 'iq'],
    prefStats: ['gk_ref', 'phy'],
    affinityPlaystyles: ['sweeper_keeper'],
    conflictPlaystyles: ['shot_stopper'],
    staminaMult: 1.04,
    ipSummary: '높은 위치에서 뒷공간 스루패스 선제 차단·후방 빌드업 숫자 우위 및 롱킥 전환',
    oopTradeoff: '골문을 비우는 전진으로 중거리 로빙슛·1대1 각도 노출 리스크(체력 ×1.04)',
  },
  line_shot_stopper: {
    id: 'line_shot_stopper',
    name: '라인 샷스토퍼',
    shortName: '샷스토퍼',
    lineGroup: 'GK',
    allowedSubPositions: ['GK'],
    keyStats: ['gk_ref', 'gk_div', 'gk_han'],
    prefStats: ['gk_pos', 'iq'],
    affinityPlaystyles: ['shot_stopper'],
    conflictPlaystyles: ['sweeper_keeper'],
    staminaMult: 0.94,
    ipSummary: '골라인 근처 반사 선방·박스 안 슈팅 각도 차단 및 세컨볼 안정 처리',
    oopTradeoff: '하이라인 뒷공간 커버·후방 빌드업 가담 축소(로우블록과 궁합)',
  },
};

export function createDefaultPlayerTacticsConfig(): PlayerTacticsConfig {
  return {
    individualRoles: [],
    focalPoint: null,
    setPieceTakers: {
      penaltyPlayerId: null,
      directFkPlayerId: null,
      cornerFkPlayerId: null,
    },
    substitutionPolicy: {
      frequency: 'balanced',
      priority: 'stamina',
      protectedPlayerIds: [],
    },
  };
}

export function isValidPlayerRoleId(val: unknown): val is PlayerRoleId {
  return (
    typeof val === 'string' &&
    (PLAYER_ROLE_IDS as readonly string[]).includes(val)
  );
}

export function isValidFocalPointMode(val: unknown): val is FocalPointMode {
  return (
    typeof val === 'string' &&
    (FOCAL_POINT_MODES as readonly string[]).includes(val)
  );
}

export function isValidSubFrequency(val: unknown): val is SubstitutionFrequency {
  return (
    typeof val === 'string' &&
    (SUBSTITUTION_FREQUENCIES as readonly string[]).includes(val)
  );
}

export function isValidSubPriority(val: unknown): val is SubstitutionPriority {
  return (
    typeof val === 'string' &&
    (SUBSTITUTION_PRIORITIES as readonly string[]).includes(val)
  );
}

/**
 * Returns true if any individual role or offensive focal point is configured.
 * Used as a zero-overhead guard so untouched/legacy saves produce 100% identical results.
 */
export function hasActiveOnPitchTactics(
  config: PlayerTacticsConfig | null | undefined,
): boolean {
  if (!config) return false;
  return config.individualRoles.length > 0 || config.focalPoint !== null;
}

/**
 * Returns true if any part of PlayerTacticsConfig differs from legacy neutral defaults.
 */
export function isPlayerTacticsCustomized(
  config: PlayerTacticsConfig | null | undefined,
): boolean {
  if (!config) return false;
  if (config.individualRoles.length > 0) return true;
  if (config.focalPoint !== null) return true;
  if (
    config.setPieceTakers.penaltyPlayerId ||
    config.setPieceTakers.directFkPlayerId ||
    config.setPieceTakers.cornerFkPlayerId
  ) {
    return true;
  }
  const sp = config.substitutionPolicy;
  return (
    sp.frequency !== 'balanced' ||
    sp.priority !== 'stamina' ||
    sp.protectedPlayerIds.length > 0
  );
}

/**
 * Defensively cleans up PlayerTacticsConfig whenever players are sold, released,
 * or moved between starters and bench so stale IDs or GK assignments can never break engines.
 *
 * - `focalPoint`, `setPieceTakers`, and `protectedPlayerIds` only keep active non-GK starters
 *   (v12.84.0: a starting GK may hold the `line_marshal` core axis)
 *   (pass `includeBench: true` during temporary mid-match live-sub swaps so pre-match tactics
 *   aren't wiped while a player is temporarily subbed off).
 * - v12.41.0: `individualRoles` also accepts the starting GK, but only with a GK role
 *   (`sweeper_keeper` · `line_shot_stopper`); outfield players keep outfield roles only.
 */
export function sanitizePlayerTactics(
  config: PlayerTacticsConfig | null | undefined,
  starters: readonly (Player | null)[],
  bench: readonly (Player | null)[],
  options?: { includeBench?: boolean },
): PlayerTacticsConfig {
  const defaults = createDefaultPlayerTacticsConfig();
  if (!config) return defaults;

  const includeBench = Boolean(options?.includeBench);
  const eligibleOutfieldIds = new Set<string>();
  const eligibleKeeperIds = new Set<string>();
  for (const p of starters) {
    if (!p) continue;
    if (p.position === 'GK') eligibleKeeperIds.add(p.id);
    else eligibleOutfieldIds.add(p.id);
  }
  if (includeBench) {
    for (const p of bench) {
      if (!p) continue;
      if (p.position === 'GK') eligibleKeeperIds.add(p.id);
      else eligibleOutfieldIds.add(p.id);
    }
  }

  const seenRolePlayers = new Set<string>();
  const individualRoles: PlayerIndividualRoleAssignment[] = [];
  if (Array.isArray(config.individualRoles)) {
    for (const entry of config.individualRoles) {
      if (individualRoles.length >= MAX_INDIVIDUAL_ROLES) break;
      if (
        !entry ||
        typeof entry.playerId !== 'string' ||
        !isValidPlayerRoleId(entry.roleId)
      ) {
        continue;
      }
      const keeperRole = isGoalkeeperRoleId(entry.roleId);
      const eligible = keeperRole
        ? eligibleKeeperIds.has(entry.playerId)
        : eligibleOutfieldIds.has(entry.playerId);
      if (!eligible) continue;
      if (seenRolePlayers.has(entry.playerId)) continue;
      seenRolePlayers.add(entry.playerId);
      individualRoles.push({
        playerId: entry.playerId,
        roleId: entry.roleId,
      });
    }
  }

  let focalPoint: PlayerFocalPointConfig | null = null;
  if (
    config.focalPoint &&
    typeof config.focalPoint.playerId === 'string' &&
    isValidFocalPointMode(config.focalPoint.mode) &&
    (eligibleOutfieldIds.has(config.focalPoint.playerId) ||
      (isKeeperFocalMode(config.focalPoint.mode) &&
        eligibleKeeperIds.has(config.focalPoint.playerId)))
  ) {
    focalPoint = {
      playerId: config.focalPoint.playerId,
      mode: config.focalPoint.mode,
    };
  }

  const rawSp = config.setPieceTakers;
  const setPieceTakers: SetPieceTakersConfig = {
    penaltyPlayerId:
      rawSp?.penaltyPlayerId && eligibleOutfieldIds.has(rawSp.penaltyPlayerId)
        ? rawSp.penaltyPlayerId
        : null,
    directFkPlayerId:
      rawSp?.directFkPlayerId && eligibleOutfieldIds.has(rawSp.directFkPlayerId)
        ? rawSp.directFkPlayerId
        : null,
    cornerFkPlayerId:
      rawSp?.cornerFkPlayerId && eligibleOutfieldIds.has(rawSp.cornerFkPlayerId)
        ? rawSp.cornerFkPlayerId
        : null,
  };

  const rawSub = config.substitutionPolicy;
  const seenProtected = new Set<string>();
  const protectedPlayerIds: string[] = [];
  if (Array.isArray(rawSub?.protectedPlayerIds)) {
    for (const id of rawSub.protectedPlayerIds) {
      if (protectedPlayerIds.length >= MAX_PROTECTED_PLAYERS) break;
      if (typeof id !== 'string') continue;
      if (!eligibleOutfieldIds.has(id)) continue;
      if (seenProtected.has(id)) continue;
      seenProtected.add(id);
      protectedPlayerIds.push(id);
    }
  }

  const substitutionPolicy: SubstitutionPolicy = {
    frequency: isValidSubFrequency(rawSub?.frequency)
      ? rawSub.frequency
      : 'balanced',
    priority: isValidSubPriority(rawSub?.priority)
      ? rawSub.priority
      : 'stamina',
    protectedPlayerIds,
  };

  return {
    individualRoles,
    focalPoint,
    setPieceTakers,
    substitutionPolicy,
  };
}

// ── v12.60.0 team style (세부 전술) ───────────────────────────────────────────────────────────
/**
 * Five style axes that shape how the team plays on top of its tactic. Each is a level from
 * `TEAM_STYLE_MIN_LEVEL` (-2) to `TEAM_STYLE_MAX_LEVEL` (+2):
 * - `passing`: -2 short combinations ... +2 direct, vertical balls
 * - `width`: -2 narrow, through the middle ... +2 wide, on the touchline
 * - `tempo`: -2 patient, slow circulation ... +2 quick release
 * - `block`: -2 deep block ... +2 high line and press
 * - `freedom`: -2 disciplined shape ... +2 free roaming, improvisation
 * There is no rating bonus anywhere: a level changes what the side values, where it stands and how
 * hard it runs, and the outcome comes from the players doing it.
 */
export const TEAM_STYLE_AXES = ['passing', 'width', 'tempo', 'block', 'freedom'] as const;

/**
 * v12.78 three detail orders under the five shape axes, each -1 / 0 / +1
 * (`TEAM_STYLE_DETAIL_MIN_LEVEL`..`TEAM_STYLE_DETAIL_MAX_LEVEL`):
 * - `transition`: -1 regroup at once when the ball is lost ... +1 counter-press it straight back
 * - `finishing`: -1 work it into the box ... +1 shoot early from range
 * - `setPiece`: -1 short corner routines ... +1 deliver into a crowded box
 * Stored and synced exactly like the shape axes (offsets from the tactic's natural level).
 */
export const TEAM_STYLE_DETAIL_AXES = ['transition', 'finishing', 'setPiece'] as const;

export const TEAM_STYLE_ALL_AXES = [...TEAM_STYLE_AXES, ...TEAM_STYLE_DETAIL_AXES] as const;

export type TeamStyleShapeAxisId = (typeof TEAM_STYLE_AXES)[number];
export type TeamStyleDetailAxisId = (typeof TEAM_STYLE_DETAIL_AXES)[number];
export type TeamStyleAxisId = TeamStyleShapeAxisId | TeamStyleDetailAxisId;

export const TEAM_STYLE_MIN_LEVEL = -2;
export const TEAM_STYLE_MAX_LEVEL = 2;
export const TEAM_STYLE_DETAIL_MIN_LEVEL = -1;
export const TEAM_STYLE_DETAIL_MAX_LEVEL = 1;

/** Absolute levels on every axis (shape -2..+2, detail -1..+1). */
export type TeamStyleLevels = Record<TeamStyleAxisId, number>;

/**
 * Adjustments on top of the tactic's natural preset (missing axis = 0). Stored as offsets, so a
 * half-time or one-match tactic switch keeps the team's own accent while the tactic still speaks.
 */
export type TeamStyleTweaks = Partial<Record<TeamStyleAxisId, number>>;
