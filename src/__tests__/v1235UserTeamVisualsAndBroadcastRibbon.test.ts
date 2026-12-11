import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import liveMatchBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import pitchPixelSpritesSrc from '../engine/pitchPixelSprites.ts?raw';
import {
  AWAY_CLASH_KIT_CANDIDATES,
  AWAY_CLASH_KIT_SETS,
  BROADCAST_BANNER_BODY_COLOR,
  BROADCAST_BANNER_FADE_IN_SEC,
  BROADCAST_BANNER_FADE_OUT_SEC,
  BROADCAST_BANNER_HEIGHT,
  CARD_FLASH_OUTLINE,
  CARD_FLASH_RED,
  CARD_FLASH_YELLOW,
  colorDistanceHex,
  computeHexLuminance,
  drawBroadcastRibbon,
  drawPitchFootIndicator,
  drawPixelCardFlash,
  HIGHLIGHT_PATTERN_SHOT_LABELS,
  isBrightKitTwin,
  isBroadcastBannerCoveredByDirector,
  isMatchKitClash,
  isMatchKitSilhouetteClash,
  isSkyCyanShirt,
  KIT_GUARD_BRIGHT_TWIN_LUMINANCE,
  KIT_GUARD_MIN_GRASS_DISTANCE,
  KIT_GUARD_MIN_HOME_DISTANCE,
  OPPONENT_FOOT_RING_COLOR,
  OPPONENT_FOOT_RING_WIDTH,
  PITCH_GRASS_REFERENCE_HEX,
  resolveBroadcastBannerAlpha,
  resolveBroadcastBannerVisual,
  resolveCardFlashAlpha,
  resolveCardFlashScale,
  resolveFootRingStroke,
  resolveHighlightOutcomeCaption,
  resolveHighlightShotLabel,
  resolveMatchKitColors,
  resolveUserCarrierPointerColor,
  resolveUserTeamMarkPalette,
  resolveUserTeamRingColor,
  USER_CARRIER_POINTER_FILL,
  USER_CARRIER_POINTER_H,
  USER_CARRIER_POINTER_OUTLINE,
  USER_CARRIER_POINTER_OUTLINE_WIDTH,
  USER_CARRIER_POINTER_ROWS,
  USER_CARRIER_POINTER_W,
  USER_PASS_TARGET_HINT_ROWS,
  USER_TEAM_FOOT_AURA_FILL,
  USER_TEAM_RING_INNER,
  USER_TEAM_RING_INNER_WIDTH,
  USER_TEAM_RING_OUTER,
  USER_TEAM_RING_OUTER_WIDTH,
  USER_TEAM_RING_WIDTH,
} from '../engine/pitchPixelSprites';
import type { PitchBroadcastBannerKind } from '../engine/pitchSimTypes';
import type { HighlightOutcomeType, HighlightPatternId } from '../types/league';

// ----------------------------------------------------------------------------
// Recording canvas stub: every fill / stroke keeps the style it was drawn with
// ----------------------------------------------------------------------------

interface RecordedOp {
  readonly op: 'fillRect' | 'strokeRect' | 'fill' | 'stroke' | 'fillText';
  readonly style: string;
  readonly lineWidth: number;
  readonly alpha: number;
  readonly args: readonly (number | string)[];
}

function createRecordingContext(): { ctx: CanvasRenderingContext2D; ops: RecordedOp[] } {
  const ops: RecordedOp[] = [];
  const stack: { fillStyle: string; strokeStyle: string; lineWidth: number; globalAlpha: number }[] = [];
  const state = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {
      stack.push({
        fillStyle: state.fillStyle,
        strokeStyle: state.strokeStyle,
        lineWidth: state.lineWidth,
        globalAlpha: state.globalAlpha,
      });
    },
    restore() {
      const prev = stack.pop();
      if (prev) Object.assign(state, prev);
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    ellipse() {},
    measureText(text: string) {
      return { width: text.length * 7 };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      ops.push({ op: 'fillRect', style: state.fillStyle, lineWidth: state.lineWidth, alpha: state.globalAlpha, args: [x, y, w, h] });
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      ops.push({ op: 'strokeRect', style: state.strokeStyle, lineWidth: state.lineWidth, alpha: state.globalAlpha, args: [x, y, w, h] });
    },
    fill() {
      ops.push({ op: 'fill', style: state.fillStyle, lineWidth: state.lineWidth, alpha: state.globalAlpha, args: [] });
    },
    stroke() {
      ops.push({ op: 'stroke', style: state.strokeStyle, lineWidth: state.lineWidth, alpha: state.globalAlpha, args: [] });
    },
    fillText(text: string, x: number, y: number) {
      ops.push({ op: 'fillText', style: state.fillStyle, lineWidth: state.lineWidth, alpha: state.globalAlpha, args: [text, x, y] });
    },
  };
  return { ctx: state as unknown as CanvasRenderingContext2D, ops };
}

