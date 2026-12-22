import { getLeagueById } from '../engine/dataLoader';
import {
  acceptTalkCounter,
  answerSponsorCounter,
  appendBusinessEvent,
  askTalkPrice,
  computeFriendlyCashM,
  computeProspectFeeM,
  computeYouthSaleValueM,
  createBusinessRng,
  createClubBusinessState,
  createDealFromOffer,
  createSaleTalk,
  createSponsorOffers,
  FRIENDLY_FATIGUE_MATCHES,
  FRIENDLY_FATIGUE_OVR,
  FRIENDLY_PLANS,
  pushSponsorLever,
  refreshBusinessActions,
  resolveAgentStance,
  resolveBuyerStance,
  SCOUT_REGIONS,
  settleSponsorDeal,
  SPONSOR_MIN_MATCHES,
  markBusinessEventsRead,
} from '../engine/clubBusinessEngine';
import { isClubTier, resolveTierProfile } from '../engine/clubTierEngine';
import { clampMorale, createDefaultCondition } from '../engine/conditionEngine';
import { placeUserDepartedPlayerAtAiClub } from '../engine/rosterIntegrity';
import { recordUserDeparture } from '../engine/userDepartureEngine';
import {
  ACADEMY_MAX_SLOTS,
  buildYouthAcademyCandidatesFromPool,
  collectGlobalBlockedYouthNames,
  generateHomegrownYouthPlayer,
  mergeUsedYouthNames,
} from '../engine/youthAcademyEngine';
import type {
  ClubBusinessLedger,
  ClubBusinessState,
  ClubSaleTalk,
  FriendlyLineup,
  NegotiationStance,
  ScoutRegion,
  SponsorLever,
  YouthSaleOffer,
  ClubBusinessEvent,
} from '../types/clubBusiness';
import type { GameState } from '../types/game';
import type { Club, LeagueId } from '../types/league';
import type { Player, Position } from '../types/player';
import { josa } from '../utils/josa';

export type ClubBusinessAction =
  | { kind: 'sponsor_meeting' }
  | { kind: 'sponsor_push'; offerId: string; lever: SponsorLever }
  | { kind: 'sponsor_counter'; offerId: string; accept: boolean }
  | { kind: 'sponsor_sign'; offerId: string }
  | { kind: 'friendly'; lineup: FriendlyLineup }
  | { kind: 'scout'; region: ScoutRegion }
  | { kind: 'sign_prospect'; playerId: string }
  | { kind: 'dismiss_prospects' }
  | { kind: 'shop_youth'; playerId: string }
  | { kind: 'sell_youth'; offerId: string }
  | { kind: 'decline_youth_offers' }
  | {
      kind: 'talk_open';
      id: string;
      talk: ClubSaleTalk['kind'];
      playerId: string;
      basePriceM: number;
      demandTag?: string;
      reasonType?: string;
    }
  | { kind: 'talk_ask'; id: string; totalPct: number }
  | { kind: 'talk_counter'; id: string }
  /** opened messages; without ids every message counts as read */
  | { kind: 'mark_read'; ids?: string[] };

/** Tier career with a season on the board. Story mode and careers saved before v12.89 never get here. */
export function isClubBusinessActive(state: GameState): boolean {
  return Boolean(state.season?.clubBusiness && isClubTier(state.clubTier) && !state.storyMode);
}

/** Errands stop once the league is over; talks about prices go on through the offseason. */
export function canRunClubErrands(state: GameState): boolean {
  return (
    isClubBusinessActive(state) &&
    state.phase === 'season' &&
    (state.season?.currentRound ?? 0) < (state.season?.totalRounds ?? 0) &&
    !state.season?.liveHalftime
  );
}

function withBusiness(state: GameState, biz: ClubBusinessState): GameState {
  return { ...state, season: { ...state.season!, clubBusiness: biz } };
}

/** Moves cash now. Money the club cannot pay turns into debt that later income clears. */
function moveCash(
  state: GameState,
  deltaM: number,
  bucket: keyof ClubBusinessLedger,
): GameState {
  const season = state.season;
  const biz = season?.clubBusiness;
  if (!season?.budgetState || !biz || deltaM === 0) return state;
  const cash = season.budgetState.transferCashM + deltaM;
  return {
    ...state,
    season: {
      ...season,
      budgetState: { ...season.budgetState, transferCashM: Math.max(0, cash) },
      clubBusiness: {
        ...biz,
        debtM: biz.debtM + Math.max(0, -cash),
        ledger: { ...biz.ledger, [bucket]: biz.ledger[bucket] + Math.abs(deltaM) },
      },
    },
  };
}

