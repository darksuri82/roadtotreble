import { Maximize2, ShieldCheck, X } from 'lucide-react';
import { Fragment, useMemo, useRef, useState } from 'react';
import {
  backfillDynastyPlayerLedger,
  enrichDynastyLedgerForDisplay,
  evaluateDynastyHallOfFame,
  type DynastyAwardWinner,
  type DynastyScoredPlayer,
  type DynastyTop3Entry,
} from '../../engine/dynastyHallOfFameEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  useModalEscape,
  useTabSwipeAndKeys,
} from '../../hooks/useTabSwipeAndKeys';
import type { ClubTier } from '../../types/clubBusiness';
import type {
  DynastyBestXiSlot,
  DynastyGrade,
  DynastyPlayerCareerRecord,
  DynastySeasonSnapshot,
  TrophyCabinetItem,
} from '../../types/dynasty';
import {
  DEFAULT_MANAGER_AVATAR,
  type FormationId,
  type ManagerAvatarConfig,
  type ManagerTraitId,
  type UserClubProfile,
} from '../../types/game';
import type { LeagueId } from '../../types/league';
import type { Player, Position } from '../../types/player';
import { formatDecimal2, formatSignedInt } from '../../utils/numberFormat';
import { ClubTierBadge, PreviousRuleBadge } from '../club/ClubTierBadge';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import { JerseySvg } from '../common/JerseySvg';
import {
  DynastyBestXiPitch,
  DynastyPlayerBreakdownCard,
  getDynastyStatusBadge,
} from './DynastyBestXiPitch';
import {
  DynastyHallOfFameBannerSvg,
  PixelDynastyAwardIcon,
  type DynastyPixelIconKind,
} from './PixelDynastyHallOfFameSvg';
import { formatManagerTitle } from '../../utils/managerTitle';

export type DynastyHallOfFameTabId = 'honors' | 'best_xi' | 'records';
type RecordSortKey = 'apps' | 'goals' | 'assists' | 'avgRating' | 'cleanSheets' | 'ovrGrowth';
type RecordPosFilter = 'ALL' | Position;

const HOF_TABS: ReadonlyArray<{ id: DynastyHallOfFameTabId; label: string }> = [
  { id: 'honors', label: '🏆 왕조 영예' },
  { id: 'best_xi', label: '⚜️ 왕조 베스트 XI' },
  { id: 'records', label: '📊 전체 누적 기록실' },
];

export interface DynastyHallOfFameViewProps {
  id: string;
  rank?: number;
  clubTier?: ClubTier;
  previousRule?: boolean;
  grade: DynastyGrade;
  dynastyScore: number;
  clubProfile: UserClubProfile;
  managerName: string;
  managerAvatar?: ManagerAvatarConfig | null;
  managerTraitId?: ManagerTraitId | null;
  leagueId: LeagueId;
  leagueKoreanName: string;
  formation: FormationId;
  totalTrophies: number;
  leagueTitles: number;
  cupTitles: number;
  uclTitles: number;
  trebleCount: number;
  hasLeagueThreepeat: boolean;
  hasUclThreepeat: boolean;
  seasonSnapshots: DynastySeasonSnapshot[];
  dynastyBestXi: DynastyBestXiSlot[];
  finalStarters: Player[];
  finalBench: Player[];
  dynastyPlayerLedger?: Record<string, DynastyPlayerCareerRecord>;
  trophyCabinet?: TrophyCabinetItem[];
  headerActions?: React.ReactNode;
  onExpandModal?: () => void;
  isModal?: boolean;
}

function resolveAggregateRecord(snapshots: readonly DynastySeasonSnapshot[]) {
  let played = 0;
  let won = 0;
  let drawn = 0;
  let lost = 0;
  let gf = 0;
  let ga = 0;
  let hasGoalsData = false;

  for (const sn of snapshots) {
    if (sn.allCompRecord) {
      played += sn.allCompRecord.played;
      won += sn.allCompRecord.won;
      drawn += sn.allCompRecord.drawn;
      lost += sn.allCompRecord.lost;
      gf += sn.allCompRecord.goalsFor;
      ga += sn.allCompRecord.goalsAgainst;
      hasGoalsData = true;
      continue;
    }
    const m = sn.leagueRecord.match(/(\d+)승\s*(\d+)무\s*(\d+)패/);
    if (m) {
      const w = Number.parseInt(m[1], 10) || 0;
      const d = Number.parseInt(m[2], 10) || 0;
      const l = Number.parseInt(m[3], 10) || 0;
      won += w;
      drawn += d;
      lost += l;
      played += w + d + l;
    }
  }

  return { played, won, drawn, lost, gf, ga, hasGoalsData };
}

