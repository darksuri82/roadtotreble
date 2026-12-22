import { beforeAll, describe, expect, it } from 'vitest';
import broadcastSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import quickRefSrc from '../components/league/LiveTouchlineQuickRef.tsx?raw';
import segmentedTabsSrc from '../components/common/SegmentedTabs.tsx?raw';
import bottomSheetSrc from '../components/common/BottomSheet.tsx?raw';
import refTagChipsSrc from '../components/tactics/RefTagChips.tsx?raw';
import cycleDiagramSrc from '../components/tactics/TacticCycleDiagram.tsx?raw';
import effectsGuideSrc from '../components/tactics/ManagerTacticsEffectsGuide.tsx?raw';
import reportCardSrc from '../components/tactics/PostMatchTacticsReportCard.tsx?raw';
import seasonDashboardSrc from '../components/league/SeasonDashboard.tsx?raw';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import { WHATS_NEW_HIGHLIGHT_RANGE, WHATS_NEW_MAX_UPDATES, WHATS_NEW_TAB_COUNT } from '../components/common/WhatsNewModal';
import { stripCardName } from '../components/league/LiveStarterStrip';
import { TEMPO_REFERENCE } from '../components/tactics/touchlineReference';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import { computeInterventionImpacts, diffTouchlineInterventions } from '../engine/interventionImpactEngine';
import { restampScoreLines, sortRecordEvents } from '../engine/matchScoreLines';
import { listNarrativeTemplates, narrateInterventionMoment } from '../engine/touchlineNarrativeEngine';
import type { NarrativeLead } from '../engine/touchlineNarrativeEngine';
import type { LiveInterventionKind, MatchEvent } from '../types/league';
import type { InterventionImpactItem } from '../types/tactics';
import { josa } from '../utils/josa';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

// Vitest blanks CSS imports (even `?raw`), so the stylesheet is read from disk.
let indexCss = '';
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(
    /* @vite-ignore */ ['node', 'fs'].join(':')
  );
  indexCss = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

const HOME = 'home';
const AWAY = 'away';

function ev(partial: Partial<MatchEvent> & Pick<MatchEvent, 'minute' | 'type' | 'teamId'>): MatchEvent {
  return { half: partial.minute > 45 ? 2 : 1, description: '', ...partial } as MatchEvent;
}

function item(over: Partial<InterventionImpactItem> & { kinds: LiveInterventionKind[]; labels: string[] }): InterventionImpactItem {
  return {
    minute: 62,
    windowBefore: 15,
    windowAfter: 15,
    chancesForBefore: 2,
    chancesAgainstBefore: 3,
    chancesForAfter: 2,
    chancesAgainstAfter: 2,
    goalsForBefore: 0,
    goalsAgainstBefore: 0,
    goalsForAfter: 0,
    goalsAgainstAfter: 0,
    swing: 0,
    ...over,
  };
}

/** a call of each kind, as the touchline log labels it */
function callFor(lead: NarrativeLead, name: string): Pick<InterventionImpactItem, 'kinds' | 'labels'> & Partial<InterventionImpactItem> {
  switch (lead) {
    case 'all_out':
      return { kinds: ['tempo'], labels: ['총공세'] };
    case 'park':
      return { kinds: ['tempo'], labels: ['잠그기'] };
    case 'balanced':
      return { kinds: ['tempo'], labels: ['균형'] };
    case 'mark':
      return { kinds: ['mark'], labels: [`${name} 마크`], mark: { targetName: name, targetGoalsAfter: 0, targetChancesAfter: 1 } };
    case 'mark_off':
      return { kinds: ['mark'], labels: ['마크 해제'] };
    case 'sub':
      return { kinds: ['sub'], labels: [`${josa(name, '이/가')} 투입`], joker: { playerName: name, goals: 0, assists: 0 } };
    case 'focus':
      return { kinds: ['focus'], labels: ['측면 지시'] };
    case 'focus_off':
      return { kinds: ['focus'], labels: ['지시 해제'] };
    case 'encourage':
      return { kinds: ['encourage'], labels: ['투지 요구'] };
    case 'role':
      return { kinds: ['role'], labels: [`${name} 앵커`] };
  }
}

