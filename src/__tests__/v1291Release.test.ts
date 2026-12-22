import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import css from '../index.css?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

const componentSources = import.meta.glob('../components/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** The match pitch keeps its own look and is outside this release. */
const PITCH_FILE = 'PitchMatch2D.tsx';

describe('v12.91.0 release', () => {
  it('patch notes and the What\'s New window', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((note) => note.version === 'v12.91.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.90.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.91.0"')).toBe(isInReleaseWindow('v12.91.0'));
    expect(whatsNewSrc).not.toContain('version="v12.86.0"'); // rolled off with v12.91.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);

    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b|`/);
    for (const w of ['감독 핸드폰', '큰 경기', '화면 소리', '사기', '가이드북']) expect(note).toContain(w);
  });

  it('the guide and the tutorial explain the phone, the big-match scenes and the screen sounds', () => {
    for (const src of [systemGuideSrc, tutorialSrc]) expect(src).toContain('핸드폰');
    expect(systemGuideSrc).toContain('화면 소리');
  });

  it('no screen brings back the banned decoration', () => {
    const offenders: string[] = [];
    for (const [path, src] of Object.entries(componentSources)) {
      if (path.endsWith(PITCH_FILE)) continue;
      for (const [name, re] of [
        ['neon glow', /shadow-\[0_0_/],
        ['blur', /backdrop-blur/],
        ['transition-all', /transition-all/],
        ['css zoom', /[{\s;"'`]zoom:/],
        ['rainbow gradient', /from-(?:fuchsia|pink|rose|violet|purple)-\d+[^"'`]*via-(?:cyan|sky|amber|yellow|emerald)-\d+/],
      ] as const) {
        if (re.test(src)) offenders.push(`${path}: ${name}`);
      }
    }
    expect(offenders).toEqual([]);
    expect(css).not.toContain('backdrop-filter');
  });

  it('the first paint shows a screen, not an empty page', () => {
    expect(indexHtml).toContain('id="root"');
    expect(indexHtml).toMatch(/다시 불러오기/);
  });
});
