import {
  ArrowLeft,
  BookOpen,
  Coins,
  Play,
  ShieldAlert,
  Star,
  Wand2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { FORMATION_LIST } from '../../data/formations';
import { MANAGER_TRAITS } from '../../data/managerTraits';
import { getStoryScenarioMeta } from '../../data/story/storyRegistry';
import { calculateChemistry, calculateTeamRatings } from '../../engine/chemistryEngine';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { useGame } from '../../store/GameContext';
import type { ManagerTraitId } from '../../types/game';
import type { Player, SubPosition } from '../../types/player';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { JerseySvg } from '../common/JerseySvg';
import { PitchBoard, type SlotRef } from '../common/PitchBoard';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { StoryIntroModal } from './StoryIntroModal';
import { formatManagerTitle } from '../../utils/managerTitle';

export function StorySetupScreen() {
  const {
    state,
    chemistry,
    ratings,
    changeFormation,
    setDefaultTactic,
    swapSquadPositions,
    autoOptimizeLineup,
    setStoryManagerTrait,
    startStorySeason,
    openStoryHub,
  } = useGame();

  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [inspectPlayer, setInspectPlayer] = useState<{
    player: Player;
    slotSubPosition?: SubPosition;
  } | null>(null);
  const [showIntroReplay, setShowIntroReplay] = useState(false);

  // v12.72.0: 철학 카드마다 지금 라인업 기준 공격·중원·수비를 미리 보여 준다 (3번 눌러 비교할 필요 없음).
  const traitOptionIds = state.storyMode
    ? getStoryScenarioMeta(state.storyMode.scenarioId).managerTraitOptions.map((o) => o.traitId)
    : [];
  const traitOptionKey = traitOptionIds.join('|');
  const traitPreview = useMemo(() => {
    const out: Partial<Record<ManagerTraitId, { att: number; mid: number; def: number }>> = {};
    for (const traitId of traitOptionKey ? (traitOptionKey.split('|') as ManagerTraitId[]) : []) {
      const chem = calculateChemistry(
        state.formation,
        state.starters,
        state.defaultTactic,
        traitId,
        undefined,
        { userClubName: state.userClub.name },
      );
      const r = calculateTeamRatings(
        state.formation,
        state.starters,
        chem.total,
        traitId,
        chem.slotSynergies,
        state.defaultTactic,
      );
      out[traitId] = { att: r.effectiveAtt, mid: r.effectiveMid, def: r.effectiveDef };
    }
    return out;
  }, [traitOptionKey, state.formation, state.starters, state.defaultTactic, state.userClub.name]);

  if (!state.storyMode) return null;
  const meta = getStoryScenarioMeta(state.storyMode.scenarioId);
  const missionKeySet = new Set(state.storyMode.missionKeyPlayerIds);

  const handleSlotClick = (area: 'starter' | 'bench', index: number) => {
    if (!selectedSlot) {
      setSelectedSlot({ area, index });
      return;
    }
    if (selectedSlot.area === area && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }
    swapSquadPositions(selectedSlot, { area, index });
    setSelectedSlot(null);
  };

  return (
    <>
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5 sm:py-5 space-y-4">
        {/* Top Banner */}
        <section className="rounded-lg border border-line bg-panel p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="shrink-0">
                <JerseySvg
                  primaryColor={meta.clubProfile.primaryColor}
                  secondaryColor={meta.clubProfile.secondaryColor}
                  pattern={meta.clubProfile.pattern}
                  label={meta.clubShortName}
                  size={44}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <button
                    type="button"
                    onClick={openStoryHub}
                    className="btn-ghost h-9 gap-1 px-2.5 text-[11px] text-slate-300 hover:text-white"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    시나리오 목록
                  </button>
                  <span className="hud-eyebrow whitespace-normal break-keep leading-snug text-amber-300/80">
                    {meta.leagueLabel} · {meta.cupLabel}
                    {meta.hasUcl && meta.uclLabel ? ` · ${meta.uclLabel}` : ''}
                  </span>
                </div>
                <h1 className="mt-1.5 text-base sm:text-xl font-extrabold text-white break-keep leading-snug">
                  {meta.clubName} 《{meta.title}》
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowIntroReplay(true)}
                className="btn-ghost border-amber-400/40 text-amber-200 hover:bg-amber-500/10 px-3 py-2.5 text-xs"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                스토리 다시 보기
              </button>
              <button
                id="story-start-season-btn"
                type="button"
                onClick={startStorySeason}
                className="btn-primary hidden gap-2 px-5 py-2.5 text-sm lg:inline-flex"
              >
                <Play className="h-4 w-4 fill-current" />
                시즌 개막
              </button>
            </div>
          </div>

          {/* Era Cash & Transfer Rule Summary */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[11.5px]">
            <div className="flex min-w-0 items-center gap-2 text-slate-300">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span style={{ wordBreak: 'keep-all' }}>
                {meta.transferRuleLabel
                  .split(' · ')
                  .filter((part) => !part.startsWith('€'))
                  .join(' · ')}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-300 tabular-nums whitespace-nowrap">
              <Coins className="h-3.5 w-3.5 text-emerald-300" />
              이적 자금 €{meta.cashBudgetM}M
            </span>
          </div>
        </section>

        {/* Main 2-Column Layout: Left = Pitch (Lineup), Right = Philosophy / Tactics / Checklist */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-3">
            <PitchBoard
              formation={state.formation}
              starters={state.starters}
              bench={state.bench}
              chemistry={chemistry}
              managerTraitId={state.manager.traitId}
              tactic={state.defaultTactic}
              selectedSlot={selectedSlot}
              missionHighlightPlayerIds={missionKeySet}
              onSlotClick={handleSlotClick}
              onSlotSwap={(from, to) => {
                swapSquadPositions(from, to);
                setSelectedSlot(null);
              }}
              onInspectPlayer={(player, slotSubPosition) =>
                setInspectPlayer({ player, slotSubPosition })
              }
              showBench
              showManagerFitStrip
              showChemBreakdown
              headerLabel={`${meta.clubName} 선수단`}
              headerRight={
                <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                  <button
                    id="story-quick-best-xi-btn"
                    type="button"
                    onClick={() => {
                      setSelectedSlot(null);
                      autoOptimizeLineup();
                    }}
                    title="가장 강한 선발 11명으로 채웁니다"
                    className="btn-ghost border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/10 h-9 gap-1 px-2.5 text-[11px]"
                  >
                    <Wand2 className="w-3 h-3" />
                    빠른 선발
                  </button>
                  <span className="flex min-w-0 flex-1 flex-wrap justify-end gap-x-1.5 font-mono text-[11px] font-bold text-slate-300 tabular-nums">
                    <span className="whitespace-nowrap">
                      선발 OVR <strong className="text-white">{formatDecimal1(starterAverageOvr(state.starters))}</strong>
                    </span>
                    <span className="whitespace-nowrap">
                      공격 {formatDecimal1(ratings.effectiveAtt)} 중원 {formatDecimal1(ratings.effectiveMid)} 수비 {formatDecimal1(ratings.effectiveDef)}
                    </span>
                  </span>
                </div>
              }
            />
          </div>

          <div className="lg:col-span-5 space-y-3.5">
            {/* 1. Manager Philosophy 3-Choice */}
            <section className="rounded-lg border border-line bg-panel p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <PixelManagerAvatar
                  avatar={meta.managerAvatar}
                  clubPrimaryColor={meta.clubProfile.primaryColor}
                  clubSecondaryColor={meta.clubProfile.secondaryColor}
                  size={24}
                />
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {formatManagerTitle(meta.managerName)}의 전술 철학
                  </h2>
                  <p className="text-[11px] text-slate-400 break-keep">
                    셋 중 하나. 공격 · 중원 · 수비는 지금 선발로 계산한 값입니다.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {meta.managerTraitOptions.map((opt) => {
                  const trait = MANAGER_TRAITS[opt.traitId];
                  const active = state.manager.traitId === opt.traitId;
                  return (
                    <button
                      key={opt.traitId}
                      type="button"
                      onClick={() => setStoryManagerTrait(opt.traitId)}
                      className={`w-full min-w-0 rounded-lg border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'border-emerald-500/60 bg-emerald-500/[0.07]'
                          : 'border-line hover:bg-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">
                          {trait.name}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-400/7 text-slate-400'
                          }`}
                        >
                          {opt.tag}
                        </span>
                      </div>
                      <p
                        className="mt-1 text-[11px] text-slate-300/90 leading-snug"
                        style={{ wordBreak: 'keep-all' }}
                      >
                        {opt.pitch}
                      </p>
                      {(() => {
                        const pv = active
                          ? { att: ratings.effectiveAtt, mid: ratings.effectiveMid, def: ratings.effectiveDef }
                          : traitPreview[opt.traitId];
                        if (!pv) return null;
                        return (
                          <span className="mt-1.5 inline-flex flex-wrap items-center gap-1 font-mono text-[10px] font-bold tabular-nums text-slate-400">
                            <span className="rounded bg-canvas px-1 py-px">공격 {formatDecimal1(pv.att)}</span>
                            <span className="rounded bg-canvas px-1 py-px">중원 {formatDecimal1(pv.mid)}</span>
                            <span className="rounded bg-canvas px-1 py-px">수비 {formatDecimal1(pv.def)}</span>
                          </span>
                        );
                      })()}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. Formation & Default Tactic */}
            <section className="rounded-lg border border-line bg-panel p-3.5 space-y-3">
              <div>
                <h2 className="hud-title text-xs mb-2">
                  포메이션
                </h2>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-1">
                  {FORMATION_LIST.map((f) => {
                    const active = state.formation === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => changeFormation(f.id)}
                        className={`h-9 min-w-0 rounded-md border px-1.5 font-mono text-[10.5px] font-bold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                            : 'border-line text-slate-400 hover:bg-hover hover:text-white'
                        }`}
                      >
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h2 className="hud-title text-xs mb-2">
                  기본 전술
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {TACTIC_LIST.map((t) => {
                    const active = state.defaultTactic === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDefaultTactic(t.id)}
                        className={`h-9 min-w-0 rounded-md border px-2 text-[11px] font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                            : 'border-line text-slate-400 hover:bg-hover hover:text-white'
                        }`}
                      >
                        {t.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. 3-Star Checklist Preview */}
            <section className="rounded-lg border border-amber-500/30 bg-panel p-3.5 space-y-1.5">
              <div className="hud-title hud-title--gold text-xs">
                <span>별 3개 목표</span>
              </div>
              <ul className="divide-y divide-line">
                {meta.checklist.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2 py-2 text-[11.5px] leading-snug text-slate-200 last:pb-0"
                  >
                    <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                    <div className="min-w-0" style={{ wordBreak: 'keep-all' }}>
                      <div className="font-bold text-white">
                        ★{item.starIndex} {item.shortLabel}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.detail}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        {/* v12.72.0: 모바일·태블릿은 설정을 끝낸 자리에서 바로 개막할 수 있게 하단 고정 (페이지 스크롤 하나만 사용) */}
        <div className="sticky bottom-0 z-20 -mx-3 border-t border-line bg-canvas px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:-mx-5 sm:px-5 lg:hidden">
          <button
            id="story-start-season-btn-mobile"
            type="button"
            onClick={startStorySeason}
            className="btn-primary w-full justify-center gap-2 py-3 text-sm"
          >
            <Play className="h-4 w-4 fill-current" />
            시즌 개막
          </button>
        </div>
      </div>

      {showIntroReplay && (
        <StoryIntroModal
          meta={meta}
          proceedLabel="전술실로 돌아가기"
          onClose={() => setShowIntroReplay(false)}
          onProceed={() => setShowIntroReplay(false)}
        />
      )}

      {inspectPlayer && (
        <PlayerDetailModal
          player={inspectPlayer.player}
          slotSubPosition={inspectPlayer.slotSubPosition}
          slotSynergy={
            Object.values(chemistry.slotSynergies).find(
              (s) => s.playerId === inspectPlayer.player.id,
            ) ?? null
          }
          managerTraitId={state.manager.traitId}
          onClose={() => setInspectPlayer(null)}
        />
      )}
    </>
  );
}