const LEADS: NarrativeLead[] = ['all_out', 'park', 'balanced', 'mark', 'mark_off', 'sub', 'focus', 'focus_off', 'encourage', 'role'];
// made-up names: a vowel ending, a ㄴ ending and a ㄹ ending (으로/로 differs for ㄹ)
const NAMES = ['하루', '도윤', '한결'];

function everyHeadline(): { lead: NarrativeLead; headline: string; name: string }[] {
  const out: { lead: NarrativeLead; headline: string; name: string }[] = [];
  for (const lead of LEADS) {
    for (const name of NAMES) {
      for (const [sf, sa] of [[0, 1], [0, 0], [1, 1], [1, 0], [3, 0], [undefined, undefined]] as const) {
        for (const [gf, ga] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]] as const) {
          for (const swing of [-1.2, 0, 1.4]) {
            for (const joker of [null, { goals: 1, assists: 0 }, { goals: 0, assists: 1 }, { goals: 2, assists: 0 }]) {
              for (const markGoals of [0, 1]) {
                const base = callFor(lead, name);
                const it = item({
                  ...base,
                  minute: 50 + ((gf * 7 + ga * 3 + Math.round(swing * 10)) % 30),
                  scoreForAt: sf,
                  scoreAgainstAt: sa,
                  goalsForAfter: gf,
                  goalsAgainstAfter: ga,
                  chancesForAfter: swing > 0 ? 5 : 1,
                  chancesAgainstAfter: swing > 0 ? 1 : 4,
                  swing,
                  ...(base.joker && joker ? { joker: { playerName: name, ...joker } } : {}),
                  ...(base.mark ? { mark: { ...base.mark, targetGoalsAfter: markGoals } } : {}),
                });
                out.push({ lead, name, headline: narrateInterventionMoment(it).headline });
              }
            }
          }
        }
      }
    }
  }
  return out;
}

describe('v12.83 score lines follow the goals the record holds', () => {
  it('1) a live-resolved record: the half-time and full-time lines are rewritten with the pitch goals', () => {
    const events = [
      ev({ minute: 12, type: 'goal', teamId: HOME }),
      ev({ minute: 45, type: 'halftime', teamId: '', description: '전반 종료 (FUD 3 - 0 CRY)' }),
      ev({ minute: 70, type: 'goal', teamId: AWAY }),
      ev({ minute: 90, type: 'fulltime', teamId: '', description: '경기 종료! 최종 스코어 FUD 6 - 0 CRY.' }),
    ];
    const out = restampScoreLines(events, HOME, AWAY);
    expect(out[1].description).toBe('전반 종료 (FUD 1 - 0 CRY)');
    expect(out[3].description).toBe('경기 종료! 최종 스코어 FUD 1 - 1 CRY.');
    // the input is left as it was
    expect(events[3].description).toContain('6 - 0');
  });

  it('2) an own goal counts for the side on the board; a record already in step comes back unchanged', () => {
    const events = [
      ev({ minute: 30, type: 'goal', teamId: AWAY, isOwnGoal: true }),
      ev({ minute: 90, type: 'fulltime', teamId: '', description: '경기 종료! 최종 스코어 A 0 - 1 B.' }),
    ];
    expect(restampScoreLines(events, HOME, AWAY)).toBe(events);
    // extra-time lines are never touched
    const et = [ev({ minute: 120, type: 'fulltime', teamId: '', description: '연장 종료 (A 2 - 2 B)' })];
    expect(restampScoreLines(et, HOME, AWAY)).toBe(et);
  });

  it('3) a goal in added time is listed before its half\'s whistle', () => {
    const sorted = sortRecordEvents([
      ev({ minute: 45, type: 'halftime', teamId: '' }),
      ev({ minute: 45, type: 'goal', teamId: HOME, addedMinute: 2 }),
      ev({ minute: 40, type: 'chance', teamId: AWAY }),
    ]);
    expect(sorted.map((e) => e.type)).toEqual(['chance', 'goal', 'halftime']);
  });

  it('4) the merge, the broadcast and both match screens restamp', async () => {
    const merge = (await import('../engine/liveResolveMerge.ts?raw')).default;
    const detail = (await import('../components/common/MatchDetailModal.tsx?raw')).default;
    const report = (await import('../components/league/MatchReportPanel.tsx?raw')).default;
    for (const src of [merge, detail, report, broadcastSrc]) expect(src).toContain('restampScoreLines(');
  });
});

