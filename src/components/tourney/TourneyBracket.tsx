import { useState } from 'react';
import { findTourneyMatch, getStagePairs, TOURNEY_STAGE_LABEL, TOURNEY_STAGES } from '../../engine/mixedTournamentEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import type { UserClubProfile } from '../../types/game';
import type { TourneyMatchRecord, TourneyStage } from '../../types/mixedTournament';
import { JerseySvg } from '../common/JerseySvg';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { TourneyMatchDetailModal } from './TourneyMatchDetailModal';
import { getTourneyTeamLabel, tourneyDecidedText } from './tourneyTeamLabel';

export interface TourneyBracketProps {
  /** sixteen ids in bracket order, 'user-club' for the user */
  slots: readonly string[];
  matches: readonly TourneyMatchRecord[];
  /** null in the lobby preview: the user's place reads '내 팀' */
  userClub: UserClubProfile | null;
  /** the stage about to be played; null when the run is over or not started */
  currentStage: TourneyStage | null;
  /** written in the match window next to the user's club; left out when unknown */
  userManagerName?: string | null;
}

interface TieView {
  stage: TourneyStage;
  index: number;
  /** upper slot first; null while nobody has got there */
  ids: readonly [string | null, string | null];
  record: TourneyMatchRecord | null;
  hasUser: boolean;
}

/** room for a card whose two names both take two lines */
const SLOT_H = 80;
const TREE_H = SLOT_H * 8;
const LINK_W = 28;

function TeamRow({
  id,
  record,
  userClub,
}: {
  id: string | null;
  record: TourneyMatchRecord | null;
  userClub: UserClubProfile | null;
}) {
  const team = id ? getTourneyTeamLabel(id, userClub) : null;
  if (!id || !team) {
    return (
      <span className="flex min-h-[29px] items-center gap-1.5 px-2 py-1 text-xs text-slate-600">
        <span className="h-4 w-4 shrink-0" />
        <span aria-label="미정">-</span>
      </span>
    );
  }
  const isUser = id === USER_CLUB_ID;
  const won = record?.winnerId === id;
  const lost = Boolean(record) && !won;
  const goals = record ? (record.homeId === id ? record.homeGoals : record.awayGoals) : null;
  // how the tie was settled stands on the winner's line, the winner's kicks first
  const pens = record?.penalties;
  const settled = !won
    ? null
    : pens
      ? `(${Math.max(pens.home, pens.away)}-${Math.min(pens.home, pens.away)})`
      : record?.extraTime
        ? '연장'
        : null;
  return (
    <span
      className={`flex min-h-[29px] items-center gap-1.5 px-2 py-1 text-xs leading-tight lg:text-[11px] ${
        isUser ? 'bg-emerald-500/10' : won ? 'bg-slate-400/8' : ''
      }`}
    >
      <JerseySvg {...team.kit} size={16} />
      <span
        className={`min-w-0 flex-1 break-keep ${
          isUser
            ? `font-extrabold ${lost ? 'text-emerald-300/70' : 'text-emerald-300'}`
            : won
              ? 'font-extrabold text-white'
              : lost
                ? 'font-medium text-slate-500'
                : 'font-semibold text-slate-200'
        }`}
      >
        {team.season && <span className="whitespace-nowrap tabular-nums">{team.season}</span>} {team.name}
      </span>
      {(!isUser || userClub) && (
        <span className={`hud-chip shrink-0 px-1 ${team.chipClass} ${lost ? 'opacity-55' : ''}`}>{team.chip}</span>
      )}
      {settled && (
        <span className="shrink-0 whitespace-nowrap text-[11px] font-bold tabular-nums text-purple-300">{settled}</span>
      )}
      <span
        className={`w-4 shrink-0 text-right text-[13px] font-black tabular-nums ${
          won ? 'text-amber-300' : 'text-slate-500'
        }`}
      >
        {goals ?? '-'}
      </span>
    </span>
  );
}

