import { ArrowRight, Dices, FastForward, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BENCH_SLOTS, FORMATION_LIST, FORMATIONS, formatFormationShort } from '../../data/formations';
import { MANAGER_TRAIT_LIST } from '../../data/managerTraits';
import { calculateChemistry } from '../../engine/chemistryEngine';
import { LEAGUES } from '../../engine/dataLoader';
import { DEFAULT_ROULETTE_LEGEND_RATE, spinClubRoulette } from '../../engine/draftEngine';
import { optimizeBestLineup } from '../../engine/lineupOptimizer';
import { createLiveMatchSeed, createMatchRng } from '../../engine/matchSeed';
import { TACTIC_LIST } from '../../engine/tacticEngine';
import { useGame } from '../../store/GameContext';
import type { FormationId, ManagerTraitId, RouletteReelResult } from '../../types/game';
import type { LeagueId, TacticId } from '../../types/league';
import type { TourneySetup, TourneySquad } from '../../types/mixedTournament';
import type { Player, SubPosition } from '../../types/player';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { PitchBoard } from '../common/PitchBoard';
import type { SlotRef } from '../common/PitchBoard';
import { PlayerDetailModal } from '../common/PlayerDetailModal';
import { TwoTapConfirmButton } from '../common/TwoTapConfirmButton';
import { RouletteReelsView } from '../draft/RouletteReelsView';
import { buildDraftSquad, clearTourneyDraft, DRAFT_CLUB_NAME, loadDraftFor, storeTourneyDraft } from './tourneySquad';

interface TourneyDraftStageProps {
  /** the draw this team is picked for: picks left from before a reload come back for it */
  setup: TourneySetup;
  onDone: (squad: TourneySquad) => void;
  onBack: () => void;
  /** true once there is a pick to lose */
  onPickedChange: (hasPicks: boolean) => void;
}

type Slots = (Player | null)[];
const emptySlots = (n: number): Slots => Array.from({ length: n }, () => null);

/** Same odds as the Dream Match draft. */
const LEGEND_RATE = DEFAULT_ROULETTE_LEGEND_RATE + 0.015;
const TEAM_SIZE = 16;

/** The place the next pick goes to: starters first, then the bench. */
function findOpenSlot(starters: Slots, bench: Slots): SlotRef | null {
  const starter = starters.indexOf(null);
  if (starter >= 0) return { area: 'starter', index: starter };
  const sub = bench.indexOf(null);
  return sub >= 0 ? { area: 'bench', index: sub } : null;
}

const slotOf = (formation: FormationId, ref: SlotRef) =>
  ref.area === 'starter' ? FORMATIONS[formation].slots[ref.index] : BENCH_SLOTS[ref.index];

function place(starters: Slots, bench: Slots, ref: SlotRef, player: Player): { starters: Slots; bench: Slots } {
  const put = (list: Slots) => list.map((p, i) => (i === ref.index ? player : p));
  return ref.area === 'starter' ? { starters: put(starters), bench } : { starters, bench: put(bench) };
}

const OPTION_ON = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200';
const OPTION_OFF = 'border-line text-slate-300 hover:bg-hover hover:text-white';

