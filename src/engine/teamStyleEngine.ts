/**
 * v12.60.0 팀 컬러(세부 전술) 엔진.
 *
 * 5대 팀 전술마다 "그 전술다운" 기본 단계가 있고, 유저가 만진 만큼만(기본값과의 차이) 경기 양상이 바뀐다.
 * 기본값 그대로면 차이가 0이라 옛 세이브 · 기존 밸런스가 그대로 재현된다.
 *
 * 능력치(OVR) 보너스는 주지 않는다. 독트린 수치(공간 · 패스 길이 · 템포 · 라인 · 자유도)와
 * 결과 엔진의 xG · 점유율 · 체력 소모 트레이드오프로만 작동하고, 유불리는 선수 능력치
 * (수비 속도 · 체력 · 패스 · 판단 · 드리블)에서 연속 곡선으로 자연스럽게 생긴다.
 */
import { FORMATIONS } from '../data/formations';
import { getPlayerAttributes, resolveAttrPac } from './attributeEngine';
import type { FormationId, ManagerTraitId } from '../types/game';
import type { TacticId } from '../types/league';
import type { Player, SubPosition } from '../types/player';
import {
  TEAM_STYLE_AXES,
  TEAM_STYLE_LEVEL_MAX,
  TEAM_STYLE_LEVEL_MIN,
  type TeamStyleAxis,
  type TeamStyleLevels,
  type TeamStyleMap,
} from '../types/tactics';

const TACTIC_IDS: readonly TacticId[] = ['possession', 'gegenpressing', 'counter', 'wingplay', 'balanced'];

/** 5대 전술의 기본 팀 컬러 (각 전술 독트린이 이미 담고 있는 성격을 단계로 옮긴 값) */
export const TEAM_STYLE_PRESETS: Readonly<Record<TacticId, Readonly<TeamStyleLevels>>> = {
  possession: { passing: -2, width: 0, tempo: -1, block: 1, freedom: 0 },
  gegenpressing: { passing: 1, width: -1, tempo: 2, block: 2, freedom: 0 },
  counter: { passing: 2, width: -1, tempo: 1, block: -2, freedom: -1 },
  wingplay: { passing: 1, width: 2, tempo: 0, block: 0, freedom: 0 },
  balanced: { passing: 0, width: 0, tempo: 0, block: 0, freedom: 0 },
};

function clampLevel(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(TEAM_STYLE_LEVEL_MIN, Math.min(TEAM_STYLE_LEVEL_MAX, Math.round(v)));
}

export function getTeamStylePreset(tactic: TacticId): TeamStyleLevels {
  return { ...(TEAM_STYLE_PRESETS[tactic] ?? TEAM_STYLE_PRESETS.balanced) };
}

/** 손상 · 누락 값은 그 축의 전술 기본값으로 메운다. */
export function sanitizeTeamStyleLevels(raw: unknown, tactic: TacticId): TeamStyleLevels {
  const preset = getTeamStylePreset(tactic);
  if (!raw || typeof raw !== 'object') return preset;
  const src = raw as Partial<Record<TeamStyleAxis, unknown>>;
  const out = { ...preset };
  for (const axis of TEAM_STYLE_AXES) {
    const v = clampLevel(src[axis]);
    if (v !== null) out[axis] = v;
  }
  return out;
}

/** 저장된 팀 컬러 맵 정리: 알 수 없는 전술 키는 버리고, 기본값과 같은 항목도 지워 둔다. */
export function sanitizeTeamStyleMap(raw: unknown): TeamStyleMap {
  const out: TeamStyleMap = {};
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const tactic of TACTIC_IDS) {
    if (!(tactic in src)) continue;
    const levels = sanitizeTeamStyleLevels(src[tactic], tactic);
    if (!isTeamStyleAtPreset(tactic, levels)) out[tactic] = levels;
  }
  return out;
}