describe('v12.83 the touchline moments read as headlines', () => {
  it('5) trailing 0-1 at 62\', all-out, one goal after: the comeback line, good tone, the score in the headline', () => {
    const story = narrateInterventionMoment(
      item({ kinds: ['tempo'], labels: ['총공세'], scoreForAt: 0, scoreAgainstAt: 1, goalsForAfter: 1, chancesForAfter: 5, swing: 1.4 }),
    );
    expect(story.lead).toBe('all_out');
    expect(story.situation).toBe('trailing');
    expect(story.outcome).toBe('turned');
    expect(story.tone).toBe('good');
    expect(story.minuteInHeadline).toBe(true);
    expect(story.headline).toMatch(/동점/);
    expect(story.tags.map((t) => t.text)).toContain('이후 골 1:0');
  });

  it('6) the marked ace scored anyway: bad tone and his own line; shut out: good tone', () => {
    const scored = narrateInterventionMoment(
      item({ ...callFor('mark', '도윤'), mark: { targetName: '도윤', targetGoalsAfter: 1, targetChancesAfter: 2 }, goalsAgainstAfter: 1 }),
    );
    expect(scored.outcome).toBe('ace_scored');
    expect(scored.tone).toBe('bad');
    expect(scored.tags.some((t) => t.text.startsWith('도윤 이후 골 1'))).toBe(true);
    const shut = narrateInterventionMoment(item({ ...callFor('mark', '도윤') }));
    expect(shut.outcome).toBe('shutdown');
    expect(shut.tone).toBe('good');
  });

  it('7) a joker who scored leads the line even when a tempo call came in the same minute', () => {
    const story = narrateInterventionMoment(
      item({
        kinds: ['tempo', 'sub'],
        labels: ['총공세', '하루가 투입'],
        joker: { playerName: '하루', goals: 2, assists: 0 },
        goalsForAfter: 2,
      }),
    );
    expect(story.lead).toBe('sub');
    expect(story.outcome).toBe('joker_goal');
    expect(story.tags.map((t) => t.text)).toContain('조커 2골');
  });

  it('8) an older save without the score still reads, from the minute, and never claims a lead it cannot know', () => {
    const story = narrateInterventionMoment(item({ kinds: ['tempo'], labels: ['잠그기'] }));
    expect(story.situation).toBe('unknown');
    expect(story.headline.length).toBeGreaterThan(6);
    expect(story.headline).toContain('62분');
    for (const minute of [23, 58, 62, 71, 84]) {
      for (const base of [callFor('all_out', '하루'), { ...callFor('sub', '하루'), joker: { playerName: '하루', goals: 1, assists: 0 } }]) {
        const h = narrateInterventionMoment(item({ ...base, minute, goalsForAfter: 1 })).headline;
        expect(h).not.toMatch(/쐐기|마침표|점수 차|선제골/);
      }
    }
  });

  it('8b) only a goal from 0-0 is the opener; a cleared order and a released mark read as such', () => {
    for (const minute of [23, 58, 62, 71, 84]) {
      for (const base of [callFor('all_out', '하루'), { ...callFor('sub', '하루'), joker: { playerName: '하루', goals: 1, assists: 0 } }]) {
        const h = narrateInterventionMoment(item({ ...base, minute, scoreForAt: 1, scoreAgainstAt: 1, goalsForAfter: 1 })).headline;
        expect(h).not.toContain('선제골');
      }
    }
    const off = narrateInterventionMoment(item(callFor('focus_off', '')));
    expect(off.lead).toBe('focus_off');
    expect(off.headline).not.toContain('지시 해제 지시');
    const released = narrateInterventionMoment(item({ ...callFor('mark_off', ''), swing: -1.2, chancesAgainstAfter: 6, chancesForAfter: 1 }));
    expect(released.outcome).toBe('fizzled');
    expect(released.headline).toContain('상대 쪽');
  });

  it('9) the same moment always reads the same; different moments vary', () => {
    const all = everyHeadline();
    const again = everyHeadline();
    expect(again).toEqual(all);
    for (const lead of LEADS) {
      const distinct = new Set(all.filter((h) => h.lead === lead).map((h) => h.headline.replace(/\d+분/g, 'N분')));
      expect(distinct.size, lead).toBeGreaterThanOrEqual(lead === 'mark_off' ? 2 : 4);
    }
    const total = listNarrativeTemplates().reduce((s, t) => s + t.count, 0);
    expect(total).toBeGreaterThanOrEqual(60);
  });

  it('10) particles agree with every name and nothing technical leaks into a line', () => {
    for (const { headline, name } of everyHeadline()) {
      expect(headline).not.toMatch(/undefined|NaN|null|\(이\)|을\/를|이\/가|은\/는|으로\/로|\s,|,,|\s{2}/);
      expect(headline).not.toMatch(/\bAI\b|봇|컴퓨터|xG|swing|lead/);
      const wrong =
        name === '하루'
          ? [`${name}을 `, `${name}은 `, `${name}으로`, `${name}과 `]
          : name === '한결'
            ? [`${name}를 `, `${name}가 `, `${name}는 `, `${name}으로`]
            : [`${name}를 `, `${name}가 `, `${name}는 `, `${name}로 `];
      for (const w of wrong) expect(headline, headline).not.toContain(w);
    }
  });
});