function nextRng(state: GameState, key: string): { rng: () => number; state: GameState } {
  const biz = state.season!.clubBusiness!;
  const seed = `${state.season!.runId}|${biz.rollCursor}|${key}`;
  return {
    rng: createBusinessRng(seed),
    state: withBusiness(state, { ...biz, rollCursor: biz.rollCursor + 1 }),
  };
}

function spendAction(biz: ClubBusinessState): ClubBusinessState {
  return { ...biz, actionsLeft: Math.max(0, biz.actionsLeft - 1) };
}

/**
 * Runs after every reducer step of a tier career: hands out the actions of a new stretch, settles a
 * sponsor deal that has run its course (however the matches were played or skipped) and pays off debt.
 */
export function syncClubBusiness(state: GameState): GameState {
  if (!isClubBusinessActive(state)) return state;
  let next = state;
  const season = state.season!;
  const biz = season.clubBusiness!;

  if (biz.activeDeal) {
    const settled = settleSponsorDeal(biz.activeDeal, season);
    if (settled) {
      const { deal, cashDeltaM, reputationDelta } = settled;
      const met = deal.status === 'met';
      const missed = deal.status === 'missed';
      const logged = appendBusinessEvent(
        {
          ...biz,
          activeDeal: null,
          pastDeals: [deal, ...biz.pastDeals].slice(0, 12),
          reputation: Math.max(0, Math.min(100, biz.reputation + reputationDelta)),
        },
        {
          kind: met ? 'sponsor_goal_met' : missed ? 'sponsor_goal_missed' : 'sponsor_completed',
          round: season.currentRound,
          sender: deal.sponsorName,
          title: met ? '목표 달성 보너스' : missed ? '목표 미달 위약금' : '계약 종료',
          body: met
            ? `약속한 목표를 채웠습니다. 보너스 €${cashDeltaM}M을 지급합니다.`
            : missed
              ? `목표에 모자랐습니다. 위약금 €${Math.abs(cashDeltaM)}M을 청구합니다.`
              : '계약 기간이 끝났습니다. 다음 파트너를 찾을 수 있습니다.',
          cashDeltaM,
          tone: met ? 'positive' : missed ? 'negative' : 'neutral',
          refs: { sponsorId: deal.sponsorId, dealId: deal.id },
        },
      );
      next = withBusiness(next, logged);
      if (cashDeltaM !== 0) next = moveCash(next, cashDeltaM, met ? 'sponsorM' : 'penaltyM');
    }
  }

  const afterDeal = next.season!.clubBusiness!;
  const refreshed = refreshBusinessActions(afterDeal, next.season!.currentRound, next.season!.totalRounds);
  if (refreshed !== afterDeal) {
    // offers on the table belong to the stretch they were made in
    next = withBusiness(next, { ...refreshed, offers: [], offersRound: null, youthOffers: [] });
  }

  const debtM = next.season!.clubBusiness!.debtM;
  const cashM = next.season!.budgetState?.transferCashM ?? 0;
  if (debtM > 0 && cashM > 0 && next.season!.budgetState) {
    const paid = Math.min(debtM, cashM);
    const s = next.season!;
    next = {
      ...next,
      season: {
        ...s,
        budgetState: { ...s.budgetState!, transferCashM: cashM - paid },
        clubBusiness: appendBusinessEvent(
          { ...s.clubBusiness!, debtM: debtM - paid },
          {
            kind: 'debt_repaid',
            round: s.currentRound,
            sender: '재무팀',
            title: '적자 상환',
            body:
              debtM - paid > 0
                ? `들어온 돈으로 €${paid}M을 갚았습니다. 남은 적자는 €${debtM - paid}M입니다.`
                : `밀린 적자 €${paid}M을 모두 갚았습니다.`,
            cashDeltaM: -paid,
            tone: 'neutral',
          },
        ),
      },
    };
  }
  return next;
}

