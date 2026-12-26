import { describe, expect, it } from 'vitest';
import pitchMatch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import {
  addCameraTrauma,
  CAMERA_DEADZONE_RADIUS,
  CAMERA_LOOKAHEAD_MAX_RADIUS,
  CAMERA_TELEPORT_SNAP_DIST,
  computeCameraProjection,
  createPitchCameraState,
  PITCH_WORLD_H,
  PITCH_WORLD_W,
  pitchNormToWorldNorm,
  resetPitchCamera,
  resolveCameraFollowRate,
  resolveTargetCamScale,
  stepPitchCamera,
  worldNormToPitchNorm,
} from '../engine/pitchCameraEngine';

describe('Phase C Pitch TV Broadcast Camera Engine (pitchCameraEngine.ts)', () => {
  it('1) ignores micro-jitter inside circular deadzone (r = 0.018) and moves focus only by overflow outside it', () => {
    const cam = createPitchCameraState(0.5, 0.5, 1);
    stepPitchCamera(cam, {
      targetX: 0.5,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 640,
      viewH: 265,
      speedMult: 1,
    });
    expect(cam.initialized).toBe(true);
    expect(cam.focusX).toBeCloseTo(0.5, 6);
    expect(cam.focusY).toBeCloseTo(0.5, 6);

    // Move within circular deadzone (hypot(0.011, 0.011) = 0.01556 < 0.018)
    stepPitchCamera(cam, {
      targetX: 0.511,
      targetY: 0.511,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 640,
      viewH: 265,
      speedMult: 1,
    });
    expect(cam.focusX).toBeCloseTo(0.5, 6);
    expect(cam.focusY).toBeCloseTo(0.5, 6);

    // Move beyond deadzone along +X (0.048 > 0.018 -> overflow = 0.030)
    stepPitchCamera(cam, {
      targetX: 0.548,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 640,
      viewH: 265,
      speedMult: 1,
    });
    expect(cam.focusX).toBeCloseTo(0.5 + (0.048 - CAMERA_DEADZONE_RADIUS), 5);
    expect(cam.focusY).toBeCloseTo(0.5, 5);
  });

  it('2) eases look-ahead separately, clamps max radius, prevents sudden flip whip, and blends situational framing anchor', () => {
    const cam = createPitchCameraState(0.5, 0.5, 1);
    stepPitchCamera(cam, {
      targetX: 0.5,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 640,
      viewH: 265,
      speedMult: 1,
    });

    // High rightward + downward velocity should clamp look-ahead <= 0.11 and ease gradually
    for (let i = 0; i < 45; i += 1) {
      stepPitchCamera(cam, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 2.5,
        velY: 2.0,
        frameDelta: 1 / 60,
        viewW: 640,
        viewH: 265,
        speedMult: 1,
      });
    }
    const rightLaX = cam.lookAheadX;
    expect(rightLaX).toBeGreaterThan(0.05);
    expect(Math.hypot(cam.lookAheadX, cam.lookAheadY)).toBeLessThanOrEqual(
      CAMERA_LOOKAHEAD_MAX_RADIUS + 1e-6,
    );

    // Sudden 180-degree velocity reversal: first frame eases smoothly rather than snapping negative
    stepPitchCamera(cam, {
      targetX: 0.5,
      targetY: 0.5,
      velX: -2.5,
      velY: -2.0,
      frameDelta: 1 / 60,
      viewW: 640,
      viewH: 265,
      speedMult: 1,
    });
    expect(cam.lookAheadX).toBeGreaterThan(0);
    expect(cam.lookAheadX).toBeLessThan(rightLaX);

    // Set-piece / shot-flight framing blend (0.35 toward anchor)
    const camFrame = createPitchCameraState(0.5, 0.5, 1);
    stepPitchCamera(camFrame, {
      targetX: 0.7,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 360,
      viewH: 210,
      speedMult: 1,
      framingAnchorX: 0.9,
      framingAnchorY: 0.3,
    });
    // raw = lerp((0.7, 0.5), (0.9, 0.3), 0.35) = (0.77, 0.43)
    expect(camFrame.lastTargetX).toBeCloseTo(0.77, 5);
    expect(camFrame.lastTargetY).toBeCloseTo(0.43, 5);
  });

  it('3) maintains strictly isotropic scaling (scaleX === scaleY) and view-rect bounds clamping across mobile & wide desktop viewports', () => {
    const viewports: ReadonlyArray<{ w: number; h: number }> = [
      { w: 320, h: 210 },
      { w: 360, h: 210 },
      { w: 640, h: 265 },
      { w: 780, h: 290 },
      { w: 1100, h: 265 },
    ];

    for (const vp of viewports) {
      const corners: ReadonlyArray<{ tx: number; ty: number }> = [
        { tx: 0.01, ty: 0.01 },
        { tx: 0.99, ty: 0.01 },
        { tx: 0.01, ty: 0.99 },
        { tx: 0.99, ty: 0.99 },
      ];

      for (const c of corners) {
        const cam = createPitchCameraState(c.tx, c.ty, 1);
        for (let i = 0; i < 60; i += 1) {
          stepPitchCamera(cam, {
            targetX: c.tx,
            targetY: c.ty,
            velX: 0,
            velY: 0,
            frameDelta: 1 / 60,
            viewW: vp.w,
            viewH: vp.h,
            speedMult: 1,
          });
        }

        const proj = computeCameraProjection(cam, vp.w, vp.h);
        expect(cam.scaleX).toBe(cam.scaleY);
        expect(proj.scaleX).toBe(proj.scaleY);
        expect(proj.scaleX).toBe(proj.pixelScale);

        if (proj.halfViewX >= 0.5) {
          expect(cam.x).toBeCloseTo(0.5, 6);
        } else {
          expect(cam.x).toBeGreaterThanOrEqual(proj.halfViewX - 1e-6);
          expect(cam.x).toBeLessThanOrEqual(1 - proj.halfViewX + 1e-6);
          // View edges never expose outside world [0, PITCH_WORLD_W]
          const leftScreen = proj.worldToScreen(0, 0);
          const rightScreen = proj.worldToScreen(PITCH_WORLD_W, PITCH_WORLD_H);
          expect(leftScreen.x).toBeLessThanOrEqual(0.5);
          expect(rightScreen.x).toBeGreaterThanOrEqual(vp.w - 0.5);
        }

        if (proj.halfViewY >= 0.5) {
          expect(cam.y).toBeCloseTo(0.5, 6);
        } else {
          expect(cam.y).toBeGreaterThanOrEqual(proj.halfViewY - 1e-6);
          expect(cam.y).toBeLessThanOrEqual(1 - proj.halfViewY + 1e-6);
          const topScreen = proj.worldToScreen(0, 0);
          const botScreen = proj.worldToScreen(PITCH_WORLD_W, PITCH_WORLD_H);
          expect(topScreen.y).toBeLessThanOrEqual(0.5);
          expect(botScreen.y).toBeGreaterThanOrEqual(vp.h - 0.5);
        }

        expect(proj.viewMinPitchX).toBeGreaterThanOrEqual(0);
        expect(proj.viewMaxPitchX).toBeLessThanOrEqual(1);
        expect(proj.viewMinPitchY).toBeGreaterThanOrEqual(0);
        expect(proj.viewMaxPitchY).toBeLessThanOrEqual(1);
        expect(proj.viewMaxPitchX).toBeGreaterThan(proj.viewMinPitchX);
        expect(proj.viewMaxPitchY).toBeGreaterThan(proj.viewMinPitchY);
      }
    }

    // Desktop 9/12 broadcast canvas sizes: action_zoom isolates < 0.68 width while wide_tv reveals wider 0.60..0.98
    for (const desktopVp of [
      { w: 910, h: 520 },
      { w: 880, h: 440 },
    ]) {
      const camDesktop = createPitchCameraState(0.5, 0.5, 1, 'action_zoom');
      stepPitchCamera(camDesktop, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 1 / 60,
        viewW: desktopVp.w,
        viewH: desktopVp.h,
        speedMult: 1,
        cameraMode: 'action_zoom',
      });
      const projDesktop = computeCameraProjection(camDesktop, desktopVp.w, desktopVp.h);
      expect(projDesktop.scaleX).toBe(projDesktop.scaleY);
      expect(projDesktop.viewMaxPitchX - projDesktop.viewMinPitchX).toBeLessThan(0.73);

      const camWide = createPitchCameraState(0.5, 0.5, 1, 'wide_tv');
      stepPitchCamera(camWide, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 1 / 60,
        viewW: desktopVp.w,
        viewH: desktopVp.h,
        speedMult: 1,
        cameraMode: 'wide_tv',
      });
      const projWide = computeCameraProjection(camWide, desktopVp.w, desktopVp.h);
      expect(projWide.scaleX).toBe(projWide.scaleY);
      expect(projWide.viewMaxPitchX - projWide.viewMinPitchX).toBeGreaterThan(
        projDesktop.viewMaxPitchX - projDesktop.viewMinPitchX,
      );
    }
  });

  it('4) snaps camera immediately without slingshot on teleport/kickoff cut (dist > 0.28)', () => {
    const cam = createPitchCameraState(0.2, 0.3, 1, 'action_zoom');
    stepPitchCamera(cam, {
      targetX: 0.2,
      targetY: 0.3,
      velX: 0,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 360,
      viewH: 210,
      speedMult: 1,
      cameraMode: 'action_zoom',
    });
    // Build some look-ahead momentum
    for (let i = 0; i < 20; i += 1) {
      stepPitchCamera(cam, {
        targetX: 0.22,
        targetY: 0.3,
        velX: 0.4,
        velY: 0,
        frameDelta: 1 / 60,
        viewW: 360,
        viewH: 210,
        speedMult: 1,
        cameraMode: 'action_zoom',
      });
    }
    expect(cam.lookAheadX).toBeGreaterThan(0.01);

    // Jump > CAMERA_TELEPORT_SNAP_DIST (0.28) to midfield kickoff
    expect(Math.hypot(0.65 - cam.lastTargetX, 0.5 - cam.lastTargetY)).toBeGreaterThan(
      CAMERA_TELEPORT_SNAP_DIST,
    );
    stepPitchCamera(cam, {
      targetX: 0.65,
      targetY: 0.5,
      velX: 0.4,
      velY: 0,
      frameDelta: 1 / 60,
      viewW: 360,
      viewH: 210,
      speedMult: 1,
      cameraMode: 'action_zoom',
    });

    expect(cam.lookAheadX).toBe(0);
    expect(cam.lookAheadY).toBe(0);
    expect(cam.focusX).toBeCloseTo(0.65, 5);
    expect(cam.focusY).toBeCloseTo(0.5, 5);
    expect(cam.x).toBeCloseTo(0.65, 5);
    expect(cam.y).toBeCloseTo(0.5, 5);

    resetPitchCamera(cam, 0.5, 0.5, 1);
    expect(cam.initialized).toBe(false);
    expect(cam.trauma).toBe(0);
  });

  it('5) enforces 1x/2x/4x speed tiers, frame-rate independent smoothing, and post-follow trauma^2 shake (0 at 4x)', () => {
    expect(resolveCameraFollowRate(1)).toBe(6.5);
    expect(resolveCameraFollowRate(2)).toBe(10.5);
    expect(resolveCameraFollowRate(4)).toBe(14.0);

    // v12.42: 1.25x larger world, v15.1 1.16x again: zooms scaled up so on-screen size stays the same
    expect(PITCH_WORLD_W).toBe(1856);
    expect(PITCH_WORLD_H).toBe(904);

    // wide_tv (default broadcast camera)
    expect(resolveTargetCamScale(1)).toBe(1.6472);
    expect(resolveTargetCamScale(1, 'long_switch')).toBe(1.4616);
    expect(resolveTargetCamScale(1, 'carry', undefined, undefined, 'wide_tv', true)).toBe(1.7864);
    expect(resolveTargetCamScale(2)).toBe(1.5776);
    expect(resolveTargetCamScale(2, 'long_switch')).toBe(1.4616);
    expect(resolveTargetCamScale(4)).toBe(1.4848);

    // action_zoom (close-up action camera)
    expect(resolveTargetCamScale(1, 'carry', undefined, undefined, 'action_zoom')).toBe(2.2736);
    expect(resolveTargetCamScale(1, 'long_switch', undefined, undefined, 'action_zoom')).toBe(2.0648);
    expect(resolveTargetCamScale(1, 'carry', undefined, undefined, 'action_zoom', true)).toBe(2.378);
    expect(resolveTargetCamScale(2, 'carry', undefined, undefined, 'action_zoom')).toBe(2.1808);
    expect(resolveTargetCamScale(4, 'carry', undefined, undefined, 'action_zoom')).toBe(1.9488);

    // Frame-rate independence: 30fps vs 144fps over 2 seconds tracking moving ball
    const runTrackingAtHz = (hz: number) => {
      const cam = createPitchCameraState(0.3, 0.5, 1);
      const dt = 1 / hz;
      const steps = hz * 2;
      let tx = 0.3;
      for (let i = 0; i <= steps; i += 1) {
        if (i > 0) tx += 0.2 * dt;
        stepPitchCamera(cam, {
          targetX: tx,
          targetY: 0.5,
          velX: i > 0 ? 0.2 : 0,
          velY: 0,
          frameDelta: dt,
          viewW: 640,
          viewH: 360,
          speedMult: 1,
        });
      }
      return cam.x;
    };
    const pos30 = runTrackingAtHz(30);
    const pos144 = runTrackingAtHz(144);
    expect(Math.abs(pos30 - pos144)).toBeLessThan(0.01);

    // Post-follow trauma^2 shake: never alters cam.x/y, 50% amplitude at 2x, 0 at 4x
    const cam1x = createPitchCameraState(0.5, 0.5, 1);
    const cam2x = createPitchCameraState(0.5, 0.5, 2);
    const cam4x = createPitchCameraState(0.5, 0.5, 4);

    addCameraTrauma(cam1x, 0.8, 1);
    addCameraTrauma(cam2x, 0.8, 2);
    addCameraTrauma(cam4x, 0.8, 4);

    expect(cam1x.trauma).toBeCloseTo(0.8, 6);
    expect(cam2x.trauma).toBeCloseTo(0.8, 6);
    expect(cam4x.trauma).toBe(0);

    stepPitchCamera(cam1x, {
      targetX: 0.5,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 0.016,
      viewW: 640,
      viewH: 360,
      speedMult: 1,
    });
    stepPitchCamera(cam2x, {
      targetX: 0.5,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 0.016,
      viewW: 640,
      viewH: 360,
      speedMult: 2,
    });
    stepPitchCamera(cam4x, {
      targetX: 0.5,
      targetY: 0.5,
      velX: 0,
      velY: 0,
      frameDelta: 0.016,
      viewW: 640,
      viewH: 360,
      speedMult: 4,
    });

    // Follow center remains cleanly locked at 0.5 without fighting shake
    expect(cam1x.x).toBeCloseTo(0.5, 6);
    expect(cam1x.y).toBeCloseTo(0.5, 6);
    expect(Math.hypot(cam1x.shakeOffsetX, cam1x.shakeOffsetY)).toBeGreaterThan(0.5);
    expect(cam2x.shakeOffsetX).toBeCloseTo(cam1x.shakeOffsetX * 0.5, 5);
    expect(cam2x.shakeOffsetY).toBeCloseTo(cam1x.shakeOffsetY * 0.5, 5);
    expect(cam4x.shakeOffsetX).toBe(0);
    expect(cam4x.shakeOffsetY).toBe(0);

    // Real-time decay clears trauma cleanly
    for (let i = 0; i < 40; i += 1) {
      stepPitchCamera(cam1x, {
        targetX: 0.5,
        targetY: 0.5,
        velX: 0,
        velY: 0,
        frameDelta: 0.05,
        viewW: 640,
        viewH: 360,
        speedMult: 1,
      });
    }
    expect(cam1x.trauma).toBe(0);
    expect(cam1x.shakeOffsetX).toBe(0);
    expect(cam1x.shakeOffsetY).toBe(0);
  });

  it('6) keeps PitchMatch2D coordinate mapping bijective and preserves Phase C guardrails', () => {
    const worldNorm = pitchNormToWorldNorm(0.25, 0.75);
    const back = worldNormToPitchNorm(worldNorm.x, worldNorm.y);
    expect(back.x).toBeCloseTo(0.25, 6);
    expect(back.y).toBeCloseTo(0.75, 6);

    expect(pitchMatch2dSrc).toContain('rtt_pitch_view_mode');
    expect(pitchMatch2dSrc).toContain('PitchSpriteSheetCache');
    expect(pitchMatch2dSrc).toContain('PitchFxPool');
    expect(pitchMatch2dSrc).toContain('stepPitchCamera');
    expect(pitchMatch2dSrc).toContain('spriteCache.dispose()');
    expect(pitchMatch2dSrc).toContain('agent.profile.isFocalPoint');
    expect(pitchMatch2dSrc).toContain('resolveDisplayPhaseLabel');
    expect(pitchMatch2dSrc.includes('backdrop-blur')).toBe(false);
    expect(pitchMatch2dSrc.includes('zoom:')).toBe(false);
  });
});
