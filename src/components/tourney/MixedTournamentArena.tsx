import { ArrowLeft, Swords } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getClubManager } from '../../data/aiManagers';
import { formatFormationShort } from '../../data/formations';
import { TOURNEY_THEME_BY_ID, TOURNEY_THEMES } from '../../data/tournamentThemes';
import { createLiveMatchSeed } from '../../engine/matchSeed';
import {
  createTourneyRun,
  createTourneySetup,
  ERA_CORRECTION,
  finishUserTie,
  getUserTie,
  getWeeklyTourney,
  HISTORICAL_CORRECTION,
  toMasteryCupRun,
  TOURNEY_STAGE_LABEL,
} from '../../engine/mixedTournamentEngine';
import { clearTourneyRun, loadTourneyRun, storeTourneyRun } from '../../engine/mixedTournamentSave';
import { TACTICS } from '../../engine/tacticEngine';
import { getKstWeekStartKey } from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import type { MatchResult } from '../../types/league';
import type { TourneyRun, TourneySetup, TourneySquad, TourneyStage } from '../../types/mixedTournament';
import { formatCupCode } from '../../utils/cupLink';
import { formatManagerTitle } from '../../utils/managerTitle';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { SaveStatusToast } from '../common/SaveStatusToast';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { TourneyBracket } from './TourneyBracket';
import { TourneyDraftStage } from './TourneyDraftStage';
import { TourneyFinishScreen } from './TourneyFinishScreen';
import { TourneyLobby } from './TourneyLobby';
import type { TourneyDraw } from './TourneyLobby';
import { TourneyMatchRoom } from './TourneyMatchRoom';
import { TourneyResultScreen } from './TourneyResultScreen';
import { clearTourneyDraft, createTourneySeed, loadTourneyDraft } from './tourneySquad';
import { TourneySquadSelect } from './TourneySquadSelect';
import { getTourneyTeamLabel } from './tourneyTeamLabel';

type ArenaStage = 'lobby' | 'squad' | 'draft' | 'bracket' | 'match' | 'result' | 'finish';

const RULES = [
  '16강부터 결승까지 네 경기 모두 중립 구장 단판입니다. 비기면 연장과 승부차기로 갑니다.',
  `이 토너먼트에서만 공격, 중원, 수비가 역대 팀은 ${HISTORICAL_CORRECTION}, 연도별 베스트 11은 ${ERA_CORRECTION} 낮습니다.`,
  '중심축, 개별 역할, 키커, 팀 스타일은 시즌과 똑같이 쓰고 대회가 끝날 때까지 남습니다. 시즌의 설정은 바뀌지 않습니다.',
  '코드가 같으면 상대, 자리, 다른 경기 결과가 모두 같습니다. 내 경기는 실황으로 볼 때와 건너뛸 때 결과가 다를 수 있습니다.',
];

/** A shared link always opens the lobby; otherwise a match in progress or a finished run comes back first. */
function openingStage(run: TourneyRun | null, hasLink: boolean): ArenaStage {
  if (!run || hasLink) return 'lobby';
  if (run.status !== 'playing') return 'finish';
  return run.live ? 'match' : 'lobby';
}

/** After this week's draw is won or lost, [새 대진] goes on to the theme after it. */
function nextDraw(run: TourneyRun, weekKey: string, weeklyWon: boolean): TourneyDraw {
  const weekly = getWeeklyTourney(weekKey);
  if (!weeklyWon && formatCupCode(run.setup) !== formatCupCode(weekly)) return { ...weekly, shared: false };
  const at = TOURNEY_THEMES.findIndex((t) => t.id === run.setup.themeId);
  const themeId = TOURNEY_THEMES[(at + 1) % TOURNEY_THEMES.length].id;
  return { themeId, seed: createTourneySeed(), shared: false };
}

function NextTieCard({ run, onPrepare }: { run: TourneyRun; onPrepare: () => void }) {
  const tie = getUserTie(run);
  if (!tie) return null;
  const { club, starters } = tie.opponent;
  const label = getTourneyTeamLabel(tie.opponent.id, null);
  const stars = [...starters].sort((a, b) => b.ovr - a.ovr).slice(0, 3);
  return (
    <section id="tourney-next-tie" className="space-y-3 rounded-lg border border-amber-500/40 bg-panel p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <JerseySvg
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            pattern={club.pattern}
            label={club.shortName}
            size={48}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="hud-chip border-amber-400/35 bg-amber-500/15 text-amber-300">
                {TOURNEY_STAGE_LABEL[tie.stage]} 상대
              </span>
              {label && <span className={`hud-chip ${label.chipClass}`}>{label.chip}</span>}
            </div>
            <h2 className="mt-1 text-base font-black leading-tight text-white break-keep sm:text-lg">{club.name}</h2>
            <p className="mt-0.5 text-[11px] text-slate-400 break-keep tabular-nums">
              {formatManagerTitle(getClubManager(club).name)} · {formatFormationShort(club.formation)} ·{' '}
              {TACTICS[club.defaultTactic].shortName}
              <span className="hidden sm:inline"> · </span>
              <span className="block sm:inline">
                선발 OVR <strong className="text-slate-200">{formatDecimal1(starterAverageOvr(starters))}</strong>
              </span>
            </p>
            <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-[11px] text-slate-500 tabular-nums">
              {stars.map((p) => (
                <span key={p.id} className="whitespace-nowrap">
                  {p.name} {p.ovr}
                </span>
              ))}
            </p>
          </div>
        </div>
        <button
          id="tourney-prepare-btn"
          type="button"
          onClick={onPrepare}
          className="btn-primary min-h-11 w-full shrink-0 px-6 py-2.5 text-sm sm:w-auto"
        >
          <Swords className="h-4 w-4 shrink-0" />
          경기 준비
        </button>
      </div>
    </section>
  );
}

