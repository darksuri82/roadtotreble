import { Trophy } from 'lucide-react';
import { CUP_STAGE_LABELS } from '../../engine/cupEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import type { CupMatchNode, DomesticCupState } from '../../types/cup';
import type { Club, LeagueId, MatchResult } from '../../types/league';
import {
  getDomesticCupTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';

interface CupBracketViewProps {
  cup: DomesticCupState;
  clubs: Club[];
  leagueId?: LeagueId;
  onSelectMatch?: (match: MatchResult) => void;
}

// room for a card whose two club names both take two lines
const SLOT_H = 84;
const TOTAL_H = SLOT_H * 8;

function CupNodeCard({
  node,
  clubsById,
  placeholderLabel,
  onSelectMatch,
}: {
  node?: CupMatchNode;
  clubsById: Record<string, Club>;
  placeholderLabel: string;
  onSelectMatch?: (match: MatchResult) => void;
}) {
  if (!node) {
    return (
      <div className="flex h-[58px] w-[188px] items-center justify-center rounded-md border border-dashed border-line px-3 text-[11px] font-medium text-slate-600">
        {placeholderLabel}
      </div>
    );
  }

  const home = clubsById[node.homeTeamId];
  const away = clubsById[node.awayTeamId];
  const homeIsUser = node.homeTeamId === USER_CLUB_ID;
  const awayIsUser = node.awayTeamId === USER_CLUB_ID;
  const involvesUser = homeIsUser || awayIsUser;
  const homeWon = node.played && node.winnerId === node.homeTeamId;
  const awayWon = node.played && node.winnerId === node.awayTeamId;
  const et = node.result?.extraTime;
  const clickable = Boolean(node.played && node.result && onSelectMatch);

  // "연장" stands on the winner's line and "PK n" on both, each in its own place before the score
  const pens = node.played ? et?.penalties : undefined;
  const homeTag = pens ? `PK ${pens.homePenGoals}` : et && homeWon ? '연장' : null;
  const awayTag = pens ? `PK ${pens.awayPenGoals}` : et && awayWon ? '연장' : null;

  const content = (
    <>
      {/* Home Row */}
      <div
        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] ${
          homeWon ? 'bg-slate-400/8 font-bold text-white' : 'text-slate-300'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full border border-slate-400/26"
            style={{ backgroundColor: home?.primaryColor ?? '#64748b' }}
          />
          <span
            className={`min-w-0 break-keep leading-tight ${
              homeIsUser
                ? 'font-bold text-emerald-300'
                : homeWon
                  ? 'text-white'
                  : node.played
                    ? 'text-slate-500'
                    : 'text-slate-200'
            }`}
          >
            {home?.name ?? node.homeTeamId}
          </span>
        </div>
        {homeTag && (
          <span className="ml-auto shrink-0 text-[11px] font-bold tabular-nums text-purple-300">
            {homeTag}
          </span>
        )}
        <span
          className={`w-4 shrink-0 text-right text-xs font-bold tabular-nums ${
            homeWon ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          {node.played && node.result ? node.result.homeGoals : '-'}
        </span>
      </div>

      <div className="h-px bg-line" />

      {/* Away Row */}
      <div
        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-[11px] ${
          awayWon ? 'bg-slate-400/8 font-bold text-white' : 'text-slate-300'
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full border border-slate-400/26"
            style={{ backgroundColor: away?.primaryColor ?? '#64748b' }}
          />
          <span
            className={`min-w-0 break-keep leading-tight ${
              awayIsUser
                ? 'font-bold text-emerald-300'
                : awayWon
                  ? 'text-white'
                  : node.played
                    ? 'text-slate-500'
                    : 'text-slate-200'
            }`}
          >
            {away?.name ?? node.awayTeamId}
          </span>
        </div>
        {awayTag && (
          <span className="ml-auto shrink-0 text-[11px] font-bold tabular-nums text-purple-300">
            {awayTag}
          </span>
        )}
        <span
          className={`w-4 shrink-0 text-right text-xs font-bold tabular-nums ${
            awayWon ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          {node.played && node.result ? node.result.awayGoals : '-'}
        </span>
      </div>
    </>
  );

  const boxClass = `w-[188px] overflow-hidden rounded-md border text-left transition-colors duration-150 ${
    involvesUser ? 'border-emerald-500/55 bg-emerald-950/30' : 'border-line bg-raised'
  } ${clickable ? 'hover:border-amber-400/55 hover:bg-hover cursor-pointer' : ''}`;

  if (clickable && node.result && onSelectMatch) {
    return (
      <button
        type="button"
        onClick={() => onSelectMatch(node.result!)}
        title="경기 상세 보기"
        className={boxClass}
      >
        {content}
      </button>
    );
  }

  return <div className={boxClass}>{content}</div>;
}

function CupConnectorSvg({
  fromCount,
  width = 34,
}: {
  fromCount: 8 | 4 | 2;
  width?: number;
}) {
  const toCount = fromCount / 2;
  const fromStep = TOTAL_H / fromCount;
  const toStep = TOTAL_H / toCount;
  const midX = width / 2;

  const paths: string[] = [];
  for (let i = 0; i < toCount; i += 1) {
    const yTop = (i * 2 + 0.5) * fromStep;
    const yBot = (i * 2 + 1.5) * fromStep;
    const yMid = (i + 0.5) * toStep;
    paths.push(`M 0 ${yTop} H ${midX} V ${yBot} H 0`);
    paths.push(`M ${midX} ${yMid} H ${width}`);
  }

  return (
    <svg
      width={width}
      height={TOTAL_H}
      viewBox={`0 0 ${width} ${TOTAL_H}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {paths.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="none"
          stroke="rgba(148, 163, 184, 0.36)"
          strokeWidth={1.6}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      ))}
    </svg>
  );
}

export function CupBracketView({
  cup,
  clubs,
  leagueId,
  onSelectMatch,
}: CupBracketViewProps) {
  const clubsById: Record<string, Club> = Object.fromEntries(
    clubs.map((c) => [c.id, c]),
  );
  const champion = cup.championTeamId ? clubsById[cup.championTeamId] : null;
  const userWonCup = cup.championTeamId === USER_CLUB_ID;
  const trophyVariant = getDomesticCupTrophyVariant(leagueId ?? cup.meta.leagueId);

  const r16 = cup.rounds.r16;
  const qf = cup.rounds.qf;
  const sf = cup.rounds.sf;
  const finalMatch = cup.rounds.final[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h3 className="hud-title hud-title--gold text-base">
              {cup.meta.koreanName}{' '}
              <span className="text-xs font-semibold text-slate-400">
                ({cup.meta.name})
              </span>
            </h3>
            <p className="mt-1 break-keep text-xs tabular-nums text-slate-400">
              16팀 단판 · 리그 {cup.triggerRounds.map((r) => `${r}R`).join(', ')} 뒤에 열립니다
            </p>
          </div>
        </div>

        {champion ? (
          <div className="flex min-w-0 items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300">
            <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
            우승: {champion.name}
          </div>
        ) : cup.userEliminatedAt ? (
          <span className="whitespace-nowrap rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300">
            내 팀 {CUP_STAGE_LABELS[cup.userEliminatedAt]} 탈락
          </span>
        ) : (
          <span className="whitespace-nowrap rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
            내 팀 {CUP_STAGE_LABELS[cup.currentStage]} 진행 중
          </span>
        )}
      </div>

      {/* Authentic Orthogonal Left-to-Right Knockout Bracket Tree */}
      <div className="rounded-lg border border-line bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="hud-title hud-title--gold text-sm">
            대진표
          </h4>
        </div>

        <div className="overflow-x-auto pb-2" data-no-swipe="true">
          <div className="inline-flex min-w-[1040px] flex-col">
            {/* Column Headers */}
            <div className="mb-3 flex items-center border-b border-line pb-2 text-center text-[11px] font-bold tabular-nums text-slate-400">
              <div className="w-[188px]">
                16강 ({cup.triggerRounds[0]}R)
                {cup.pendingStage === 'r16' && (
                  <span className="hud-chip ml-1 border-amber-400/30 bg-amber-500/15 text-amber-300">
                    대기
                  </span>
                )}
              </div>
              <div className="w-[34px]" />
              <div className="w-[188px]">
                8강 ({cup.triggerRounds[1]}R)
                {cup.pendingStage === 'qf' && (
                  <span className="hud-chip ml-1 border-amber-400/30 bg-amber-500/15 text-amber-300">
                    대기
                  </span>
                )}
              </div>
              <div className="w-[34px]" />
              <div className="w-[188px]">
                4강 ({cup.triggerRounds[2]}R)
                {cup.pendingStage === 'sf' && (
                  <span className="hud-chip ml-1 border-amber-400/30 bg-amber-500/15 text-amber-300">
                    대기
                  </span>
                )}
              </div>
              <div className="w-[34px]" />
              <div className="w-[188px] text-amber-300">
                결승 ({cup.triggerRounds[3]}R)
              </div>
              <div className="w-[26px]" />
              <div className="w-[160px] text-amber-300">우승</div>
            </div>

            {/* Tree Grid */}
            <div className="flex items-center" style={{ height: TOTAL_H }}>
              {/* R16 (8 matches) */}
              <div className="flex h-full w-[188px] flex-col justify-around">
                {Array.from({ length: 8 }, (_, idx) => (
                  <div
                    key={`cup-r16-${idx}`}
                    className="flex items-center justify-center"
                    style={{ height: TOTAL_H / 8 }}
                  >
                    <CupNodeCard
                      node={r16[idx]}
                      clubsById={clubsById}
                      placeholderLabel={`16강 ${idx + 1}경기`}
                      onSelectMatch={onSelectMatch}
                    />
                  </div>
                ))}
              </div>

              <CupConnectorSvg fromCount={8} />

              {/* QF (4 matches) */}
              <div className="flex h-full w-[188px] flex-col justify-around">
                {Array.from({ length: 4 }, (_, idx) => (
                  <div
                    key={`cup-qf-${idx}`}
                    className="flex items-center justify-center"
                    style={{ height: TOTAL_H / 4 }}
                  >
                    <CupNodeCard
                      node={qf[idx]}
                      clubsById={clubsById}
                      placeholderLabel={`8강 ${idx + 1}경기`}
                      onSelectMatch={onSelectMatch}
                    />
                  </div>
                ))}
              </div>

              <CupConnectorSvg fromCount={4} />

              {/* SF (2 matches) */}
              <div className="flex h-full w-[188px] flex-col justify-around">
                {Array.from({ length: 2 }, (_, idx) => (
                  <div
                    key={`cup-sf-${idx}`}
                    className="flex items-center justify-center"
                    style={{ height: TOTAL_H / 2 }}
                  >
                    <CupNodeCard
                      node={sf[idx]}
                      clubsById={clubsById}
                      placeholderLabel={`4강 ${idx + 1}경기`}
                      onSelectMatch={onSelectMatch}
                    />
                  </div>
                ))}
              </div>

              <CupConnectorSvg fromCount={2} />

              {/* FINAL (1 match) */}
              <div className="flex h-full w-[188px] items-center justify-center">
                <CupNodeCard
                  node={finalMatch}
                  clubsById={clubsById}
                  placeholderLabel={`${cup.meta.koreanName} 결승`}
                  onSelectMatch={onSelectMatch}
                />
              </div>

              {/* Straight connector to Champion */}
              <svg
                width={26}
                height={TOTAL_H}
                viewBox={`0 0 26 ${TOTAL_H}`}
                className="shrink-0"
                aria-hidden="true"
              >
                <line
                  x1={0}
                  y1={TOTAL_H / 2}
                  x2={26}
                  y2={TOTAL_H / 2}
                  stroke={
                    champion
                      ? 'rgba(251, 191, 36, 0.7)'
                      : 'rgba(148, 163, 184, 0.36)'
                  }
                  strokeWidth={2}
                />
              </svg>

              {/* Champion Trophy Card */}
              <div className="flex h-full w-[160px] items-center justify-center">
                <div
                  className={`flex w-full flex-col items-center rounded-lg border p-4 text-center ${
                    userWonCup
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : champion
                        ? 'border-emerald-400/40 bg-raised'
                        : 'border-dashed border-line'
                  }`}
                >
                  <PixelTrophySvg
                    variant={trophyVariant}
                    size={54}
                    animate={Boolean(champion)}
                  />
                  <div
                    className={`mt-2 max-w-full break-keep text-center text-xs font-bold ${
                      userWonCup
                        ? 'text-amber-200'
                        : champion
                          ? 'text-white'
                          : 'text-slate-500'
                    }`}
                  >
                    {champion ? champion.name : '미정'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
