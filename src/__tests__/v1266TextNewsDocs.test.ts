import { describe, expect, it } from 'vitest';
import { getBatchimKind, josa, josaOf } from '../utils/josa';
import { josa as storyJosa } from '../engine/teamStoryEngine';
import { josa as newsJosa } from '../data/newsTemplates';
import { cleanPatchNoteText } from '../utils/patchNoteDisplay';
import { interpolateEventText } from '../data/managerEvents';
import attackChainSrc from '../engine/attackChainEngine.ts?raw';
import spotlightSrc from '../engine/bigMatchSpotlightEngine.ts?raw';
import transferEngineSrc from '../engine/transferEngine.ts?raw';
import offseasonSrc from '../engine/offseasonEngine.ts?raw';
import {
  BIG_WIN_TEMPLATES,
  NORMAL_MATCH_TEMPLATES,
  TICKET_SELLOUT_TEMPLATES,
} from '../data/newsTemplates';
import type { CommunityTemplateContext } from '../data/newsTemplates';
import {
  getPhilosophyTargetSummary,
  MANAGER_TRAITS,
  MANAGER_TRAIT_LIST,
  PHILOSOPHY_TARGET_MAX,
  PHILOSOPHY_TARGET_MIN,
} from '../data/managerTraits';
import { computePlayerDraftCostM, DRAFT_BUDGET_CAP_M } from '../engine/budgetEngine';
import { createInitialState, gameReducer } from '../store/GameContext';
import { findWinningGoal } from '../engine/fullTimeCard';
import type { MatchEvent } from '../types/league';
import type { Player } from '../types/player';
import pitchBoardSrc from '../components/common/PitchBoard.tsx?raw';
import marketWidgetsSrc from '../components/transfer/MarketSharedWidgets.tsx?raw';
import draftScreenSrc from '../components/draft/DraftScreen.tsx?raw';
import mpDraftBoardSrc from '../components/multiplayer/league/MpLeagueDraftBoard.tsx?raw';
import rouletteSrc from '../components/setup/ManagerRouletteScreen.tsx?raw';
import tacticsGuideSrc from '../components/common/TacticsGuideModal.tsx?raw';
import ffpNoticeSrc from '../components/common/FfpOpeningNoticeModal.tsx?raw';
import injuryGuideSrc from '../components/guide/InjuryMoraleGuideContent.tsx?raw';
import roleGuideSrc from '../components/tactics/PlayerRoleGuideModal.tsx?raw';
import trainingSrc from '../components/league/TrainingGroundTab.tsx?raw';
import kickoffSrc from '../components/league/SeasonKickoffModal.tsx?raw';
import midSeasonSrc from '../components/league/MidSeasonReviewModal.tsx?raw';
import oddsPanelSrc from '../components/common/LiveOddsGraphPanel.tsx?raw';
import { PATCH_NOTES_INITIAL_COUNT } from '../components/common/PatchNotesModal';
import patchNotesModalSrc from '../components/common/PatchNotesModal.tsx?raw';
import newsEngineSrc from '../engine/newsEngine.ts?raw';
import teamStorySrc from '../engine/teamStoryEngine.ts?raw';
import epilogueSrc from '../engine/dynastyEpilogueEngine.ts?raw';
import hallOfFameSrc from '../engine/dynastyHallOfFameEngine.ts?raw';
import trophySrc from '../engine/trophyCabinetEngine.ts?raw';
import cupNewsSrc from '../engine/cupTitleRaceNews.ts?raw';
import cupTemplatesSrc from '../data/cupTitleRaceTemplates.ts?raw';
import clubhouseSrc from '../engine/clubhouseDialogueEngine.ts?raw';
import bridgeSrc from '../components/dynasty/SeasonBridgeStoryModal.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import gameContextSrc from '../store/GameContext.tsx?raw';
import {
  WHATS_NEW_HIGHLIGHT_RANGE,
  WHATS_NEW_MAX_UPDATES,
  WHATS_NEW_TAB_COUNT,
} from '../components/common/WhatsNewModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import tutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { CURRENT_APP_VERSION, PATCH_NOTES } from '../data/patchNotes';
import {
  isInReleaseWindow,
  RELEASE_DEFAULT_TAB_STATE,
  RELEASE_LATEST,
  RELEASE_RANGE,
  RELEASE_TAB_IDS_QUOTED,
} from './releaseWindow';

