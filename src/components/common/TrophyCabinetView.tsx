import { Award, Crown, Landmark, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { DynastySeasonNumber, TrophyCabinetItem } from '../../types/dynasty';
import type { LeagueId } from '../../types/league';
import type { CabinetThemeId, RelicId } from '../../types/mastery';
import {
  CABINET_THEMES,
  type CabinetSheet,
  type CabinetTheme,
  getCabinetArt,
  getRelicLabel,
} from './cabinetThemes';
import { PixelRelicSvg } from './PixelRelicSvg';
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
  /** v14.0: the owner's look; left out (other players' cabinets) it is the plain mahogany */
  theme?: CabinetThemeId;
  /** v14.0: keepsakes on their own ledge. They are no trophies and never count as such */
  relics?: readonly RelicId[];
}

interface ShelfSlotDef {
  key: string;
  label: string;
  variant: PixelTrophyVariant;
  match: (item: TrophyCabinetItem) => boolean;
}

export function getSeenTrophyCount(runId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`rtt_trophy_seen_${runId}`);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function markTrophiesSeen(runId: string, count: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`rtt_trophy_seen_${runId}`, String(count));
  } catch {
    // ignore storage errors
  }
}

/** v14.0: the pixels of an unlocked theme, one path per ink */
function SheetPaths({ sheet }: { sheet: CabinetSheet }) {
  return sheet.paths.map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
}

/** a wall of an unlocked theme: two css pixels a dot at any width, cropped at the sides */
function ThemeWall({ sheet, shift = 0 }: { sheet: CabinetSheet; shift?: number }) {
  return (
    <svg
      width={sheet.width * 2}
      height={sheet.height * 2}
      viewBox={`${shift} 0 ${sheet.width} ${sheet.height}`}
      shapeRendering="crispEdges"
      className="pixel-crisp pointer-events-none absolute left-1/2 top-0 max-w-none -translate-x-1/2"
      aria-hidden="true"
    >
      <SheetPaths sheet={sheet} />
    </svg>
  );
}

type MahoganyInks = NonNullable<CabinetTheme['mahogany']>;

function MahoganyCornice({ inks }: { inks: MahoganyInks }) {
  const { cornice, corniceGrain: grain, rivet, lamp, beam } = inks;
  return (
    <>
      {/* Layered mahogany cornice with 1px grain & Bayer dithered shade */}
      <rect x="0" y="0" width="360" height="28" fill={cornice[0]} />
      <rect x="0" y="0" width="360" height="2" fill={cornice[1]} />
      <rect x="0" y="2" width="360" height="1" fill={cornice[2]} opacity="0.88" />
      <rect x="0" y="3" width="360" height="4" fill={cornice[3]} />
      <rect x="0" y="7" width="360" height="1" fill={cornice[4]} />
      <rect x="0" y="8" width="360" height="8" fill={cornice[5]} />
      <rect x="0" y="16" width="360" height="9" fill={cornice[6]} />
      <rect x="0" y="25" width="360" height="2" fill={cornice[7]} />
      <rect x="0" y="27" width="360" height="1" fill={cornice[8]} />
      {/* 1px Bayer wood-grain dithering & carved vertical ribs */}
      {Array.from({ length: 45 }, (_, i) => (
        <g key={`wg-${i}`}>
          <rect x={i * 8} y="4" width="2" height="1" fill={grain[0]} opacity="0.65" />
          <rect x={i * 8 + 4} y="6" width="2" height="1" fill={grain[1]} opacity="0.7" />
          <rect x={i * 8 + 2} y="10" width="3" height="1" fill={grain[2]} opacity="0.6" />
          <rect x={i * 8 + 5} y="13" width="2" height="1" fill={grain[3]} opacity="0.7" />
        </g>
      ))}
      {/* Brass corner medallions & recessed ceiling rivet trim */}
      {[8, 178, 348].map((bx) => (
        <g key={`riv-${bx}`}>
          <rect x={bx} y="5" width="4" height="4" fill={rivet[0]} />
          <rect x={bx + 1} y="6" width="2" height="2" fill={rivet[1]} />
          <rect x={bx + 1} y="6" width="1" height="1" fill={rivet[2]} />
        </g>
      ))}
      {/* 4 Sculpted Brass Recessed Spotlight Housings + Downward Glow Beams */}
      {[54, 138, 222, 306].map((lx) => (
        <g key={`spot-${lx}`}>
          <rect x={lx - 13} y="14" width="26" height="2" fill={lamp[0]} />
          <rect x={lx - 12} y="15" width="24" height="5" fill={lamp[1]} />
          <rect x={lx - 11} y="15" width="22" height="1" fill={lamp[2]} />
          <rect x={lx - 10} y="18" width="20" height="4" fill={lamp[3]} />
          <rect x={lx - 8} y="20" width="16" height="3" fill={lamp[4]} />
          <rect x={lx - 5} y="21" width="10" height="2" fill={lamp[5]} />
          <g shapeRendering="auto">
            <polygon
              points={`${lx - 8},23 ${lx + 8},23 ${lx + 18},28 ${lx - 18},28`}
              fill={beam}
              opacity="0.22"
            />
          </g>
        </g>
      ))}
    </>
  );
}

