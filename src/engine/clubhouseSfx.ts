/**
 * Lightweight zero-asset Web Audio retro pixel SFX synthesizer for the Clubhouse Campus.
 * Strictly obeys browser autoplay rules (AudioContext created/resumed only after user gesture)
 * and safely no-ops in headless/Vitest environments.
 */

import type { ClubhouseDrillGrade } from '../types/clubhouse';

export type FootstepSurface = 'indoor' | 'grass' | 'gravel';

class ClubhouseSfxPlayer {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, endFreq),
          now + durationSec,
        );
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.01);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  public playStep(surface: FootstepSurface): void {
    if (surface === 'indoor') {
      // Soft oak-wood tap
      this.playTone(175, 0.045, 'triangle', 0.032, 0, 110);
    } else if (surface === 'gravel') {
      // Subtle crisp pebble step
      this.playTone(290, 0.04, 'square', 0.018, 0, 140);
    } else {
      // Muted soft grass rustle
      this.playTone(125, 0.055, 'sine', 0.025, 0, 82);
    }
  }

  public playInteract(): void {
    this.playTone(523.25, 0.065, 'triangle', 0.045, 0);
    this.playTone(659.25, 0.085, 'triangle', 0.045, 0.05);
  }

  public playBubblePop(): void {
    this.playTone(587.33, 0.06, 'sine', 0.048, 0, 783.99);
    this.playTone(880, 0.09, 'triangle', 0.04, 0.055);
  }

  public playEncourageFanfare(): void {
    // Uplifting 4-note Stardew-inspired major arpeggio (C5 - E5 - G5 - C6)
    this.playTone(523.25, 0.09, 'triangle', 0.055, 0);
    this.playTone(659.25, 0.09, 'triangle', 0.055, 0.07);
    this.playTone(783.99, 0.1, 'triangle', 0.058, 0.14);
    this.playTone(1046.5, 0.22, 'triangle', 0.062, 0.21);
  }

  public playWarp(): void {
    this.playTone(392, 0.08, 'sine', 0.038, 0, 659.25);
  }

  /** Crisp retro coach whistle for drill kickoff & full-time */
  public playWhistle(): void {
    this.playTone(2580, 0.085, 'sine', 0.042, 0, 2720);
    this.playTone(2680, 0.09, 'triangle', 0.032, 0.07, 2460);
    this.playTone(2620, 0.13, 'sine', 0.038, 0.14, 2380);
  }

  /** Tactile 2.5D football kick punch (low leather thump + high crisp snap) */
  public playBallKick(): void {
    this.playTone(165, 0.07, 'triangle', 0.075, 0, 52);
    this.playTone(390, 0.038, 'square', 0.022, 0, 170);
  }

  /** Target pass / goal hit chime (sparkling gold triad on corner bullseye) */
  public playTargetHit(isGold = false): void {
    if (isGold) {
      this.playTone(783.99, 0.08, 'triangle', 0.055, 0);
      this.playTone(1046.5, 0.09, 'triangle', 0.058, 0.055);
      this.playTone(1567.98, 0.17, 'sine', 0.052, 0.11);
      return;
    }
    this.playTone(659.25, 0.075, 'triangle', 0.052, 0);
    this.playTone(987.77, 0.11, 'triangle', 0.048, 0.05);
  }

  /** Ascending combo pitch step (scales smoothly with combo streak) */
  public playComboUp(combo: number): void {
    const steps = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const idx = Math.max(0, Math.min(steps.length - 1, Math.round(combo) - 1));
    const freq = steps[idx];
    this.playTone(freq, 0.075, 'square', 0.025, 0, freq * 1.12);
    this.playTone(freq * 1.5, 0.09, 'triangle', 0.032, 0.045);
  }

  /** End-of-drill grade fanfare (S/A/B/C) */
  public playDrillGrade(grade: ClubhouseDrillGrade): void {
    if (grade === 'S') {
      this.playTone(523.25, 0.09, 'triangle', 0.056, 0);
      this.playTone(659.25, 0.09, 'triangle', 0.056, 0.07);
      this.playTone(783.99, 0.09, 'triangle', 0.058, 0.14);
      this.playTone(987.77, 0.1, 'triangle', 0.06, 0.21);
      this.playTone(1046.5, 0.26, 'sine', 0.065, 0.28);
      return;
    }
    if (grade === 'A') {
      this.playTone(523.25, 0.09, 'triangle', 0.052, 0);
      this.playTone(659.25, 0.09, 'triangle', 0.054, 0.075);
      this.playTone(783.99, 0.1, 'triangle', 0.056, 0.15);
      this.playTone(1046.5, 0.2, 'triangle', 0.058, 0.225);
      return;
    }
    if (grade === 'B') {
      this.playTone(440, 0.09, 'triangle', 0.048, 0);
      this.playTone(554.37, 0.09, 'triangle', 0.05, 0.08);
      this.playTone(659.25, 0.16, 'triangle', 0.052, 0.16);
      return;
    }
    // C grade: gentle encouraging cadence
    this.playTone(392, 0.11, 'triangle', 0.042, 0);
    this.playTone(329.63, 0.16, 'sine', 0.04, 0.1);
  }

  /** Resonant concrete stadium tunnel footstep with soft corridor echo */
  public playTunnelAmbienceStep(): void {
    this.playTone(138, 0.055, 'triangle', 0.036, 0, 88);
    this.playTone(112, 0.045, 'sine', 0.014, 0.075, 72);
  }

  /** Stadium pitch exit crowd roar (filtered noise swell + celebratory triad) */
  public playStadiumRoar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const durSec = 0.56;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durSec));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(1350, ctx.currentTime + 0.35);
      filter.Q.setValueAtTime(0.95, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.085, ctx.currentTime + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(ctx.currentTime);
      src.stop(ctx.currentTime + durSec + 0.02);
    } catch {
      // Ignore Web Audio buffer errors on restricted devices
    }
    this.playTone(392, 0.16, 'triangle', 0.04, 0.04);
    this.playTone(587.33, 0.24, 'triangle', 0.044, 0.1);
  }

  /** Taut RPG rival tension cue when speaking with an opponent star or manager in the tunnel */
  public playRivalTension(): void {
    this.playTone(196, 0.085, 'triangle', 0.048, 0, 185);
    this.playTone(293.66, 0.12, 'triangle', 0.036, 0.075, 277.18);
  }
}

export const clubhouseSfx = new ClubhouseSfxPlayer();
