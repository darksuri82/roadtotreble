import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import clubOfficeSrc from '../components/club/ClubOfficePanels.tsx?raw';
import { AttributeRoutesGuideContent } from '../components/guide/AttributeRoutesGuideContent';
import { GuideClubTierSection } from '../components/guide/GuideClubTierSection';
import {
  buildGuideCounterRows,
  GUIDE_COUNTER_EXPOSURES,
  GUIDE_COUNTER_MANAGER_OVRS,
  GUIDE_COUNTER_STREAKS,
} from '../components/guide/guideCounterRows';
import { InjuryMoraleGuideContent } from '../components/guide/InjuryMoraleGuideContent';
import soloTutorialSrc from '../components/guide/SoloVisualTutorialModal.tsx?raw';
import { SystemGuideModal } from '../components/guide/SystemGuideModal';
import systemGuideSrc from '../components/guide/SystemGuideModal.tsx?raw';
import coachToggleSrc from '../components/league/CoachVariationToggle.tsx?raw';
import liveMatchSrc from '../components/league/LiveMatchBroadcast.tsx?raw';
import tacticsRoomSrc from '../components/league/MatchDayTacticsRoom.tsx?raw';
import globalTopSrc from '../components/legacy/GlobalTop15CelebrationModal.tsx?raw';
import legacyHubSrc from '../components/legacy/LegacyHubModal.tsx?raw';
import { SOLO_LIVE_INTERMISSION_MS, SOLO_LIVE_SPEED_OPTIONS } from '../components/common/SoloLiveScoreboard';
import { TacticsGuideModal } from '../components/common/TacticsGuideModal';
import whatsNewSrc from '../components/common/WhatsNewModal.tsx?raw';
import dreamMatchSrc from '../components/dream/DreamMatchArena.tsx?raw';
import rouletteSrc from '../components/setup/ManagerRouletteScreen.tsx?raw';
import titleSrc from '../components/setup/TitleScreen.tsx?raw';
import { PlayerRoleGuideModal } from '../components/tactics/PlayerRoleGuideModal';
import { FORMATIONS } from '../data/formations';
import { evaluateManagerPlayerSynergy, MANAGER_TRAITS } from '../data/managerTraits';
import { PATCH_NOTES } from '../data/patchNotes';
import { AI_ACE_MARK_MIN_OVR } from '../engine/aiPlayerTacticsEngine';
import { TEAM_CHEMISTRY_LINE_WEIGHTS } from '../engine/chemistryEngine';
import { ALL_PLAYERS, GENERATED_ROTATION_MAX_OVR, LEAGUES } from '../engine/dataLoader';
import { DRAFT_BUDGET_CAP_M, FFP_TIER1_MAX_EXCESS_RATIO } from '../engine/budgetEngine';
import { collectMatchInterventions } from '../engine/interventionImpactEngine';
import { MOMENT_POPUP_SEASON_CAP } from '../engine/managerMomentEngine';
import { CLUTCH_CHASE_START_MINUTE, PROTECT_LEAD_START_MINUTE } from '../engine/pitchTacticalParams';
import { evaluateStaffCoachEffect, STAFF_COACH_LIST } from '../engine/staffCoachEngine';
import {
  estimateCounterSwitchChance,
  evaluateTacticalExposure,
} from '../engine/tacticalAdaptationEngine';
import { TACTIC_LIST } from '../engine/tacticEngine';
import { PLAYER_ROLE_DEFINITIONS } from '../types/tactics';
import { isInReleaseWindow } from './releaseWindow';

const html = (el: ReactElement) => renderToStaticMarkup(el);
/** what a reader sees: tags become spaces, runs of spaces collapse */
const words = (el: ReactElement) =>
  html(el)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');
const noop = () => undefined;
const guide = (tab: 'budget' | 'tactics' | 'squad' | 'transfer' | 'match' | 'legacy') =>
  words(createElement(SystemGuideModal, { onClose: noop, initialTab: tab }));

