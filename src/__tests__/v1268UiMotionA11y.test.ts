import { beforeAll, describe, expect, it } from 'vitest';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import appSrc from '../App.tsx?raw';
import headerNavSrc from '../components/common/HeaderNav.tsx?raw';
import titleScreenSrc from '../components/setup/TitleScreen.tsx?raw';
import modalA11ySrc from '../hooks/useGlobalModalA11y.ts?raw';
import saleModalSrc from '../components/dynasty/OffseasonPlayerSaleModal.tsx?raw';
import fastSimSrc from '../components/league/FastSimModal.tsx?raw';
import transferModalSrc from '../components/transfer/TransferMarketModal.tsx?raw';
import liveBroadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import tacticsPanelSrc from '../components/tactics/PlayerTacticsPanel.tsx?raw';
import pitch2dSrc from '../components/league/PitchMatch2D.tsx?raw';
import {
  COUNTER_OFFER_MAX_MARKUP_PCT,
  evaluateTransferNegotiation,
  getMaxCounterOfferPriceM,
} from '../engine/cashTransferEngine';
import { ALL_CLUBS_WITH_LEAGUE } from '../engine/dataLoader';
import { formatEuroM } from '../utils/numberFormat';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';
import type { Player } from '../types/player';

const COMPONENT_SOURCES = import.meta.glob<string>('../components/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

// Vitest blanks CSS imports (even `?raw`), so the stylesheet is read from disk.
let indexCss = '';
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(
    /* @vite-ignore */ ['node', 'fs'].join(':')
  );
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** WCAG relative luminance contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('v12.68.0 motion and focus', () => {
  it('animates only named properties and keeps a visible focus ring', () => {
    const offenders: string[] = [];
    for (const [path, src] of Object.entries(COMPONENT_SOURCES)) {
      if (/\btransition-all\b/.test(src)) offenders.push(`${path}: transition-all`);
      for (const m of src.matchAll(/className=(?:"[^"]*"|\{`[^`]*`\})/g)) {
        if (/\boutline-none\b/.test(m[0]) && !/focus-visible:/.test(m[0])) {
          offenders.push(`${path}: outline-none without focus-visible`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('presses at 0.97 over 120ms and switches it off for reduced motion', () => {
    expect(indexCss).toContain('--rtt-motion-press: 120ms;');
    // v12.76 a button presses at 0.97; a whole card that is a tap target only dips (0.99)
    expect(indexCss).toMatch(/button:not\(:disabled\):active \{\s*scale: 0\.97;/);
    expect(indexCss).toMatch(/\[role="button"\]:active \{\s*scale: 0\.99;/);
    const reduced = indexCss.slice(indexCss.indexOf('@media (prefers-reduced-motion: reduce) {\n  .hero-pixel-twinkle'));
    expect(reduced).toMatch(/\[role="button"\]:active \{\s*scale: 1;/);
    expect(indexCss).not.toMatch(/\bzoom\s*:/);
    expect(indexCss).not.toMatch(/backdrop-filter|backdrop-blur/);
  });

  it('lifts muted text to WCAG AA on the navy panel without touching the tone', () => {
    const slate500 = indexCss.match(/\.text-slate-500 \{\s*color: (#[0-9a-f]{6});/)?.[1];
    const slate600 = indexCss.match(/\.text-slate-600 \{\s*color: (#[0-9a-f]{6});/)?.[1];
    expect(slate500).toBeDefined();
    expect(slate600).toBeDefined();
    expect(contrast(slate500!, '#0e141d')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(slate600!, '#0e141d')).toBeGreaterThanOrEqual(4.0);
    // slate-600 stays dimmer than slate-500
    expect(contrast(slate600!, '#0e141d')).toBeLessThan(contrast(slate500!, '#0e141d'));
  });

  it('gives compact controls an enlarged tap area without changing layout (v12.76: touch only, no spill onto neighbours)', () => {
    expect(indexCss).toMatch(/\.modal-close::after \{[^}]*width: 2\.25rem;[^}]*height: 2\.25rem;/);
    expect(indexCss).toMatch(/\.hit-40::after \{[^}]*max\(100%, 32px\)/);
    expect(indexCss).toMatch(/@media \(pointer: coarse\) \{\s*\.hit-40::after/);
    expect(COMPONENT_SOURCES['../components/common/InfoHelpButton.tsx']).toContain('hit-40 inline-flex');
  });

  it('mounts one focus / Escape contract for every modal at the app root', () => {
    expect(appSrc).toContain('useGlobalModalA11y();');
    // focus in, Tab trap, focus back
    expect(modalA11ySrc).toContain("panel.focus({ preventScroll: true })");
    expect(modalA11ySrc).toContain("e.key === 'Tab'");
    expect(modalA11ySrc).toContain('entry.restore.focus({ preventScroll: true })');
    // Escape only falls back when nothing else handled it, and never from a text field
    expect(modalA11ySrc).toContain('e.defaultPrevented || escChanged || !pressed.isConnected');
    expect(modalA11ySrc).toContain("target.tagName === 'INPUT'");
    expect(modalA11ySrc).toContain('button[aria-label="닫기"]:not([disabled])');
    // a decision modal without a close control is left alone
    expect(modalA11ySrc).toContain('findModalCloseControl(pressed)?.click()');
  });
});

describe('v12.68.0 no fake waits', () => {
  it('shows the sale market check briefly instead of a 3-second wait', () => {
    const wait = Number(saleModalSrc.match(/const LISTING_WAIT_MS = (\d+);/)?.[1]);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(600);
  });

  it('paints a processing state before running the whole season at once', () => {
    expect(fastSimSrc).toContain("{instantBusy ? '처리 중…' : '즉시 완료'}");
    expect(fastSimSrc).toMatch(/setInstantBusy\(true\);\s*window\.requestAnimationFrame\(\(\) => \{\s*window\.requestAnimationFrame/);
    expect(fastSimSrc).toContain('disabled={blockedByPopup || instantBusy}');
  });
});

describe('v12.68.0 transfer screen', () => {
  const clubEntry = ALL_CLUBS_WITH_LEAGUE.find((c) => c.club.id) ?? ALL_CLUBS_WITH_LEAGUE[0];
  const player: Player = {
    id: 'v1268-target',
    name: 'Test Target',
    position: 'MF',
    mainPositions: ['CM'],
    secondaryPositions: [],
    ovr: 82,
    att: 76,
    mid: 82,
    def: 70,
    stamina: 82,
    age: 26,
    club: clubEntry.club.name,
    leagueId: clubEntry.leagueId,
    nationality: 'England',
    nationalityCode: 'GB',
    playstyles: [],
    scoutNote: '',
    isLegend: false,
  } as Player;

  it('never lets a counter-offer go above the price the budget filter assumed', () => {
    const rng = seededRng(1268);
    let counters = 0;
    for (const asking of [3, 9, 24, 50, 59, 87, 140, 222]) {
      const cap = getMaxCounterOfferPriceM(asking);
      expect(cap).toBeLessThanOrEqual(Math.round(Math.max(3, asking) * (1 + COUNTER_OFFER_MAX_MARKUP_PCT / 100)) + 1);
      for (const ratio of [0.85, 0.95, 1, 1.05, 1.12]) {
        for (const isWinter of [true, false]) {
          for (const clubRank of [1, 8, 18]) {
            const res = evaluateTransferNegotiation({
              player,
              club: clubEntry.club,
              clubRank,
              leagueSize: 20,
              isStarter: clubRank < 10,
              isWinter,
              askingPriceM: asking,
              offeredPriceM: asking * ratio,
              rng,
            });
            if (res.outcome === 'counter') {
              counters += 1;
              expect(res.counterPriceM!).toBeLessThanOrEqual(cap);
            }
          }
        }
      }
    }
    expect(counters).toBeGreaterThan(10);
    expect(getMaxCounterOfferPriceM(59)).toBe(71);
    expect(getMaxCounterOfferPriceM(50)).toBe(60);
  });

  it('filters "within my budget" by the worst counter-offer and counts used/limit everywhere', () => {
    expect(transferModalSrc).toContain('getMaxCounterOfferPriceM(row.askingPriceM) > maxBudget');
    expect(transferModalSrc).toContain('예산 이내 · 역제안 포함');
    expect(transferModalSrc).not.toContain('남은 영입');
    expect(transferModalSrc).toContain('{winterUsedAcquisitions}/{tm.maxAttempts}건');
    expect(transferModalSrc).toContain('{loansSignedCount}/{ffpPolicy.maxLoans}건');
  });

  it('writes money one way, with a real minus in front of the euro sign', () => {
    expect(formatEuroM(-202)).toBe('\u2212€202M');
    expect(formatEuroM(33)).toBe('€33M');
    expect(formatEuroM(0)).toBe('€0M');
    expect(formatEuroM(-0.02)).toBe('€0M');
    expect(formatEuroM(12.34)).toBe('€12.3M');
    expect(formatEuroM(-1.25)).toBe('\u2212€1.3M');
    for (const [path, src] of Object.entries(COMPONENT_SOURCES)) {
      // balance-after previews (which can go below zero) go through the formatter
      expect(src, path).not.toMatch(/€\{[^}]*[aA]fter[^}]*\}M/);
    }
  });
});

describe('v12.68.0 match screen and rules on hint text', () => {
  it('folds the counter-tactic banner into a small chip that opens on tap', () => {
    expect(liveBroadcastSrc).toContain('파훼 · {TACTICS[activePreMatchCounter.originalTactic]');
    expect(liveBroadcastSrc).toContain('aria-expanded={counterChipOpen}');
    expect(liveBroadcastSrc).not.toContain('<span className="truncate">{activePreMatchCounter.headline}</span>');
    expect(systemGuideSrc).toContain('파훼 칩</strong>(누르면 상세)');
  });

  it('starts the second half at the top of the broadcast', () => {
    expect(liveBroadcastSrc).toContain('ref={broadcastScrollRef}');
    expect(liveBroadcastSrc).toMatch(/firstHalfStarters: firstHalfStartersRef\.current,\s*\}\);\s*const scrollEl = broadcastScrollRef\.current;\s*if \(scrollEl\) scrollEl\.scrollTop = 0;/);
  });

  it('fades the radar on a continuous curve as the ball nears it', () => {
    expect(pitch2dSrc).not.toContain('ballNearRadar');
    expect(pitch2dSrc).toContain('rctx.globalAlpha = 0.28 + 0.64 * radarFade;');
  });

  it('keeps the long role-synergy hint in the ? tooltip, not on the screen', () => {
    expect(tacticsPanelSrc).not.toContain('현재 배정된 역할 간 공간 충돌이 없습니다.');
    expect(tacticsPanelSrc).toContain('공간 충돌 없음');
    expect(tacticsPanelSrc).toContain('title="역할 조합 · 공간 진단"');
  });
});

describe('v12.68.0 lighter start-up', () => {
  it('loads multiplayer, dream match, story and the long text screens on first open', () => {
    for (const name of ['MultiplayerArena', 'DreamMatchArena', 'StoryModeHub', 'StorySetupScreen']) {
      expect(appSrc).toContain(`const ${name} = lazy(() =>`);
      expect(appSrc).not.toContain(`import { ${name} }`);
    }
    expect(appSrc).toContain('<Suspense fallback={<ScreenLoadingFallback />}>');
    for (const src of [headerNavSrc, titleScreenSrc]) {
      expect(src).toContain('<LazySystemGuideModal');
      expect(src).toContain('<LazyPatchNotesModal');
      expect(src).not.toMatch(/import \{ (SystemGuideModal|PatchNotesModal) \}/);
    }
  });
});

describe('v12.68.0 release', () => {
  it('ships v12.68.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.68.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.67.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.68.0"')).toBe(isInReleaseWindow('v12.68.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.63.0"'); // rolled off with v12.68.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['역제안', 'Esc', '파훼']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('역제안까지 계산한 예산 (v12.68)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.68.0: 역제안까지 계산한 예산 필터'),
      tutorialSrc.indexOf('v12.67.0: 실제 소속 그대로'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
