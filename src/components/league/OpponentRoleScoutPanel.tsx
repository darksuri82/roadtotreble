import type {
  OpponentRoleScoutItem,
  OpponentRoleScoutReport,
} from '../../engine/aiPlayerTacticsEngine';
import { PLAYER_ROLE_DEFINITIONS } from '../../types/tactics';
import {
  ATTR_SHORT_CODE,
  FOCAL_MODE_OPTIONS,
  getGradeBadgeClasses,
} from '../tactics/playerTacticsUiMeta';

const STATUS_DOT: Record<OpponentRoleScoutItem['status'], string> = {
  countered: 'bg-emerald-400',
  unanswered: 'bg-amber-400',
  reverse: 'bg-rose-400',
  neutral: 'bg-slate-500',
};

const STATUS_ROW: Record<OpponentRoleScoutItem['status'], string> = {
  countered: 'border-emerald-500/30 bg-emerald-950/15',
  unanswered: 'border-amber-500/35 bg-amber-950/15',
  reverse: 'border-rose-500/35 bg-rose-950/20',
  neutral: 'border-line bg-panel',
};

function roleShort(roleId: OpponentRoleScoutItem['roleId']): string {
  return roleId ? PLAYER_ROLE_DEFINITIONS[roleId].shortName : '';
}

function itemLabel(item: OpponentRoleScoutItem): string {
  if (item.kind === 'focal' && item.focalMode) {
    const meta = FOCAL_MODE_OPTIONS.find((m) => m.id === item.focalMode);
    return `중심축 · ${meta?.shortLabel ?? ''}`.trim();
  }
  return item.roleId ? PLAYER_ROLE_DEFINITIONS[item.roleId].name : '';
}

function recommendationText(item: OpponentRoleScoutItem): string {
  const roles = item.recommendedRoleIds
    .slice(0, 2)
    .map((r) => PLAYER_ROLE_DEFINITIONS[r].shortName)
    .join(' / ');
  if (!roles) return '';
  // v12.88 one mention per role: "추천: 고든 · 라인 브레이커" (the player's role was repeated after the list)
  if (item.recommendedPlayerName && item.recommendedRoleId) {
    return `추천: ${item.recommendedPlayerName} · ${roleShort(item.recommendedRoleId)}`;
  }
  return `추천: ${roles}`;
}

export function OpponentRoleScoutPanel({
  report,
  locked,
  onCounterSetup,
}: {
  report: OpponentRoleScoutReport;
  locked: boolean;
  /** Opens our role settings (with the picker for `playerId` when given) */
  onCounterSetup: (playerId: string | null) => void;
}) {
  const toneCls =
    report.tacticFitTone === 'dissonance'
      ? 'border-rose-500/40 text-rose-200'
      : report.tacticFitTone === 'resonance'
        ? 'border-emerald-500/35 text-emerald-200'
        : 'border-line text-slate-300';
  return (
    <div className="space-y-1.5">
      <div
        className={`flex flex-wrap items-center gap-1.5 rounded-md border bg-panel px-2.5 py-1.5 text-[10.5px] font-bold break-keep ${toneCls}`}
      >
        <span className="min-w-0 flex-1 truncate">상대 전술 × 역할: {report.tacticFitLine}</span>
        <span className="hud-chip shrink-0">상대 감독 숙련도 {report.proficiencyPct}%</span>
        <span className="hud-chip shrink-0 border-emerald-500/40 bg-emerald-500/12 text-emerald-200">
          카운터 우세 {report.counteredCount}
        </span>
        <span
          className={`hud-chip shrink-0 ${
            report.exposedCount > 0 ? 'border-amber-500/45 bg-amber-500/12 text-amber-200' : ''
          }`}
        >
          미대응 주의 {report.exposedCount}
        </span>
      </div>

      {report.items.length === 0 && (
        <div className="rounded-md border border-dashed border-line bg-panel px-3 py-4 text-center text-[10.5px] text-slate-500">
          상대가 지정한 선수 역할이 없습니다
        </div>
      )}

      {report.items.map((item) => {
        const statLine = item.keyStats
          .map((k) => `${ATTR_SHORT_CODE[k.key]} ${k.value}`)
          .join('·');
        const showButton = !locked && item.status !== 'countered';
        return (
          <div
            key={`opp-scout-${item.kind}-${item.playerId}`}
            className={`rounded-md border px-2.5 py-2 text-[10.5px] space-y-1 ${STATUS_ROW[item.status]}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[item.status]}`} />
                <span
                  className={`font-extrabold whitespace-nowrap ${
                    item.kind === 'focal' ? 'text-amber-200' : 'text-white'
                  }`}
                >
                  {itemLabel(item)}
                </span>
                <span className="font-bold text-slate-200">{item.playerName}</span>
                <span className="text-[9.5px] font-bold text-slate-500 whitespace-nowrap">
                  {item.subPosition} · OVR {item.ovr}
                </span>
                {statLine && (
                  <span className="font-mono text-[9.5px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                    ({statLine})
                  </span>
                )}
                <span
                  className={`rounded border px-1 py-px text-[10px] font-black tabular-nums whitespace-nowrap ${getGradeBadgeClasses(item.grade)}`}
                >
                  {item.grade}
                </span>
              </div>
              {showButton && (
                <button
                  type="button"
                  onClick={() => onCounterSetup(item.recommendedPlayerId)}
                  className="shrink-0 rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer whitespace-nowrap"
                >
                  카운터 설정
                </button>
              )}
            </div>
            <div className="leading-snug">
              {item.status === 'countered' ? (
                <span className="font-bold text-emerald-200">
                  ✓ 카운터 대응 중 — 우리 {roleShort(item.myRoleId)} {item.myPlayerName}
                  {item.reason ? ` · ${item.reason}` : ''}
                </span>
              ) : item.status === 'reverse' ? (
                <span className="font-bold text-rose-200">
                  ⚠ 역상성 — 우리 {roleShort(item.myRoleId)} {item.myPlayerName} 열세
                  {item.reason ? ` · ${item.reason}` : ''}
                  {recommendationText(item) ? ` · ${recommendationText(item)}` : ''}
                </span>
              ) : item.status === 'unanswered' ? (
                <span className="font-bold text-amber-200">
                  ⚠ 주의 — {item.threat}
                  {recommendationText(item) ? ` · ${recommendationText(item)}` : ''}
                </span>
              ) : (
                <span className="text-slate-400">{item.threat} · 직접 상성 카운터 없음</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
