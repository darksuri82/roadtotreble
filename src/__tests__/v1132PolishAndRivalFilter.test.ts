import { describe, expect, it } from 'vitest';
import {
  BIG_WIN_TEMPLATES,
  BOSMAN_BUYOUT_TEMPLATES,
  DRAMATIC_COMEBACK_TEMPLATES,
  FA_CONTRACT_DRAMA_TEMPLATES,
  LOSS_TEMPLATES,
  NORMAL_MATCH_TEMPLATES,
  TACTICS_ALERT_TEMPLATES,
  TOUCHLINE_TACTICS_TEMPLATES,
  YOUTH_DEBUT_TEMPLATES,
  type CommunityTemplateContext,
} from '../data/newsTemplates';
import { isRivalClub, isWorthyRivalBetrayal } from '../engine/offseasonEngine';
import { resolveSeasonBridgeNarrative } from '../components/dynasty/SeasonBridgeStoryModal';
import type { FormerUserPlayerRecord } from '../types/dynasty';
import type { Club, StandingRow } from '../types/league';

function makeClub(id: string, name: string, att: number, mid: number, def: number): Club {
  return {
    id,
    name,
    shortName: name.slice(0, 3),
    att,
    mid,
    def,
    formation: '4-3-3',
    defaultTactic: 'balanced',
    primaryColor: '#cc0000',
    secondaryColor: '#ffffff',
    topScorers: ['A', 'B', 'C'],
  };
}

function makeStanding(teamId: string, played: number): StandingRow {
  return {
    teamId,
    teamName: teamId,
    shortName: teamId,
    primaryColor: '#111111',
    secondaryColor: '#ffffff',
    played,
    won: Math.floor(played / 2),
    drawn: 1,
    lost: Math.max(0, played - Math.floor(played / 2) - 1),
    goalsFor: played,
    goalsAgainst: played,
    goalDifference: 0,
    points: Math.floor(played / 2) * 3 + 1,
    form: [],
    isUser: false,
  };
}

function makeFormerRec(overrides: Partial<FormerUserPlayerRecord> = {}): FormerUserPlayerRecord {
  return {
    playerId: 'p-1',
    playerName: '테스트 에이스',
    position: 'FW',
    ovrAtDeparture: 86,
    departedSeason: 1,
    departureType: 'fa_release',
    appearances: 24,
    goals: 14,
    assists: 6,
    cleanSheets: 0,
    wonTrophyWithUser: true,
    wasAwakenedByUser: false,
    wasYouthGraduate: false,
    ...overrides,
  };
}

const META_TERMS = /(^|[^A-Za-z])AI([^A-Za-z]|$)|봇|컴퓨터/;

