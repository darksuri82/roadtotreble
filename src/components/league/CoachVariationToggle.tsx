import { useGame } from '../../store/GameContext';
import { InfoHelpButton } from '../common/InfoHelpButton';

/**
 * v12.91 the one switch for the assistant's own tactic change on a skipped match. It sits on the 전술 row of
 * the match tab and in the [연속 스킵] window, so it is reachable before the first skip.
 */
export function CoachVariationToggle() {
  const { state, setSkipAutoVariation } = useGame();
  const on = state.season?.skipAutoVariation !== false;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => setSkipAutoVariation(!on)}
        className={`min-h-9 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors duration-150 ${
          on
            ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
            : 'border-line bg-canvas text-slate-400 hover:text-white'
        }`}
      >
        코치 변주 {on ? '켬' : '끔'}
      </button>
      <InfoHelpButton
        title="코치 자동 변주"
        size="xs"
        guideTab="tactics"
        items={[
          '스킵한 경기에서 기본 전술이 주의 구간까지 읽히면, 수석코치가 그 경기만 가장 덜 읽힌 전술로 내보냅니다. 바꾼 경기는 결과 창에 적힙니다.',
          '직접 전술을 고른 경기와 직접 보는 경기는 건드리지 않습니다.',
          '끄면 기본 전술만 계속 쓰므로 상대가 내 팀 전술에 익숙해집니다.',
        ]}
      />
    </div>
  );
}
