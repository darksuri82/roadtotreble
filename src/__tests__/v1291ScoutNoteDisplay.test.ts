import { describe, expect, it } from 'vitest';
import activePlayersRaw from '../data/activePlayers.json';
import legendPlayersRaw from '../data/legendPlayers.json';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_SQUADS } from '../data/historicalSquadsData';
import type { Player } from '../types/player';
import { josaOf } from '../utils/josa';
import type { JosaPair } from '../utils/josa';
import { getDisplayScoutNote, isTemplateScoutNote } from '../utils/scoutNoteDisplay';

const ACTIVE = activePlayersRaw as unknown as Player[];
const LEGENDS = legendPlayersRaw as unknown as Player[];

const squadPlayers = (team: { starters?: (Player | null)[]; bench?: (Player | null)[] }): Player[] =>
  [...(team.starters ?? []), ...(team.bench ?? [])].filter((p): p is Player => Boolean(p));

/** the note with club and position names blanked, so two notes from one frame become equal */
const skeleton = (p: Player): string =>
  p.scoutNote
    .split(p.club)
    .join('○')
    .replace(/[A-Z]{2,3}(?:\/[A-Z]{2,3})*/g, '◇')
    .replace(/○[을를]/g, '○을');

describe('v12.91 scouting notes on screen', () => {
  const hidden = ACTIVE.filter((p) => getDisplayScoutNote(p.scoutNote) === null);
  const shown = ACTIVE.filter((p) => getDisplayScoutNote(p.scoutNote) !== null);

  it('hides the stock sentences and keeps every individually written note', () => {
    // measured on the v12.91 data: 1,941 stock · 236 individual out of 2,177
    expect(hidden.length).toBeGreaterThanOrEqual(1850);
    expect(hidden.length).toBeLessThanOrEqual(2000);
    expect(shown.length).toBeGreaterThanOrEqual(200);
    expect(shown.length).toBeLessThanOrEqual(300);
    expect(hidden.length + shown.length).toBe(ACTIVE.length);
  });

  it('hidden notes really are frames shared by several players, and shown ones are not', () => {
    const frames = new Map<string, number>();
    for (const p of ACTIVE) frames.set(skeleton(p), (frames.get(skeleton(p)) ?? 0) + 1);
    for (const p of hidden) expect(frames.get(skeleton(p)), p.scoutNote).toBeGreaterThanOrEqual(2);
    for (const p of shown) expect(frames.get(skeleton(p)), p.scoutNote).toBe(1);
  });

  it('matches the sentence, not the current club, so a transferred player stays consistent', () => {
    for (const note of [
      '첼시 소속 CB 스쿼드 자원',
      '브라이턴 1군 로테이션의 핵심 CDM/CM 선수',
      '아스널의 후방 빌드업과 대인 수비를 이끄는 센터백',
      '바이에른 뮌헨의 확고한 주전 LW 전력',
      '첼시를 이끄는 월드클래스 CAM/RW 핵심 자원',
      '리버풀을 이끄는 월드클래스 ST 핵심 자원',
      'FC 바르셀로나 소속',
    ]) {
      expect(isTemplateScoutNote(note), note).toBe(true);
      expect(getDisplayScoutNote(note), note).toBeNull();
    }
  });

  it('keeps hand-written notes that share a phrase with a frame', () => {
    for (const note of [
      '안정적 선방으로 노팅엄 골문을 지키는 수문장',
      '강력한 볼 운반과 결정력으로 첼시를 이끄는 에이스',
      '오른쪽에서 왼발로 파고들어 패스를 찌르는 윙어',
      '밀란 철벽 수비 로테이션의 핵심 센터백',
      '첼시 소속 가상 선수',
      '내 구단 성골 유스 (17세)',
    ]) {
      expect(getDisplayScoutNote(note), note).toBe(note);
    }
    expect(getDisplayScoutNote('')).toBeNull();
    expect(getDisplayScoutNote('   ')).toBeNull();
    expect(getDisplayScoutNote(undefined)).toBeNull();
  });

  it('never hides a classic, historical-squad or era-best note', () => {
    const historical = Object.values(HISTORICAL_SQUADS).flatMap(squadPlayers);
    const eraBest = ERA_BEST_XI_DREAM_TEAMS.flatMap(squadPlayers);
    expect(LEGENDS.length).toBeGreaterThan(90);
    expect(historical.length).toBeGreaterThan(200);
    expect(eraBest.length).toBeGreaterThan(50);
    const written = [...LEGENDS, ...historical, ...eraBest].map((p) => p.scoutNote);
    for (const note of written) expect(getDisplayScoutNote(note), note).toBe(note);
  });

  it('no note that reaches the screen has a wrong particle after a club name', () => {
    const pairs: [RegExp, JosaPair][] = [
      [/^(을|를)(?=\s|$)/, '을/를'],
      [/^(은|는)(?=\s|$)/, '은/는'],
      [/^(이|가)(?=\s|$)/, '이/가'],
      [/^(과|와)(?=\s|$)/, '과/와'],
      [/^(으로|로)(?=\s|$)/, '으로/로'],
    ];
    const clubs = [...new Set(ACTIVE.map((p) => p.club))];
    for (const p of shown) {
      for (const club of clubs) {
        const at = p.scoutNote.indexOf(club);
        if (at < 0) continue;
        const rest = p.scoutNote.slice(at + club.length);
        for (const [re, pair] of pairs) {
          const hit = re.exec(rest);
          if (hit) expect(hit[1], p.scoutNote).toBe(josaOf(club, pair));
        }
      }
    }
  });
});