const GREENISH = /^#(34d399|10b981|22c55e|16a34a|6ee7b7|a3e635|4ade80)$/i;

function sliceBetween(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  expect(start, `missing ${startMarker}`).toBeGreaterThanOrEqual(0);
  const end = src.indexOf(endMarker, start + startMarker.length);
  expect(end, `missing ${endMarker}`).toBeGreaterThan(start);
  return src.slice(start, end);
}

// ----------------------------------------------------------------------------
// 1. Bright-kit twin clash guard
// ----------------------------------------------------------------------------

describe('v12.35.0 bright-kit twin clash guard', () => {
  it('1. two pale shirts clash whatever their chroma, and the away side takes a deep vivid shirt + shorts set', () => {
    expect(KIT_GUARD_BRIGHT_TWIN_LUMINANCE).toBe(0.62);
    const twins: [string, string][] = [
      ['#f8fafc', '#fde047'], // white vs lemon
      ['#f8fafc', '#fef08a'], // white vs cream
      ['#fde047', '#f8fafc'], // lemon vs white
      ['#f8fafc', '#bae6fd'], // white vs light sky
    ];
    for (const [hp, ap] of twins) {
      expect(isBrightKitTwin(hp, ap), `${hp} vs ${ap} twin`).toBe(true);
      expect(isMatchKitClash(hp, ap), `${hp} vs ${ap} clash`).toBe(true);
      // with and without an away secondary that is itself pale
      for (const awaySecondary of [undefined, '#fef9c3', '#e0f2fe']) {
        const kit = resolveMatchKitColors(hp, '#0f172a', ap, awaySecondary);
        const label = `${hp} vs ${ap} (${awaySecondary ?? 'no secondary'})`;
        expect(kit.awaySwitched, label).toBe(true);
        expect(kit.home.primary, label).toBe(hp);
        expect(kit.home.switched, label).toBe(false);
        expect(AWAY_CLASH_KIT_CANDIDATES, label).toContain(kit.away.primary);
        expect(computeHexLuminance(kit.away.primary), label).toBeLessThan(KIT_GUARD_BRIGHT_TWIN_LUMINANCE);
        expect(colorDistanceHex(kit.away.primary, hp), label).toBeGreaterThanOrEqual(KIT_GUARD_MIN_HOME_DISTANCE);
        expect(colorDistanceHex(kit.away.primary, PITCH_GRASS_REFERENCE_HEX), label).toBeGreaterThanOrEqual(
          KIT_GUARD_MIN_GRASS_DISTANCE,
        );
        expect(isMatchKitClash(hp, kit.away.primary), label).toBe(false);
        expect(kit.away.shorts, label).not.toBe(kit.home.shorts);
        expect(colorDistanceHex(kit.away.shorts, kit.home.shorts), label).toBeGreaterThanOrEqual(110);
        // deterministic
        expect(resolveMatchKitColors(hp, '#0f172a', ap, awaySecondary)).toEqual(kit);
      }
    }
  });

  it('2. the change kits are deep sets, the silhouette check needs two pale shirts, and clear pairs are left alone', () => {
    for (const shirt of ['#dc2626', '#1d4ed8', '#7c3aed', '#ea580c', '#0f172a']) {
      expect(AWAY_CLASH_KIT_CANDIDATES).toContain(shirt);
    }
    expect(AWAY_CLASH_KIT_SETS.map((set) => set.shirt)).toEqual([...AWAY_CLASH_KIT_CANDIDATES]);
    for (const set of AWAY_CLASH_KIT_SETS) {
      expect(computeHexLuminance(set.shirt), set.shirt).toBeLessThan(KIT_GUARD_BRIGHT_TWIN_LUMINANCE);
      expect(colorDistanceHex(set.shirt, PITCH_GRASS_REFERENCE_HEX), set.shirt).toBeGreaterThanOrEqual(
        KIT_GUARD_MIN_GRASS_DISTANCE,
      );
      expect(set.shorts).not.toBe(set.altShorts);
    }
    // A switched side wears the set's own shorts when they stand off the home shorts
    const whiteVsCream = resolveMatchKitColors('#f8fafc', '#0f172a', '#fef08a', undefined);
    expect(whiteVsCream.away.primary).toBe('#dc2626');
    expect(whiteVsCream.away.shorts).toBe('#991b1b');
    // A vivid, non-pale away secondary is still preferred over the built-in sets
    const whiteVsLemon = resolveMatchKitColors('#f8fafc', '#0f172a', '#fde047', '#1d4ed8');
    expect(whiteVsLemon.away.primary).toBe('#1d4ed8');
    expect(whiteVsLemon.away.shorts).not.toBe(whiteVsLemon.home.shorts);

    // Silhouette: pale shirt + dark shorts on both sides is one silhouette
    expect(isMatchKitSilhouetteClash('#f8fafc', '#172030', '#fde047', '#172030')).toBe(true);
    expect(isMatchKitSilhouetteClash('#f8fafc', '#172030', '#fde047', '#0f172a')).toBe(true);
    expect(isMatchKitSilhouetteClash('#f8fafc', '#172030', '#dc2626', '#172030')).toBe(false);

    // Not twins: a pale shirt against a deep one, or two clearly different mid-tone shirts
    expect(isMatchKitClash('#f8fafc', '#dc2626')).toBe(false);
    expect(isMatchKitClash('#fde047', '#1d4ed8')).toBe(false);
    const clear = resolveMatchKitColors('#dc2626', '#ffffff', '#1d4ed8', '#f8fafc');
    expect(clear.awaySwitched).toBe(false);
    expect(clear.away.primary).toBe('#1d4ed8');
  });
});