function runSponsorMeeting(state: GameState): GameState {
  const biz = state.season!.clubBusiness!;
  const remaining = state.season!.totalRounds - state.season!.currentRound;
  if (biz.actionsLeft <= 0 || biz.activeDeal || remaining < SPONSOR_MIN_MATCHES) return state;
  const profile = resolveTierProfile(state.clubTier)!;
  const rolled = nextRng(state, 'sponsor-meeting');
  const season = rolled.state.season!;
  const offers = createSponsorOffers({
    biz: season.clubBusiness!,
    season,
    tier: profile.id,
    rng: rolled.rng,
  });
  return withBusiness(
    rolled.state,
    appendBusinessEvent(
      { ...spendAction(season.clubBusiness!), offers, offersRound: season.currentRound },
      {
        kind: 'sponsor_offer',
        round: season.currentRound,
        sender: '스폰서 미팅',
        title: `제안 ${offers.length}건 도착`,
        body: offers.map((o) => o.sponsorName).join(' · '),
        cashDeltaM: 0,
        tone: 'neutral',
      },
    ),
  );
}

function updateOffer(
  state: GameState,
  offerId: string,
  key: string,
  change: (args: { rng: () => number; leagueSize: number; reputation: number }) => (
    offer: ClubBusinessState['offers'][number],
  ) => ClubBusinessState['offers'][number],
): GameState {
  const offer = state.season!.clubBusiness!.offers.find((o) => o.id === offerId);
  if (!offer || offer.withdrawn) return state;
  const rolled = nextRng(state, `${key}|${offerId}`);
  const season = rolled.state.season!;
  const biz = season.clubBusiness!;
  const apply = change({
    rng: rolled.rng,
    leagueSize: season.standings.length || season.clubs.length,
    reputation: biz.reputation,
  });
  const nextOffer = apply(offer);
  if (nextOffer === offer) return state;
  const nextBiz = { ...biz, offers: biz.offers.map((o) => (o.id === offerId ? nextOffer : o)) };
  return withBusiness(
    rolled.state,
    nextOffer.withdrawn
      ? appendBusinessEvent(nextBiz, {
          kind: 'sponsor_walked',
          round: season.currentRound,
          sender: offer.sponsorName,
          title: '협상 결렬',
          body: '무리한 요구에 제안을 거둬들였습니다.',
          cashDeltaM: 0,
          tone: 'negative',
          refs: { sponsorId: offer.sponsorId },
        })
      : nextBiz,
  );
}

function signSponsor(state: GameState, offerId: string): GameState {
  const season = state.season!;
  const biz = season.clubBusiness!;
  const offer = biz.offers.find((o) => o.id === offerId);
  if (!offer || offer.withdrawn || biz.activeDeal) return state;
  const deal = createDealFromOffer(offer, season.currentRound, season.totalRounds);
  const signed = withBusiness(
    state,
    appendBusinessEvent(
      { ...biz, offers: [], offersRound: null, activeDeal: deal },
      {
        kind: 'sponsor_signed',
        round: season.currentRound,
        sender: offer.sponsorName,
        title: '계약 체결',
        body:
          offer.terms.advanceM > 0
            ? `선급금 €${offer.terms.advanceM}M이 들어왔습니다.`
            : `목표를 채우면 €${offer.terms.bonusM}M을 받습니다.`,
        cashDeltaM: offer.terms.advanceM,
        tone: 'positive',
        refs: { sponsorId: offer.sponsorId, dealId: deal.id },
      },
    ),
  );
  return moveCash(signed, offer.terms.advanceM, 'sponsorM');
}

