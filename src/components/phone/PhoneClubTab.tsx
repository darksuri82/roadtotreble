import { CLUB_TIER_PROFILES, computeBoardReview, isClubTier } from '../../engine/clubTierEngine';
import { formatMoraleLabel } from '../../engine/conditionEngine';
import { getUserRank } from '../../engine/standingsEngine';
import { useGame } from '../../store/GameContext';
import type { PhoneMood } from '../../types/managerPhone';
import { ActiveDealCard } from '../club/ClubOfficePanels';
import { ClubTierBadge } from '../club/ClubTierBadge';
import { PixelSenderPortrait } from '../common/PixelSenderPortrait';

/** The chair's line: where the club stands against the target, in one breath. */
function boardLine(rank: number, target: number, started: boolean, over: boolean): { text: string; mood: PhoneMood } {
  if (!started) return { text: `이번 시즌 목표는 ${target}위입니다. 믿고 맡기겠습니다.`, mood: 'neutral' };
  const gap = target - rank;
  // nothing is left to keep or to watch once the league has been played
  if (over && gap >= 0) return { text: '리그를 목표 순위 안에서 마쳤습니다. 수고하셨습니다.', mood: 'pleased' };
  if (over && gap >= -3) return { text: '리그는 목표에 조금 모자란 채 끝났습니다. 수고하셨습니다.', mood: 'troubled' };
  if (gap >= 3) return { text: '기대보다 훨씬 위에 있군요. 이사들 표정이 밝습니다.', mood: 'pleased' };
  if (gap >= 0) return { text: '목표 순위 안에 있습니다. 끝까지 지켜 주세요.', mood: 'hopeful' };
  if (gap >= -3) return { text: '목표까지 조금 모자랍니다. 남은 경기를 지켜보겠습니다.', mood: 'troubled' };
  return { text: '이 순위로는 이사회를 설득하기 어렵습니다.', mood: gap >= -7 ? 'stern' : 'angry' };
}

function Row({ label, value, tone = 'text-white' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 text-xs">
      <dt className="text-slate-400">{label}</dt>
      <dd className={`font-extrabold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

/** v12.91 the club at a glance: the board's target, what the season is worth if it ended now, and the money. */
export function PhoneClubTab() {
  const { state } = useGame();
  const season = state.season;
  if (!season) return null;
  const biz = season.clubBusiness;
  const cashM = season.budgetState?.transferCashM ?? 0;
  const started = season.currentRound > 0;
  const rank = getUserRank(season.standings);
  const own = season.standings.find((r) => r.isUser);
  const morale = season.managerEvents?.teamMorale ?? 0;
  const tier = biz && isClubTier(state.clubTier) ? state.clubTier : null;
  const review =
    tier && biz
      ? computeBoardReview({ tier, leagueId: season.leagueId, finalRank: Math.max(1, rank), reputation: biz.reputation })
      : null;
  const line = review ? boardLine(rank, review.targetRank, started, season.currentRound >= season.totalRounds) : null;

  return (
    <div className="space-y-4">
      {review && line && tier && biz && (
        <section className="space-y-3">
          <div className="flex items-end gap-3">
            <PixelSenderPortrait channel="board" seed="chair" mood={line.mood} size={96} />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-black text-white">이사회</h4>
                <ClubTierBadge tier={tier} />
              </div>
              <p className="rounded-lg rounded-bl-sm bg-raised px-3 py-2 text-[13px] leading-relaxed text-slate-100 break-keep">
                {line.text}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
            <div className="rounded-lg bg-raised px-2 py-2.5">
              <div className="text-[11px] text-slate-400">시즌 목표</div>
              <div className="font-display text-xl font-black text-white">{review.targetRank}위</div>
            </div>
            <div className="rounded-lg bg-raised px-2 py-2.5">
              <div className="text-[11px] text-slate-400">현재 순위</div>
              <div
                className={`font-display text-xl font-black ${
                  !started ? 'text-slate-400' : review.met ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {started ? `${rank}위` : '-'}
              </div>
            </div>
          </div>
          {/* the grant is paid in the offseason: the last season has none */}
          {started && (season.seasonNumber ?? 1) < 3 && (
            <p className="text-xs text-slate-400 tabular-nums break-keep">
              이 순위로 끝나면 이사회 지원금{' '}
              <strong className="text-white">€{review.grantM}M</strong>
              <span className="text-slate-500"> (목표 순위면 €{CLUB_TIER_PROFILES[tier].boardGrantM}M)</span>
            </p>
          )}
        </section>
      )}

      <dl className="divide-y divide-line border-y border-line">
        {!review && started && <Row label="리그 순위" value={`${rank}위 · 승점 ${own?.points ?? 0}`} />}
        <Row label="이적 자금" value={`€${cashM}M`} tone="text-emerald-300" />
        {biz && <Row label="밀린 적자" value={biz.debtM > 0 ? `€${biz.debtM}M` : '없음'} tone={biz.debtM > 0 ? 'text-rose-300' : 'text-white'} />}
        {biz && <Row label="구단 평판" value={`${biz.reputation}`} />}
        {biz && <Row label="남은 행동" value={`${biz.actionsLeft}회`} />}
        <Row
          label="팀 사기"
          value={formatMoraleLabel(morale)}
          tone={morale > 0 ? 'text-emerald-300' : morale < 0 ? 'text-rose-300' : 'text-white'}
        />
      </dl>

      {biz?.activeDeal && <ActiveDealCard deal={biz.activeDeal} season={season} />}
    </div>
  );
}
