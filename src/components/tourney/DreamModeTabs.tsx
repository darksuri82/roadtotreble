import { useGame } from '../../store/GameContext';
import { SegmentedTabs } from '../common/SegmentedTabs';

type DreamMode = 'versus' | 'tourney';

/** v14.0 the two ways to meet the historical teams: one match, or a bracket of sixteen. */
export function DreamModeTabs({ active }: { active: DreamMode }) {
  const { openDreamMatch, openMixedTourney } = useGame();
  return (
    <SegmentedTabs<DreamMode>
      ariaLabel="대결 방식"
      tone="amber"
      className="w-full sm:max-w-sm"
      items={[
        { id: 'versus', label: '1:1 드림 매치', buttonId: 'dream-mode-versus' },
        { id: 'tourney', label: '16강 토너먼트', buttonId: 'dream-mode-tourney' },
      ]}
      value={active}
      onChange={(next) => {
        if (next === active) return;
        if (next === 'tourney') openMixedTourney();
        else openDreamMatch(null);
      }}
    />
  );
}
