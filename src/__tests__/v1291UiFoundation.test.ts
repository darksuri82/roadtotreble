import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChunkRecoveryModal, ChunkRecoveryScreen } from '../components/common/ChunkRecovery';
import { type ChunkRecoveryProps, recoverChunk } from '../components/common/lazyChunk';
import { ModalSkeleton, RankingListSkeleton, ScreenSkeleton } from '../components/common/Skeletons';
import {
  UI_SFX_MAX_GAIN,
  UI_SFX_RECIPES,
  UI_SFX_STORAGE_KEY,
  type UiSfxKind,
  uiSfxDurationMs,
} from '../engine/uiSfx';
import { classifyServiceError, describeServiceError } from '../services/serviceErrorText';
import appSrc from '../App.tsx?raw';
import headerNavSrc from '../components/common/HeaderNav.tsx?raw';
import lazyDocSrc from '../components/common/lazyDocModals.tsx?raw';
import mainSrc from '../main.tsx?raw';
import mpLeagueServiceSrc from '../services/mpLeagueService.ts?raw';
import mpServiceSrc from '../services/multiplayerService.ts?raw';
import rankingServiceSrc from '../services/globalRankingService.ts?raw';

let indexCss = '';
let indexHtml = '';
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(
    /* @vite-ignore */ ['node', 'fs'].join(':')
  );
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  indexHtml = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
});

// ── a small stand-in for the browser: one listener list, fake elements, a counting AudioContext ──

interface FakeElementInit {
  tag?: string;
  attrs?: Record<string, string>;
  classes?: string[];
  disabled?: boolean;
  parent?: FakeElement;
  size?: [number, number];
}

class FakeElement {
  tagName: string;
  attrs: Record<string, string>;
  classes: string[];
  disabled: boolean;
  parentElement: FakeElement | null;
  size: [number, number];

  constructor(init: FakeElementInit = {}) {
    this.tagName = (init.tag ?? 'div').toUpperCase();
    this.attrs = init.attrs ?? {};
    this.classes = init.classes ?? [];
    this.disabled = init.disabled ?? false;
    this.parentElement = init.parent ?? null;
    this.size = init.size ?? [0, 0];
  }
  get classList() {
    return { contains: (c: string) => this.classes.includes(c) };
  }
  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }
  hasAttribute(name: string): boolean {
    return name in this.attrs;
  }
  getBoundingClientRect() {
    return { width: this.size[0], height: this.size[1] };
  }
  matches(selector: string): boolean {
    return selector.split(',').some((part) => {
      const sel = part.trim();
      const attr = sel.match(/^([a-z]*)\[([\w-]+)(?:="([^"]*)")?\]$/);
      if (attr) {
        if (attr[1] && attr[1].toUpperCase() !== this.tagName) return false;
        return attr[3] === undefined ? attr[2] in this.attrs : this.attrs[attr[2]] === attr[3];
      }
      if (sel.startsWith('.')) return this.classes.includes(sel.slice(1));
      return sel.toUpperCase() === this.tagName;
    });
  }
  closest(selector: string): FakeElement | null {
    return this.matches(selector) ? this : (this.parentElement?.closest(selector) ?? null);
  }
  contains(other: FakeElement): boolean {
    return other === this || (other.parentElement !== null && this.contains(other.parentElement));
  }
}

