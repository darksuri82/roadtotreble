/**
 * v12.83 one reference of the in-match calls (tempo, focus, ace mark, encouragement, role, substitution)
 * for the broadcast's quick sheet and the manager's effects tab. Every number is read from the engine
 * (no figure is written by hand), split into what a call buys and what it costs.
 */
import {
  ENCOURAGE_EFFECT_MINUTES,
  ENCOURAGEMENT_ORDERS,
  PLAYER_ENCOURAGE_COOLDOWN_MIN,
  PLAYER_ENCOURAGE_MAX,
  TEAM_ENCOURAGE_COOLDOWN_MIN,
  TEAM_ENCOURAGE_KINDS,
  TEAM_ENCOURAGE_MAX,
} from '../../engine/liveMoraleEngine';
import {
  MAN_MARK_OPP_XG_SUPPRESS_MAX,
  MAN_MARK_TARGET_MULT_FLOOR,
  TOUCHLINE_ALL_OUT_EFFECT,
  TOUCHLINE_PARK_EFFECT,
} from '../../engine/matchEngine';
import {
  MAN_MARK_STAMINA_MULT,
  TEMPO_ALL_OUT_STAMINA_MULT,
  TEMPO_PARK_STAMINA_MULT,
} from '../../engine/staminaEngine';
import { evaluateLiveFocusMatchImpact, resolveLiveFocusStaminaMult } from '../../engine/teamStyleEngine';
import type { LiveEncouragementKind, LiveFocusId } from '../../types/league';

export type RefTagTone = 'gain' | 'cost' | 'info';
export interface RefTag {
  text: string;
  tone: RefTagTone;
}

export type TouchlineRefGroup = 'tempo' | 'focus' | 'mark' | 'encourage' | 'role' | 'sub';

export interface TouchlineRefEntry {
  id: string;
  group: TouchlineRefGroup;
  name: string;
  /** one short line: what the call is for */
  oneLine: string;
  tags: RefTag[];
}