function PodiumCard({
  entry,
  selected,
  onSelect,
}: {
  entry: DynastyTop3Entry;
  selected: boolean;
  onSelect: () => void;
}) {
  const { record, score, rank, headlineReason, honors } = entry;
  const isFirst = rank === 1;
  const isSecond = rank === 2;

  const crownKind: DynastyPixelIconKind = isFirst
    ? 'crown_gold'
    : isSecond
      ? 'crown_silver'
      : 'crown_bronze';

  const frameClass = isFirst
    ? 'border-2 border-amber-300/80 bg-gradient-to-b from-amber-500/16 via-panel to-canvas shadow-lg'
    : isSecond
      ? 'border border-slate-300/50 bg-gradient-to-b from-slate-300/10 via-panel to-canvas'
      : 'border border-orange-400/45 bg-gradient-to-b from-orange-500/10 via-panel to-canvas';

  const rankBadgeClass = isFirst
    ? 'bg-amber-400 text-slate-950'
    : isSecond
      ? 'bg-slate-200 text-slate-950'
      : 'bg-orange-400 text-slate-950';

  const quoteAccentClass = isFirst
    ? 'border-l-amber-300 bg-amber-500/8 text-amber-50'
    : isSecond
      ? 'border-l-slate-300 bg-slate-300/6 text-slate-100'
      : 'border-l-orange-400 bg-orange-500/8 text-orange-50';

  // Desktop Olympic order: 2nd (left) | 1st (center, taller) | 3rd (right)
  // Mobile stack order: 1st -> 2nd -> 3rd
  const orderClass = isFirst
    ? 'order-1 md:order-2 md:-mt-3'
    : isSecond
      ? 'order-2 md:order-1'
      : 'order-3 md:order-3';

  const statusMeta = getDynastyStatusBadge(record.statusAtEnd);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`${orderClass} ${frameClass} ${
        selected ? 'ring-2 ring-amber-300/60' : ''
      } flex w-full flex-col justify-between rounded-lg p-3.5 text-left transition-colors duration-150 hover:border-amber-200/80 cursor-pointer break-keep`}
    >
      <div className="space-y-2.5">
        {/* Crown & Rank */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <PixelDynastyAwardIcon kind={crownKind} size={isFirst ? 26 : 22} />
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums whitespace-nowrap ${rankBadgeClass}`}
            >
              {isFirst ? '1위 · 왕조 MVP' : `${rank}위`}
            </span>
          </div>
          <span
            className={`rounded border px-1.5 py-px text-[9.5px] font-bold whitespace-nowrap ${statusMeta.cls}`}
          >
            {statusMeta.label}
          </span>
        </div>

        {/* Identity */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 min-w-0">
            {record.nationalityCode && record.nationalityCode !== 'UN' && (
              <CountryFlagSvg
                code={record.nationalityCode}
                nationality={record.nationality}
                size="sm"
              />
            )}
            <span className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
              {record.primaryPosition}
            </span>
            <h4 className="truncate text-sm sm:text-base font-black text-white">
              {record.name}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[10.5px] tabular-nums">
            {(() => {
              const netDelta = record.finalOvr - record.initialOvr;
              return (
                <span className="rounded bg-canvas px-1.5 py-0.5 font-bold text-slate-200 whitespace-nowrap">
                  OVR {record.initialOvr} → {record.finalOvr}
                  {netDelta !== 0 && (
                    <strong
                      className={`ml-1 ${
                        netDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {formatSignedInt(netDelta)}
                    </strong>
                  )}
                </span>
              );
            })()}
            {score.isStrictFranchise && (
              <span className="inline-flex items-center gap-0.5 rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-extrabold text-emerald-200 whitespace-nowrap">
                <PixelDynastyAwardIcon kind="franchise_shield" size={11} />
                프랜차이즈
              </span>
            )}
            {score.growthBadge && (
              <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-extrabold text-amber-200 whitespace-nowrap">
                {score.growthBadge}
              </span>
            )}
          </div>
        </div>

        {/* Pixel-Art Individual Honors Showcase */}
        {honors.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {honors.map((honor) => {
              const toneCls =
                honor.tone === 'gold'
                  ? 'border-amber-400/45 bg-canvas text-amber-200'
                  : honor.tone === 'emerald'
                    ? 'border-emerald-400/40 bg-canvas text-emerald-200'
                    : honor.tone === 'crimson'
                      ? 'border-rose-400/45 bg-canvas text-rose-200'
                      : 'border-sky-400/40 bg-canvas text-sky-200';
              return (
                <span
                  key={honor.key}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${toneCls}`}
                >
                  <PixelDynastyAwardIcon
                    kind={honor.iconKind}
                    size={15}
                    title={honor.label}
                  />
                  <span>{honor.label}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Hype Narrative One-Liner */}
        <p
          className={`rounded-r border-l-2 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed ${quoteAccentClass}`}
        >
          {headlineReason}
        </p>

        {/* Full 3-Year Stats Grid */}
        <div className="grid grid-cols-5 gap-px overflow-hidden rounded-md border border-line bg-line text-center tabular-nums">
          {[
            { label: '출전', val: `${record.apps}` },
            { label: '골', val: `${record.goals}` },
            { label: '도움', val: `${record.assists}` },
            { label: 'CS', val: `${record.cleanSheets}` },
            { label: '평점', val: formatDecimal2(record.avgRating), highlight: true },
          ].map((s) => (
            <div key={s.label} className="bg-canvas px-1 py-1.5">
              <div className="text-[9px] text-slate-400">{s.label}</div>
              <div
                className={`mt-0.5 text-[11px] sm:text-xs font-black ${
                  s.highlight ? 'text-amber-300' : 'text-white'
                }`}
              >
                {s.val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Podium Plinth Step */}
      <div
        className={`mt-3 flex items-center justify-between rounded-sm px-2.5 py-1 text-[10px] font-black tabular-nums ${
          isFirst
            ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
            : isSecond
              ? 'bg-slate-300/12 text-slate-200 border border-slate-400/30'
              : 'bg-orange-500/12 text-orange-200 border border-orange-400/30'
        }`}
      >
        <span>{rank}위 단상</span>
        <span>
          {record.seasonsPresent.map((s) => `S${s}`).join('·')} · 상세 보기 →
        </span>
      </div>
    </button>
  );
}

function AwardCard({
  award,
  iconKind,
  fallbackTitle,
}: {
  award: DynastyAwardWinner | null;
  iconKind: DynastyPixelIconKind;
  fallbackTitle: string;
}) {
  if (!award) {
    return (
      <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs text-slate-500">
        <div className="flex items-center gap-2 font-bold text-slate-400">
          <PixelDynastyAwardIcon kind={iconKind} size={22} />
          <span>{fallbackTitle}</span>
        </div>
        <div className="mt-2">해당 부문 수상 기록이 없습니다.</div>
      </div>
    );
  }

  const statusMeta = getDynastyStatusBadge(award.record.statusAtEnd);

  return (
    <div className="rounded-lg border border-amber-400/25 bg-canvas p-3.5 flex items-center justify-between gap-3 break-keep">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-amber-400/35 bg-amber-500/10">
          <PixelDynastyAwardIcon kind={iconKind} size={28} title={award.title} />
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-amber-300 whitespace-nowrap">
              {award.title}
            </span>
            <span className="rounded border border-line bg-panel px-1.5 py-px text-[9.5px] font-bold text-slate-300 whitespace-nowrap">
              {award.qualificationLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            {award.record.nationalityCode && award.record.nationalityCode !== 'UN' && (
              <CountryFlagSvg
                code={award.record.nationalityCode}
                nationality={award.record.nationality}
                size="xs"
              />
            )}
            <span className="rounded bg-raised px-1 py-px text-[9.5px] font-black text-slate-200 whitespace-nowrap">
              {award.record.primaryPosition}
            </span>
            <span className="truncate text-sm font-black text-white">
              {award.record.name}
            </span>
            {award.record.statusAtEnd !== 'active' && (
              <span
                className={`rounded border px-1 py-px text-[9px] font-bold whitespace-nowrap ${statusMeta.cls}`}
              >
                {statusMeta.label}
              </span>
            )}
          </div>
          <div className="text-[10.5px] text-slate-400 tabular-nums truncate">
            {award.secondarySummary}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0 tabular-nums">
        <div className="text-[9.5px] font-bold text-slate-400">
          {award.primaryMetricLabel}
        </div>
        <div className="font-display text-xl sm:text-2xl font-black text-amber-300 leading-none">
          {award.primaryMetricValue}
        </div>
      </div>
    </div>
  );
}

export function DynastyHallOfFameView(props: DynastyHallOfFameViewProps) {
  const [activeTab, setActiveTab] = useState<DynastyHallOfFameTabId>('honors');
  const [selectedTopPlayerId, setSelectedTopPlayerId] = useState<string | null>(null);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<RecordSortKey>('apps');
  const [posFilter, setPosFilter] = useState<RecordPosFilter>('ALL');
  const [franchiseOnly, setFranchiseOnly] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabIds = useMemo(() => HOF_TABS.map((t) => t.id), []);

  const swipeHandlers = useTabSwipeAndKeys({
    tabs: tabIds,
    activeTab,
    onChangeTab: setActiveTab,
    isModal: Boolean(props.isModal),
    containerRef,
  });

  const resolvedLedger = useMemo(() => {
    if (
      props.dynastyPlayerLedger &&
      Object.keys(props.dynastyPlayerLedger).length > 0
    ) {
      return enrichDynastyLedgerForDisplay({
        ledger: props.dynastyPlayerLedger,
        seasonSnapshots: props.seasonSnapshots,
        dynastyBestXi: props.dynastyBestXi,
        finalStarters: props.finalStarters,
        finalBench: props.finalBench,
        finalFormation: props.formation,
      });
    }
    return backfillDynastyPlayerLedger({
      seasonSnapshots: props.seasonSnapshots,
      dynastyBestXi: props.dynastyBestXi,
      currentSquad: [...props.finalStarters, ...props.finalBench],
      currentSeasonNumber: 3,
      completed: true,
    });
  }, [
    props.dynastyPlayerLedger,
    props.seasonSnapshots,
    props.dynastyBestXi,
    props.finalStarters,
    props.finalBench,
    props.formation,
  ]);

  const report = useMemo(
    () =>
      evaluateDynastyHallOfFame(resolvedLedger, {
        preferredFormation: props.formation,
        seasonSnapshots: props.seasonSnapshots,
        managerTraitId: props.managerTraitId,
        trophyCabinet: props.trophyCabinet,
      }),
    [
      resolvedLedger,
      props.formation,
      props.seasonSnapshots,
      props.managerTraitId,
      props.trophyCabinet,
    ],
  );

  const aggRecord = useMemo(
    () => resolveAggregateRecord(props.seasonSnapshots),
    [props.seasonSnapshots],
  );

  const filteredRecords = useMemo<DynastyScoredPlayer[]>(() => {
    return report.allRecords
      .filter((entry) => {
        if (posFilter !== 'ALL' && entry.record.position !== posFilter) {
          return false;
        }
        if (franchiseOnly && !entry.score.isStrictFranchise) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ra = a.record;
        const rb = b.record;
        switch (sortKey) {
          case 'goals':
            return (
              rb.goals - ra.goals ||
              rb.assists - ra.assists ||
              rb.apps - ra.apps
            );
          case 'assists':
            return (
              rb.assists - ra.assists ||
              rb.goals - ra.goals ||
              rb.apps - ra.apps
            );
          case 'avgRating':
            return (
              rb.avgRating - ra.avgRating ||
              rb.apps - ra.apps ||
              b.score.finalScore - a.score.finalScore
            );
          case 'cleanSheets':
            return (
              rb.cleanSheets - ra.cleanSheets ||
              rb.apps - ra.apps ||
              rb.avgRating - ra.avgRating
            );
          case 'ovrGrowth':
            return (
              rb.ovrGrowth - ra.ovrGrowth ||
              rb.finalOvr - ra.finalOvr ||
              rb.apps - ra.apps
            );
          default:
            return (
              rb.apps - ra.apps ||
              rb.starts - ra.starts ||
              b.score.finalScore - a.score.finalScore
            );
        }
      });
  }, [report.allRecords, posFilter, franchiseOnly, sortKey]);

  const selectedTopEntry = useMemo(
    () =>
      report.top3Players.find(
        (t) => t.record.playerId === selectedTopPlayerId,
      ) ?? null,
    [report.top3Players, selectedTopPlayerId],
  );

  const departedCount = useMemo(
    () => report.allRecords.filter((r) => r.record.statusAtEnd !== 'active').length,
    [report.allRecords],
  );

  const safeAvatar = props.managerAvatar ?? DEFAULT_MANAGER_AVATAR;

  return (
    <div
      ref={containerRef}
      {...swipeHandlers}
      className="space-y-4 break-keep"
    >
      {/* ═══ PIXEL-ART DYNASTY HALL OF FAME BANNER HEADER ═══ */}
      <section className="overflow-hidden rounded-lg border border-amber-400/40 bg-panel">
        <div className="border-b border-amber-400/25 bg-canvas">
          <DynastyHallOfFameBannerSvg
            managerAvatar={safeAvatar}
            clubPrimaryColor={props.clubProfile.primaryColor}
            clubSecondaryColor={props.clubProfile.secondaryColor}
            leagueId={props.leagueId}
            leagueTitles={props.leagueTitles}
            cupTitles={props.cupTitles}
            uclTitles={props.uclTitles}
          />
        </div>

        {/* Title & Score Strip */}
        <div className="p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <JerseySvg
                primaryColor={props.clubProfile.primaryColor}
                secondaryColor={props.clubProfile.secondaryColor}
                pattern={props.clubProfile.pattern}
                label={props.clubProfile.shortName}
                size={40}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-amber-400 px-1.5 py-px text-[10px] font-black text-slate-950 tabular-nums whitespace-nowrap">
                    {props.rank ? `#${props.rank} · ` : ''}
                    {props.grade}
                  </span>
                  <h3 className="truncate text-sm sm:text-lg font-black text-white">
                    {props.clubProfile.name} 왕조 명예의 전당
                  </h3>
                  {props.clubTier && <ClubTierBadge tier={props.clubTier} />}
                  {props.previousRule && <PreviousRuleBadge />}
                  {props.hasLeagueThreepeat && (
                    <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-px text-[9.5px] font-extrabold text-emerald-200 whitespace-nowrap">
                      리그 쓰리핏
                    </span>
                  )}
                  {props.hasUclThreepeat && (
                    <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-px text-[9.5px] font-extrabold text-violet-200 whitespace-nowrap">
                      UCL 쓰리핏
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400 truncate">
                  {formatManagerTitle(props.managerName)} · {props.leagueKoreanName} · S1–S3 완주 (선수{' '}
                  {report.allRecords.length}명 기록)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <div className="text-right tabular-nums">
                <div className="text-[10px] font-bold text-amber-300/80">
                  왕조 종합 점수
                </div>
                <div className="font-display text-xl sm:text-2xl font-black text-amber-300 leading-none">
                  {props.dynastyScore.toLocaleString()} PTS
                </div>
              </div>
              {props.onExpandModal && (
                <button
                  type="button"
                  onClick={props.onExpandModal}
                  className="btn-ghost min-h-[32px] px-2.5 py-1.5 text-xs border-amber-400/35 text-amber-200 hover:bg-amber-500/10"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>크게 보기</span>
                </button>
              )}
              {props.headerActions}
            </div>
          </div>

          {/* 3-Season Summary Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-md border border-line bg-line text-center tabular-nums">
            <div className="bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-slate-400">구단명 · 무대</div>
              <div className="mt-0.5 truncate text-xs sm:text-sm font-black text-white">
                {props.clubProfile.name}
              </div>
              <div className="text-[9.5px] text-slate-400 truncate">
                {props.leagueKoreanName} 3시즌
              </div>
            </div>
            <div className="bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-slate-400">3시즌 통합 전적</div>
              <div className="mt-0.5 text-xs sm:text-sm font-black text-emerald-300 whitespace-nowrap">
                {aggRecord.won}승 {aggRecord.drawn}무 {aggRecord.lost}패
              </div>
              <div className="text-[9.5px] text-slate-400 whitespace-nowrap">
                총 {aggRecord.played}경기
              </div>
            </div>
            <div className="bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-slate-400">총 우승 횟수</div>
              <div className="mt-0.5 text-xs sm:text-sm font-black text-amber-300 whitespace-nowrap">
                {props.totalTrophies}관왕
              </div>
              <div className="text-[9.5px] text-slate-400 whitespace-nowrap">
                리그 {props.leagueTitles} · 컵 {props.cupTitles} · UCL {props.uclTitles}
              </div>
            </div>
            <div className="bg-canvas px-2.5 py-2">
              <div className="text-[10px] text-slate-400">총 득점 / 실점</div>
              <div className="mt-0.5 text-xs sm:text-sm font-black text-sky-300 whitespace-nowrap">
                {aggRecord.hasGoalsData
                  ? `${aggRecord.gf}득점 / ${aggRecord.ga}실점`
                  : `트레블 ${props.trebleCount}회`}
              </div>
              <div className="text-[9.5px] text-slate-400 whitespace-nowrap">
                {aggRecord.hasGoalsData
                  ? `득실 ${formatSignedInt(aggRecord.gf - aggRecord.ga, '0')}`
                  : '공식전 누적'}
              </div>
            </div>
          </div>
        </div>

        {/* 3-Tab Navigation */}
        <div
          role="tablist"
          aria-label="왕조 명예의 전당 탭"
          className="flex items-stretch gap-2 sm:gap-4 overflow-x-auto border-t border-line px-3.5 sm:px-4"
        >
          {HOF_TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex min-h-[42px] shrink-0 items-center border-b-2 px-1 text-xs font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-amber-400 text-amber-200'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      <div data-swipe-body className="space-y-4">
      {/* ═══ TAB 1: TOP 3 PODIUM · 4 MAJOR AWARDS · FRANCHISE STARS ═══ */}
      {activeTab === 'honors' && (
        <div className="space-y-4">
          {/* TOP 3 Pixel Podium */}
          <section className="rounded-lg border border-line bg-panel p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="hud-title hud-title--gold text-xs sm:text-sm">
                  왕조 최고의 선수 TOP 3
                </h4>
                <p className="text-[11px] text-slate-400">
                  출전 볼륨 · 평균 평점 · 공수 기여 · 언더독 성장 서사 종합 선정 (카드를 누르면 시즌별 기록)
                </p>
              </div>
              <span className="hud-chip border-amber-400/35 bg-amber-500/10 text-amber-200 whitespace-nowrap">
                퍼포먼스 중심 선정
              </span>
            </div>

            {report.top3Players.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-1">
                {report.top3Players.map((entry) => (
                  <PodiumCard
                    key={entry.record.playerId}
                    entry={entry}
                    selected={selectedTopPlayerId === entry.record.playerId}
                    onSelect={() =>
                      setSelectedTopPlayerId((prev) =>
                        prev === entry.record.playerId ? null : entry.record.playerId,
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state py-6">
                선정 가능한 공식전 누적 기록이 아직 없습니다.
              </div>
            )}

            {selectedTopEntry && (
              <div className="pt-1">
                <DynastyPlayerBreakdownCard
                  record={selectedTopEntry.record}
                  growthBadge={selectedTopEntry.score.growthBadge}
                  isFranchise={selectedTopEntry.score.isStrictFranchise}
                  headlineReason={selectedTopEntry.headlineReason}
                />
              </div>
            )}
          </section>

          {/* 3-Season 4 Major Individual Awards (2x2 Grid) */}
          <section className="rounded-lg border border-line bg-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="hud-title hud-title--gold text-xs sm:text-sm">
                왕조 4대 개인 기록상
              </h4>
              <span className="text-[11px] text-slate-400">
                리그 · 자국 컵 · UCL 3시즌 공식전 통합
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <AwardCard
                award={report.dynastyAwards.goldenBoot}
                iconKind="golden_boot"
                fallbackTitle="3년 최다 득점"
              />
              <AwardCard
                award={report.dynastyAwards.ratingKing}
                iconKind="rating_king"
                fallbackTitle="3년 최고 평점"
              />
              <AwardCard
                award={report.dynastyAwards.playmakerKing}
                iconKind="playmaker_king"
                fallbackTitle="3년 최다 어시스트"
              />
              <AwardCard
                award={report.dynastyAwards.goldenGlove}
                iconKind="golden_glove"
                fallbackTitle="3년 최다 클린시트"
              />
            </div>
          </section>

          {/* Franchise Stars Zone (Strict 3-Season One-Club Men) */}
          <section className="rounded-lg border border-emerald-400/25 bg-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PixelDynastyAwardIcon kind="franchise_shield" size={22} />
                <div>
                  <h4 className="hud-title text-xs sm:text-sm text-emerald-200">
                    프랜차이즈 스타 (3시즌 원클럽맨)
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    시즌 1~3 전 시즌 재적 · 단 한 번의 이적/방출/이탈도 없었던 구단의 심장
                  </p>
                </div>
              </div>
              <span className="hud-chip border-emerald-400/35 bg-emerald-500/12 text-emerald-200 tabular-nums whitespace-nowrap">
                {report.franchiseStars.length}명
              </span>
            </div>

            {report.franchiseStars.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {report.franchiseStars.map(({ record, score }) => {
                  const isGkDef =
                    record.position === 'GK' || record.position === 'DF';
                  return (
                    <div
                      key={`fr-${record.playerId}`}
                      className="rounded-md border border-emerald-400/25 bg-canvas px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          {record.nationalityCode && record.nationalityCode !== 'UN' && (
                            <CountryFlagSvg
                              code={record.nationalityCode}
                              nationality={record.nationality}
                              size="xs"
                            />
                          )}
                          <span className="rounded bg-raised px-1 py-px text-[9.5px] font-black text-emerald-200 whitespace-nowrap">
                            {record.primaryPosition}
                          </span>
                          <span className="truncate text-xs font-extrabold text-white">
                            {record.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 tabular-nums">
                          <span className="font-bold text-emerald-300">S1–S3 개근</span>
                          <span>·</span>
                          <span>{record.apps}경기</span>
                          <span>·</span>
                          <span>
                            {isGkDef
                              ? `${record.cleanSheets}CS · ${record.goals}G`
                              : `${record.goals + record.assists}공격P (${record.goals}G ${record.assists}A)`}
                          </span>
                          {score.growthBadge && (
                            <span className="text-amber-300 font-bold">
                              · {score.growthBadge}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-display text-sm font-black text-amber-300">
                          ★{formatDecimal2(record.avgRating)}
                        </div>
                        <div className="text-[9.5px] text-slate-400">
                          OVR {record.initialOvr}→{record.finalOvr}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state py-5">
                시즌 1부터 3까지 한 번도 팀을 떠나지 않고 뛴 프랜차이즈 스타가 없습니다.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ═══ TAB 2: GOLD-TRIMMED DYNASTY BEST XI FORMATION ═══ */}
      {activeTab === 'best_xi' && (
        <section className="rounded-lg border border-amber-400/25 bg-panel p-3.5 sm:p-4">
          <DynastyBestXiPitch bestXI={report.bestXI} />
        </section>
      )}

      {/* ═══ TAB 3: FULL 3-SEASON CAREER LEDGER (ALL ACTIVE + DEPARTED PLAYERS) ═══ */}
      {activeTab === 'records' && (
        <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="hud-title text-xs sm:text-sm">
                전체 누적 기록실 ({report.allRecords.length}명)
              </h4>
              <p className="text-[11px] text-slate-400">
                현재 스쿼드 및 도중 이적·방출·임대 종료·은퇴 선수({departedCount}명) 전원 통합 기록 · 행을 누르면 시즌별 상세
              </p>
            </div>

            <button
              type="button"
              onClick={() => setFranchiseOnly((v) => !v)}
              aria-pressed={franchiseOnly}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-extrabold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                franchiseOnly
                  ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200'
                  : 'border-line bg-canvas text-slate-300 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>프랜차이즈만 보기</span>
            </button>
          </div>

          {/* Filters & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['ALL', '전체'],
                  ['FW', 'FW'],
                  ['MF', 'MF'],
                  ['DF', 'DF'],
                  ['GK', 'GK'],
                ] as [RecordPosFilter, string][]
              ).map(([pos, label]) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                    posFilter === pos
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                      : 'bg-canvas text-slate-400 border border-line hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['apps', '출전순'],
                  ['goals', '득점순'],
                  ['assists', '도움순'],
                  ['avgRating', '평점순'],
                  ['cleanSheets', '클린시트순'],
                  ['ovrGrowth', '성장폭순'],
                ] as [RecordSortKey, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortKey(key)}
                  className={`rounded-md px-2 py-1 text-[10.5px] font-bold cursor-pointer whitespace-nowrap ${
                    sortKey === key
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                      : 'bg-canvas text-slate-400 border border-line hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="empty-state py-6">
              선택한 조건에 해당하는 선수 기록이 없습니다.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-line bg-canvas">
              <table className="w-full text-left text-[11px] sm:text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-line bg-panel text-[10px] text-slate-400">
                    <th className="px-2.5 py-2 font-bold whitespace-nowrap">선수</th>
                    <th className="px-2 py-2 text-center font-bold whitespace-nowrap">재적</th>
                    <th className="px-2 py-2 text-right font-bold whitespace-nowrap">출전</th>
                    <th className="px-2 py-2 text-right font-bold whitespace-nowrap">골</th>
                    <th className="px-2 py-2 text-right font-bold whitespace-nowrap">도움</th>
                    <th className="px-2 py-2 text-right font-bold whitespace-nowrap">CS</th>
                    <th className="px-2 py-2 text-right font-bold whitespace-nowrap">평점</th>
                    <th className="px-2.5 py-2 text-right font-bold whitespace-nowrap">OVR 성장</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredRecords.map(({ record, score }) => {
                    const expanded = expandedRowId === record.playerId;
                    const statusMeta = getDynastyStatusBadge(record.statusAtEnd);
                    return (
                      <Fragment key={record.playerId}>
                        <tr
                          onClick={() =>
                            setExpandedRowId((prev) =>
                              prev === record.playerId ? null : record.playerId,
                            )
                          }
                          className={`cursor-pointer transition-colors duration-150 ${
                            expanded ? 'bg-amber-500/10' : 'hover:bg-hover'
                          }`}
                        >
                          <td className="px-2.5 py-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-[140px]">
                              {record.nationalityCode && record.nationalityCode !== 'UN' && (
                                <CountryFlagSvg
                                  code={record.nationalityCode}
                                  nationality={record.nationality}
                                  size="xs"
                                />
                              )}
                              <span className="rounded bg-raised px-1 py-px text-[9.5px] font-black text-amber-200 whitespace-nowrap">
                                {record.primaryPosition}
                              </span>
                              <span className="font-extrabold text-white whitespace-nowrap">
                                {record.name}
                              </span>
                              <span
                                className={`rounded border px-1 py-px text-[9px] font-bold whitespace-nowrap ${statusMeta.cls}`}
                              >
                                {statusMeta.label}
                              </span>
                              {score.isStrictFranchise && (
                                <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1 py-px text-[9px] font-extrabold text-emerald-200 whitespace-nowrap">
                                  프랜차이즈
                                </span>
                              )}
                              {score.growthBadge && (
                                <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1 py-px text-[9px] font-extrabold text-amber-200 whitespace-nowrap">
                                  {score.growthBadge}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center text-[10.5px] text-slate-300 whitespace-nowrap">
                            {record.seasonsPresent.map((s) => `S${s}`).join('·')}
                          </td>
                          <td className="px-2 py-2 text-right font-bold text-white whitespace-nowrap">
                            {record.apps}
                            <span className="ml-0.5 text-[9.5px] font-normal text-slate-500">
                              ({record.starts})
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-bold text-emerald-300">
                            {record.goals}
                          </td>
                          <td className="px-2 py-2 text-right font-bold text-sky-300">
                            {record.assists}
                          </td>
                          <td className="px-2 py-2 text-right text-slate-300">
                            {record.cleanSheets}
                          </td>
                          <td className="px-2 py-2 text-right font-black text-amber-300">
                            {record.apps > 0 ? formatDecimal2(record.avgRating) : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-right whitespace-nowrap">
                            {(() => {
                              const netDelta = record.finalOvr - record.initialOvr;
                              return (
                                <>
                                  <span className="text-slate-200 font-bold">
                                    {record.initialOvr}→{record.finalOvr}
                                  </span>
                                  {netDelta !== 0 && (
                                    <span
                                      className={`ml-1 text-[10px] font-black ${
                                        netDelta > 0
                                          ? 'text-emerald-300'
                                          : 'text-rose-300'
                                      }`}
                                    >
                                      {formatSignedInt(netDelta)}
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="bg-panel">
                            <td colSpan={8} className="p-2.5 sm:p-3">
                              <DynastyPlayerBreakdownCard
                                record={record}
                                growthBadge={score.growthBadge}
                                isFranchise={score.isStrictFranchise}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      </div>
    </div>
  );
}

export interface DynastyHallOfFameModalProps extends DynastyHallOfFameViewProps {
  onClose: () => void;
}

export function DynastyHallOfFameModal({
  onClose,
  ...viewProps
}: DynastyHallOfFameModalProps) {
  useBodyScrollLock(true);
  const modalRef = useRef<HTMLDivElement | null>(null);
  useModalEscape(onClose, true, modalRef);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${viewProps.clubProfile.name} 왕조 명예의 전당`}
        className="modal-panel modal-panel--ceremony modal-panel--gold flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[92dvh] sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <div className="min-w-0">
            <h2 className="modal-title modal-title--gold truncate">
              {viewProps.clubProfile.name} — 3시즌 왕조 명예의 전당
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-5">
          <DynastyHallOfFameView
            {...viewProps}
            isModal
            onExpandModal={undefined}
          />
        </div>

        <div className="modal-footer shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary px-5 py-2 text-xs"
          >
            결산 화면으로 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
}
