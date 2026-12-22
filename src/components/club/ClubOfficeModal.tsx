import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BUSINESS_ACTIONS_MAX,
  computeFriendlyCashM,
  computeProspectFeeM,
  computeSponsorProgress,
  describeSponsorGoal,
  estimateClubForm,
  FRIENDLY_FATIGUE_MATCHES,
  FRIENDLY_PLANS,
  getNextActionRound,
  getSponsorLeverChancePct,
  getSponsorLevers,
  previewSponsorCounter,
  SCOUT_REGIONS,
  SPONSOR_COST_LABELS,
  SPONSOR_KIND_LABELS,
  SPONSOR_LEVER_LABELS,
  SPONSOR_MIN_MATCHES,
  SPONSOR_PERSONALITIES,
  sumBusinessLedgerM,
  type ClubFormEstimate,
} from '../../engine/clubBusinessEngine';
import { CLUB_TIER_PROFILES, getBoardTarget, isClubTier } from '../../engine/clubTierEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { ACADEMY_MAX_SLOTS, getYouthScoutReport } from '../../engine/youthAcademyEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { canRunClubErrands } from '../../store/clubBusinessReducer';
import { useGame } from '../../store/GameContext';
import type {
  ClubBusinessEvent,
  SponsorDeal,
  SponsorGoal,
  SponsorOffer,
  SponsorTerms,
} from '../../types/clubBusiness';
import type { SeasonState } from '../../types/game';
import type { Player } from '../../types/player';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { ClubTierBadge } from './ClubTierBadge';
import { PriceTalkPanel } from './PriceTalkPanel';

export type ClubOfficeTab = 'sponsor' | 'friendly' | 'youth' | 'log';

interface UpcomingMatch {
  round: number;
  name: string;
  isHome: boolean;
  rank: number;
}

function getUpcomingMatches(season: SeasonState, count: number): UpcomingMatch[] {
  const byId = new Map(season.clubs.map((c) => [c.id, c]));
  return season.fixtures
    .filter(
      (f) =>
        f.round > season.currentRound &&
        f.round <= season.currentRound + count &&
        (f.homeTeamId === USER_CLUB_ID || f.awayTeamId === USER_CLUB_ID),
    )
    .sort((a, b) => a.round - b.round)
    .map((f) => {
      const isHome = f.homeTeamId === USER_CLUB_ID;
      const oppId = isHome ? f.awayTeamId : f.homeTeamId;
      return {
        round: f.round,
        name: byId.get(oppId)?.shortName ?? byId.get(oppId)?.name ?? '-',
        isHome,
        // no table before the opening round
        rank: season.currentRound > 0 ? season.standings.findIndex((r) => r.teamId === oppId) + 1 : 0,
      };
    });
}

