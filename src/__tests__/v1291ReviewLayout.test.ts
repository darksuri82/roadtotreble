import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER_ROLE_DEFINITIONS } from '../types/tactics';
import { FORMATION_LIST, formatFormationShort, formatFormationText, readFormationText } from '../data/formations';
import { TACTICS, evaluateFormationMatchup } from '../engine/tacticEngine';
import { generateCompactTeamIntro } from '../engine/teamStoryEngine';
import { describeTeamStyleColour } from '../engine/teamStyleEngine';
import { AI_ACE_MARK_MIN_OVR } from '../engine/aiPlayerTacticsEngine';
import { ELITE_FOCAL_ATTENTION_MIN_OVR } from '../engine/playerRoleTacticsEngine';
import { RPG_FOLLOW_VIEW_W, resolveMatchdayFollowViewSize, resolveRpgFollowViewSize } from '../engine/rpgCameraEngine';
import { readMatchLine } from '../utils/matchEventTeam';

const COMPONENTS = import.meta.glob<string>('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const ENGINES = import.meta.glob<string>('../engine/*.ts', { query: '?raw', import: 'default', eager: true });
const src = (path: string): string => {
  const text = COMPONENTS[`../components/${path}`];
  expect(text, path).toBeTruthy();
  return text;
};

// Vitest blanks CSS imports, so the stylesheet is read from disk.
let css = '';
beforeAll(async () => {
  const fs: { readFileSync: (path: URL, encoding: string) => string } = await import(
    /* @vite-ignore */ ['node', 'fs'].join(':')
  );
  css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');
});

const RAW_ID = /4-4-2-diamond|3-5-2-dm/;

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return ch[0] * 0.2126 + ch[1] * 0.7152 + ch[2] * 0.0722;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('critic-2 · modes-17: no internal formation id on screen', () => {
  it('names every formation in words, in chips and in sentences', () => {
    for (const f of FORMATION_LIST) {
      expect(formatFormationShort(f.id)).not.toMatch(RAW_ID);
      expect(formatFormationText(f.id)).not.toMatch(RAW_ID);
    }
    expect(formatFormationText('4-4-2-diamond')).toBe('4-4-2 다이아몬드');
  });

  it('matchup sentences and the team intro use the name', () => {
    for (const a of FORMATION_LIST) {
      for (const b of FORMATION_LIST) expect(evaluateFormationMatchup(a.id, b.id).label).not.toMatch(RAW_ID);
    }
    for (const formation of ['4-4-2-diamond', '3-5-2-dm'] as const) {
      for (let i = 0; i < 60; i += 1) {
        const intro = generateCompactTeamIntro({
          clubName: `팀 ${i}`, managerTraitId: null, formation, tactic: 'balanced', baseAvgOvr: 80 + (i % 9), chemistry: 20 + i,
          leagueName: '프리미어리그', finalRank: 1 + (i % 18), leaguePoints: 90 - i,
        });
        expect(intro).not.toMatch(RAW_ID);
      }
    }
  });

  it('no screen prints a formation id straight from the record', () => {
    for (const [path, text] of Object.entries(COMPONENTS)) {
      const hit = text.match(/(?<![=$])\{[\w.?![\]]*[fF]ormation(Id)?\}/);
      expect(hit?.[0] ?? '', path).toBe('');
    }
    const kickoff = ENGINES['../engine/matchEngine.ts'].match(/description: `휘슬![^\n]*/)?.[0] ?? '';
    expect(kickoff).toContain('formatFormationShort(resolved.homeFormation)');
    expect(kickoff).toContain('formatFormationShort(resolved.awayFormation)');
  });

  it('reads sentences saved by an older version in words too', () => {
    expect(readFormationText('4-4-2-diamond 대형으로 버틴 한 시즌')).toBe('4-4-2 다이아몬드 대형으로 버틴 한 시즌');
    expect(readMatchLine('휘슬! 첼시 (4-4-2-diamond · 압박) vs 리버풀 (3-5-2-dm · 역습) 킥오프!')).not.toMatch(RAW_ID);
    expect(readFormationText('4-4-2 대형')).toBe('4-4-2 대형');
  });
});

describe('critic-4 · dot-18: the squad tab strip stays inside its window', () => {
  it('shares the width in thirds and only spreads out from xl', () => {
    for (const path of ['league/SquadManagerModal.tsx', 'ucl/UclDashboard.tsx']) {
      expect(src(path), path).toMatch(/grid w-full grid-cols-3 [^"`]*xl:flex/);
    }
  });
});

