import { ChevronRight } from 'lucide-react';
import type { SeasonTodo, SeasonTodoId } from '../../engine/seasonTodoEngine';

/** v15.6 one line under the season menu: the next things to do, each a button that goes there. */
export function SeasonTodoLine({ todos, onPick }: { todos: readonly SeasonTodo[]; onPick: (id: SeasonTodoId) => void }) {
  if (todos.length === 0) return null;
  return (
    <div id="season-todo-line" className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs">
      <span className="shrink-0 font-semibold text-slate-400 whitespace-nowrap">지금 할 일</span>
      {todos.slice(0, 2).map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onPick(t.id)}
          className="inline-flex min-h-9 min-w-0 items-center gap-0.5 rounded-md bg-raised px-2 font-bold text-slate-100 transition-colors duration-150 cursor-pointer touch-manipulation hover:bg-hover"
        >
          <span className="truncate">{t.label}</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden />
        </button>
      ))}
      {todos.length > 2 && <span className="shrink-0 font-semibold text-slate-500 tabular-nums">+{todos.length - 2}</span>}
    </div>
  );
}