/** the shelf edge under a row of cups; the upper one carries three brass studs */
function ShelfLedge({ theme, sheet, upper = false }: { theme: CabinetTheme; sheet?: CabinetSheet; upper?: boolean }) {
  const wood = theme.mahogany;
  const face = wood && (upper ? wood.upperLedge : wood.lowerLedge);
  const grain = wood && (upper ? wood.upperGrain : wood.lowerGrain);
  const shift = upper ? 0 : 1;
  return (
    <div className={`${sheet ? 'relative ' : ''}mt-2.5 h-3 w-full overflow-hidden rounded-xs shadow-md`}>
      <svg
        viewBox={sheet ? `0 0 ${sheet.width} ${sheet.height}` : '0 0 360 12'}
        preserveAspectRatio="xMidYMin slice"
        shapeRendering="crispEdges"
        className="pixel-crisp block h-full w-full"
        aria-hidden="true"
      >
        {sheet && <SheetPaths sheet={sheet} />}
        {face && grain && (
          <>
            <rect x="0" y="0" width="360" height="1" fill={face[0]} opacity={upper ? '0.72' : '0.62'} />
            <rect x="0" y="1" width="360" height="2" fill={face[1]} />
            <rect x="0" y="3" width="360" height="5" fill={face[2]} />
            <rect x="0" y="8" width="360" height="3" fill={face[3]} />
            <rect x="0" y="11" width="360" height="1" fill={face[4]} />
            {Array.from({ length: 45 }, (_, i) => (
              <g key={`sh-${i}`}>
                <rect x={i * 8 + 1 + shift} y="4" width="3" height="1" fill={grain[0]} opacity="0.7" />
                <rect x={i * 8 + 4 + shift} y="6" width="2" height="1" fill={grain[1]} opacity="0.8" />
              </g>
            ))}
          </>
        )}
        {wood && upper && [10, 178, 346].map((rx) => (
          <rect key={`br1-${rx}`} x={rx} y="4" width="4" height="3" fill={wood.upperStud} />
        ))}
      </svg>
    </div>
  );
}

