import {
  ArrowRight,
  ArrowUpDown,
  Crown,
  Diamond,
  Flame,
  Hourglass,
  LayoutGrid,
  Swords,
  X,
} from 'lucide-react';
import { SwipeTable } from '../../common/SwipeTable';
import { ModalBodyLock } from '../../../hooks/useBodyScrollLock';
import { Fragment, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { FORMATIONS } from '../../../data/formations';
import { computeSquadPlayerAnalytics } from '../../../engine/analyticsEngine';
import { buildAiClubRoster, getLeagueById } from '../../../engine/dataLoader';
import { getUserCupResultLabel } from '../../../engine/cupEngine';
import { hydrateMpSquadWithAwakenings } from '../../../engine/mpLeagueEngine';
import { buildCupViewForClub } from '../../../engine/mpLeagueScore';
import { formatMainPositions } from '../../../engine/positionEngine';
import { getPlayerAllStintsTotal } from '../../../engine/standingsEngine';
import type { DomesticCupState } from '../../../types/cup';
import type {
  BestXiEntry,
  Club,
  LeagueId,
  PlayerSeasonStats,
  SquadPlayerAnalyticsRow,
  StandingRow,
} from '../../../types/league';
import type {
  MpH2HRecord,
  MpLeagueHuman,
  MpLeagueSummary,
  MpSquadInput,
} from '../../../types/mpLeague';
import {
  getClassicEra,
  getClassicEraMeta,
  SUPERSTAR_MIN_OVR,
} from '../../../types/player';
import type { Player } from '../../../types/player';
import { getPlayerNationalityMeta, resolvePlayerById } from '../../../utils/playerLookup';
import { ClubSquadModal } from '../../common/ClubSquadModal';
import { ClubTag } from '../../common/ClubTag';
import { CountryFlagSvg } from '../../common/CountryFlagSvg';
import { JerseySvg } from '../../common/JerseySvg';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  PixelTrophySvg,
} from '../../common/PixelTrophySvg';
import { PlayerDetailModal } from '../../common/PlayerDetailModal';
import {
  PITCH_CARD_CLASS,
  PITCH_NODE_CLASS,
  PITCH_OVR_CLASS,
  PitchCardExtraLine,
  PitchCardFoot,
  PitchCardName,
  PitchCardScore,
} from '../../common/PitchCard';
import { PlayerNameButton } from '../../common/PlayerNameButton';
import { pitchCardPoint, pitchMinHeightClass } from '../../../utils/pitchCardLayout';
import { squadCardNames } from '../../../utils/playerShortName';
import {
  type TeamArchiveHonorBadge,
  TeamSeasonArchiveTab,
} from '../../common/TeamSeasonArchiveTab';
import { CupBracketView } from '../../league/CupBracketView';
import { getLeagueTrophyDisplayName } from '../../league/LeagueFinaleBannerModal';
import { StandingsTable } from '../../league/StandingsTable';
import { clubNameBesideManager } from '../../../utils/distinctClubNames';
import { formatManagerTitle } from '../../../utils/managerTitle';

interface MpLeagueSeasonSummaryProps {
  leagueLabel: string;
  leagueId?: LeagueId;
  summary: MpLeagueSummary;
  standings: StandingRow[];
  humans: MpLeagueHuman[];
  clubsById: Record<string, Club>;
  squads: Record<string, MpSquadInput>;
  byClub?: Record<string, import('../../../types/mpLeague').MpHumanLive>;
  myClubId: string | null;
  cup?: DomesticCupState | null;
  uclEnabled?: boolean;
  uclHumanClubIds?: string[];
  h2hByClub?: Record<string, MpH2HRecord>;
  acked: boolean;
  waitingNames: string[];
  /** v15.4 time left at this step */
  waitSlot?: ReactNode;
  canContinue: boolean;
  onContinue: () => void;
  onClose?: () => void;
}

type AwardRankTab = 'goals' | 'assists' | 'cleanSheets' | 'rating';

type SquadSortKey =
  | 'lineup'
  | 'apps'
  | 'mins'
  | 'goals'
  | 'assists'
  | 'ga'
  | 'xg'
  | 'cs'
  | 'mom'
  | 'rating';

const SQUAD_SORT_LABEL: Record<SquadSortKey, string> = {
  lineup: '라인업',
  apps: '출전',
  mins: '출전 시간',
  goals: '골',
  assists: '도움',
  ga: '공격포인트',
  xg: 'xG',
  cs: '클린시트',
  mom: 'MOM',
  rating: '평점',
};

type MpSquadRow = Omit<SquadPlayerAnalyticsRow, 'stamina'> & {
  stamina: number | null;
  lineupIndex: number;
  isStarter: boolean;
  awakeningGain?: number;
  isTransferredIn?: boolean;
  prevClubLabels?: string[];
  allStintsSummary?: string;
};

interface Ownership {
  myClubId: string | null;
  friendLabelByClub: Record<string, string>;
}

function friendBadgeLabel(human: MpLeagueHuman): string {
  const nick = Array.from(human.nickname.trim()).slice(0, 2).join('');
  return nick || human.profile.shortName;
}

function FriendBadge({ label }: { label: string }) {
  return (
    <span className="shrink-0 rounded border border-sky-400/50 bg-sky-500/15 px-1 py-0.5 text-[11px] font-black leading-none text-sky-200">
      {label}
    </span>
  );
}

function StatClubTag({
  stats,
  own,
  size,
}: {
  stats: PlayerSeasonStats;
  own: Ownership;
  size?: 'xs' | 'sm';
}) {
  const isMine = own.myClubId !== null && stats.teamId === own.myClubId;
  const friendLabel = isMine ? undefined : own.friendLabelByClub[stats.teamId];
  return (
    <>
      <ClubTag
        shortName={stats.teamShortName}
        primaryColor={stats.teamPrimaryColor}
        isUserTeam={isMine}
        size={size}
      />
      {friendLabel && <FriendBadge label={friendLabel} />}
    </>
  );
}