describe('v12.83 the report knows the score and the marked player', () => {
  it('11) a mark logs its target; the impact carries the score at the call and what the target did', () => {
    const log = diffTouchlineInterventions({
      prev: { tempo: 'balanced', manMark: null },
      next: {
        tempo: 'balanced',
        manMark: { markerPlayerId: 'm1', markerPlayerName: '수비', targetPlayerId: 'ace', targetPlayerName: '에이스킬러' },
      },
      minute: 50,
    });
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ kind: 'mark', playerId: 'ace', playerName: '에이스킬러' });

    const events = [
      ev({ minute: 20, type: 'goal', teamId: AWAY, scorerId: 'ace' }),
      ev({ minute: 33, type: 'goal', teamId: HOME, scorerId: 'me9' }),
      ev({ minute: 41, type: 'goal', teamId: AWAY, scorerId: 'x' }),
      ev({ minute: 58, type: 'chance', teamId: AWAY, scorerId: 'ace' }),
      ev({ minute: 71, type: 'goal', teamId: AWAY, scorerId: 'ace' }),
    ];
    const [impact] = computeInterventionImpacts({ interventions: log, events, myTeamId: HOME, endMinute: 90 });
    expect(impact.scoreForAt).toBe(1);
    expect(impact.scoreAgainstAt).toBe(2);
    // from the mark on: one chance and one goal of his (the goal before the mark is not his line)
    expect(impact.mark).toEqual({ targetName: '에이스킬러', targetGoalsAfter: 1, targetChancesAfter: 2 });
    expect(narrateInterventionMoment(impact).outcome).toBe('ace_scored');
  });

  it('12) the report card tells each moment through the narrative, keeping its id and title', () => {
    expect(reportCardSrc).toContain('narrateInterventionMoment(');
    expect(reportCardSrc).toContain('id="post-match-intervention-impacts"');
    expect(reportCardSrc).toContain('터치라인 작전 성과');
    expect(reportCardSrc).toContain('!story.minuteInHeadline');
  });
});

