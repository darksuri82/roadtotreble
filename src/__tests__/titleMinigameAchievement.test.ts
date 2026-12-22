import { describe, expect, it } from 'vitest';
import {
  ALL_ACHIEVEMENTS,
  EASTER_EGG_ACHIEVEMENTS,
  HIDDEN_ACHIEVEMENTS,
  HIDDEN_ACHIEVEMENTS_BY_ID,
  MINIGAME_100_GOALS_ACHIEVEMENT_ID,
  MINIGAME_100_GOALS_TARGET,
} from '../data/achievements';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import {
  getAchievementProgress,
  loadLegacyState,
} from '../engine/legacyEngine';
import {
  createInitialMinigameWorld,
  GOAL_CELEBRATION_DURATION,
  KICK_HITSTOP_SECONDS,
  pickRivalProfile,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_RIGHT,
  resetMinigameScore,
  stepMinigameWorld,
} from '../engine/titleMinigameEngine';
import {
  buildHofOpponentPool,
  pickRandomHofOpponent,
} from '../engine/titleMinigameOpponents';
import {
  loadMinigameTotalGoals,
  recordMinigameGoalAndCheckAchievement,
  saveMinigameTotalGoals,
  TITLE_MINIGAME_GOALS_STORAGE_KEY,
} from '../engine/titleMinigameStorage';
import titleMinigameCanvasSrc from '../components/setup/TitleMinigameCanvas.tsx?raw';
import titleScreenSrc from '../components/setup/TitleScreen.tsx?raw';

function withMockLocalStorage(fn: (store: Map<string, string>) => void) {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, String(val));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  const prevWindow = (globalThis as { window?: unknown }).window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: mockStorage },
  });
  try {
    fn(store);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  }
}

