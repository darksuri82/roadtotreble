import { CheckCircle2, X } from 'lucide-react';
import { Fragment } from 'react';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { Club } from '../../types/league';
import type { UclTeamEntry, UclTournamentState } from '../../types/ucl';
import { JerseySvg } from '../common/JerseySvg';

interface UclLeaguePhaseStandingsModalProps {
  ucl: UclTournamentState;
  clubsById: Record<string, Club>;
  teamEntryById: Record<string, UclTeamEntry>;
  onInspectClub?: (club: Club) => void;
  onGoToBracket?: () => void;
  onClose: () => void;
}

export function UclLeaguePhaseStandingsModal({
  ucl,
  clubsById,
  teamEntryById,
  onInspectClub,
  onGoToBracket,
  onClose,
}: UclLeaguePhaseStandingsModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const userRank =
    ucl.userLeaguePhaseRank ?? getUserRank(ucl.standings, USER_CLUB_ID);
  const userRow = ucl.standings.find((r) => r.teamId === USER_CLUB_ID);
  const userClub = clubsById[USER_CLUB_ID];
  const isCompleted = ucl.leaguePhaseRound >= 8;
  // v12.88 before matchday 1 every row is 0 points and the order was alphabetical, which put the
  // user "30th · 리그 페이즈 탈락": show pot order, no rank and no zones until a match is played
  const notStarted = ucl.standings.every((r) => r.played === 0);
  const clubStrength = (id: string) => {
    const c = clubsById[id];
    return c ? (c.att + c.mid + c.def) / 3 : 0;
  };
  const displayRows = notStarted
    ? [...ucl.standings].sort(
        (a, b) =>
          (teamEntryById[a.teamId]?.pot ?? 5) - (teamEntryById[b.teamId]?.pot ?? 5) ||
          clubStrength(b.teamId) - clubStrength(a.teamId),
      )
    : ucl.standings;

  const zoneMeta = notStarted
    ? {
        badge: '개막 전 · 8경기 예정',
        desc: '',
        borderCls: 'border-line bg-raised',
        badgeCls: 'border-line text-slate-300',
      }
    : userRank <= 8
      ? {
          badge: '1~8위 · 16강 직행 확정!',
          desc: '플레이오프 면제 · 16강 토너먼트 시드 배정',
          borderCls: 'border-emerald-500/40 border-l-2 border-l-emerald-400 bg-emerald-950/25',
          badgeCls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
        }
      : userRank <= 24
        ? {
            badge: '9~24위 · 16강 플레이오프 진출',
            desc: '홈·원정 2차전 플레이오프 승리 시 16강 합류',
            borderCls: 'border-amber-500/40 border-l-2 border-l-amber-400 bg-amber-950/20',
            badgeCls: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
          }
        : {
            badge: '25~36위 · 리그 페이즈 탈락',
            desc: '아쉽게 토너먼트 진출에 실패했습니다',
            borderCls: 'border-rose-500/40 border-l-2 border-l-rose-500 bg-rose-950/20',
            badgeCls: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
          };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="modal-panel flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header shrink-0 border-b-sky-500/30 bg-ucl sm:px-5">
          <div className="min-w-0">
            <h2 className="modal-title modal-title--sky truncate">
              챔피언스리그 36팀 리그 페이즈 순위표
            </h2>
            <p className="mt-0.5 pl-2.5 text-[11px] text-sky-300/80 tabular-nums whitespace-nowrap">
              {ucl.leaguePhaseRound} / 8R {isCompleted ? '최종 순위' : '진행 현황'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* User Club Result Summary Banner */}
        {userRow && (
          <div className="shrink-0 px-4 pt-3 sm:px-5">
            <div
              className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border p-3 ${zoneMeta.borderCls}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {userClub && (
                  <JerseySvg
                    primaryColor={userClub.primaryColor}
                    secondaryColor={userClub.secondaryColor}
                    pattern={userClub.pattern}
                    label={userClub.shortName}
                    size={36}
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm sm:text-base font-black text-white">
                      {userRow.teamName}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${zoneMeta.badgeCls}`}
                    >
                      {zoneMeta.badge}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300 tabular-nums break-keep">
                    {notStarted ? (
                      <>아직 경기 전 · 리그 페이즈 8경기</>
                    ) : (
                      <>
                    {isCompleted ? '최종' : '현재'}{' '}
                    <strong className="text-sky-300">{userRank}위 / 36팀</strong> ·{' '}
                    {userRow.played}전 {userRow.won}승 {userRow.drawn}무{' '}
                    {userRow.lost}패 · 승점{' '}
                    <strong className="text-white">{userRow.points}점</strong> (득실{' '}
                    {userRow.goalDifference >= 0
                      ? `+${userRow.goalDifference}`
                      : userRow.goalDifference}
                    )
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                <span className="whitespace-nowrap text-emerald-400">● 1~8위 16강 직행</span>
                <span className="whitespace-nowrap text-amber-400">● 9~24위 플레이오프</span>
                <span className="whitespace-nowrap text-rose-400">● 25~36위 탈락</span>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable 36-Team Table */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 py-3 sm:px-5">
          <div className="overflow-x-auto rounded-lg border border-sky-500/25 bg-ucl">
            <table className="w-full text-left text-[11px] sm:text-xs">
              <thead className="sticky top-0 z-10 border-b border-line-strong bg-panel text-[10px] sm:text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                <tr>
                  <th className="py-2 px-2 text-center w-9">#</th>
                  <th className="py-2 px-2">구단</th>
                  <th className="py-2 px-2 hidden sm:table-cell">포트 / 리그</th>
                  <th className="py-2 px-1.5 text-center">경기</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">승</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">무</th>
                  <th className="py-2 px-1.5 text-center hidden sm:table-cell">패</th>
                  <th className="py-2 px-1.5 text-center">득실</th>
                  <th className="py-2 px-2 text-center font-bold text-slate-300">승점</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line tabular-nums">
                {displayRows.map((row, idx) => {
                  const rank = idx + 1;
                  const entry = teamEntryById[row.teamId];
                  const zoneBorder = notStarted
                    ? 'border-l-2 border-l-transparent'
                    : rank <= 8
                      ? 'border-l-2 border-l-emerald-400'
                      : rank <= 24
                        ? 'border-l-2 border-l-amber-400'
                        : 'border-l-2 border-l-rose-500/70';

                  return (
                    <Fragment key={row.teamId}>
                      <tr
                        onClick={() => {
                          const c = clubsById[row.teamId];
                          if (c && onInspectClub) onInspectClub(c);
                        }}
                        className={`${zoneBorder} transition-colors duration-150 ${
                          onInspectClub ? 'cursor-pointer' : ''
                        } ${
                          row.isUser
                            ? 'bg-emerald-500/15 font-bold text-white hover:bg-emerald-500/22'
                            : 'hover:bg-hover/50 text-slate-300'
                        }`}
                      >
                        <td className="py-1.5 px-2 text-center font-mono font-bold">
                          <span
                            className={
                              notStarted
                                ? 'text-slate-500'
                                : rank <= 8
                                  ? 'text-emerald-400'
                                  : rank <= 24
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                            }
                          >
                            {notStarted ? '—' : rank}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: row.primaryColor }}
                            />
                            <span className="truncate max-w-[120px] sm:max-w-none">
                              {row.teamName}
                            </span>
                            {row.isUser && (
                              <span className="hud-chip shrink-0 border-emerald-500/35 text-emerald-300">
                                내 구단
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-[11px] text-slate-400 hidden sm:table-cell">
                          {entry?.originLabel ? `Pot ${entry.pot} · ${entry.originLabel}` : '—'}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono">
                          {row.played}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono hidden sm:table-cell">
                          {row.won}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono hidden sm:table-cell">
                          {row.drawn}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono hidden sm:table-cell">
                          {row.lost}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono">
                          {row.goalDifference >= 0
                            ? `+${row.goalDifference}`
                            : row.goalDifference}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono text-xs sm:text-sm font-black text-white">
                          {row.points}
                        </td>
                      </tr>

                      {!notStarted && rank === 8 && (
                        <tr className="bg-emerald-950/35">
                          <td
                            colSpan={9}
                            className="py-1 px-3 text-center text-[10px] font-semibold text-emerald-300 break-keep"
                          >
                            ▲ 1~8위 16강 토너먼트 직행 커트라인 ▲
                          </td>
                        </tr>
                      )}
                      {!notStarted && rank === 24 && (
                        <tr className="bg-amber-950/30">
                          <td
                            colSpan={9}
                            className="py-1 px-3 text-center text-[10px] font-semibold text-amber-300 break-keep"
                          >
                            ▲ 9~24위 16강 플레이오프 진출 커트라인 · ▼ 25~36위 탈락
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 flex-wrap justify-between sm:px-5">
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {isCompleted && onGoToBracket && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToBracket();
                }}
                className="btn-ghost border-sky-400/40 px-3.5 py-2 text-xs text-sky-200 hover:bg-sky-500/10"
              >
                토너먼트 대진표 보기
              </button>
            )}
            <button
              id="ucl-close-lp-standings-modal-btn"
              type="button"
              onClick={onClose}
              className="btn-primary px-4 py-2 text-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              확인 · 계속하기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