describe('v12.83 live touchline console', () => {
  it('13) one console with the tempo toggle, four tabs and the quick reference; it renders in one place at a time', () => {
    expect(broadcastSrc).toContain('id="live-touchline-console"');
    expect(broadcastSrc).toContain('id="live-console-dock"');
    for (const tab of ['orders', 'encourage', 'mark', 'roles']) expect(broadcastSrc).toContain(`buttonId: 'live-console-tab-${tab}'`);
    expect(broadcastSrc).toContain("useMediaQuery('(min-width: 1024px)')");
    expect(broadcastSrc).toContain("renderTouchlineConsole('below')");
    expect(broadcastSrc).toContain("renderTouchlineConsole('side')");
    expect(broadcastSrc).toContain("renderTouchlineConsole('locker')");
    expect(broadcastSrc).toContain("createPortal(renderTouchlineConsole('dock'), pitchHudSlot.dockEl)");
    // under the pitch only when it is neither the side column nor fullscreen
    expect(broadcastSrc).toMatch(/!pitchHudSlot &&\s*!isLgViewport &&\s*renderTouchlineConsole\('below'\)/);
    expect(broadcastSrc).toContain('<LiveTouchlineQuickRef');
    // v12.88 the console itself keeps no ? popovers (the quick reference replaces them); the locker room
    // and the live-sub pause may carry one small ? of their own
    const consoleStart = broadcastSrc.indexOf('const renderTouchlineConsole = (');
    const consoleBody = broadcastSrc.slice(consoleStart, broadcastSrc.indexOf('\n  };\n', consoleStart));
    expect(consoleStart).toBeGreaterThan(0);
    expect(consoleBody).toContain('<LiveTouchlineQuickRef');
    expect(consoleBody).not.toContain('InfoHelpButton');
  });

  it('14) the quick reference is a drawer / sheet with gain and cost tags taken from the engine numbers', () => {
    expect(quickRefSrc).toContain('variant="drawer"');
    expect(quickRefSrc).toContain('lockScroll={false}');
    expect(quickRefSrc).toContain('RefTagChips');
    expect(bottomSheetSrc).toContain('sheet-panel--drawer');
    const allOut = TEMPO_REFERENCE.find((e) => e.id === 'all_out');
    expect(allOut?.tags.some((t) => t.tone === 'gain')).toBe(true);
    expect(allOut?.tags.some((t) => t.tone === 'cost')).toBe(true);
    // gains come first
    const tones = allOut?.tags.map((t) => t.tone) ?? [];
    expect(tones.indexOf('cost')).toBeGreaterThan(tones.lastIndexOf('gain'));
  });

  it('15) the starter strip keeps long names on one line on a phone', () => {
    expect(stripCardName('Bruno Borges Fernandes')).toBe('Borges Fernandes');
    expect(stripCardName('Rodri')).toBe('Rodri');
    expect(stripCardName('  ')).toBe('  ');
  });
});

