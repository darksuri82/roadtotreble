import { useMemo, useState, type ReactNode } from 'react';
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
import { isClubTier } from '../../engine/clubTierEngine';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { ACADEMY_MAX_SLOTS, getYouthScoutReport } from '../../engine/youthAcademyEngine';
import { canRunClubErrands } from '../../store/clubBusinessReducer';
import { useGame } from '../../store/GameContext';
import type {
  ScoutRegion,
  SponsorDeal,
  SponsorGoal,
  SponsorOffer,
  SponsorTerms,
} from '../../types/clubBusiness';
import type { SeasonState } from '../../types/game';
import type { Player } from '../../types/player';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { PriceTalkPanel } from './PriceTalkPanel';
import { formatSignedEuroM } from '../../utils/numberFormat';

export type ClubDeskTab = 'sponsor' | 'friendly' | 'youth' | 'ledger';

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
        name: byId.get(oppId)?.name ?? '-',
        isHome,
        // no table before the opening round
        rank: season.currentRound > 0 ? season.standings.findIndex((r) => r.teamId === oppId) + 1 : 0,
      };
    });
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
      return `지금 ${form.rank}위`;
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
  const cells: { label: string; now: number; was: number; cls: string; gain: boolean }[] = [
    { label: '선급금', now: terms.advanceM, was: base?.advanceM ?? terms.advanceM, cls: 'text-emerald-300', gain: true },
    { label: '성과 보너스', now: terms.bonusM, was: base?.bonusM ?? terms.bonusM, cls: 'text-emerald-300', gain: true },
    { label: '최대 위약금', now: terms.penaltyM, was: base?.penaltyM ?? terms.penaltyM, cls: 'text-rose-300', gain: false },
  ];
  return (
    <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
      {cells.map((c) => (
        <div key={c.label} className="rounded-md bg-canvas px-1 py-1.5">
          <div className="text-[10px] text-slate-400 whitespace-nowrap">{c.label}</div>
          <div className={`text-sm font-black ${c.now > 0 ? c.cls : 'text-slate-500'}`}>
            {c.now > 0 ? formatSignedEuroM(c.gain ? c.now : -c.now) : '없음'}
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
              data-sfx="coin"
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
            data-sfx="coin"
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

export function ActiveDealCard({ deal, season }: { deal: SponsorDeal; season: SeasonState }) {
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
              {goal.kind === 'rank' ? `지금 ${progress.value}위` : `${progress.value} / ${goal.target}`}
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
            <span className="text-emerald-300">달성 {formatSignedEuroM(deal.terms.bonusM)}</span>
            <span className="text-rose-300">미달 최대 {formatSignedEuroM(-deal.terms.penaltyM)}</span>
          </div>
        </>
      ) : (
        <p className="text-slate-300">선급금 €{deal.terms.advanceM}M 받음</p>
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

/** v12.89 the club desk of a tier career (v12.91: a tab of the manager's phone): sponsors, friendlies, youth, ledger. */
export function ClubOfficePanels({ tab, onTab }: { tab: ClubDeskTab; onTab: (tab: ClubDeskTab) => void }) {
  const { state, runClubBusiness } = useGame();
  const season = state.season;
  const biz = season?.clubBusiness;
  const form = useMemo(() => (season ? estimateClubForm(season) : null), [season]);
  const [askedRegion, setAskedRegion] = useState<ScoutRegion | null>(null);
  const tierId = state.clubTier;
  if (!season || !biz || !form || !isClubTier(tierId)) return null;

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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className="flex items-center gap-1.5">
          <span className="text-slate-400">남은 행동</span>
          <span className="flex gap-1" role="img" aria-label={`남은 행동 ${biz.actionsLeft}회`}>
            {Array.from({ length: BUSINESS_ACTIONS_MAX }, (_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full border ${
                  i < biz.actionsLeft ? 'border-emerald-400 bg-emerald-400' : 'border-line-strong bg-transparent'
                }`}
              />
            ))}
          </span>
          <InfoHelpButton
            title="구단 업무"
            align="left"
            guideTab="budget"
            guideSection="guide-budget-business"
            items={[
              '시즌은 네 구간으로 나뉘고, 구간마다 행동 2회가 들어옵니다. 안 쓴 행동은 1회까지 다음 구간으로 넘어갑니다.',
              '스폰서 미팅, 친선 경기, 스카우트 출장, 유스 구매자 찾기가 행동 1회씩 듭니다.',
              '협상 버튼의 숫자는 상대가 받아들일 확률입니다. 거절당할 때마다 인내심이 하나 줄고, 바닥나면 제안이 사라집니다.',
              '스폰서 목표는 리그 경기만 셉니다. 목표를 놓치면 모자란 만큼 위약금을 내고 평판이 떨어집니다.',
              '평판이 높을수록 스폰서와 친선 경기 금액이 커집니다.',
            ]}
          />
        </span>
        <span className="text-slate-500 whitespace-nowrap">
          {nextRefill !== null ? `${nextRefill}R에 +2` : '시즌 마지막 구간'}
        </span>
      </div>
      <SegmentedTabs
        ariaLabel="구단 업무 분류"
        size="sm"
        value={tab}
        onChange={onTab}
        items={[
          { id: 'sponsor', label: '스폰서' },
          { id: 'friendly', label: '친선' },
          { id: 'youth', label: '유스' },
          { id: 'ledger', label: '수지' },
        ]}
      />
      {!canAct && tab !== 'ledger' && (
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
                  : '지금 맺은 스폰서 계약이 없습니다.'}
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
                      ? `달성 ${formatSignedEuroM(d.settledCashM ?? 0)}`
                      : d.status === 'missed'
                        ? `미달 ${formatSignedEuroM(d.settledCashM ?? 0)}`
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
                  {formatSignedEuroM(computeFriendlyCashM(biz, tierId, plan.id))} 개최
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
                              data-sfx="coin"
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
                          data-sfx="coin"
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
            {academyFull && biz.scoutProspects.length === 0 && (
              <p className="text-[11px] text-amber-200 break-keep">빈자리가 없습니다. 콜업하거나 매각한 뒤 보내세요.</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              {SCOUT_REGIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={!hasAction || cashM < r.tripCostM}
                  onClick={() => {
                    // a trip with no room in the academy costs money and brings nobody: ask once more
                    if (academyFull && askedRegion !== r.id) {
                      setAskedRegion(r.id);
                      return;
                    }
                    setAskedRegion(null);
                    runClubBusiness({ kind: 'scout', region: r.id });
                  }}
                  className="flex min-h-14 flex-col items-start rounded-lg border border-line bg-canvas p-2.5 text-left transition-colors duration-150 hover:border-line-strong hover:bg-hover disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <span className="flex w-full items-center justify-between text-xs font-extrabold text-white">
                    {r.label}
                    <span className="text-[11px] font-bold text-rose-300 tabular-nums">{formatSignedEuroM(-r.tripCostM)}</span>
                  </span>
                  {academyFull && askedRegion === r.id ? (
                    <span className="text-[11px] font-bold text-amber-200 break-keep">
                      자리가 없어도 보낼까요? 한 번 더 누르면 떠납니다.
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400 break-keep">{r.detail}</span>
                  )}
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === 'ledger' && (
      <section className="space-y-1 rounded-lg border border-line bg-raised p-3 text-xs tabular-nums">
        {ledgerRows.map(([label, value]) => (
          <div key={label} className="flex justify-between text-slate-300">
            <span>{label}</span>
            <span className={value > 0 ? 'text-emerald-300' : value < 0 ? 'text-rose-300' : 'text-slate-500'}>
              {formatSignedEuroM(value)}
            </span>
          </div>
        ))}
        <div className="flex justify-between border-t border-line pt-1 font-extrabold text-white">
          <span>이번 시즌 구단 업무 수지</span>
          <span className={net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
            {formatSignedEuroM(net)}
          </span>
        </div>
      </section>
      )}
    </div>
  );
}
