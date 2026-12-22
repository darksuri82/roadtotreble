import { Award, Flame, Trophy, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { MonthlyAwardRecord } from '../../types/game';
import { getLeagueById } from '../../engine/dataLoader';
import type { LeagueId } from '../../types/league';

interface MonthlyAwardModalProps {
  award: MonthlyAwardRecord;
  leagueId: LeagueId;
  onDismiss: () => void;
}

export function MonthlyAwardModal({
  award,
  leagueId,
  onDismiss,
}: MonthlyAwardModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onDismiss);

  const league = getLeagueById(leagueId);
  const { potm, potmNominees, motm } = award;
  const isDefOrGk = potm.position === 'GK' || potm.position === 'DF';

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monthly-award-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="modal-panel modal-panel--ceremony modal-panel--gold flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header border-b border-amber-400/20 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300/90 tabular-nums whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>{league.koreanName}</span>
              <span className="text-slate-600">·</span>
              <span>{award.monthLabel}</span>
            </div>
            <h2
              id="monthly-award-modal-title"
              className="modal-title modal-title--gold mt-0.5 text-base sm:text-lg"
            >
              이달의 선수 · 감독
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="닫기"
            className="modal-close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3">
          {/* POTM Winner Card */}
          <section className="rounded-lg border border-amber-400/40 bg-canvas p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-300 whitespace-nowrap">
                <Award className="w-3.5 h-3.5 shrink-0" />
                이달의 선수
              </span>
              {potm.isUserPlayer ? (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/55 bg-amber-500/18 px-2 py-0.5 text-[10px] font-black text-amber-200 whitespace-nowrap">
                  <Flame className="w-3 h-3 text-amber-300 shrink-0" />
                  3경기 동안 OVR +1
                </span>
              ) : (
                <span className="rounded border border-line bg-panel px-1.5 py-0.5 text-[10px] font-bold text-slate-400 whitespace-nowrap">
                  {award.fromRound}~{award.toRound}R
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: potm.teamPrimaryColor }}
                  />
                  <span className="text-base sm:text-lg font-black text-white truncate">
                    {potm.playerName}
                  </span>
                  <span className="rounded border border-line bg-panel px-1.5 py-px text-[10px] font-extrabold text-slate-300 whitespace-nowrap shrink-0">
                    {potm.position}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-400 truncate">
                  {potm.teamName}
                  {potm.isUserPlayer && (
                    <span className="ml-1.5 text-emerald-300 font-bold">내 팀</span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="font-display text-2xl font-black text-amber-300 leading-none">
                  {potm.intervalAvgRating.toFixed(2)}
                </div>
                <div className="mt-0.5 text-[10px] font-bold text-slate-500 whitespace-nowrap">
                  평균 평점
                </div>
              </div>
            </div>

            {/* Interval Stats Strip */}
            <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
              <div className="rounded bg-panel px-1.5 py-1.5">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">출전</div>
                <div className="text-xs font-black text-white">{potm.intervalApps}경기</div>
              </div>
              <div className="rounded bg-panel px-1.5 py-1.5">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">
                  {isDefOrGk ? '무실점' : '득점'}
                </div>
                <div className="text-xs font-black text-emerald-300">
                  {isDefOrGk ? potm.intervalCleanSheets : potm.intervalGoals}
                </div>
              </div>
              <div className="rounded bg-panel px-1.5 py-1.5">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">도움</div>
                <div className="text-xs font-black text-sky-300">
                  {potm.intervalAssists}
                </div>
              </div>
              <div className="rounded bg-panel px-1.5 py-1.5">
                <div className="text-[10px] text-slate-500 whitespace-nowrap">MOM</div>
                <div className="text-xs font-black text-amber-300">
                  {potm.intervalMom}회
                </div>
              </div>
            </div>

            {/* Nominees TOP 3 */}
            {potmNominees.length > 1 && (
              <div className="border-t border-line pt-2 space-y-1">
                <div className="text-[10px] font-bold text-slate-500">
                  후보 TOP 3
                </div>
                <div className="space-y-1">
                  {potmNominees.map((cand, idx) => (
                    <div
                      key={cand.playerId}
                      className="text-[11px] tabular-nums"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-4 text-center font-mono text-[10px] font-black shrink-0 ${
                            idx === 0 ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0 ring-1 ring-white/30"
                          style={{ backgroundColor: cand.teamPrimaryColor }}
                        />
                        <span
                          className={`min-w-0 truncate font-bold ${
                            cand.isUserPlayer ? 'text-emerald-300' : 'text-slate-200'
                          }`}
                        >
                          {cand.playerName}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-500 whitespace-nowrap">
                          {cand.teamShortName}
                        </span>
                      </div>
                      {/* v12.91.0 the record sits on its own line, so a long name is never cut on a phone */}
                      <div className="flex items-center justify-between gap-2 pl-[22px] text-[10.5px] text-slate-300 whitespace-nowrap">
                        <span>
                          {cand.intervalGoals}골 {cand.intervalAssists}도움 · 평점{' '}
                          <strong className="text-amber-200">
                            {cand.intervalAvgRating.toFixed(2)}
                          </strong>
                        </span>
                        {/* v12.88 the order is by score (MOM awards + team points count), show it */}
                        <span className="rounded bg-panel px-1 text-[10px] text-slate-400">
                          MOM {cand.intervalMom} · {Math.round(cand.score)}점
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* MOTM Winner Card */}
          <section className="rounded-lg border border-line-strong bg-canvas p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-sky-300 whitespace-nowrap">
                이달의 감독
              </span>
              {motm.isUserTeam && (
                <span className="rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200 whitespace-nowrap">
                  내 팀 수상 · 팀 사기 +1
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: motm.teamPrimaryColor }}
                  />
                  <span className="text-sm font-black text-white truncate">
                    {motm.managerName}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-slate-400 truncate">
                  {motm.teamName}
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-xs font-black text-white whitespace-nowrap">
                  {motm.intervalWins}승 {motm.intervalDraws}무 {motm.intervalLosses}패
                </div>
                <div className="text-[10.5px] font-bold text-emerald-300 whitespace-nowrap">
                  승점 {motm.intervalPoints} · 득실{' '}
                  {motm.intervalGoalDiff >= 0
                    ? `+${motm.intervalGoalDiff}`
                    : motm.intervalGoalDiff}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="modal-footer border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="btn-primary w-full min-h-10 text-sm font-extrabold"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