describe('v12.83 screens and motion', () => {
  it('16) the effects tab draws its grades and the tactic cycle', () => {
    expect(effectsGuideSrc).toContain('TacticCycleDiagram');
    expect(effectsGuideSrc).toContain('className="ring-draw"');
    expect(cycleDiagramSrc).toContain('opponent');
  });

  it('17) the season menu slides its underline and its panels by direction', () => {
    expect(seasonDashboardSrc).toContain('SEASON_TAB_ORDER');
    expect(seasonDashboardSrc).toContain('seg-underline');
    expect(seasonDashboardSrc).toContain('TAB_SLIDE_CLASS');
    // story mode: 3 cells; solo: 4, plus the v12.89 club office in tier careers
    expect(seasonDashboardSrc).toMatch(
      /!showNewsTab\s+\? 'grid-cols-3'\s+: season\.clubBusiness\s+\? 'grid-cols-2 sm:grid-cols-5'\s+: 'grid-cols-2 sm:grid-cols-4'/,
    );
  });

  it('18) the motion block moves transform / opacity only, within 280ms, and turns off with reduced motion', () => {
    const start = indexCss.indexOf('/* ── v12.83 motion system');
    expect(start).toBeGreaterThan(0);
    const reduced = indexCss.indexOf('@media (prefers-reduced-motion: reduce)', start);
    const end = indexCss.indexOf('\n}\n', reduced);
    const block = indexCss.slice(start, end);
    const durations = [...block.matchAll(/(\d+)ms/g)].map((m) => Number(m[1]));
    expect(durations.length).toBeGreaterThan(8);
    expect(Math.max(...durations)).toBeLessThanOrEqual(280);
    const keyframes = [...block.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
    expect(keyframes.length).toBeGreaterThan(5);
    for (const kf of keyframes) {
      // v12.88 the independent `translate` / `scale` properties are transforms too (compositor only)
      for (const prop of kf.matchAll(/^\s+([a-z-]+):/gm)) expect(['opacity', 'transform', 'translate', 'scale']).toContain(prop[1]);
    }
    for (const t of block.matchAll(/transition: ([a-z-]+)/g)) expect(['transform', 'none']).toContain(t[1]);
    expect(block).not.toMatch(/animation-fill-mode|\bforwards\b|\bboth\b/);
    const reducedBlock = block.slice(block.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const cls of ['.tab-in-right', '.sheet-panel--drawer', '.pop-in', '.ring-draw', '.bar-grow', '.seg-underline']) {
      expect(reducedBlock).toContain(cls);
    }
  });

  it('19) new screens keep the guardrails: no blur, zoom, neon glow, transition-all, bare outline or nested buttons', () => {
    const files = { quickRefSrc, segmentedTabsSrc, bottomSheetSrc, refTagChipsSrc, cycleDiagramSrc, effectsGuideSrc, broadcastSrc };
    for (const [name, src] of Object.entries(files)) {
      expect(src, name).not.toMatch(/backdrop-blur|zoom:|shadow-\[0_0|transition-all/);
      for (const m of src.matchAll(/className="([^"]*outline-none[^"]*)"/g)) expect(m[1], name).toMatch(/ring|focus-visible/);
      let depth = 0;
      for (const tok of src.matchAll(/<button\b|<\/button>/g)) {
        depth += tok[0] === '</button>' ? -1 : 1;
        expect(depth, name).toBeLessThanOrEqual(1);
      }
    }
    expect(bottomSheetSrc).toContain('aria-label="닫기"');
    expect(segmentedTabsSrc).toContain("semantics === 'toggle'");
  });
});

describe('v12.83.0 release', () => {
  it('20) patch notes, the What\'s New window, the guide and the tutorial', () => {
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.83.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.82.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc.includes('version="v12.83.0"')).toBe(isInReleaseWindow('v12.83.0'));
    expect(whatsNewSrc).not.toContain('version="v12.79.0"'); // rolled off with v12.83.0
    expect(whatsNewSrc.match(/\bisLatest\b\n/g)?.length ?? 0).toBe(1);
    const n = PATCH_NOTES[idx];
    const note = [n.codename, n.summary, ...n.sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    expect(note).toContain('전술 콘솔');
    expect(note).toContain('빠른 참고');
    const sheet = whatsNewSrc.slice(whatsNewSrc.indexOf('version="v12.83.0"'), whatsNewSrc.indexOf("activeTab === 'v12820'"));
    expect(sheet).not.toMatch(/\bAI\b|봇|컴퓨터|\.tsx?\b/);
    expect(systemGuideSrc).toContain('경기 중 전술 콘솔 · 빠른 참고 · 작전 성과 헤드라인');
    expect(systemGuideSrc).not.toContain('엔진 상수 100% 동기화');
  });
});