function formatSignedM(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}€${Math.abs(value)}M`;
}

function formatPace(goal: SponsorGoal, matches: number, form: ClubFormEstimate): string {
  const lead = form.played >= 4 ? '지금 페이스' : '전력 기준 예상';
  switch (goal.kind) {
    case 'points':
      return `${lead} 승점 ${(form.pointsPerMatch * matches).toFixed(1)}`;
    case 'wins':
      return `${lead} ${(Math.max(0.08, form.pointsPerMatch * 0.36 - 0.05) * matches).toFixed(1)}승`;
    case 'goals':
      return `${lead} ${(form.goalsPerMatch * matches).toFixed(1)}골`;
    case 'clean_sheets':
      return `${lead} 무실점 ${(form.cleanSheetRate * matches).toFixed(1)}회`;
    case 'rank':
      return `현재 ${form.rank}위`;
  }
}

function UpcomingStrip({ matches }: { matches: UpcomingMatch[] }) {
  if (matches.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {matches.map((m) => (
        <span
          key={m.round}
          className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[10px] text-slate-300 tabular-nums whitespace-nowrap"
        >
          {m.isHome ? '홈' : '원정'} {m.name}
          {m.rank > 0 && <span className="ml-1 text-slate-500">{m.rank}위</span>}
        </span>
      ))}
    </div>
  );
}

function TermsGrid({ terms, base }: { terms: SponsorTerms; base?: SponsorTerms }) {
  const cells: { label: string; now: number; was: number; cls: string; sign: string }[] = [
    { label: '선급금', now: terms.advanceM, was: base?.advanceM ?? terms.advanceM, cls: 'text-emerald-300', sign: '+' },
    { label: '성과 보너스', now: terms.bonusM, was: base?.bonusM ?? terms.bonusM, cls: 'text-emerald-300', sign: '+' },
    { label: '최대 위약금', now: terms.penaltyM, was: base?.penaltyM ?? terms.penaltyM, cls: 'text-rose-300', sign: '-' },
  ];
  return (
    <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
      {cells.map((c) => (
        <div key={c.label} className="rounded-md border border-line bg-canvas px-1 py-1.5">
          <div className="text-[10px] text-slate-400 whitespace-nowrap">{c.label}</div>
          <div className={`text-sm font-black ${c.now > 0 ? c.cls : 'text-slate-500'}`}>
            {c.now > 0 ? `${c.sign}€${c.now}M` : '없음'}
          </div>
          {c.now !== c.was && <div className="text-[10px] text-slate-500 line-through">€{c.was}M</div>}
        </div>
      ))}
    </div>
  );
}

function OfferCard({
  offer,
  form,
  leagueSize,
  reputation,
}: {
  offer: SponsorOffer;
  form: ClubFormEstimate;
  leagueSize: number;
  reputation: number;
}) {
  const { runClubBusiness } = useGame();
  const personality = SPONSOR_PERSONALITIES[offer.personality];
  const counterTerms = previewSponsorCounter(offer, leagueSize);
  const goal = offer.terms.goal;

  return (
    <article
      className={`space-y-2 rounded-lg border bg-raised p-3 text-xs ${
        offer.withdrawn ? 'border-line opacity-60' : 'border-line-strong'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <h4 className="text-sm font-black text-white">{offer.sponsorName}</h4>
        <span className="text-[11px] text-slate-400">{offer.sponsorField}</span>
        <span className="hud-chip ml-auto">
          {SPONSOR_KIND_LABELS[offer.kind]} · {offer.matches}경기
        </span>
      </div>
      <p className="text-[11px] text-slate-400 break-keep">
        <strong className="text-slate-200">{personality.label}</strong> · {personality.hint}
      </p>

      <TermsGrid terms={offer.terms} />
      {goal ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <strong className="text-white">{describeSponsorGoal(goal, offer.matches)}</strong>
          <span className="text-[11px] text-slate-400 tabular-nums">{formatPace(goal, offer.matches, form)}</span>
        </div>
      ) : (
        <strong className="block text-white">조건 없음</strong>
      )}

      {offer.lastReply && (
        <p aria-live="polite" className={`break-keep ${offer.withdrawn ? 'text-rose-300' : 'text-amber-200'}`}>
          {offer.lastReply}
        </p>
      )}

      {counterTerms && offer.counter && (
        <div className="space-y-2 rounded-md border border-amber-400/35 bg-amber-500/[0.06] p-2">
          <div className="text-[11px] font-bold text-amber-200">
            역제안 · {SPONSOR_LEVER_LABELS[offer.counter.lever]} ↔ {SPONSOR_COST_LABELS[offer.counter.cost]}
          </div>
          <TermsGrid terms={counterTerms} base={offer.terms} />
          {counterTerms.goal && counterTerms.goal.target !== goal?.target && (
            <div className="text-[11px] font-bold text-white">{describeSponsorGoal(counterTerms.goal, offer.matches)}</div>
          )}
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => runClubBusiness({ kind: 'sponsor_counter', offerId: offer.id, accept: true })}
              className="btn-ghost min-h-9 flex-1 border-emerald-500/50 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
            >
              역제안 수락
            </button>
            <button
              type="button"
              onClick={() => runClubBusiness({ kind: 'sponsor_counter', offerId: offer.id, accept: false })}
              className="btn-ghost min-h-9 flex-1 text-[11px]"
            >
              거절
            </button>
          </div>
        </div>
      )}

      {!offer.withdrawn && !offer.counter && (
        <>
          <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>조건 조율</span>
            <span>
              인내심 {offer.patience}/{offer.maxPatience}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {getSponsorLevers(offer, leagueSize).map((lever) => (
              <button
                key={lever}
                type="button"
                onClick={() => runClubBusiness({ kind: 'sponsor_push', offerId: offer.id, lever })}
                className="flex min-h-9 items-center justify-between gap-1 rounded-md border border-line bg-canvas px-2 py-1 text-[11px] font-bold text-slate-200 transition-colors duration-150 hover:border-line-strong hover:bg-hover cursor-pointer"
              >
                <span className="whitespace-nowrap">{SPONSOR_LEVER_LABELS[lever]}</span>
                <span className="text-slate-400 tabular-nums">
                  {getSponsorLeverChancePct(offer, lever, reputation)}%
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => runClubBusiness({ kind: 'sponsor_sign', offerId: offer.id })}
            className="btn-primary min-h-10 w-full text-xs"
          >
            이 조건으로 계약
          </button>
        </>
      )}
    </article>
  );
}