/** 지금 전술에 쓰일 팀 컬러 (저장값이 없으면 전술 기본값) */
export function resolveTeamStyleLevels(
  tactic: TacticId,
  map: TeamStyleMap | null | undefined,
): TeamStyleLevels {
  const stored = map?.[tactic];
  return stored ? sanitizeTeamStyleLevels(stored, tactic) : getTeamStylePreset(tactic);
}

/** 전술 기본값과의 차이(단계). 기본값 그대로면 전부 0 → 경기 엔진 효과 0. */
export function resolveTeamStyleShift(tactic: TacticId, levels: TeamStyleLevels): TeamStyleLevels {
  const preset = TEAM_STYLE_PRESETS[tactic] ?? TEAM_STYLE_PRESETS.balanced;
  return {
    passing: levels.passing - preset.passing,
    width: levels.width - preset.width,
    tempo: levels.tempo - preset.tempo,
    block: levels.block - preset.block,
    freedom: levels.freedom - preset.freedom,
  };
}

export function isTeamStyleAtPreset(tactic: TacticId, levels: TeamStyleLevels): boolean {
  const shift = resolveTeamStyleShift(tactic, levels);
  return TEAM_STYLE_AXES.every((a) => shift[a] === 0);
}

/** 한 축만 바꾼 새 맵 (기본값으로 돌아오면 그 전술 항목을 지운다) */
export function withTeamStyleAxis(
  map: TeamStyleMap | null | undefined,
  tactic: TacticId,
  axis: TeamStyleAxis,
  level: number,
): TeamStyleMap {
  const cur = resolveTeamStyleLevels(tactic, map);
  const next = { ...cur, [axis]: clampLevel(level) ?? cur[axis] };
  const out: TeamStyleMap = { ...map };
  if (isTeamStyleAtPreset(tactic, next)) delete out[tactic];
  else out[tactic] = next;
  return out;
}

export { TACTIC_IDS as TEAM_STYLE_TACTIC_IDS };

