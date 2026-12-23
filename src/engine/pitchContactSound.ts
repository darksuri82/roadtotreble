/**
 * v13.0 what a moment on the pitch sounds like: the feed says "a shot", this looks at the body that struck it
 * and at the ball and says which one - wrapped round the outside, met on the volley, poked with the toe - and
 * hears the contacts no scoreline ever reports: a slide tearing the grass, two shoulders, a keeper landing.
 *
 * Render-only: it reads the match after the step and writes only its own notes and the feed event's `tone`.
 * No random numbers; two runs of a match give the same cues in the same steps.
 */
import { PITCH_LENGTH_M, PITCH_WIDTH_M } from './pitchBallRoll';
import type { PitchFeedEvent } from './pitchMatchEventFeed';
import type { PitchSfxId } from './pitchMatchSfxSynth';
import type { PitchSimState, PitchSpriteAction, PlayerAgentState } from './pitchSimTypes';

export interface PitchContactCue {
  readonly id: PitchSfxId;
  readonly pan: number;
  readonly gain: number;
}

type ToneTable = Readonly<Partial<Record<PitchSpriteAction, PitchSfxId>>>;

/** The bodies that strike a ball, by what the boot (or not the boot) does to it. */
const STRIKE_TONE: ToneTable = {
  // wrapped round it, inside or outside of the boot
  shot_finesse_curl: 'kick_curl',
  shot_trivela_outside: 'kick_curl',
  shot_outfront_power: 'kick_curl',
  shot_far_post_low_inside: 'kick_curl',
  pass_trivela: 'kick_curl',
  outside_boot_through: 'kick_curl',
  pass_outfront_slide_through: 'kick_curl',
  pass_early_curl_cross: 'kick_curl',
  pass_whipped_inswing: 'kick_curl',
  corner_inswing_runup: 'kick_curl',
  fk_curl_strike_runup: 'kick_curl',
  shot_rabona_strike: 'kick_curl',
  pass_rabona: 'kick_curl',
  // met in the air
  volley_kick: 'kick_volley',
  shot_scissors_volley: 'kick_volley',
  shot_bicycle_kick: 'kick_volley',
  shot_half_volley: 'kick_volley',
  shot_side_volley: 'kick_volley',
  shot_diving_volley: 'kick_volley',
  shot_half_volley_cannon: 'kick_volley',
  shot_overhead_fall_back: 'kick_volley',
  pass_half_volley_long: 'kick_volley',
  clearance_hoof_volley: 'kick_volley',
  def_overhead_hook_clear: 'kick_volley',
  gk_drop_kick_half_volley: 'kick_volley',
  gk_side_volley_drop: 'kick_volley',
  gk_punt_kick: 'kick_volley',
  // a toe on it
  shot_toe_poke: 'kick_toe',
  shot_scramble_stab: 'kick_toe',
  shot_stretch_slide_finish: 'kick_toe',
  diving_tap_in: 'kick_toe',
  shot_empty_net_tap: 'kick_toe',
  pass_sliding_save: 'kick_toe',
  pass_slide_cross_byline: 'kick_toe',
  // under it
  chip_dink: 'kick_chip',
  shot_chip_scoop: 'kick_chip',
  pk_panenka_dink: 'kick_chip',
  pass_scoop_dink_over: 'kick_chip',
  pass_box_lob_float: 'kick_chip',
  scoop_chip_through: 'kick_chip',
  escape_chip_over_tackle: 'kick_chip',
  // the heel
  backheel_pass: 'kick_heel',
  pass_heel_flick_onetouch: 'kick_heel',
  shot_heel_flick_goal: 'kick_heel',
  // no boot at all
  shot_bundle_chest_in: 'trap_chest',
  chest_layoff_drop: 'trap_chest',
  header_jump: 'header',
  knockdown_header: 'header',
  near_post_flick_header: 'header',
  shot_glancing_header: 'header',
  shot_header_downward: 'header',
  shot_header_power_neck: 'header_power',
  shot_diving_header: 'header_power',
  shot_diving_header_low: 'header_power',
  clearance_header_power: 'header_power',
  def_high_jump_cross_cut: 'header_power',
  // out of his hands
  throw_in: 'keeper_touch',
  long_throw_in: 'keeper_touch',
  throw_in_quick_release: 'keeper_touch',
  throw_in_runup_hurl: 'keeper_touch',
  gk_throw_roll: 'keeper_touch',
  gk_overarm_throw: 'keeper_touch',
  gk_bowl_roll_long: 'keeper_touch',
};

const TRAP_TONE: ToneTable = {
  chest_trap: 'trap_chest',
  trap_thigh: 'trap_chest',
  trap_chest_drop_forward: 'trap_chest',
  trap_thigh_pop_turn: 'trap_chest',
  trap_shin_cushion_dead: 'trap_chest',
  trap_drop_shoulder_receive: 'trap_chest',
  trap_header_cushion: 'header',
  trap_sole_kill: 'trap_sole',
  trap_sole_drag_inside: 'trap_sole',
  trap_wedge_bounce: 'trap_sole',
  trap_sliding_toe_rescue: 'kick_toe',
};

