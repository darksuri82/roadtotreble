/**
 * v12.41.0 — data for the role & counter guide (`PlayerRoleGuideModal`).
 * Combos mirror `evaluateRoleCombinationSynergy`; counters come straight from `ROLE_COUNTER_PAIRS`.
 */
import { ROLE_COUNTER_PAIRS, type RoleCounterPair } from '../../engine/playerRoleTacticsEngine';
import type { PlayerRoleId, PlayerRoleLineGroup } from '../../types/tactics';

export type RoleGuideFilter = 'ALL' | PlayerRoleLineGroup;

export const ROLE_GUIDE_FILTERS: readonly { id: RoleGuideFilter; label: string }[] = [
  { id: 'ALL', label: '전체' },
  { id: 'GK', label: 'GK' },
  { id: 'DF', label: 'DF' },
  { id: 'MF', label: 'MF' },
  { id: 'FW', label: 'FW' },
];

/** ③ When to use the role (one short line). */
export const ROLE_GUIDE_USE_CASE: Record<PlayerRoleId, string> = {
  regista: '중원 압박이 약한 상대 · 뒤에서 대각 패스로 방향을 바꿀 때',
  ball_winner_anchor: '상대 10번을 묶을 때 · 앞으로 뛰는 2선 뒤를 받칠 때',
  mezzala: '하프스페이스 늦은 침투로 박스 안 숫자를 늘릴 때',
  free_roam_10: '내려선 수비 상대 · 라인 사이에서 받아 스루패스를 넣을 때',
  overlapping_wb: '측면 숫자를 늘려 크로스를 많이 올릴 때 (커버 역할과 함께)',
  inverted_fb: '점유율 전술 · 중원에 한 명이 더 필요할 때',
  ball_playing_cb: '1차 압박을 전진 드리블·전진 패스로 벗겨낼 때',
  covering_stopper: '배후 침투 ST나 타겟맨을 만날 때 · 라인을 높이 올릴 때',
  touchline_winger: '폭을 끝까지 벌려 수비 간격을 늘릴 때 · 인버티드 풀백 상대',
  inside_forward: '컷인 감아차기 · 오버래핑 WB 뒤 하프스페이스 공략',
  target_man: '크로스와 롱볼로 풀 때 · 내려선 수비를 머리로 두드릴 때',
  line_breaker_st: '하이라인 상대 · 역습 · 조율사 롱스루 마무리',
  sweeper_keeper: '하이라인 · 점유 빌드업 · 상대 배후 침투 ST',
  line_shot_stopper: '내려서서 지킬 때 · 상대 타겟맨이나 컷인 슛이 무서울 때',
  // v12.54.0
  false_nine: '센터백을 끌어내 인사이드 FW·섀도 ST가 침투할 중앙 통로를 열 때',
  box_to_box: '딥라잉 조율사 옆에서 양 박스를 오가며 압박·늦은 쇄도를 더할 때',
  shadow_striker: '폴스 9·타겟맨 뒤에서 2선 늦은 침투로 박스 숫자를 늘릴 때',
  tuck_in_fb: '반대편 오버래핑 WB와 짝지어 비대칭 스리백 빌드업을 만들 때',
};

/** ⑤ Recommended combo partners (each pair is a real combination synergy in the engine). */
export const ROLE_GUIDE_COMBOS: Record<PlayerRoleId, readonly PlayerRoleId[]> = {
  regista: ['line_breaker_st', 'box_to_box'],
  ball_winner_anchor: ['free_roam_10', 'mezzala', 'overlapping_wb'],
  mezzala: ['ball_winner_anchor'],
  free_roam_10: ['ball_winner_anchor'],
  overlapping_wb: ['inside_forward', 'ball_winner_anchor', 'covering_stopper', 'target_man', 'tuck_in_fb'],
  inverted_fb: ['touchline_winger'],
  ball_playing_cb: ['covering_stopper', 'sweeper_keeper'],
  covering_stopper: ['ball_playing_cb', 'overlapping_wb', 'line_shot_stopper'],
  touchline_winger: ['target_man', 'inverted_fb'],
  inside_forward: ['overlapping_wb', 'false_nine'],
  target_man: ['touchline_winger', 'overlapping_wb'],
  line_breaker_st: ['regista'],
  sweeper_keeper: ['ball_playing_cb'],
  line_shot_stopper: ['covering_stopper'],
  // v12.54.0
  false_nine: ['inside_forward', 'shadow_striker'],
  box_to_box: ['regista'],
  shadow_striker: ['false_nine'],
  tuck_in_fb: ['overlapping_wb'],
};

/** The trade-off without its stamina suffix: the role cards already show the stamina multiplier as a chip. */
export function roleTradeoffLine(oopTradeoff: string): string {
  return oopTradeoff.replace(/\s*·\s*체력 소모 ×[\d.]+$/, '');
}

/** ④ Roles that beat this role (counter risks), strongest first. */
export function getRoleCounterThreats(roleId: PlayerRoleId): readonly RoleCounterPair[] {
  return ROLE_COUNTER_PAIRS.filter((p) => p.loser === roleId).sort((a, b) => b.delta - a.delta);
}

/** Roles this role beats, strongest first. */
export function getRoleCounterEdges(roleId: PlayerRoleId): readonly RoleCounterPair[] {
  return ROLE_COUNTER_PAIRS.filter((p) => p.winner === roleId).sort((a, b) => b.delta - a.delta);
}

export interface RoleCounterCheatEntry {
  id: string;
  threat: string;
  answer: readonly PlayerRoleId[];
  why: string;
}

/** Tab 2 — "if the opponent does X, answer with Y" cheat-sheet. */
export const ROLE_COUNTER_CHEAT_SHEET: readonly RoleCounterCheatEntry[] = [
  {
    id: 'vs_runner',
    threat: '상대 배후 침투 ST · 역습',
    answer: ['sweeper_keeper', 'covering_stopper'],
    why: '스루패스를 박스 밖에서 먼저 걷어내고 라인 뒤 공간을 지운다',
  },
  {
    id: 'vs_aerial',
    threat: '상대 타겟맨 · 크로스',
    answer: ['line_shot_stopper', 'covering_stopper'],
    why: '한 명은 공중볼을 다투고, 한 명은 골라인에서 헤더를 막는다',
  },
  {
    id: 'vs_playmaker',
    threat: '상대 프리롤 10번 · 점유율',
    answer: ['ball_winner_anchor'],
    why: '10번 곁을 떠나지 않다가 뺏으면 바로 앞으로 내준다',
  },
  {
    id: 'vs_overlap',
    threat: '상대 오버래핑 WB',
    answer: ['inside_forward', 'touchline_winger'],
    why: '윙백이 올라가고 빈 자리로 뛰어든다',
  },
  {
    id: 'vs_low_block',
    threat: '상대 로우블록',
    answer: ['target_man', 'mezzala', 'free_roam_10'],
    why: '머리로 다투고, 늦게 뛰어들고, 라인 사이에서 받아 밀집 수비를 흔든다',
  },
  {
    id: 'vs_false_nine',
    threat: '상대 폴스 9 · 섀도 ST',
    answer: ['ball_winner_anchor'],
    why: '9번이 내려올 자리와 2선이 뛰어들 길목에 앵커가 먼저 선다',
  },
  {
    id: 'vs_tuck_in',
    threat: '상대 턱인 풀백 · 비대칭 스리백',
    answer: ['touchline_winger'],
    why: '안으로 좁혀 선 풀백 바깥 터치라인에서 1대1을 연다',
  },
];