export function MpBestXiPitchCard({
  title,
  entries,
  accentLabel,
  own,
  onSelectPlayer,
}: {
  title: string;
  entries: BestXiEntry[];
  accentLabel?: string;
  own: Ownership;
  onSelectPlayer?: (stats: PlayerSeasonStats) => void;
}) {
  const slots = FORMATIONS['4-3-3'].slots;
  const cardName = squadCardNames(entries.map((e) => e.stats.playerName));
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="hud-title hud-title--gold text-xs">
          {title}
        </div>
        <span className="text-[11px] text-emerald-300 tabular-nums">
          {accentLabel ?? '초록은 내 팀, 파랑은 친구 팀'}
        </span>
      </div>

      <div className="isolate @container w-full">
      <div className={`pitch-surface relative aspect-[4/4.6] w-full overflow-hidden rounded-lg border border-line ${pitchMinHeightClass(1)}`}>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect
            x="4"
            y="4"
            width="92"
            height="92"
            rx="1.5"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="0.55"
          />
          <line
            x1="4"
            y1="50"
            x2="96"
            y2="50"
            stroke="rgba(255,255,255,0.13)"
            strokeWidth="0.45"
          />
          <circle
            cx="50"
            cy="50"
            r="11"
            fill="none"
            stroke="rgba(255,255,255,0.13)"
            strokeWidth="0.45"
          />
        </svg>

        {entries.map((entry) => {
          const slot = slots[entry.slotIndex];
          if (!slot) return null;
          const isMine =
            own.myClubId !== null && entry.stats.teamId === own.myClubId;
          const friendLabel = isMine
            ? undefined
            : own.friendLabelByClub[entry.stats.teamId];
          const point = pitchCardPoint('4-3-3', entry.slotIndex);
          return (
            <div
              key={`${entry.slotIndex}-${entry.stats.playerId}`}
              title={`${entry.stats.playerName} (${entry.stats.teamName})`}
              style={{ left: `${point.x}%`, top: `${point.y}%` }}
              className={PITCH_NODE_CLASS}
            >
              <div
                className={`${PITCH_CARD_CLASS} ${
                  isMine
                    ? 'bg-emerald-950/95 border border-emerald-400 ring-1 ring-emerald-400'
                    : friendLabel
                      ? 'bg-sky-950/95 border border-sky-400 ring-1 ring-sky-400'
                      : 'bg-raised/95 border border-slate-600/80'
                }`}
              >
                <PitchCardScore>
                  <span
                    className={`${PITCH_OVR_CLASS} ${
                      isMine ? 'text-emerald-300' : friendLabel ? 'text-sky-300' : 'text-amber-300'
                    }`}
                  >
                    {entry.stats.avgRating.toFixed(1)}
                  </span>
                  <span
                    className="my-1 h-1.5 w-1.5 rounded-full ring-1 ring-white/30"
                    style={{ backgroundColor: entry.stats.teamPrimaryColor }}
                  />
                  <span
                    className={`text-[11px] font-bold leading-[15px] ${
                      isMine ? 'text-emerald-200' : friendLabel ? 'text-sky-200' : 'text-slate-300'
                    }`}
                  >
                    {isMine ? '내 팀' : (friendLabel ?? entry.stats.teamShortName)}
                  </span>
                </PitchCardScore>
                <PitchCardName name={entry.stats.playerName} label={cardName(entry.stats.playerName)} />
                <PitchCardExtraLine>
                  <span className="text-slate-400">
                    {entry.stats.position === 'GK' ||
                    entry.stats.position === 'DF'
                      ? `${entry.stats.cleanSheets}CS · ${entry.stats.goals}G`
                      : `${entry.stats.goals}G ${entry.stats.assists}A`}
                  </span>
                </PitchCardExtraLine>
                <PitchCardFoot label={entry.slotLabel} />
                {onSelectPlayer && (
                  <button
                    type="button"
                    aria-label={`${entry.stats.playerName} 기록 보기`}
                    onClick={() => onSelectPlayer(entry.stats)}
                    className="absolute inset-0 rounded-lg cursor-pointer transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}

function FriendHeroCard({
  human,
  rank,
  row,
  isMe,
  leagueId,
  leagueName,
  uclStatus,
  h2h,
  onClick,
}: {
  human: MpLeagueHuman;
  rank: number | undefined;
  row: StandingRow | undefined;
  isMe: boolean;
  leagueId: LeagueId | undefined;
  leagueName: string;
  uclStatus: 'qualified' | 'missed' | 'off';
  h2h?: MpH2HRecord;
  onClick?: () => void;
}) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      title={onClick ? `${human.nickname} (${clubNameBesideManager(human.profile.name, human.nickname)}) 포메이션 보기` : undefined}
      className={`min-w-0 rounded-lg border p-3 sm:p-4 space-y-2 transition-colors duration-150 ${
        onClick ? 'cursor-pointer hover:border-line-strong' : ''
      } ${
        isMe
          ? 'border-emerald-500/45 bg-emerald-500/[0.07]'
          : 'border-line bg-canvas'
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        {rank === 1 && (
          <div
            title={
              leagueId
                ? getLeagueTrophyDisplayName(leagueId)
                : `${leagueName} 우승`
            }
            className="flex h-16 w-12 shrink-0 items-center justify-center"
          >
            <PixelTrophySvg
              variant={getLeagueTrophyVariant(leagueId ?? '')}
              size={44}
              animate
            />
          </div>
        )}
        <JerseySvg
          primaryColor={human.profile.primaryColor}
          secondaryColor={human.profile.secondaryColor}
          pattern={human.profile.pattern}
          label={human.profile.shortName}
          size={52}
          className="shrink-0"
        />
        <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-lg border border-line bg-raised">
          <PixelManagerAvatar
            avatar={human.avatar}
            clubPrimaryColor={human.profile.primaryColor}
            clubSecondaryColor={human.profile.secondaryColor}
            size={44}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`font-display text-2xl font-bold tabular-nums ${rank === 1 ? 'text-amber-300' : 'text-white'}`}>
              {rank ? `#${rank}` : '-'}
            </span>
            {isMe && (
              <span className="shrink-0 rounded border border-emerald-400/50 px-1 py-0.5 text-[11px] font-black leading-none text-emerald-300 whitespace-nowrap">
                내 팀
              </span>
            )}
            {uclStatus === 'qualified' && (
              <span className="hud-chip shrink-0 border-sky-400/40 bg-sky-500/12 text-sky-200">
                UCL 진출
              </span>
            )}
            {uclStatus === 'missed' && (
              <span className="hud-chip shrink-0 text-slate-500">
                UCL 미진출
              </span>
            )}
          </div>
          <div className="break-keep text-xs font-bold leading-tight text-white">
            {clubNameBesideManager(human.profile.name, human.nickname)}
          </div>
          <div className="break-keep text-[11px] text-slate-400">
            {formatManagerTitle(human.nickname)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        {row && (
          <span className="font-bold text-emerald-300">
            {row.points}점 ({row.won}승 {row.drawn}무 {row.lost}패 · 득실{'\u00A0'}
            {row.goalDifference >= 0
              ? `+${row.goalDifference}`
              : row.goalDifference}
            )
          </span>
        )}
        {h2h && h2h.played > 0 && (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-line px-2 py-0.5 text-[11px] font-bold text-slate-300">
            <Swords className="w-3 h-3 text-amber-300" />
            맞대결 {h2h.won}승 {h2h.drawn}무 {h2h.lost}패
          </span>
        )}
      </div>
    </div>
  );
}

function LeagueRecordsTab({
  leagueName,
  summary,
  own,
  onInspectStats,
}: {
  leagueName: string;
  summary: MpLeagueSummary;
  own: Ownership;
  onInspectStats: (stats: PlayerSeasonStats) => void;
}) {
  const [rankTab, setRankTab] = useState<AwardRankTab>('goals');
  const awards = summary.awards;
  const poty = awards.poty;

  const activeLeaderboard: PlayerSeasonStats[] =
    rankTab === 'goals'
      ? awards.topScorers
      : rankTab === 'assists'
        ? awards.topAssisters
        : rankTab === 'cleanSheets'
          ? awards.topCleanSheets
          : awards.topRatings;

  const mineInXi = awards.bestXi.filter(
    (x) => own.myClubId !== null && x.stats.teamId === own.myClubId,
  ).length;
  const friendsInXi = awards.bestXi.filter(
    (x) =>
      x.stats.teamId !== own.myClubId &&
      Boolean(own.friendLabelByClub[x.stats.teamId]),
  ).length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="lg:col-span-6 space-y-4">
        {poty && (
          <div className="w-full rounded-lg border border-amber-400/35 bg-raised p-5 text-left">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-300 break-keep">
                  <Crown className="w-3 h-3 shrink-0" />
                  {leagueName} 올해의 선수
                </span>
                <div className="mt-1.5">
                  <PlayerNameButton
                    onClick={() => onInspectStats(poty)}
                    className="font-display text-2xl font-bold leading-tight text-white"
                  >
                    {poty.playerName}
                  </PlayerNameButton>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <StatClubTag stats={poty} own={own} />
                  <span>{poty.teamName}</span>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <PixelTrophySvg variant="league_mvp" size={38} />
                <div className="text-right">
                  <div className="text-[11px] text-amber-300">평균 평점</div>
                  <div className="font-display text-3xl font-bold text-amber-300">
                    {poty.avgRating.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {poty.goals}G {poty.assists}A · MOM {poty.momCount}회
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="hud-title text-xs">
              {leagueName} 개인 기록 TOP 10
            </div>
          </div>
          <div className="grid grid-cols-4 border-b border-line text-[11px]">
            {(
              [
                ['goals', '득점왕'],
                ['assists', '도움왕'],
                ['cleanSheets', '클린시트'],
                ['rating', '평균평점'],
              ] as [AwardRankTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRankTab(id)}
                className={`border-b-2 py-2 font-bold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  rankTab === id
                    ? 'border-emerald-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-lg border border-line bg-canvas">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-line text-[11px] text-slate-400">
                  <th className="py-2 px-2.5 w-8 text-center">#</th>
                  <th className="py-2 px-2">선수 (소속팀)</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">포지션</th>
                  <th className="py-2 px-2.5 text-right text-white">기록</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {activeLeaderboard.map((st, idx) => {
                  const isMine =
                    own.myClubId !== null && st.teamId === own.myClubId;
                  const isFriend =
                    !isMine && Boolean(own.friendLabelByClub[st.teamId]);
                  const nat = getPlayerNationalityMeta(st.playerId);
                  return (
                    <tr
                      key={`${st.teamId}-${st.playerId}`}
                      className={`transition-colors ${
                        isMine
                          ? 'bg-emerald-500/10'
                          : isFriend
                            ? 'bg-sky-500/10'
                            : 'hover:bg-hover/25'
                      }`}
                    >
                      <td className="py-2 px-2.5 text-center font-display font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {nat && (
                            <CountryFlagSvg
                              code={nat.nationalityCode}
                              nationality={nat.nationality}
                              size="xs"
                            />
                          )}
                          <PlayerNameButton
                            onClick={() => onInspectStats(st)}
                            className="font-bold text-slate-100"
                          >
                            {st.playerName}
                          </PlayerNameButton>
                          <StatClubTag stats={st} own={own} />
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center text-[11px] text-slate-400">
                        {st.mainPositions[0]}
                      </td>
                      <td className="py-2 px-2.5 text-right font-display text-sm font-bold text-emerald-300 whitespace-nowrap">
                        {rankTab === 'goals' && `${st.goals}골`}
                        {rankTab === 'assists' && `${st.assists}도움`}
                        {rankTab === 'cleanSheets' && `${st.cleanSheets}CS`}
                        {rankTab === 'rating' && st.avgRating.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="lg:col-span-6">
        <div className="mx-auto max-w-[460px]">
          <MpBestXiPitchCard
            title={`${leagueName} 시즌 베스트 11 (4-3-3)`}
            entries={awards.bestXi}
            accentLabel={`내 팀 ${mineInXi}명 · 친구 팀 ${friendsInXi}명`}
            own={own}
            onSelectPlayer={onInspectStats}
          />
        </div>
      </div>
    </div>
  );
}

function extractTransferStintMeta(st: PlayerSeasonStats | undefined): {
  isTransferredIn: boolean;
  prevClubLabels: string[];
  allStintsSummary?: string;
} {
  if (!st) return { isTransferredIn: false, prevClubLabels: [] };
  const stintValues = st.clubStints ? Object.values(st.clubStints) : [];
  const otherStints = stintValues.filter((s) => s.teamId !== st.teamId);
  // a club with its own stint is already named by its short name
  const stintIds = new Set(otherStints.map((s) => s.teamId));
  const transferPrevClubs = (st.transferHistory ?? [])
    .filter((tr) => !stintIds.has(tr.fromClubId))
    .map((tr) => tr.fromClubName || tr.fromClubId)
    .filter((label) => Boolean(label) && label !== st.teamName && label !== st.teamShortName);
  const prevClubLabels = Array.from(
    new Set([
      ...otherStints.map((s) => s.teamShortName || s.teamName),
      ...transferPrevClubs,
    ]),
  );
  const isTransferredIn =
    prevClubLabels.length > 0 || (st.transferHistory?.length ?? 0) > 0;
  if (!isTransferredIn) {
    return { isTransferredIn: false, prevClubLabels: [] };
  }
  const tot = getPlayerAllStintsTotal(st);
  const hasPriorStats = tot && tot.appearances > st.appearances;
  const allStintsSummary = hasPriorStats
    ? `이전 구단: ${prevClubLabels.join(', ')} · 시즌 전체 ${tot.appearances}경기 ${tot.goals}골 ${tot.assists}도움`
    : prevClubLabels.length > 0
      ? `이전 구단: ${prevClubLabels.join(', ')}`
      : '시즌 중 영입';
  return { isTransferredIn: true, prevClubLabels, allStintsSummary };
}

/** Rows for one friend's squad tab. `clubId` picks that club's own stint out of each player's record. */
export function buildSquadRows(
  stats: PlayerSeasonStats[],
  squad: MpSquadInput | undefined,
  clubId: string,
): MpSquadRow[] {
  const statsById: Record<string, PlayerSeasonStats> = {};
  for (const st of stats) statsById[st.playerId] = st;

  const squadPlayerById: Record<string, Player> = {};
  if (squad) {
    for (const p of [...squad.starters, ...squad.bench]) {
      squadPlayerById[p.id] = p;
    }
  }

  const rows: MpSquadRow[] = [];
  const seen = new Set<string>();
  if (squad) {
    const base = computeSquadPlayerAnalytics({
      starters: squad.starters,
      bench: squad.bench,
      allPlayerStats: statsById,
      clubId,
    });
    base.forEach((row, i) => {
      if (seen.has(row.playerId)) return;
      seen.add(row.playerId);
      const pl = squadPlayerById[row.playerId];
      const stintMeta = extractTransferStintMeta(statsById[row.playerId]);
      rows.push({
        ...row,
        ovr: pl?.ovr ?? row.ovr,
        awakeningGain: pl?.awakening?.ovrGain ?? 0,
        classicEra: (pl ? getClassicEra(pl) : null) ?? undefined,
        lineupIndex: i,
        isStarter: i < squad.starters.length,
        ...stintMeta,
      });
    });
  }
  for (const st of stats) {
    if (seen.has(st.playerId)) continue;
    seen.add(st.playerId);
    let primaryDeployedPosition = st.mainPositions[0];
    let bestCount = -1;
    for (const [pos, cnt] of Object.entries(st.positionCounts)) {
      if ((cnt ?? 0) > bestCount) {
        bestCount = cnt ?? 0;
        primaryDeployedPosition = pos as typeof primaryDeployedPosition;
      }
    }
    const resolved = resolvePlayerById({ playerId: st.playerId, fallbackStats: st });
    const stintMeta = extractTransferStintMeta(st);
    rows.push({
      playerId: st.playerId,
      playerName: st.playerName,
      ovr: st.ovr,
      stamina: null,
      isLegend: st.isLegend,
      position: st.position,
      mainPositions: [...st.mainPositions],
      primaryDeployedPosition,
      appearances: st.appearances,
      starts: st.starts,
      subAppearances: st.subAppearances,
      minutesPlayed: st.minutesPlayed,
      goals: st.goals,
      assists: st.assists,
      goalContributions: st.goals + st.assists,
      xg: Math.round(st.xgSum * 100) / 100,
      cleanSheets: st.cleanSheets,
      momCount: st.momCount,
      avgRating: st.avgRating,
      awakeningGain: resolved?.awakening?.ovrGain ?? 0,
      classicEra: (resolved ? getClassicEra(resolved) : null) ?? undefined,
      lineupIndex: rows.length,
      isStarter: !squad && rows.length < 11,
      ...stintMeta,
    });
  }
  return rows;
}

export function MpFriendSquadTab({
  human,
  rank,
  row,
  stats,
  squad,
  leagueName = '리그',
  milestoneLabel = '리그가 끝난 시점의 스쿼드',
  staffCoachId = null,
  budgetState = null,
  cupResultLabel = null,
  uclResultLabel = null,
  seasonScore = null,
  honors = [],
  h2hSummary = null,
  onSelectPlayerId,
  onOpenFormation,
}: {
  human: MpLeagueHuman;
  rank: number | undefined;
  row: StandingRow | undefined;
  stats: PlayerSeasonStats[];
  squad: MpSquadInput | undefined;
  leagueName?: string;
  milestoneLabel?: string;
  staffCoachId?: import('../../../types/game').StaffCoachId | null;
  budgetState?: import('../../../types/game').SeasonBudgetState | null;
  cupResultLabel?: string | null;
  uclResultLabel?: string | null;
  seasonScore?: { totalScore: number; grade: string } | null;
  honors?: TeamArchiveHonorBadge[];
  h2hSummary?: { wins: number; draws: number; losses: number } | null;
  onSelectPlayerId?: (playerId: string) => void;
  onOpenFormation?: () => void;
}) {
  const [sortKey, setSortKey] = useState<SquadSortKey>('lineup');
  const squadRows = buildSquadRows(stats, squad, human.clubId);

  const sortedSquad = [...squadRows].sort((a, b) => {
    switch (sortKey) {
      case 'apps':
        return b.appearances - a.appearances || b.minutesPlayed - a.minutesPlayed;
      case 'mins':
        return b.minutesPlayed - a.minutesPlayed || b.appearances - a.appearances;
      case 'goals':
        return b.goals - a.goals || b.xg - a.xg;
      case 'assists':
        return b.assists - a.assists || b.goals - a.goals;
      case 'ga':
        return b.goalContributions - a.goalContributions || b.avgRating - a.avgRating;
      case 'xg':
        return b.xg - a.xg;
      case 'cs':
        return b.cleanSheets - a.cleanSheets || b.avgRating - a.avgRating;
      case 'mom':
        return b.momCount - a.momCount || b.avgRating - a.avgRating;
      case 'rating':
        return b.avgRating - a.avgRating || b.goalContributions - a.goalContributions;
      case 'lineup':
      default:
        return a.lineupIndex - b.lineupIndex;
    }
  });

  const winRate =
    row && row.played > 0 ? Math.round((row.won / row.played) * 1000) / 10 : 0;
  const topScorer = [...squadRows].sort(
    (a, b) => b.goals - a.goals || b.assists - a.assists,
  )[0];
  const topAssister = [...squadRows].sort(
    (a, b) => b.assists - a.assists || b.goals - a.goals,
  )[0];
  const topRated = [...squadRows]
    .filter((r) => r.appearances > 0)
    .sort((a, b) => b.avgRating - a.avgRating)[0];

  return (
    <div className="space-y-5">
      {squad && (
        <TeamSeasonArchiveTab
          milestoneLabel={milestoneLabel}
          club={human.profile}
          managerName={`${formatManagerTitle(human.nickname)}`}
          managerAvatar={human.avatar}
          managerTraitId={squad.managerTraitId ?? human.managerTraitId ?? null}
          staffCoachId={staffCoachId}
          budgetState={budgetState}
          formation={squad.formation}
          tactic={squad.tactic}
          starters={squad.starters}
          bench={squad.bench}
          leagueName={leagueName}
          leagueRank={rank}
          standingRow={row ?? null}
          cupResultLabel={cupResultLabel}
          uclResultLabel={uclResultLabel}
          seasonScore={seasonScore}
          honors={honors}
          teamStats={stats}
          h2hSummary={h2hSummary}
          isolateFromGameContext
          onInspectPlayer={(p) => onSelectPlayerId?.(p.id)}
          onInspectStats={(st) => onSelectPlayerId?.(st.playerId)}
        />
      )}

      {!squad && (
        <div className="hud-title flex min-w-0 text-sm">
          <span className="min-w-0 break-keep">
            {clubNameBesideManager(human.profile.name, human.nickname)} ({formatManagerTitle(human.nickname)})
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-line bg-raised p-4">
          <div className="text-[11px] text-slate-400">리그 순위 · 승점</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-amber-300">
              {rank ? `${rank}위` : '-'}
            </span>
            <span className="font-display text-lg font-bold text-white">
              {row ? `${row.points}점` : '-'}
            </span>
          </div>
          {row && (
            <div className="mt-1 text-[11px] text-slate-400">
              {row.won}승 {row.drawn}무 {row.lost}패 ({row.played}경기 · 승률{' '}
              {winRate.toFixed(1)}%)
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-raised p-4">
          <div className="text-[11px] text-slate-400">득점 · 실점 · 득실</div>
          {row ? (
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-2xl font-bold leading-tight text-white whitespace-nowrap">
                {row.goalsFor} : {row.goalsAgainst}
              </span>
              <span
                className={`font-display text-sm font-bold ${
                  row.goalDifference >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                (
                {row.goalDifference >= 0
                  ? `+${row.goalDifference}`
                  : row.goalDifference}
                )
              </span>
            </div>
          ) : (
            <div className="mt-1 font-display text-2xl font-bold text-white">-</div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-raised p-4">
          <div className="text-[11px] text-slate-400">팀 내 최다 득점 · 도움</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-emerald-300">
              {topScorer ? topScorer.goals : 0}
            </span>
            <span className="min-w-0 break-keep text-xs leading-tight text-slate-400">
              {topScorer && topScorer.goals > 0 ? topScorer.playerName : '-'}
            </span>
          </div>
          <div className="mt-1 break-keep text-[11px] text-slate-400">
            도움{' '}
            <strong className="text-sky-300">
              {topAssister ? topAssister.assists : 0}
            </strong>
            {topAssister && topAssister.assists > 0
              ? ` ${topAssister.playerName}`
              : ''}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-raised p-4">
          <div className="text-[11px] text-slate-400">팀 내 최고 평점</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-amber-300">
              {topRated ? topRated.avgRating.toFixed(2) : '-'}
            </span>
          </div>
          <div className="mt-1 break-keep text-[11px] text-slate-400">
            {topRated ? topRated.playerName : '-'}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-raised p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="min-w-0 break-keep text-sm font-extrabold text-white">
            {human.profile.name} 선수단 {squadRows.length}명 시즌 기록
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenFormation && (
              <button
                type="button"
                onClick={onOpenFormation}
                className="min-h-9 btn-ghost gap-1 px-2.5 py-1.5 text-[11px] border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/10"
              >
                <LayoutGrid className="w-3 h-3" />
                포메이션 보기
              </button>
            )}
            <button
              type="button"
              onClick={() => setSortKey('lineup')}
              className="min-h-9 inline-flex items-center gap-1 whitespace-nowrap py-1.5 text-[11px] text-slate-500 transition-colors duration-150 hover:text-white cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              정렬: {SQUAD_SORT_LABEL[sortKey]}
            </button>
          </div>
        </div>

        <SwipeTable className="rounded-lg border border-line bg-canvas">
          <table className="w-full min-w-[720px] text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-line text-[11px] text-slate-400">
                <th className="py-2.5 px-3">선수</th>
                <th className="py-2.5 px-2 text-center">주 출전 포지션</th>
                <th className="py-2.5 px-3 text-center text-white whitespace-nowrap">
                  <button type="button" onClick={() => setSortKey('rating')} className="hover:text-emerald-300 cursor-pointer">
                    평균 평점
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('goals')} className="hover:text-white cursor-pointer">
                    골
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('assists')} className="hover:text-white cursor-pointer">
                    도움
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('apps')} className="hover:text-white cursor-pointer">
                    출전(선발/교체)
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('mins')} className="hover:text-white cursor-pointer">
                    출전 시간
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('ga')} className="hover:text-white cursor-pointer">
                    G+A
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('xg')} className="hover:text-white cursor-pointer">
                    누적 xG
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('cs')} className="hover:text-white cursor-pointer">
                    CS
                  </button>
                </th>
                <th className="py-2.5 px-2 text-center">
                  <button type="button" onClick={() => setSortKey('mom')} className="hover:text-white cursor-pointer">
                    MOM
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sortedSquad.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-6 text-center text-slate-500">
                    아직 기록이 없습니다
                  </td>
                </tr>
              )}
              {sortedSquad.map((r, idx) => {
                const groupLabel =
                  sortKey !== 'lineup'
                    ? null
                    : idx === 0 && r.isStarter
                      ? '선발'
                      : !r.isStarter && (idx === 0 || sortedSquad[idx - 1].isStarter)
                        ? '벤치'
                        : null;
                return (
                  <Fragment key={r.playerId}>
                    {groupLabel && (
                      <tr className="bg-canvas/50">
                        <td
                          colSpan={11}
                          className="py-1 px-3 text-[11px] font-bold text-slate-500"
                        >
                          {groupLabel}
                        </td>
                      </tr>
                    )}
                    <tr className="hover:bg-hover/30">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {onSelectPlayerId ? (
                            <PlayerNameButton
                              onClick={() => onSelectPlayerId(r.playerId)}
                              className="font-bold text-slate-100"
                            >
                              {r.playerName}
                            </PlayerNameButton>
                          ) : (
                            <span className="font-bold text-slate-100">
                              {r.playerName}
                            </span>
                          )}
                          {r.isLegend && (
                            <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                          )}
                          {!r.isLegend && r.classicEra && (() => {
                            const meta = getClassicEraMeta(r.classicEra);
                            return (
                              <span
                                className={`inline-flex items-center rounded px-1 py-px text-[11px] font-black leading-none shrink-0 ${meta.inlineChipClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                            );
                          })()}
                          {!r.isLegend && !r.classicEra && r.ovr >= SUPERSTAR_MIN_OVR && (
                            <Diamond className="w-3 h-3 text-cyan-300 shrink-0" />
                          )}
                          {(r.awakeningGain ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-rose-500/50 bg-rose-500/20 px-1 py-px text-[11px] font-black leading-none text-rose-200 shrink-0">
                              <Flame className="w-2.5 h-2.5 text-orange-400" />
                              +{r.awakeningGain}
                            </span>
                          )}
                          {r.isTransferredIn && (
                            <span
                              title={r.allStintsSummary}
                              className="inline-flex items-center rounded border border-sky-400/40 bg-sky-500/15 px-1 py-px text-[11px] font-black leading-none text-sky-200 shrink-0 whitespace-nowrap"
                            >
                              이적생
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          OVR {r.ovr}
                          {(r.awakeningGain ?? 0) > 0 ? (
                            <span className="text-rose-300 font-bold"> (각성)</span>
                          ) : null}
                          {r.stamina !== null ? ` · 스태미나 ${r.stamina}` : ''} ·{' '}
                          <span className="whitespace-nowrap">
                            {formatMainPositions({ mainPositions: r.mainPositions })}
                          </span>
                          {r.prevClubLabels && r.prevClubLabels.length > 0 && (
                            <span className="text-sky-300/85">
                              {' '}· 전 {r.prevClubLabels.join(', ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="rounded bg-raised px-1.5 py-0.5 text-[11px] font-bold text-slate-200">
                          {r.primaryDeployedPosition}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-display text-sm font-bold text-emerald-300">
                        {r.appearances > 0 ? r.avgRating.toFixed(2) : '-'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-white">
                        {r.goals}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-sky-300">
                        {r.assists}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300 whitespace-nowrap">
                        <strong className="text-white">{r.appearances}</strong>{' '}
                        <span className="text-[11px] text-slate-500">
                          ({r.starts}/{r.subAppearances})
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300 whitespace-nowrap">
                        {r.minutesPlayed.toLocaleString()}분
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-emerald-300">
                        {r.goalContributions}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300">
                        {r.xg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300">
                        {r.position === 'GK' || r.position === 'DF'
                          ? r.cleanSheets
                          : '-'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-amber-300">
                        {r.momCount}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </SwipeTable>
      </div>
    </div>
  );
}

export function MpLeagueSeasonSummary({
  leagueLabel,
  leagueId,
  summary,
  standings,
  humans,
  clubsById,
  squads,
  byClub = {},
  myClubId,
  cup = null,
  uclEnabled = false,
  uclHumanClubIds = [],
  h2hByClub,
  acked,
  waitingNames,
  waitSlot,
  canContinue,
  onContinue,
  onClose,
}: MpLeagueSeasonSummaryProps) {
  const [mainTab, setMainTab] = useState<string>('league');
  const [inspectedClubId, setInspectedClubId] = useState<string | null>(null);
  const [inspected, setInspected] = useState<{
    player: Player;
    stats?: PlayerSeasonStats | null;
  } | null>(null);

  const leagueMeta = leagueId ? getLeagueById(leagueId) : null;
  const leagueName = leagueMeta?.koreanName ?? leagueLabel;

  const humanByClub: Record<string, MpLeagueHuman> = {};
  const friendLabelByClub: Record<string, string> = {};
  for (const h of humans) {
    humanByClub[h.clubId] = h;
    if (h.clubId !== myClubId) friendLabelByClub[h.clubId] = friendBadgeLabel(h);
  }
  const own: Ownership = { myClubId, friendLabelByClub };

  const rankByClub: Record<string, number> = {};
  standings.forEach((row, i) => {
    rankByClub[row.teamId] = i + 1;
  });
  const orderedHumans = [...humans].sort(
    (a, b) => (rankByClub[a.clubId] ?? 999) - (rankByClub[b.clubId] ?? 999),
  );

  const uclQualifiedSet = new Set(uclHumanClubIds);
  const qualifiedHumans = orderedHumans.filter((h) => uclQualifiedSet.has(h.clubId));
  const headingToUcl = Boolean(uclEnabled && qualifiedHumans.length > 0);

  const tableStandings = standings.map((row) => ({
    ...row,
    isUser: myClubId !== null && row.teamId === myClubId,
  }));

  const champion = standings[0];
  const cupChampionId = summary.cupChampionId;
  const cupClub = cupChampionId ? clubsById[cupChampionId] : undefined;
  const cupHuman = cupChampionId ? humanByClub[cupChampionId] : undefined;
  const cupName = cupClub?.name ?? cupHuman?.profile.name;

  const hydratedSquads = useMemo(() => {
    const map: Record<string, MpSquadInput> = {};
    const clubIds = new Set<string>([
      ...Object.keys(squads),
      ...Object.keys(summary.squads ?? {}),
      ...humans.map((h) => h.clubId),
    ]);
    for (const cid of clubIds) {
      const base = summary.squads?.[cid] ?? squads[cid];
      if (!base) continue;
      map[cid] = hydrateMpSquadWithAwakenings(base, byClub[cid]?.awakenedPlayers);
    }
    return map;
  }, [squads, summary.squads, humans, byClub]);

  const allSquadPlayers = Object.values(hydratedSquads).flatMap((s) => [
    ...s.starters,
    ...s.bench,
  ]);
  const openPlayerByStats = (st: PlayerSeasonStats) => {
    const found =
      allSquadPlayers.find((p) => p.id === st.playerId) ??
      resolvePlayerById({ playerId: st.playerId, fallbackStats: st });
    if (found) setInspected({ player: found, stats: st });
  };
  const openPlayerById = (pid: string, clubId?: string) => {
    const found =
      allSquadPlayers.find((p) => p.id === pid) ??
      resolvePlayerById({ playerId: pid });
    if (!found) return;
    const clubList = clubId ? (summary.squadStats[clubId] ?? []) : [];
    const matchedStats =
      clubList.find((st) => st.playerId === pid) ??
      Object.values(summary.squadStats)
        .flat()
        .find((st) => st.playerId === pid) ??
      null;
    setInspected({ player: found, stats: matchedStats });
  };

  const tabs: [string, string][] = [
    ['league', '리그 기록'],
    ['table', '순위표'],
    ...(cup ? [['cup', cup.meta.koreanName] as [string, string]] : []),
    ...orderedHumans.map(
      (h): [string, string] => [`club:${h.clubId}`, h.nickname],
    ),
  ];
  const squadHuman = mainTab.startsWith('club:')
    ? humanByClub[mainTab.slice('club:'.length)]
    : undefined;
  const squadRank = squadHuman ? rankByClub[squadHuman.clubId] : undefined;

  return (
    <div className="modal-backdrop fixed inset-0 z-[65] flex items-center justify-center p-2 sm:p-5">
      <ModalBodyLock />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="리그 시즌 정산"
        className="modal-panel flex w-full max-w-6xl flex-col overflow-hidden"
      >
      <div className="modal-scroll min-h-0 flex-1 px-3 py-4 sm:px-5 sm:py-6 space-y-5">
        {/* Main Season Result Hero — aligned with solo SeasonSummary.tsx */}
        <section className="rounded-lg border border-line bg-panel p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 text-xs font-bold text-amber-300">
                  <PixelTrophySvg
                    variant={getLeagueTrophyVariant(leagueId ?? '')}
                    size={14}
                  />
                  리그 시즌 정산
                </span>
                <span className="rounded-md border border-line px-2 py-1 text-xs font-semibold text-slate-300">
                  {leagueName}
                </span>
                {cupName && (
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs font-semibold text-slate-300">
                    <PixelTrophySvg
                      variant={getDomesticCupTrophyVariant(leagueId ?? '')}
                      size={14}
                    />
                    <span className="truncate">컵 우승 {cupName}</span>
                    {cupChampionId && cupChampionId === myClubId && (
                      <span className="shrink-0 rounded border border-emerald-400/50 px-1 py-0.5 text-[11px] font-black leading-none text-emerald-300 whitespace-nowrap">
                        내 팀
                      </span>
                    )}
                    {cupChampionId && friendLabelByClub[cupChampionId] && (
                      <FriendBadge label={friendLabelByClub[cupChampionId]} />
                    )}
                  </span>
                )}
              </div>
              {champion && (
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white break-keep">
                  {leagueName} 우승 · {champion.teamName}
                </h1>
              )}
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {!headingToUcl && waitSlot}
              {!headingToUcl && (
                acked ? (
                  <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-[11px] font-bold text-slate-400">
                    <Hourglass className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                    <span className="shrink-0">{waitingNames.length > 0 ? '기다리는 중' : '곧 넘어갑니다'}</span>
                    {waitingNames.length > 0 && (
                      <span className="truncate text-sky-300">
                        {waitingNames.join(', ')}
                      </span>
                    )}
                  </span>
                ) : (
                  canContinue && (
                    <button
                      type="button"
                      onClick={onContinue}
                      className="btn-primary gap-2 px-5 py-2.5 text-sm"
                    >
                      최종 결산으로
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )
                )
              )}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="닫기"
                  className="modal-close shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Friends Comparison Grid: Rank · Points · H2H · UCL Ticket */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {orderedHumans.map((human) => {
              const rank = rankByClub[human.clubId];
              const uclStatus: 'qualified' | 'missed' | 'off' = !uclEnabled
                ? 'off'
                : uclQualifiedSet.has(human.clubId)
                  ? 'qualified'
                  : 'missed';
              return (
                <FriendHeroCard
                  key={human.clubId}
                  human={human}
                  rank={rank}
                  row={rank ? standings[rank - 1] : undefined}
                  isMe={human.clubId === myClubId}
                  leagueId={leagueId}
                  leagueName={leagueName}
                  uclStatus={uclStatus}
                  h2h={h2hByClub?.[human.clubId]}
                  onClick={() => setInspectedClubId(human.clubId)}
                />
              );
            })}
          </div>
        </section>

        {/* Champions League Entry Gate Card — unified dark slate chrome with sky UCL accent */}
        {headingToUcl && canContinue && (
          <section className="rounded-lg border border-sky-500/30 bg-ucl p-4 sm:p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="shrink-0">
                  <PixelTrophySvg variant="ucl" size={48} animate />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="hud-eyebrow">
                    UEFA CHAMPIONS LEAGUE
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-white break-keep">
                    챔피언스리그 진출 {qualifiedHumans.length}명
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {qualifiedHumans.map((h) => (
                      <span
                        key={h.clubId}
                        className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/30 bg-canvas px-2 py-1 text-[11px] font-bold text-slate-100"
                      >
                        <PixelManagerAvatar
                          avatar={h.avatar}
                          clubPrimaryColor={h.profile.primaryColor}
                          clubSecondaryColor={h.profile.secondaryColor}
                          size={18}
                        />
                        {h.nickname}
                        <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                          #{rankByClub[h.clubId]}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {waitSlot}
                {acked ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-line px-4 py-2.5 text-xs font-bold text-slate-400">
                    <Hourglass className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                    <span>{waitingNames.length > 0 ? '기다리는 중' : '곧 넘어갑니다'}</span>
                    {waitingNames.length > 0 && (
                      <span className="text-sky-300">{waitingNames.join(', ')}</span>
                    )}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onContinue}
                    className="btn-primary w-full md:w-auto gap-2 px-5 py-2.5 text-sm"
                  >
                    챔피언스리그로
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Records Tab Bar */}
        <div className="flex overflow-x-auto border-b border-line">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMainTab(id)}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 border-b-2 px-3 sm:px-4 py-2.5 text-xs sm:text-[13px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                mainTab === id
                  ? 'border-emerald-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="max-w-[9rem] truncate">{label}</span>
              {id === `club:${myClubId}` && (
                <span className="shrink-0 rounded border border-emerald-400/50 px-1 py-0.5 text-[11px] font-black leading-none text-emerald-300 whitespace-nowrap">
                  내 팀
                </span>
              )}
            </button>
          ))}
        </div>

        {mainTab === 'league' && (
          <LeagueRecordsTab
            leagueName={leagueName}
            summary={summary}
            own={own}
            onInspectStats={openPlayerByStats}
          />
        )}

        {mainTab === 'table' && (
          <StandingsTable
            standings={tableStandings}
            clubsById={clubsById}
            uclSpots={leagueMeta?.uclSpots}
            relegationSpots={leagueMeta?.relegationSpots}
            onSelectClub={(clubId) => setInspectedClubId(clubId)}
          />
        )}

        {mainTab === 'cup' && cup && (
          <div className="rounded-lg border border-line bg-panel p-3 overflow-x-auto">
            <CupBracketView
              cup={cup}
              clubs={Object.values(clubsById)}
              leagueId={leagueId ?? 'epl'}
            />
          </div>
        )}

        {squadHuman && (() => {
          const hMeta = byClub[squadHuman.clubId];
          const h2hRec = h2hByClub?.[squadHuman.clubId] ?? hMeta?.h2h;
          const honors: TeamArchiveHonorBadge[] = [];
          if (squadRank === 1) {
            honors.push({ label: `${leagueName} 우승`, tone: 'gold', icon: 'trophy' });
          } else if (uclEnabled && uclQualifiedSet.has(squadHuman.clubId)) {
            honors.push({ label: `UCL 진출 (리그 ${squadRank}위)`, tone: 'sky' });
          }
          if (cupChampionId === squadHuman.clubId && cup) {
            honors.push({ label: `${cup.meta.koreanName} 우승`, tone: 'gold', icon: 'trophy' });
          }
          return (
            <MpFriendSquadTab
              key={squadHuman.clubId}
              human={squadHuman}
              rank={squadRank}
              row={squadRank ? standings[squadRank - 1] : undefined}
              stats={summary.squadStats[squadHuman.clubId] ?? []}
              squad={hydratedSquads[squadHuman.clubId]}
              leagueName={leagueName}
              milestoneLabel="리그가 끝난 시점의 스쿼드"
              staffCoachId={hMeta?.staffCoach?.hiredCoachId ?? null}
              budgetState={hMeta?.budget ?? null}
              cupResultLabel={
                cup
                  ? getUserCupResultLabel(
                      buildCupViewForClub(cup, squadHuman.clubId),
                      squadHuman.clubId,
                    )
                  : null
              }
              honors={honors}
              h2hSummary={
                h2hRec && h2hRec.played > 0
                  ? { wins: h2hRec.won, draws: h2hRec.drawn, losses: h2hRec.lost }
                  : null
              }
              onSelectPlayerId={(pid) => openPlayerById(pid, squadHuman.clubId)}
              onOpenFormation={() => setInspectedClubId(squadHuman.clubId)}
            />
          );
        })()}
      </div>
      </div>

      {inspectedClubId && (() => {
        const targetHuman = humans.find((h) => h.clubId === inspectedClubId);
        const targetClub = clubsById[inspectedClubId] ?? null;
        const targetSquad = hydratedSquads[inspectedClubId];
        const humanOwnedIds = new Set(
          Object.values(hydratedSquads).flatMap((s) => [
            ...s.starters.map((p) => p.id),
            ...s.bench.map((p) => p.id),
          ]),
        );
        const roster = targetSquad
          ? [...targetSquad.starters, ...targetSquad.bench]
          : targetClub
            ? buildAiClubRoster(targetClub, leagueId ?? 'epl', humanOwnedIds)
            : [];
        const clubStatsList = summary.squadStats[inspectedClubId] ?? [];
        const statsMap = Object.fromEntries(
          clubStatsList.map((st) => [st.playerId, st]),
        );
        return (
          <ClubSquadModal
            club={targetClub}
            roster={roster}
            starters={targetSquad?.starters}
            bench={targetSquad?.bench}
            formation={targetSquad?.formation}
            tactic={targetSquad?.tactic}
            managerOverride={
              targetHuman
                ? {
                    name: `${formatManagerTitle(targetHuman.nickname)}`,
                    traitId:
                      targetSquad?.managerTraitId ?? targetHuman.managerTraitId,
                    avatar: targetHuman.avatar,
                  }
                : null
            }
            defaultViewMode="formation"
            statsMap={statsMap}
            isolateFromGameContext
            onSelectPlayer={(player) => {
              setInspected({
                player,
                stats: statsMap[player.id] ?? null,
              });
            }}
            onClose={() => setInspectedClubId(null)}
          />
        );
      })()}

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          seasonStats={inspected.stats ?? null}
          managerTraitId={
            squadHuman
              ? hydratedSquads[squadHuman.clubId]?.managerTraitId ??
                squadHuman.managerTraitId
              : myClubId
                ? hydratedSquads[myClubId]?.managerTraitId
                : undefined
          }
          ignoreSeasonCondition
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