describe('v12.66 one particle helper', () => {
  it('reads Hangul, digits, percent and Latin endings the way they are spoken', () => {
    expect(josa('맨시티', '을/를')).toBe('맨시티를');
    expect(josa('리버풀', '으로/로')).toBe('리버풀로');
    expect(josa('레알', '이/가')).toBe('레알이');
    expect(josa('손흥민', '은/는')).toBe('손흥민은');
    expect(josa('2-0', '으로/로')).toBe('2-0으로');
    expect(josa('2-1', '으로/로')).toBe('2-1로');
    expect(josa('3-2', '으로/로')).toBe('3-2로');
    expect(josa('7.85', '으로/로')).toBe('7.85로');
    expect(josa('50%', '이/가')).toBe('50%가');
    expect(josa('PSG', '와/과')).toBe('PSG와');
    expect(josa('UCL', '을/를')).toBe('UCL을');
    expect(josa('UCL', '으로/로')).toBe('UCL로');
    expect(josa('AC 밀란', '이/가')).toBe('AC 밀란이');
    expect(josa('Real', '을/를')).toBe('Real을');
    expect(josa(13, '이/가')).toBe('13이');
    expect(josaOf('', '은/는')).toBe('는');
  });

  it('skips a trailing parenthetical when it picks the particle', () => {
    expect(josa('2-1(손흥민)', '을/를')).toBe('2-1(손흥민)을');
    expect(josa('승리(PK)', '으로/로')).toBe('승리(PK)로');
    expect(getBatchimKind('도움(평점 7.85)')).toBe('other');
  });

  it('story and news keep re-exporting the same helper', () => {
    expect(storyJosa).toBe(josa);
    expect(newsJosa).toBe(josa);
  });

  it('news, story, epilogue and cabinet lines no longer hard-code a particle after a name', () => {
    const hardCoded = /\$\{(?![^{}]*(?:Paren|Suffix)\})[^{}]+\}(?:을|를|이|가|은|는|과|와|으로)(?=[\s,.!?·…'"`)])/;
    const sources: Record<string, string> = {
      newsEngine: newsEngineSrc,
      teamStoryEngine: teamStorySrc,
      dynastyEpilogueEngine: epilogueSrc,
      dynastyHallOfFameEngine: hallOfFameSrc,
      trophyCabinetEngine: trophySrc,
      cupTitleRaceNews: cupNewsSrc,
      cupTitleRaceTemplates: cupTemplatesSrc,
      clubhouseDialogueEngine: clubhouseSrc,
      SeasonBridgeStoryModal: bridgeSrc,
      LegacyHubModal: legacyHubSrc,
      GameContext: gameContextSrc,
    };
    for (const [name, src] of Object.entries(sources)) {
      const hit = src.match(hardCoded);
      expect(hit?.[0] ?? null, name).toBeNull();
    }
  });
});

describe('v12.66 no 을(를) left on screen', () => {
  it('goal lines, transfer notes and spotlight verdicts pick one particle', () => {
    const dual = /을\(를\)|이\(가\)|은\(는\)|와\(과\)|과\(와\)|\(으\)로/;
    for (const [name, src] of Object.entries({ attackChainSrc, spotlightSrc, transferEngineSrc, offseasonSrc, gameContextSrc })) {
      expect(src.match(dual)?.[0] ?? null, name).toBeNull();
    }
  });

  it('event text fills the particle for the name it puts in', () => {
    const vars = {
      teamName: '맨시티',
      opponentName: '리버풀',
      managerName: '감독',
      rank: 3,
      streak: 4,
      playerName: '손흥민',
      positionGroup: '수비진',
    } as Parameters<typeof interpolateEventText>[1];
    expect(interpolateEventText('강팀 {opponentName}이(가) 라인을', vars)).toBe('강팀 리버풀이 라인을');
    expect(interpolateEventText('{teamName}을(를) 상대로 {rank}위', vars)).toBe('맨시티를 상대로 3위');
    expect(interpolateEventText('{opponentName}와 맞대결 {streak}연승', vars)).toBe('리버풀과 맞대결 4연승');
    expect(interpolateEventText('{playerName}의 각오', vars)).toBe('손흥민의 각오');
  });
});

describe('v12.66 news accuracy', () => {
  it('calls a win a late winner only when the goals from the 85th minute turned the result', () => {
    // v15.7: the winner is the one the full-time card names, and only from the 85th minute it is a late one
    expect(newsEngineSrc).toMatch(/const winner = findWinningGoal\(events\);\s+return winner && winner\.teamId === USER_CLUB_ID && winner\.minute >= 85/);
    const goal = (teamId: string, minute: number) => ({ type: 'goal', teamId, minute }) as MatchEvent;
    expect(findWinningGoal([goal('me', 30), goal('you', 60), goal('me', 88)])?.minute).toBe(88);
    // 2-0 up, a goal back at the end: the first goal won it, the one in the 88th minute did not
    expect(findWinningGoal([goal('me', 30), goal('me', 88), goal('you', 90)])?.minute).toBe(30);
  });
});

function matchCtx(result: 'W' | 'D' | 'L', venue: 'home' | 'away', goalDiff: number): CommunityTemplateContext {
  return {
    club: '우리 팀', opp: '상대', score: '1 - 1', rank: 3, points: 30, round: 12, mom: '에이스', momRating: '7.8',
    formation: '4-3-3', tacticName: '점유율', player: '에이스', playerOvr: 84, playerAge: 24, playerRating: '7.50',
    goals: 5, assists: 3, cleanSheets: 0, otherClub: '라이벌', otherRank: 4, otherPlayer: '라이벌 에이스', otherGoals: 6,
    ovrBefore: 78, ovrGain: 8, remAdapt: 2, nextWinRound: 19, streak: 3, result, venue, goalDiff,
  };
}

describe('v12.66 community posts match the result', () => {
  it('a draw is never a narrow win, a home game never an away trip, a 1-0 never a rout', () => {
    const draw = matchCtx('D', 'home', 0);
    const fitsDraw = NORMAL_MATCH_TEMPLATES.filter((t) => !t.fits || t.fits(draw)).map((t) => t.id);
    expect(fitsDraw).not.toContain('nm-1'); // 꾸역승
    expect(fitsDraw).not.toContain('nm-2'); // 원정 선방
    expect(fitsDraw).not.toContain('nm-12');
    expect(fitsDraw.length).toBeGreaterThanOrEqual(6);
    const awayDraw = matchCtx('D', 'away', 0);
    expect(NORMAL_MATCH_TEMPLATES.find((t) => t.id === 'nm-2')!.fits!(awayDraw)).toBe(true);
    const narrow = matchCtx('W', 'home', 1);
    const fitsNarrow = BIG_WIN_TEMPLATES.filter((t) => !t.fits || t.fits(narrow)).map((t) => t.id);
    for (const rout of ['bw-1', 'bw-2', 'bw-5']) expect(fitsNarrow).not.toContain(rout);
    expect(fitsNarrow.length).toBeGreaterThanOrEqual(4);
    expect(TICKET_SELLOUT_TEMPLATES.find((t) => t.id === 'tk-boom-4')!.fits!(matchCtx('W', 'away', 2))).toBe(false);
    // the post about our match is picked by the one helper that asks `fits`
    expect(newsEngineSrc).toMatch(/pushTemplatePost\(\{\s*pool: matchPool,\s*ctx: baseCtx,/);
  });

  it('the tactics column waits three rounds unless the warning level rises, and varies its lines', () => {
    expect(newsEngineSrc).toContain('const tacticsExpTopicKey = `tactics-exp-${exposure.tier}-${formation}-${activeTactic}`;');
    expect(newsEngineSrc).toContain('!recentNewsTopicKeys.has(tacticsExpTopicKey)');
    expect(newsEngineSrc).toContain("pickLine('tcb', bodies, `${genKey}-tac-b`)");
  });
});

describe('v12.66 guide numbers come from the game', () => {
  it('reads the elite line, galactico, philosophy, awakening, zone, role, FFP and grant numbers from constants', () => {
    expect(pitchBoardSrc).not.toContain('88+');
    expect(pitchBoardSrc).toContain('{ELITE_PAIR_MIN_OVR}+');
    expect(marketWidgetsSrc).toContain('{ELITE_PAIR_MIN_OVR}+');
    expect(draftScreenSrc).toContain('OVR {GALACTICO_MIN_OVR}+ · 클래식');
    expect(mpDraftBoardSrc).toContain('OVR {GALACTICO_MIN_OVR}+ · 클래식');
    expect(mpDraftBoardSrc).toContain('인접 시너지 ${AWAKENING_FULL_SYNERGY_MIN_LINES}선+');
    expect(rouletteSrc).toContain("getPhilosophyTargetSummary('builder')");
    expect(tacticsGuideSrc).toContain("{getPhilosophyTargetSummary('builder')}");
    expect(tacticsGuideSrc).toContain('{ZONE_XG_BONUS_MAX}');
    expect(tutorialSrc).toContain('{PHILOSOPHY_TARGET_MIN}~{PHILOSOPHY_TARGET_MAX}명');
    expect(tutorialSrc).not.toContain('★ N/11');
    expect(ffpNoticeSrc).not.toContain('€20M');
    expect(injuryGuideSrc).toContain('{FFP_TIER2_LOSS_MORALE_EXTRA}단계');
    expect(roleGuideSrc).toContain('{ROLE_MASTERY_MIN_MATCHES}경기 이상');
    expect(trainingSrc).toContain('코치 가속 ×{STAFF_COACH_DEV_FOCUSED_TRAINING_MULT}');
    const summary = getPhilosophyTargetSummary();
    for (const t of MANAGER_TRAIT_LIST) {
      if (MANAGER_TRAITS[t.id].philosophyTarget > 0) expect(summary).toContain(`${MANAGER_TRAITS[t.id].philosophyTarget}명`);
    }
    expect(PHILOSOPHY_TARGET_MIN).toBeGreaterThan(0);
    expect(PHILOSOPHY_TARGET_MAX).toBeLessThanOrEqual(11);
  });

  it('tells the truth about relieving tactic exposure and drops the swipe hint footers', () => {
    expect(systemGuideSrc).not.toContain('즉시 완화');
    expect(tutorialSrc).not.toContain('즉시 완화');
    for (const src of [kickoffSrc, midSeasonSrc, oddsPanelSrc]) expect(src).not.toContain('좌/우 스와이프');
  });
});

describe('v12.66 auto-complete draft never overspends', () => {
  it('spins a slot again before it goes over the cap', () => {
    for (let run = 0; run < 12; run += 1) {
      let st = createInitialState();
      st = gameReducer(st, { type: 'START_NEW_CAREER' });
      st = gameReducer(st, { type: 'PROCEED_TO_MANAGER_ROULETTE' });
      st = gameReducer(st, { type: 'SELECT_MANAGER_TRAIT', payload: { traitId: MANAGER_TRAIT_LIST[run % MANAGER_TRAIT_LIST.length].id } });
      st = gameReducer(st, { type: 'CONFIRM_MANAGER_TRAIT' });
      st = gameReducer(st, { type: 'AUTO_COMPLETE_DRAFT' });
      const squad = [...st.starters, ...st.bench].filter((p): p is Player => p !== null);
      expect(squad).toHaveLength(16);
      expect(squad.reduce((sum, p) => sum + computePlayerDraftCostM(p), 0)).toBeLessThanOrEqual(DRAFT_BUDGET_CAP_M);
    }
    expect(gameContextSrc).toContain('AUTO_DRAFT_RESPINS');
  });
});

describe('v12.66 patch notes as the player reads them', () => {
  it('shows no file names and no terms for other clubs that the game does not use', () => {
    for (const note of PATCH_NOTES) {
      const texts = [note.codename, note.summary, ...note.sections.flatMap((s) => [s.category, ...s.items])];
      for (const text of texts) {
        const shown = cleanPatchNoteText(text);
        expect(shown, note.version).not.toMatch(/\bAI\b|봇|컴퓨터/);
        expect(shown, note.version).not.toMatch(/[A-Za-z0-9_]\.(?:tsx?|json|sql)\b/);
        expect(shown, note.version).not.toMatch(/회귀 테스트/);
        expect(shown, note.version).not.toMatch(/(?:데이터|선수·구단 정보)(?:을|과|이|은|으로)(?=[\s,.·)]|$)/);
        expect(shown, note.version).not.toMatch(/(?:화면|엔진|자체 점검)(?:를|와|가|는)(?=[\s,.·)]|$)/);
      }
    }
  });

  it('rewrites the words in place and keeps the particle right', () => {
    expect(cleanPatchNoteText('AI 구단 간 이적을 정비했습니다')).toBe('상대 구단 간 이적을 정비했습니다');
    expect(cleanPatchNoteText('`seasonEngine.ts`를 고쳤습니다')).toBe('엔진을 고쳤습니다');
    expect(cleanPatchNoteText('`clubs.ts`과 `players.ts`을 맞췄습니다')).toBe('선수·구단 정보를 맞췄습니다');
    expect(cleanPatchNoteText('판정 강화 (`a.ts` · `b.tsx` 신설)')).toBe('판정 강화');
    expect(cleanPatchNoteText('봇과 컴퓨터')).toBe('상대와 상대');
  });

  it('opens with the recent notes and folds older ones behind one button', () => {
    expect(PATCH_NOTES_INITIAL_COUNT).toBe(12);
    expect(PATCH_NOTES.length).toBeGreaterThan(PATCH_NOTES_INITIAL_COUNT);
    expect(patchNotesModalSrc).toContain('PATCH_NOTES.slice(0, PATCH_NOTES_INITIAL_COUNT)');
    expect(patchNotesModalSrc).toContain('cleanPatchNoteText(entry.summary)');
  });
});

describe('v12.66.0 release', () => {
  it('ships v12.66.0 in the 5-tab window with the guide and the tutorial in step', () => {
    const idx = PATCH_NOTES.findIndex((n) => n.version === 'v12.66.0');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(CURRENT_APP_VERSION).toBe(RELEASE_LATEST);
    expect(PATCH_NOTES[idx].tag).toBe(idx === 0 ? 'LATEST' : 'FEATURE');
    expect(PATCH_NOTES[idx + 1].version).toBe('v12.65.0');
    expect(PATCH_NOTES[idx + 1].tag).toBe('FEATURE');
    expect(PATCH_NOTES.filter((n) => n.tag === 'LATEST')).toHaveLength(1);
    expect(WHATS_NEW_MAX_UPDATES).toBe(5);
    expect(WHATS_NEW_TAB_COUNT).toBe(5);
    expect(WHATS_NEW_HIGHLIGHT_RANGE).toBe(RELEASE_RANGE);
    expect(whatsNewSrc).toContain(RELEASE_DEFAULT_TAB_STATE);
    expect(whatsNewSrc.includes('version="v12.66.0"')).toBe(isInReleaseWindow('v12.66.0'));
    const tabIds = whatsNewSrc.match(/type WhatsNewTabId = ([^;]+);/)?.[1].split('|').map((t) => t.trim()) ?? [];
    expect(tabIds).toEqual(RELEASE_TAB_IDS_QUOTED);
    expect(whatsNewSrc).not.toContain('version="v12.61.0"'); // rolled off with v12.66.0
    const note = [PATCH_NOTES[idx].codename, PATCH_NOTES[idx].summary, ...PATCH_NOTES[idx].sections.flatMap((t) => [t.category, ...t.items])].join('\n');
    expect(note).not.toMatch(/\bAI\b|봇|컴퓨터/);
    expect(note).not.toMatch(/\.tsx?\b/);
    for (const label of ['조사', '극장골', '패치노트']) expect(note).toContain(label);
    expect(systemGuideSrc).toContain('다른 구단끼리의 이적도 실제 명단에 남습니다');
  });
});
