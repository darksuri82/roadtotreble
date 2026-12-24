import { Check, Copy, Dices, Link2, LogOut, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MASTERY_BY_ID, MASTERY_REWARD_KIND_LABEL } from '../../data/masteryCodex';
import { TOURNEY_THEME_BY_ID } from '../../data/tournamentThemes';
import { getMasteryTotals } from '../../engine/masteryEngine';
import { createEmptyMasteryState } from '../../engine/masteryState';
import {
  getChampionId,
  getUserRecords,
  tourneyFinishLabel,
  TOURNEY_STAGE_LABEL,
} from '../../engine/mixedTournamentEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { spokenPlayerName } from '../../engine/tourneyRoundHooks';
import { useGame } from '../../store/GameContext';
import type { MasteryId } from '../../types/mastery';
import type { TourneyMatchRecord, TourneyRun } from '../../types/mixedTournament';
import { buildCupLink } from '../../utils/cupLink';
import { buildCupShareText } from '../../utils/cupShare';
import { josa } from '../../utils/josa';
import { formatManagerTitle } from '../../utils/managerTitle';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { TourneyBracket } from './TourneyBracket';
import { TourneyMatchDetailModal } from './TourneyMatchDetailModal';
import { getTourneyTeamLabel } from './tourneyTeamLabel';
import { useCopyText } from './useCopyText';

export interface TourneyFinishScreenProps {
  /** status 'champion' or 'eliminated' */
  run: TourneyRun;
  /** the same draw again with the same squad */
  onRetry: () => void;
  onNewDraw: () => void;
  onExit: () => void;
}

const NONE: readonly MasteryId[] = [];

/** the paper of the Champions League celebration, fewer pieces and only twice */
const CONFETTI = [
  { left: '7%', delay: '0s', duration: '3.2s', color: '#fbbf24', size: 6 },
  { left: '19%', delay: '0.5s', duration: '3s', color: '#e2e8f0', size: 5 },
  { left: '31%', delay: '0.9s', duration: '3.5s', color: '#fde68a', size: 6 },
  { left: '66%', delay: '0.3s', duration: '3.1s', color: '#34d399', size: 5 },
  { left: '79%', delay: '0.8s', duration: '3.4s', color: '#fbbf24', size: 6 },
  { left: '91%', delay: '0.2s', duration: '3.3s', color: '#fde68a', size: 5 },
] as const;

/** '손흥민 5골', '손흥민 · 케인 각 2골'; more than two men level are counted. */
function topScorerText(records: readonly TourneyMatchRecord[]): string | null {
  const goals = new Map<string, number>();
  for (const s of records.flatMap((m) => m.scorers)) {
    if (s.teamId === USER_CLUB_ID && !s.ownGoal && s.name) goals.set(s.name, (goals.get(s.name) ?? 0) + 1);
  }
  const best = Math.max(0, ...goals.values());
  if (best === 0) return null;
  const level = [...goals].filter(([, n]) => n === best).map(([name]) => name);
  const spoken = level.map(spokenPlayerName);
  // two cards of one man keep the tags that tell them apart
  const names = new Set(spoken).size === spoken.length ? spoken : level;
  if (names.length === 1) return `${names[0]} ${best}골`;
  return `${names.length > 2 ? `${names[0]} 외 ${names.length - 1}명` : names.join(' · ')} 각\u00a0${best}골`;
}

/** '2-1로', '연장 끝에 2-1로', '승부차기 5-4로': the user's score first */
function scoreText(record: TourneyMatchRecord): string {
  const { penalties: pens } = record;
  if (pens) return `승부차기 ${josa(`${pens.home}-${pens.away}`, '으로/로')}`;
  return `${record.extraTime ? '연장 끝에 ' : ''}${josa(`${record.homeGoals}-${record.awayGoals}`, '으로/로')}`;
}