function runFriendly(state: GameState, lineup: FriendlyLineup): GameState {
  const season = state.season!;
  const biz = season.clubBusiness!;
  const plan = FRIENDLY_PLANS.find((p) => p.id === lineup);
  if (!plan || biz.actionsLeft <= 0) return state;
  if (season.totalRounds - season.currentRound < FRIENDLY_FATIGUE_MATCHES) return state;
  const cashM = computeFriendlyCashM(biz, resolveTierProfile(state.clubTier)!.id, lineup);
  const conditions = { ...season.playerConditions };
  const starters = state.starters.slice(0, 11).filter((p): p is Player => p !== null);
  // the freshest outfield starters take the half-and-half friendly
  const tired =
    lineup === 'first_team'
      ? starters
      : lineup === 'rotation'
        ? [...starters]
            .filter((p) => p.position !== 'GK')
            .sort((a, b) => (b.stamina ?? 75) - (a.stamina ?? 75) || a.id.localeCompare(b.id))
            .slice(0, 5)
        : [];
  for (const p of tired) {
    conditions[p.id] = {
      ...(conditions[p.id] ?? createDefaultCondition()),
      fatigueMatches: FRIENDLY_FATIGUE_MATCHES,
      fatigueOvr: FRIENDLY_FATIGUE_OVR,
    };
  }
  if (lineup === 'reserves') {
    for (const p of state.bench) {
      if (!p) continue;
      const cond = conditions[p.id] ?? createDefaultCondition();
      conditions[p.id] = { ...cond, morale: clampMorale(cond.morale + 1), consecutiveBenchMatches: 0 };
    }
  }
  const played: GameState = {
    ...state,
    season: {
      ...season,
      playerConditions: conditions,
      clubBusiness: appendBusinessEvent(
        { ...spendAction(biz), friendliesPlayed: biz.friendliesPlayed + 1 },
        {
          kind: 'friendly_played',
          round: season.currentRound,
          sender: '사업팀',
          title: '친선 경기 수익',
          body:
            tired.length > 0
              ? `${josa(plan.label, '으로/로')} €${cashM}M을 벌었습니다. ${tired.length}명이 ${FRIENDLY_FATIGUE_MATCHES}경기 동안 지쳐 있습니다.`
              : `${josa(plan.label, '으로/로')} €${cashM}M을 벌었습니다. 벤치 선수들이 기분 전환을 했습니다.`,
          cashDeltaM: cashM,
          tone: 'positive',
        },
      ),
    },
  };
  return moveCash(played, cashM, 'friendlyM');
}

const OUTFIELD_LINES: readonly Position[] = ['FW', 'MF', 'DF'];

function runScouting(state: GameState, regionId: ScoutRegion): GameState {
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  const cashM = state.season!.budgetState?.transferCashM ?? 0;
  if (!region || state.season!.clubBusiness!.actionsLeft <= 0 || cashM < region.tripCostM) return state;
  const rolled = nextRng(state, `scout|${regionId}`);
  const season = rolled.state.season!;
  const { rng } = rolled;
  const academy = season.academyYouth ?? [];
  const blocked = collectGlobalBlockedYouthNames({
    usedYouthNames: mergeUsedYouthNames(state.usedYouthNames, season.usedYouthNames ?? []),
    starters: state.starters,
    bench: state.bench,
    academyYouth: academy,
    freeAgentPool: season.freeAgentPool,
    aiRosters: season.aiRosters,
    otherLeagues: season.otherLeagues,
  });
  const excludeIds = new Set(academy.map((p) => p.id));
  const prospects: Player[] = [];
  for (let i = 0; i < 2; i += 1) {
    const roll = rng();
    const [standard, promising] = region.odds;
    const lines = OUTFIELD_LINES.filter((p) => p !== prospects[0]?.position);
    const position: Position = rng() < 0.1 ? 'GK' : lines[Math.floor(rng() * lines.length)];
    const player = generateHomegrownYouthPlayer({
      leagueId: season.leagueId,
      userClubName: state.userClub.name,
      position,
      seasonNumber: season.seasonNumber ?? 1,
      slotIndex: 20 + season.clubBusiness!.rollCursor * 2 + i,
      prospectArchetype: roll < standard ? 'standard' : roll < standard + promising ? 'promising' : 'crown',
      managerTraitId: state.manager.traitId,
      forceDomesticNationality: region.poolKeys.length === 0,
      preferredPoolKey:
        region.poolKeys.length > 0 ? region.poolKeys[Math.floor(rng() * region.poolKeys.length)] : null,
      excludeIds,
      existingNames: blocked,
      rng,
    });
    blocked.add(player.name);
    excludeIds.add(player.id);
    prospects.push(player);
  }
  const scouted: GameState = {
    ...rolled.state,
    season: {
      ...season,
      usedYouthNames: mergeUsedYouthNames(season.usedYouthNames, prospects.map((p) => p.name)),
      clubBusiness: appendBusinessEvent(
        { ...spendAction(season.clubBusiness!), scoutProspects: prospects, scoutRegion: regionId },
        {
          kind: 'youth_scouted',
          round: season.currentRound,
          sender: '스카우트팀',
          title: `${region.label} 출장 보고`,
          body: prospects.map((p) => `${p.name}(${p.position} · OVR ${p.ovr})`).join(' · '),
          cashDeltaM: -region.tripCostM,
          tone: 'neutral',
        },
      ),
    },
  };
  return moveCash(scouted, -region.tripCostM, 'scoutingM');
}