describe('critic-9: wide record tables tell that more columns are hidden', () => {
  it('the wide tables use the swipe box with a pinned first column', () => {
    for (const path of [
      'league/SquadManagerModal.tsx', 'league/TeamAnalyticsTab.tsx', 'multiplayer/league/MpLeagueSeasonSummary.tsx',
      'dynasty/DynastyHallOfFameView.tsx', 'dynasty/DynastyBestXiPitch.tsx',
    ]) expect(src(path), path).toContain('<SwipeTable');
    expect(src('common/SwipeTable.tsx')).toContain('옆으로 밀기 →');
    expect(css).toMatch(/\.swipe-table-pin tr > :first-child:not\(\[colspan\]\) \{\s*position: sticky;/);
  });

  it('the season numbers people look for come before the detailed ones', () => {
    const head = src('league/TeamAnalyticsTab.tsx').split('<thead>')[1].split('</thead>')[0];
    const at = (label: string): number => head.indexOf(label);
    expect(at('평점')).toBeGreaterThan(0);
    expect(at('평점')).toBeLessThan(at('xG'));
    expect(at('도움')).toBeLessThan(at('xG'));
  });
});

describe('critic-10 · modes-20: record cards keep names whole', () => {
  it('the global ranking cards wrap club and manager names instead of cutting them', () => {
    const legacy = src('legacy/LegacyHubModal.tsx');
    const names = legacy.match(/<[a-z0-9]+[^>]*className="[^"]*truncate[^"]*"[^>]*>\s*\{(?:entry|e)\.(?:clubName|managerName|teamName)/g) ?? [];
    expect(names).toEqual([]);
  });
});

describe('critic-17 · newbie-23: 36px touch targets', () => {
  it('touch screens grow the compact buttons and the invisible areas to 36px', () => {
    const coarse = css.slice(css.indexOf('v12.91 touch screens'));
    expect(coarse).toMatch(/button:is\(\.min-h-6, \.min-h-7, \.min-h-8, \.h-6, \.h-7, \.h-8\),\s*\.btn-ghost,\s*\.btn-primary \{\s*min-height: 2\.25rem;/);
    expect(css).toMatch(/\.hit-40::after \{[^}]*width: max\(100%, 36px\);\s*height: max\(100%, 36px\);/);
    expect(src('common/PlayerNameButton.tsx')).toMatch(/pointer-coarse:min-h-9/);
    expect(src('common/CompactLiveStandings.tsx')).toMatch(/pointer-coarse:min-h-9/);
  });

  it('title buttons are 36px and the slide dots are not buttons', () => {
    const title = src('setup/TitleScreen.tsx');
    const tutorial = title.slice(title.indexOf('id="hero-tutorial-btn"') - 400, title.indexOf('id="hero-tutorial-btn"') + 700);
    expect(tutorial).toContain('min-h-9');
    expect(title).not.toMatch(/<button[^>]*className=[^>]*h-1\.5 w-1\.5/);
  });
});

describe('critic-18 · modes-23: text stands out from its background', () => {
  it('muted greys and the red count badges reach 4.5:1', () => {
    const colour = (cls: string): string => css.match(new RegExp(`\\.${cls} \\{\\s*color: (#[0-9a-f]{6})`))?.[1] ?? '';
    for (const cls of ['text-slate-500', 'text-slate-600']) {
      for (const surface of ['#090e17', '#0d1420', '#121b2a']) expect(contrast(colour(cls), surface), `${cls} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    // white on rose-500 is 3.7:1, on rose-600 it is 4.7:1
    for (const [path, text] of Object.entries(COMPONENTS)) {
      const small = text.match(/className=\{?["'`][^"'`]*\bbg-rose-500 [^"'`]*text-\[(?:9|10|11)px\][^"'`]*text-white/);
      expect(small?.[0] ?? '', path).toBe('');
    }
    expect(css).toMatch(/\.btn-ghost:disabled \{[^}]*opacity: 0\.6/);
  });
});

describe('critic-25: windows that fell out of the common layout', () => {
  it('an upright phone sees the locker room as a tall view', () => {
    const phone = resolveMatchdayFollowViewSize(360, 800);
    expect(phone.isDesktop).toBe(false);
    expect(phone.viewH).toBeGreaterThan(phone.viewW);
    expect(phone.viewW).toBeLessThanOrEqual(RPG_FOLLOW_VIEW_W);
    for (const [w, h] of [[1280, 800], [1920, 1080], [800, 360]] as const) {
      expect(resolveMatchdayFollowViewSize(w, h)).toEqual(resolveRpgFollowViewSize(w));
    }
    expect(resolveMatchdayFollowViewSize(undefined, undefined)).toEqual(resolveRpgFollowViewSize(undefined));
  });

  it('an empty trophy room says so once, without zero counters and filters', () => {
    const view = src('common/TrophyCabinetView.tsx');
    expect(view).toContain('트로피함');
    expect(view.match(/아직 트로피가 없습니다/g)?.length ?? 0).toBe(1);
  });

  it('the odds window closes with the plain button', () => {
    const odds = src('common/LiveOddsGraphPanel.tsx');
    expect(odds).toMatch(/btn-ghost[^>]*>\s*닫기/);
  });
});

describe('textB-5 · textB-9: the sentence tells the real rule', () => {
  it('the focal player note reads its numbers from the engine', () => {
    const panel = src('tactics/PlayerTacticsPanel.tsx');
    expect(panel).toContain('감독 OVR ${AI_ACE_MARK_MIN_OVR} 이상인 팀은 이 선수에게 전담 마크를 붙입니다.');
    expect(panel).toContain('감독 OVR ${ELITE_FOCAL_ATTENTION_MIN_OVR} 이상인 팀은 이 선수 반대쪽으로 공격을 돌립니다.');
    expect(panel).not.toMatch(/OVR 85 이상|두 명을 붙입니다/);
    expect(AI_ACE_MARK_MIN_OVR).toBe(83);
    expect(ELITE_FOCAL_ATTENTION_MIN_OVR).toBe(85);
  });

  it('a one-step narrow or wide style reads as one phrase', () => {
    const base = { width: 0, tempo: 0, passing: 0, block: 0, freedom: 0, transition: 0, finishing: 0, setPiece: 0 };
    expect(describeTeamStyleColour({ ...base, width: -1, tempo: 1, passing: 1 })).toBe('조금 좁고 빠른 전진 패스');
    expect(describeTeamStyleColour({ ...base, width: 1, tempo: -1 })).toBe('조금 넓고 느린 혼합 전개');
    expect(describeTeamStyleColour({ ...base, width: -2, passing: -1 })).toBe('좁고 짧은 연계');
    expect(describeTeamStyleColour({ ...base, width: -1, passing: 1 })).toBe('조금 좁은 전진 패스');
    expect(describeTeamStyleColour({ ...base, width: 2 })).toBe('넓은 혼합 전개');
    for (let width = -2; width <= 2; width += 1) {
      for (let tempo = -2; tempo <= 2; tempo += 1) {
        for (let passing = -2; passing <= 2; passing += 1) {
          expect(describeTeamStyleColour({ ...base, width, tempo, passing })).not.toMatch(/편 |(?:좁고|넓고) (?:전진|혼합|다이렉트)/);
        }
      }
    }
  });
});

describe('critic-16 · textB-13·15·25 · solo-25: one word for one thing', () => {
  /** Screen and engine text without comments, and without the patterns that rewrite old wording in saved records. */
  const texts = (): [string, string][] =>
    [...Object.entries(COMPONENTS), ...Object.entries(ENGINES)].map(([p, t]) => [
      p,
      t
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/\.replace\(\/.*?\/[gmu]*,/g, '.replace('),
    ]);

  it('the replaced names are gone from the screens', () => {
    const gone = [
      '구단 트로피 보관함', '트로피 룸', '레거시 도감', '도전과제', '전술·상성 도감', '게겐프레싱 전술', '드래프트 풀',
      '쓰리백', '쓰리톱', '베스트 XI', '유일 GK', '포텐 각성', '판매불가', '인버티드 FB', '레지스타', '역할 숙련', 'MY 클럽',
    ];
    for (const [path, text] of texts()) {
      if (path.endsWith('WhatsNewModal.tsx')) continue; // quotes the old names when it lists the changes
      for (const word of gone) expect(text.includes(word), `${path}: ${word}`).toBe(false);
    }
  });

  it('role names fit their chips in plain words', () => {
    expect(PLAYER_ROLE_DEFINITIONS.regista.shortName).toBe('조율사');
    expect(Object.values(PLAYER_ROLE_DEFINITIONS).map((r) => r.shortName)).toContain('인버티드 풀백');
    for (const role of Object.values(PLAYER_ROLE_DEFINITIONS)) expect(role.shortName).not.toMatch(/레지스타| FB$/);
  });

  it('the ability is 스태미나 and what is left of it is 체력', () => {
    expect(src('common/PlayerDetailModal.tsx')).toMatch(/whitespace-nowrap">스태미나<\/div>/);
    expect(src('common/ClubSquadModal.tsx')).toContain('· 스태미나 {p.stamina');
    expect(src('dynasty/OffseasonWizard.tsx')).toContain('스태미나 {c.oldStamina}');
    expect(ENGINES['../engine/matchEngine.ts']).toContain('reasons.push(`스태미나 ${staminaStat}`)');
  });

  it('tactic chips use the short names', () => {
    expect(Object.values(TACTICS).map((t) => t.shortName)).toEqual(['점유율', '압박', '역습', '측면', '밸런스']);
    expect(src('league/SeasonKickoffModal.tsx')).not.toMatch(/TACTICS\[[^\]]+\]\??\.name\b/);
  });
});
