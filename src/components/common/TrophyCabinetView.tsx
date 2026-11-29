import { Award, Crown, Sparkles, Trophy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { DynastySeasonNumber, TrophyCabinetItem } from '../../types/dynasty';
import type { LeagueId } from '../../types/league';
import {
  getDomesticCupTrophyVariant,
  getLeagueTrophyVariant,
  PixelTrophySvg,
  type PixelTrophyVariant,
} from './PixelTrophySvg';

interface TrophyCabinetViewProps {
  clubName: string;
  leagueId: LeagueId;
  cupName?: string;
  items: TrophyCabinetItem[];
  currentSeasonNumber?: DynastySeasonNumber;
  compact?: boolean;
}

interface ShelfSlotDef {
  key: string;
  label: string;
  variant: PixelTrophyVariant;
  match: (item: TrophyCabinetItem) => boolean;
}

export function TrophyCabinetView({
  clubName,
  leagueId,
  cupName = '자국 컵',
  items,
  currentSeasonNumber = 3,
  compact = false,
}: TrophyCabinetViewProps) {
  const [seasonFilter, setSeasonFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (seasonFilter === 'all') return items;
    return items.filter((it) => it.seasonNumber === seasonFilter);
  }, [items, seasonFilter]);

  const clubSlots: ShelfSlotDef[] = useMemo(
    () => [
      {
        key: 'league',
        label: '정규 리그',
        variant: getLeagueTrophyVariant(leagueId),
        match: (it) =>
          it.category === 'club' &&
          (it.variant === 'league' || it.variant.endsWith('_league')),
      },
      {
        key: 'cup',
        label: cupName,
        variant: getDomesticCupTrophyVariant(leagueId),
        match: (it) =>
          it.category === 'club' &&
          ['cup', 'fa_cup', 'copa_del_rey', 'coppa_italia', 'dfb_pokal', 'coupe_de_france'].includes(
            it.variant,
          ),
      },
      {
        key: 'ucl',
        label: '챔피언스리그',
        variant: 'ucl',
        match: (it) => it.category === 'club' && it.variant === 'ucl',
      },
    ],
    [leagueId, cupName],
  );

  const individualSlots: ShelfSlotDef[] = useMemo(
    () => [
      {
        key: 'ballon_dor',
        label: '발롱도르',
        variant: 'ballon_dor',
        match: (it) => it.variant === 'ballon_dor',
      },
      {
        key: 'league_mvp',
        label: '리그 MVP',
        variant: 'league_mvp',
        match: (it) => it.variant === 'league_mvp',
      },
      {
        key: 'best_defender',
        label: '최우수 수비',
        variant: 'best_defender',
        match: (it) => it.variant === 'best_defender',
      },
      {
        key: 'golden_boot',
        label: '득점왕',
        variant: 'golden_boot',
        match: (it) => it.variant === 'golden_boot',
      },
      {
        key: 'playmaker',
        label: '도움왕',
        variant: 'playmaker',
        match: (it) => it.variant === 'playmaker',
      },
      {
        key: 'golden_glove',
        label: '골든 글러브',
        variant: 'golden_glove',
        match: (it) => it.variant === 'golden_glove',
      },
    ],
    [],
  );

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return filteredItems[0] ?? null;
    return (
      filteredItems.find((it) => it.id === selectedItemId) ??
      items.find((it) => it.id === selectedItemId) ??
      filteredItems[0] ??
      null
    );
  }, [selectedItemId, filteredItems, items]);

  const clubCount = filteredItems.filter((i) => i.category === 'club').length;
  const indCount = filteredItems.filter((i) => i.category === 'individual').length;

  const availableSeasons = useMemo(() => {
    const maxS = Math.max(
      currentSeasonNumber,
      ...items.map((i) => i.seasonNumber),
      1,
    );
    const list: (1 | 2 | 3)[] = [1];
    if (maxS >= 2) list.push(2);
    if (maxS >= 3) list.push(3);
    return list;
  }, [currentSeasonNumber, items]);

  return (
    <div className="space-y-3 break-keep">
      {/* Header Controls: Total count & Season Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-300">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black text-white truncate">
              {clubName} 트로피 보관함
            </div>
            <div className="text-[10.5px] text-slate-400 tabular-nums">
              구단 트로피 <strong className="text-amber-300">{clubCount}</strong> · 개인상{' '}
              <strong className="text-sky-300">{indCount}</strong>
            </div>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1018] p-1 text-[10.5px]">
          <button
            type="button"
            onClick={() => setSeasonFilter('all')}
            className={`rounded-lg px-2 py-1 font-extrabold transition cursor-pointer whitespace-nowrap ${
              seasonFilter === 'all'
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            전체 ({items.length})
          </button>
          {availableSeasons.map((sn) => {
            const cnt = items.filter((i) => i.seasonNumber === sn).length;
            return (
              <button
                key={sn}
                type="button"
                onClick={() => setSeasonFilter(sn)}
                className={`rounded-lg px-2 py-1 font-extrabold transition cursor-pointer whitespace-nowrap tabular-nums ${
                  seasonFilter === sn
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                S{sn} ({cnt})
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══ PIXEL-ART CLUB DISPLAY CABINET ═══ */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#5c432c] bg-gradient-to-b from-[#17120e] via-[#10131b] to-[#0a0d14] shadow-[inset_0_1px_0_rgba(253,224,71,0.18),0_12px_32px_rgba(0,0,0,0.55)]">
        {/* Top Wood Molding + Ceiling Pixel Spotlights SVG */}
        <div className="relative h-7 w-full border-b border-[#4a3525]/80 bg-gradient-to-b from-[#2b1f16] to-[#1a130e]">
          <svg
            viewBox="0 0 320 28"
            preserveAspectRatio="none"
            shapeRendering="crispEdges"
            className="h-full w-full"
            aria-hidden="true"
          >
            {/* Wood trim lines */}
            <rect x="0" y="0" width="320" height="3" fill="#4f3724" />
            <rect x="0" y="3" width="320" height="1" fill="#7c5736" opacity="0.7" />
            {/* 4 recessed brass ceiling spotlights */}
            {[46, 120, 198, 272].map((lx) => (
              <g key={lx}>
                <rect x={lx - 8} y="16" width="16" height="4" fill="#334155" />
                <rect x={lx - 6} y="20" width="12" height="3" fill="#fef08a" />
                <rect x={lx - 4} y="21" width="8" height="1" fill="#ffffff" />
              </g>
            ))}
          </svg>
        </div>

        {/* Soft volumetric glass sheen overlay */}
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(255,255,255,0.035)_0%,transparent_28%,rgba(255,255,255,0.02)_46%,transparent_64%)]"
          aria-hidden="true"
        />

        {/* Interior Cabinet Shelves */}
        <div className={`relative space-y-4 ${compact ? 'p-3' : 'p-3.5 sm:p-5'}`}>
          {/* ─── UPPER SHELF: MAJOR CLUB TROPHIES (League · Cup · UCL) ─── */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider text-amber-300/90 uppercase">
                <Crown className="w-3 h-3" />
                상단 선반 · 메이저 구단 트로피
              </span>
              <span className="text-[10px] text-slate-500">
                클릭하여 수상 기록 확인
              </span>
            </div>

            <div className="relative rounded-xl border border-[#3a2d21]/70 bg-gradient-to-b from-[#131722]/90 via-[#0e131e]/95 to-[#15120f] pt-4 pb-2 px-2 sm:px-3">
              {/* Soft spotlight glow cones */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-[radial-gradient(ellipse_at_17%_0%,rgba(254,240,138,0.12),transparent_60%),radial-gradient(ellipse_at_50%_0%,rgba(254,240,138,0.12),transparent_60%),radial-gradient(ellipse_at_83%_0%,rgba(56,189,248,0.13),transparent_60%)]"
                aria-hidden="true"
              />

              <div className="relative grid grid-cols-3 gap-2 sm:gap-3 items-end">
                {clubSlots.map((slot) => {
                  const earned = filteredItems.filter(slot.match);
                  const hasEarned = earned.length > 0;
                  const latest = earned[earned.length - 1] ?? null;
                  const isSelected = Boolean(
                    selectedItem && earned.some((e) => e.id === selectedItem.id),
                  );

                  return (
                    <div
                      key={slot.key}
                      className="flex flex-col items-center justify-end"
                    >
                      {hasEarned ? (
                        <div className="flex flex-col items-center w-full">
                          {/* Display up to 3 trophies side-by-side when won multiple seasons! */}
                          <div className="flex items-end justify-center gap-0.5 sm:gap-1 min-h-[62px]">
                            {earned.slice(0, 3).map((item, idx) => {
                              const active = selectedItem?.id === item.id;
                              const trophySize =
                                earned.length >= 3
                                  ? compact
                                    ? 32
                                    : 38
                                  : earned.length === 2
                                    ? compact
                                      ? 38
                                      : 44
                                    : compact
                                      ? 44
                                      : 52;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setSelectedItemId(item.id)}
                                  className={`group relative flex flex-col items-center rounded-lg p-1 transition cursor-pointer ${
                                    active
                                      ? 'bg-amber-400/15 ring-1 ring-amber-400/70'
                                      : 'hover:bg-white/5'
                                  }`}
                                  title={`시즌 ${item.seasonNumber} · ${item.title}`}
                                >
                                  <PixelTrophySvg
                                    variant={item.variant}
                                    size={trophySize}
                                    animate={idx === earned.length - 1}
                                  />
                                  <span className="mt-0.5 rounded bg-slate-950/90 border border-amber-400/35 px-1 text-[8.5px] font-black text-amber-200 tabular-nums leading-tight">
                                    S{item.seasonNumber}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {earned.length > 1 && (
                            <span className="mt-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 px-1.5 py-px text-[9px] font-black text-amber-200 tabular-nums">
                              ×{earned.length}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-end min-h-[62px] opacity-25 grayscale">
                          <PixelTrophySvg
                            variant={slot.variant}
                            size={compact ? 38 : 44}
                          />
                        </div>
                      )}

                      {/* Metallic Pedestal & Label */}
                      <div
                        className={`mt-1.5 w-full rounded-md border px-1.5 py-1 text-center transition ${
                          isSelected
                            ? 'border-amber-400/60 bg-amber-500/15'
                            : hasEarned
                              ? 'border-[#5b462e] bg-[#1c1610]'
                              : 'border-slate-800/80 bg-[#0d1118]'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-extrabold truncate ${
                            hasEarned ? 'text-amber-100' : 'text-slate-500'
                          }`}
                        >
                          {slot.label}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {latest ? `시즌 ${latest.seasonNumber} 획득` : '미획득'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Wooden Shelf Ledge */}
              <div className="mt-2 h-2 w-full rounded-sm bg-gradient-to-b from-[#69492e] via-[#4a321f] to-[#2c1d12] shadow-md" />
            </div>
          </div>

          {/* ─── LOWER SHELF: INDIVIDUAL AWARD TROPHIES ─── */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider text-sky-300/90 uppercase">
                <Award className="w-3 h-3" />
                하단 선반 · 개인상 트로피 (우리 팀 배출)
              </span>
              <span className="text-[10px] text-slate-500 tabular-nums">
                {indCount}개 진열
              </span>
            </div>

            <div className="relative rounded-xl border border-[#3a2d21]/70 bg-gradient-to-b from-[#111622]/90 via-[#0d121c]/95 to-[#14110e] pt-3.5 pb-2 px-2 sm:px-3">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 items-end">
                {individualSlots.map((slot) => {
                  const earned = filteredItems.filter(slot.match);
                  const hasEarned = earned.length > 0;
                  const primary = earned[earned.length - 1] ?? null;
                  const isSelected = Boolean(
                    selectedItem && earned.some((e) => e.id === selectedItem.id),
                  );

                  return (
                    <div
                      key={slot.key}
                      className="flex flex-col items-center justify-end"
                    >
                      {hasEarned && primary ? (
                        <button
                          type="button"
                          onClick={() => {
                            // Cycle through multiple wins if already selected
                            if (earned.length > 1 && selectedItem) {
                              const curIdx = earned.findIndex(
                                (e) => e.id === selectedItem.id,
                              );
                              if (curIdx !== -1) {
                                setSelectedItemId(
                                  earned[(curIdx + 1) % earned.length].id,
                                );
                                return;
                              }
                            }
                            setSelectedItemId(primary.id);
                          }}
                          className={`relative flex flex-col items-center rounded-lg p-1 transition cursor-pointer ${
                            isSelected
                              ? 'bg-amber-400/15 ring-1 ring-amber-400/70'
                              : 'hover:bg-white/5'
                          }`}
                          title={`${primary.title} — ${primary.recipientName}`}
                        >
                          <PixelTrophySvg
                            variant={slot.variant}
                            size={compact ? 32 : 36}
                          />
                          {earned.length > 1 && (
                            <span className="absolute -top-0.5 -right-0.5 rounded-full bg-amber-400 px-1 text-[8.5px] font-black text-slate-950 tabular-nums shadow">
                              ×{earned.length}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="flex flex-col items-center justify-end p-1 opacity-20 grayscale">
                          <PixelTrophySvg
                            variant={slot.variant}
                            size={compact ? 30 : 34}
                          />
                        </div>
                      )}

                      <div
                        className={`mt-1 w-full rounded border px-1 py-0.5 text-center ${
                          isSelected
                            ? 'border-amber-400/60 bg-amber-500/15'
                            : hasEarned
                              ? 'border-[#54402b] bg-[#1a1510]'
                              : 'border-slate-800/80 bg-[#0c1017]'
                        }`}
                      >
                        <div
                          className={`text-[9.5px] font-extrabold truncate ${
                            hasEarned ? 'text-amber-100' : 'text-slate-500'
                          }`}
                        >
                          {slot.label}
                        </div>
                        <div className="text-[8.5px] text-slate-400 truncate">
                          {primary ? primary.recipientName : '빈 받침대'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Wooden Shelf Ledge */}
              <div className="mt-2 h-2 w-full rounded-sm bg-gradient-to-b from-[#69492e] via-[#4a321f] to-[#2c1d12] shadow-md" />
            </div>
          </div>

          {/* Brass Bottom Plaque */}
          <div className="flex justify-center pt-0.5">
            <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/45 bg-gradient-to-r from-[#3a2a14] via-[#543c1b] to-[#3a2a14] px-3 py-1 text-[10px] font-black tracking-widest text-amber-200 uppercase shadow">
              <Sparkles className="w-3 h-3 text-amber-300" />
              <span>{clubName} · TROPHY ROOM</span>
            </div>
          </div>
        </div>
      </div>

      {/* Selected Trophy Detail Plaque Card */}
      {selectedItem ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-[#18140d] via-[#121722] to-[#0d131d] px-3.5 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/10">
              <PixelTrophySvg variant={selectedItem.variant} size={30} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-amber-400/20 border border-amber-400/45 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
                  시즌 {selectedItem.seasonNumber}
                </span>
                <span className="text-xs sm:text-sm font-black text-white truncate">
                  {selectedItem.title}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">
                수상:{' '}
                <strong className="text-amber-200">
                  {selectedItem.recipientName}
                </strong>{' '}
                · <span className="text-slate-400">{selectedItem.recordSummary}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0b1018] px-3.5 py-2.5 text-center text-[11px] text-slate-400">
          아직 진열된 트로피가 없습니다. 시즌 1·2·3을 진행하며 우승과 개인상으로 보관함을 채워 보세요!
        </div>
      )}
    </div>
  );
}

interface TrophyCabinetModalProps {
  open: boolean;
  onClose: () => void;
  clubName: string;
  leagueId: LeagueId;
  cupName?: string;
  items: TrophyCabinetItem[];
  currentSeasonNumber?: DynastySeasonNumber;
}

export function TrophyCabinetModal({
  open,
  onClose,
  clubName,
  leagueId,
  cupName,
  items,
  currentSeasonNumber,
}: TrophyCabinetModalProps) {
  useBodyScrollLock(open);
  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center bg-slate-950/82 p-2.5 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="구단 트로피 보관함"
        className="modal-panel flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-[#0d131c] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#111822] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              구단 트로피 보관함
            </h2>
            <span className="rounded bg-amber-500/15 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-black text-amber-200 tabular-nums whitespace-nowrap">
              {items.length}개 보유
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3.5 sm:p-4">
          <TrophyCabinetView
            clubName={clubName}
            leagueId={leagueId}
            cupName={cupName}
            items={items}
            currentSeasonNumber={currentSeasonNumber}
          />
        </div>
      </div>
    </div>
  );
}