function lossLine(record: TourneyMatchRecord, opponent: string, championId: string | null): string {
  const who = record.stage === 'final' ? `결승에서 ${opponent}` : `${championId === record.awayId ? '우승한 ' : ''}${opponent}`;
  return `${who}에 ${scoreText(record)} 졌습니다.`;
}

function Journey({ run, onOpen }: { run: TourneyRun; onOpen: (record: TourneyMatchRecord) => void }) {
  const records = getUserRecords(run);
  const top = topScorerText(records);
  return (
    <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="hud-title hud-title--gold text-sm">내 경기</h3>
        {top && (
          <p className="break-keep text-xs text-slate-400">
            최다 득점 <span className="font-bold text-slate-100">{top}</span>
          </p>
        )}
      </div>
      <ul className="divide-y divide-line">
        {records.map((m) => {
          const team = getTourneyTeamLabel(m.awayId, null);
          const won = m.winnerId === USER_CLUB_ID;
          if (!team) return null;
          return (
            <li key={m.stage}>
              <button
                type="button"
                onClick={() => onOpen(m)}
                title="경기 기록 보기"
                className="flex min-h-11 w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-xs cursor-pointer transition-colors duration-150 hover:bg-hover"
              >
                <span className="w-7 shrink-0 font-bold text-slate-400">{TOURNEY_STAGE_LABEL[m.stage]}</span>
                <JerseySvg {...team.kit} size={20} />
                <span className="min-w-0 flex-1 break-keep font-bold leading-tight text-slate-100">
                  {team.season && <span className="whitespace-nowrap tabular-nums">{team.season}</span>} {team.name}
                </span>
                <span className={`hud-chip shrink-0 px-1 ${team.chipClass}`}>{team.chip}</span>
                <span className="flex w-12 shrink-0 flex-col items-end tabular-nums">
                  <span className={`text-sm font-black leading-tight ${won ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {m.homeGoals} - {m.awayGoals}
                  </span>
                  {(m.penalties || m.extraTime) && (
                    <span className="text-[11px] font-bold leading-none text-purple-300">
                      {m.penalties ? `(${m.penalties.home}-${m.penalties.away})` : '연장'}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Masteries({ unlocked }: { unlocked: readonly MasteryId[] }) {
  const { legacyState, openLegacyModal } = useGame();
  const totals = getMasteryTotals(legacyState.mastery ?? createEmptyMasteryState());
  return (
    <section className="flex flex-col rounded-lg border border-line bg-panel p-3.5 sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="hud-title hud-title--gold text-sm">마스터리</h3>
        <span className="shrink-0 text-xs font-bold tabular-nums text-slate-300">
          {totals.unlocked}/{totals.total}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-hover">
        <div className="h-full bg-amber-400" style={{ width: `${totals.percent}%` }} />
      </div>
      {unlocked.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {unlocked.map((id) => {
            const { title, condition, reward } = MASTERY_BY_ID[id];
            return (
              <li key={id} className="rounded-md border border-amber-400/35 bg-amber-500/[0.07] px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="break-keep text-sm font-extrabold text-white">{title}</span>
                  <span className="hud-chip border-amber-400/40 bg-amber-500/15 text-amber-300">새로 달성</span>
                </div>
                <p className="mt-0.5 break-keep text-[11px] text-slate-400">{condition}</p>
                {reward && (
                  <p className="mt-1 break-keep text-xs font-bold text-amber-200">
                    {MASTERY_REWARD_KIND_LABEL[reward.kind]} · {reward.label}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={() => openLegacyModal('mastery')}
        className="btn-ghost mt-3 min-h-10 w-full border-amber-400/45 px-4 text-xs text-amber-200 hover:bg-amber-500/10"
      >
        마스터리 도감
      </button>
    </section>
  );
}

function Actions({ run, onRetry, onNewDraw, onExit }: TourneyFinishScreenProps) {
  const { copiedKey, copy } = useCopyText();
  const champion = run.status === 'champion';
  const label = (key: string, text: string, Icon: typeof Copy) => (
    <>
      {copiedKey === key ? <Check className="h-4 w-4 shrink-0 text-emerald-300" /> : <Icon className="h-4 w-4 shrink-0" />}
      {copiedKey === key ? '복사됨' : text}
    </>
  );
  // one solid button: a won draw is done, a lost one is worth another go
  const again = (
    <button
      key="retry"
      type="button"
      onClick={onRetry}
      className={`${champion ? 'btn-ghost' : 'btn-primary'} min-h-11 px-3 text-sm`}
    >
      <RotateCcw className="h-4 w-4 shrink-0" />
      다시 도전
    </button>
  );
  const fresh = (
    <button
      key="new"
      type="button"
      onClick={onNewDraw}
      className={`${champion ? 'btn-primary' : 'btn-ghost'} min-h-11 px-3 text-sm`}
    >
      <Dices className="h-4 w-4 shrink-0" />새 대진
    </button>
  );
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-2">
      {champion ? [fresh, again] : [again, fresh]}
      <button
        type="button"
        onClick={() => void copy('result', buildCupShareText(run, window.location.href))}
        className="btn-ghost min-h-11 px-3 text-xs"
      >
        {label('result', '결과 복사', Copy)}
      </button>
      <button
        type="button"
        onClick={() => void copy('link', buildCupLink(run.setup, window.location.href))}
        className="btn-ghost min-h-11 px-3 text-xs"
      >
        {label('link', '대진 링크 복사', Link2)}
      </button>
      <button type="button" onClick={onExit} className="btn-ghost col-span-2 min-h-11 px-3 text-xs">
        <LogOut className="h-4 w-4 shrink-0" />
        나가기
      </button>
    </div>
  );
}

function ChampionHead({ run }: { run: TourneyRun }) {
  const { userClub, manager } = run.squad;
  const final = getUserRecords(run).at(-1);
  const beaten = final ? getTourneyTeamLabel(final.awayId, userClub)?.fullName : null;
  return (
    <>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {CONFETTI.map((c) => (
          <span
            key={c.left}
            className="ucl-confetti-piece absolute -top-3 rounded-xs"
            style={{
              left: c.left,
              width: c.size,
              height: c.size * 1.4,
              backgroundColor: c.color,
              animationDelay: c.delay,
              animationDuration: c.duration,
              animationIterationCount: 2,
            }}
          />
        ))}
      </div>
      <div className="stagger-in relative">
        <p className="text-xs font-bold text-amber-300">{TOURNEY_THEME_BY_ID[run.setup.themeId].name}</p>
        <h2 className="font-display mt-1 break-keep text-3xl font-bold tracking-tight text-white sm:text-4xl">
          {userClub.name} 우승
        </h2>
        {final && beaten && (
          <p className="mt-2 break-keep text-xs tabular-nums text-slate-300 sm:text-sm">
            결승에서 {josa(beaten, '을/를')} {scoreText(final)} 이겼습니다.
          </p>
        )}
        {/* names sit in a row of their own, so a two-line club name does not lift its box */}
        <div className="mx-auto mt-5 grid max-w-md grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end justify-items-center gap-x-1 gap-y-1.5 sm:gap-x-2">
          <div className="flex h-[94px] w-[76px] items-center justify-center rounded-lg border border-line bg-canvas sm:w-[84px]">
            <PixelManagerAvatar
              avatar={manager.avatar}
              clubPrimaryColor={userClub.primaryColor}
              clubSecondaryColor={userClub.secondaryColor}
              size={48}
            />
          </div>
          <div className="sheen-sweep rounded-lg border border-amber-400/40 bg-amber-500/10 px-1 py-3 sm:px-6 sm:py-4">
            <PixelRelicSvg id="mixed_cup_trophy" size={120} className="pixel-float h-auto w-24 sm:w-[120px]" />
          </div>
          <div className="flex h-[94px] w-[76px] items-center justify-center rounded-lg border border-line bg-canvas sm:w-[84px]">
            <JerseySvg
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              pattern={userClub.pattern}
              label={userClub.shortName}
              size={58}
            />
          </div>
          <span className="max-w-full self-start break-keep wrap-break-word text-[11px] font-bold leading-snug text-slate-300">
            {formatManagerTitle(manager.name)}
          </span>
          <span className="col-start-3 max-w-full self-start break-keep wrap-break-word text-[11px] font-bold leading-snug text-emerald-300">
            {userClub.name}
          </span>
        </div>
      </div>
    </>
  );
}

function EliminatedHead({ run }: { run: TourneyRun }) {
  const { userClub } = run.squad;
  const last = getUserRecords(run).at(-1);
  const championId = getChampionId(run);
  const champion = championId ? getTourneyTeamLabel(championId, userClub) : null;
  const opponent = last ? getTourneyTeamLabel(last.awayId, userClub) : null;
  return (
    <div>
      <p className="text-xs font-bold text-slate-400">{TOURNEY_THEME_BY_ID[run.setup.themeId].name}</p>
      <h2 className="font-display mt-1 break-keep text-2xl font-bold tracking-tight text-white sm:text-3xl">
        {userClub.name} {tourneyFinishLabel(run)}
      </h2>
      {last && opponent && (
        <p className="mt-2 break-keep text-sm tabular-nums text-slate-300">
          {lossLine(last, opponent.fullName, championId)}
        </p>
      )}
      {champion && (
        <div className="mx-auto mt-4 flex w-fit max-w-full items-center gap-3 rounded-lg border border-line bg-canvas px-4 py-2.5 text-left">
          <PixelRelicSvg id="mixed_cup_trophy" size={48} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-amber-300">우승</p>
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-extrabold text-white">
              {champion.season && <span className="tabular-nums">{champion.season}</span>}
              <span className="break-keep">{champion.name}</span>
              <span className={`hud-chip ${champion.chipClass}`}>{champion.chip}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** v14.0 the end of a run: the cup, or how far it went and who took it. */
export function TourneyFinishScreen({ run, onRetry, onNewDraw, onExit }: TourneyFinishScreenProps) {
  const { dismissMasteryToast } = useGame();
  const [opened, setOpened] = useState<TourneyMatchRecord | null>(null);
  // the second tap of a double tap on the result card must not throw the run away
  const [ready, setReady] = useState(false);
  const unlocked = run.unlocked ?? NONE;

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(timer);
  }, []);

  // what is listed here needs no toast after the tournament closes
  useEffect(() => {
    if (unlocked.length === 0) return;
    const timer = window.setTimeout(() => unlocked.forEach(dismissMasteryToast), 0);
    return () => window.clearTimeout(timer);
  }, [unlocked, dismissMasteryToast]);

  const champion = run.status === 'champion';
  const { userClub, manager } = run.squad;
  return (
    <div className={`space-y-4 ${ready ? '' : 'pointer-events-none'}`}>
      <section
        className={`relative space-y-5 overflow-hidden rounded-lg border bg-panel p-4 text-center sm:p-6 ${
          champion ? 'border-amber-400/45' : 'border-line'
        }`}
      >
        {champion ? <ChampionHead run={run} /> : <EliminatedHead run={run} />}
        <Actions run={run} onRetry={onRetry} onNewDraw={onNewDraw} onExit={onExit} />
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Journey run={run} onOpen={setOpened} />
        <Masteries unlocked={unlocked} />
      </div>

      <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-4">
        <h3 className="hud-title hud-title--gold mb-3 text-sm">대진표</h3>
        <TourneyBracket
          slots={run.slots}
          matches={run.matches}
          userClub={userClub}
          currentStage={null}
          userManagerName={manager.name}
        />
      </section>

      {opened && (
        <TourneyMatchDetailModal
          record={opened}
          userClub={userClub}
          userManagerName={manager.name}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
