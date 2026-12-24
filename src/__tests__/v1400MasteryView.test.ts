import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import appSrc from '../App.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import { MasteryCodexPanel, type MasteryCodexPanelProps } from '../components/legacy/MasteryCodexView';
import codexSrc from '../components/legacy/MasteryCodexView.tsx?raw';
import { CabinetSwatch, MasteryRewardPreview, MowSwatch } from '../components/legacy/MasteryRewardPreview';
import { isMasteryToastWaiting, MASTERY_TOAST_MS, type MasteryToastScene } from '../components/legacy/MasteryToast';
import masteryToastSrc from '../components/legacy/MasteryToast.tsx?raw';
import { MASTERY_CATEGORIES, MASTERY_DEFINITIONS, MASTERY_REWARD_KIND_LABEL } from '../data/masteryCodex';
import { equipMasteryLook, getMasteryProgress } from '../engine/masteryEngine';
import { CABINET_THEME_IDS, createEmptyMasteryFacts, createEmptyMasteryState, MASTERY_MOW_IDS } from '../engine/masteryState';
import { DEFAULT_MANAGER_AVATAR, type ManagerAvatarConfig } from '../types/game';
import type { MasteryId, MasteryReward, MasteryStorageState } from '../types/mastery';
import { CLICHE, wrongParticle } from './newsBankLint';

const DONE_AT = '2026-12-24T01:00:00.000Z';
const ALL_IDS = MASTERY_DEFINITIONS.map((m) => m.id);
const SOME_IDS: MasteryId[] = [
  'three_nations',
  'small_club_title',
  'dynasty_complete',
  'three_tactics',
  'cup_first_title',
  'cup_weekly_title',
  'cup_shared_draw',
  'story_twelve_stars',
  'achievements_ten',
];

function codexWith(ids: readonly MasteryId[], over: Partial<MasteryStorageState> = {}): MasteryStorageState {
  return {
    ...createEmptyMasteryState(),
    backfilled: true,
    unlockedAt: Object.fromEntries(ids.map((id) => [id, DONE_AT])),
    ...over,
  };
}

function render(mastery: MasteryStorageState, over: Partial<MasteryCodexPanelProps> = {}): string {
  return renderToStaticMarkup(
    createElement(MasteryCodexPanel, {
      mastery,
      avatar: DEFAULT_MANAGER_AVATAR,
      club: { primaryColor: '#10b981', secondaryColor: '#f8fafc' },
      onEquip: () => undefined,
      onWearOutfit: () => undefined,
      onTakeOffOutfit: () => undefined,
      ...over,
    }),
  );
}

const count = (html: string, re: RegExp): number => html.match(re)?.length ?? 0;
const cards = (html: string): string[] => html.split('<li ').slice(1);
const cardOf = (html: string, id: MasteryId): string => {
  const { title } = MASTERY_DEFINITIONS.find((m) => m.id === id)!;
  return cards(html).find((c) => c.includes(`${title}</h4>`)) ?? '';
};
const rewardsOf = (ids: readonly MasteryId[]): MasteryReward[] =>
  MASTERY_DEFINITIONS.flatMap((m) => (m.reward && ids.includes(m.id) ? [m.reward] : []));

const STATES: readonly (readonly [name: string, ids: readonly MasteryId[]])[] = [
  ['empty', []],
  ['partly done', SOME_IDS],
  ['complete', ALL_IDS],
];