// ----------------------------------------------------------------------------
// 2. User-team marking
// ----------------------------------------------------------------------------

describe('v12.35.0 user-team marking', () => {
  it('3. the aura and double ring are sky-cyan (never emerald); opponents get only a thin dark ring', () => {
    // v12.39.0: aura 0.30 -> 0.40, ring 2.4 -> 2.8px (1.6 main + 1.2 core) over a dark rim
    // v12.47.0: aura 0.40 -> 0.46, ring 2.8 -> 3.0px (1.8 main + 1.2 core)
    expect(USER_TEAM_FOOT_AURA_FILL).toBe('rgba(56, 189, 248, 0.46)');
    expect(USER_TEAM_FOOT_AURA_FILL).not.toContain('52, 211, 153');
    expect(USER_TEAM_RING_OUTER).toBe('#e0f2fe');
    expect(USER_TEAM_RING_INNER).toBe('#38bdf8');
    expect(USER_TEAM_RING_WIDTH).toBe(3.0);
    expect(USER_TEAM_RING_OUTER_WIDTH + USER_TEAM_RING_INNER_WIDTH).toBeCloseTo(USER_TEAM_RING_WIDTH, 6);
    expect(OPPONENT_FOOT_RING_COLOR).toBe('rgba(15, 23, 42, 0.35)');
    expect(OPPONENT_FOOT_RING_WIDTH).toBe(1);

    const mine = resolveFootRingStroke(true, false);
    const theirs = resolveFootRingStroke(false, true);
    expect(mine.fill).toBe(USER_TEAM_FOOT_AURA_FILL);
    expect(mine.lineWidth).toBe(USER_TEAM_RING_WIDTH);
    expect(theirs.fill).toBeNull();
    expect(theirs.lineWidth).toBe(1);
    // v12.39.0: the opponent ring is stroked at globalAlpha 0.5 (0.175 effective, <= 0.18)
    // v12.47.0: globalAlpha 0.4 (0.14 effective)
    expect(theirs.alpha).toBeCloseTo(0.14, 6);
    expect(theirs.alpha).toBeLessThanOrEqual(0.18);

    // Whatever the shirt, the ring is sky - or gold when the shirt itself is sky / cyan
    const shirts = [
      '#f8fafc', '#0f172a', '#dc2626', '#1d4ed8', '#16a34a', '#22c55e', '#34d399', '#fde047',
      '#7c3aed', '#ea580c', '#6b7280', '#38bdf8', '#6cabdd', '#bae6fd', '#06b6d4',
    ];
    for (const shirt of shirts) {
      const ring = resolveUserTeamRingColor(shirt);
      const palette = resolveUserTeamMarkPalette(shirt);
      expect(['#38bdf8', '#fde047'], shirt).toContain(ring);
      expect(GREENISH.test(ring), shirt).toBe(false);
      expect(ring).toBe(palette.inner);
      expect(palette.fill.includes('52, 211, 153'), shirt).toBe(false);
      expect(palette.isFallback).toBe(isSkyCyanShirt(shirt));
    }
    expect(resolveUserTeamRingColor('#f8fafc')).toBe('#38bdf8');
    expect(resolveUserTeamRingColor('#16a34a')).toBe('#38bdf8');
    for (const sky of ['#38bdf8', '#6cabdd', '#bae6fd', '#06b6d4']) {
      const palette = resolveUserTeamMarkPalette(sky);
      expect(palette.inner).toBe('#fde047');
      expect(palette.outer).toBe('#fffbeb');
    }
    expect(isSkyCyanShirt('#f8fafc')).toBe(false);
    expect(isSkyCyanShirt('#1d4ed8')).toBe(false);
  });

  it('4. the foot indicator paints glow + aura + two ring lines for the user and one thin dark ring for the opponent', () => {
    const base = {
      x: 100,
      y: 80,
      radiusPx: 10,
      teamColor: '#dc2626',
      isGk: false,
      isFocalPoint: false,
      isCarrier: false,
      facingAngle: 0,
      staminaPct: 100,
    };
    const user = createRecordingContext();
    drawPitchFootIndicator(user.ctx, { ...base, isUserTeam: true });
    const userFills = user.ops.filter((o) => o.op === 'fill');
    const userStrokes = user.ops.filter((o) => o.op === 'stroke');
    expect(userFills.map((o) => o.style)).toContain(USER_TEAM_FOOT_AURA_FILL);
    expect(userFills.length).toBe(2); // ground glow + aura
    // v12.39.0: dark rim, then the bright main + 1.2px pale core ring (v12.47.0: 1.5px rim, 1.8px main)
    expect(userStrokes.length).toBe(3);
    expect(userStrokes[0].style).toBe('rgba(10, 15, 28, 0.85)');
    expect(userStrokes[0].lineWidth).toBe(1.5);
    expect(userStrokes[1].style).toBe('rgba(56, 189, 248, 0.96)');
    expect(userStrokes[1].lineWidth).toBe(USER_TEAM_RING_INNER_WIDTH);
    expect(userStrokes[2].style).toBe('rgba(224, 242, 254, 0.96)');
    expect(userStrokes[2].lineWidth).toBe(USER_TEAM_RING_OUTER_WIDTH);
    for (const op of user.ops) {
      expect(op.style.includes('52, 211, 153')).toBe(false);
      expect(op.style.includes('220, 38, 38')).toBe(false); // never the kit colour
    }

    // The user's keeper is marked exactly like his ten team-mates
    const userGk = createRecordingContext();
    drawPitchFootIndicator(userGk.ctx, { ...base, isGk: true, isUserTeam: true });
    expect(userGk.ops.filter((o) => o.op === 'stroke').map((o) => o.style)).toEqual(
      userStrokes.map((o) => o.style),
    );

    const opp = createRecordingContext();
    drawPitchFootIndicator(opp.ctx, { ...base, isUserTeam: false });
    expect(opp.ops.filter((o) => o.op === 'fill').length).toBe(0);
    const oppStrokes = opp.ops.filter((o) => o.op === 'stroke');
    expect(oppStrokes.length).toBe(1);
    expect(oppStrokes[0].style).toBe(OPPONENT_FOOT_RING_COLOR);
    expect(oppStrokes[0].lineWidth).toBe(1);
    expect(0.35 * oppStrokes[0].alpha).toBeLessThanOrEqual(0.18);
  });

  it('5. the carrier pointer is a 12x8 gold triangle with a bold navy outline, plus a hollow pass-target hint', () => {
    // v12.39.0: 10x7 -> 12x8
    expect(USER_CARRIER_POINTER_W).toBe(12);
    expect(USER_CARRIER_POINTER_H).toBe(8);
    expect(USER_CARRIER_POINTER_ROWS.length).toBe(USER_CARRIER_POINTER_H);
    expect(Math.max(...USER_CARRIER_POINTER_ROWS)).toBe(USER_CARRIER_POINTER_W);
    expect(USER_CARRIER_POINTER_ROWS[0]).toBe(USER_CARRIER_POINTER_W);
    for (let r = 1; r < USER_CARRIER_POINTER_ROWS.length; r += 1) {
      expect(USER_CARRIER_POINTER_ROWS[r]).toBeLessThanOrEqual(USER_CARRIER_POINTER_ROWS[r - 1]);
      // every row stays centred on whole pixels
      expect((USER_CARRIER_POINTER_W - USER_CARRIER_POINTER_ROWS[r]) % 2).toBe(0);
    }
    expect(USER_CARRIER_POINTER_ROWS[USER_CARRIER_POINTER_ROWS.length - 1]).toBeLessThanOrEqual(2);
    expect(USER_CARRIER_POINTER_FILL).toBe('#fde047');
    expect(USER_CARRIER_POINTER_OUTLINE).toBe('#0f172a');
    expect(USER_CARRIER_POINTER_OUTLINE_WIDTH).toBe(1.5);
    expect(resolveUserCarrierPointerColor('#dc2626')).toBe('#fde047');
    expect(resolveUserCarrierPointerColor('#f8fafc')).toBe('#fde047');
    for (const yellow of ['#fde047', '#facc15', '#eab308', '#fef08a']) {
      expect(resolveUserCarrierPointerColor(yellow), yellow).toBe('#38bdf8');
    }
    expect(USER_PASS_TARGET_HINT_ROWS[0]).toBeLessThan(USER_CARRIER_POINTER_W);
    expect(USER_PASS_TARGET_HINT_ROWS.length).toBeLessThan(USER_CARRIER_POINTER_H);
  });

  it('6. the renderer and HUD use the sky-cyan marking on the real match kit (source scan)', () => {
    // The emerald aura / ring / pointer / pill of v12.33 is gone from the user-team marking
    const markBlock = sliceBetween(
      pitchPixelSpritesSrc,
      'export const USER_TEAM_FOOT_AURA_FILL',
      'export function drawPitchFootIndicator(',
    );
    expect(markBlock).not.toContain('#34d399');
    expect(markBlock).not.toContain('52, 211, 153');
    expect(pitchPixelSpritesSrc).not.toContain("'rgba(52, 211, 153, 0.24)'");
    expect(pitchMatch2dSrc).not.toContain('rgba(52, 211, 153, 0.92)');
    const pointerBlock = sliceBetween(
      pitchMatch2dSrc,
      'const drawUserCarrierPointer = (',
      'const footRingRadiusPx',
    );
    expect(pointerBlock).not.toContain('#34d399');
    expect(pointerBlock).not.toContain('#a3e635');
    expect(pointerBlock).toContain('USER_CARRIER_POINTER_ROWS');
    expect(pointerBlock).toContain('USER_CARRIER_POINTER_OUTLINE');
    expect(pointerBlock).toContain('drawUserPassTargetHint');
    const pillBlock = sliceBetween(
      pitchMatch2dSrc,
      'const drawRealNameRolePill = (',
      'const resolveHeadTopScreenY',
    );
    expect(pillBlock).not.toContain('#34d399');
    expect(pillBlock).toContain('userMarkPalette.inner');

    // Pass-target hint: only for a pass in flight to a user-team receiver, never at 4x
    expect(pitchMatch2dSrc).toContain('sim.ball.passTargetTeamIsHome');
    expect(pitchMatch2dSrc).toContain('sim.ball.passTargetIdx');
    expect(pitchMatch2dSrc).toContain("sim.ball.flightType !== 'shot'");
    expect(pitchMatch2dSrc).toContain('isUserTeam: isUserTeamAgent');

    // Both scoreboards: resolved match kit (post clash guard) dual swatch + sky 내 팀 badge
    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src, name).toContain('resolveMatchKitColors');
      expect(src, name).toContain('내 팀');
      expect(src, name).toMatch(/border-sky-300\/70 bg-sky-500\/25[^"]*text-sky-100">\s*내 팀/);
      expect(src, name).not.toMatch(/emerald[^"\n]*">\s*내 팀/);
    }
    expect(pitchMatch2dSrc).toContain('shorts={headerKits.home.shorts}');
    expect(pitchMatch2dSrc).toContain('shorts={headerKits.away.shorts}');
    expect(liveMatchBroadcastSrc).toContain('shorts={pitchKits.home.shorts}');
    expect(liveMatchBroadcastSrc).toContain('shorts={pitchKits.away.shorts}');
  });
});