function TieCard({
  tie,
  userClub,
  isNext,
  onOpen,
}: {
  tie: TieView;
  userClub: UserClubProfile | null;
  isNext: boolean;
  onOpen: (record: TourneyMatchRecord) => void;
}) {
  const { ids, record } = tie;
  const frame = `block w-full overflow-hidden rounded-md border text-left ${
    !ids[0] && !ids[1]
      ? 'border-dashed border-line'
      : tie.hasUser
        ? `${isNext ? 'border-emerald-400' : 'border-emerald-500/50'} bg-raised`
        : 'border-line bg-raised'
  }`;
  const rows = (
    <>
      <TeamRow id={ids[0]} record={record} userClub={userClub} />
      <span className="block h-px bg-line" />
      <TeamRow id={ids[1]} record={record} userClub={userClub} />
    </>
  );
  if (!record) return <div className={frame}>{rows}</div>;
  const nameOf = (id: string) => getTourneyTeamLabel(id, userClub)?.fullName ?? '';
  const upperIsHome = record.homeId === ids[0];
  const goals = upperIsHome ? [record.homeGoals, record.awayGoals] : [record.awayGoals, record.homeGoals];
  const pens = record.penalties;
  const decided = tourneyDecidedText(
    upperIsHome || !pens ? record : { ...record, penalties: { home: pens.away, away: pens.home } },
  );
  return (
    <button
      type="button"
      onClick={() => onOpen(record)}
      title="경기 기록 보기"
      aria-label={`${TOURNEY_STAGE_LABEL[tie.stage]} ${nameOf(ids[0] ?? '')} ${goals[0]} 대 ${goals[1]} ${nameOf(ids[1] ?? '')}${decided ? ` (${decided})` : ''} 경기 기록`}
      className={`${frame} cursor-pointer transition-colors duration-150 hover:border-amber-400/55 hover:bg-hover`}
    >
      {rows}
    </button>
  );
}

/** The lines from one column to the next; the user's road so far is drawn over them in emerald. */
function TreeLinks({ from }: { from: readonly TieView[] }) {
  const step = TREE_H / from.length;
  const mid = LINK_W / 2;
  const elbow = (i: number) => {
    const y = (i + 0.5) * step;
    const out = (Math.floor(i / 2) + 0.5) * step * 2;
    return `M0 ${y}H${mid}V${out}H${LINK_W}`;
  };
  const road = from.find((t) => t.record?.winnerId === USER_CLUB_ID);
  return (
    <svg
      width={LINK_W}
      height={TREE_H}
      viewBox={`0 0 ${LINK_W} ${TREE_H}`}
      className="shrink-0"
      fill="none"
      strokeWidth={1.5}
      aria-hidden="true"
    >
      <path d={from.map((t) => elbow(t.index)).join('')} stroke="rgba(148, 163, 184, 0.34)" />
      {road && <path d={elbow(road.index)} stroke="#34d399" strokeWidth={2} />}
    </svg>
  );
}

function ChampionMark({ id, userClub }: { id: string | null; userClub: UserClubProfile | null }) {
  const champion = id ? getTourneyTeamLabel(id, userClub) : null;
  return (
    <div className="flex flex-col items-center text-center">
      <PixelRelicSvg id="mixed_cup_trophy" size={72} />
      {champion && (
        <>
          <span className="mt-1.5 text-[11px] font-bold text-amber-300">우승</span>
          <span
            className={`break-keep text-sm font-black leading-tight ${
              id === USER_CLUB_ID ? 'text-emerald-300' : 'text-white'
            }`}
          >
            {champion.fullName}
          </span>
        </>
      )}
    </div>
  );
}