function setUpBrowser(options: { storage?: Map<string, string> | 'broken'; audio?: boolean } = {}) {
  const heard: number[] = [];
  const contexts: FakeAudioContext[] = [];
  const handlers = new Map<string, (e: unknown) => void>();
  const canvases: FakeElement[] = [];
  const doc = {
    visibilityState: 'visible',
    addEventListener: (type: string, fn: (e: unknown) => void) => handlers.set(type, fn),
    removeEventListener: (type: string) => handlers.delete(type),
    querySelectorAll: () => canvases,
  };
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 48000;
    destination = {};
    constructor() {
      contexts.push(this);
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    private param() {
      return {
        value: 0,
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
        setTargetAtTime: () => {},
      };
    }
    createGain() {
      return { gain: this.param(), connect: () => {}, disconnect: () => {} };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: {
          ...this.param(),
          setValueAtTime: (hz: number) => heard.push(hz),
        },
        connect: () => {},
        start: () => {},
        stop: () => {},
        onended: null,
      };
    }
    createBiquadFilter() {
      return { type: '', frequency: this.param(), Q: this.param(), connect: () => {} };
    }
    createBuffer(_ch: number, length: number) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return { buffer: null, connect: () => {}, start: () => {}, stop: () => {} };
    }
  }
  const storage = options.storage ?? new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => {
      if (storage === 'broken') throw new Error('storage is off');
      return storage.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (storage === 'broken') throw new Error('storage is off');
      storage.set(k, v);
    },
  });
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', options.audio === false ? {} : { AudioContext: FakeAudioContext });
  const click = (el: FakeElement, isTrusted = true) => handlers.get('click')?.({ isTrusted, target: el });
  return { heard, contexts, canvases, doc, handlers, click, storage };
}

