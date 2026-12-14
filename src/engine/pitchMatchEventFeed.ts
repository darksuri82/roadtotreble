/**
 * v12.57 the broadcast's event feed: what just happened on the pitch, read from the match state once
 * per rendered frame (a pass leaving a foot, the first touch, a strike, the net, a save, the woodwork,
 * the referee's whistle, a man beaten). Sound and the screen's impact effects both listen to it.
 *
 * It only compares the state with the last frame it saw - no RNG, nothing written to the match - so
 * the `1x / 2x / 4x` simulation is untouched. At 4x several steps run per frame; the feed still sees
 * every counter that moved (goals, saves, woodwork, beats) and the latest flight.
 */
import type { BallFlightType, PitchSimState, PitchSkillMoveId } from './pitchSimTypes';

export type PitchFeedWhistle = 'kickoff' | 'foul' | 'half' | 'final';

export type PitchFeedEvent =
  | { kind: 'pass'; flight: BallFlightType; x: number; y: number; speed: number; zip: boolean }
  | { kind: 'touch'; x: number; y: number; keeper: boolean; speed: number }
  | { kind: 'steal'; x: number; y: number }
  | { kind: 'shot'; x: number; y: number; power: boolean; header: boolean; isHome: boolean }
  | { kind: 'goal'; x: number; y: number; isHome: boolean }
  | { kind: 'save'; x: number; y: number; caught: boolean }
  | { kind: 'woodwork'; x: number; y: number }
  | { kind: 'block'; x: number; y: number }
  | { kind: 'whistle'; call: PitchFeedWhistle }
  | { kind: 'card'; red: boolean }
  | { kind: 'take_on'; x: number; y: number; isHome: boolean; chain: number; actorIdx: number }
  | { kind: 'bounce'; x: number; y: number }
  | { kind: 'big_chance'; x: number; y: number; isHome: boolean };

export type PitchFeedEventKind = PitchFeedEvent['kind'];

export interface PitchMatchEventFeed {
  primed: boolean;
  goals: number;
  saves: number;
  woodwork: number;
  blocks: number;
  beats: number;
  skillWins: number;
  ownerSig: string;
  ownerTeam: boolean | null;
  flight: BallFlightType;
  originX: number;
  originY: number;
  ballZ: number;
  whistle: boolean;
  kickoff: boolean;
  finalWhistle: boolean;
  cardFlashSig: string;
  momentStart: number;
  revealKey: string;
}

const PASS_FLIGHTS: readonly BallFlightType[] = ['ground_pass', 'through_ball', 'long_switch', 'cross'];
const POWER_SHOT_STYLES = new Set(['power_drive', 'knuckleball', 'first_time_volley', 'power_header']);

export function createPitchMatchEventFeed(): PitchMatchEventFeed {
  return {
    primed: false,
    goals: 0,
    saves: 0,
    woodwork: 0,
    blocks: 0,
    beats: 0,
    skillWins: 0,
    ownerSig: '',
    ownerTeam: null,
    flight: 'carry',
    originX: 0,
    originY: 0,
    ballZ: 0,
    whistle: false,
    kickoff: false,
    finalWhistle: false,
    cardFlashSig: '',
    momentStart: -1,
    revealKey: '',
  };
}

function sumSkillWins(sim: PitchSimState): number {
  const m = sim.stats.skillMoveSuccessById as Record<PitchSkillMoveId, number> | undefined;
  if (!m) return 0;
  let n = 0;
  for (const k in m) n += m[k as PitchSkillMoveId] ?? 0;
  return n;
}

function readCounters(sim: PitchSimState) {
  const st = sim.stats;
  return {
    goals: sim.homeGoalsLive + sim.awayGoalsLive,
    saves: sim.liveMetrics.homeSaves + sim.liveMetrics.awaySaves + (st.gkContactSaves ?? 0),
    woodwork: (st.woodworkRebounds ?? 0) + (st.openPlayShotWoodwork ?? 0),
    blocks: st.openPlayShotBlocks ?? 0,
    beats: st.dribbleChainBeats ?? 0,
    skillWins: sumSkillWins(sim),
  };
}

/** Syncs the feed to the state without reporting anything (a new half, a restored match). */
export function primePitchMatchEventFeed(feed: PitchMatchEventFeed, sim: PitchSimState): void {
  const c = readCounters(sim);
  feed.goals = c.goals;
  feed.saves = c.saves;
  feed.woodwork = c.woodwork;
  feed.blocks = c.blocks;
  feed.beats = c.beats;
  feed.skillWins = c.skillWins;
  const b = sim.ball;
  feed.ownerSig = b.ownerIdx !== null ? `${b.ownerTeamIsHome ? 'h' : 'a'}${b.ownerIdx}` : '';
  feed.ownerTeam = b.ownerTeamIsHome;
  feed.flight = b.flightType;
  feed.originX = b.originX;
  feed.originY = b.originY;
  feed.ballZ = b.z;
  feed.whistle = sim.whistlePauseTimer > 0;
  feed.kickoff = sim.kickoffPending !== null;
  feed.finalWhistle = sim.addedTime?.finalWhistle ?? false;
  feed.cardFlashSig = sim.cardFlash ? `${sim.cardFlash.isHome ? 'h' : 'a'}${sim.cardFlash.idx}${sim.cardFlash.color}` : '';
  feed.momentStart = sim.liveMoment?.startedAt ?? -1;
  feed.revealKey = sim.director?.stage === 'reveal' ? `${sim.director.key}:${sim.director.outcome}` : '';
  feed.primed = true;
}