/**
 * v14.0 the 16-team tournament from the draw to the last match. The run lives in its own save slot; the
 * career, the story, the rankings and the Dream Match records are never written from here.
 */
export function MixedTournamentArena() {
  const {
    mixedTourneyCode,
    consumeMixedTourneyCode,
    closeMixedTourney,
    recordMixedTourneyRun,
    legacyState,
    saveFailed,
    dismissSaveFailed,
  } = useGame();
  const [run, setRun] = useState<TourneyRun | null>(() => loadTourneyRun());
  // picks left behind by a reload
  const [draftSetup] = useState(() => (mixedTourneyCode ? null : (loadTourneyDraft()?.setup ?? null)));
  const [stage, setStage] = useState<ArenaStage>(() =>
    draftSetup ? 'draft' : openingStage(run, mixedTourneyCode !== null),
  );
  const [weekKey] = useState(() => getKstWeekStartKey());
  const [draw, setDraw] = useState<TourneyDraw>(() =>
    mixedTourneyCode ? { ...mixedTourneyCode, shared: true } : { ...getWeeklyTourney(weekKey), shared: false },
  );
  const [setup, setSetup] = useState<TourneySetup | null>(draftSetup);
  const [lastMatch, setLastMatch] = useState<{ stage: TourneyStage; result: MatchResult } | null>(null);
  const [draftHasPicks, setDraftHasPicks] = useState(draftSetup !== null);
  const [saveNotice, setSaveNotice] = useState<'none' | 'open' | 'dismissed'>('none');
  // the match room may hand over a line-up and a result in the same click
  const latestRun = useRef(run);
  const cupFacts = legacyState.mastery?.facts.cup;

  // the shared draw is on the table now; the next visit starts with this week's draw again
  useEffect(() => {
    if (!mixedTourneyCode) return;
    const timer = window.setTimeout(consumeMixedTourneyCode, 0);
    return () => window.clearTimeout(timer);
  }, [mixedTourneyCode, consumeMixedTourneyCode]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [stage]);

  const commitRun = useCallback((next: TourneyRun) => {
    latestRun.current = next;
    setRun(next);
    const stored = storeTourneyRun(next);
    setSaveNotice((prev) => (stored ? 'none' : prev === 'none' ? 'open' : prev));
  }, []);

  /** Counts a run for the codex and keeps the goals it reached with the run, for the finish screen. */
  const recordFinished = useCallback(
    (over: TourneyRun) => {
      const finished = toMasteryCupRun(over);
      const kept = over.unlocked ?? [];
      const added = finished ? recordMixedTourneyRun(finished).filter((id) => !kept.includes(id)) : [];
      if (added.length > 0) commitRun({ ...over, unlocked: [...kept, ...added] });
    },
    [commitRun, recordMixedTourneyRun],
  );

  // a run that ended just before a reload still reaches the codex; a run already counted changes nothing
  useEffect(() => {
    if (!run || run.status === 'playing') return;
    const timer = window.setTimeout(() => recordFinished(run), 0);
    return () => window.clearTimeout(timer);
  }, [run, recordFinished]);

  const dropRun = () => {
    // another tab may have started a run of its own since
    if (loadTourneyRun()?.runId === run?.runId) clearTourneyRun();
    latestRun.current = null;
    setRun(null);
    setLastMatch(null);
  };

  const startRun = (squad: TourneySquad) => {
    if (!setup) return;
    // the wins of a run that is given up still count
    const replaced = latestRun.current;
    const given = replaced && replaced.matches.length > 0 ? toMasteryCupRun(replaced, true) : null;
    if (given) recordMixedTourneyRun(given);
    clearTourneyDraft();
    setLastMatch(null);
    setDraftHasPicks(false);
    commitRun(createTourneyRun({ setup, squad, runId: createLiveMatchSeed() }));
    setStage('bracket');
  };

  const retryRun = () => {
    if (!run) return;
    setLastMatch(null);
    commitRun(
      createTourneyRun({
        setup: run.setup,
        squad: run.squad,
        runId: createLiveMatchSeed(),
        attempt: run.attempt + 1,
      }),
    );
    setStage('bracket');
  };

  const finishMatch = (result: MatchResult) => {
    const before = latestRun.current;
    if (!before) return;
    const next = finishUserTie(before, result);
    if (next === before) return;
    commitRun(next);
    recordFinished(next);
    setLastMatch({ stage: before.stage, result });
    setStage('result');
  };

  const leaveDraft = () => {
    clearTourneyDraft();
    closeMixedTourney();
  };

  const leaveFinished = () => {
    dropRun();
    closeMixedTourney();
  };

  const playing = run?.status === 'playing' ? run : null;

  // the broadcast fills the screen by itself
  const showHeader = !(stage === 'match' && run?.live);
  const exitCls = 'btn-ghost min-h-9 px-3 py-1.5 text-xs';
  const exitLabel = (
    <>
      <ArrowLeft className="h-3.5 w-3.5 text-slate-400" />
      <span>나가기</span>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-4">
      {showHeader && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-panel px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="hud-title hud-title--gold text-base sm:text-lg">16강 토너먼트</h1>
              <InfoHelpButton
                title="16강 토너먼트"
                align="left"
                items={RULES}
                guideTab="legacy"
                guideSection="guide-legacy-hof"
              />
            </div>
            <p className="mt-0.5 pl-2.5 text-[11px] text-slate-500 break-keep">진행 중인 시즌에는 영향이 없습니다</p>
          </div>
          {/* the finish screen has its own way out */}
          {stage === 'draft' && draftHasPicks ? (
            <TwoTapConfirmButton
              onConfirm={leaveDraft}
              confirmLabel="뽑은 팀 버리고 나가기"
              className={`${exitCls} ml-auto`}
            >
              {exitLabel}
            </TwoTapConfirmButton>
          ) : (
            stage !== 'finish' && (
              <button type="button" onClick={closeMixedTourney} className={`${exitCls} ml-auto`}>
                {exitLabel}
              </button>
            )
          )}
        </div>
      )}

      {stage === 'lobby' && (
        <TourneyLobby
          draw={draw}
          weekKey={weekKey}
          savedRun={playing}
          wonThemes={cupFacts?.titleThemes ?? []}
          onPickDraw={setDraw}
          onResume={() => {
            clearTourneyDraft();
            setStage(playing?.live ? 'match' : 'bracket');
          }}
          onStart={() => {
            const next = createTourneySetup(draw, getKstWeekStartKey(), draw.shared);
            const kept = loadTourneyDraft();
            if (kept && formatCupCode(kept.setup) !== formatCupCode(next)) clearTourneyDraft();
            setSetup(next);
            setStage('squad');
          }}
        />
      )}

      {stage === 'squad' && setup && (
        <TourneySquadSelect
          setup={setup}
          onPick={startRun}
          onDraft={() => {
            setDraftHasPicks(loadTourneyDraft() !== null);
            setStage('draft');
          }}
          onBack={() => setStage('lobby')}
        />
      )}

      {stage === 'draft' && setup && (
        <TourneyDraftStage
          setup={setup}
          onDone={startRun}
          onBack={() => setStage('squad')}
          onPickedChange={setDraftHasPicks}
        />
      )}

      {stage === 'bracket' && playing && (
        <div className="space-y-4">
          <NextTieCard run={playing} onPrepare={() => setStage('match')} />
          <section className="space-y-3 rounded-lg border border-line bg-panel p-3.5 sm:p-4">
            <h2 className="hud-title hud-title--gold text-sm">{TOURNEY_THEME_BY_ID[playing.setup.themeId].name}</h2>
            <TourneyBracket
              slots={playing.slots}
              matches={playing.matches}
              userClub={playing.squad.userClub}
              userManagerName={playing.squad.manager.name}
              currentStage={playing.stage}
            />
          </section>
        </div>
      )}

      {stage === 'match' && playing && (
        <TourneyMatchRoom
          run={playing}
          onChange={commitRun}
          onFinish={finishMatch}
          onBack={() => setStage('bracket')}
        />
      )}

      {stage === 'result' && run && lastMatch && (
        <TourneyResultScreen
          run={run}
          stage={lastMatch.stage}
          result={lastMatch.result}
          onContinue={() => setStage(run.status === 'playing' ? 'bracket' : 'finish')}
        />
      )}

      {stage === 'finish' && run && !playing && (
        <TourneyFinishScreen
          run={run}
          onRetry={retryRun}
          onNewDraw={() => {
            setDraw(nextDraw(run, weekKey, cupFacts?.weeklyTitleWeeks.includes(weekKey) ?? false));
            dropRun();
            setStage('lobby');
          }}
          onExit={leaveFinished}
        />
      )}

      <SaveStatusToast
        open={saveNotice === 'open' || saveFailed}
        onDismiss={() => {
          setSaveNotice('dismissed');
          dismissSaveFailed();
        }}
      />
    </div>
  );
}
