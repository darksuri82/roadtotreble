import { ArrowRight, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TOURNEY_THEME_BY_ID } from '../../data/tournamentThemes';
import { findTourneyMatch, getUserTie, TOURNEY_STAGE_LABEL } from '../../engine/mixedTournamentEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import type { MatchResult } from '../../types/league';
import type { TourneyMatchRecord, TourneyRun, TourneyStage } from '../../types/mixedTournament';
import { josa } from '../../utils/josa';
import { ClubTag } from '../common/ClubTag';
import { MatchDetailModal } from '../common/MatchDetailModal';
import { MomNameRating } from '../common/MomNameRating';
import { TourneyMatchDetailModal, TourneyScoreboard, TourneyScorers } from './TourneyMatchDetailModal';
import { getTourneyTeamLabel, tourneyClubsById } from './tourneyTeamLabel';

export interface TourneyResultScreenProps {
  /** the run after the match was written into it */
  run: TourneyRun;
  /** the stage that has just been played */
  stage: TourneyStage;
  /** the full record of the user's match (only in memory, right after the match) */
  result: MatchResult;
  onContinue: () => void;
}

function headline(record: TourneyMatchRecord, opponent: string): string {
  const beat = `${josa(opponent, '을/를')} ${record.stage === 'final' ? '꺾고 우승했습니다' : '이겼습니다'}`;
  if (record.winnerId === USER_CLUB_ID) {
    if (record.penalties) return `승부차기 끝에 ${beat}`;
    return record.extraTime ? `연장 끝에 ${beat}` : beat;
  }
  if (record.penalties) return `승부차기에서 ${opponent}에 졌습니다`;
  return record.extraTime ? `연장에서 ${opponent}에 졌습니다` : `${opponent}에 졌습니다`;
}

function ResultRow({ record, onOpen }: { record: TourneyMatchRecord; onOpen: (record: TourneyMatchRecord) => void }) {
  const side = (id: string) => {
    const team = getTourneyTeamLabel(id, null);
    return (
      <span
        className={`min-w-0 break-keep leading-tight ${
          record.winnerId === id ? 'font-extrabold text-white' : 'font-medium text-slate-500'
        }`}
      >
        {team?.fullName}
      </span>
    );
  };
  const { penalties: pens } = record;
  return (
    <button
      type="button"
      onClick={() => onOpen(record)}
      title="경기 기록 보기"
      className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer transition-colors duration-150 hover:bg-hover"
    >
      <span className="text-right">{side(record.homeId)}</span>
      <span className="flex min-w-12 flex-col items-center tabular-nums">
        <span className="whitespace-nowrap text-sm font-black text-slate-200">
          {record.homeGoals} - {record.awayGoals}
        </span>
        {(pens || record.extraTime) && (
          <span className="whitespace-nowrap text-[11px] font-bold leading-none text-purple-300">
            {pens ? `(${pens.home}-${pens.away})` : '연장'}
          </span>
        )}
      </span>
      <span className="text-left">{side(record.awayId)}</span>
    </button>
  );
}

export function TourneyResultScreen({ run, stage, result, onContinue }: TourneyResultScreenProps) {
  const [fullRecord, setFullRecord] = useState(false);
  const [opened, setOpened] = useState<TourneyMatchRecord | null>(null);
  // the second click of a double click on [경기 스킵] lands here
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(timer);
  }, []);
  const { userClub, manager } = run.squad;
  const record = run.matches.find((m) => m.stage === stage && m.homeId === USER_CLUB_ID);
  if (!record) return null;

  const stageLabel = TOURNEY_STAGE_LABEL[stage];
  const won = record.winnerId === USER_CLUB_ID;
  const isOver = run.status !== 'playing';
  const opponent = getTourneyTeamLabel(record.awayId, userClub)?.fullName ?? '';
  const next = getUserTie(run);
  const clubs = tourneyClubsById(result, record.awayId, userClub);
  const momTeamId = result.playerRatings.find((r) => r.playerId === result.momPlayerId)?.teamId;
  const momClub = momTeamId ? clubs[momTeamId] : undefined;
  const others = Array.from({ length: 8 }, (_, i) => findTourneyMatch(run, stage, i)).filter(
    (m): m is TourneyMatchRecord => m !== null && m !== record,
  );

  return (
    <div className={`space-y-4 ${ready ? '' : 'pointer-events-none'}`}>
      <section
        className={`fade-up space-y-4 rounded-lg border p-4 sm:p-5 ${
          won ? 'border-emerald-400/50 bg-emerald-950/40' : 'border-rose-500/40 bg-rose-950/35'
        }`}
      >
        <div className="text-center">
          <p className={`text-xs font-bold ${won ? 'text-emerald-300' : 'text-rose-300'}`}>
            {TOURNEY_THEME_BY_ID[run.setup.themeId].name} · {stageLabel}
          </p>
          <h2 className="mt-1 break-keep text-xl font-black text-white sm:text-2xl">{headline(record, opponent)}</h2>
          {next && (
            <p className="mt-1 break-keep text-sm text-slate-300">
              {TOURNEY_STAGE_LABEL[next.stage]} 상대는 {next.opponent.club.name}입니다.
            </p>
          )}
        </div>

        <div className="mx-auto max-w-xl space-y-3 rounded-lg border border-line bg-canvas p-3 sm:p-4">
          <TourneyScoreboard record={record} userClub={userClub} userManagerName={manager.name} />
          <TourneyScorers record={record} />
          {result.momPlayerName && (
            <p className="flex flex-wrap items-center justify-center gap-x-1.5 border-t border-line pt-3 text-xs text-amber-200">
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <Star className="h-3.5 w-3.5 shrink-0 fill-current" />
                최우수 선수
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                {momClub && <ClubTag shortName={momClub.shortName} primaryColor={momClub.primaryColor} />}
                <span className="break-keep">
                  <MomNameRating name={result.momPlayerName} rating={result.momRating} />
                </span>
              </span>
            </p>
          )}
        </div>

        <div className="mx-auto grid max-w-xl grid-cols-2 gap-2">
          <button type="button" onClick={() => setFullRecord(true)} className="btn-ghost min-h-11 px-3 text-sm">
            경기 기록
          </button>
          <button type="button" onClick={onContinue} className="btn-primary min-h-11 px-3 text-sm">
            {run.status === 'champion' ? '우승 화면' : isOver ? '결과 보기' : '대진표'}
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </section>

      {others.length > 0 && (
        <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-4">
          <h3 className="hud-title hud-title--gold mb-2 text-sm">{stageLabel} 다른 경기</h3>
          <ul
            className={`grid grid-cols-1 gap-x-4 divide-y divide-line ${
              others.length > 3 ? 'lg:grid-cols-2 lg:divide-y-0' : 'mx-auto max-w-xl'
            }`}
          >
            {others.map((m) => (
              <li key={m.index}>
                <ResultRow record={m} onOpen={setOpened} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {opened && <TourneyMatchDetailModal record={opened} userClub={userClub} onClose={() => setOpened(null)} />}
      {fullRecord && (
        <MatchDetailModal
          // the shared window reads the title from the label and touches no save
          match={{
            ...result,
            competition: 'cup',
            competitionLabel: `${TOURNEY_THEME_BY_ID[run.setup.themeId].name} ${stageLabel}`,
          }}
          clubsById={clubs}
          onClose={() => setFullRecord(false)}
        />
      )}
    </div>
  );
}
