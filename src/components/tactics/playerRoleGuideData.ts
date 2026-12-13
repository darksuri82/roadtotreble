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
  regista: '중원 압박이 약한 상대 · 후방에서 대각 전환으로 판을 짤 때',
  ball_winner_anchor: '상대 10번·포켓 플레이메이커 봉쇄 · 2선 침투 자원 보호',
  mezzala: '하프스페이스 늦은 침투로 박스 안 숫자를 늘릴 때',
  free_roam_10: '로우블록 상대 · 라인 사이 포켓 공략과 스루패스',
  overlapping_wb: '측면 수적 우위 · 크로스 공급 확대 (커버 역할과 함께)',
  inverted_fb: '점유 전술 · 중원 수적 우위가 필요할 때',
  ball_playing_cb: '1차 압박을 전진 드리블·전진 패스로 벗겨낼 때',
  covering_stopper: '상대 배후 침투 ST · 타겟맨 대응, 하이라인 보험',
  touchline_winger: '폭을 끝까지 벌려 수비 간격을 늘릴 때 · 인버티드 FB 상대',
  inside_forward: '컷인 감아차기 · 오버래핑 WB 뒤 하프스페이스 공략',
  target_man: '크로스·롱볼 축구 · 로우블록 상대 공중전과 연계',
  line_breaker_st: '하이라인 상대 · 역습 · 레지스타 롱스루 마무리',
  sweeper_keeper: '하이라인 · 점유 빌드업 · 상대 배후 침투 ST',
  line_shot_stopper: '로우블록 · 상대 타겟맨/컷인 슈터가 위협적일 때',
  // v12.54.0
  false_nine: '센터백을 끌어내 인사이드 FW·섀도 ST가 침투할 중앙 통로를 열 때',
  box_to_box: '레지스타 옆에서 양 박스를 오가며 압박·늦은 쇄도를 더할 때',
  shadow_striker: '폴스 9·타겟맨 뒤에서 2선 늦은 침투로 박스 숫자를 늘릴 때',
  tuck_in_fb: '반대편 오버래핑 WB와 짝지어 비대칭 3백 빌드업을 만들 때',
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
    why: '공중 경합과 골라인 반사 선방으로 헤더·세컨볼을 이중 차단',
  },
  {
    id: 'vs_playmaker',
    threat: '상대 프리롤 10번 · 점유율',
    answer: ['ball_winner_anchor'],
    why: '포켓의 10번을 그림자처럼 지우고 뺏는 즉시 전환',
  },
  {
    id: 'vs_overlap',
    threat: '상대 오버래핑 WB',
    answer: ['inside_forward', 'touchline_winger'],
    why: '윙백이 올라간 뒷공간과 하프스페이스를 그대로 찌른다',
  },
  {
    id: 'vs_low_block',
    threat: '상대 로우블록',
    answer: ['target_man', 'mezzala', 'free_roam_10'],
    why: '공중전 · 늦은 침투 · 라인 사이 포켓으로 밀집 수비를 연다',
  },
  {
    id: 'vs_false_nine',
    threat: '상대 폴스 9 · 섀도 ST',
    answer: ['ball_winner_anchor'],
    why: '내려오는 9번의 하강 지점과 2선 침투 길목을 앵커가 먼저 점유한다',
  },
  {
    id: 'vs_tuck_in',
    threat: '상대 턱인 풀백 · 비대칭 3백',
    answer: ['touchline_winger'],
    why: '안으로 좁혀 선 풀백 바깥 터치라인에서 1대1을 연다',
  },
];
