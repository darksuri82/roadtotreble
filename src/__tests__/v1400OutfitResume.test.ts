import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, withWornMasteryOutfit } from '../store/GameContext';
import { DEFAULT_MANAGER_AVATAR } from '../types/game';
import type { GameState, ManagerAvatarConfig } from '../types/game';
import { saveActiveUserProfile } from '../utils/clubPresets';

const base = createInitialState();
const career = (avatar: Partial<ManagerAvatarConfig>, over: Partial<GameState> = {}): GameState => ({
  ...base,
  phase: 'season',
  manager: { ...base.manager, name: '한감독', avatar: { ...DEFAULT_MANAGER_AVATAR, ...avatar } },
  ...over,
});
const profile = (avatar: Partial<ManagerAvatarConfig>) =>
  saveActiveUserProfile({
    clubProfile: base.userClub,
    managerName: '다른 이름',
    managerAvatar: { ...DEFAULT_MANAGER_AVATAR, hairStyle: 'buzz', ...avatar },
  });

describe('v14.0 an outfit equipped at the title screen goes into the career', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('puts the earned outfit on and changes nothing else about him', () => {
    profile({ outfit: 'gold_lapel_suit' });
    const saved = career({ outfit: 'champ_trench' });
    const next = withWornMasteryOutfit(saved);
    expect(next).toEqual({ ...saved, manager: { ...saved.manager, avatar: { ...saved.manager.avatar, outfit: 'gold_lapel_suit' } } });
  });

  it('takes it off again', () => {
    profile({ outfit: 'classic_suit' });
    expect(withWornMasteryOutfit(career({ outfit: 'champ_trench' })).manager.avatar.outfit).toBe('classic_suit');
  });

  it('leaves the clothes chosen in the customizer, another gender, a story and the title as they were', () => {
    profile({ outfit: 'team_tracksuit' });
    const plain = career({ outfit: 'classic_suit' });
    expect(withWornMasteryOutfit(plain)).toBe(plain);
    profile({ gender: 'female', outfit: 'female_champ_trench' });
    expect(withWornMasteryOutfit(plain)).toBe(plain);
    profile({ outfit: 'champ_trench' });
    const story = career({ outfit: 'classic_suit' }, { storyMode: { scenarioId: 'x' } as unknown as GameState['storyMode'] });
    expect(withWornMasteryOutfit(story)).toBe(story);
    const title = career({ outfit: 'classic_suit' }, { phase: 'title' });
    expect(withWornMasteryOutfit(title)).toBe(title);
  });
});