// ----------------------------------------------------------------------------
// 3. Broadcast ribbon + card flash
// ----------------------------------------------------------------------------

describe('v12.35.0 broadcast ribbon and card flash', () => {
  it('7. the ribbon text / icon / accent follow the banner kind', () => {
    expect(BROADCAST_BANNER_BODY_COLOR).toBe('#0c1320');
    const mk = (kind: PitchBroadcastBannerKind, title: string, subtitle?: string) =>
      resolveBroadcastBannerVisual({ kind, title, subtitle, accentColor: '#38bdf8' }, 'ARS');

    expect(mk('throw_in', '스로인')).toEqual({ text: '스로인 · ARS', icon: 'flag', accent: '#38bdf8' });
    expect(mk('corner_kick', '코너킥')).toEqual({ text: '코너킥 · ARS', icon: 'flag', accent: '#38bdf8' });
    expect(mk('free_kick', '직접 프리킥').text).toBe('직접 프리킥 · ARS');
    expect(mk('free_kick', '직접 프리킥').icon).toBe('whistle');
    expect(mk('penalty_kick', '페널티킥 선언!').text).toBe('페널티킥 선언! · ARS');
    expect(mk('penalty_kick', '페널티킥 선언!').icon).toBe('whistle');
    expect(mk('goal_kick', '골킥').text).toBe('골킥 · ARS');
    expect(mk('goal_kick', '골킥').icon).toBe('ball');
    // restart kinds always name the club, even when a player name is supplied
    expect(mk('corner_kick', '코너킥', '사카').text).toBe('코너킥 · ARS');

    // fouls / cards name the player and fall back to the club
    expect(mk('foul', '파울', '라이스').text).toBe('파울 · 라이스');
    expect(mk('foul', '파울').text).toBe('파울 · ARS');
    expect(mk('foul', '파울').icon).toBe('whistle');
    expect(mk('yellow_card', '옐로카드', '살리바')).toEqual({
      text: '옐로카드 · 살리바',
      icon: 'yellow_card',
      accent: '#38bdf8',
    });
    expect(mk('red_card', '레드카드', '살리바').icon).toBe('red_card');
    expect(mk('red_card', '레드카드').text).toBe('레드카드 · ARS');
    expect(mk('goal', '골', '사카').icon).toBe('ball');

    // an empty accent falls back by kind
    expect(resolveBroadcastBannerVisual({ kind: 'yellow_card', title: '옐로카드', accentColor: '' }, 'ARS').accent).toBe(
      CARD_FLASH_YELLOW,
    );
    expect(resolveBroadcastBannerVisual({ kind: 'red_card', title: '레드카드', accentColor: '' }, 'ARS').accent).toBe(
      CARD_FLASH_RED,
    );
    expect(resolveBroadcastBannerVisual({ kind: 'corner_kick', title: '코너킥', accentColor: '' }, 'ARS').accent).toBe(
      '#38bdf8',
    );

    // the Director's own GOAL / VAR reveal banners are never doubled by the ribbon
    expect(isBroadcastBannerCoveredByDirector('goal')).toBe(true);
    expect(isBroadcastBannerCoveredByDirector('var_offside')).toBe(true);
    for (const kind of ['throw_in', 'corner_kick', 'free_kick', 'penalty_kick', 'goal_kick', 'foul', 'yellow_card', 'red_card'] as const) {
      expect(isBroadcastBannerCoveredByDirector(kind), kind).toBe(false);
    }
  });

  it('8. the ribbon fades in fast and out a little slower; the card pops in, settles and holds', () => {
    expect(BROADCAST_BANNER_FADE_IN_SEC).toBe(0.12);
    expect(BROADCAST_BANNER_FADE_OUT_SEC).toBe(0.2);
    const maxTtl = 1.6;
    expect(resolveBroadcastBannerAlpha(0, maxTtl)).toBe(0);
    expect(resolveBroadcastBannerAlpha(maxTtl, maxTtl)).toBeLessThan(0.3);
    expect(resolveBroadcastBannerAlpha(maxTtl - 0.06, maxTtl)).toBeLessThan(1);
    expect(resolveBroadcastBannerAlpha(maxTtl - 0.13, maxTtl)).toBe(1);
    expect(resolveBroadcastBannerAlpha(0.8, maxTtl)).toBe(1);
    expect(resolveBroadcastBannerAlpha(0.1, maxTtl)).toBeCloseTo(0.5, 5);
    let prev = 0;
    for (let ttl = 0.01; ttl <= 0.2; ttl += 0.01) {
      const a = resolveBroadcastBannerAlpha(ttl, maxTtl);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }

    expect(resolveCardFlashScale(1.4, 1.4)).toBeLessThan(0.6);
    expect(resolveCardFlashScale(1.4 - 0.16, 1.4)).toBeGreaterThan(1.1);
    expect(resolveCardFlashScale(1.4 - 0.5, 1.4)).toBeCloseTo(1, 6);
    expect(resolveCardFlashScale(0.05, 1.4)).toBeCloseTo(1, 6);
    expect(resolveCardFlashAlpha(1)).toBe(1);
    expect(resolveCardFlashAlpha(0)).toBe(0);
    expect(resolveCardFlashAlpha(0.09)).toBeCloseTo(0.5, 5);
  });

  it('9. the ribbon is an opaque navy body with a team bar and accent frame on whole pixels; the card is vivid with a navy outline', () => {
    const { ctx, ops } = createRecordingContext();
    const visual = resolveBroadcastBannerVisual(
      { kind: 'corner_kick', title: '코너킥', accentColor: '#fbbf24' },
      'ARS',
    );
    const rect = drawBroadcastRibbon(ctx, {
      visual,
      teamColor: '#dc2626',
      centerX: 180.4,
      top: 18.75,
      maxWidth: 344,
      alpha: 1,
    });
    expect(rect.h).toBe(BROADCAST_BANNER_HEIGHT);
    expect(Number.isInteger(rect.x)).toBe(true);
    expect(Number.isInteger(rect.y)).toBe(true);
    expect(rect.x).toBeGreaterThanOrEqual(8);
    expect(rect.x + rect.w).toBeLessThanOrEqual(360 - 8);
    const body = ops.find((o) => o.op === 'fillRect');
    expect(body?.style).toBe(BROADCAST_BANNER_BODY_COLOR);
    expect(body?.args).toEqual([rect.x, rect.y, rect.w, rect.h]);
    expect(body?.alpha).toBe(1);
    expect(ops.some((o) => o.op === 'fillRect' && o.style === '#dc2626')).toBe(true); // team bar
    expect(ops.some((o) => o.op === 'strokeRect' && o.style === '#fbbf24')).toBe(true); // accent frame
    expect(
      ops.some((o) => o.op === 'fillRect' && o.style === '#fbbf24' && o.args[3] === 2 && o.args[2] === rect.w),
    ).toBe(true); // accent underline
    const text = ops.find((o) => o.op === 'fillText');
    expect(text?.args[0]).toBe('코너킥 · ARS');
    for (const op of ops) {
      if (op.op !== 'fillRect') continue;
      for (const v of op.args) expect(Number.isInteger(v), `${op.style} ${op.args.join(',')}`).toBe(true);
    }

    // A very long label is clamped inside a 360px mobile canvas
    const long = createRecordingContext();
    const longRect = drawBroadcastRibbon(long.ctx, {
      visual: { text: '페널티킥 선언! · 아주아주아주아주아주아주아주아주아주아주아주 긴 이름의 선수', icon: 'whistle', accent: '#f87171' },
      teamColor: '#1d4ed8',
      centerX: 180,
      top: 19,
      maxWidth: 344,
      alpha: 1,
    });
    expect(longRect.w).toBeLessThanOrEqual(344);

    for (const [color, hex] of [
      ['yellow', '#facc15'],
      ['red', '#ef4444'],
    ] as const) {
      const card = createRecordingContext();
      drawPixelCardFlash(card.ctx, 50, 40, 1, color, 1, 1);
      const rects = card.ops.filter((o) => o.op === 'fillRect');
      expect(rects[0].style).toBe(CARD_FLASH_OUTLINE);
      expect(CARD_FLASH_OUTLINE).toBe('#0f172a');
      expect(rects[1].style).toBe(hex);
      // the outline wraps the card on every side
      expect(rects[0].args[2]).toBe((rects[1].args[2] as number) + 2);
      expect(rects[0].args[3]).toBe((rects[1].args[3] as number) + 2);
      // bottom edge of the card sits on the anchor
      expect((rects[1].args[1] as number) + (rects[1].args[3] as number)).toBe(40);
    }
  });

  it('10. PitchMatch2D reads the engine banner / card state and keeps the blur / zoom guardrails', () => {
    expect(pitchMatch2dSrc).toContain('sim.broadcastBanner');
    expect(pitchMatch2dSrc).toContain('sim.cardFlash');
    expect(pitchMatch2dSrc).toContain('drawBroadcastRibbon');
    expect(pitchMatch2dSrc).toContain('drawPixelCardFlash');
    expect(pitchMatch2dSrc).toContain('resolveBroadcastBannerVisual');
    expect(pitchMatch2dSrc).toContain('isBroadcastBannerCoveredByDirector');
    // the ribbon uses the real match-kit shirt of the banner's side
    expect(pitchMatch2dSrc).toContain('teamColor: banner.teamIsHome ? homeShirt : awayShirt');
    // the skill / signature callout pill is still there
    expect(pitchMatch2dSrc).toContain('sim.activeCallout');
    for (const [name, src] of [
      ['PitchMatch2D.tsx', pitchMatch2dSrc],
      ['LiveMatchBroadcast.tsx', liveMatchBroadcastSrc],
    ] as const) {
      expect(src.includes('backdrop-blur'), `${name} must not use backdrop-blur`).toBe(false);
      expect(src.includes('zoom:'), `${name} must not use zoom:`).toBe(false);
    }
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
    // offscreen canvases are still released on unmount
    expect(pitchMatch2dSrc).toContain('spriteCache.dispose()');
    expect(pitchMatch2dSrc).toContain('pixelBallStrip.dispose()');
    expect(pitchMatch2dSrc).toContain('stadiumRenderer.dispose()');
  });
});