function ActiveDealCard({ deal, season }: { deal: SponsorDeal; season: SeasonState }) {
  const progress = computeSponsorProgress(deal, season);
  const goal = deal.terms.goal;
  const left = Math.max(0, deal.endRound - season.currentRound);
  const pct = goal && goal.kind !== 'rank' ? Math.min(100, (progress.value / Math.max(1, goal.target)) * 100) : 0;
  return (
    <section className="space-y-2.5 rounded-lg border border-emerald-500/35 bg-raised p-3 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <h4 className="text-sm font-black text-white">{deal.sponsorName}</h4>
        <span className="hud-chip">{SPONSOR_KIND_LABELS[deal.kind]}</span>
        <span className="ml-auto text-[11px] text-slate-400 tabular-nums">
          {deal.endRound}R까지 · {left}경기 남음
        </span>
      </div>
      {goal ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <strong className="text-white break-keep">
              {describeSponsorGoal(goal, deal.endRound - deal.startRound)}
            </strong>
            <span className="font-display text-base font-black text-emerald-300 tabular-nums whitespace-nowrap">
              {goal.kind === 'rank' ? `현재 ${progress.value}위` : `${progress.value} / ${goal.target}`}
            </span>
          </div>
          {goal.kind !== 'rank' && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
          <div className="flex justify-between text-[11px] tabular-nums">
            <span className="text-emerald-300">달성 +€{deal.terms.bonusM}M</span>
            <span className="text-rose-300">미달 최대 -€{deal.terms.penaltyM}M</span>
          </div>
        </>
      ) : (
        <p className="text-slate-300">선급금 €{deal.terms.advanceM}M 수령 완료</p>
      )}
      <UpcomingStrip matches={getUpcomingMatches(season, left)} />
    </section>
  );
}

function YouthRow({ player, right }: { player: Player; right: ReactNode }) {
  const report = getYouthScoutReport(player);
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-extrabold text-white">{player.name}</div>
        <div className="text-[11px] text-slate-400 tabular-nums">
          {player.mainPositions[0] ?? player.position} · OVR {player.ovr} · 잠재력 {report.rangeShortLabel}
        </div>
      </div>
      <div className="shrink-0">{right}</div>
    </div>
  );
}

const EVENT_TONE: Record<ClubBusinessEvent['tone'], string> = {
  positive: 'text-emerald-300',
  neutral: 'text-slate-300',
  negative: 'text-rose-300',
};

