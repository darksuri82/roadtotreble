import { useState } from 'react';
import { FORMATIONS } from '../../data/formations';
import type {
  DynastyBestXiResult,
  DynastyBestXiSelectionSlot,
} from '../../engine/dynastyHallOfFameEngine';
import type {
  DynastyGrowthBadge,
  DynastyPlayerCareerRecord,
  DynastyPlayerEndStatus,
} from '../../types/dynasty';
import { formatDecimal2 } from '../../utils/numberFormat';
import { CountryFlagSvg } from '../common/CountryFlagSvg';
import {
  PixelDynastyAwardIcon,
  PixelLaurelWatermarkSvg,
} from './PixelDynastyHallOfFameSvg';

const STATUS_META: Record<
  DynastyPlayerEndStatus,
  { label: string; cls: string }
> = {
  active: {
    label: '왕조 완주',
    cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  },
  sold: {
    label: '이적',
    cls: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  },
  released: {
    label: '방출',
    cls: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
  },
  loan_ended: {
    label: '임대 종료',
    cls: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  retired: {
    label: '은퇴',
    cls: 'border-slate-400/45 bg-slate-500/20 text-slate-200',
  },
};

export function getDynastyStatusBadge(status: DynastyPlayerEndStatus) {
  return STATUS_META[status] ?? STATUS_META.active;
}

/** The badge value is a stored key; this is what the screen says. */
const GROWTH_BADGE_LABEL: Record<DynastyGrowthBadge, string> = {
  '성골 신화': '성골 유스 성장',
  '언더독의 반란': '무명에서 주전으로',
  '폭풍 성장': '급성장',
};

export function getDynastyGrowthLabel(badge: DynastyGrowthBadge): string {
  return GROWTH_BADGE_LABEL[badge] ?? badge;
}

/** "득점왕 3연패" also reads as three straight losses, so the screen spells the streak out. */
export function formatDynastyStreakText(text: string): string {
  return text.replace(/(\d)연패/g, '$1년 연속');
}

const SHORT_NAME_SUFFIX = new Set(['주니오르', '주니어', '필류', '네투', '시니어']);
const SURNAME_PARTICLES = new Set([
  '판',
  '더',
  '데',
  '델',
  '반',
  '디',
  '다',
  '라',
  '르',
  '엘',
  '알',
  '산',
  '도',
  '로',
  '맥',
  '오',
]);
const ERA_SUFFIX_RE = /\s*\((60s|70s|80s|90s|00s|10s)\)\s*$/;

export function formatPitchCardName(
  name: string,
  classicEra?: string,
): { displayName: string; eraTag: string | null } {
  const trimmed = name.trim();
  const eraMatch = trimmed.match(ERA_SUFFIX_RE);
  const eraTag = classicEra ?? (eraMatch ? eraMatch[1] : null);
  const baseName = trimmed.replace(ERA_SUFFIX_RE, '').trim();

  if (baseName.length <= 7) {
    return { displayName: baseName || trimmed, eraTag };
  }

  const parts = baseName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (SHORT_NAME_SUFFIX.has(last)) {
      return { displayName: parts[0], eraTag };
    }
    if (parts.length >= 3 && SURNAME_PARTICLES.has(parts[parts.length - 2])) {
      const pair = `${parts[parts.length - 2]} ${last}`;
      if (pair.length <= 8) {
        return { displayName: pair, eraTag };
      }
    }
    if (last.length >= 2 && last.length <= 8) {
      return { displayName: last, eraTag };
    }
  }

  return { displayName: baseName || trimmed, eraTag };
}

function normalizePitchCoord(x: number, y: number): { x: number; y: number } {
  const clampedX = Math.max(12, Math.min(88, x));
  const clampedY = Math.max(14, Math.min(90, y));
  return {
    x: 13.5 + ((clampedX - 12) / 76) * 73,
    y: 12.5 + ((clampedY - 14) / 76) * 75,
  };
}