describe('v12.91 menu sound', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps every sound between 20 and 160ms, quiet, and inside one pentatonic family', () => {
    const kinds: UiSfxKind[] = ['tap', 'tab', 'open', 'close', 'confirm', 'coin', 'message', 'error', 'reveal'];
    expect(Object.keys(UI_SFX_RECIPES).sort()).toEqual([...kinds].sort());
    const pentatonic = [0, 2, 4, 7, 9]; // C D E G A
    for (const kind of kinds) {
      const ms = uiSfxDurationMs(kind);
      expect(ms, kind).toBeGreaterThanOrEqual(20);
      expect(ms, kind).toBeLessThanOrEqual(160);
      for (const tone of UI_SFX_RECIPES[kind].tones) {
        expect(tone.gain, kind).toBeLessThanOrEqual(UI_SFX_MAX_GAIN);
        const semitone = Math.round(12 * Math.log2(tone.freq / 261.63));
        expect(pentatonic, `${kind} ${tone.freq}`).toContain(((semitone % 12) + 12) % 12);
      }
    }
  });

  it('is a silent no-op without a browser and never throws', async () => {
    const sfx = await import('../engine/uiSfx');
    expect(() => {
      sfx.installUiSfx()();
      sfx.playUiSfx('coin');
      sfx.setUiSfxMuted(true);
      sfx.setUiSfxMuted(false);
    }).not.toThrow();
    expect(sfx.isUiSfxMuted()).toBe(false);
  });

  it('makes no AudioContext before the first real tap, then sounds the control that was pressed', async () => {
    const b = setUpBrowser();
    const sfx = await import('../engine/uiSfx');
    sfx.installUiSfx();
    sfx.playUiSfx('message');
    b.click(new FakeElement({ tag: 'button' }), false); // a scripted click is not a gesture
    expect(b.contexts).toHaveLength(0);
    expect(b.heard).toEqual([]);

    b.click(new FakeElement({ tag: 'button' }));
    expect(b.contexts).toHaveLength(1);
    expect(b.heard).toEqual([UI_SFX_RECIPES.tap.tones[0].freq]);
  });

  it('reads the kind from the control: tab, close, data-sfx, disabled and none', async () => {
    setUpBrowser();
    const { resolveClickSfx } = await import('../engine/uiSfx');
    const kind = (init: FakeElementInit) => resolveClickSfx(new FakeElement(init) as unknown as Element);
    expect(kind({ tag: 'button' })).toBe('tap');
    expect(kind({ tag: 'button', attrs: { role: 'tab' } })).toBe('tab');
    expect(kind({ tag: 'button', attrs: { 'aria-label': '닫기' } })).toBe('close');
    expect(kind({ tag: 'button', attrs: { 'data-sfx': 'coin' } })).toBe('coin');
    expect(kind({ tag: 'button', attrs: { 'data-sfx': 'none' } })).toBeNull();
    expect(kind({ tag: 'button', disabled: true })).toBeNull();
    expect(kind({ tag: 'button', attrs: { 'aria-disabled': 'true' } })).toBeNull();
    expect(kind({ tag: 'a', attrs: { href: '#' } })).toBe('tap');
    expect(kind({ tag: 'p' })).toBeNull();
    const button = new FakeElement({ tag: 'button' });
    expect(resolveClickSfx(new FakeElement({ tag: 'span', parent: button }) as unknown as Element)).toBe('tap');
    const quiet = new FakeElement({ attrs: { 'data-sfx-scope': 'off' } });
    expect(kind({ tag: 'button', parent: quiet })).toBeNull();
  });

  it('stays silent inside the 2D match and the clubhouse, not in a window over them or on the title', async () => {
    const b = setUpBrowser();
    const { resolveClickSfx } = await import('../engine/uiSfx');
    const inside = (parent: FakeElement) =>
      resolveClickSfx(new FakeElement({ tag: 'button', parent }) as unknown as Element);
    const main = new FakeElement({ tag: 'main' });
    const header = new FakeElement({ tag: 'header' });

    const match = new FakeElement({ classes: ['modal-backdrop'], parent: main });
    b.canvases.push(new FakeElement({ tag: 'canvas', parent: match, size: [330, 235] }));
    expect(inside(match)).toBeNull();
    expect(inside(new FakeElement({ classes: ['modal-backdrop'], parent: match }))).toBeNull();
    expect(inside(header)).toBe('tap');

    b.canvases.length = 0;
    b.canvases.push(new FakeElement({ tag: 'canvas', parent: main, size: [330, 300] })); // the clubhouse
    expect(inside(main)).toBeNull();
    expect(inside(new FakeElement({ classes: ['modal-backdrop'], parent: main }))).toBe('tap');

    b.canvases.length = 0;
    b.canvases.push(
      new FakeElement({ tag: 'canvas', classes: ['pixel-crisp'], parent: main, size: [310, 120] }),
      new FakeElement({ tag: 'canvas', parent: main, size: [56, 56] }),
    );
    expect(inside(main)).toBe('tap');
  });

  it('lets a sound asked for by name take over the automatic tap, and drops a double tap', async () => {
    const b = setUpBrowser();
    const sfx = await import('../engine/uiSfx');
    sfx.installUiSfx();
    const button = new FakeElement({ tag: 'button' });
    b.click(button);
    b.click(button);
    expect(b.heard).toHaveLength(1);
    sfx.playUiSfx('coin');
    b.click(button); // within the coin: the tap does not cut it
    expect(b.heard).toEqual([523.25, ...UI_SFX_RECIPES.coin.tones.map((t) => t.freq)]);
  });

  it('remembers the mute switch, tells its listeners and survives a browser without storage', async () => {
    const b = setUpBrowser();
    const sfx = await import('../engine/uiSfx');
    sfx.installUiSfx();
    const seen: boolean[] = [];
    const stop = sfx.subscribeUiSfx(() => seen.push(sfx.isUiSfxMuted()));
    sfx.setUiSfxMuted(true);
    expect((b.storage as Map<string, string>).get(UI_SFX_STORAGE_KEY)).toBe('1');
    b.click(new FakeElement({ tag: 'button' }));
    sfx.playUiSfx('reveal');
    expect(b.heard).toEqual([]);
    expect(b.contexts).toHaveLength(0);
    sfx.setUiSfxMuted(false);
    sfx.playUiSfx('confirm'); // turned back on inside a tap: it answers at once
    expect(b.heard.length).toBeGreaterThan(0);
    stop();
    sfx.setUiSfxMuted(true);
    expect(seen).toEqual([true, false]);

    vi.resetModules();
    setUpBrowser({ storage: 'broken' });
    const again = await import('../engine/uiSfx');
    expect(again.isUiSfxMuted()).toBe(false);
    expect(() => again.setUiSfxMuted(true)).not.toThrow();
    expect(again.isUiSfxMuted()).toBe(true);
  });

  it('sleeps while the page is hidden and works without Web Audio', async () => {
    const b = setUpBrowser();
    const sfx = await import('../engine/uiSfx');
    sfx.installUiSfx();
    b.click(new FakeElement({ tag: 'button' }));
    b.doc.visibilityState = 'hidden';
    b.handlers.get('visibilitychange')?.({});
    expect(b.contexts[0].state).toBe('suspended');
    const before = b.heard.length;
    sfx.playUiSfx('message');
    expect(b.heard).toHaveLength(before);

    vi.resetModules();
    const old = setUpBrowser({ audio: false });
    const noAudio = await import('../engine/uiSfx');
    noAudio.installUiSfx();
    expect(() => old.click(new FakeElement({ tag: 'button' }))).not.toThrow();
  });

  it('is installed once at start-up and has its switch in the header', () => {
    expect(mainSrc).toContain('installUiSfx();');
    expect(headerNavSrc).toContain('id="toggle-ui-sfx-btn"');
    expect(headerNavSrc).toContain("aria-label={sfxMuted ? '화면 소리 켜기' : '화면 소리 끄기'}");
    expect(headerNavSrc).toContain('aria-pressed={!sfxMuted}');
    expect(headerNavSrc).toContain('data-sfx="none"');
  });
});

