import type { ManagerInboxState } from '../types/managerPhone';
import type { PlayerConditionMap } from '../types/condition';
import type { Player } from '../types/player';
import { isEligibleForFocusedDevelopment } from './awakeningEngine';
import { isPlayerUnavailable } from './conditionEngine';

/** v15.6 what the manager can do right now, most pressing first. Nothing is made up to fill the line. */
export type SeasonTodoId = 'fill_lineup' | 'swap_out' | 'transfer_window' | 'see_tactics' | 'first_match' | 'training' | 'reply_phone';

export interface SeasonTodo {
  readonly id: SeasonTodoId;
  readonly label: string;
}

export interface SeasonTodoInput {
  readonly starters: readonly (Player | null)[];
  readonly bench: readonly (Player | null)[];
  readonly conditions?: PlayerConditionMap | null;
  readonly transferOpen: boolean;
  readonly focusedCount: number;
  readonly awakened?: Parameters<typeof isEligibleForFocusedDevelopment>[1];
  readonly inbox?: ManagerInboxState;
  /** his first season ever, before the first ball is kicked */
  readonly firstKickoff: boolean;
  /** he has opened the line-up and tactics tab since this screen was opened */
  readonly sawTactics: boolean;
  readonly onMatchTab: boolean;
}

export function listSeasonTodos(input: SeasonTodoInput): SeasonTodo[] {
  const todos: SeasonTodo[] = [];
  const empty = input.starters.filter((p) => !p).length;
  const out = input.starters.filter((p): p is Player => p !== null && isPlayerUnavailable(input.conditions?.[p.id]));
  if (empty > 0) todos.push({ id: 'fill_lineup', label: `선발 빈자리 ${empty}곳 채우기` });
  if (out.length === 1) todos.push({ id: 'swap_out', label: `${out[0].name} 자리 채우기` });
  else if (out.length > 1) todos.push({ id: 'swap_out', label: `못 뛰는 선발 ${out.length}명 바꾸기` });
  if (input.transferOpen) todos.push({ id: 'transfer_window', label: '이적시장 둘러보기' });
  if (input.firstKickoff && !input.sawTactics) todos.push({ id: 'see_tactics', label: '선발과 전술 보기' });
  if (input.focusedCount === 0 && [...input.starters, ...input.bench].some((p) => isEligibleForFocusedDevelopment(p, input.awakened))) {
    todos.push({ id: 'training', label: '훈련장에 선수 보내기' });
  }
  const questions = (input.inbox?.items ?? []).filter((it) => it.status === 'open').length;
  if (questions > 0) todos.push({ id: 'reply_phone', label: `핸드폰 답장 ${questions}건` });
  if (input.firstKickoff && input.sawTactics && !input.onMatchTab) todos.push({ id: 'first_match', label: '첫 경기 하러 가기' });
  return todos;
}