// ----------------------------------------------------------------------------
// 4. Natural Korean highlight captions
// ----------------------------------------------------------------------------

describe('v12.35.0 highlight outcome captions', () => {
  // Assembled from halves so that this file itself stays clean under a whole-`src/` grep
  const BANNED = [
    ['반사신경', '릴리스'],
    ['선제적', '빗나감'],
    ['필드쪽', '클리어'],
  ].map((halves) => halves.join(' '));
  const AWKWARD = ['슈퍼 세이브 ·', '간발의 빗나감', '수비 육탄 블록', '골대 강타 ·'];

  it('11. captions read shot first, outcome second', () => {
    expect(resolveHighlightOutcomeCaption('save', 'wing_cross_header', 'early_cross')).toBe('헤더 슛 · 골키퍼 선방!');
    expect(resolveHighlightOutcomeCaption('near_miss', 'high_press_counter', 'long_range_cannon')).toBe(
      '중거리 슛 · 골문을 벗어납니다',
    );
    expect(resolveHighlightOutcomeCaption('blocked', 'cutback_finish', 'cutback')).toBe('컷백 마무리 · 수비 블록!');
    expect(resolveHighlightOutcomeCaption('woodwork', 'cut_inside_curler', 'cut_inside_curler')).toBe(
      '감아차기 · 골대 강타!',
    );
    expect(resolveHighlightOutcomeCaption('save', 'penalty_kick', 'penalty_kick')).toBe('페널티킥 · 골키퍼 선방!');
    expect(resolveHighlightOutcomeCaption('near_miss', 'penalty_kick', 'penalty_kick')).toBe(
      '페널티킥 · 골문을 벗어납니다',
    );
    expect(resolveHighlightOutcomeCaption('woodwork', 'direct_free_kick', 'direct_fk')).toBe('프리킥 · 골대 강타!');
    expect(resolveHighlightOutcomeCaption('save', 'through_ball_1v1', 'solo_dribble')).toBe(
      '드리블 돌파 슛 · 골키퍼 선방!',
    );
    // a distinctive shot style names the strike; a set piece keeps its own name
    expect(resolveHighlightOutcomeCaption('save', 'high_press_counter', 'long_range_cannon', 'knuckleball')).toBe(
      '무회전 슛 · 골키퍼 선방!',
    );
    expect(resolveHighlightShotLabel('cutback_finish', 'cutback', 'first_time_volley')).toBe('발리 슛');
    expect(resolveHighlightShotLabel('direct_free_kick', 'direct_fk', 'finesse_curler')).toBe('프리킥');
    expect(resolveHighlightShotLabel('rebound_finish', null, null)).toBe('세컨볼 슛');
  });

  it('12. every pattern / outcome pair is short, well-formed and free of the old awkward strings', () => {
    const patterns = Object.keys(HIGHLIGHT_PATTERN_SHOT_LABELS) as HighlightPatternId[];
    expect(patterns.length).toBe(10);
    const outcomes: HighlightOutcomeType[] = ['save', 'woodwork', 'blocked', 'near_miss', 'goal', 'var_offside'];
    for (const pattern of patterns) {
      for (const outcome of outcomes) {
        const caption = resolveHighlightOutcomeCaption(outcome, pattern, null, null);
        const [shot, result] = caption.split(' · ');
        expect(shot.length, caption).toBeGreaterThan(1);
        expect(result.length, caption).toBeGreaterThan(0);
        expect(caption.startsWith(HIGHLIGHT_PATTERN_SHOT_LABELS[pattern]), caption).toBe(true);
        expect(caption.length, caption).toBeLessThanOrEqual(20);
        for (const banned of [...BANNED, ...AWKWARD]) {
          expect(caption.includes(banned), `${caption} has ${banned}`).toBe(false);
        }
        expect(/\bAI\b|봇|컴퓨터|&/.test(caption), caption).toBe(false);
      }
    }
  });

  it('13. the renderer uses the caption helper and none of the banned strings remain in the renderer files', () => {
    expect(pitchMatch2dSrc).toContain('resolveHighlightOutcomeCaption(');
    for (const src of [pitchMatch2dSrc, liveMatchBroadcastSrc, pitchPixelSpritesSrc]) {
      for (const banned of BANNED) {
        expect(src.includes(banned), banned).toBe(false);
      }
    }
    for (const awkward of ['슈퍼 세이브 · ${', '간발의 빗나감', '수비 육탄 블록 · ${', '골대 강타 · ${']) {
      expect(pitchMatch2dSrc.includes(awkward), awkward).toBe(false);
    }
    expect(pitchMatch2dSrc).not.toContain('측면 크로스 & 헤더');
  });
});
