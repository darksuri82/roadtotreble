import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FEMALE_OUTFIT_OPTIONS,
  getManagerAvatarHiResRects,
  getOutfitOptionsForGender,
  MALE_OUTFIT_OPTIONS,
  normalizeAvatarForGender,
  resolveManagerRigSourceFromAvatar,
} from '../components/common/PixelManagerAvatar';
import {
  getOpenOutfitOptions,
  getOutfitLock,
  ProfileCustomizerModal,
} from '../components/common/ProfileCustomizerModal';
import profileModalSrc from '../components/common/ProfileCustomizerModal.tsx?raw';
import { MpProfileCustomizerModal } from '../components/multiplayer/MpProfileCustomizerModal';
import { MASTERY_DEFINITIONS, masteryForOutfit } from '../data/masteryCodex';
import {
  buildCharacterSpriteSheet,
  resolveAiManagerAppearance,
  resolveManagerAppearance,
} from '../engine/clubhouseCharacterSprites';
import clubhouseSpritesSrc from '../engine/clubhouseCharacterSprites.ts?raw';
import {
  bakeManagerFrameGrid,
  MANAGER_RIG_CELL,
  type ManagerRigArmPose,
  type ManagerRigSource,
  type ManagerRigView,
} from '../engine/clubhouseManagerRig';
import { createEmptyMasteryState, MASTERY_BACKUP_KEY } from '../engine/masteryState';
import type { PixelGrid } from '../engine/pixelGrid';
import type { ManagerGenderId, ManagerHairStyleId, ManagerOutfitId } from '../types/game';
import type { MasteryId, MasteryStorageState } from '../types/mastery';
import { DEFAULT_USER_CLUB_PROFILE } from '../utils/clubPresets';

/** Pinned: what everybody could wear up to v13.3.0. */
const OLD_OUTFITS: Record<ManagerGenderId, readonly ManagerOutfitId[]> = {
  male: ['classic_suit', 'navy_coat', 'team_tracksuit', 'casual_shirt', 'puffer_jacket', 'tuxedo', 'sweater_vest', 'leather_jacket', 'team_polo'],
  female: ['female_blazer', 'female_trench', 'female_tracksuit', 'female_knit_skirt', 'female_coat_scarf', 'female_puffer', 'female_cardigan', 'female_team_polo'],
};
/** v15.3 ten more for her, free from the start */
const V153_OUTFITS: readonly ManagerOutfitId[] = ['female_knit_dress', 'female_crop_denim', 'female_halter_slacks', 'female_tweed_set', 'female_leather_skirt', 'female_evening_dress', 'female_sundress', 'female_tank_shorts', 'female_vneck_knit', 'female_wrap_dress'];
const FREE_OUTFITS: Record<ManagerGenderId, readonly ManagerOutfitId[]> = { male: OLD_OUTFITS.male, female: [...OLD_OUTFITS.female, ...V153_OUTFITS] };
const PAIRS: readonly (readonly [ManagerOutfitId, ManagerOutfitId, string, MasteryId])[] = [
  ['champ_trench', 'female_champ_trench', '챔피언 트렌치', 'three_nations'],
  ['gold_lapel_suit', 'female_gold_lapel_suit', '골드 라펠 수트', 'threepeat'],
  ['vintage_cardigan', 'female_vintage_cardigan', '빈티지 가디건', 'story_twelve_stars'],
  ['heritage_scarf_coat', 'female_heritage_scarf_coat', '머플러 코트', 'small_club_treble'],
];
const TROPHY: Record<ManagerGenderId, readonly ManagerOutfitId[]> = {
  male: PAIRS.map((p) => p[0]),
  female: PAIRS.map((p) => p[1]),
};
const GENDERS: readonly ManagerGenderId[] = ['male', 'female'];
const VIEWS: readonly ManagerRigView[] = ['front', 'back', 'side'];
const POSES: readonly ManagerRigArmPose[] = ['arms_up', 'fist_pump', 'arms_crossed', 'hands_on_head', 'hands_up'];
/** one short and one long cut, so the back is seen both bare and under hair */
const HAIRS: Record<ManagerGenderId, readonly ManagerHairStyleId[]> = {
  male: ['buzz', 'fluffy'],
  female: ['pixie', 'long_wave'],
};
/** every cell a manager is baked in: 4 walk frames x 3 views, then the arm poses */
const CELLS: readonly { view: ManagerRigView; frame: number; pose?: ManagerRigArmPose }[] = [
  ...VIEWS.flatMap((view) => [0, 1, 2, 3].map((frame) => ({ view, frame }))),
  ...POSES.map((pose) => ({ view: 'front' as const, frame: 0, pose })),
];