describe('v11.3.2 Strict Rival Club Filter, Betrayal Gate & Expanded Prose Variety', () => {
  it('excludes mid-table and lower-table clubs from isRivalClub', () => {
    const midTable = makeClub('betis', '레알 베티스', 77, 76, 76); // 76.3
    const upperMid = makeClub('villa', '아스톤 빌라', 80, 80, 80); // 80.0
    const domesticGiant = makeClub('arsenal', '아스널', 85, 84, 84); // 84.3
    const foreignMid = makeClub('stuttgart', 'VfB 슈투트가르트', 78, 78, 77); // 77.7
    const foreignSuper = makeClub('real', '레알 마드리드', 86, 85, 84); // 85.0

    // Even if mid-table is temporarily 2nd in round 3, it is NOT a rival
    const earlyStandings = [
      makeStanding('user-club', 3),
      makeStanding('betis', 3),
      makeStanding('villa', 3),
    ];
    expect(
      isRivalClub({
        club: midTable,
        clubLeagueId: 'epl',
        userLeagueId: 'epl',
        userLeagueStandings: earlyStandings,
      }),
    ).toBe(false);
    expect(
      isRivalClub({
        club: upperMid,
        clubLeagueId: 'epl',
        userLeagueId: 'epl',
        userLeagueStandings: earlyStandings,
      }),
    ).toBe(false);

    // Even at round 20, rank 5 upper-mid club (80.0) is NOT a rival
    const midSeasonStandings = [
      makeStanding('user-club', 20),
      makeStanding('arsenal', 20),
      makeStanding('mci', 20),
      makeStanding('liv', 20),
      makeStanding('villa', 20),
    ];
    expect(
      isRivalClub({
        club: upperMid,
        clubLeagueId: 'epl',
        userLeagueId: 'epl',
        userLeagueStandings: midSeasonStandings,
      }),
    ).toBe(false);

    // True domestic giant & foreign superclub ARE rivals; foreign mid-table is NOT
    expect(
      isRivalClub({
        club: domesticGiant,
        clubLeagueId: 'epl',
        userLeagueId: 'epl',
        userLeagueStandings: midSeasonStandings,
      }),
    ).toBe(true);
    expect(
      isRivalClub({
        club: foreignMid,
        clubLeagueId: 'bundesliga',
        userLeagueId: 'epl',
      }),
    ).toBe(false);
    expect(
      isRivalClub({
        club: foreignSuper,
        clubLeagueId: 'laliga',
        userLeagueId: 'epl',
      }),
    ).toBe(true);
  });

  it('gates shock rival betrayal headlines to genuinely impactful former stars', () => {
    // Low-appearance bench player should NOT trigger shock betrayal
    expect(
      isWorthyRivalBetrayal({
        playerOvr: 84,
        formerRecord: makeFormerRec({ appearances: 4, goals: 1, assists: 0 }),
        transferKind: 'fa_departure',
      }),
    ).toBe(false);

    // Voluntary trade of an OVR 84 regular should NOT trigger shock betrayal
    expect(
      isWorthyRivalBetrayal({
        playerOvr: 84,
        formerRecord: makeFormerRec({ appearances: 20, goals: 5, assists: 3 }),
        transferKind: 'trade',
      }),
    ).toBe(false);

    // True OVR 86+ key star leaving on FA SHOULD trigger
    expect(
      isWorthyRivalBetrayal({
        playerOvr: 86,
        formerRecord: makeFormerRec({ appearances: 26, goals: 15, assists: 7 }),
        transferKind: 'fa_departure',
      }),
    ).toBe(true);

    // Awakened / homegrown star (OVR 84+) leaving SHOULD trigger
    expect(
      isWorthyRivalBetrayal({
        playerOvr: 84,
        formerRecord: makeFormerRec({ wasAwakenedByUser: true, appearances: 18 }),
        transferKind: 'trade',
      }),
    ).toBe(true);
  });

  it('expanded news templates have zero meta terms and expanded bridge narratives vary across clubs', () => {
    const ctx: CommunityTemplateContext = {
      club: '신농유나이티드',
      opp: '아스널',
      score: '3 - 1',
      rank: 1,
      points: 68,
      round: 28,
      mom: '케난 일디즈',
      momRating: '8.7',
      formation: '4-2-3-1',
      tacticName: '측면',
      player: '케난 일디즈',
      playerOvr: 90,
      playerAge: 22,
      playerRating: '8.5',
      goals: 18,
      assists: 9,
      cleanSheets: 0,
      otherClub: '레알 마드리드',
      otherRank: 2,
      otherPlayer: '비니시우스',
      otherGoals: 17,
      ovrBefore: 86,
      ovrGain: 4,
      remAdapt: 0,
      nextWinRound: 29,
      streak: 5,
      feeM: 55,
      fromClub: '신농유나이티드',
      formerSummary: '1시즌 18골',
    };
    const banks = [
      BIG_WIN_TEMPLATES,
      LOSS_TEMPLATES,
      NORMAL_MATCH_TEMPLATES,
      TACTICS_ALERT_TEMPLATES,
      FA_CONTRACT_DRAMA_TEMPLATES,
      BOSMAN_BUYOUT_TEMPLATES,
      DRAMATIC_COMEBACK_TEMPLATES,
      YOUTH_DEBUT_TEMPLATES,
      TOUCHLINE_TACTICS_TEMPLATES,
    ];
    for (const bank of banks) {
      expect(bank.length).toBeGreaterThanOrEqual(3);
      for (const tpl of bank) {
        const joined = [tpl.title(ctx), tpl.body(ctx), ...tpl.comments(ctx).map((c) => c.text)].join(' ');
        expect(META_TERMS.test(joined)).toBe(false);
      }
    }

    const titles = new Set(
      ['FC 서울', '아스널', '신농유나이티드', '바이에른', '인테르', '리버풀'].map(
        (clubName) =>
          resolveSeasonBridgeNarrative({
            seasonNumber: 1,
            clubName,
            managerName: '감독',
            leagueKoreanName: '프리미어리그',
            finalLeagueRank: 1,
            leagueLosses: 2,
            cupWon: false,
            uclWon: false,
            isTreble: false,
            priorLeagueTitles: 0,
            priorUclTitles: 0,
          }).title,
      ),
    );
    expect(titles.size).toBeGreaterThanOrEqual(2);
  });
});