const GLOVE_TONE: ToneTable = {
  gk_tip_over_bar: 'gk_fingertip',
  gk_fingertip_post: 'gk_fingertip',
  gk_top_corner_onehand: 'gk_fingertip',
  gk_punch_clear: 'gk_punch',
  gk_double_punch: 'gk_punch',
  gk_strong_parry: 'gk_punch',
  gk_low_collapse_save: 'gk_smother',
  gk_one_v_one_spread: 'gk_smother',
  gk_starfish_jump: 'gk_smother',
  gk_reflex_block: 'gk_smother',
  gk_spread_kneel_block: 'gk_smother',
  gk_near_post_body_block: 'gk_smother',
  gk_foot_save_kick: 'block',
};
/** The saves the whole ground gets up for. */
const BIG_SAVES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'gk_tip_over_bar',
  'gk_fingertip_post',
  'gk_top_corner_onehand',
  'gk_low_corner_full_stretch',
  'gk_double_save_scramble',
  'gk_reflex_block',
  'gk_spread_kneel_block',
  'gk_dive_catch',
]);

const POKES: ReadonlySet<PitchSpriteAction> = new Set<PitchSpriteAction>([
  'standing_poke_tackle',
  'standing_block_tackle',
  'def_poke_lunge_step',
  'jockey_defend',
]);

/** Up here it is the bar he hit, not a post (world height; the bar is at 0.38). */
const CROSSBAR_FROM_Z = 0.3;
/** The ripple power of a ball that snaps the net (0..1). */
const NET_SLAP_POWER = 0.78;

const bodyOf = (a: PlayerAgentState): PitchSpriteAction => a.motionVariant ?? a.spriteAction;

function lastToucher(sim: PitchSimState): PlayerAgentState | undefined {
  const b = sim.ball;
  return (b.lastTouchTeamIsHome ? sim.homeAgents : sim.awayAgents)[b.lastTouchIdx];
}

/** His body's own sound: the dressing he is drawn in, else the engine pose under it. */
function toneOf(table: ToneTable, a: PlayerAgentState | undefined): PitchSfxId | undefined {
  if (!a) return undefined;
  return (a.motionVariant ? table[a.motionVariant] : undefined) ?? table[a.spriteAction];
}

/** Says what each event of this step sounded like (in place; the feed's own fields are left alone). */
export function toneFeedEvents(events: readonly PitchFeedEvent[], sim: PitchSimState): void {
  for (const e of events) {
    switch (e.kind) {
      case 'shot': {
        const tone = toneOf(STRIKE_TONE, lastToucher(sim));
        const style = sim.ball.shotStyle;
        if (e.header) e.tone = tone === 'header_power' || style === 'power_header' ? 'header_power' : undefined;
        else if (tone && tone !== 'header' && tone !== 'header_power') e.tone = tone;
        else if (style === 'first_time_volley') e.tone = 'kick_volley';
        break;
      }
      case 'pass': {
        const tone = toneOf(STRIKE_TONE, lastToucher(sim));
        if (!tone) break;
        e.tone = tone;
        // a pass is struck softer than a shot; a throw is hardly heard
        e.toneGain = tone === 'keeper_touch' ? 0.55 : tone === 'kick_volley' ? 0.8 : 0.78;
        break;
      }
      case 'touch':
        if (!e.keeper) e.tone = toneOf(TRAP_TONE, lastToucher(sim));
        break;
      case 'steal': {
        const a = lastToucher(sim);
        if (a && (POKES.has(bodyOf(a)) || POKES.has(a.spriteAction))) e.tone = 'poke_win';
        break;
      }
      case 'save': {
        const gk = (e.shooterIsHome ? sim.awayAgents : sim.homeAgents)[0];
        if (!gk) break;
        if (!e.caught) e.tone = toneOf(GLOVE_TONE, gk);
        e.big = BIG_SAVES.has(bodyOf(gk)) || BIG_SAVES.has(gk.spriteAction);
        break;
      }
      case 'woodwork':
        e.tone = sim.ball.z >= CROSSBAR_FROM_Z ? 'crossbar_ring' : 'post_thud';
        break;
      case 'goal':
        if ((sim.goalRipple?.power ?? 0) >= NET_SLAP_POWER) e.tone = 'net_slap';
        break;
      case 'whistle':
        if (e.call === 'offside') e.tone = 'whistle_offside';
        else if (e.call === 'penalty') e.tone = 'whistle_penalty';
        break;
      case 'card':
        e.tone = 'card_show';
        break;
      default:
        break;
    }
  }
}

interface BodyCue {
  readonly id: PitchSfxId;
  /** how long into the body it is heard (s) */
  readonly at: number;
  readonly gain?: number;
}