function source(gender: ManagerGenderId, outfit: ManagerOutfitId, hairStyle = HAIRS[gender][0]): ManagerRigSource {
  return resolveManagerRigSourceFromAvatar({ gender, skinTone: 'peach', hairStyle, hairColor: 'brown', outfit }, '#c8102e', '#ffffff');
}
function bake(src: ManagerRigSource, cell: (typeof CELLS)[number]): PixelGrid {
  return bakeManagerFrameGrid(src, cell.view, cell.frame, 'default', cell.pose ? { armPose: cell.pose } : {});
}
function pixels(g: PixelGrid): (string | null)[] {
  return Array.from({ length: g.w * g.h }, (_, i) => g.get(i % g.w, Math.floor(i / g.w)) ?? null);
}
interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  painted: number;
}
function box(px: readonly (string | null)[]): Box {
  const b: Box = { x0: 99, x1: -1, y0: 99, y1: -1, painted: 0 };
  px.forEach((c, i) => {
    if (!c) return;
    const x = i % MANAGER_RIG_CELL;
    const y = Math.floor(i / MANAGER_RIG_CELL);
    b.x0 = Math.min(b.x0, x);
    b.x1 = Math.max(b.x1, x);
    b.y0 = Math.min(b.y0, y);
    b.y1 = Math.max(b.y1, y);
    b.painted += 1;
  });
  return b;
}
const differing = (a: readonly (string | null)[], b: readonly (string | null)[]) => a.filter((c, i) => c !== b[i]).length;

function masteryWith(...ids: MasteryId[]): MasteryStorageState {
  const state = createEmptyMasteryState();
  for (const id of ids) state.unlockedAt[id] = '2026-12-24T00:00:00.000Z';
  return state;
}

/** Renders the window as it opens on a device that holds `mastery`. */
function renderCustomizer(
  mastery: MasteryStorageState | null,
  gender: ManagerGenderId,
  outfit: ManagerOutfitId,
  Modal: typeof ProfileCustomizerModal = ProfileCustomizerModal,
): string {
  const store = new Map<string, string>();
  if (mastery) store.set(MASTERY_BACKUP_KEY, JSON.stringify(mastery));
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('localStorage', localStorage);
  return renderToStaticMarkup(
    createElement(Modal, {
      initialNickname: '김감독',
      initialAvatar: { gender, skinTone: 'peach', hairStyle: HAIRS[gender][0], hairColor: 'brown', outfit },
      initialClubProfile: DEFAULT_USER_CLUB_PROFILE,
      onApply: () => undefined,
      onClose: () => undefined,
    }),
  );
}
/** The <button> that carries an outfit's label (the whole tag with its content). */
function outfitButton(html: string, label: string): string {
  const hit = html.split('<button').find((part) => part.slice(0, part.indexOf('</button>')).includes(`>${label}</span>`));
  expect(hit, label).toBeDefined();
  return (hit as string).slice(0, (hit as string).indexOf('</button>'));
}