export function TourneyBracket({ slots, matches, userClub, currentStage, userManagerName }: TourneyBracketProps) {
  const [opened, setOpened] = useState<TourneyMatchRecord | null>(null);
  // a tab picked by hand lasts until the next stage begins
  const [picked, setPicked] = useState<{ tab: TourneyStage; during: TourneyStage | null } | null>(null);

  const run = { slots: [...slots], matches: [...matches] };
  const userSlot = Math.max(0, slots.indexOf(USER_CLUB_ID));
  const stages = TOURNEY_STAGES.map((stage, depth) => ({
    stage,
    /** the user's place in this stage, kept after the user is out: the phone list starts here */
    userIndex: userSlot >> (depth + 1),
    ties: getStagePairs(run, stage).map((ids, index): TieView => ({
      stage,
      index,
      ids,
      record: findTourneyMatch(run, stage, index),
      hasUser: ids.includes(USER_CLUB_ID),
    })),
  }));
  const championId = stages[3].ties[0].record?.winnerId ?? null;
  const isPreview = matches.length === 0 && currentStage === null;
  const tab = picked && picked.during === currentStage ? picked.tab : (currentStage ?? (championId ? 'final' : 'r16'));
  const shown = stages.find((s) => s.stage === tab) ?? stages[0];
  // swapping halves leaves a bracket the same: the user's tie comes first, then the ones that lead to it
  const listed = shown.ties.map((_, i) => shown.ties[i ^ shown.userIndex]);
  const groups = Array.from({ length: Math.ceil(listed.length / 2) }, (_, i) => listed.slice(i * 2, i * 2 + 2));

  const card = (tie: TieView) => (
    <TieCard tie={tie} userClub={userClub} isNext={tie.hasUser && tie.stage === currentStage} onOpen={setOpened} />
  );

  return (
    <div className="min-w-0">
      {/* phones and small tablets: one stage at a time, the user's tie on top */}
      <div className="space-y-3 lg:hidden">
        {!isPreview && (
          <SegmentedTabs<TourneyStage>
            ariaLabel="라운드"
            variant="underline"
            tone="amber"
            items={TOURNEY_STAGES.map((stage) => ({
              id: stage,
              label: TOURNEY_STAGE_LABEL[stage],
              badge:
                stage === currentStage ? (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                ) : undefined,
            }))}
            value={tab}
            onChange={(next) => setPicked({ tab: next, during: currentStage })}
          />
        )}
        {tab === 'final' && !isPreview && <ChampionMark id={championId} userClub={userClub} />}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {groups.map((pair) => (
            <li
              key={pair[0].index}
              className={`relative space-y-1.5 ${pair.length > 1 ? 'pr-3.5' : 'sm:col-span-2 sm:mx-auto sm:w-full sm:max-w-md'}`}
            >
              {pair.map((tie) => (
                <div key={tie.index}>{card(tie)}</div>
              ))}
              {pair.length > 1 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1/4 right-0 top-1/4 w-2.5 rounded-r-sm border-y border-r border-line-strong"
                />
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* desktop: the whole tree, left to right */}
      <div className="hidden lg:block">
        <div className="mb-2 flex items-center border-b border-line pb-2">
          {stages.map(({ stage }, i) => (
            <div key={stage} className="contents">
              {i > 0 && <span className="shrink-0" style={{ width: LINK_W }} />}
              <span
                className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 text-xs font-bold ${
                  stage === currentStage ? 'text-emerald-300' : stage === 'final' ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {TOURNEY_STAGE_LABEL[stage]}
                {stage === currentStage && (
                  <span className="hud-chip border-emerald-500/45 bg-emerald-500/15 text-emerald-300">진행 중</span>
                )}
              </span>
            </div>
          ))}
        </div>
        <div className="flex" style={{ height: TREE_H }}>
          {stages.map(({ stage, ties }, i) => (
            <div key={stage} className="contents">
              {i > 0 && <TreeLinks from={stages[i - 1].ties} />}
              {stage === 'final' ? (
                <div className="grid min-w-0 flex-1 grid-rows-[1fr_auto_1fr]">
                  <div className="flex items-end justify-center pb-4">
                    <ChampionMark id={championId} userClub={userClub} />
                  </div>
                  {card(ties[0])}
                </div>
              ) : (
                <div className="flex min-w-0 flex-1 flex-col">
                  {ties.map((tie) => (
                    <div key={tie.index} className="flex min-h-0 flex-1 items-center">
                      {card(tie)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {opened && (
        <TourneyMatchDetailModal
          record={opened}
          userClub={userClub}
          userManagerName={userManagerName}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  );
}
