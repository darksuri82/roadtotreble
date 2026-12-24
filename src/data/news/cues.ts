import type { StoryContext, StoryCue, StoryExPlayer } from '../../types/storyContext';

/**
 * v13.1.0 the one place that says when a match may be written about in a certain way. An entry of the news banks
 * names its cue and gets this test for free; whatever else it claims goes into its own `fits`.
 */
const exScorer = (c: StoryContext): StoryExPlayer | undefined => c.exPlayers.find((e) => (e.match?.goals ?? 0) > 0);
const exProvider = (c: StoryContext): StoryExPlayer | undefined =>
  c.exPlayers.find((e) => (e.match?.assists ?? 0) > 0 || e.match?.isMom === true);

/** Not one league defeat this season: whatever run of wins lies in it, every fifth round and the last one speak of it */
export const isSpotlessRound = (c: StoryContext): boolean =>
  c.comp === 'league' && c.round >= 15 && c.unbeatenRun === c.round && (c.round % 5 === 0 || c.left === 0);

/** Champions League table: 24th place, the last one that leads on, can still be caught (or is ours) */
export const isPlayoffInReach = (c: StoryContext): boolean => c.playoffGap === undefined || -c.playoffGap <= c.left * 3;

export const CUE_TESTS: Readonly<Record<StoryCue, (c: StoryContext) => boolean>> = {
  any: () => true,
  win: (c) => c.result === 'W',
  narrow: (c) => c.us - c.them === 1,
  two_up: (c) => c.us - c.them === 2,
  rout: (c) => c.us - c.them >= 3,
  clean: (c) => c.result === 'W' && c.them === 0,
  draw: (c) => c.result === 'D',
  goalless: (c) => c.us === 0 && c.them === 0,
  score_draw: (c) => c.result === 'D' && c.us >= 1,
  goal_fest: (c) => c.result === 'D' && c.us >= 2,
  loss: (c) => c.result === 'L',
  close_loss: (c) => c.them - c.us === 1,
  heavy_loss: (c) => c.them - c.us >= 3,
  late: (c) => c.late !== undefined,
  late_loss: (c) => c.lateLoss !== undefined,
  late_level: (c) => c.lateLevel !== undefined,
  late_levelled: (c) => c.lateLevelled !== undefined,
  comeback: (c) => c.result === 'W' && c.trailedBy >= 1,
  thrown: (c) => c.result === 'L' && c.ledBy >= 1,
  hat: (c) => c.hat !== undefined,
  brace: (c) => c.brace !== undefined && c.hat === undefined && c.result === 'W',
  quick: (c) => c.quick !== undefined && c.result === 'W',
  red_us: (c) => c.redUs.length > 0,
  red_them: (c) => c.redThem.length > 0 && c.redUs.length === 0,
  keeper: (c) => c.keeper !== undefined && c.result !== 'L',
  first_goal: (c) => c.firstGoal !== undefined && c.result !== 'L',
  debut: (c) => c.debut !== undefined,
  upset_for: (c) => c.upset === 'for',
  upset_against: (c) => c.upset === 'against',
  win_run: (c) => c.winRun >= 3,
  unbeaten: (c) => (c.unbeatenRun >= 5 && c.winRun < 5) || isSpotlessRound(c),
  loss_run: (c) => c.lossRun >= 3,
  winless: (c) => c.winlessRun >= 4 && c.lossRun < 3,
  duel: (c) => c.duel !== undefined,
  europe: (c) => c.comp === 'ucl' && c.ko === undefined,
  ko_first: (c) => c.ko !== undefined && c.ko.leg === 1,
  ko_through: (c) => c.ko?.state === 'adv',
  ko_out: (c) => c.ko?.state === 'out',
  cup_tie: (c) => c.comp === 'cup',
  run_end: (c) => {
    const { wins = 0, unbeaten = 0, losses = 0, winless = 0 } = c.ended ?? {};
    if (c.result === 'W') return winless >= 5 || losses >= 4;
    return c.result === 'D' ? losses >= 4 : unbeaten >= 8 || wins >= 5;
  },
  press_word: (c) => c.pressWord !== undefined,
  pledge: (c) => c.pledge === 'bold' && c.rivalry !== undefined,
  heated: (c) => c.rivalry?.stage === 1,
  rival: (c) => (c.rivalry?.stage ?? 0) >= 2,
  ex_goal: (c) => exScorer(c) !== undefined,
  ex_assist: (c) => exProvider(c) !== undefined && exScorer(c) === undefined,
  ex_wall: (c) => c.exPlayers.length > 0 && c.result === 'W' && c.them === 0,
  ex_quiet: (c) => c.exPlayers.length > 0 && exScorer(c) === undefined && exProvider(c) === undefined,
};

/** The old pupil an `ex_*` entry is about; the cue makes sure there is one */
export function exOf(c: StoryContext): StoryExPlayer {
  return exScorer(c) ?? exProvider(c) ?? c.exPlayers[0];
}

/** Hidden behind its cue and its own guard, an entry is offered only when all of it is true */
export function fitsMatch(entry: { on: StoryCue; fits?: (c: StoryContext) => boolean }, c: StoryContext): boolean {
  return CUE_TESTS[entry.on](c) && (!entry.fits || entry.fits(c));
}

/** '2 - 1' → '2-1' for a sentence; a score keeps its spaces only in a scoreboard */
export const tight = (score: string): string => score.replace(/ /g, '');

/** '12분' · '45분'; the minute of a goal as papers write it */
export const at = (minute: number): string => `${minute}분`;