describe('v14.0 trophy wear (4 outfits, one id per gender)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('1. the catalogues are the old outfits, untouched and in order, then the four trophy outfits', () => {
    expect(MALE_OUTFIT_OPTIONS.map((o) => o.id)).toEqual([...FREE_OUTFITS.male, ...TROPHY.male]);
    expect(FEMALE_OUTFIT_OPTIONS.map((o) => o.id)).toEqual([...FREE_OUTFITS.female, ...TROPHY.female]);
    for (const [male, female, label] of PAIRS) {
      expect(MALE_OUTFIT_OPTIONS.find((o) => o.id === male)?.label).toBe(label);
      expect(FEMALE_OUTFIT_OPTIONS.find((o) => o.id === female)?.label).toBe(label);
    }
    // the codex names the same pairs
    const rewarded = MASTERY_DEFINITIONS.flatMap((m) => (m.reward?.kind === 'outfit' ? [m.reward.id] : []));
    expect(rewarded.sort()).toEqual([...TROPHY.male].sort());
    for (const m of MASTERY_DEFINITIONS) {
      if (m.reward?.kind !== 'outfit') continue;
      const { id, femaleId, label } = m.reward;
      expect(PAIRS.some((p) => p[0] === id && p[1] === femaleId && p[2] === label && p[3] === m.id)).toBe(true);
    }
  });

  it('2. a change of gender keeps the trophy outfit, both ways, and leaves the old mapping alone', () => {
    const base = { skinTone: 'peach', hairStyle: 'buzz', hairColor: 'brown' } as const;
    for (const [male, female] of PAIRS) {
      for (const outfit of [male, female]) {
        for (const gender of GENDERS) {
          const expected = gender === 'male' ? male : female;
          expect(normalizeAvatarForGender({ ...base, gender, outfit }).outfit).toBe(expected);
          expect(normalizeAvatarForGender({ ...base, gender: 'male', outfit }, gender).outfit).toBe(expected);
          expect(normalizeAvatarForGender({ ...base, gender: 'female', outfit }, gender).outfit).toBe(expected);
        }
      }
      const there = normalizeAvatarForGender({ ...base, gender: 'male', outfit: male }, 'female');
      expect(normalizeAvatarForGender(there, 'male').outfit).toBe(male);
    }
    const to = (outfit: ManagerOutfitId, gender: ManagerGenderId) => normalizeAvatarForGender({ ...base, outfit }, gender).outfit;
    expect(FREE_OUTFITS.male.map((o) => to(o, 'female'))).toEqual([
      'female_blazer', 'female_trench', 'female_tracksuit', 'female_knit_skirt', 'female_puffer', 'female_blazer', 'female_cardigan', 'female_coat_scarf', 'female_team_polo',
    ]);
    expect(OLD_OUTFITS.female.map((o) => to(o, 'male'))).toEqual([
      'classic_suit', 'navy_coat', 'team_tracksuit', 'casual_shirt', 'navy_coat', 'puffer_jacket', 'sweater_vest', 'team_polo',
    ]);
    expect(V153_OUTFITS.map((o) => to(o, 'male'))).toEqual([
      'sweater_vest', 'casual_shirt', 'classic_suit', 'classic_suit', 'leather_jacket', 'tuxedo', 'casual_shirt', 'team_polo', 'sweater_vest', 'classic_suit',
    ]);
  });

  it('3. every view, walk frame and arm pose is painted inside the margins of the old outfits, on the same floor', () => {
    for (const gender of GENDERS) {
      for (const hair of HAIRS[gender]) {
        for (const cell of CELLS) {
          const old = FREE_OUTFITS[gender].map((o) => box(pixels(bake(source(gender, o, hair), cell))));
          const least = (k: keyof Box) => Math.min(...old.map((b) => b[k]));
          const most = (k: keyof Box) => Math.max(...old.map((b) => b[k]));
          for (const o of TROPHY[gender]) {
            const tag = `${o} ${hair} ${cell.view} ${cell.frame} ${cell.pose ?? ''}`;
            const b = box(pixels(bake(source(gender, o, hair), cell)));
            expect(b.painted, tag).toBeGreaterThanOrEqual(least('painted') * 0.95);
            expect(b.x0, tag).toBeGreaterThanOrEqual(least('x0'));
            expect(b.x1, tag).toBeLessThanOrEqual(most('x1'));
            expect(b.y0, tag).toBeGreaterThanOrEqual(least('y0'));
            // the soles stand on a row the old outfits stand on
            expect(old.map((p) => p.y1), tag).toContain(b.y1);
            // and nothing reaches the edge of the cell
            expect(Math.min(b.x0, b.y0), tag).toBeGreaterThan(0);
            expect(Math.max(b.x1, b.y1), tag).toBeLessThan(MANAGER_RIG_CELL - 1);
          }
        }
      }
    }
  }, 60_000);

  it('4. each trophy outfit differs from every other outfit of its gender in front, back and side', () => {
    for (const gender of GENDERS) {
      for (const view of VIEWS) {
        const all = [...FREE_OUTFITS[gender], ...TROPHY[gender]].map((o) => ({ o, px: pixels(bake(source(gender, o), { view, frame: 0 })) }));
        for (const a of all) {
          if (!TROPHY[gender].includes(a.o)) continue;
          for (const b of all) {
            if (a.o !== b.o) expect(differing(a.px, b.px), `${a.o} / ${b.o} ${view}`).toBeGreaterThan(60);
          }
        }
      }
      // the small chips show the bust only: the collar alone tells them apart
      const busts = getOutfitOptionsForGender(gender).map((o) =>
        JSON.stringify(
          getManagerAvatarHiResRects({
            avatar: { gender, skinTone: 'peach', hairStyle: HAIRS[gender][0], hairColor: 'brown', outfit: o.id },
            crop: 'bust',
          }).rects,
        ),
      );
      expect(new Set(busts).size).toBe(busts.length);
    }
  });

  it('4a. from behind, the scarf coat shows the striped end of the scarf that the free coat does not have', () => {
    for (const [gender, coat, free] of [
      ['male', 'heritage_scarf_coat', 'navy_coat'],
      ['female', 'female_heritage_scarf_coat', 'female_coat_scarf'],
    ] as const) {
      const [mine, theirs] = [coat, free].map((o) => bake(source(gender, o), { view: 'back', frame: 0 }));
      // the club's red and its white, on the back below the collar
      const knitted = (g: PixelGrid) => {
        const n = { red: 0, white: 0 };
        for (let y = 48; y < 56; y += 1) {
          for (let x = 40; x < 60; x += 1) {
            const v = Number.parseInt((g.get(x, y) ?? '#000000').slice(1), 16);
            if (v >> 16 > 150 && (v >> 16) - ((v >> 8) & 255) > 120) n.red += 1;
            if (Math.min(v >> 16, (v >> 8) & 255, v & 255) > 200) n.white += 1;
          }
        }
        return n;
      };
      expect(knitted(mine).red, gender).toBeGreaterThanOrEqual(6);
      expect(knitted(mine).white, gender).toBeGreaterThanOrEqual(6);
      expect(knitted(theirs), gender).toEqual({ red: 0, white: 0 });
    }
  });

  it('4b. the female champion trench is a garment of its own, not the free trench repainted', () => {
    /** cells of `a` that no change of colours alone turns into `b` */
    const redrawn = (a: readonly (string | null)[], b: readonly (string | null)[]): number => {
      const turns = new Map<string | null, Map<string | null, number>>();
      a.forEach((ink, i) => {
        const to = turns.get(ink) ?? new Map<string | null, number>();
        turns.set(ink, to.set(b[i], (to.get(b[i]) ?? 0) + 1));
      });
      return a.length - [...turns.values()].reduce((kept, to) => kept + Math.max(...to.values()), 0);
    };
    for (const view of VIEWS) {
      for (const frame of [0, 1, 2, 3]) {
        const [champ, free] = (['female_champ_trench', 'female_trench'] as const).map((o) => pixels(bake(source('female', o), { view, frame })));
        const outline = champ.filter((c, i) => (c === null) !== (free[i] === null)).length;
        expect(outline, `${view} ${frame}`).toBeGreaterThan(20);
        expect(Math.min(redrawn(champ, free), redrawn(free, champ)), `${view} ${frame}`).toBeGreaterThan(100);
      }
    }
    // a belted coat that ends above the knee, in the colours of the male one, over bare legs
    const [male, female] = PAIRS[0].slice(0, 2).map((o, i) => source(GENDERS[i], o as ManagerOutfitId));
    expect([female.bottomMain, female.shoeMain, female.topMain]).toEqual([male.bottomMain, male.shoeMain, male.topMain]);
    const front = bake(female, { view: 'front', frame: 0 });
    const row = (y: number) => Array.from({ length: MANAGER_RIG_CELL }, (_, x) => front.get(x, y));
    expect(row(66)).toContain(female.topMain);
    for (const y of [81, 86]) {
      const inks = row(y).filter((c): c is string => c !== null);
      expect(inks.length, `row ${y}`).toBeGreaterThan(8);
      expect(inks, `row ${y}`).not.toContain(female.topMain);
      expect(inks, `row ${y}`).toContain(female.skinBase);
      expect(inks, `row ${y}`).not.toContain(female.bottomMain);
    }
  });

  it('5. the left walk is the right one mirrored, all 4 frames', () => {
    interface FakeCanvas {
      width: number;
      height: number;
      px: (string | null)[];
      getContext: () => unknown;
    }
    const N = MANAGER_RIG_CELL;
    const createElementStub = (): FakeCanvas => {
      const px: (string | null)[] = Array.from({ length: N * N }, () => null);
      let flipped = false;
      const put = (x: number, y: number, c: string | null) => {
        if (c && x >= 0 && y >= 0 && x < N && y < N) px[y * N + (flipped ? N - 1 - x : x)] = c;
      };
      const ctx = {
        fillStyle: '',
        imageSmoothingEnabled: true,
        fillRect(x: number, y: number, w: number, h: number) {
          for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) put(x + i, y + j, String(ctx.fillStyle));
        },
        save: () => undefined,
        restore: () => {
          flipped = false;
        },
        translate: () => undefined,
        scale: (sx: number) => {
          flipped = sx < 0;
        },
        drawImage: (from: FakeCanvas) => from.px.forEach((c, i) => put(i % N, Math.floor(i / N), c)),
      };
      return { width: N, height: N, px, getContext: () => ctx };
    };
    vi.stubGlobal('document', { createElement: createElementStub });
    for (const gender of GENDERS) {
      for (const outfit of TROPHY[gender]) {
        const sheet = buildCharacterSpriteSheet(
          resolveManagerAppearance({
            avatar: { gender, skinTone: 'peach', hairStyle: HAIRS[gender][0], hairColor: 'brown', outfit },
            clubPrimary: '#c8102e',
            clubSecondary: '#ffffff',
            isOutdoorTracksuit: false,
          }),
        );
        const frame = (dir: 'left' | 'right', f: number): (string | null)[] => {
          const canvas = sheet?.getFrame?.(dir, f) as FakeCanvas | null | undefined;
          expect(canvas, `${outfit} ${dir} ${f}`).toBeTruthy();
          return canvas?.px ?? [];
        };
        const walk = [0, 1, 2, 3].map((f) => {
          const right = frame('right', f);
          const left = frame('left', f);
          expect(box(left).painted, outfit).toBeGreaterThan(500);
          expect(left).toEqual(right.map((_, i) => right[Math.floor(i / N) * N + (N - 1 - (i % N))]));
          expect(left).not.toEqual(right);
          return JSON.stringify(left);
        });
        expect(new Set(walk).size).toBe(4);
      }
    }
  });

  it('6. the scarf coat is knitted in the club colours; the other three keep their own', () => {
    const app = (outfit: ManagerOutfitId, primary: string) =>
      pixels(
        bakeManagerFrameGrid(
          resolveManagerRigSourceFromAvatar({ gender: 'male', skinTone: 'peach', hairStyle: 'buzz', hairColor: 'brown', outfit }, primary, '#ffffff'),
          'front',
          0,
        ),
      );
    expect(app('heritage_scarf_coat', '#1d4ed8')).toContain('#1d4ed8');
    expect(app('heritage_scarf_coat', '#c8102e')).toContain('#c8102e');
    for (const o of ['champ_trench', 'gold_lapel_suit', 'vintage_cardigan'] as const) {
      expect(app(o, '#1d4ed8')).toEqual(app(o, '#c8102e'));
    }
  });

  it('7. an unknown outfit id falls back to the plain suit or blazer and never breaks the painter', () => {
    for (const [gender, fallback] of [['male', 'classic_suit'], ['female', 'female_blazer']] as const) {
      const base = { gender, skinTone: 'peach', hairStyle: HAIRS[gender][0], hairColor: 'brown' } as const;
      for (const bad of ['champ_trench_v2', '', '__proto__', 'constructor', 42, null, {}] as unknown as ManagerOutfitId[]) {
        const avatar = normalizeAvatarForGender({ ...base, outfit: bad });
        expect(avatar.outfit).toBe(fallback);
        expect(getManagerAvatarHiResRects({ avatar: { ...base, outfit: bad } })).toEqual(
          getManagerAvatarHiResRects({ avatar: { ...base, outfit: fallback } }),
        );
      }
      const src = source(gender, fallback);
      const raw = { ...src, avatarConfig: { ...src.avatarConfig, outfit: 'not_an_outfit' as ManagerOutfitId } };
      for (const cell of CELLS) expect(box(pixels(bake(raw, cell))).painted).toBeGreaterThan(500);
    }
  });

  it('8. a trophy outfit opens with its mastery, for both genders at once', () => {
    for (const gender of GENDERS) {
      const ids = (m: MasteryStorageState | null | undefined) => getOpenOutfitOptions(gender, m).map((o) => o.id);
      // nothing earned: the random look draws from the very list of v13.3.0
      expect(ids(undefined)).toEqual(FREE_OUTFITS[gender]);
      expect(ids(createEmptyMasteryState())).toEqual(FREE_OUTFITS[gender]);
      expect(ids(masteryWith('three_nations'))).toEqual([...FREE_OUTFITS[gender], TROPHY[gender][0]]);
      expect(ids(masteryWith(...PAIRS.map((p) => p[3])))).toEqual([...FREE_OUTFITS[gender], ...TROPHY[gender]]);
      for (const o of FREE_OUTFITS[gender]) expect(getOutfitLock(null, o, [])).toBeNull();
    }
    for (const [male, female, , mastery] of PAIRS) {
      expect(getOutfitLock(null, male, [])?.id).toBe(mastery);
      expect(getOutfitLock(null, female, ['female_blazer'])?.id).toBe(mastery);
      expect(getOutfitLock(masteryWith(mastery), male, [])).toBeNull();
      expect(getOutfitLock(masteryWith(mastery), female, [])).toBeNull();
      // worn without the unlock (an older record, a preset): it stays open, and so does its pair
      expect(getOutfitLock(null, male, [male])).toBeNull();
      expect(getOutfitLock(null, female, [male])).toBeNull();
      expect(getOutfitLock(null, 'champ_trench', [male]) === null).toBe(male === 'champ_trench');
    }
    // the random look is drawn from the open list, never from the whole catalogue
    const random = profileModalSrc.slice(
      profileModalSrc.indexOf('const handleRandomizeAvatar'),
      profileModalSrc.indexOf('const handleSwapJerseyColors'),
    );
    expect(random).toContain('getOpenOutfitOptions(activeGender, legacy.mastery)');
    expect(random).not.toContain('getOutfitOptionsForGender');
  });

  it('9. the customizer shows a locked outfit as a closed button with a lock and its condition', () => {
    for (const gender of GENDERS) {
      const html = renderCustomizer(null, gender, FREE_OUTFITS[gender][0]);
      expect(html).toContain(`감독 의상 (${FREE_OUTFITS[gender].length}/${FREE_OUTFITS[gender].length + 4}종)`);
      for (const [male, , label] of PAIRS) {
        const button = outfitButton(html, label);
        const text = `${label} · 잠김 · ${masteryForOutfit(male)?.condition}`;
        expect(button).toContain(' disabled=""');
        expect(button).toContain(`title="${text}"`);
        expect(button).toContain(`aria-label="${text}"`);
        expect(button).toContain('lucide-lock');
        expect(button).not.toContain('background-color');
        // the condition is never printed on the screen itself
        expect(button.slice(button.indexOf('>'))).not.toContain('잠김');
      }
      const free = outfitButton(html, getOutfitOptionsForGender(gender)[1].label);
      expect(free).not.toContain('disabled');
      expect(free).toContain('background-color');
    }
    expect(renderCustomizer(null, 'male', 'classic_suit')).toContain('챔피언 트렌치 · 잠김 · 서로 다른 3개국 리그에서 우승');
  });

  it('10. earned or already worn outfits are ordinary buttons; the count follows', () => {
    const one = renderCustomizer(masteryWith('three_nations'), 'female', 'female_blazer');
    expect(outfitButton(one, '챔피언 트렌치')).not.toContain('disabled');
    expect(outfitButton(one, '챔피언 트렌치')).toContain('background-color');
    expect(outfitButton(one, '골드 라펠 수트')).toContain(' disabled=""');
    expect(one).toContain('감독 의상 (19/22종)');
    // the way to the locked ones is named once, for as long as one is locked
    expect(one.split('명예의 전당 마스터리 도감').length).toBe(2);

    const all = renderCustomizer(masteryWith(...PAIRS.map((p) => p[3])), 'male', 'classic_suit');
    expect(all).toContain('감독 의상 (13종)');
    expect(all).not.toContain('잠김');
    expect(all).not.toContain('lucide-lock');
    expect(all).not.toContain('마스터리 도감');

    const worn = renderCustomizer(null, 'male', 'gold_lapel_suit');
    expect(outfitButton(worn, '골드 라펠 수트')).not.toContain('disabled');
    expect(outfitButton(worn, '골드 라펠 수트')).toContain('border-emerald-500/60');
    expect(outfitButton(worn, '머플러 코트')).toContain(' disabled=""');
  });

  it('11. the records are read once per opening and the multiplayer lobby shares the same window', () => {
    expect(profileModalSrc.match(/loadLegacyState\(\)/g)).toHaveLength(1);
    expect(profileModalSrc).toContain('useState(() => loadLegacyState())');
    const lobby = renderCustomizer(masteryWith('threepeat'), 'male', 'classic_suit', MpProfileCustomizerModal);
    expect(lobby).toContain('감독 외형 · 유니폼 · 구단 커스텀');
    expect(outfitButton(lobby, '골드 라펠 수트')).not.toContain('disabled');
    expect(outfitButton(lobby, '챔피언 트렌치')).toContain(' disabled=""');
  });

  it('12. opponent coaches never wear trophy clothes and keep the ones they had', () => {
    const list = clubhouseSpritesSrc.slice(clubhouseSpritesSrc.indexOf('const OPPONENT_COACH_OUTFITS'));
    expect(Array.from(list.slice(0, list.indexOf('];')).matchAll(/'([a-z_]+)'/g), (m) => m[1])).toEqual([
      'classic_suit', 'navy_coat', 'classic_suit', 'team_tracksuit', 'navy_coat', 'puffer_jacket', 'sweater_vest', 'team_polo',
    ]);
    for (let i = 0; i < 200; i += 1) {
      const coach = resolveAiManagerAppearance({ name: `coach ${i}`, clubPrimary: '#ef0107', clubSecondary: '#ffffff' });
      expect(FREE_OUTFITS.male).toContain(coach.avatarConfig.outfit);
    }
  });

  it('13. the skirt and scarf flags follow the garment', () => {
    const app = (gender: ManagerGenderId, outfit: ManagerOutfitId) =>
      resolveManagerAppearance({
        avatar: { gender, skinTone: 'peach', hairStyle: HAIRS[gender][0], hairColor: 'brown', outfit },
        clubPrimary: '#c8102e',
        clubSecondary: '#ffffff',
        isOutdoorTracksuit: false,
      });
    expect(TROPHY.female.map((o) => app('female', o).isSkirtOrDress)).toEqual([false, false, false, true]);
    expect(TROPHY.male.map((o) => app('male', o).isSkirtOrDress)).toEqual([false, false, false, false]);
    for (const gender of GENDERS) expect(TROPHY[gender].map((o) => app(gender, o).hasScarf)).toEqual([false, false, false, true]);
  });
});