/** What happened since the last call (appended to `out`, which is cleared first). */
export function pollPitchMatchEventFeed(feed: PitchMatchEventFeed, sim: PitchSimState, out: PitchFeedEvent[]): PitchFeedEvent[] {
  out.length = 0;
  if (!feed.primed) {
    primePitchMatchEventFeed(feed, sim);
    return out;
  }
  const b = sim.ball;
  const c = readCounters(sim);

  // the referee: kick-off, a stoppage, the end of a half / the match
  const kickoff = sim.kickoffPending !== null;
  if (kickoff && !feed.kickoff) out.push({ kind: 'whistle', call: 'kickoff' });
  feed.kickoff = kickoff;
  const fin = sim.addedTime?.finalWhistle ?? false;
  if (fin && !feed.finalWhistle) out.push({ kind: 'whistle', call: sim.half === 1 ? 'half' : 'final' });
  feed.finalWhistle = fin;
  const whistle = sim.whistlePauseTimer > 0;
  if (whistle && !feed.whistle && c.goals === feed.goals) out.push({ kind: 'whistle', call: 'foul' });
  feed.whistle = whistle;
  const cardSig = sim.cardFlash ? `${sim.cardFlash.isHome ? 'h' : 'a'}${sim.cardFlash.idx}${sim.cardFlash.color}` : '';
  if (cardSig && cardSig !== feed.cardFlashSig) out.push({ kind: 'card', red: sim.cardFlash?.color === 'red' });
  feed.cardFlashSig = cardSig;

  // a strike / a pass leaving the foot (a new flight: the flight changed or started from a new spot)
  const newFlight = b.ownerIdx === null && (b.flightType !== feed.flight || b.originX !== feed.originX || b.originY !== feed.originY);
  if (newFlight) {
    if (b.flightType === 'shot') {
      out.push({
        kind: 'shot',
        x: b.originX,
        y: b.originY,
        power: b.shotStyle !== null && POWER_SHOT_STYLES.has(b.shotStyle),
        header: b.shotStyle === 'power_header' || b.originZ > 0.35,
        isHome: b.lastTouchTeamIsHome,
      });
    } else if (PASS_FLIGHTS.includes(b.flightType)) {
      out.push({ kind: 'pass', flight: b.flightType, x: b.originX, y: b.originY, speed: Math.hypot(b.vx, b.vy), zip: b.zipPass === true });
    }
  }
  feed.flight = b.flightType;
  feed.originX = b.originX;
  feed.originY = b.originY;

  // the man on the ball changed: a first touch, or the other side took it off him
  const ownerSig = b.ownerIdx !== null ? `${b.ownerTeamIsHome ? 'h' : 'a'}${b.ownerIdx}` : '';
  if (ownerSig && ownerSig !== feed.ownerSig) {
    if (feed.ownerSig && feed.ownerTeam !== null && feed.ownerTeam !== b.ownerTeamIsHome) out.push({ kind: 'steal', x: b.x, y: b.y });
    else out.push({ kind: 'touch', x: b.x, y: b.y, keeper: b.ownerIdx === 0, speed: Math.hypot(b.vx, b.vy) });
  }
  feed.ownerSig = ownerSig;
  feed.ownerTeam = b.ownerTeamIsHome;

  // outcomes (counters, so a 4x frame with several steps still reports them)
  if (c.goals > feed.goals) {
    const homeScored = sim.goalRipple ? sim.goalRipple.side === 'right' : b.x > 0.5;
    out.push({ kind: 'goal', x: b.x, y: b.y, isHome: homeScored });
  }
  if (c.saves > feed.saves) {
    const keeper = (b.x > 0.5 ? sim.awayAgents : sim.homeAgents)[0];
    out.push({ kind: 'save', x: b.x, y: b.y, caught: keeper?.gkBallInHands === true });
  }
  if (c.woodwork > feed.woodwork) out.push({ kind: 'woodwork', x: b.x, y: b.y });
  if (c.blocks > feed.blocks) out.push({ kind: 'block', x: b.x, y: b.y });
  if (c.beats > feed.beats || c.skillWins > feed.skillWins) {
    const ch = sim.dribbleChain;
    out.push({
      kind: 'take_on',
      x: b.x,
      y: b.y,
      isHome: ch ? ch.isHome : (b.ownerTeamIsHome ?? true),
      chain: ch ? ch.count : 1,
      actorIdx: ch ? ch.carrierIdx : (b.ownerIdx ?? -1),
    });
  }
  feed.goals = c.goals;
  feed.saves = c.saves;
  feed.woodwork = c.woodwork;
  feed.blocks = c.blocks;
  feed.beats = c.beats;
  feed.skillWins = c.skillWins;

  // scripted highlights (multi-league) end in a reveal; a goal there is also counted above
  const revealKey = sim.director?.stage === 'reveal' ? `${sim.director.key}:${sim.director.outcome}` : '';
  if (revealKey && revealKey !== feed.revealKey && c.goals === feed.goals) {
    const o = sim.director?.outcome;
    if (o === 'save' && !out.some((e) => e.kind === 'save')) out.push({ kind: 'save', x: b.x, y: b.y, caught: false });
    else if (o === 'woodwork' && !out.some((e) => e.kind === 'woodwork')) out.push({ kind: 'woodwork', x: b.x, y: b.y });
  }
  feed.revealKey = revealKey;

  // a big chance opening up (the crowd rises with it)
  const m = sim.liveMoment;
  const momentStart = m ? m.startedAt : -1;
  if (m && momentStart !== feed.momentStart) out.push({ kind: 'big_chance', x: b.x, y: b.y, isHome: m.isHome });
  feed.momentStart = momentStart;

  // the ball coming down on the grass
  if (feed.ballZ > 0.06 && b.z <= 0.015) out.push({ kind: 'bounce', x: b.x, y: b.y });
  feed.ballZ = b.z;
  return out;
}
