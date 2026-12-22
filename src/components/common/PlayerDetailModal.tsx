import { ArrowRight, Crown, Diamond, Flame, Star, Trophy, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FatigueChip } from './FatigueChip';
import { PlayerComparePanel } from './PlayerComparePanel';
import { evaluateManagerPlayerSynergy } from '../../data/managerTraits';
import { PLAYSTYLES } from '../../data/playstyles';
import {
  evaluateSquadAwakeningReadiness,
  isEligibleForFocusedDevelopment,
  MAX_FOCUSED_DEVELOPMENT_PLAYERS,
} from '../../engine/awakeningEngine';
import {
  computeFullPlayerOvrBreakdown,
  getInjuryOvrPenalty,
  getInjuryTooltip,
  getMoraleLabel,
  getMoraleOvrBonus,
  getMoraleTier,
  isPlayerActivelyInjured,
  isPlayerRecoveringRust,
} from '../../engine/conditionEngine';
import {
  evaluatePositionFit,
  formatMainPositions,
} from '../../engine/positionEngine';
import { TACTICS } from '../../engine/tacticEngine';
import {
  getYouthScoutReport,
  isHomegrownYouthPlayer,
  sanitizeYouthScoutNoteText,
} from '../../engine/youthAcademyEngine';
import { useGame } from '../../store/GameContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { PlayerConditionState } from '../../types/condition';
import type {
  AwakeningPremonitionRecord,
  ManagerTraitId,
  PlayerSlotSynergy,
} from '../../types/game';
import type { PlayerSeasonStats } from '../../types/league';
import {
  getCardTier,
  getClassicClubSubtitle,
  getClassicEra,
  getClassicEraMeta,
  LEAGUE_LABELS,
  POSITION_LABELS,
} from '../../types/player';
import type {
  Player,
  PlayerAwakeningRecord,
  SubPosition,
} from '../../types/player';
import type { PlayerCompetitionStatsBreakdown } from '../../utils/playerLookup';
import {
  buildGrowthLogContext,
  PlayerGrowthDetailPanel,
} from '../league/SquadGrowthHistoryTab';
import { CountryFlagSvg } from './CountryFlagSvg';
import { PixelStatusIcon } from './PixelStatusIcon';
import { PlayerSubAttributesCard } from './PlayerSubAttributesCard';

interface PlayerDetailModalProps {
  player: Player | null;
  slotSubPosition?: SubPosition;
  slotSynergy?: PlayerSlotSynergy | null;
  managerTraitId?: ManagerTraitId | null;
  managerRating?: number;
  seasonStats?: PlayerSeasonStats | null;
  competitionStats?: PlayerCompetitionStatsBreakdown | null;
  condition?: PlayerConditionState | null;
  /** When true (e.g. Dream Match / Hall of Fame / Multiplayer), do not fall back to single-player GameContext season state */
  ignoreSeasonCondition?: boolean;
  /** Optional explicit overrides for Multiplayer League / isolated views */
  adaptationMatchesRemaining?: number;
  focusedPlayerIdsOverride?: string[];
  awakeningPremonitionsOverride?: Record<string, AwakeningPremonitionRecord>;
  awakenedPlayersOverride?: Record<string, PlayerAwakeningRecord>;
  onToggleFocusedPlayerOverride?: (playerId: string) => void;
  /** v12.78 teammates for the [1:1 비교] tab (none = no tab) */
  comparePool?: Player[];
  /** v12.78 swap this player's squad place with the compared one */
  onSwapWithPlayer?: (otherPlayerId: string) => void;
  onClose: () => void;
}

