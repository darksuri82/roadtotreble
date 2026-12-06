/**
 * Lightweight zero-asset Web Audio retro pixel SFX synthesizer for the Clubhouse Campus.
 * Strictly obeys browser autoplay rules (AudioContext created/resumed only after user gesture)
 * and safely no-ops in headless/Vitest environments.
 */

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
}

export const clubhouseSfx = new ClubhouseSfxPlayer();