function syncAcademy(state: GameState, academyYouth: Player[]): GameState {
  return {
    ...state,
    season: { ...state.season!, academyYouth },
    dynasty: state.dynasty
      ? {
          ...state.dynasty,
          academyYouth,
          ...(state.dynasty.offseason
            ? {
                offseason: {
                  ...state.dynasty.offseason,
                  youthCandidates: buildYouthAcademyCandidatesFromPool({
                    academyYouth,
                    squad: [...state.starters, ...state.bench],
                    managerTraitId: state.manager.traitId,
                  }),
                },
              }
            : {}),
        }
      : state.dynasty,
  };
}

function signProspect(state: GameState, playerId: string): GameState {
  const season = state.season!;
  const biz = season.clubBusiness!;
  const player = biz.scoutProspects.find((p) => p.id === playerId);
  const academy = season.academyYouth ?? [];
  if (!player || academy.length >= ACADEMY_MAX_SLOTS) return state;
  const feeM = computeProspectFeeM(player, biz.scoutRegion ?? 'home');
  if ((season.budgetState?.transferCashM ?? 0) < feeM) return state;
  const signed = withBusiness(
    syncAcademy(state, [...academy, player]),
    appendBusinessEvent(
      { ...biz, scoutProspects: [] },
      {
        kind: 'youth_signed',
        round: season.currentRound,
        sender: '스카우트팀',
        title: '유망주 계약',
        body: `${josa(player.name, '이/가')} 계약금 €${feeM}M에 아카데미로 들어왔습니다.`,
        cashDeltaM: -feeM,
        tone: 'positive',
        refs: { playerId: player.id, position: player.position },
      },
    ),
  );
  return moveCash(signed, -feeM, 'scoutingM');
}

function shopYouth(state: GameState, playerId: string): GameState {
  const biz = state.season!.clubBusiness!;
  const player = (state.season!.academyYouth ?? []).find((p) => p.id === playerId);
  if (!player || biz.actionsLeft <= 0) return state;
  const rolled = nextRng(state, `shop|${playerId}`);
  const season = rolled.state.season!;
  const { rng } = rolled;
  const clubs: { club: Club; leagueId: LeagueId }[] = [];
  // a buyer needs someone in his position to make room for
  const hasRoom = (roster: Player[] | undefined) =>
    (roster ?? []).filter((p) => p.position === player.position).length >= 2;
  for (const c of season.clubs) {
    if (!c.isUser && hasRoom(season.aiRosters?.[c.id])) clubs.push({ club: c, leagueId: season.leagueId });
  }
  for (const [lid, bg] of Object.entries(season.otherLeagues ?? {})) {
    for (const c of bg?.clubs ?? []) {
      if (hasRoom(bg?.aiRosters?.[c.id])) clubs.push({ club: c, leagueId: lid as LeagueId });
    }
  }
  const valueM = computeYouthSaleValueM(player);
  const count = 1 + Math.floor(rng() * 2.4);
  const offers: YouthSaleOffer[] = [];
  for (let i = 0; i < count && clubs.length > 0; i += 1) {
    const [{ club, leagueId }] = clubs.splice(Math.floor(rng() * clubs.length), 1);
    offers.push({
      id: `youth-offer-s${biz.seasonNumber}-${biz.rollCursor}-${club.id}`,
      playerId,
      buyerClubId: club.id,
      buyerClubName: club.name,
      buyerLeagueLabel: getLeagueById(leagueId).koreanName,
      priceM: Math.max(2, Math.round(valueM * (0.82 + rng() * 0.36))),
      stance: (['warm', 'firm', 'tough'] as NegotiationStance[])[Math.floor(rng() * 3)],
    });
  }
  offers.sort((a, b) => b.priceM - a.priceM);
  return withBusiness(
    rolled.state,
    appendBusinessEvent(
      { ...spendAction(season.clubBusiness!), youthOffers: offers },
      {
        kind: 'youth_offer',
        round: season.currentRound,
        sender: offers[0]?.buyerClubName ?? '이적 담당',
        title: `${player.name} 영입 제안`,
        body: offers.map((o) => `${o.buyerClubName} €${o.priceM}M`).join(' · '),
        cashDeltaM: 0,
        tone: 'neutral',
        refs: { playerId, clubId: offers[0]?.buyerClubId, position: player.position },
      },
    ),
  );
}

