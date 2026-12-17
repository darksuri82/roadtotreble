import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import uclTeamsRaw from '../data/uclTeams.json';
import leaguesRaw from '../data/leagues.json';
import { VERIFIED_CAREER_CLUBS_BY_NAME } from '../data/formerClubs';
import { hasCuratedPlayerAppearance } from '../engine/playerAppearanceEngine';
import {
  CURRENT_APP_VERSION,
  PATCH_NOTES,
} from '../data/patchNotes';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import {
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
  isInReleaseWindow,
} from './releaseWindow';
import type { Player } from '../types/player';

type RawClub = { name: string; topScorers?: string[] };
const ACTIVE = activePlayersRaw as Player[];
const UCL = uclTeamsRaw as Array<{ club: RawClub; roster: Player[] }>;
const LEAGUES = leaguesRaw as Array<{ id: string; clubs: RawClub[] }>;
const ALL = [...ACTIVE, ...UCL.flatMap((t) => t.roster)];
const byId = new Map(ALL.map((p) => [p.id, p]));
const clubOf = (id: string) => {
  const team = UCL.find((t) => t.roster.some((p) => p.id === id));
  return team ? team.club.name : byId.get(id)?.club;
};

describe('v12.67.0 rosters follow the EA FC 27 squads', () => {
  it('puts players at the clubs they really play for', () => {
    const expected: Record<string, string> = {
      'act-073': '아스톤 빌라', // Emiliano Martínez
      'act-066': '파리 생제르맹', // Bradley Barcola
      'act-040': '첼시', // Enzo Fernández
      'act-126': '맨체스터 시티', // Omar Marmoush
      'act-250': '뉴캐슬 유나이티드', // Nick Woltemade
      'act-138': '브라이튼', // Carlos Baleba
      'act-0576': '피오렌티나', // Albert Guðmundsson
      'ucl-feyenoord-p10': '아스널', // Reiss Nelson
      'act-493': '페예노르트', // Ueda Ayase (UCL squad)
      'p-fcb-irankunda': '스포르팅 CP', // Nestory Irankunda (UCL squad)
    };
    for (const [id, club] of Object.entries(expected)) expect(clubOf(id), id).toBe(club);
    expect(byId.get('ucl-feyenoord-p10')?.leagueId).toBe('epl');
    expect(ACTIVE.some((p) => p.id === 'act-493')).toBe(false);
  });

  it('drops players who play outside the game’s 112 clubs', () => {
    for (const name of ['황희찬', '장클레르 토디보', '무사 디아비', '바냐 블라호비치', '소피앙 암라바트']) {
      expect(ALL.some((p) => p.name === name), name).toBe(false);
    }
  });

  it('fills thin squads with real players from the same club', () => {
    const added = ACTIVE.filter((p) => p.id.startsWith('act-v1267-'));
    expect(added).toHaveLength(37);
    const forster = added.find((p) => p.name === '프레이저 포스터');
    expect(forster?.club).toBe('본머스');
    expect(forster?.position).toBe('GK');
    for (const p of added) {
      expect(p.ovr).toBeLessThan(78);
      expect(p.scoutNote).toContain(p.club);
    }
  });

  it('lists players on the line EA FC 27 gives as their main position', () => {
    const expected: Record<string, [string, string]> = {
      'act-488': ['FW', 'ST'], // Giacomo Raspadori
      'act-1100': ['FW', 'ST'], // Dany Mota
      'act-1202': ['FW', 'LW'], // Sofiane Diop
      'act-0685': ['DF', 'RB'], // Sascha Britschgi
      'act-0703': ['DF', 'LB'], // Rafael Obrador
      'act-1074': ['DF', 'LB'], // Miro Muheim
      'act-0390': ['MF', 'CM'], // Francho Serrano
    };
    for (const [id, [line, main]] of Object.entries(expected)) {
      expect(byId.get(id)?.position, id).toBe(line);
      expect(byId.get(id)?.mainPositions[0], id).toBe(main);
    }
  });

  it('gives every club at least 2 GK, 6 DF, 5 MF and 4 FW', () => {
    const count = new Map<string, Record<string, number>>();
    for (const p of ACTIVE) {
      const c = count.get(p.club) ?? { GK: 0, DF: 0, MF: 0, FW: 0 };
      c[p.position] += 1;
      count.set(p.club, c);
    }
    const short = [...count].filter(([, c]) => c.GK < 2 || c.DF < 6 || c.MF < 5 || c.FW < 4).map(([club]) => club);
    expect(short).toEqual([]);
  });

  it('keeps 11 per UCL squad, with a curated look for each', () => {
    expect(UCL.flatMap((t) => t.roster)).toHaveLength(176);
    for (const t of UCL) {
      expect(t.roster, t.club.name).toHaveLength(11);
      for (const p of t.roster) expect(hasCuratedPlayerAppearance(p.id), p.id).toBe(true);
    }
  });

  it('lists top scorers who are at that club', () => {
    for (const club of LEAGUES.flatMap((l) => l.clubs)) {
      const here = new Set(ACTIVE.filter((p) => p.club === club.name).map((p) => p.name));
      for (const name of club.topScorers ?? []) expect(here.has(name), `${club.name}: ${name}`).toBe(true);
    }
    for (const t of UCL) {
      const here = new Set(t.roster.map((p) => p.name));
      for (const name of t.club.topScorers ?? []) expect(here.has(name), `${t.club.name}: ${name}`).toBe(true);
    }
  });

  it('writes scout notes and careers with the current club', () => {
    const clubNames = [...LEAGUES.flatMap((l) => l.clubs.map((c) => c.name)), ...UCL.map((t) => t.club.name)];
    for (const p of ALL) {
      const club = clubOf(p.id)!;
      const other = clubNames.find((c) => c !== club && !club.includes(c) && p.scoutNote.includes(c));
      expect(other, `${p.name} (${club}): ${p.scoutNote}`).toBeUndefined();
    }
    expect(VERIFIED_CAREER_CLUBS_BY_NAME['엔소 페르난데스']).toEqual(['SL 벤피카', '첼시']);
    expect(VERIFIED_CAREER_CLUBS_BY_NAME['브래들리 바르콜라']).toEqual(['올랭피크 리옹', '파리 생제르맹']);
    expect(VERIFIED_CAREER_CLUBS_BY_NAME['닉 볼테마데']?.at(-1)).toBe('뉴캐슬 유나이티드');
  });

  it('spells names the way Korean media writes them', () => {
    const broken = /펠난|갈시아|말틴|말티네|아레크산|아레한|자메스|니코로|니코라|파브로|로드리궤|도민궤|오스칼|비크톨|홀헤|헬만|칼로스|치리스|로벨트|알벨|오리벨|오리펠|마크스 |마크시|크랄크|죄 |케핀|안퇀|눼|뤄|칼르|니크라스|슈미드트|가브리에레|아레산드로|피리프|페리크스|크레멘스|느디아예|쿠리바리|사뭴|브랸|랸 |흐기/;
    const hits = ALL.filter((p) => broken.test(p.name)).map((p) => p.name);
    expect(hits).toEqual([]);
    const names = ALL.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    const spot: Record<string, string> = {
      'act-1270': '곤살루 올리베이라',
      'act-1367': '조르당 르포르',
      'act-0555': '잔루카 가에타노',
      'act-1206': '모르강 상송',
      'act-0198': '대니얼 제임스',
      'act-0199': '도미닉 칼버트르윈',
      'act-0689': '에마누엘레 발레리',
      'act-0645': '예스페르 칼스트룀',
      'act-1293': '니클라스 슈미트',
      'act-0998': '루카 발트슈미트',
      'act-0172': '케빈 단소',
      'act-0685': '사샤 브리치기',
      'ucl-brugge-p4': '브랜던 메헬레',
    };
    for (const [id, name] of Object.entries(spot)) expect(byId.get(id)?.name).toBe(name);
  });
});

describe('v12.67.0 release', () => {
  it('ships v12.67.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.67.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.66.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.67.0"')).toBe(isInReleaseWindow('v12.67.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.62.0"'); // rolled off with v12.67.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b|\.json\b/);
    for (const label of ['EA SPORTS FC 27', '표기', '스카우트 노트']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('실제 소속 그대로 (v12.67)');
    const card = tutorialSrc.slice(
      tutorialSrc.indexOf('v12.67.0: 실제 소속 그대로'),
      tutorialSrc.indexOf('v12.66.0: 읽기 쉬운 기록'),
    );
    expect(card.length).toBeGreaterThan(300);
    expect(card).not.toMatch(/\bAI\b|봇|컴퓨터/);
  });
});