export function PlayerDetailModal({
  player,
  slotSubPosition,
  slotSynergy = null,
  managerTraitId = null,
  managerRating,
  seasonStats = null,
  competitionStats = null,
  condition: conditionProp = null,
  ignoreSeasonCondition = false,
  adaptationMatchesRemaining,
  focusedPlayerIdsOverride,
  awakeningPremonitionsOverride,
  awakenedPlayersOverride,
  onToggleFocusedPlayerOverride,
  comparePool,
  onSwapWithPlayer,
  onClose,
}: PlayerDetailModalProps) {
  const { state, toggleFocusedDevelopmentPlayer } = useGame();
  useBodyScrollLock(Boolean(player));
  // v12.43.0: [성장 기록] subtab — keyed by player id so a newly opened player starts on [프로필]
  // v12.78 the same for [1:1 비교]
  const [subTab, setSubTab] = useState<{ playerId: string; tab: 'growth' | 'compare' } | null>(null);
  const condition = ignoreSeasonCondition
    ? conditionProp
    : (conditionProp ??
      (player ? (state.season?.playerConditions?.[player.id] ?? null) : null));

  useEffect(() => {
    if (!player) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [player, onClose]);

  if (!player) return null;

  const hasExplicitOverride = Boolean(
    focusedPlayerIdsOverride !== undefined ||
      awakeningPremonitionsOverride !== undefined ||
      adaptationMatchesRemaining !== undefined ||
      onToggleFocusedPlayerOverride !== undefined,
  );
  const isInUserCurrentSquad = hasExplicitOverride
    ? Boolean(onToggleFocusedPlayerOverride)
    : !ignoreSeasonCondition &&
      Boolean(state.season) &&
      [...state.starters, ...state.bench].some((p) => p?.id === player.id);
  const effectiveAwakenedPlayers = hasExplicitOverride
    ? awakenedPlayersOverride
    : state.season?.awakenedPlayers;
  const focusedIds = hasExplicitOverride
    ? (focusedPlayerIdsOverride ?? [])
    : (state.season?.focusedDevelopmentPlayerIds ?? []);
  const isFocusedDev = isInUserCurrentSquad && focusedIds.includes(player.id);
  const canToggleFocusedDev =
    isInUserCurrentSquad &&
    isEligibleForFocusedDevelopment(player, effectiveAwakenedPlayers) &&
    (isFocusedDev || focusedIds.length < MAX_FOCUSED_DEVELOPMENT_PLAYERS);
  const premonitionRec = hasExplicitOverride
    ? (awakeningPremonitionsOverride?.[player.id] ?? null)
    : isInUserCurrentSquad
      ? (state.season?.awakeningPremonitions?.[player.id] ?? null)
      : null;
  const adaptationRem =
    adaptationMatchesRemaining !== undefined
      ? adaptationMatchesRemaining
      : isInUserCurrentSquad
        ? (state.season?.playerAdaptationMatches?.[player.id] ?? 0)
        : 0;
  const handleToggleFocused = onToggleFocusedPlayerOverride ?? toggleFocusedDevelopmentPlayer;
  const showGrowthSubtab =
    (isInUserCurrentSquad && !hasExplicitOverride) ||
    Boolean(player.growthLog && player.growthLog.length > 0);
  const showCompareSubtab = (comparePool ?? []).some((p) => p.id !== player.id);
  const activeSubTab = subTab && subTab.playerId === player.id ? subTab.tab : null;
  const growthTabActive = showGrowthSubtab && activeSubTab === 'growth';
  const compareTabActive = showCompareSubtab && activeSubTab === 'compare';
  const subTabCount = 1 + (showGrowthSubtab ? 1 : 0) + (showCompareSubtab ? 1 : 0);

  const tier = getCardTier(player);
  const isLegend = tier === 'legend';
  const classicEra = isLegend ? getClassicEra(player) : null;
  const eraMeta = classicEra ? getClassicEraMeta(classicEra) : null;
  const isSuperstar = tier === 'superstar';

  const fit = slotSubPosition
    ? evaluatePositionFit(player, slotSubPosition, managerTraitId)
    : null;
  const mgrSynergy = evaluateManagerPlayerSynergy(
    player,
    managerTraitId,
    managerRating,
  );
  const playerSynBonus = slotSynergy?.neighborBonus ?? 0;
  const managerSynBonus = slotSynergy
    ? slotSynergy.managerBonus
    : mgrSynergy.isMatch
      ? 1
      : 0;
  const synBonus = playerSynBonus + managerSynBonus;
  const ovrBr = computeFullPlayerOvrBreakdown({
    baseOvr: player.ovr,
    positionPenalty: fit?.penalty ?? 0,
    playerSynergyBonus: playerSynBonus,
    managerBonus: managerSynBonus,
    condition,
  });
  const awakeningReadiness = evaluateSquadAwakeningReadiness({
    player,
    managerTraitId,
    slotSynergy,
    condition,
    positionPenalty: fit?.penalty ?? 0,
  });
  const displayOvr = ovrBr.finalEffectiveOvr;
  const hasAnyOvrMod =
    ovrBr.positionPenalty !== 0 ||
    ovrBr.synergyBonus !== 0 ||
    ovrBr.moraleBonus !== 0 ||
    ovrBr.injuryPenalty !== 0;
  const clubHonors = competitionStats?.clubSeasonHonors ?? [];

  const transferHistory =
    competitionStats?.transferHistory ??
    seasonStats?.transferHistory ??
    [];
  const displayClub = isLegend
    ? getClassicClubSubtitle(player)
    : (competitionStats?.currentClubName ??
      seasonStats?.teamName ??
      player.club);

  // v12.88 once drafted, the real club the player came from (player.club) was missing from 전 소속
  const movedFromOriginalClub = !isLegend && Boolean(player.club) && displayClub !== player.club;
  const formerClubList = Array.from(
    new Set([...(movedFromOriginalClub ? [player.club] : []), ...(player.formerClubs ?? [])]),
  ).filter((c) => c && c !== displayClub);

  const hasBreakdown = Boolean(
    competitionStats &&
      (competitionStats.league ||
        competitionStats.cup ||
        competitionStats.ucl ||
        competitionStats.total),
  );
  const isDefenderOrGk = player.position === 'GK' || player.position === 'DF';

  const breakdownRows: {
    label: string;
    st: PlayerSeasonStats | null;
    isTotal?: boolean;
  }[] = competitionStats
    ? [
        { label: '리그', st: competitionStats.league },
        { label: '자국 컵', st: competitionStats.cup },
        { label: '챔피언스리그', st: competitionStats.ucl },
        { label: '시즌 통합', st: competitionStats.total, isTotal: true },
      ]
    : [];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`modal-panel flex w-full max-w-lg max-h-[90dvh] flex-col overflow-hidden ${
          player.awakening
            ? 'modal-panel--crimson border-rose-500/60'
            : isLegend
              ? 'modal-panel--gold border-amber-400/60'
              : isSuperstar
                ? 'border-cyan-400/60'
                : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 ${
            player.awakening
              ? 'border-rose-500/35 bg-gradient-to-r from-[#241014] via-panel to-panel'
              : isLegend
                ? 'border-amber-500/30 bg-gradient-to-r from-amber-950/60 via-raised to-panel'
                : isSuperstar
                  ? 'border-cyan-500/30 bg-gradient-to-r from-cyan-950/55 via-raised to-panel'
                  : 'border-line'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {player.awakening && (() => {
                const awakenedAfterOvr =
                  player.awakening.originalOvr + player.awakening.ovrGain;
                const seasonTag = player.awakening.awakenedSeasonNumber
                  ? `S${player.awakening.awakenedSeasonNumber} `
                  : '';
                return (
                  <span className="inline-flex items-center gap-1 rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-rose-200 whitespace-nowrap">
                    <Flame className="w-3 h-3 text-rose-400" />
                    {seasonTag}포텐 각성 {player.awakening.originalOvr}→{awakenedAfterOvr} (+{player.awakening.ovrGain})
                  </span>
                );
              })()}
              {isLegend && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black whitespace-nowrap ${
                    eraMeta?.badgeClass ?? 'bg-amber-400 text-slate-950'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  {eraMeta ? eraMeta.fullLabel : 'CLASSIC'}
                  {player.classicSeasonTag ? ` · ${player.classicSeasonTag}` : ''}
                </span>
              )}
              {isSuperstar && (
                <span className="inline-flex items-center gap-1 rounded bg-cyan-300 px-1.5 py-0.5 text-[10px] font-black text-slate-950 whitespace-nowrap">
                  <Diamond className="w-3 h-3" />
                  SUPERSTAR
                </span>
              )}
              <span className="hud-chip">{POSITION_LABELS[player.position]}</span>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                {movedFromOriginalClub ? `원소속 ${LEAGUE_LABELS[player.leagueId]}` : LEAGUE_LABELS[player.leagueId]}
              </span>
              {mgrSynergy.isMatch && (
                <span
                  title={mgrSynergy.reason}
                  className="inline-flex items-center gap-0.5 rounded bg-amber-400/10 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-amber-200 whitespace-nowrap"
                >
                  <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                  감독 궁합 +{mgrSynergy.bonus}
                </span>
              )}
            </div>

            <h3
              className={`modal-title truncate text-lg ${
                player.awakening
                  ? 'modal-title--crimson'
                  : isLegend
                    ? 'modal-title--gold'
                    : isSuperstar
                      ? 'before:bg-cyan-300'
                      : ''
              }`}
            >
              {player.name}
            </h3>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CountryFlagSvg
                  code={player.nationalityCode}
                  nationality={player.nationality}
                  size="sm"
                />
                {player.nationality}
              </span>
              <span className="min-w-0 font-semibold text-slate-200 break-keep">
                <span className="font-normal text-slate-600">·{'\u00a0'}</span>
                {displayClub}
              </span>
            </div>

            {formerClubList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">전 소속</span>
                {formerClubList.map((fc) => (
                  <span
                    key={fc}
                    className="hud-chip"
                  >
                    {fc}
                  </span>
                ))}
              </div>
            )}

            {/* Season Club Honors (League rank / Cup / UCL) */}
            {clubHonors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {clubHonors.map((honor) => (
                  <span
                    key={honor}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${
                      honor.includes('우승')
                        ? 'bg-amber-500/10 text-amber-200 border-amber-400/35'
                        : 'bg-slate-400/7 text-slate-300 border-line'
                    }`}
                  >
                    {honor.includes('우승') && (
                      <Trophy className="w-2.5 h-2.5 text-amber-300" />
                    )}
                    {honor}
                  </span>
                ))}
              </div>
            )}

            {/* Mid-season Transfer / Trade History Badge */}
            {transferHistory.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {transferHistory.map((tr, idx) => {
                  const isTrade = tr.type === 'trade';
                  return (
                    <span
                      key={`${tr.fromClubId}-${tr.toClubId}-${tr.round}-${idx}`}
                      className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        isTrade
                          ? 'border-sky-400/45 bg-sky-500/12 text-sky-200'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      }`}
                    >
                      {isTrade && (
                        <span className="text-[10px] font-black text-sky-300 whitespace-nowrap">
                          🔄 트레이드
                        </span>
                      )}
                      <span>{tr.fromClubName}</span>
                      <ArrowRight
                        className={`w-2.5 h-2.5 shrink-0 ${
                          isTrade ? 'text-sky-400' : 'text-emerald-400'
                        }`}
                      />
                      <span>{tr.toClubName}</span>
                      <span
                        className={`whitespace-nowrap ${
                          isTrade ? 'text-sky-300/80' : 'text-emerald-400/80'
                        }`}
                      >
                        (
                        {tr.windowLabel ??
                          (tr.competition === 'ucl'
                            ? 'UCL 특별'
                            : `${tr.round}R`)}
                        )
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 shrink-0">
            <div className="rounded-md border border-line-strong bg-raised px-3 py-1.5 text-center tabular-nums">
              <div className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                {hasAnyOvrMod ? '최종 실효 OVR' : 'OVR'}
              </div>
              <div className="flex flex-wrap items-baseline justify-center gap-1">
                <span
                  className={`font-display text-2xl font-bold leading-none ${
                    ovrBr.injuryPenalty < 0
                      ? 'text-rose-300'
                      : fit && fit.penalty < 0 && synBonus === 0
                        ? fit.fit === 'secondary'
                          ? 'text-amber-300'
                          : 'text-rose-400'
                        : isLegend
                          ? 'text-amber-300'
                          : isSuperstar
                            ? 'text-cyan-200'
                            : 'text-emerald-300'
                  }`}
                >
                  {displayOvr}
                </span>
                {synBonus > 0 && (
                  <span className="text-[10px] font-black text-emerald-300">
                    +{synBonus}
                  </span>
                )}
                {ovrBr.moraleBonus !== 0 && (
                  <span
                    className={`text-[10px] font-black ${
                      ovrBr.moraleBonus > 0 ? 'text-amber-300' : 'text-sky-300'
                    }`}
                  >
                    {ovrBr.moraleBonus > 0
                      ? `+${ovrBr.moraleBonus}`
                      : ovrBr.moraleBonus}
                  </span>
                )}
                {ovrBr.injuryPenalty < 0 && (
                  <span className="text-[10px] font-black text-rose-300 whitespace-nowrap">
                    {ovrBr.isUnavailableInjured ? '결장' : ovrBr.injuryPenalty}
                  </span>
                )}
              </div>
              {hasAnyOvrMod && (
                <div className="mt-0.5 text-[10px] font-bold text-slate-500 whitespace-nowrap">
                  기본 {player.ovr}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="modal-close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-4 p-4 sm:p-5">
          {subTabCount > 1 && (
            <div
              className={`grid gap-0.5 rounded-md border border-line bg-canvas p-0.5 ${
                subTabCount === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                onClick={() => setSubTab(null)}
                className={`min-h-8 rounded px-2 py-1 text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                  !growthTabActive && !compareTabActive ? 'bg-hover text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                프로필
              </button>
              {showGrowthSubtab && (
                <button
                  id="player-detail-growth-subtab-btn"
                  type="button"
                  onClick={() => setSubTab({ playerId: player.id, tab: 'growth' })}
                  className={`min-h-8 rounded px-2 py-1 text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    growthTabActive ? 'bg-hover text-sky-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  성장 기록
                </button>
              )}
              {showCompareSubtab && (
                <button
                  id="player-detail-compare-subtab-btn"
                  type="button"
                  onClick={() => setSubTab({ playerId: player.id, tab: 'compare' })}
                  className={`min-h-8 rounded px-2 py-1 text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                    compareTabActive ? 'bg-hover text-sky-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1:1 비교
                </button>
              )}
            </div>
          )}
          {compareTabActive ? (
            <PlayerComparePanel
              key={player.id}
              player={player}
              pool={comparePool ?? []}
              onSwap={
                onSwapWithPlayer
                  ? (otherId) => {
                      onSwapWithPlayer(otherId);
                      setSubTab(null);
                    }
                  : undefined
              }
            />
          ) : growthTabActive ? (
            <PlayerGrowthDetailPanel
              player={player}
              ctx={
                ignoreSeasonCondition || hasExplicitOverride
                  ? {}
                  : buildGrowthLogContext(state.season)
              }
            />
          ) : (
          <>
          {/* Unified OVR Calculation Breakdown Strip (기본 OVR / 시너지 / 사기 / 부상 -> 최종 실효 OVR) */}
          <div className="rounded-lg border border-line bg-canvas p-3 space-y-2 tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] font-extrabold text-slate-200">
              <span className="hud-title hud-title--mono text-xs">📐 실효 OVR 상세 계산 내역</span>
              <span className="text-emerald-300 whitespace-nowrap">
                최종 실효 OVR {ovrBr.finalEffectiveOvr}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center text-[10px]">
              <div className="rounded bg-raised py-1.5 px-1">
                <div className="text-slate-400">기본 OVR</div>
                <div className="mt-0.5 font-display text-sm font-black text-white">
                  {ovrBr.baseOvr}
                </div>
              </div>
              <div className="rounded bg-raised py-1.5 px-1">
                <div className="text-emerald-300/90">시너지</div>
                <div className="mt-0.5 font-display text-sm font-black text-emerald-300">
                  +{ovrBr.synergyBonus}
                </div>
              </div>
              <div className="rounded bg-raised py-1.5 px-1">
                <div className="text-amber-300/90">사기</div>
                <div
                  className={`mt-0.5 font-display text-sm font-black ${
                    ovrBr.moraleBonus > 0
                      ? 'text-amber-300'
                      : ovrBr.moraleBonus < 0
                        ? 'text-sky-300'
                        : 'text-slate-300'
                  }`}
                >
                  {ovrBr.moraleBonus > 0
                    ? `+${ovrBr.moraleBonus}`
                    : ovrBr.moraleBonus}
                </div>
              </div>
              <div className="rounded bg-raised py-1.5 px-1">
                <div className="text-rose-300/90">부상</div>
                <div
                  className={`mt-0.5 font-display text-sm font-black ${
                    ovrBr.injuryPenalty < 0
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {ovrBr.isUnavailableInjured
                    ? '결장'
                    : ovrBr.injuryPenalty}
                </div>
              </div>
              <div className="rounded border border-emerald-500/40 bg-emerald-500/10 py-1.5 px-1">
                <div className="font-bold text-emerald-300">최종 실효</div>
                <div className="mt-0.5 font-display text-sm font-black text-emerald-200">
                  {ovrBr.finalEffectiveOvr}
                </div>
              </div>
            </div>
            {ovrBr.positionPenalty < 0 && (
              <div className="text-[10px] text-amber-300/90 text-right break-keep">
                * 현재 배치 슬롯 포지션 적합도 보정 ({ovrBr.positionPenalty} OVR) 포함
              </div>
            )}
          </div>

          {/* v10.3.0: Compact Adaptation Period Notice */}
          {adaptationRem > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] tabular-nums">
              <span className="font-bold text-sky-200 whitespace-nowrap">
                팀 적응기 · 남은 {adaptationRem}경기
              </span>
              <span className="text-[10px] text-slate-400 break-keep text-right">
                인접 시너지 절반 · 실효 OVR -1 (출전 시 해소)
              </span>
            </div>
          )}

          {/* Compact Awakening Readiness Strip (eligible unawakened active players < 88) */}
          {awakeningReadiness && (
            <div className="rounded-lg border border-rose-500/30 bg-canvas px-3 py-2.5 text-[11px] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="hud-title hud-title--crimson text-xs tabular-nums whitespace-nowrap">
                    포텐 각성 {awakeningReadiness.expectedGainText}
                  </span>
                  <span
                    title={`각성 확률 배율 ×${awakeningReadiness.tierRateMultiplier.toFixed(2)}`}
                    className="text-[10px] text-slate-400 whitespace-nowrap"
                  >
                    · {awakeningReadiness.tierLabel}
                  </span>
                </div>
                {isInUserCurrentSquad &&
                  isEligibleForFocusedDevelopment(
                    player,
                    effectiveAwakenedPlayers,
                  ) && (
                    <button
                      type="button"
                      disabled={!canToggleFocusedDev}
                      onClick={() => handleToggleFocused(player.id)}
                      className={`min-h-8 rounded-md border px-2.5 py-1 text-[10px] font-bold tabular-nums whitespace-nowrap transition-colors duration-150 ${
                        isFocusedDev
                          ? 'border-teal-400/60 bg-teal-500/15 text-teal-200 hover:bg-teal-500/20 cursor-pointer'
                          : canToggleFocusedDev
                            ? 'border-line-strong text-slate-200 hover:border-teal-400/60 hover:bg-hover hover:text-teal-200 cursor-pointer'
                            : 'border-line text-slate-500 cursor-not-allowed'
                      }`}
                      title={
                        isFocusedDev
                          ? '눌러서 집중 육성 지정 해제'
                          : canToggleFocusedDev
                            ? `집중 육성 선수로 지정 (${focusedIds.length}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS})`
                            : `집중 육성은 최대 ${MAX_FOCUSED_DEVELOPMENT_PLAYERS}명까지 지정 가능합니다`
                      }
                    >
                      {isFocusedDev
                        ? '✓ 집중 육성 중'
                        : `+ 집중 육성 (${focusedIds.length}/${MAX_FOCUSED_DEVELOPMENT_PLAYERS})`}
                    </button>
                  )}
              </div>
              {premonitionRec && (
                <div className="rounded-md border border-violet-400/50 bg-gradient-to-r from-violet-950/70 via-panel/90 to-cyan-950/60 px-2.5 py-1.5 text-[10.5px] shadow-[0_0_12px_-4px_rgba(139,92,246,0.55)]">
                  <span className="font-black text-cyan-200 whitespace-nowrap">
                    ⚡ 잠재력 꿈틀
                  </span>
                  <span className="text-slate-200 ml-1.5 break-keep">
                    {premonitionRec.hintText}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1">
                {awakeningReadiness.checks.map((chk) => (
                  <span
                    key={chk.label}
                    className={`rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${
                      chk.ok
                        ? 'bg-emerald-500/10 text-emerald-200 border-emerald-400/35'
                        : 'text-slate-500 border-line'
                    }`}
                  >
                    {chk.ok ? '✓' : '·'} {chk.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Condition: Morale & Injury */}
          {condition && (
            <div className="space-y-2">
              <div className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>선수 사기</span>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-200">
                    {getMoraleTier(condition.morale) === 'ecstatic' && (
                      <PixelStatusIcon variant="morale_high" size={12} />
                    )}
                    {getMoraleTier(condition.morale) === 'frozen' && (
                      <PixelStatusIcon variant="morale_low" size={12} />
                    )}
                    {getMoraleLabel(condition.morale)}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between tabular-nums">
                  <span className="font-display text-sm font-black text-white">
                    {condition.morale > 0 ? `+${condition.morale}` : condition.morale} / 5
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      getMoraleOvrBonus(condition.morale) > 0
                        ? 'text-emerald-300'
                        : getMoraleOvrBonus(condition.morale) < 0
                          ? 'text-sky-300'
                          : 'text-slate-400'
                    }`}
                  >
                    OVR {getMoraleOvrBonus(condition.morale) >= 0 ? '+' : ''}
                    {getMoraleOvrBonus(condition.morale)}
                  </span>
                </div>
              </div>

              <FatigueChip condition={condition} />

              {(isPlayerActivelyInjured(condition) || isPlayerRecoveringRust(condition)) &&
                condition.injury && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-[11px] text-rose-200">
                    <PixelStatusIcon variant="injury" size={15} className="mt-0.5" />
                    <div className="min-w-0 leading-snug break-keep">
                      <div className="font-bold">
                        {getInjuryTooltip(condition.injury)}
                      </div>
                      {getInjuryOvrPenalty(condition) < 0 &&
                        condition.injury.canPlayThrough && (
                          <div className="text-[10px] text-amber-200/90 mt-0.5">
                            출전 강행 중 실효 OVR {getInjuryOvrPenalty(condition)} 적용
                          </div>
                        )}
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Individual Synergy OVR Breakdown Banner */}
          {((slotSynergy && slotSynergy.reasons.length > 0) || mgrSynergy.isMatch) && (
            <div className="rounded-lg border border-emerald-500/30 bg-canvas px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="hud-title text-xs">개인 시너지 OVR 상승 내역</span>
                {synBonus > 0 && (
                  <span className="text-[11px] font-black tabular-nums text-emerald-300 whitespace-nowrap">
                    총 +{synBonus} OVR
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-200 space-y-0.5 break-keep">
                {slotSynergy && slotSynergy.reasons.length > 0 ? (
                  slotSynergy.reasons.map((r) => <div key={r}>• {r}</div>)
                ) : (
                  <div>• {mgrSynergy.reason}</div>
                )}
              </div>
            </div>
          )}

          {/* Positions & Current Slot Fit */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400 whitespace-nowrap">주포지션 (페널티 없음)</span>
              <span className="font-bold text-emerald-300 text-right">
                {formatMainPositions(player)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400 whitespace-nowrap">부포지션 (-3 OVR)</span>
              <span className="font-semibold text-amber-300 text-right">
                {player.secondaryPositions.length > 0
                  ? player.secondaryPositions.join(' · ')
                  : '없음'}
              </span>
            </div>

            {fit && slotSubPosition && (
              <div className="flex items-center justify-between gap-2 border-t border-line pt-2 text-xs">
                <span className="text-slate-400 whitespace-nowrap">
                  현재 슬롯 ({slotSubPosition}) 적합도
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${
                    fit.fit === 'main'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : fit.fit === 'secondary'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {fit.label}
                  {fit.penalty < 0 ? ` (${fit.penalty})` : ' (100%)'}
                </span>
              </div>
            )}
          </div>

          {/* Core Attributes (ATT / MID / DEF / STA) */}
          <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
            <div className="rounded-lg border border-line bg-canvas py-2.5">
              <div className="text-[10px] font-bold text-slate-400">ATT</div>
              <div className="font-display text-xl font-bold text-white">
                {player.att}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-canvas py-2.5">
              <div className="text-[10px] font-bold text-slate-400">MID</div>
              <div className="font-display text-xl font-bold text-white">
                {player.mid}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-canvas py-2.5">
              <div className="text-[10px] font-bold text-slate-400">DEF</div>
              <div className="font-display text-xl font-bold text-white">
                {player.def}
              </div>
            </div>
            <div className="rounded-lg border border-line bg-canvas py-2.5">
              <div className="text-[10px] font-bold text-slate-400 whitespace-nowrap">체력(STA)</div>
              <div
                className={`font-display text-xl font-bold ${
                  (player.stamina ?? 82) >= 92
                    ? 'text-emerald-300'
                    : (player.stamina ?? 82) <= 75
                      ? 'text-amber-300'
                      : 'text-sky-300'
                }`}
              >
                {player.stamina ?? 82}
              </div>
            </div>
          </div>

          {/* Detailed Sub-Attributes (Radar + Stat Bars + Archetype) */}
          <PlayerSubAttributesCard player={player} effectiveOvr={displayOvr} />

          {/* Per-Club Stint Split Table for Mid-Season Transferred Players (v10.3.0) */}
          {competitionStats &&
            (competitionStats.clubStints.length >= 2 ||
              (transferHistory.length > 0 &&
                competitionStats.clubStints.length >= 1)) &&
            competitionStats.total && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                  <span className="hud-title hud-title--sky text-xs">
                    구단별 시즌 기록 (이적 분리)
                  </span>
                  <span className="text-[10px] text-slate-500 whitespace-nowrap">
                    이전 구단 · 현 소속팀 · 합산
                  </span>
                </div>
                <div className="overflow-hidden rounded-lg border border-line bg-canvas">
                  <table className="w-full text-left text-[11px] tabular-nums">
                    <thead>
                      <tr className="border-b border-line text-[10px] text-slate-400">
                        <th className="py-2 pl-3 pr-2">구단</th>
                        <th className="py-2 px-1.5 text-center">출전</th>
                        <th className="py-2 px-1.5 text-center">골</th>
                        <th className="py-2 px-1.5 text-center">도움</th>
                        <th className="py-2 px-1.5 text-center">
                          {isDefenderOrGk ? 'CS' : 'xG'}
                        </th>
                        <th className="py-2 pl-1.5 pr-3 text-right">평점</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {competitionStats.clubStints.map((stint) => (
                        <tr
                          key={stint.teamId}
                          className={
                            stint.isUserTeam
                              ? 'bg-sky-500/8 text-slate-100'
                              : 'text-slate-300'
                          }
                        >
                          <td className="py-2 pl-3 pr-2 font-bold">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: stint.teamPrimaryColor }}
                              />
                              <span className="truncate max-w-[120px]">
                                {stint.teamName || stint.teamShortName}
                              </span>
                              {stint.isUserTeam && (
                                <span className="rounded bg-emerald-500/10 border border-emerald-500/35 px-1 py-px text-[10px] font-black text-emerald-300 whitespace-nowrap shrink-0">
                                  우리 팀
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-1.5 text-center">
                            {stint.appearances}
                          </td>
                          <td className="py-2 px-1.5 text-center font-bold text-emerald-300">
                            {stint.goals}
                          </td>
                          <td className="py-2 px-1.5 text-center font-semibold text-sky-300">
                            {stint.assists}
                          </td>
                          <td className="py-2 px-1.5 text-center text-slate-300">
                            {isDefenderOrGk
                              ? stint.cleanSheets
                              : stint.xgSum.toFixed(1)}
                          </td>
                          <td className="py-2 pl-1.5 pr-3 text-right font-display font-bold text-amber-300">
                            {stint.appearances > 0
                              ? stint.avgRating.toFixed(2)
                              : '-'}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-emerald-500/10 font-bold text-white">
                        <td className="py-2 pl-3 pr-2 font-extrabold whitespace-nowrap">
                          시즌 합산
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          {competitionStats.total.appearances}
                        </td>
                        <td className="py-2 px-1.5 text-center font-bold text-emerald-300">
                          {competitionStats.total.goals}
                        </td>
                        <td className="py-2 px-1.5 text-center font-semibold text-sky-300">
                          {competitionStats.total.assists}
                        </td>
                        <td className="py-2 px-1.5 text-center text-slate-200">
                          {isDefenderOrGk
                            ? competitionStats.total.cleanSheets
                            : competitionStats.total.xgSum.toFixed(1)}
                        </td>
                        <td className="py-2 pl-1.5 pr-3 text-right font-display font-bold text-amber-300">
                          {competitionStats.total.appearances > 0
                            ? competitionStats.total.avgRating.toFixed(2)
                            : '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* Competition-Split Detailed Season Stats Table (v2.5) */}
          {hasBreakdown ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                <span className="hud-title text-xs">
                  대회별 시즌 세부 스탯
                </span>
                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                  리그 · 자국 컵 · UCL 통합
                </span>
              </div>
              <div className="overflow-hidden rounded-lg border border-line bg-canvas">
                <table className="w-full text-left text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-line text-[10px] text-slate-400">
                      <th className="py-2 pl-3 pr-2">대회</th>
                      <th className="py-2 px-1.5 text-center">출전</th>
                      <th className="py-2 px-1.5 text-center">골</th>
                      <th className="py-2 px-1.5 text-center">도움</th>
                      <th className="py-2 px-1.5 text-center">
                        {isDefenderOrGk ? 'CS' : 'xG'}
                      </th>
                      <th className="py-2 px-1.5 text-center">MOM</th>
                      <th className="py-2 pl-1.5 pr-3 text-right">평점</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {breakdownRows.map((row) => (
                      <tr
                        key={row.label}
                        className={
                          row.isTotal
                            ? 'bg-emerald-500/10 font-bold text-white'
                            : 'text-slate-300'
                        }
                      >
                        <td className="py-2 pl-3 pr-2 font-bold whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2 px-1.5 text-center">
                          {row.st ? row.st.appearances : '-'}
                        </td>
                        <td className="py-2 px-1.5 text-center font-bold text-emerald-300">
                          {row.st ? row.st.goals : '-'}
                        </td>
                        <td className="py-2 px-1.5 text-center font-semibold text-sky-300">
                          {row.st ? row.st.assists : '-'}
                        </td>
                        <td className="py-2 px-1.5 text-center text-slate-300">
                          {row.st
                            ? isDefenderOrGk
                              ? row.st.cleanSheets
                              : row.st.xgSum.toFixed(1)
                            : '-'}
                        </td>
                        <td className="py-2 px-1.5 text-center text-amber-300">
                          {row.st ? row.st.momCount : '-'}
                        </td>
                        <td className="py-2 pl-1.5 pr-3 text-right font-display font-bold text-amber-300">
                          {row.st && row.st.appearances > 0
                            ? row.st.avgRating.toFixed(2)
                            : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : seasonStats ? (
            <div className="space-y-2">
              <div className="hud-title text-xs">이번 시즌 기록</div>
              <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-line bg-canvas px-1.5 py-2.5 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">출전</div>
                  <div className="font-display text-sm font-bold text-white">
                    {seasonStats.appearances}
                    {seasonStats.subAppearances > 0 && (
                      <span className="text-[10px] text-slate-400">
                        ({seasonStats.subAppearances})
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">출전시간</div>
                  <div className="font-display text-sm font-bold text-slate-200">
                    {seasonStats.minutesPlayed ?? 0}&apos;
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">골 / 도움</div>
                  <div className="font-display text-sm font-bold text-emerald-300">
                    {seasonStats.goals} / {seasonStats.assists}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">
                    {isDefenderOrGk ? '클린시트' : 'xG'}
                  </div>
                  <div className="font-display text-sm font-bold text-sky-300">
                    {isDefenderOrGk
                      ? seasonStats.cleanSheets
                      : seasonStats.xgSum.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 whitespace-nowrap">평균 평점</div>
                  <div className="font-display text-sm font-bold text-amber-300">
                    {seasonStats.appearances > 0
                      ? seasonStats.avgRating.toFixed(2)
                      : '-'}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Playstyles */}
          <div className="space-y-2">
            <div className="hud-title hud-title--gold text-xs">
              플레이스타일 &amp; 전술 궁합
            </div>
            <div className="space-y-1.5">
              {player.playstyles.map((psId) => {
                const meta = PLAYSTYLES[psId];
                if (!meta) return null;
                return (
                  <div
                    key={psId}
                    className="rounded-lg border border-line bg-canvas p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-amber-300">
                        {meta.name}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {meta.bestTactics.map((tid) => (
                          <span
                            key={tid}
                            className="hud-chip"
                          >
                            {TACTICS[tid].shortName}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400 break-keep">
                      {meta.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* v12.15.0: Homegrown Youth Scout Report (never exposes raw potentialCap) */}
          {isHomegrownYouthPlayer(player) && (() => {
            const scout = getYouthScoutReport(player, seasonStats?.appearances);
            const confBadgeClass = scout.isPeakReached
              ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
              : scout.confidence === 'high'
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                : scout.confidence === 'medium'
                  ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-600/60 bg-slate-800/80 text-slate-300';
            return (
              <div className="rounded-lg border border-emerald-500/30 bg-canvas p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="hud-title text-xs text-emerald-300">
                      성골 유스 스카우트 리포트
                    </span>
                    <span className="text-xs font-black text-amber-300 tracking-tight whitespace-nowrap">
                      {scout.starsText}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums whitespace-nowrap">
                    1군 검증 {scout.seniorMatches}경기 · {scout.stageLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums whitespace-nowrap ${confBadgeClass}`}
                  >
                    {scout.badgeText}
                  </span>
                  <span className="rounded border border-line bg-panel px-2 py-0.5 text-[10px] font-bold text-slate-300 whitespace-nowrap">
                    {scout.tierLabel}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300 break-keep">
                  &ldquo;{scout.comment}&rdquo;
                </p>
              </div>
            );
          })()}

          {/* Scout Note (sanitized so legacy homegrown youth notes never leak raw potentialCap) */}
          {player.scoutNote && (
            <div className="rounded-md bg-canvas px-3 py-2.5 text-[11px] leading-relaxed text-slate-300 break-keep">
              <span>
                {isHomegrownYouthPlayer(player)
                  ? sanitizeYouthScoutNoteText(
                      player.scoutNote,
                      player.club,
                      player.age ?? 18,
                    )
                  : player.isGenerated && !player.isYouthAcademy && player.id.startsWith('gen-')
                    ? `${player.club} 명단 보강용 가상 선수`
                    : player.scoutNote}
              </span>
            </div>
          )}
          </>
          )}
        </div>
      </div>
    </div>
  );
}