function sellYouth(state: GameState, offerId: string): GameState {
  const season = state.season!;
  const biz = season.clubBusiness!;
  const offer = biz.youthOffers.find((o) => o.id === offerId);
  const player = (season.academyYouth ?? []).find((p) => p.id === offer?.playerId);
  if (!offer || !player) return state;
  const talk = biz.talks[offer.id];
  if (talk?.closed === 'walked') return state;
  const priceM = talk?.priceM ?? offer.priceM;
  const academy = (season.academyYouth ?? []).filter((p) => p.id !== player.id);
  const left = syncAcademy(state, academy);
  const placed = placeUserDepartedPlayerAtAiClub(
    recordUserDeparture(left.season!, player.id),
    { ...player, isYouthAcademy: false, isHomegrownYouth: false },
    offer.buyerClubId,
  );
  const sold = withBusiness(
    { ...left, season: placed },
    appendBusinessEvent(
      { ...biz, youthOffers: [] },
      {
        kind: 'youth_sold',
        round: season.currentRound,
        sender: offer.buyerClubName,
        title: '유스 매각 완료',
        body: `${josa(player.name, '이/가')} €${priceM}M에 ${josa(offer.buyerClubName, '으로/로')} 떠났습니다.`,
        cashDeltaM: priceM,
        tone: 'positive',
        refs: { playerId: player.id, clubId: offer.buyerClubId, position: player.position },
      },
    ),
  );
  return moveCash(sold, priceM, 'youthSaleM');
}

/** Copies the agreed price back onto the renewal or bid the offseason screens already use. */
function applyTalkToOffseason(state: GameState, talk: ClubSaleTalk): GameState {
  const off = state.dynasty?.offseason;
  if (!off) return state;
  if (talk.kind === 'renewal') {
    const patch = <T extends { player: Player; renewalCostM: number }>(c: T): T =>
      c.player.id === talk.playerId ? { ...c, renewalCostM: talk.priceM } : c;
    return {
      ...state,
      dynasty: {
        ...state.dynasty!,
        offseason: {
          ...off,
          expiringContracts: (off.expiringContracts ?? []).map(patch),
          classicContracts: off.classicContracts.map(patch),
        },
      },
    };
  }
  if (!off.bigClubBids.some((b) => b.id === talk.id)) return state;
  return {
    ...state,
    dynasty: {
      ...state.dynasty!,
      offseason: {
        ...off,
        bigClubBids: off.bigClubBids.map((b) =>
          b.id === talk.id
            ? { ...b, offerCashM: talk.priceM, ...(talk.closed === 'walked' ? { status: 'rejected' as const } : {}) }
            : b,
        ),
      },
    },
  };
}

