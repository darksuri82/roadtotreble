import { describe, expect, it } from 'vitest';
import { HISTORICAL_PLAYER_LOOK_MAP } from '../data/appearances/historicalPlayers';
import { STORY_PLAYER_LOOK_MAP } from '../data/appearances/storyPlayers';
import { ERA_BEST_XI_DREAM_TEAMS } from '../data/eraBestXiTeams';
import { HISTORICAL_SQUADS } from '../data/historicalSquadsData';
import { getPlayerById } from '../engine/dataLoader';
import {
  generateFallbackPlayerAppearance,
  hasCuratedPlayerAppearance,
  resolvePlayerAppearance,
} from '../engine/playerAppearanceEngine';
import type { Player } from '../types/player';

const men = new Map<string, Player>();
const collect = (value: unknown): void => {
  if (!value || typeof value !== 'object') return;
  if ('id' in value && 'mainPositions' in value) men.set((value as Player).id, value as Player);
  else for (const inner of Object.values(value)) collect(inner);
};
collect(HISTORICAL_SQUADS);
collect(ERA_BEST_XI_DREAM_TEAMS);
const LOOKS = Object.entries(HISTORICAL_PLAYER_LOOK_MAP);
const lastName = (name: string) => name.replace(/\s+\(.*$/, '').split(' ').pop();

describe('v14.0 the faces of the historical teams', () => {
  it('belong to men of those teams and leave their height, which feeds the attributes, alone', () => {
    expect(men.size).toBe(504);
    expect(LOOKS.length).toBeGreaterThan(400);
    for (const [id, look] of LOOKS) {
      const player = men.get(id) as Player;
      expect(player, id).toBeDefined();
      const resolved = resolvePlayerAppearance(player);
      expect(resolved.height, id).toBe(generateFallbackPlayerAppearance(player).height);
      if (typeof look === 'string') continue;
      expect(resolved, id).toMatchObject(look);
    }
  });

  it('are those of the same man in the player database or in the story', () => {
    for (const [id, look] of LOOKS) {
      if (typeof look !== 'string') continue;
      const player = men.get(id) as Player;
      if (Object.hasOwn(STORY_PLAYER_LOOK_MAP, look)) {
        expect(resolvePlayerAppearance(player).skin, id).toBe(resolvePlayerAppearance({ ...player, id: look }).skin);
        continue;
      }
      const same = getPlayerById(look) as Player;
      expect(hasCuratedPlayerAppearance(look), id).toBe(true);
      expect(same.nationalityCode.slice(0, 2), id).toBe(player.nationalityCode.slice(0, 2));
      expect(lastName(same.name), id).toBe(lastName(player.name));
      expect({ ...resolvePlayerAppearance(player), height: null }).toEqual({ ...resolvePlayerAppearance(same), height: null });
    }
  });

  it('a man looks alike in every team he is in', () => {
    const skins = new Map<string, Map<string, number>>();
    for (const p of men.values()) {
      const key = `${p.name}|${p.nationalityCode.slice(0, 2)}`;
      skins.set(key, (skins.get(key) ?? new Map<string, number>()).set(p.id, resolvePlayerAppearance(p).skin));
    }
    const differ = [...skins].filter(([, of]) => new Set(of.values()).size > 1).map(([key, of]) => [key, ...of]);
    expect(differ).toEqual([]);
  });

  it('shows the men it got wrong before as they are', () => {
    const skinOf = (id: string) => resolvePlayerAppearance(men.get(id) as Player).skin;
    for (const id of ['hist-1516-leicester__kante', 'hist-0809-barca__henry', 'hist-0405-chelsea__makelele', 'era60-b-5']) {
      expect(skinOf(id), id).toBeGreaterThanOrEqual(5);
    }
    for (const id of ['hist-0708-manutd__carrick', 'hist-7172-ajax__keizer', 'hist-9495-ajax__r_deboer', 'era00-b-5']) {
      expect(skinOf(id), id).toBe(1);
    }
  });
});