describe('v12.91 a screen file that does not load', () => {
  type Props = { onClose: () => void };
  const Recovery = ({ status, target }: ChunkRecoveryProps<Props>) =>
    createElement('p', { 'data-has-close': typeof target.onClose }, status);

  it('turns a failed import into a card in that place instead of an app error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const load = vi.fn<() => Promise<{ default: () => null }>>().mockRejectedValue(new Error('404'));
    const mod = await recoverChunk<Props>(load, Recovery);
    expect(renderToStaticMarkup(createElement(mod.default, { onClose: () => {} }))).toBe(
      '<p data-has-close="function">failed</p>',
    );
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('passes a file that loads straight through', async () => {
    const Screen = () => createElement('b', null, 'ok');
    const mod = await recoverChunk<object>(() => Promise.resolve({ default: Screen }), () => null);
    expect(mod.default).toBe(Screen);
  });

  it('offers retry, reload and a way out, and says what a new release needs', () => {
    const modal = renderToStaticMarkup(
      createElement(ChunkRecoveryModal, { title: '패치노트', onClose: () => {}, onRetry: () => {}, busy: false }),
    );
    for (const text of ['다시 시도', '새로고침', 'aria-label="닫기"', '새 버전']) expect(modal).toContain(text);
    expect(modal).toMatch(/modal-backdrop[^>]*>.*modal-panel/);
    const screen = renderToStaticMarkup(
      createElement(ChunkRecoveryScreen, { onLeave: () => {}, onRetry: () => {}, busy: true }),
    );
    expect(screen).toContain('나가기');
    expect(screen).toContain('불러오는 중');
  });

  it('covers every lazy screen of the app and both document windows', () => {
    expect(appSrc.match(/= lazy\(\(\) =>\n {2}recoverChunk\(/g)).toHaveLength(4);
    expect(lazyDocSrc.match(/= lazy\(\(\) =>\n {2}recoverChunk</g)).toHaveLength(2);
    expect(lazyDocSrc).not.toContain('fallback={null}');
  });
});

describe('v12.91 placeholders, the veil and the first screen', () => {
  it('draws placeholders in the shape of the screen, with a close button that works in a window', () => {
    for (const shape of ['cards', 'lobby', 'versus', 'pitch', 'dashboard'] as const) {
      const html = renderToStaticMarkup(createElement(ScreenSkeleton, { shape }));
      expect(html, shape).toContain('skeleton-line');
      expect(html, shape).toContain('aria-busy="true"');
    }
    expect(renderToStaticMarkup(createElement(RankingListSkeleton)).match(/h-20/g)).toHaveLength(5);
    const modal = renderToStaticMarkup(createElement(ModalSkeleton, { title: '패치노트', onClose: () => {} }));
    expect(modal).toContain('aria-label="닫기"');
    expect(modal).toContain('패치노트');
  });

  it('lifts the veil with opacity only in 160ms, takes no taps, and is gone with reduced motion', () => {
    const veil = indexCss.match(/\.screen-veil \{([^}]*)\}/)?.[1] ?? '';
    expect(veil).toContain('pointer-events: none;');
    expect(veil).toContain('animation: rttVeilOut 160ms ease-out;');
    expect(veil).not.toMatch(/transform|scale/);
    expect(indexCss).toMatch(/@keyframes rttVeilOut \{\s*from \{\s*opacity: 1;\s*\}\s*\}/);
    expect(indexCss.slice(indexCss.lastIndexOf('@media (prefers-reduced-motion: reduce)'))).toMatch(
      /\.screen-veil \{\s*display: none;/,
    );
    expect(appSrc).toContain('<ScreenVeil');
  });

  it('stops the spinner and the endless card glows with reduced motion', () => {
    const start = indexCss.indexOf('@media (prefers-reduced-motion: reduce) {\n  .hero-pixel-twinkle');
    const reduced = indexCss.slice(start, indexCss.indexOf('\n}\n', start));
    for (const cls of ['.animate-spin', '.skeleton-in', '.card-legend-glow', '.card-superstar-glow', '.card-premonition-aura']) {
      expect(reduced).toContain(cls);
    }
  });

  it('paints a boot screen before the script, with a reload when the script fails', () => {
    const root = indexHtml.slice(indexHtml.indexOf('<div id="root">'), indexHtml.indexOf('src="/src/main.tsx"'));
    expect(root).toContain('id="boot"');
    expect(root).toContain('<svg');
    expect(root).toContain('다시 불러오기');
    expect(indexHtml).toContain('background-color: #090d13;');
    expect(indexHtml).toContain('prefers-reduced-motion: reduce');
    // the failure listener stands before the game's script, and the font sheet does not hold back the paint
    expect(indexHtml.indexOf("'boot-fail'")).toBeLessThan(indexHtml.indexOf('src="/src/main.tsx"'));
    expect(indexHtml).toMatch(/media="print"\s+onload="this\.media = 'all'"/);
  });
});

describe('v12.91 server errors in Korean', () => {
  it('sorts the errors a player can meet', () => {
    expect(classifyServiceError({ message: 'TypeError: Failed to fetch' })).toBe('offline');
    expect(classifyServiceError(new TypeError('Load failed'))).toBe('offline');
    expect(classifyServiceError({ code: '57014', message: 'canceling statement due to statement timeout' })).toBe('timeout');
    expect(classifyServiceError({ code: '42501', message: 'new row violates row-level security policy' })).toBe('denied');
    expect(classifyServiceError({ code: '42P01', message: 'relation "mp_rooms" does not exist' })).toBe('not_ready');
    expect(classifyServiceError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })).toBe('gone');
    expect(classifyServiceError({ message: 'something odd' })).toBe('other');
  });

  it('never lets the original English through', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const err of [
      { message: 'TypeError: Failed to fetch' },
      { code: '42501', message: 'permission denied for table mp_rooms' },
      { code: '42P01', message: 'relation "mp_rooms" does not exist' },
      { code: 'PGRST116', message: 'no rows' },
      { message: 'duplicate key value violates unique constraint' },
      'plain text',
    ]) {
      expect(describeServiceError(err, '방을 만들지 못했습니다.')).not.toMatch(/[A-Za-z]/);
    }
    expect(describeServiceError(null, '방을 만들지 못했습니다.')).toBe('방을 만들지 못했습니다.');
    expect(describeServiceError(new Error('방이 가득 찼습니다.'), '실패')).toBe('방이 가득 찼습니다.');
    warn.mockRestore();
  });

  it('keeps library and database words out of the three online services', () => {
    for (const src of [mpServiceSrc, mpLeagueServiceSrc, rankingServiceSrc]) {
      // Korean lines that also say Supabase, SQL or a table name
      expect(src).not.toMatch(/'[^'\n]*(?:Supabase|SQL|mp_rooms)[^'\n]*[가-힣][^'\n]*'/);
      expect(src).not.toMatch(/error: (?:\w+\.)*(?:error|err)\.message/);
    }
  });
});