/** v14.0 sixteen new players for one tournament, with the draft pieces of the Dream Match. */
export function TourneyDraftStage({ setup, onDone, onBack, onPickedChange }: TourneyDraftStageProps) {
  const { state } = useGame();
  const [rng] = useState(() => createMatchRng(createLiveMatchSeed()));
  const [kept] = useState(() => loadDraftFor(setup));
  const [step, setStep] = useState<'setup' | 'pick'>(kept ? 'pick' : 'setup');
  const [clubName, setClubName] = useState(kept?.clubName ?? (state.userClub.name || DRAFT_CLUB_NAME));
  const [leaguePool, setLeaguePool] = useState<LeagueId[]>(() => kept?.leaguePool ?? LEAGUES.map((l) => l.id));
  const [formation, setFormation] = useState<FormationId>(kept?.formation ?? (state.formation || '4-3-3'));
  const [tactic, setTactic] = useState<TacticId>(kept?.tactic ?? (state.defaultTactic || 'balanced'));
  const [traitId, setTraitId] = useState<ManagerTraitId>(
    kept?.managerTraitId ?? state.manager.traitId ?? 'big_game_hunter',
  );
  const [starters, setStarters] = useState<Slots>(() => kept?.starters ?? emptySlots(11));
  const [bench, setBench] = useState<Slots>(() => kept?.bench ?? emptySlots(5));
  const [reels, setReels] = useState<RouletteReelResult[] | null>(kept?.reels ?? null);
  const [preview, setPreview] = useState<Player | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotRef | null>(null);
  const [inspected, setInspected] = useState<{ player: Player; slot?: SubPosition } | null>(null);

  // on a phone the roulette sits above the pitch, so both steps start at the top
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [step]);

  const open = findOpenSlot(starters, bench);
  const openSlot = open ? slotOf(formation, open) : null;
  const picked = [...starters, ...bench].filter((p) => p !== null).length;

  useEffect(() => {
    if (picked === 0) return;
    storeTourneyDraft({
      setup,
      team: { clubName, managerTraitId: traitId, formation, tactic, leaguePool, starters, bench, reels },
    });
  }, [picked, setup, clubName, traitId, formation, tactic, leaguePool, starters, bench, reels]);

  const shown = useMemo(() => {
    const target = findOpenSlot(starters, bench);
    return preview && target ? place(starters, bench, target, preview) : { starters, bench };
  }, [starters, bench, preview]);
  const chemistry = useMemo(
    () => calculateChemistry(formation, starters, tactic, traitId),
    [formation, starters, tactic, traitId],
  );
  const shownChemistry = useMemo(
    () => calculateChemistry(formation, shown.starters, tactic, traitId),
    [formation, shown.starters, tactic, traitId],
  );

  const spinFor = (ref: SlotRef, lineup: { starters: Slots; bench: Slots }) => {
    const slot = slotOf(formation, ref);
    const taken = new Set([...lineup.starters, ...lineup.bench].flatMap((p) => (p ? [p.id] : [])));
    return spinClubRoulette(slot.subPosition, slot.position, taken, {
      legendRate: LEGEND_RATE,
      allowedLeagueIds: leaguePool,
      rng,
    });
  };

  const applyLineup = (next: { starters: Slots; bench: Slots }) => {
    setStarters(next.starters);
    setBench(next.bench);
    setPreview(null);
    setReels(null);
    setSelectedSlot(null);
    onPickedChange(true);
  };

  const restart = () => {
    setStarters(emptySlots(11));
    setBench(emptySlots(5));
    setPreview(null);
    setReels(null);
    setSelectedSlot(null);
    clearTourneyDraft();
    onPickedChange(false);
    setStep('setup');
  };

  const handleSpin = () => {
    if (!open) return;
    setPreview(null);
    setReels(spinFor(open, { starters, bench }));
  };

  const handlePick = (player: Player) => {
    if (open) applyLineup(place(starters, bench, open, player));
  };

  const handleFillRest = () => {
    let lineup = { starters, bench };
    for (let ref = findOpenSlot(starters, bench); ref; ref = findOpenSlot(lineup.starters, lineup.bench)) {
      const best = spinFor(ref, lineup)
        .flatMap((r) => r.candidates)
        .sort((a, b) => b.ovr - a.ovr)[0];
      if (!best) break;
      lineup = place(lineup.starters, lineup.bench, ref, best);
    }
    applyLineup(lineup);
  };

  // only two filled places swap, so the open place stays the one the roulette was spun for
  const handleSwap = (from: SlotRef, to: SlotRef) => {
    const at = (ref: SlotRef) => (ref.area === 'starter' ? starters : bench)[ref.index];
    const a = at(from);
    const b = at(to);
    if (!a || !b || a === b) return;
    const once = place(starters, bench, from, b);
    const twice = place(once.starters, once.bench, to, a);
    setStarters(twice.starters);
    setBench(twice.bench);
  };

  const handleOptimize = () => {
    const best = optimizeBestLineup(starters, bench, formation, tactic, traitId);
    setStarters(best.starters);
    setBench(best.bench);
    setSelectedSlot(null);
  };

  const handleDone = () => {
    const squad = buildDraftSquad(
      { userClub: state.userClub, manager: state.manager },
      { clubName, managerTraitId: traitId, formation, tactic, starters, bench },
    );
    if (squad) onDone(squad);
  };

  if (step === 'setup') {
    return (
      <section className="space-y-5 rounded-lg border border-line bg-panel p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
          <h2 className="hud-title hud-title--sky text-base">새 팀 설정</h2>
          <button type="button" onClick={onBack} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
            내 팀 고르기
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label htmlFor="tourney-club-name" className="mb-1 block text-xs font-bold text-slate-300">
                구단 이름
              </label>
              <input
                id="tourney-club-name"
                type="text"
                maxLength={20}
                value={clubName}
                placeholder={DRAFT_CLUB_NAME}
                onChange={(e) => setClubName(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm font-bold text-white focus:border-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-bold text-slate-300">선수를 뽑을 리그 (1개 이상)</div>
              <div className="flex flex-wrap gap-1.5">
                {LEAGUES.map((lg) => {
                  const active = leaguePool.includes(lg.id);
                  return (
                    <button
                      key={lg.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (active && leaguePool.length <= 1) return;
                        setLeaguePool((prev) => (active ? prev.filter((id) => id !== lg.id) : [...prev, lg.id]));
                      }}
                      className={`min-h-9 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                        active ? OPTION_ON : 'border-line text-slate-400 hover:bg-hover hover:text-slate-200'
                      }`}
                    >
                      {lg.koreanName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-xs font-bold text-slate-300">포메이션</div>
              <div className="grid grid-cols-3 gap-1.5">
                {FORMATION_LIST.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={formation === f.id}
                    onClick={() => setFormation(f.id)}
                    className={`min-h-9 truncate rounded-md border px-2 py-2 text-xs font-bold tabular-nums transition-colors duration-150 cursor-pointer ${
                      formation === f.id ? OPTION_ON : OPTION_OFF
                    }`}
                  >
                    {formatFormationShort(f.id)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-bold text-slate-300">기본 전술</div>
              <div className="flex flex-wrap gap-1.5">
                {TACTIC_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={tactic === t.id}
                    onClick={() => setTactic(t.id)}
                    className={`min-h-9 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer ${
                      tactic === t.id ? 'border-sky-400/60 bg-sky-500/15 text-sky-200' : OPTION_OFF
                    }`}
                  >
                    {t.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-bold text-slate-300">감독 특성</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {MANAGER_TRAIT_LIST.map((tr) => (
              <button
                key={tr.id}
                type="button"
                aria-pressed={traitId === tr.id}
                onClick={() => setTraitId(tr.id)}
                className={`min-w-0 rounded-md border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                  traitId === tr.id ? 'border-amber-400/70 bg-amber-500/12' : 'border-line hover:bg-hover'
                }`}
              >
                <div className="text-xs font-extrabold text-white break-keep">{tr.name}</div>
                <div className="mt-0.5 text-[10px] text-slate-500 line-clamp-2 break-keep">{tr.tagline}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end border-t border-line pt-4">
          <button
            id="tourney-draft-start-btn"
            type="button"
            onClick={() => setStep('pick')}
            className="btn-primary w-full gap-2 px-6 py-3 text-sm sm:w-auto"
          >
            <Dices className="h-4 w-4" />
            드래프트 시작
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  const traitName = MANAGER_TRAIT_LIST.find((t) => t.id === traitId)?.name;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="hud-title hud-title--sky whitespace-nowrap text-sm tabular-nums">
            드래프트 {picked}/{TEAM_SIZE}
          </h2>
          {open && (
            <span className="text-xs text-slate-400">
              이번 자리:{' '}
              <strong className="text-white">
                {open.area === 'starter' ? '선발' : '벤치'} {openSlot?.label}
              </strong>
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {picked > 0 ? (
            <TwoTapConfirmButton
              onConfirm={restart}
              confirmLabel="뽑은 팀 버리기"
              className="btn-ghost min-h-9 px-3 py-1.5 text-xs"
            >
              처음부터
            </TwoTapConfirmButton>
          ) : (
            <button type="button" onClick={restart} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
              팀 설정
            </button>
          )}
          {open && (
            <button
              id="tourney-draft-fill-btn"
              type="button"
              onClick={handleFillRest}
              className="btn-ghost min-h-9 border-amber-400/45 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/10"
            >
              <FastForward className="h-3.5 w-3.5 text-amber-300" />
              나머지 자동 완성
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="order-2 lg:order-1 lg:col-span-5">
          <PitchBoard
            formation={formation}
            starters={shown.starters}
            bench={shown.bench}
            chemistry={shownChemistry}
            managerTraitId={traitId}
            tactic={tactic}
            baselineStarters={preview ? starters : null}
            activeSlot={open}
            previewSlot={preview ? open : null}
            selectedSlot={selectedSlot}
            onSlotClick={(area, index) => {
              const ref: SlotRef = { area, index };
              if (selectedSlot) {
                handleSwap(selectedSlot, ref);
                setSelectedSlot(null);
              } else if ((area === 'starter' ? starters : bench)[index]) {
                setSelectedSlot(ref);
              }
            }}
            onSlotSwap={handleSwap}
            onInspectPlayer={(player, slot) => setInspected({ player, slot })}
            draftBenchHints
            isolateFromGameContext
            compact
          />
        </div>

        <div className="order-1 lg:order-2 lg:col-span-7">
          {open ? (
            <RouletteReelsView
              hasSpun={reels !== null}
              reels={reels ?? []}
              legendRatePercent={LEGEND_RATE * 100}
              targetSubPosition={openSlot?.subPosition ?? 'CM'}
              managerTraitId={traitId}
              allowedLeagueIds={leaguePool}
              previewCandidate={preview}
              onSelectPreviewCandidate={setPreview}
              previewSlotSynergy={
                preview && open.area === 'starter' ? (shownChemistry.slotSynergies[open.index] ?? null) : null
              }
              previewChemDelta={preview ? shownChemistry.total - chemistry.total : 0}
              onSpin={handleSpin}
              onPickPlayer={handlePick}
              pickActionLabel={`${openSlot?.label ?? ''} 영입`}
            />
          ) : (
            <section className="space-y-4 rounded-lg border border-emerald-500/35 bg-panel p-4 sm:p-5">
              <h3 className="hud-title text-base">{clubName.trim() || DRAFT_CLUB_NAME}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-4">
                {(
                  [
                    ['포메이션', formatFormationShort(formation)],
                    ['감독 특성', traitName ?? ''],
                    ['선발 OVR', formatDecimal1(starterAverageOvr(starters))],
                    ['팀 케미', String(chemistry.total)],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[11px] text-slate-500">{label}</dt>
                    <dd className="mt-0.5 font-bold text-white break-keep tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={handleOptimize} className="btn-ghost min-h-11 px-4 text-xs">
                  <Wand2 className="h-3.5 w-3.5 text-emerald-300" />
                  빠른 선발
                </button>
                <button
                  id="tourney-draft-done-btn"
                  type="button"
                  onClick={handleDone}
                  className="btn-primary min-h-11 flex-1 px-5 text-sm"
                >
                  이 팀으로 출전
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {inspected && (
        <PlayerDetailModal
          player={inspected.player}
          slotSubPosition={inspected.slot}
          slotSynergy={
            Object.values(shownChemistry.slotSynergies).find((s) => s.playerId === inspected.player.id) ?? null
          }
          managerTraitId={traitId}
          ignoreSeasonCondition
          onClose={() => setInspected(null)}
        />
      )}
    </div>
  );
}