describe('v12.91 review: the guides say what the game does', () => {
  it('coach rules name the coach that really carries the effect', () => {
    const text = guide('transfer');
    // the matchup edge belongs to the exposure coach, the chemistry to the dressing-room coach
    expect(text).toMatch(/전술 특화[^·]*?그 전술을 쓰면 공격, 중원, 수비가 [+\d.]+씩 오릅니다\. /);
    expect(text).not.toMatch(/그 전술을 쓰면[^.]*\.?[^.]*상성에서 앞설 때/);
    expect(text).toMatch(/맡은 라인이 [+\d.]+ 오릅니다\. /);
    expect(text).toMatch(/전술 노출도가 45% 덜 쌓이고, 상성에서 앞설 때 이득이 1\.18배/);
    expect(text).toMatch(/라커룸 · 케미 팀 케미가 [+\d]+ 오르고, 졌을 때 사기 하락을 1단계 막습니다/);
    expect(text).toMatch(/체력 · 교체 65분부터 체력 소모가 25% 줄고/);
    // and the engine agrees on who carries what
    const holders = (read: (e: ReturnType<typeof evaluateStaffCoachEffect>) => boolean) =>
      STAFF_COACH_LIST.filter((c) => TACTIC_LIST.some((t) => read(evaluateStaffCoachEffect(c.id, t.id)))).map((c) => c.id);
    expect(holders((e) => e.tacticalMatchupMultiplier > 1)).toEqual(['sys_tactical_mastery']);
    expect(holders((e) => e.chemBonus > 0)).toEqual(['sys_locker_room']);
    expect(holders((e) => e.lateStaminaDrainMult < 1)).toEqual(holders((e) => e.subOvrLiftOverride !== null));
  });

  it('the winter window is given per league size, and Ligue 1 is an 18-team league', () => {
    for (const tab of ['transfer', 'legacy'] as const) {
      const text = guide(tab);
      expect(text).toContain('20팀 리그 19R, 18팀 리그 17R');
      expect(text).not.toMatch(/19R, 분데스리가는? 17R\)/);
    }
    expect(LEAGUES.filter((l) => l.clubs.length === 18).map((l) => l.id).length).toBe(2);
  });

  it('the counter table is computed for the manager OVR and the run it prints', () => {
    const rows = buildGuideCounterRows();
    expect(rows.map((r) => r.ovr)).toEqual([...GUIDE_COUNTER_MANAGER_OVRS]);
    for (const row of rows) {
      GUIDE_COUNTER_EXPOSURES.forEach((exposureScore, i) => {
        const chance = estimateCounterSwitchChance({
          exposureScore,
          aiManagerOvr: row.ovr,
          consecutiveExactStreak: GUIDE_COUNTER_STREAKS[i],
        });
        expect(row.chances[i]).toBe(Math.round(chance * 100));
      });
    }
    const text = guide('tactics');
    for (const row of rows) for (const pct of row.chances) expect(text).toContain(`${pct}%`);
    expect(text).toContain(
      `노출도는 ${GUIDE_COUNTER_STREAKS[0]}경기 연속이면 ${GUIDE_COUNTER_EXPOSURES[0]}, ${GUIDE_COUNTER_STREAKS[1]}경기 연속이면 ${GUIDE_COUNTER_EXPOSURES[1]}`,
    );
    expect(text).not.toMatch(/OVR 79 이하|OVR 80~84/);
    // the printed exposure is what a plain run of one shape and one tactic really reaches
    GUIDE_COUNTER_STREAKS.forEach((streak, i) => {
      const history = Array.from({ length: streak }, (_, k) => ({
        formation: '4-2-3-1' as const,
        tactic: 'balanced' as const,
        round: k + 1,
        competition: 'league' as const,
      }));
      const { exposureScore } = evaluateTacticalExposure({ history, formation: '4-2-3-1', tactic: 'balanced' });
      expect(exposureScore).toBe(GUIDE_COUNTER_EXPOSURES[i]);
    });
  });

  it('five synergy lines, by the names on the pitch', () => {
    const squad = guide('squad');
    const codex = words(createElement(TacticsGuideModal, { open: true, onClose: noop }));
    for (const text of [squad, codex]) {
      for (const name of ['구단', '성골', '국적', '스타일', '86+']) expect(text).toContain(name);
      expect(text).toMatch(/우리 유스 출신이 같은 유스 출신, 29세 이상 OVR 86\+ 선배/);
      expect(text).not.toMatch(/시너지 네 가지|엘리트/);
    }
    expect(soloTutorialSrc).toContain('시너지 선 다섯 가지');
    expect(soloTutorialSrc).toContain('성골(우리 유스)');
    expect(Object.keys(TEAM_CHEMISTRY_LINE_WEIGHTS)).toHaveLength(5);
  });

  it('opposing managers have one number with one name, and one threshold for the ace mark', () => {
    const codex = words(createElement(TacticsGuideModal, { open: true, onClose: noop }));
    const roles = words(createElement(PlayerRoleGuideModal, { open: true, onClose: noop, initialTab: 'steps' }));
    for (const text of [codex, roles, guide('tactics')]) {
      expect(text).not.toContain('지휘력');
      expect(text).toContain(`감독 OVR ${AI_ACE_MARK_MIN_OVR} 이상`);
    }
    expect(dreamMatchSrc).not.toContain('지휘력');
    expect(tacticsRoomSrc).toContain('감독 OVR {oppManager.ovr}');
  });

  it('one name for the tactics codex and five zones as the match screen calls them', () => {
    for (const source of [liveMatchSrc, tacticsRoomSrc]) {
      expect(source).not.toMatch(/상성 도감/);
      expect(source).toContain('전술 도감');
    }
    const codex = words(createElement(TacticsGuideModal, { open: true, onClose: noop }));
    expect(codex).toContain('중원, 측면, 전환(뒷공간), 박스, 압박');
    for (const zone of ['중원 ▲', '측면 ▲', '전환 ▬', '박스 ▬', '압박 ▼']) expect(soloTutorialSrc).toContain(zone);
  });

  it('buttons and windows are called what the screen calls them', () => {
    const injury = words(createElement(InjuryMoraleGuideContent));
    const tactics = guide('tactics');
    for (const text of [injury, tactics]) expect(text).not.toContain('빠른 진행');
    expect(injury).toContain('경기 스킵');
    expect(tactics).toContain('[코치 변주 켬]을 누르면 꺼집니다');
    expect(coachToggleSrc).toContain("코치 변주 {on ? '켬' : '끔'}");
    expect(injury).not.toContain('보통해야');
    const records = guide('legacy');
    expect(records).toContain('리그 우승과 리그 MVP 배당을 봅니다. 발롱도르 배당은 챔피언스리그 화면에서 봅니다.');
    expect(records).not.toMatch(/하루 랭킹|1대1 대결|\[타이틀\]|도전과제/);
    expect(records).toContain('일일 랭킹');
    expect(records).toContain('1대1 블라인드 대전');
    expect(systemGuideSrc).not.toMatch(/이적창|특별창/);
    expect(`${globalTopSrc}${legacyHubSrc}`).not.toMatch(/오늘의 랭킹|1대1 대결/);
    expect(soloTutorialSrc).not.toMatch(/\[\?\]|맨 위 \[가이드\]|\[타이틀\]/);
  });

  it('no guide table needs sideways scrolling, and every wide one folds on a phone', () => {
    const pages = [
      ...(['budget', 'tactics', 'squad', 'transfer', 'match', 'legacy'] as const).map((tab) =>
        html(createElement(SystemGuideModal, { onClose: noop, initialTab: tab })),
      ),
      html(createElement(InjuryMoraleGuideContent)),
      html(createElement(AttributeRoutesGuideContent)),
    ];
    for (const page of pages) expect(page).not.toMatch(/min-w-\[\d{3,}px\]/);
    const routes = html(createElement(AttributeRoutesGuideContent));
    expect(routes).toContain('sm:grid-cols-(--guide-cols)');
    expect(routes).toContain('basis-full');
  });

  it('formation notes never call the same rival a strength and a weakness', () => {
    const ids = Object.keys(FORMATIONS);
    for (const cfg of Object.values(FORMATIONS)) {
      const named = (text: string) => ids.filter((id) => new RegExp(`(?<![\\d-])${id}(?![\\d-])`).test(text));
      const both = named(cfg.strengthSummary).filter((id) => named(cfg.weaknessSummary).includes(id));
      expect(both, cfg.id).toEqual([]);
      expect(`${cfg.name}${cfg.description}${cfg.strengthSummary}${cfg.weaknessSummary}`).not.toMatch(/쓰리/);
    }
    expect(FORMATIONS['4-3-3'].strengthSummary).toContain('측면 공격도 압박도 빠지지 않음');
  });

  it('the phone is described by who really writes', () => {
    const line = '홍보팀, 주장, 선수, 코치진, 사업팀이 묻고 이사회, 스폰서, 에이전트, 선수가 소식을 전합니다.';
    const notes = PATCH_NOTES.find((n) => n.version === 'v12.91.0')!.sections.flatMap((s) => s.items);
    // v13.1.0 the guide and the tutorial also name the three who write since then
    const now = '홍보팀, 주장, 선수, 코치진, 사업팀, 기자, 상대 감독이 묻고 이사회, 스폰서, 에이전트, 옛 제자가 소식을 전합니다.';
    expect(words(createElement(GuideClubTierSection))).toContain(now);
    expect(soloTutorialSrc).toContain(now);
    expect(notes.some((i) => i.includes(line))).toBe(true);
    expect(notes.find((i) => i.startsWith('**구단 현황**'))).toContain('[구단 업무]의 수지');
    // the season cap on face-to-face scenes is the one the notes promise
    expect(MOMENT_POPUP_SEASON_CAP).toBe(10);
    expect(notes.some((i) => i.includes('한 시즌에 많아야 열 번'))).toBe(true);
    if (isInReleaseWindow('v12.91.0')) expect(whatsNewSrc).toContain('한 시즌에 많아야 열 번');
    expect(words(createElement(InjuryMoraleGuideContent))).toContain('한 시즌에 많아야 10번');
  });

  it('a first visit finds the tutorial from the update window', () => {
    if (isInReleaseWindow('v12.91.0')) expect(whatsNewSrc).toContain('시즌 화면의 [핸드폰] 버튼으로 엽니다');
    expect(whatsNewSrc).toMatch(/onOpenTutorial && \([\s\S]{0,700}입문 튜토리얼/);
    expect(titleSrc).toMatch(/onOpenTutorial=\{\s*careerSave \|\| seasonCount > 0\s*\? undefined/);
  });

  it('new words come with a short meaning', () => {
    expect(soloTutorialSrc).toContain('클래식(시대별 스타)');
    expect(rouletteSrc).toContain('ATT(A)는 공격, MID(M)는 중원, DEF(D)는 수비, xG는 기대 득점입니다.');
    expect(clubOfficeSrc).toContain('협상 버튼의 숫자는 상대가 받아들일 확률입니다.');
    expect(clubOfficeSrc).not.toContain("byId.get(oppId)?.shortName");
  });

  it('the draft bar of the tutorial is drawn to its own numbers', () => {
    expect(soloTutorialSrc).toContain('FFP 2단계(€{tier2CapM}M)까지');
    expect(soloTutorialSrc).not.toMatch(/width: '\d+%'|left: '\d+%'/);
    expect(Math.round(DRAFT_BUDGET_CAP_M * (1 + FFP_TIER1_MAX_EXCESS_RATIO))).toBe(920);
  });

  it('particles follow the number or name in front of them', () => {
    expect(soloTutorialSrc).toContain("josa(String(EXPOSURE_DANGER_THRESHOLD), '을/를')");
    const [sub] = collectMatchInterventions({
      log: [],
      liveSubs: [{ minute: 60, inPlayerId: 'in', inPlayerName: '클레망 르루', outPlayerId: 'out', outPlayerName: '아무개' }] as never,
    });
    expect(sub.label).toBe('클레망 르루 투입');
  });

  it('the bench trait asks for stamina, the ability, not for what is left of it', () => {
    const runner = ALL_PLAYERS.find((p) => (p.stamina ?? 0) >= 86)!;
    const fit = evaluateManagerPlayerSynergy(runner, 'super_sub');
    expect(fit.isMatch).toBe(true);
    expect(fit.reason).toContain(`스태미나 ${runner.stamina}`);
    expect(MANAGER_TRAITS.super_sub.draftGuideTip).toContain('스태미나 86 이상');
  });

  it('the numbers still typed by hand match the engine', () => {
    expect(guide('match')).toContain(
      `한 경기를 ${SOLO_LIVE_SPEED_OPTIONS.map((ms) => `${ms / 1000}초`).join(', ')}로 보여 주고 ${SOLO_LIVE_INTERMISSION_MS / 1000}초 쉬었다`,
    );
    expect(systemGuideSrc).toContain(
      `${CLUTCH_CHASE_START_MINUTE}분부터 지고 있는 팀은 승부를 걸고, ${PROTECT_LEAD_START_MINUTE}분부터 앞선 팀은 지키려 합니다`,
    );
    expect(guide('legacy')).toContain(`OVR은 ${GENERATED_ROTATION_MAX_OVR}까지입니다`);
  });

  it('role and tactic names in the guides match the ones on the cards', () => {
    const tactics = guide('tactics');
    for (const id of ['false_nine', 'box_to_box', 'shadow_striker', 'tuck_in_fb', 'overlapping_wb', 'covering_stopper'] as const) {
      expect(tactics).toContain(PLAYER_ROLE_DEFINITIONS[id].name);
    }
    for (const t of TACTIC_LIST) expect(tactics).toContain(t.shortName);
    expect(tactics).not.toMatch(/선수비 후역습|게겐프레싱/);
  });
});