describe('Title Banner 1v1 Minigame & 100-Goal Easter Egg Achievement', () => {
  it('1) persists cumulative minigame goals in localStorage and preserves them across scoreboard resets', () => {
    withMockLocalStorage((store) => {
      expect(loadMinigameTotalGoals()).toBe(0);

      const r1 = recordMinigameGoalAndCheckAchievement({
        clubName: 'FC 트레블',
      });
      expect(r1.totalGoals).toBe(1);
      expect(r1.newlyUnlockedIds).toEqual([]);
      expect(store.get(TITLE_MINIGAME_GOALS_STORAGE_KEY)).toBe('1');

      const r2 = recordMinigameGoalAndCheckAchievement({
        clubName: 'FC 트레블',
        increment: 4,
      });
      expect(r2.totalGoals).toBe(5);
      expect(loadMinigameTotalGoals()).toBe(5);

      // Resetting match scoreboard to 0:0 must NEVER reset persistent total goals
      const world = createInitialMinigameWorld(5, 2);
      expect(world.playerScore).toBe(5);
      expect(world.rivalScore).toBe(2);
      resetMinigameScore(world);
      expect(world.playerScore).toBe(0);
      expect(world.rivalScore).toBe(0);
      expect(loadMinigameTotalGoals()).toBe(5);
    });
  });

  it('2) unlocks the Easter Egg achievement exactly on 99 -> 100 cumulative goals without colliding with the 24 season achievements', () => {
    // Existing 24 hidden season achievements remain completely untouched
    expect(HIDDEN_ACHIEVEMENTS).toHaveLength(24);
    expect(EASTER_EGG_ACHIEVEMENTS).toHaveLength(1);
    expect(ALL_ACHIEVEMENTS).toHaveLength(25);
    expect(new Set(ALL_ACHIEVEMENTS.map((a) => a.id)).size).toBe(25);

    const def = HIDDEN_ACHIEVEMENTS_BY_ID[MINIGAME_100_GOALS_ACHIEVEMENT_ID];
    expect(def).toBeDefined();
    expect(def.isEasterEgg).toBe(true);
    expect(def.progressTarget).toBe(MINIGAME_100_GOALS_TARGET);
    expect(def.title).toBe('터치라인의 전설');

    withMockLocalStorage(() => {
      saveMinigameTotalGoals(98);
      const at99 = recordMinigameGoalAndCheckAchievement({
        clubName: '서울 유나이티드',
      });
      expect(at99.totalGoals).toBe(99);
      expect(at99.newlyUnlockedIds).toEqual([]);
      expect(
        loadLegacyState().unlockedAchievements[MINIGAME_100_GOALS_ACHIEVEMENT_ID],
      ).toBeUndefined();

      // 99 -> 100 unlocks the Easter Egg achievement!
      const at100 = recordMinigameGoalAndCheckAchievement({
        clubName: '서울 유나이티드',
      });
      expect(at100.totalGoals).toBe(100);
      expect(at100.newlyUnlockedIds).toEqual([MINIGAME_100_GOALS_ACHIEVEMENT_ID]);
      expect(at100.legacyState).not.toBeNull();

      const reloaded = loadLegacyState();
      const record =
        reloaded.unlockedAchievements[MINIGAME_100_GOALS_ACHIEVEMENT_ID];
      expect(record).toBeDefined();
      expect(record.clubName).toBe('서울 유나이티드');
      expect(record.leagueName).toBe('이스터에그');

      const prog = getAchievementProgress(reloaded);
      expect(prog.total).toBe(25);
      expect(prog.unlocked).toBe(1);

      // 101st goal increments counter cleanly without re-emitting unlock toast
      const at101 = recordMinigameGoalAndCheckAchievement({
        clubName: '서울 유나이티드',
      });
      expect(at101.totalGoals).toBe(101);
      expect(at101.newlyUnlockedIds).toEqual([]);
    });
  });

  it('3) simulates smooth inertial movement, kick hitstop + 2.5D ball lift, goal net ripple, and kickoff reset', () => {
    const world = createInitialMinigameWorld();

    // Diagonal movement normalizes speed & accelerates smoothly
    for (let i = 0; i < 10; i += 1) {
      stepMinigameWorld(
        world,
        { moveX: 1, moveY: 1, kickPressed: false },
        1 / 60,
      );
    }
    const diagSpeed = Math.hypot(world.player.vx, world.player.vy);
    expect(diagSpeed).toBeGreaterThan(20);
    expect(diagSpeed).toBeLessThanOrEqual(130);

    // Smooth deceleration when releasing keys
    for (let i = 0; i < 8; i += 1) {
      stepMinigameWorld(
        world,
        { moveX: 0, moveY: 0, kickPressed: false },
        1 / 60,
      );
    }
    const slowedSpeed = Math.hypot(world.player.vx, world.player.vy);
    expect(slowedSpeed).toBeLessThan(diagSpeed);

    // Kick strike triggers 25ms hitstop, 2.5D vertical lift, swing arc & impact ring
    world.player.x = 196;
    world.player.y = PITCH_CENTER_Y;
    world.player.facingX = 1;
    world.player.facingY = 0;
    world.player.kickCooldown = 0;
    world.ball.x = 210;
    world.ball.y = PITCH_CENTER_Y;
    world.ball.z = 0;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.vz = 0;

    const kickRes = stepMinigameWorld(
      world,
      { moveX: 1, moveY: 0, kickPressed: true },
      1 / 60,
    );
    expect(kickRes.kickedByPlayer).toBe(true);
    expect(kickRes.hitstopTriggered).toBe(true);
    expect(world.hitstopTimer).toBe(KICK_HITSTOP_SECONDS);
    expect(world.ball.vx).toBeGreaterThan(200);
    expect(world.ball.vz).toBeGreaterThan(60);
    expect(world.swingArcs.length).toBeGreaterThan(0);
    expect(world.impactRings.length).toBeGreaterThan(0);

    // Scoring into rival's right goal triggers net ripple, fireworks, celebration, and auto-kickoff reset
    world.hitstopTimer = 0;
    world.ball.x = PITCH_RIGHT + 1;
    world.ball.y = PITCH_CENTER_Y;
    world.ball.vx = 240;
    world.ball.vy = 0;
    const scoreRes = stepMinigameWorld(
      world,
      { moveX: 0, moveY: 0, kickPressed: false },
      1 / 60,
    );
    expect(scoreRes.scoredBy).toBe('player');
    expect(world.playerScore).toBe(1);
    expect(world.netRippleRight.intensity).toBeGreaterThan(0.9);
    expect(world.goalCelebration?.scorer).toBe('player');
    expect(world.particles.length).toBeGreaterThan(10);

    // Advance past celebration timer (~1.15s) -> cleanly resets to center kickoff
    const steps = Math.ceil((GOAL_CELEBRATION_DURATION + 0.1) / 0.04);
    for (let i = 0; i < steps; i += 1) {
      stepMinigameWorld(
        world,
        { moveX: 0, moveY: 0, kickPressed: false },
        0.04,
      );
    }
    expect(world.goalCelebration).toBeNull();
    expect(world.ball.x).toBeCloseTo(PITCH_CENTER_X, 0);
    expect(world.ball.y).toBeCloseTo(PITCH_CENTER_Y, 0);

    // Rival fallback profile contrasts against reddish user clubs
    const rivalVsGreen = pickRivalProfile('#10b981');
    const rivalVsRed = pickRivalProfile('#ef4444');
    expect(rivalVsGreen.primaryColor).not.toBe(rivalVsRed.primaryColor);

    // Hall of Fame opponent pool contains deduplicated legendary managers & avoids immediate repeats
    const hofPool = buildHofOpponentPool();
    expect(hofPool.length).toBeGreaterThanOrEqual(15);
    const names = new Set(hofPool.map((m) => m.name));
    expect(names.has('알렉스 퍼거슨')).toBe(true);
    expect(names.has('펩 과르디올라')).toBe(true);
    expect(names.has('조제 무리뉴')).toBe(true);
    expect(names.has('위르겐 클롭')).toBe(true);

    const first = pickRandomHofOpponent(hofPool, { rng: () => 0 });
    const second = pickRandomHofOpponent(hofPool, {
      excludeId: first.id,
      rng: () => 0,
    });
    expect(second.id).not.toBe(first.id);
  });

  it('4) enforces performance cleanup, live customizer sync, swipe navigation, HOF opponent wiring, zero backdrop-blur/zoom, zero meta words, and synced release docs', () => {
    // Canvas component standards & lifecycle cleanup
    expect(titleMinigameCanvasSrc).toContain('cancelAnimationFrame');
    expect(titleMinigameCanvasSrc).toContain('removeEventListener');
    expect(titleMinigameCanvasSrc).toContain('isEditableElement');
    expect(titleMinigameCanvasSrc).toContain('getManagerAvatarHiResRects');
    expect(titleMinigameCanvasSrc).toContain("imageRendering: 'pixelated'");
    expect(titleMinigameCanvasSrc).not.toContain('backdrop-blur');
    expect(titleMinigameCanvasSrc).not.toMatch(/\bzoom\s*:/);
    // Zero user-facing meta terms (AI / 봇 / 컴퓨터)
    expect(titleMinigameCanvasSrc).not.toMatch(/['"`][^'"`]*(\bAI\b|봇|컴퓨터)[^'"`]*['"`]/);
    expect(titleMinigameCanvasSrc).toContain('resolvedOpponent.name');

    // TitleScreen 2-page integration, swipe navigation, HOF random opponent & modal pause guard
    expect(titleScreenSrc).toContain('TitleMinigameCanvas');
    expect(titleScreenSrc).toContain('paused={isAnyModalOpen}');
    expect(titleScreenSrc).toContain('managerAvatar={state.manager.avatar}');
    expect(titleScreenSrc).toContain('opponent={currentHofOpponent}');
    expect(titleScreenSrc).toContain('evaluateHorizontalSwipe');
    expect(titleScreenSrc).toContain('onTouchStart');
    expect(titleScreenSrc).toContain('onTouchEnd');
    expect(titleScreenSrc).toContain('title-minigame-reset-btn');
    expect(titleScreenSrc).not.toContain('backdrop-blur');
    expect(titleScreenSrc).not.toMatch(/\bzoom\s*:/);

    // Release docs sync
    expect(PATCH_NOTES[0].version).toBe(CURRENT_APP_VERSION);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toContain(CURRENT_APP_VERSION);
  });
});
