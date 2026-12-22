import type { LiveFocusId } from '../../types/league';

/** v12.60.0 live touchline focus (one click, one at a time): pictogram + a two-word caption. */
export const LIVE_FOCUS_UI: readonly { id: LiveFocusId; label: string; title: string }[] = [
  { id: 'hold', label: '점유', title: '템포를 늦추고 짧게 돌리며 공을 지킵니다 (체력을 아끼지만 공격 기회가 줄어듦)' },
  { id: 'flank_top', label: '위 측면', title: '화면 위쪽 측면으로 공을 보내고 그쪽에 숫자를 늘립니다' },
  { id: 'flank_bottom', label: '아래 측면', title: '화면 아래쪽 측면으로 공을 보내고 그쪽에 숫자를 늘립니다' },
  { id: 'behind', label: '뒷공간', title: '상대 라인 뒤로 바로 찔러 넣습니다 (성공률 낮음 · 역습 허용)' },
  { id: 'press', label: '전방 압박', title: '라인을 끌어올려 높은 곳에서 압박합니다 (체력 소모 · 뒷공간 노출)' },
];

/**
 * Pictogram of a live focus, drawn in currentColor. `dir` is the side's attacking direction on the
 * screen (1 = to the right, -1 = to the left), so the arrows always point where the side attacks.
 */
export function LiveFocusGlyph({ focus, dir }: { focus: LiveFocusId; dir: 1 | -1 }) {
  let body;
  if (focus === 'hold') {
    body = (
      <>
        <path
          d="M14,4 a5,5 0 1,1 -4.6,3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path d="M7.2,4.6 L9.8,7.6 L10.9,4 z" fill="currentColor" />
        <circle cx="14" cy="9" r="1.6" fill="currentColor" />
      </>
    );
  } else if (focus === 'flank_top' || focus === 'flank_bottom') {
    const top = focus === 'flank_top';
    const y = top ? 4.2 : 13.8;
    body = (
      <>
        <rect x="1.5" y="1.5" width="25" height="15" rx="2" fill="none" stroke="currentColor" strokeOpacity="0.4" />
        <rect x="2" y={top ? 2 : 11} width="24" height="5" fill="currentColor" fillOpacity="0.28" />
        <path d={`M6,${y} L20,${y}`} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d={`M19,${y - 2.6} L23,${y} L19,${y + 2.6} z`} fill="currentColor" />
      </>
    );
  } else if (focus === 'behind') {
    body = (
      <>
        <line x1="18" y1="2" x2="18" y2="16" stroke="currentColor" strokeOpacity="0.5" strokeDasharray="2 2" />
        <path d="M3,14 Q12,1 23,7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M21.4,4.2 L25.6,7.6 L20.8,9.2 z" fill="currentColor" />
      </>
    );
  } else {
    body = (
      <>
        <line x1="19" y1="2" x2="19" y2="16" stroke="currentColor" strokeWidth="1.6" />
        {[5, 9, 13].map((yy) => (
          <path
            key={yy}
            d={`M8,${yy - 2.4} l3.4,2.4 l-3.4,2.4`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <path d="M13,9 L16.5,9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </>
    );
  }
  return (
    <svg viewBox="0 0 28 18" className="h-[14px] w-[22px]" aria-hidden="true">
      <g transform={dir === -1 ? 'translate(28,0) scale(-1,1)' : undefined}>{body}</g>
    </svg>
  );
}