/** Bodies heard on their own: when one is put on, its contact follows a moment later. */
const BODY_CUES: Readonly<Partial<Record<PitchSpriteAction, BodyCue>>> = {
  slide_tackle: { id: 'slide_skid', at: 0.05 },
  recovery_hook_tackle: { id: 'slide_skid', at: 0.05, gain: 0.9 },
  shot_stretch_slide_finish: { id: 'slide_skid', at: 0.08, gain: 0.8 },
  pass_sliding_save: { id: 'slide_skid', at: 0.06, gain: 0.8 },
  foul_late_challenge: { id: 'slide_skid', at: 0.05 },
  stumble_skid: { id: 'slide_skid', at: 0.04, gain: 0.6 },
  celebrate_knee_slide: { id: 'slide_skid', at: 0.12, gain: 0.8 },
  duel_clash: { id: 'shoulder_bump', at: 0.05 },
  shoulder_bump_impact: { id: 'shoulder_bump', at: 0.03 },
  foul_shove: { id: 'shoulder_bump', at: 0.06, gain: 0.9 },
  foul_trip_fall: { id: 'turf_land', at: 0.36 },
  slip_sit_fall: { id: 'turf_land', at: 0.24, gain: 0.9 },
  slip_sprawl_fall: { id: 'turf_land', at: 0.28 },
  shot_bicycle_kick: { id: 'turf_land', at: 0.5 },
  gk_dive: { id: 'turf_land', at: 0.4 },
  gk_dive_catch: { id: 'turf_land', at: 0.42 },
  gk_low_collapse_save: { id: 'turf_land', at: 0.26, gain: 0.7 },
  block_lunge: { id: 'turf_land', at: 0.22, gain: 0.6 },
};
/** Dressings heard over any pose (a gesture made with the gloves, a hand on the turf). */
const DRESS_CUES: Readonly<Partial<Record<PitchSpriteAction, BodyCue>>> = {
  gk_clap_rally: { id: 'glove_clap', at: 0.2 },
  gk_bounce_on_toes: { id: 'glove_clap', at: 0.14, gain: 0.9 },
  gk_concede_turf_slap: { id: 'turf_land', at: 0.42, gain: 0.7 },
  story_late_winner_slide: { id: 'slide_skid', at: 0.14, gain: 0.85 },
  shot_overhead_fall_back: { id: 'turf_land', at: 0.5 },
  shot_diving_header_low: { id: 'turf_land', at: 0.46 },
};

/** Only what happens around the ball is heard (m); a keeper always is. */
const EARSHOT_M = 16;
const MAX_WAITING = 12;
const MEN = 22;

export interface ContactSoundMemory {
  readonly pose: PitchSpriteAction[];
  readonly timer: number[];
  readonly dress: (PitchSpriteAction | null)[];
  waiting: { at: number; cue: PitchContactCue }[];
  punches: number;
  primed: boolean;
}

export function createContactSoundMemory(): ContactSoundMemory {
  return {
    pose: Array.from({ length: MEN }, () => 'idle' as PitchSpriteAction),
    timer: Array.from({ length: MEN }, () => 0),
    dress: Array.from({ length: MEN }, () => null),
    waiting: [],
    punches: 0,
    primed: false,
  };
}

const panAt = (x: number): number => Math.max(-0.55, Math.min(0.55, (x - 0.5) * 1.1));

/** The contacts heard in this step (appended to `out`, which is cleared first). */
export function pollContactSounds(mem: ContactSoundMemory, sim: PitchSimState, out: PitchContactCue[]): PitchContactCue[] {
  out.length = 0;
  const now = sim.simTime;
  const ball = sim.ball;
  const hear = (a: PlayerAgentState, c: BodyCue) => {
    const far = Math.hypot((a.x - ball.x) * PITCH_LENGTH_M, (a.y - ball.y) * PITCH_WIDTH_M);
    if (a.slotIndex !== 0 && far > EARSHOT_M) return;
    if (mem.waiting.length >= MAX_WAITING) return;
    const near = a.slotIndex === 0 ? 1 : 1 - 0.5 * (far / EARSHOT_M);
    mem.waiting.push({ at: now + c.at, cue: { id: c.id, pan: panAt(a.x), gain: (c.gain ?? 1) * near } });
  };
  for (let k = 0; k < MEN; k += 1) {
    const a = k < 11 ? sim.homeAgents[k] : sim.awayAgents[k - 11];
    if (!a || a.sentOff) continue;
    const pose = a.spriteAction;
    const dress = a.motionVariant ?? null;
    if (mem.primed) {
      if (pose !== mem.pose[k] || a.spriteAnimTimer < mem.timer[k] - 0.1) {
        const c = BODY_CUES[pose];
        if (c) hear(a, c);
      }
      if (dress !== mem.dress[k] && dress) {
        const c = DRESS_CUES[dress];
        if (c) hear(a, c);
      }
    }
    mem.pose[k] = pose;
    mem.timer[k] = a.spriteAnimTimer;
    mem.dress[k] = dress;
  }
  const punches = sim.stats.gkPunches ?? 0;
  if (mem.primed && punches > mem.punches) out.push({ id: 'gk_punch', pan: panAt(ball.x), gain: 1 });
  mem.punches = punches;
  mem.primed = true;
  if (mem.waiting.length > 0) {
    let kept = 0;
    for (const w of mem.waiting) {
      if (w.at <= now) out.push(w.cue);
      else mem.waiting[kept++] = w;
    }
    mem.waiting.length = kept;
  }
  return out;
}
