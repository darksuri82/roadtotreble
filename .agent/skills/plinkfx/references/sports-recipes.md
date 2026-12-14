# plinkfx sports recipes (CC0 1.0)

Copied unmodified from `library/sports.ts` of plinkfx (sound definitions are CC0 1.0, see `../LICENSE-SOUNDS`).
Field meanings are in `../reference.md`. Road To Treble ports these by hand into `src/engine/pitchMatchSfxSynth.ts`.

```ts
import { def } from "./def.ts";

// Ball games and the moments around them. Each one is a single action, not a crowd bed or a tune.

export default def("sports", {
  whistle: ["Referee whistle: two sharp trills", {
    vary: 0.15,
    layers: [
      { wave: "sine", freq: 2750, vib: [26, 0.35], a: 0.012, h: 0.16, d: 0.05, shape: -3 },
      { wave: "noise", hp: 4500, a: 0.012, h: 0.16, d: 0.04, gain: 0.12 },
      { wave: "sine", freq: 3050, vib: [30, 0.3], at: 0.3, a: 0.012, h: 0.28, d: 0.06, shape: -3, gain: 0.95 },
      { wave: "noise", hp: 4500, at: 0.3, a: 0.012, h: 0.28, d: 0.05, gain: 0.12 },
    ],
  }],
  bounce: ["Ball bounces and settles", {
    vary: 0.7,
    varyG: 1.2,
    layers: [0, 0.16, 0.28, 0.37, 0.44].flatMap((at, i) => [
      { wave: "sine" as const, freq: 190 - i * 18, to: 80, curve: 2, at, a: 0.001, d: 0.055, shape: -5, gain: 1 - i * 0.16 },
      { wave: "noise" as const, bp: 1400, q: 1.2, at, a: 0.001, d: 0.018, shape: -6, gain: 0.4 - i * 0.06 },
    ]),
  }],
  "ball-kick": ["Boot strikes a ball", {
    varyF: 2,
    varyG: 1.5,
    layers: [
      { wave: "noise", hp: 1600, a: 0.001, d: 0.02, shape: -5, drive: 1 },
      { wave: "sine", freq: 140, to: 48, curve: 2, a: 0.001, d: 0.2, shape: -4, drive: 1.2 },
      { wave: "pink", lp: 1100, lpTo: 250, a: 0.001, d: 0.16, shape: -4, drive: 1.6, gain: 0.9 },
      { wave: "brown", lp: 280, a: 0.002, d: 0.22, shape: -4, gain: 0.45 },
    ],
  }],
  "net-swish": ["Ball drops through a net", {
    varyF: 2,
    layers: [
      { wave: "noise", bp: 2800, bpTo: 900, q: 0.7, a: 0.015, d: 0.32, shape: -3 },
      { wave: "pink", hp: 3500, a: 0.03, d: 0.22, shape: -3, gain: 0.35 },
      { wave: "sine", freq: 200, to: 80, at: 0.04, a: 0.001, d: 0.08, shape: -4, gain: 0.25 },
    ],
  }],
  "crowd-cheer": ["A short cheer, one burst", {
    varyF: 1,
    varyG: 0.8,
    layers: [
      { wave: "noise", formant: [730, 1090, 2440], a: 0.08, h: 0.55, d: 0.4, shape: -3, gain: 0.85 },
      { wave: "pink", bp: 450, q: 0.8, a: 0.1, h: 0.5, d: 0.35, shape: -3, gain: 0.45 },
      { wave: "noise", hp: 2200, a: 0.06, h: 0.4, d: 0.3, shape: -3, gain: 0.22 },
    ],
  }],
  racquet: ["Racquet or paddle strikes a ball", {
    vary: 0.6,
    varyF: 2,
    varyG: 1,
    layers: [
      { wave: "noise", bp: 2400, q: 1.4, a: 0.001, d: 0.012, shape: -5, gain: 0.4 },
      { wave: "modal", freq: 280, modes: [1, 2.32, 4.25, 6.63], a: 0.001, d: 0.22, shape: -3, drive: 1, gain: 1 },
      { wave: "pink", lp: 1800, lpTo: 500, a: 0.001, h: 0.02, d: 0.14, shape: -3, drive: 1.4, gain: 0.8 },
      { wave: "sine", freq: 160, to: 70, a: 0.001, d: 0.16, shape: -3, gain: 0.45 },
    ],
  }],
});
```