function runTalk(state: GameState, action: Extract<ClubBusinessAction, { kind: 'talk_open' | 'talk_ask' | 'talk_counter' }>): GameState {
  const season = state.season!;
  const biz = season.clubBusiness!;
  const seedKey = `${season.runId}`;
  if (action.kind === 'talk_open') {
    if (biz.talks[action.id] || action.basePriceM <= 0) return state;
    const stance =
      action.talk === 'renewal'
        ? resolveAgentStance(action.reasonType, `${seedKey}|${action.playerId}`)
        : action.talk === 'youth_sale'
          ? (biz.youthOffers.find((o) => o.id === action.id)?.stance ?? 'firm')
          : resolveBuyerStance({ demandTag: action.demandTag, seedKey: `${seedKey}|${action.id}` });
    const talk = createSaleTalk({
      id: action.id,
      kind: action.talk,
      playerId: action.playerId,
      stance,
      basePriceM: Math.round(action.basePriceM),
    });
    return withBusiness(state, { ...biz, talks: { ...biz.talks, [action.id]: talk } });
  }
  const talk = biz.talks[action.id];
  if (!talk) return state;
  const nextTalk =
    action.kind === 'talk_ask' ? askTalkPrice(talk, action.totalPct, seedKey) : acceptTalkCounter(talk);
  if (nextTalk === talk) return state;
  const base = { ...biz, talks: { ...biz.talks, [talk.id]: nextTalk } };
  const player = [...state.starters, ...state.bench, ...(season.academyYouth ?? [])].find(
    (p) => p?.id === talk.playerId,
  );
  const sender = talk.kind === 'renewal' ? `${player?.name ?? '선수'} 에이전트` : '구매 구단';
  const logged =
    nextTalk.closed || (nextTalk.counterPct !== null && nextTalk.counterPct !== talk.counterPct)
      ? appendBusinessEvent(base, {
          kind: nextTalk.closed ? 'talks_collapsed' : talk.kind === 'renewal' ? 'agent_counter' : 'buyer_counter',
          round: season.currentRound,
          sender,
          title: nextTalk.closed ? '협상 결렬' : '역제안',
          body: nextTalk.lastReply ?? '',
          cashDeltaM: 0,
          tone: nextTalk.closed ? 'negative' : 'neutral',
          refs: { playerId: talk.playerId, position: player?.position },
        })
      : base;
  return applyTalkToOffseason(withBusiness(state, logged), nextTalk);
}

/** The manager's own errand answers on the desk in front of him, so its message arrives read. A paid debt is news. */
export function clubBusinessReducer(state: GameState, action: ClubBusinessAction): GameState {
  const next = runBusinessAction(state, action);
  const before = state.season?.clubBusiness;
  const after = next.season?.clubBusiness;
  if (!before || !after || after.events === before.events) return next;
  const known = new Set(before.events.map((e) => e.id));
  const seenNow = after.events.filter((e) => e.unread && !known.has(e.id) && e.kind !== 'debt_repaid').map((e) => e.id);
  return seenNow.length > 0 ? withBusiness(next, markBusinessEventsRead(after, seenNow)) : next;
}

function runBusinessAction(state: GameState, action: ClubBusinessAction): GameState {
  if (!isClubBusinessActive(state)) return state;
  const biz = state.season!.clubBusiness!;
  switch (action.kind) {
    case 'talk_open':
    case 'talk_ask':
    case 'talk_counter':
      return runTalk(state, action);
    case 'mark_read': {
      const read = markBusinessEventsRead(biz, action.ids);
      return read === biz ? state : withBusiness(state, read);
    }
    case 'dismiss_prospects':
      return withBusiness(state, { ...biz, scoutProspects: [] });
    case 'decline_youth_offers':
      return withBusiness(state, { ...biz, youthOffers: [] });
    default:
      break;
  }
  if (!canRunClubErrands(state)) return state;
  switch (action.kind) {
    case 'sponsor_meeting':
      return runSponsorMeeting(state);
    case 'sponsor_push':
      return updateOffer(state, action.offerId, `push|${action.lever}`, ({ rng, leagueSize, reputation }) => (offer) =>
        pushSponsorLever({ offer, lever: action.lever, reputation, leagueSize, rng }),
      );
    case 'sponsor_counter':
      return updateOffer(state, action.offerId, 'counter', ({ leagueSize }) => (offer) =>
        answerSponsorCounter(offer, action.accept, leagueSize),
      );
    case 'sponsor_sign':
      return signSponsor(state, action.offerId);
    case 'friendly':
      return runFriendly(state, action.lineup);
    case 'scout':
      return runScouting(state, action.region);
    case 'sign_prospect':
      return signProspect(state, action.playerId);
    case 'shop_youth':
      return shopYouth(state, action.playerId);
    case 'sell_youth':
      return sellYouth(state, action.offerId);
  }
}

/** Fresh desk for a new season; reputation and unpaid debt follow the club. */
export function createSeasonBusinessState(
  state: Pick<GameState, 'clubTier' | 'storyMode'>,
  seasonNumber: number,
  carry?: { reputation?: number; debtM?: number; events?: readonly ClubBusinessEvent[] },
): ClubBusinessState | undefined {
  if (!isClubTier(state.clubTier) || state.storyMode) return undefined;
  return createClubBusinessState({ tier: state.clubTier, seasonNumber, ...carry });
}