// ── 체력 배분 ────────────────────────────────────────────────────────────────────────────────
const WIDE_SUB_POSITIONS: ReadonlySet<SubPosition> = new Set(['LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'LW', 'RW']);

/**
 * 팀 컬러가 바꾸는 체력 소모 배수(전술 기본값이면 1.0). 빠른 템포 · 높은 블록(압박)은 더 뛰고,
 * 넓은 폭은 측면 선수가 더 뛴다. 느린 템포 · 내려앉기는 아낀다. 연속 1차식이라 문턱이 없다.
 */
export function resolveTeamStyleStaminaMult(shift: TeamStyleLevels, subPosition: SubPosition): number {
  if (subPosition === 'GK') return 1;
  const wide = WIDE_SUB_POSITIONS.has(subPosition);
  const m =
    1 +
    0.04 * shift.tempo +
    0.05 * shift.block +
    (wide ? 0.035 : 0.008) * shift.width +
    0.015 * shift.freedom;
  return Math.max(0.8, Math.min(1.32, m));
}

/** 선발 11명의 팀 컬러 체력 배수 맵 (전술 기본값이면 빈 맵) */
export function buildTeamStyleStaminaMultMap(params: {
  starters: readonly (Player | null)[];
  formation: FormationId;
  tactic: TacticId;
  levels: TeamStyleLevels | null | undefined;
}): Record<string, number> {
  const out: Record<string, number> = {};
  if (!params.levels) return out;
  const shift = resolveTeamStyleShift(params.tactic, params.levels);
  if (TEAM_STYLE_AXES.every((a) => shift[a] === 0)) return out;
  const slots = (FORMATIONS[params.formation] ?? FORMATIONS['4-3-3']).slots;
  params.starters.forEach((p, idx) => {
    if (!p) return;
    const sub = slots[idx]?.subPosition ?? p.mainPositions?.[0] ?? 'CM';
    out[p.id] = resolveTeamStyleStaminaMult(shift, sub);
  });
  return out;
}

/** 역할 체력 배수 맵과 팀 컬러 체력 배수 맵을 곱해 합친다 (둘 다 없으면 undefined) */
export function mergeStaminaMultMaps(
  a: Record<string, number> | undefined,
  b: Record<string, number> | undefined,
): Record<string, number> | undefined {
  const aEmpty = !a || Object.keys(a).length === 0;
  const bEmpty = !b || Object.keys(b).length === 0;
  if (aEmpty && bEmpty) return a;
  if (bEmpty) return a;
  if (aEmpty) return b;
  const out: Record<string, number> = { ...a };
  for (const [id, m] of Object.entries(b)) out[id] = (out[id] ?? 1) * m;
  return out;
}

// ── 2D 독트린 변화량 ──────────────────────────────────────────────────────────────────────────
/** 팀 컬러가 2D 독트린에 더하는 양 (전술 기본값이면 전부 0) */
export interface TeamStyleDoctrineDelta {
  passLengthBias: number;
  buildUpPatience: number;
  thirdManFreq: number;
  gkBuildupSupport: number;
  attackWidthScale: number;
  flankBias: number;
  centralBias: number;
  defensiveCompactness: number;
  tempo: number;
  counterSprintUrgency: number;
  defensiveLineOffset: number;
  pressTriggerRadius: number;
  positionSwitching: number;
  lineDiscipline: number;
  starFocus: number;
}

/**
 * 단계 하나당 변화량. 기본 5대 전술 사이의 실제 독트린 간격에 맞춰 잡았다
 * (예: 점유율 -2 → 역습 +2 패스 길이 차이 ≈ 1.4 ↔ 4단계 × 0.3).
 */
export function resolveTeamStyleDoctrineDelta(shift: TeamStyleLevels): TeamStyleDoctrineDelta {
  const { passing: p, width: w, tempo: t, block: b, freedom: f } = shift;
  return {
    passLengthBias: 0.3 * p,
    buildUpPatience: -0.09 * p - 0.07 * t,
    thirdManFreq: -0.05 * p + 0.03 * f,
    gkBuildupSupport: -0.08 * p,
    attackWidthScale: 0.045 * w,
    flankBias: 0.09 * w,
    centralBias: -0.07 * w,
    defensiveCompactness: 0.012 * w + 0.015 * b,
    tempo: 0.07 * t,
    counterSprintUrgency: 0.06 * t - 0.03 * b,
    defensiveLineOffset: 0.032 * b,
    pressTriggerRadius: 0.03 * b,
    positionSwitching: 0.11 * f,
    lineDiscipline: -0.07 * f,
    starFocus: 0.06 * f,
  };
}

// ── 스쿼드 읽기 (자연 리스크의 근거) ─────────────────────────────────────────────────────────
export interface TeamStyleSquadRead {
  /** 수비수 평균 속도 */
  backPace: number;
  /** 공격수(없으면 가장 빠른 3명) 평균 속도 */
  frontPace: number;
  /** 수비 · 미드필더 빌드업 기술(패스 · 판단 · 드리블) */
  buildTech: number;
  /** 공격 2선 창의성 상위 5명(드리블 · 판단 · 패스) */
  creativity: number;
  /** 측면 킥 상위 3명 */
  crossing: number;
  /** 박스 안 공중볼(공격수 상위 2명) */
  boxAerial: number;
  /** 수비수 공중볼 */
  defAerial: number;
  /** 수비 읽기(수비 · 판단, 수비수 · 미드필더) */
  defRead: number;
  /** 판단(IQ) 평균 */
  iq: number;
  /** 필드 선수 평균 체력 */
  stamina: number;
}

function mean(xs: readonly number[], fallback: number): number {
  return xs.length > 0 ? xs.reduce((s, x) => s + x, 0) / xs.length : fallback;
}

function topMean(xs: readonly number[], n: number, fallback: number): number {
  return mean([...xs].sort((a, b) => b - a).slice(0, n), fallback);
}

export function readTeamStyleSquad(roster: readonly (Player | null | undefined)[]): TeamStyleSquadRead {
  const field = roster.filter((p): p is Player => Boolean(p) && p!.position !== 'GK').slice(0, 10);
  const attrs = field.map((p) => ({ p, a: getPlayerAttributes(p) }));
  const df = attrs.filter((x) => x.p.position === 'DF');
  const mf = attrs.filter((x) => x.p.position === 'MF');
  const fw = attrs.filter((x) => x.p.position === 'FW');
  const pacOf = (x: { a: ReturnType<typeof getPlayerAttributes> }) => resolveAttrPac(x.a);
  return {
    backPace: mean(df.map(pacOf), 74),
    frontPace: fw.length > 0 ? mean(fw.map(pacOf), 80) : topMean(attrs.map(pacOf), 3, 80),
    buildTech: mean([...df, ...mf].map((x) => x.a.pas * 0.55 + x.a.iq * 0.3 + x.a.dri * 0.15), 74),
    creativity: topMean(
      [...mf, ...fw].map((x) => x.a.dri * 0.55 + x.a.iq * 0.25 + x.a.pas * 0.2),
      5,
      76,
    ),
    crossing: topMean(attrs.map((x) => x.a.cro), 3, 74),
    boxAerial: topMean((fw.length > 0 ? fw : mf).map((x) => x.a.aer), 2, 72),
    defAerial: mean(df.map((x) => x.a.aer), 76),
    defRead: mean([...df, ...mf].map((x) => x.a.def * 0.6 + x.a.iq * 0.4), 74),
    iq: mean(attrs.map((x) => x.a.iq), 76),
    stamina: mean(
      field.map((p) => (typeof p.stamina === 'number' && Number.isFinite(p.stamina) ? p.stamina : 80)),
      80,
    ),
  };
}

// ── 결과 엔진 영향 (트레이드오프만) ──────────────────────────────────────────────────────────
export interface TeamStyleMatchImpact {
  /** 내 xG 증감(경기 전체 단위) */
  xgBonus: number;
  /** 상대 xG 증감 — 양수면 상대 xG를 줄임(엔진의 oppXgPenalty와 같은 부호) */
  oppXgPenalty: number;
  /** 점유율 기울기(엔진 possessionBonus와 같은 단위) */
  possessionBonus: number;
}

const ZERO_IMPACT: TeamStyleMatchImpact = { xgBonus: 0, oppXgPenalty: 0, possessionBonus: 0 };

/** 부드러운 -1..1 (능력치 차이 → 유불리, 문턱 없음) */
function soft(x: number, span: number): number {
  return Math.tanh(x / span);
}

/**
 * 팀 컬러의 결과 엔진 영향. 모든 항이 "전술 기본값과의 차이 × 능력치 차이" 꼴이라
 * 기본값이면 0이고, 평균적인 맞대결에선 득실이 거의 상쇄된다. 이득은 스쿼드 · 상대에 따라 달라진다.
 *
 * - 패스 직선: 점유율 ↓, 상대가 높게 압박할수록 압박을 넘겨 이득, 내려앉은 상대에겐 손해.
 *   짧게: 점유율 ↑, 상대가 높게 압박하면 빌드업 기술이 모자란 팀은 위험 지역 턴오버.
 * - 폭 넓게: 크로스 · 박스 공중볼이 상대 수비보다 좋을 때만 이득. 좁게: 창의성이 상대 수비 읽기보다 좋을 때 이득.
 * - 템포 빠르게: 양 팀 모두 찬스 ↑(열린 경기), 판단이 상대보다 못하면 실수가 더 남.
 * - 블록 올리기: 높은 탈취로 찬스 ↑, 수비 속도가 상대 공격 속도보다 느리면 뒷공간 실점 ↑.
 *   내려앉기: 실점 ↓ · 내 찬스 ↓, 공격 속도가 빠르면 역습으로 일부 회복.
 * - 자유: 창의성이 상대 수비 읽기보다 좋으면 돌파 이득, 아니면 턴오버. 휴식 수비 틈은 조금 커짐.
 * - 체력: 결과 엔진에서 체력을 따로 계산하지 않는 팀(`staminaModeled = false`)만 후반 방전 누수를 더함.
 */
export function evaluateTeamStyleMatchImpact(params: {
  tactic: TacticId;
  levels: TeamStyleLevels | null | undefined;
  oppLevels: TeamStyleLevels | null | undefined;
  my: TeamStyleSquadRead;
  opp: TeamStyleSquadRead;
  /** 유저 팀처럼 체력 → OVR 감점이 따로 계산되는 팀이면 true */
  staminaModeled: boolean;
  /** 이번 계산이 후반(또는 전체 경기 빠른 계산)인지 — 방전 누수 비중 */
  fatigueWeight: number;
}): TeamStyleMatchImpact {
  if (!params.levels) return ZERO_IMPACT;
  const s = resolveTeamStyleShift(params.tactic, params.levels);
  if (TEAM_STYLE_AXES.every((a) => s[a] === 0)) return ZERO_IMPACT;
  const { my, opp } = params;
  const oppPress = clamp01Signed((params.oppLevels?.block ?? 0) / 2);

  let xg = 0;
  let oppXg = 0; // 상대 xG 증가량(+면 상대가 더 넣음)
  let poss = 0;

  // 패스
  const direct = Math.max(0, s.passing);
  const short = Math.max(0, -s.passing);
  poss += -1.4 * s.passing;
  xg += direct * (0.03 * oppPress + 0.02 * soft(my.frontPace - opp.backPace + (my.boxAerial - opp.defAerial) * 0.5, 8));
  oppXg += direct * 0.012;
  const techEdge = soft(my.buildTech - (opp.frontPace * 0.5 + opp.defRead * 0.5), 6);
  xg += short * 0.022 * techEdge;
  oppXg += short * (0.04 * Math.max(0, oppPress) * (1 - techEdge) * 0.5 - 0.008);

  // 폭
  const wide = Math.max(0, s.width);
  const narrow = Math.max(0, -s.width);
  xg += wide * 0.04 * soft(my.crossing - 74 + (my.boxAerial - opp.defAerial), 8);
  xg += narrow * 0.04 * soft(my.creativity - opp.defRead, 6);
  oppXg += wide * 0.01 - narrow * 0.006;

  // 템포
  xg += s.tempo * 0.035 * (1 + 0.4 * soft(my.iq - opp.iq, 6));
  oppXg += s.tempo * 0.032 * (1 - 0.4 * soft(my.iq - opp.iq, 6));
  poss += -1.0 * s.tempo;

  // 블록
  const high = Math.max(0, s.block);
  const low = Math.max(0, -s.block);
  xg += high * 0.045;
  oppXg += high * 0.05 * (1 - soft(my.backPace - opp.frontPace, 6));
  xg += low * (-0.03 + 0.02 * soft(my.frontPace - opp.backPace, 6));
  oppXg -= low * 0.035;
  poss += 0.9 * s.block;

  // 자유
  const free = Math.max(0, s.freedom);
  const disciplined = Math.max(0, -s.freedom);
  xg += free * 0.045 * soft(my.creativity - opp.defRead, 6);
  oppXg += free * 0.015 - disciplined * 0.015;
  xg -= disciplined * 0.02 * (0.5 + 0.5 * soft(my.creativity - opp.defRead, 6));

  // 체력 (결과 엔진이 체력을 따로 세지 않는 팀만)
  if (!params.staminaModeled && params.fatigueWeight > 0) {
    const drain = 0.04 * s.tempo + 0.05 * s.block + 0.015 * s.width + 0.015 * s.freedom;
    if (drain > 0) {
      const fragile = 1 - soft(my.stamina - 78, 6);
      oppXg += drain * 0.5 * fragile * params.fatigueWeight;
    }
  }

  return {
    xgBonus: round2(xg),
    oppXgPenalty: round2(-oppXg),
    possessionBonus: round2(poss),
  };
}

function clamp01Signed(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// ── 상대 감독의 팀 컬러 ──────────────────────────────────────────────────────────────────────
/** 감독 특성이 기울이는 방향 (전술 기본값 위에 더하는 단계) */
const TRAIT_STYLE_LEAN: Partial<Record<ManagerTraitId, Partial<TeamStyleLevels>>> = {
  tiki_taka: { passing: -1, tempo: -1 },
  gegenpress_guru: { block: 1, tempo: 1 },
  catenaccio: { block: -1, freedom: -1 },
  wing_bomber: { width: 1 },
  set_piece_master: { width: 1 },
  underdog_killer: { block: -1, passing: 1 },
  total_football: { freedom: 1 },
  galactico_manager: { freedom: 1 },
  direct_football: { passing: 1, tempo: 1 },
  defensive_architect: { block: -1, freedom: -1 },
  midfield_maestro: { width: -1, passing: -1 },
  super_sub: { tempo: 1 },
};

function hash01(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * 상대 구단 팀 컬러 = 전술 기본값 + 감독 특성 기울기 + 구단 고유 개성(구단 id로 정해지는 한 축 ±1).
 * 그 위에서 감독 수준(OVR)이 높을수록 스쿼드에 무리한 단계를 한 칸 거둬들인다
 * (느린 수비진의 하이라인, 투박한 2선의 자유, 낮은 체력의 빠른 템포, 공중볼 없는 크로스 축구).
 * 모두 결정적(해시)이라 1x / 2x / 4x · 2D · 결과 엔진이 같은 값을 본다.
 */
export function resolveAiTeamStyle(params: {
  clubId: string;
  tactic: TacticId;
  managerTraitId: ManagerTraitId | null | undefined;
  managerOvr: number;
  roster?: readonly (Player | null | undefined)[] | null;
}): TeamStyleLevels {
  const out = getTeamStylePreset(params.tactic);
  const lean = params.managerTraitId ? TRAIT_STYLE_LEAN[params.managerTraitId] : undefined;
  if (lean) {
    for (const axis of TEAM_STYLE_AXES) out[axis] += lean[axis] ?? 0;
  }
  const pick = hash01(`style|${params.clubId}`);
  if (pick < 0.8) {
    const axis = TEAM_STYLE_AXES[Math.floor(pick / 0.08) % TEAM_STYLE_AXES.length];
    out[axis] += Math.floor(pick / 0.04) % 2 === 0 ? 1 : -1;
  }
  for (const axis of TEAM_STYLE_AXES) {
    out[axis] = Math.max(TEAM_STYLE_LEVEL_MIN, Math.min(TEAM_STYLE_LEVEL_MAX, out[axis]));
  }
  const filled = (params.roster ?? []).filter(Boolean);
  if (filled.length >= 11) {
    const read = readTeamStyleSquad(filled);
    const sense = Math.max(0, Math.min(1, (params.managerOvr - 74) / 14));
    const fix = (axis: TeamStyleAxis, misfit: number, dir: 1 | -1) => {
      if (misfit <= 0) return;
      if (hash01(`fix|${params.clubId}|${axis}`) < sense * Math.min(1, misfit)) {
        out[axis] = Math.max(TEAM_STYLE_LEVEL_MIN, Math.min(TEAM_STYLE_LEVEL_MAX, out[axis] + dir));
      }
    };
    if (out.block > 0) fix('block', (74 - read.backPace) / 4, -1);
    if (out.freedom > 0) fix('freedom', (75 - read.creativity) / 4, -1);
    if (out.tempo > 0) fix('tempo', (78 - read.stamina) / 4, -1);
    if (out.width > 0) fix('width', (74 - (read.crossing + read.boxAerial) / 2) / 4, -1);
    if (out.passing < 0) fix('passing', (74 - read.buildTech) / 4, 1);
  }
  return out;
}