describe('v14.0.0 the mastery codex on screen', () => {
  it.each(STATES)('%s: 24 cards with condition, exact progress and reward', (_name, ids) => {
    const mastery = codexWith(ids);
    const html = render(mastery);
    expect(cards(html)).toHaveLength(24);
    expect(html).toContain(`${ids.length} / 24 (${Math.floor((ids.length / 24) * 100)}%)`);
    for (const m of MASTERY_DEFINITIONS) {
      const card = cardOf(html, m.id);
      const text = card.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const done = ids.includes(m.id);
      const { current } = getMasteryProgress(mastery, m.id);
      expect(text, m.id).toContain(m.condition);
      expect(text, m.id).toContain(`${current} / ${m.target}${m.unit}`);
      expect(text.includes('2026.12.24'), m.id).toBe(done);
      expect(card.includes('aria-label="달성"'), m.id).toBe(done);
      if (m.reward) expect(text, m.id).toContain(`${MASTERY_REWARD_KIND_LABEL[m.reward.kind]} · ${m.reward.label}`);
      else for (const label of Object.values(MASTERY_REWARD_KIND_LABEL)) expect(text, m.id).not.toContain(`${label} ·`);
    }
    expect(html).not.toMatch(/보상 없|보상이 없/);
  });

  it.each(STATES)('%s: the chips count each shelf and open only that shelf', (_name, ids) => {
    const mastery = codexWith(ids);
    const html = render(mastery);
    expect(html).toContain(`전체 ${ids.length}/24<`);
    for (const category of MASTERY_CATEGORIES) {
      const own = MASTERY_DEFINITIONS.filter((m) => m.category === category.id);
      expect(html).toContain(`${category.label} ${own.filter((m) => ids.includes(m.id)).length}/${own.length}<`);
      const filtered = render(mastery, { initialFilter: category.id });
      expect(cards(filtered)).toHaveLength(own.length);
      for (const m of own) expect(cardOf(filtered, m.id), m.id).not.toBe('');
      expect(count(filtered, /aria-pressed="true"[^>]*>[^<]*\d+\/\d+</g)).toBe(1);
    }
  });

  it('only an earned reward has a button', () => {
    for (const [name, ids] of STATES) {
      const html = render(codexWith(ids));
      const earned = rewardsOf(ids);
      expect(count(html, /aria-label="[^"]+ (장착|해제|진열|진열 중)"/g), name).toBe(earned.length);
      for (const r of rewardsOf(ALL_IDS)) {
        expect(new RegExp(`aria-label="${r.label} (장착|해제|진열|진열 중)"`).test(html), `${name} ${r.label}`).toBe(
          earned.includes(r),
        );
      }
    }
  });

  it('장착 중 follows what is really in use, and a locked look is never in use', () => {
    const plain = render(codexWith(ALL_IDS));
    expect(plain).not.toContain('장착 중');
    expect(plain).toContain('클래식 블랙 수트');
    expect(plain).toContain('구장 자동');
    expect(plain).toContain('기본 마호가니');
    // earned relics stand on the shelf by themselves
    expect(plain).toContain('6개 진열');
    expect(count(plain, /aria-label="[^"]+ 진열 중"/g)).toBe(6);

    let mastery = codexWith(ALL_IDS);
    mastery = equipMasteryLook(mastery, { kind: 'mow', id: 'chevron_royal' });
    mastery = equipMasteryLook(mastery, { kind: 'cabinet', id: 'obsidian_marble' });
    mastery = equipMasteryLook(mastery, { kind: 'relic', id: 'story_book', shown: false });
    const html = render(mastery, { avatar: { ...DEFAULT_MANAGER_AVATAR, outfit: 'gold_lapel_suit' } });
    expect(count(html, />장착 중</g)).toBe(3);
    for (const id of ['five_tactics', 'cup_four_themes', 'threepeat'] as const) {
      expect(cardOf(html, id), id).toContain('>장착 중<');
      expect(cardOf(html, id), id).toMatch(/aria-label="[^"]+ 해제"/);
    }
    expect(cardOf(html, 'story_all_stars')).toContain('aria-label="이야기책 진열"');
    expect(html).toContain('5개 진열');

    // a stored choice whose mastery is not finished shows nothing
    const locked = render(codexWith([], { equipped: { mow: 'rings_arena', cabinet: 'champions_gold_gallery', hiddenRelics: [] } }));
    expect(locked).not.toContain('장착 중');
    expect(locked).toContain('구장 자동');
    expect(locked).toContain('0개 진열');
  });

  it('a goal that collects names what it has so far, until it is done', () => {
    const facts = createEmptyMasteryFacts();
    facts.leagues = ['epl', 'laliga', 'seriea'];
    facts.titleTactics = ['possession', 'counter'];
    facts.cup.titleThemes = ['iron_wall', 'a_theme_taken_out_later'];
    const html = render(codexWith(['three_nations'], { facts }));
    expect(cardOf(html, 'five_nations')).toContain('>프리미어리그, 라리가, 세리에 A</p>');
    expect(cardOf(html, 'three_nations')).not.toContain('라리가');
    for (const id of ['three_tactics', 'five_tactics'] as const) expect(cardOf(html, id)).toContain('>점유율, 역습</p>');
    expect(cardOf(html, 'cup_four_themes')).toContain('>짠물 수비전</p>');
    expect(cardOf(html, 'threepeat').match(/<p /g)).toHaveLength(2);
    // nothing yet: no empty line
    expect(cardOf(render(codexWith([])), 'five_nations').match(/<p /g)).toHaveLength(2);
  });

  it('the outfit cell shows the clothes, not the top of the head', () => {
    const cell = render(codexWith([])).split('감독 의상</dt>')[0];
    expect(cell.slice(cell.lastIndexOf('<svg'))).toMatch(/class="[^"]*self-end/);
  });

  it('a female manager is offered, and seen in, her own cut of the outfit', () => {
    const avatar: ManagerAvatarConfig = { ...DEFAULT_MANAGER_AVATAR, gender: 'female', hairStyle: 'long_wave', outfit: 'female_champ_trench' };
    expect(cardOf(render(codexWith(ALL_IDS), { avatar }), 'three_nations')).toContain('>장착 중<');
    expect(codexSrc).toContain("avatar.gender === 'female' ? reward.femaleId : reward.id");
  });

  it('a story season never sends the story manager into the user profile', () => {
    expect(codexSrc).toContain('const inStory = Boolean(state.storyMode);');
    const wear = codexSrc.slice(codexSrc.indexOf('const wear ='), codexSrc.indexOf('return (\n    <MasteryCodexPanel'));
    expect(wear).toMatch(/if \(inStory\) \{[\s\S]*loadActiveUserProfile\(\)[\s\S]*saveActiveUserProfile\([\s\S]*\} else updateManagerProfile\(/);
  });

  it('a locked preview gives the shape and none of the colours', () => {
    const inks = (html: string) => new Set(html.match(/#[0-9a-f]{6}/g));
    for (const reward of rewardsOf(ALL_IDS)) {
      const draw = (locked: boolean) =>
        renderToStaticMarkup(
          createElement(MasteryRewardPreview, {
            reward,
            locked,
            avatar: DEFAULT_MANAGER_AVATAR,
            clubPrimaryColor: '#10b981',
            clubSecondaryColor: '#f8fafc',
          }),
        );
      expect(inks(draw(true)).size, reward.label).toBeLessThanOrEqual(3);
      for (const ink of inks(draw(true))) expect(inks(draw(false)).has(ink), `${reward.label} ${ink}`).toBe(false);
    }
    const mows = [null, ...MASTERY_MOW_IDS].map((id) => renderToStaticMarkup(createElement(MowSwatch, { id })));
    expect(new Set(mows).size).toBe(4);
    const cabinets = CABINET_THEME_IDS.map((id) => renderToStaticMarkup(createElement(CabinetSwatch, { id })));
    expect(new Set(cabinets).size).toBe(CABINET_THEME_IDS.length);
  });
});

describe('v14.0.0 where the codex lives', () => {
  it('the record window has the tab, for taps and for swipes', () => {
    expect(legacyHubSrc).toContain('data-hub-tab="mastery"');
    expect(legacyHubSrc).toContain('마스터리 도감');
    expect(legacyHubSrc).toContain("['hof', 'global_top15', 'dynasty_ranking', 'achievements', 'mastery']");
    expect(legacyHubSrc).toContain("{tab === 'mastery' && <MasteryCodexView />}");
    // the strip fades at its right edge, so the chosen tab is scrolled clear of it
    expect(legacyHubSrc).toMatch(/ref=\{hubTabStripRef\}\s+className="[^"]*max-sm:pr-12 max-sm:scroll-pr-12"/);
  });

  it('a historical or era team beaten only in the tournament is marked in its list', () => {
    expect(legacyHubSrc).toContain('legacyState.mastery?.facts.cup.legendsBeaten ?? []');
    for (const team of ['eraTeam', 'h']) {
      expect(legacyHubSrc).toMatch(new RegExp(`\\{!dreamRec\\?\\.wins && cupBeatenIds\\.includes\\(${team}\\.id\\) && \\([^)]*토너먼트 승리`));
    }
  });

  it('nothing that decides a match, a transfer or an awakening reads the codex', () => {
    const engines = import.meta.glob<string>(
      ['../engine/match*.ts', '../engine/pitchSim*.ts', '../engine/transfer*.ts', '../engine/chemistry*.ts', '../engine/awakening*.ts'],
      { query: '?raw', import: 'default', eager: true },
    );
    for (const family of ['match', 'pitchSim', 'transfer', 'chemistry', 'awakening']) {
      expect(Object.keys(engines).some((path) => path.startsWith(`../engine/${family}`)), family).toBe(true);
    }
    for (const [path, src] of Object.entries(engines)) {
      expect(src, path).not.toMatch(/masteryEngine|masteryState|masteryCodex/);
    }
  });
});

describe('v14.0.0 the notice of a finished mastery', () => {
  const free: MasteryToastScene = {
    achievementCount: 0,
    otherModeOpen: false,
    liveMatchOn: false,
    isPhone: false,
    modalOpen: false,
    noticeShown: false,
  };

  it('waits for the achievement notices, the other modes and a live match', () => {
    expect(isMasteryToastWaiting(free)).toBe(false);
    for (const isPhone of [false, true]) {
      expect(isMasteryToastWaiting({ ...free, isPhone, achievementCount: 1 })).toBe(true);
      expect(isMasteryToastWaiting({ ...free, isPhone, otherModeOpen: true })).toBe(true);
      expect(isMasteryToastWaiting({ ...free, isPhone, liveMatchOn: true })).toBe(true);
      // an open window covers its corner; another notice is in the way on a phone only
      expect(isMasteryToastWaiting({ ...free, isPhone, modalOpen: true })).toBe(true);
      expect(isMasteryToastWaiting({ ...free, isPhone, noticeShown: true })).toBe(isPhone);
    }
  });

  it('reads those rules from the running game and sits beside the achievement notice', () => {
    expect(masteryToastSrc).toContain('achievementCount: recentUnlocks.length');
    expect(masteryToastSrc).toContain('otherModeOpen: dreamMatchOpen || mixedTourneyOpen || multiplayerOpen');
    expect(masteryToastSrc).toContain('liveMatchOn: soloTickerPlaying || Boolean(state.season?.liveHalftime)');
    expect(MASTERY_TOAST_MS).toBe(6500);
    // the frame lets taps through; on a phone one at a time, under the header
    expect(masteryToastSrc).toContain('pointer-events-none fixed right-4 bottom-4');
    expect(masteryToastSrc).toContain('max-sm:top-14 max-sm:bottom-auto');
    expect(masteryToastSrc).toContain('max-sm:[&:not(:first-child)]:hidden');
    expect(appSrc.indexOf('<MasteryToast ')).toBeGreaterThan(appSrc.indexOf('<AchievementToast '));
    expect(masteryToastSrc).toMatch(/role="status"\s+aria-live="polite"/);
  });
});

describe('v14.0.0 codex copy', () => {
  it('titles, conditions and reward names read like the rest of the game', () => {
    const lines = MASTERY_DEFINITIONS.flatMap((m) => [m.title, m.condition, ...(m.reward ? [m.reward.label] : [])]);
    expect(MASTERY_DEFINITIONS).toHaveLength(24);
    expect(lines).toHaveLength(48 + 16);
    for (const line of [...lines, ...MASTERY_CATEGORIES.map((c) => c.label)]) {
      expect(CLICHE.exec(line)?.[0], line).toBeUndefined();
      expect(wrongParticle(line), line).toBeUndefined();
      expect(line).not.toMatch(/[—–]|\bAI\b|봇|컴퓨터|준결승|베스트 XI|안방|원정|홈|평균 OVR|명전|도전과제|트로피 룸|레거시 도감| {2}/);
      expect(line).not.toMatch(/\.$/);
    }
    // the draw has one name on every screen, and a shared one counts however far it went
    expect(lines.join('\n')).not.toMatch(/주간 대진|첫 혼합컵|끝까지 치르/);
    // screen text of the two components as well
    const shown = `${codexSrc}${masteryToastSrc}`.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(shown).not.toMatch(/[—–]|봇|컴퓨터|트로피 룸|레거시 도감|도전과제/);
  });
});