const sgn = (v: number, digits = 1) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`;

/** a stamina multiplier as "체력 소모 +18%" (more legs = a cost, fewer = a gain) */
function staminaTag(mult: number): RefTag | null {
  const pct = Math.round((mult - 1) * 100);
  if (pct === 0) return null;
  return { text: `체력 소모 ${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`, tone: pct > 0 ? 'cost' : 'gain' };
}

/** one match delta as a tag (`invert`: a positive value is bad for me, as with the other side's xG) */
function deltaTag(label: string, v: number, digits = 1, unit = '', invert = false): RefTag | null {
  if (!v) return null;
  const good = invert ? v < 0 : v > 0;
  return { text: `${label} ${sgn(v, digits)}${unit}`, tone: good ? 'gain' : 'cost' };
}

const compact = (tags: (RefTag | null)[]): RefTag[] => tags.filter((t): t is RefTag => t !== null);

const sortGainFirst = (tags: RefTag[]): RefTag[] => [
  ...tags.filter((t) => t.tone === 'gain'),
  ...tags.filter((t) => t.tone === 'cost'),
  ...tags.filter((t) => t.tone === 'info'),
];

export const TEMPO_REFERENCE: readonly TouchlineRefEntry[] = [
  {
    id: 'park',
    group: 'tempo',
    name: '잠그기',
    oneLine: '라인을 내리고 블록을 좁혀 리드를 지킵니다',
    tags: sortGainFirst(
      compact([
        deltaTag('수비', TOUCHLINE_PARK_EFFECT.gain.defDelta),
        { text: `상대 xG −${TOUCHLINE_PARK_EFFECT.gain.oppXgPenaltyLate.toFixed(2)}`, tone: 'gain' },
        staminaTag(TEMPO_PARK_STAMINA_MULT),
        deltaTag('공격', TOUCHLINE_PARK_EFFECT.cost.attDelta),
        deltaTag('xG', TOUCHLINE_PARK_EFFECT.cost.xgBonus, 2),
        deltaTag('점유', TOUCHLINE_PARK_EFFECT.cost.possessionBonus, 1, '%p'),
        { text: `${TOUCHLINE_PARK_EFFECT.earlyBeforeMinute}분 전엔 효과 약함`, tone: 'info' },
      ]),
    ),
  },
  {
    id: 'balanced',
    group: 'tempo',
    name: '균형',
    oneLine: '기본 전술의 템포로 돌아갑니다',
    tags: [{ text: '이득 · 대가 없음', tone: 'info' }],
  },
  {
    id: 'all_out',
    group: 'tempo',
    name: '총공세',
    oneLine: '수비 숫자를 줄이고 박스로 몰아칩니다',
    tags: sortGainFirst(
      compact([
        deltaTag('공격', TOUCHLINE_ALL_OUT_EFFECT.gain.attDelta),
        deltaTag('xG', TOUCHLINE_ALL_OUT_EFFECT.gain.xgBonus, 2),
        deltaTag('점유', TOUCHLINE_ALL_OUT_EFFECT.gain.possessionBonus, 1, '%p'),
        deltaTag('수비', TOUCHLINE_ALL_OUT_EFFECT.cost.defDelta),
        { text: `상대 xG +${Math.abs(TOUCHLINE_ALL_OUT_EFFECT.cost.oppXgPenalty).toFixed(2)}`, tone: 'cost' },
        staminaTag(TEMPO_ALL_OUT_STAMINA_MULT),
      ]),
    ),
  },
];

const FOCUS_ONE_LINE: Readonly<Record<LiveFocusId, { name: string; oneLine: string }>> = {
  hold: { name: '점유', oneLine: '짧게 돌리며 흐름을 늦추고 공을 지킵니다' },
  flank_top: { name: '위 측면', oneLine: '화면 위쪽 측면에 숫자를 늘리고 그쪽으로 공을 보냅니다' },
  flank_bottom: { name: '아래 측면', oneLine: '화면 아래쪽 측면에 숫자를 늘리고 그쪽으로 공을 보냅니다' },
  behind: { name: '뒷공간', oneLine: '상대 라인 뒤로 곧장 찔러 넣습니다' },
  press: { name: '전방 압박', oneLine: '라인을 올려 높은 곳에서 공을 뺏습니다' },
};

export function focusReference(focus: LiveFocusId): TouchlineRefEntry {
  const fx = evaluateLiveFocusMatchImpact(focus);
  return {
    id: focus,
    group: 'focus',
    name: FOCUS_ONE_LINE[focus].name,
    oneLine: FOCUS_ONE_LINE[focus].oneLine,
    tags: sortGainFirst(
      compact([
        deltaTag('공격', fx.attDelta, 2),
        deltaTag('중원', fx.midDelta),
        deltaTag('수비', fx.defDelta, 2),
        deltaTag('점유', fx.possessionBonus, 1, '%p'),
        staminaTag(resolveLiveFocusStaminaMult(focus)),
      ]),
    ),
  };
}

export const FOCUS_REFERENCE: readonly TouchlineRefEntry[] = (
  ['hold', 'flank_top', 'behind', 'press'] as const
).map((f) =>
  f === 'flank_top' ? { ...focusReference(f), id: 'flank', name: '측면', oneLine: '고른 쪽 측면에 숫자를 늘리고 그쪽으로 공을 보냅니다' } : focusReference(f),
);

export const MARK_REFERENCE: TouchlineRefEntry = {
  id: 'mark',
  group: 'mark',
  name: '에이스 마크',
  oneLine: '수비수 한 명이 상대 에이스를 따라붙습니다',
  tags: sortGainFirst(
    compact([
      { text: `에이스 찬스 최대 −${Math.round((1 - MAN_MARK_TARGET_MULT_FLOOR) * 100)}%`, tone: 'gain' },
      { text: `상대 xG 최대 −${MAN_MARK_OPP_XG_SUPPRESS_MAX.toFixed(2)}`, tone: 'gain' },
      { text: `담당자 체력 소모 +${Math.round((MAN_MARK_STAMINA_MULT - 1) * 100)}%`, tone: 'cost' },
      { text: '수비 · 피지컬 높을수록 강함', tone: 'info' },
    ]),
  ),
};

const ENCOURAGE_ONE_LINE: Readonly<Record<LiveEncouragementKind, string>> = {
  lift: '처진 선수들의 고개를 들게 합니다',
  demand: '더 뛰고 더 부딪치라고 다그칩니다',
  calm: '흥분을 가라앉히고 실수를 줄입니다',
  player: '한 선수만 콕 집어 힘을 실어 줍니다',
};

export function encourageReference(kind: LiveEncouragementKind): TouchlineRefEntry {
  const o = ENCOURAGEMENT_ORDERS[kind];
  const tags: (RefTag | null)[] = [];
  if (kind === 'player') {
    tags.push({ text: `그 선수 사기 +${o.lift.toFixed(1)}`, tone: 'gain' });
  } else {
    if (o.lowLift > o.lift) tags.push({ text: '처진 선수 사기 회복', tone: 'gain' });
    else if (o.lift > 0) tags.push({ text: `사기 +${o.lift.toFixed(1)}`, tone: 'gain' });
    tags.push(deltaTag('공격', o.attDelta), deltaTag('중원', o.midDelta), deltaTag('수비', o.defDelta), staminaTag(o.staminaMult));
  }
  return { id: kind, group: 'encourage', name: o.label, oneLine: ENCOURAGE_ONE_LINE[kind], tags: sortGainFirst(compact(tags)) };
}

export const ENCOURAGE_REFERENCE: readonly TouchlineRefEntry[] = [...TEAM_ENCOURAGE_KINDS, 'player' as const].map(
  encourageReference,
);

/** the limits of the encouragements as short chips */
export const ENCOURAGE_LIMIT_TAGS: readonly RefTag[] = [
  { text: `팀 ${TEAM_ENCOURAGE_MAX}회 · ${TEAM_ENCOURAGE_COOLDOWN_MIN}분 간격`, tone: 'info' },
  { text: `효과 ${ENCOURAGE_EFFECT_MINUTES}분`, tone: 'info' },
  { text: `개인 ${PLAYER_ENCOURAGE_MAX}회 · ${PLAYER_ENCOURAGE_COOLDOWN_MIN}분 간격`, tone: 'info' },
];

export const ROLE_SUB_REFERENCE: readonly TouchlineRefEntry[] = [
  {
    id: 'role',
    group: 'role',
    name: '역할',
    oneLine: '선수 한 명의 움직임을 바로 바꿉니다',
    tags: [
      { text: '이번 경기만 적용', tone: 'info' },
      { text: '익숙하지 않은 역할은 효율 감소', tone: 'cost' },
    ],
  },
  {
    id: 'sub',
    group: 'sub',
    name: '교체',
    oneLine: '선발 카드를 눌러 지친 선수를 바로 바꿉니다',
    tags: [
      { text: '후반 · 연장전', tone: 'info' },
      { text: '들어간 선수의 골 · 도움은 경기 후 리포트에', tone: 'info' },
    ],
  },
];

export const REF_TAG_TONE_CLASS: Readonly<Record<RefTagTone, string>> = {
  gain: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  cost: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
  info: 'border-line bg-raised text-slate-300',
};