export function DynastyPlayerBreakdownCard({
  record,
  growthBadge,
  isFranchise,
  slotLabel,
  headlineReason,
}: {
  record: DynastyPlayerCareerRecord;
  growthBadge?: DynastyGrowthBadge | null;
  isFranchise?: boolean;
  slotLabel?: string;
  headlineReason?: string;
}) {
  const statusMeta = getDynastyStatusBadge(record.statusAtEnd);
  const seasonText =
    record.seasonsPresent.length > 0
      ? `시즌 ${record.seasonsPresent.join(', ')}`
      : `시즌 ${record.joinedSeason}`;

  return (
    <div className="rounded-lg border border-amber-400/35 bg-canvas p-3.5 space-y-3 break-keep">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {record.nationalityCode && record.nationalityCode !== 'UN' && (
              <CountryFlagSvg
                code={record.nationalityCode}
                nationality={record.nationality}
                size="sm"
              />
            )}
            <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-px text-[10px] font-black text-amber-200 whitespace-nowrap">
              {slotLabel ?? record.primaryPosition}
            </span>
            <h4 className="text-sm sm:text-base font-black text-white truncate">
              {record.name}
            </h4>
            <span
              className={`rounded border px-1.5 py-px text-[10px] font-bold whitespace-nowrap ${statusMeta.cls}`}
            >
              {statusMeta.label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
            <span>{seasonText}</span>
            <span>·</span>
            <span>{record.positions.join(' / ')}</span>
            {record.ageAtStart > 0 && (
              <>
                <span>·</span>
                <span>
                  {record.ageAtStart === record.ageAtEnd
                    ? `${record.ageAtEnd}세`
                    : `${record.ageAtStart}→${record.ageAtEnd}세`}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 tabular-nums">
          <span className="text-[10px] font-bold text-amber-300/80">평균 평점</span>
          <span className="font-display text-xl font-black text-amber-300 leading-none">
            ★ {formatDecimal2(record.avgRating)}
          </span>
        </div>
      </div>

      {/* Special Badges + OVR Trajectory */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] tabular-nums">
        {(() => {
          const netDelta = record.finalOvr - record.initialOvr;
          return (
            <span className="rounded border border-line bg-panel px-2 py-0.5 font-bold text-slate-200 whitespace-nowrap">
              OVR {record.initialOvr} → {record.finalOvr}
              {record.peakOvr > record.finalOvr ? ` (최고 ${record.peakOvr})` : ''}
              {netDelta !== 0 && (
                <strong
                  className={`ml-1 ${
                    netDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {netDelta > 0 ? `+${netDelta}` : netDelta}
                </strong>
              )}
            </span>
          );
        })()}
        {isFranchise && (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-extrabold text-emerald-200 whitespace-nowrap">
            <PixelDynastyAwardIcon kind="franchise_shield" size={12} />
            프랜차이즈 스타
          </span>
        )}
        {growthBadge && (
          <span className="rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 font-extrabold text-amber-200 whitespace-nowrap">
            {getDynastyGrowthLabel(growthBadge)}
          </span>
        )}
        {record.isHomegrownYouth && !growthBadge && (
          <span className="rounded border border-teal-400/40 bg-teal-500/12 px-2 py-0.5 font-bold text-teal-200 whitespace-nowrap">
            성골 유스
          </span>
        )}
        {record.wasAwakened && (
          <span className="rounded border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 font-bold text-rose-200 whitespace-nowrap">
            각성{record.awakenedOvrGain ? ` +${record.awakenedOvrGain}` : ''}
          </span>
        )}
      </div>

      {headlineReason && (
        <p className="border-l-2 border-amber-400/60 pl-2.5 text-xs font-semibold text-amber-100">
          {formatDynastyStreakText(headlineReason)}
        </p>
      )}

      {/* 3-Year Total Stats Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-px overflow-hidden rounded-md border border-line bg-line text-center tabular-nums">
        {[
          { label: '출전', value: `${record.apps}`, sub: `선발 ${record.starts}` },
          { label: '득점', value: `${record.goals}` },
          { label: '도움', value: `${record.assists}` },
          { label: '클린시트', value: `${record.cleanSheets}` },
          { label: 'MOM', value: `${record.motm}` },
          { label: '평점', value: formatDecimal2(record.avgRating) },
        ].map((cell) => (
          <div key={cell.label} className="bg-panel px-1.5 py-2">
            <div className="text-[10px] text-slate-400">{cell.label}</div>
            <div className="mt-0.5 text-xs sm:text-sm font-black text-white">
              {cell.value}
            </div>
            {cell.sub && (
              <div className="text-[10px] text-slate-500">{cell.sub}</div>
            )}
          </div>
        ))}
      </div>

      {/* Season-by-Season S1 / S2 / S3 Trajectory */}
      <div className="overflow-x-auto rounded-md border border-line bg-panel">
        <table className="w-full text-left text-[11px] tabular-nums">
          <thead>
            <tr className="border-b border-line text-[10px] text-slate-400">
              <th className="px-2.5 py-1.5 font-bold whitespace-nowrap">시즌</th>
              <th className="px-2 py-1.5 text-right font-bold whitespace-nowrap">출전(선발)</th>
              <th className="px-2 py-1.5 text-right font-bold whitespace-nowrap">골</th>
              <th className="px-2 py-1.5 text-right font-bold whitespace-nowrap">도움</th>
              <th className="px-2 py-1.5 text-right font-bold whitespace-nowrap">CS</th>
              <th className="px-2 py-1.5 text-right font-bold whitespace-nowrap">평점</th>
              <th className="px-2.5 py-1.5 text-right font-bold whitespace-nowrap">OVR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {([1, 2, 3] as const).map((sNum) => {
              const sb = record.seasonBreakdown.find((b) => b.season === sNum);
              if (!sb) {
                return (
                  <tr key={sNum} className="text-slate-500">
                    <td className="px-2.5 py-1.5 font-bold">시즌 {sNum}</td>
                    <td colSpan={6} className="px-2.5 py-1.5 text-right text-[10.5px]">
                      우리 팀 소속 아님
                    </td>
                  </tr>
                );
              }
              const prevSb =
                sNum > 1
                  ? record.seasonBreakdown.find((b) => b.season === sNum - 1)
                  : undefined;
              const baselineOvr = prevSb ? prevSb.ovrEnd : sb.ovrStart;
              const delta = sb.ovrEnd - baselineOvr;
              return (
                <tr key={sNum} className="text-slate-200">
                  <td className="px-2.5 py-1.5 font-extrabold text-amber-200 whitespace-nowrap">
                    시즌 {sNum}
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">
                    {sb.apps} <span className="text-slate-500">({sb.starts})</span>
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-emerald-300">
                    {sb.goals}
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-sky-300">
                    {sb.assists}
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-300">
                    {sb.cleanSheets}
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-amber-300">
                    {sb.apps > 0 ? formatDecimal2(sb.avgRating) : '—'}
                  </td>
                  <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                    <span className="font-bold text-white">{sb.ovrEnd}</span>
                    {delta !== 0 && (
                      <span
                        className={`ml-1 text-[10px] font-bold ${
                          delta > 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {record.clutchHighlights && record.clutchHighlights.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
            빅매치 활약
          </span>
          {record.clutchHighlights.map((tag) => (
            <span
              key={tag}
              className="rounded border border-amber-400/35 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface DynastyBestXiPitchProps {
  bestXI: DynastyBestXiResult;
}

export function DynastyBestXiPitch({ bestXI }: DynastyBestXiPitchProps) {
  const formation = FORMATIONS[bestXI.formationId] ?? FORMATIONS['4-3-3'];
  const defaultSelected =
    bestXI.slots.find((s) => s.slotPosition === 'FW')?.record.playerId ??
    bestXI.slots[bestXI.slots.length - 1]?.record.playerId ??
    null;
  const [selectedId, setSelectedId] = useState<string | null>(defaultSelected);

  const selectedSlot: DynastyBestXiSelectionSlot | null =
    bestXI.slots.find((s) => s.record.playerId === selectedId) ??
    bestXI.slots[0] ??
    null;

  if (bestXI.slots.length === 0) {
    return (
      <div className="empty-state py-8">
        출전 기록이 모자라 베스트 11을 뽑지 못했습니다.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Gold-Trimmed Dynasty Pitch */}
      <div className="lg:col-span-7 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="hud-title hud-title--gold text-xs sm:text-sm">
              왕조 베스트 XI
            </span>
            <span className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-display text-[11px] font-black text-amber-200 tabular-nums whitespace-nowrap">
              {bestXI.formationId} · {bestXI.formationName}
            </span>
          </div>
          <span className="text-[11px] text-amber-200/80 whitespace-nowrap">
            선수를 누르면 3년 기록
          </span>
        </div>

        {/* Gold-Trimmed Pitch Surface */}
        <div
          className="relative aspect-[4/4.7] sm:aspect-[4/4.3] w-full overflow-hidden rounded-lg border border-amber-400/60"
          style={{
            background:
              'repeating-linear-gradient(0deg, #071e15 0px, #071e15 26px, #0a281c 26px, #0a281c 52px)',
          }}
        >
          {/* Inner Golden Double Frame + Corner Brackets + Pitch Markings */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Outer & Inner Gold Touchline */}
            <rect
              x="2.8"
              y="2.8"
              width="94.4"
              height="94.4"
              rx="1.2"
              fill="none"
              stroke="rgba(251, 191, 36, 0.52)"
              strokeWidth="0.6"
            />
            <rect
              x="4.2"
              y="4.2"
              width="91.6"
              height="91.6"
              rx="0.8"
              fill="none"
              stroke="rgba(253, 224, 71, 0.22)"
              strokeWidth="0.35"
            />
            {/* Halfway line & Center circle */}
            <line
              x1="4.2"
              y1="50"
              x2="95.8"
              y2="50"
              stroke="rgba(251, 191, 36, 0.26)"
              strokeWidth="0.45"
            />
            <circle
              cx="50"
              cy="50"
              r="11.5"
              fill="none"
              stroke="rgba(251, 191, 36, 0.28)"
              strokeWidth="0.45"
            />
            {/* Penalty boxes */}
            <rect
              x="26"
              y="4.2"
              width="48"
              height="14"
              fill="none"
              stroke="rgba(251, 191, 36, 0.22)"
              strokeWidth="0.4"
            />
            <rect
              x="26"
              y="81.8"
              width="48"
              height="14"
              fill="none"
              stroke="rgba(251, 191, 36, 0.22)"
              strokeWidth="0.4"
            />
            {/* 4 Corner Gold Ornaments */}
            <path d="M 3.2 8.5 L 3.2 3.2 L 8.5 3.2" fill="none" stroke="#fde047" strokeWidth="0.9" />
            <path d="M 91.5 3.2 L 96.8 3.2 L 96.8 8.5" fill="none" stroke="#fde047" strokeWidth="0.9" />
            <path d="M 3.2 91.5 L 3.2 96.8 L 8.5 96.8" fill="none" stroke="#fde047" strokeWidth="0.9" />
            <path d="M 91.5 96.8 L 96.8 96.8 L 96.8 91.5" fill="none" stroke="#fde047" strokeWidth="0.9" />
          </svg>

          {/* Center Golden Pixel Laurel Watermark */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-20">
            <PixelLaurelWatermarkSvg size={92} />
          </div>

          {/* 11 Gold-Trimmed Dynasty Cards */}
          {bestXI.slots.map((slot) => {
            const fSlot = formation.slots[slot.slotIndex];
            if (!fSlot) return null;
            const coords = normalizePitchCoord(fSlot.x, fSlot.y);
            const isSelected = selectedSlot?.record.playerId === slot.record.playerId;
            const isKeeperOrDef =
              slot.record.position === 'GK' || slot.record.position === 'DF';
            const statLine = isKeeperOrDef
              ? `${slot.record.apps}경기 · CS ${slot.record.cleanSheets}`
              : `${slot.record.goals}골 ${slot.record.assists}도움`;
            const { displayName, eraTag } = formatPitchCardName(
              slot.record.name,
              slot.record.classicEra,
            );

            return (
              <button
                key={`dyn-xi-${slot.slotIndex}-${slot.record.playerId}`}
                type="button"
                onClick={() => setSelectedId(slot.record.playerId)}
                style={{ left: `${coords.x}%`, top: `${coords.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                aria-pressed={isSelected}
              >
                <div
                  className={`flex flex-col items-center rounded-md px-1.5 sm:px-2 py-1 min-w-[74px] max-w-[96px] sm:min-w-[90px] sm:max-w-[116px] text-center shadow-lg transition-colors duration-150 ${
                    isSelected
                      ? 'bg-raised border border-amber-300 ring-2 ring-amber-400/40'
                      : 'bg-panel/95 border border-amber-400/50 hover:border-amber-200'
                  }`}
                >
                  {/* Top badge row: Rating + Franchise/Growth mini mark */}
                  <div className="flex w-full items-center justify-between gap-1 leading-none">
                    <span className="rounded bg-amber-400/20 px-1 py-px text-[9px] sm:text-[10px] font-black text-amber-200 whitespace-nowrap">
                      {slot.slotLabel}
                    </span>
                    <span className="font-display text-[11px] sm:text-xs font-black text-amber-300 tabular-nums whitespace-nowrap">
                      ★{formatDecimal2(slot.record.avgRating)}
                    </span>
                  </div>

                  {/* Player name */}
                  <div className="mt-0.5 flex w-full items-center justify-center gap-0.5 min-w-0">
                    {slot.score.isStrictFranchise && (
                      <PixelDynastyAwardIcon
                        kind="franchise_shield"
                        size={10}
                        title="프랜차이즈 스타"
                      />
                    )}
                    <span className="truncate text-[10px] sm:text-[11px] font-extrabold text-white leading-tight">
                      {displayName}
                    </span>
                    {eraTag && (
                      <span className="shrink-0 rounded bg-amber-500/20 px-0.5 text-[9px] font-black text-amber-200 leading-tight whitespace-nowrap">
                        {eraTag}
                      </span>
                    )}
                  </div>

                  {/* Key 3-year cumulative stat */}
                  <div className="mt-0.5 w-full truncate text-[9px] sm:text-[10px] font-semibold text-slate-300 tabular-nums leading-tight">
                    {statLine}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right / Bottom: Selected Player S1/S2/S3 Breakdown */}
      <div className="lg:col-span-5 space-y-2.5">
        <div className="hud-title text-xs">선수 기록</div>
        {selectedSlot && (
          <DynastyPlayerBreakdownCard
            record={selectedSlot.record}
            growthBadge={selectedSlot.score.growthBadge}
            isFranchise={selectedSlot.score.isStrictFranchise}
            slotLabel={selectedSlot.slotLabel}
          />
        )}
      </div>
    </div>
  );
}