/** v12.89 the club desk of a tier career: sponsors, friendlies, youth scouting and sales, and the log. */
export function ClubOfficeModal({
  onClose,
  initialTab = 'sponsor',
}: {
  onClose: () => void;
  initialTab?: ClubOfficeTab;
}) {
  const { state, runClubBusiness } = useGame();
  const [tab, setTab] = useState<ClubOfficeTab>(initialTab);
  useBodyScrollLock(true);
  const season = state.season;
  const biz = season?.clubBusiness;
  const unread = biz?.unreadCount ?? 0;

  useEffect(() => {
    if (tab === 'log' && unread > 0) runClubBusiness({ kind: 'mark_read' });
  }, [tab, unread, runClubBusiness]);

  const form = useMemo(() => (season ? estimateClubForm(season) : null), [season]);
  if (!season || !biz || !form || !isClubTier(state.clubTier)) return null;

  const tier = CLUB_TIER_PROFILES[state.clubTier];
  const cashM = season.budgetState?.transferCashM ?? 0;
  const leagueSize = season.standings.length || season.clubs.length;
  const remaining = season.totalRounds - season.currentRound;
  const canAct = canRunClubErrands(state);
  const hasAction = canAct && biz.actionsLeft > 0;
  const nextRefill = getNextActionRound(season.currentRound, season.totalRounds);
  const academy = season.academyYouth ?? [];
  const academyFull = academy.length >= ACADEMY_MAX_SLOTS;
  const canMeet = hasAction && !biz.activeDeal && remaining >= SPONSOR_MIN_MATCHES;
  const canFriendly = hasAction && remaining >= FRIENDLY_FATIGUE_MATCHES;
  const l = biz.ledger;
  const ledgerRows: [string, number][] = [
    ['스폰서', l.sponsorM],
    ['친선 경기', l.friendlyM],
    ['유스 매각', l.youthSaleM],
    ['위약금', -l.penaltyM],
    ['스카우트 · 계약금', -l.scoutingM],
  ];
  const net = sumBusinessLedgerM(biz);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="club-office-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden">
        <div className="modal-header shrink-0">
          <div className="flex min-w-0 items-center gap-2">
            <h2 id="club-office-title" className="modal-title">
              구단 업무
            </h2>
            <ClubTierBadge tier={state.clubTier} />
            <InfoHelpButton
              title="구단 업무"
              align="left"
              guideTab="budget"
              guideSection="guide-budget-business"
              items={[
                '시즌은 네 구간으로 나뉘고, 구간마다 행동 2회가 들어옵니다. 쓰지 않은 행동은 1회까지 이월됩니다.',
                '스폰서 미팅, 친선 경기, 스카우트 출장, 유스 구매자 찾기가 행동 1회씩 듭니다.',
                '스폰서 목표는 리그 경기만 셉니다. 목표를 놓치면 모자란 만큼 위약금을 내고 평판이 떨어집니다.',
                '평판이 높을수록 스폰서와 친선 경기 금액이 커집니다.',
              ]}
            />
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="modal-close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="shrink-0 space-y-2.5 border-b border-line px-3.5 py-3 sm:px-5">
          <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
            <div className="rounded-md border border-line bg-canvas px-1 py-1.5">
              <div className="text-[10px] text-slate-400">남은 행동</div>
              <div
                className="mt-1 flex items-center justify-center gap-1"
                role="img"
                aria-label={`남은 행동 ${biz.actionsLeft}회`}
              >
                {Array.from({ length: BUSINESS_ACTIONS_MAX }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2.5 w-2.5 rounded-full border ${
                      i < biz.actionsLeft ? 'border-emerald-400 bg-emerald-400' : 'border-line-strong bg-transparent'
                    }`}
                  />
                ))}
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 whitespace-nowrap">
                {nextRefill !== null ? `${nextRefill}R에 +2` : '시즌 마지막 구간'}
              </div>
            </div>
            <div className="rounded-md border border-line bg-canvas px-1 py-1.5">
              <div className="text-[10px] text-slate-400">구단 평판</div>
              <div className="font-display text-base font-black text-white">{biz.reputation}</div>
              <div className="text-[10px] text-slate-500 whitespace-nowrap">이사회 목표 {getBoardTarget(tier.id, season.leagueId).rank}위</div>
            </div>
            <div className="rounded-md border border-line bg-canvas px-1 py-1.5">
              <div className="text-[10px] text-slate-400">이적 자금</div>
              <div className="font-display text-base font-black text-emerald-300">€{cashM}M</div>
              <div className={`text-[10px] whitespace-nowrap ${biz.debtM > 0 ? 'text-rose-300' : 'text-slate-500'}`}>
                {biz.debtM > 0 ? `밀린 적자 €${biz.debtM}M` : '적자 없음'}
              </div>
            </div>
          </div>
          <SegmentedTabs
            ariaLabel="구단 업무 분류"
            size="sm"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'sponsor', label: '스폰서' },
              { id: 'friendly', label: '친선' },
              { id: 'youth', label: '유스' },
              { id: 'log', label: '기록', badge: unread > 0 ? unread : undefined },
            ]}
          />
        </div>

        <div className="modal-scroll min-h-0 flex-1 space-y-3 p-3.5 sm:p-5">
          {!canAct && tab !== 'log' && (
            <p className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-slate-400">
              {remaining <= 0 ? '리그 일정이 끝나 이번 시즌 업무는 마감됐습니다.' : '경기 중에는 업무를 볼 수 없습니다.'}
            </p>
          )}

          {tab === 'sponsor' && (
            <>
              {biz.activeDeal ? (
                <ActiveDealCard deal={biz.activeDeal} season={season} />
              ) : biz.offers.length > 0 ? (
                <>
                  <div className="space-y-1.5">
                    <h3 className="hud-title text-xs">앞으로의 리그 일정</h3>
                    <UpcomingStrip
                      matches={getUpcomingMatches(season, Math.max(...biz.offers.map((o) => o.matches)))}
                    />
                  </div>
                  <div className="space-y-2.5">
                    {biz.offers.map((offer) => (
                      <OfferCard
                        key={offer.id}
                        offer={offer}
                        form={form}
                        leagueSize={leagueSize}
                        reputation={biz.reputation}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-3 rounded-lg border border-line bg-raised p-4 text-center">
                  <p className="text-xs text-slate-300 break-keep">
                    {remaining < SPONSOR_MIN_MATCHES
                      ? '남은 경기가 적어 새 계약을 맺을 수 없습니다.'
                      : '진행 중인 스폰서 계약이 없습니다.'}
                  </p>
                  <button
                    type="button"
                    disabled={!canMeet}
                    onClick={() => runClubBusiness({ kind: 'sponsor_meeting' })}
                    className="btn-primary min-h-10 px-5 text-xs"
                  >
                    스폰서 미팅 잡기 (행동 1회)
                  </button>
                </div>
              )}
              {biz.pastDeals.length > 0 && (
                <div className="space-y-1">
                  <h3 className="hud-title text-xs">지난 계약</h3>
                  {biz.pastDeals.slice(0, 5).map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <span className="truncate text-slate-300">
                        {d.endRound}R · {d.sponsorName}
                      </span>
                      <span
                        className={`shrink-0 font-bold ${
                          d.status === 'met' ? 'text-emerald-300' : d.status === 'missed' ? 'text-rose-300' : 'text-slate-400'
                        }`}
                      >
                        {d.status === 'met'
                          ? `달성 +€${d.settledCashM}M`
                          : d.status === 'missed'
                            ? `미달 -€${Math.abs(d.settledCashM ?? 0)}M`
                            : '기간 종료'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'friendly' && (
            <>
              <div className="space-y-1.5">
                <h3 className="hud-title text-xs">피로가 남는 다음 2경기</h3>
                <UpcomingStrip matches={getUpcomingMatches(season, FRIENDLY_FATIGUE_MATCHES)} />
              </div>
              <div className="space-y-2">
                {FRIENDLY_PLANS.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex items-center gap-3 rounded-lg border border-line-strong bg-raised p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-white">{plan.label}</div>
                      <div
                        className={`text-[11px] break-keep ${plan.id === 'reserves' ? 'text-emerald-300' : 'text-rose-300'}`}
                      >
                        {plan.detail}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canFriendly}
                      onClick={() => runClubBusiness({ kind: 'friendly', lineup: plan.id })}
                      className="btn-ghost min-h-10 shrink-0 border-emerald-500/50 px-3 text-xs text-emerald-300 hover:bg-emerald-500/10 tabular-nums whitespace-nowrap"
                    >
                      +€{computeFriendlyCashM(biz, tier.id, plan.id)}M 개최
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums">
                이번 시즌 {biz.friendliesPlayed}회 개최 · 거듭할수록 수익이 20%씩 줄어듭니다.
              </p>
            </>
          )}

          {tab === 'youth' && (
            <>
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="hud-title text-xs">아카데미</h3>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {academy.length}/{ACADEMY_MAX_SLOTS}명
                  </span>
                </div>
                {academy.length === 0 && <p className="empty-state py-3 text-xs">육성 중인 유스가 없습니다.</p>}
                {academy.map((p) => {
                  const offers = biz.youthOffers.filter((o) => o.playerId === p.id);
                  return (
                    <div key={p.id} className="space-y-2 rounded-lg border border-line-strong bg-raised p-3">
                      <YouthRow
                        player={p}
                        right={
                          <button
                            type="button"
                            disabled={!hasAction || offers.length > 0}
                            onClick={() => runClubBusiness({ kind: 'shop_youth', playerId: p.id })}
                            className="btn-ghost min-h-9 px-2.5 text-[11px] whitespace-nowrap"
                          >
                            구매자 찾기
                          </button>
                        }
                      />
                      {offers.map((o) => {
                        const talk = biz.talks[o.id];
                        const walked = talk?.closed === 'walked';
                        return (
                          <div key={o.id} className="space-y-2 border-t border-line pt-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="min-w-0 flex-1 truncate">
                                <strong className={walked ? 'text-slate-500' : 'text-white'}>{o.buyerClubName}</strong>
                                <span className="ml-1.5 text-[11px] text-slate-500">{o.buyerLeagueLabel}</span>
                              </span>
                              {!walked && (
                                <button
                                  type="button"
                                  disabled={!canAct}
                                  onClick={() => runClubBusiness({ kind: 'sell_youth', offerId: o.id })}
                                  className="btn-ghost min-h-9 shrink-0 border-emerald-500/50 px-3 text-[11px] text-emerald-300 hover:bg-emerald-500/10 tabular-nums whitespace-nowrap"
                                >
                                  €{talk?.priceM ?? o.priceM}M에 매각
                                </button>
                              )}
                            </div>
                            <PriceTalkPanel
                              talkId={o.id}
                              kind="youth_sale"
                              playerId={p.id}
                              basePriceM={o.priceM}
                              disabled={!canAct}
                            />
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </section>

              {biz.scoutProspects.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="hud-title text-xs">스카우트가 데려온 후보 (1명 선택)</h3>
                    <button
                      type="button"
                      onClick={() => runClubBusiness({ kind: 'dismiss_prospects' })}
                      className="btn-ghost min-h-8 px-2.5 text-[11px]"
                    >
                      모두 보내기
                    </button>
                  </div>
                  {biz.scoutProspects.map((p) => {
                    const feeM = computeProspectFeeM(p, biz.scoutRegion ?? 'home');
                    return (
                      <div key={p.id} className="rounded-lg border border-sky-400/35 bg-raised p-3">
                        <YouthRow
                          player={p}
                          right={
                            <button
                              type="button"
                              disabled={!canAct || academyFull || cashM < feeM}
                              onClick={() => runClubBusiness({ kind: 'sign_prospect', playerId: p.id })}
                              className="btn-ghost min-h-9 border-emerald-500/50 px-2.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10 tabular-nums whitespace-nowrap"
                            >
                              계약금 €{feeM}M
                            </button>
                          }
                        />
                      </div>
                    );
                  })}
                  {academyFull && (
                    <p className="text-[11px] text-amber-200 break-keep">
                      아카데미가 가득 찼습니다. 콜업하거나 매각해 자리를 비우면 계약할 수 있습니다.
                    </p>
                  )}
                </section>
              )}

              <section className="space-y-2">
                <h3 className="hud-title text-xs">스카우트 출장 (행동 1회)</h3>
                <div className="grid grid-cols-2 gap-2">
                  {SCOUT_REGIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!hasAction || cashM < r.tripCostM}
                      onClick={() => runClubBusiness({ kind: 'scout', region: r.id })}
                      className="flex min-h-14 flex-col items-start rounded-lg border border-line bg-canvas p-2.5 text-left transition-colors duration-150 hover:border-line-strong hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    >
                      <span className="flex w-full items-center justify-between text-xs font-extrabold text-white">
                        {r.label}
                        <span className="text-[11px] font-bold text-rose-300 tabular-nums">-€{r.tripCostM}M</span>
                      </span>
                      <span className="text-[11px] text-slate-400 break-keep">{r.detail}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === 'log' && (
            <>
              <section className="space-y-1 rounded-lg border border-line bg-raised p-3 text-xs tabular-nums">
                {ledgerRows.map(([label, value]) => (
                  <div key={label} className="flex justify-between text-slate-300">
                    <span>{label}</span>
                    <span className={value > 0 ? 'text-emerald-300' : value < 0 ? 'text-rose-300' : 'text-slate-500'}>
                      {formatSignedM(value)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-line pt-1 font-extrabold text-white">
                  <span>이번 시즌 발품 수지</span>
                  <span className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {formatSignedM(net)}
                  </span>
                </div>
              </section>
              {biz.events.length === 0 ? (
                <p className="empty-state py-6 text-xs">아직 기록이 없습니다.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {biz.events.map((e) => (
                    <li key={e.id} className="space-y-0.5 py-2 text-xs">
                      <div className="flex items-baseline gap-2">
                        <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">{e.round > 0 ? `${e.round}R` : '개막 전'}</span>
                        <strong className="min-w-0 truncate text-white">{e.sender}</strong>
                        <span className={`shrink-0 font-bold ${EVENT_TONE[e.tone]}`}>{e.title}</span>
                        {e.cashDeltaM !== 0 && (
                          <span
                            className={`ml-auto shrink-0 font-bold tabular-nums ${
                              e.cashDeltaM > 0 ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {formatSignedM(e.cashDeltaM)}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 break-keep">{e.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