export function TrophyCabinetView({
  clubName,
  leagueId,
  cupName = '자국 컵',
  items,
  currentSeasonNumber = 3,
  compact = false,
  theme: themeId = 'mahogany',
  relics,
}: TrophyCabinetViewProps) {
  const theme = CABINET_THEMES[themeId];
  const { upper, lower, relic: relicShelf } = theme;
  const art = getCabinetArt(themeId);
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

  /** One cup stands for all of its seasons: every press moves on to the next one. */
  const pressCup = (earned: readonly TrophyCabinetItem[], shown: TrophyCabinetItem) => {
    const at = selectedItem ? earned.findIndex((e) => e.id === selectedItem.id) : -1;
    setSelectedItemId(at >= 0 ? earned[(at + 1) % earned.length].id : shown.id);
  };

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
      {/* Count + season filter: an empty cabinet says so once, below the shelves */}
      {items.length > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="min-w-0">
            <div className="hud-title hud-title--gold text-xs sm:text-sm text-amber-100 break-keep leading-snug">
              트로피{' '}
              <span className="text-amber-300 tabular-nums">
                {filteredItems.length}개
              </span>
            </div>
            {filteredItems.length > 0 && (
              <div className="mt-0.5 text-[11px] text-slate-400 break-keep">
                트로피를 누르면 수상 기록이 나옵니다
              </div>
            )}
          </div>
        </div>

        {availableSeasons.length > 1 && (
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-amber-500/30 bg-canvas p-0.5 text-[10.5px]">
          <button
            type="button"
            onClick={() => setSeasonFilter('all')}
            className={`min-h-9 rounded-md px-2.5 py-1 font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums ${
              seasonFilter === 'all'
                ? 'bg-amber-500/15 text-amber-200'
                : 'text-slate-400 hover:text-amber-100'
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
                className={`min-h-9 rounded-md px-2 py-1 font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap tabular-nums ${
                  seasonFilter === sn
                    ? 'bg-amber-500/15 text-amber-200'
                    : 'text-slate-400 hover:text-amber-100'
                }`}
              >
                시즌 {sn}{cnt > 0 ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>
        )}
      </div>
      )}

      {/* ═══ HIGH-CONTRAST GOLDEN-FRAMED PIXEL-ART CLUB DISPLAY CABINET ═══ */}
      <div className={`relative overflow-hidden rounded-lg border ${theme.frame}`}>
        {art && <ThemeWall sheet={art.wall} />}
        {/* Top Native 1px Mahogany & Brass Cornice + Sculpted Ceiling Pixel Spotlights */}
        <div className={`relative ${theme.cornice}`}>
          <svg
            viewBox={art ? `0 0 ${art.cornice.width} ${art.cornice.height}` : '0 0 360 28'}
            preserveAspectRatio="xMidYMax slice"
            shapeRendering="crispEdges"
            className="pixel-crisp block h-full w-full"
            aria-hidden="true"
          >
            {art ? <SheetPaths sheet={art.cornice} /> : theme.mahogany && <MahoganyCornice inks={theme.mahogany} />}
          </svg>
        </div>

        {/* Crisp Pixel Glass Cabinet Diagonal Specular Reflection */}
        <div
          className={`pointer-events-none absolute inset-0 ${theme.sheen}`}
          aria-hidden="true"
        />

        {/* Interior Cabinet Shelves */}
        <div className={`relative space-y-4 ${compact ? 'p-3' : 'p-3.5 sm:p-5'}`}>
          {/* ─── UPPER SHELF: MAJOR CLUB TROPHIES (League · Cup · UCL) ─── */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${upper.title}`}>
                <Crown className={`w-3.5 h-3.5 ${upper.icon}`} />
                우승 트로피
              </span>
              {clubCount > 0 && (
                <span className={`text-[11px] font-bold ${upper.count} tabular-nums`}>{clubCount}개</span>
              )}
            </div>

            <div className={`relative rounded-lg ${upper.box} pt-5 pb-2.5 px-2 sm:px-3.5 overflow-hidden`}>
              {art && <ThemeWall sheet={art.back} />}
              {/* Restrained Volumetric Golden & UCL Spotlight Cones */}
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-28 ${upper.light}`}
                aria-hidden="true"
              />

              <div className="relative grid grid-cols-3 gap-2 sm:gap-3.5 items-end">
                {clubSlots.map((slot) => {
                  const earned = filteredItems.filter(slot.match);
                  const hasEarned = earned.length > 0;
                  const latest = earned[earned.length - 1] ?? null;
                  const selectedHere = earned.find((e) => e.id === selectedItem?.id);
                  const isSelected = Boolean(selectedHere);
                  // a phone column is one cup wide
                  const shown = selectedHere ?? latest;

                  return (
                    <div
                      key={slot.key}
                      className="flex flex-col items-center justify-end"
                    >
                      {hasEarned ? (
                        <div className="relative flex flex-col items-center w-full">
                          {/* Subtle Golden Floor Sheen under Earned Trophy */}
                          <div
                            className={`pointer-events-none absolute bottom-1 h-3 w-14 rounded-full ${theme.floor} blur-sm`}
                            aria-hidden="true"
                          />
                          {earned.length > 1 && shown && (
                            <button
                              type="button"
                              onClick={() => pressCup(earned, shown)}
                              className={`relative flex flex-col items-center rounded-lg p-1 transition-colors cursor-pointer sm:hidden ${
                                isSelected ? upper.cupActive : upper.cupIdle
                              }`}
                              title={`시즌 ${shown.seasonNumber} · ${shown.title}`}
                            >
                              <div className={upper.cupShadow}>
                                <PixelTrophySvg variant={shown.variant} size={compact ? 48 : 58} animate />
                              </div>
                              <span className={`mt-0.5 rounded ${theme.seasonTag} tabular-nums leading-tight`}>
                                S{shown.seasonNumber}
                              </span>
                              <span className={`absolute -top-0.5 -right-2 rounded-md ${theme.timesTag} px-1 text-[10px] font-black text-slate-950 tabular-nums`}>
                                {earned.length}회
                              </span>
                            </button>
                          )}
                          {/* Wide enough for up to 3 cups side by side */}
                          <div
                            className={`relative items-end justify-center gap-0.5 sm:gap-1 min-h-[70px] ${
                              earned.length > 1 ? 'hidden sm:flex' : 'flex'
                            }`}
                          >
                            {earned.slice(0, 3).map((item, idx) => {
                              const active = selectedItem?.id === item.id;
                              const trophySize =
                                earned.length >= 3
                                  ? compact
                                    ? 36
                                    : 42
                                  : earned.length === 2
                                    ? compact
                                      ? 42
                                      : 48
                                    : compact
                                      ? 48
                                      : 58;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setSelectedItemId(item.id)}
                                  className={`group relative flex flex-col items-center rounded-lg p-1 transition cursor-pointer ${
                                    active ? upper.cupActive : upper.cupIdle
                                  }`}
                                  title={`시즌 ${item.seasonNumber} · ${item.title}`}
                                >
                                  <div className={upper.cupShadow}>
                                    <PixelTrophySvg
                                      variant={item.variant}
                                      size={trophySize}
                                      animate={idx === earned.length - 1}
                                    />
                                  </div>
                                  <span className={`mt-0.5 rounded ${theme.seasonTag} tabular-nums leading-tight`}>
                                    S{item.seasonNumber}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {earned.length > 1 && (
                            <span className={`mt-0.5 hidden sm:inline rounded-md ${theme.timesTag} px-1.5 py-px text-[10px] font-black text-slate-950 tabular-nums`}>
                              {earned.length}회
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-end min-h-[70px] opacity-15 brightness-50 grayscale">
                          <PixelTrophySvg
                            variant={slot.variant}
                            size={compact ? 38 : 46}
                          />
                        </div>
                      )}

                      {/* High-Contrast Gilded Pedestal vs Recessed Dark Empty Slot */}
                      <div
                        className={`mt-1.5 w-full rounded-md border px-1.5 py-1 text-center transition ${
                          isSelected ? upper.plateActive : hasEarned ? upper.plateWon : upper.plateEmpty
                        }`}
                      >
                        <div
                          className={`text-[10.5px] font-black break-keep ${
                            hasEarned ? upper.label : upper.labelEmpty
                          }`}
                        >
                          {slot.label}
                        </div>
                        {latest && (
                          <div className={`break-keep text-[11px] font-bold ${upper.sub}`}>
                            시즌 {earned.map((e) => e.seasonNumber).join('·')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Crisp 1px Native Pixel Mahogany + Brass Shelf Ledge */}
              <ShelfLedge theme={theme} sheet={art?.ledge} upper />
            </div>
          </div>

          {/* ─── LOWER SHELF: INDIVIDUAL AWARD TROPHIES ─── */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${lower.title}`}>
                <Award className={`w-3.5 h-3.5 ${lower.icon}`} />
                개인상
              </span>
              {indCount > 0 && (
                <span className={`text-[11px] font-bold ${lower.count} tabular-nums`}>{indCount}개</span>
              )}
            </div>

            <div className={`relative rounded-lg ${lower.box} pt-4 pb-2.5 px-2 sm:px-3 overflow-hidden`}>
              {art && <ThemeWall sheet={art.back} shift={72} />}
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-20 ${lower.light}`}
                aria-hidden="true"
              />
              <div className="relative grid grid-cols-3 sm:grid-cols-6 gap-2 items-end">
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
                          onClick={() => pressCup(earned, primary)}
                          className={`relative flex flex-col items-center rounded-lg p-1 transition cursor-pointer ${
                            isSelected ? lower.cupActive : lower.cupIdle
                          }`}
                          title={`${primary.title} · ${primary.recipientName}`}
                        >
                          <div className={lower.cupShadow}>
                            <PixelTrophySvg
                              variant={slot.variant}
                              size={compact ? 36 : 42}
                            />
                          </div>
                          {earned.length > 1 && (
                            <span className={`absolute -top-0.5 -right-0.5 rounded-md ${theme.timesTag} px-1 text-[10px] font-black text-slate-950 tabular-nums`}>
                              {earned.length}회
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="flex flex-col items-center justify-end p-1 opacity-15 brightness-50 grayscale">
                          <PixelTrophySvg
                            variant={slot.variant}
                            size={compact ? 30 : 34}
                          />
                        </div>
                      )}

                      <div
                        className={`mt-1 w-full rounded border px-1 py-0.5 text-center ${
                          isSelected ? lower.plateActive : hasEarned ? lower.plateWon : lower.plateEmpty
                        }`}
                      >
                        <div
                          className={`text-[10px] font-black break-keep ${
                            hasEarned ? lower.label : lower.labelEmpty
                          }`}
                        >
                          {slot.label}
                        </div>
                        {primary && (
                          <div className={`break-keep text-[11px] font-bold ${lower.sub}`}>
                            {primary.recipientName}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Crisp 1px Native Pixel Mahogany Shelf Ledge */}
              <ShelfLedge theme={theme} sheet={art?.ledge} />
            </div>
          </div>

          {/* ─── KEEPSAKE LEDGE: relics of the mastery codex, never counted as trophies ─── */}
          {relics && relics.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center px-1">
                <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${relicShelf.title}`}>
                  <Landmark className={`w-3.5 h-3.5 ${relicShelf.icon}`} />
                  장식품
                </span>
              </div>
              <div className={`relative rounded-lg ${relicShelf.box} pt-3.5 pb-2.5 px-2 sm:px-3 overflow-hidden`}>
                {art && <ThemeWall sheet={art.back} shift={-72} />}
                <div
                  className={`pointer-events-none absolute inset-x-0 top-0 h-20 ${relicShelf.light}`}
                  aria-hidden="true"
                />
                <div className="relative flex flex-wrap items-start justify-center gap-2">
                  {relics.map((id) => (
                    <div
                      key={id}
                      className="flex w-[calc((100%-1rem)/3)] flex-col items-center sm:w-[calc((100%-2.5rem)/6)]"
                    >
                      <PixelRelicSvg id={id} size={48} />
                      <div
                        className={`mt-1 w-full rounded border px-0.5 py-0.5 text-center text-[10px] font-black break-keep ${relicShelf.plate} ${relicShelf.label}`}
                      >
                        {getRelicLabel(id)}
                      </div>
                    </div>
                  ))}
                </div>
                <ShelfLedge theme={theme} sheet={art?.ledge} />
              </div>
            </div>
          )}

          {/* Gilded Brass Bottom Plaque */}
          <div className="flex justify-center pt-0.5">
            <div className={`inline-flex items-center gap-1.5 rounded-md border ${theme.plaque} px-3.5 py-1 text-[10px] font-black tracking-widest ${theme.plaqueText} uppercase shadow-md ${theme.plaqueShadow}`}>
              <span>{clubName} · 트로피함</span>
            </div>
          </div>
        </div>
      </div>

      {/* Selected Trophy Detail Plaque Card */}
      {selectedItem ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/45 bg-panel px-3.5 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-11 shrink-0 items-center justify-center rounded-md bg-amber-500/12">
              <PixelTrophySvg variant={selectedItem.variant} size={34} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hud-chip border-amber-400/50 bg-amber-500/15 text-amber-200">
                  시즌 {selectedItem.seasonNumber}
                </span>
                <span className="min-w-0 text-xs sm:text-sm font-extrabold text-white break-keep leading-snug">
                  {selectedItem.title}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-200 break-keep">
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
        <div className="empty-state">
          {seasonFilter === 'all'
            ? '아직 트로피가 없습니다. 우승하거나 개인상을 받으면 이곳에 놓입니다.'
            : `시즌 ${seasonFilter}에는 트로피가 없습니다.`}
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
  theme?: CabinetThemeId;
  relics?: readonly RelicId[];
}

export function TrophyCabinetModal({
  open,
  onClose,
  clubName,
  leagueId,
  cupName,
  items,
  currentSeasonNumber,
  theme,
  relics,
}: TrophyCabinetModalProps) {
  useBodyScrollLock(open);
  useModalEscape(onClose, open);
  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[86] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="트로피함"
        className="modal-panel modal-panel--gold flex w-full max-w-2xl max-h-[90dvh] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header shrink-0">
          <h2 className="modal-title modal-title--gold min-w-0 break-keep">트로피함</h2>
          <button
            type="button"
            onClick={onClose}
            className="modal-close shrink-0"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4">
          <TrophyCabinetView
            clubName={clubName}
            leagueId={leagueId}
            cupName={cupName}
            items={items}
            currentSeasonNumber={currentSeasonNumber}
            theme={theme}
            relics={relics}
          />
        </div>
      </div>
    </div>
  );
}
