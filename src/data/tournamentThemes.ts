import type { TourneyTheme, TourneyThemeId } from '../types/mixedTournament';

/**
 * v14.0 the ten draws of the 16-team tournament. Every pool is a written-out id list: filtering the data
 * by league or by treble flag would pull in the two Ajax teams and the era XIs under proxy values.
 */

/** The strongest current clubs by the ratings their own line-ups give. */
const CURRENT_TOP = [
  'lal-rma', 'lig-psg', 'lal-bar', 'bun-bay', 'epl-ars', 'epl-mci', 'epl-liv', 'ser-int', 'lal-atm', 'epl-che',
] as const;
const CURRENT_STRONG = [
  ...CURRENT_TOP, 'epl-mun', 'ser-rom', 'epl-tot', 'ser-acm', 'ser-juv', 'bun-bvb',
] as const;

const TREBLES = [
  'hist-1415-barca', 'hist-1920-bayern', 'hist-7172-ajax', 'hist-0809-barca', 'hist-1213-bayern',
  'hist-2223-mancity', 'hist-2425-psg', 'hist-9899-manutd', 'hist-0910-inter',
] as const;

const EUROPEAN_CHAMPIONS = [
  ...TREBLES, 'hist-1011-barca', 'hist-9495-ajax', 'hist-1617-realmadrid', 'hist-0708-manutd',
  'hist-8889-milan', 'hist-0102-realmadrid', 'hist-0607-milan',
] as const;

const ALL_HISTORICAL = [
  ...EUROPEAN_CHAMPIONS, 'hist-1112-realmadrid', 'hist-0405-chelsea', 'hist-2324-leverkusen',
  'hist-0304-arsenal', 'hist-1718-mancity', 'hist-1920-liverpool', 'hist-1314-juventus', 'hist-1516-leicester',
] as const;

const ERA_XIS = ['era-60s-xi', 'era-70s-xi', 'era-80s-xi', 'era-90s-xi', 'era-00s-xi', 'era-10s-xi'] as const;

export const TOURNEY_THEMES: readonly TourneyTheme[] = [
  {
    id: 'century_mix',
    name: '세기의 혼합전',
    blurb: '지금의 강팀 여덟과 역대 강팀 일곱이 한 대진표에 섞입니다.',
    core: [],
    draws: [
      { from: CURRENT_STRONG, count: 8 },
      { from: ALL_HISTORICAL, count: 7 },
    ],
  },
  {
    id: 'treble_dynasty',
    name: '트레블 왕조 대전',
    blurb: '한 시즌에 리그, 컵, 유럽 정상을 모두 잡은 아홉 팀이 나옵니다. 남은 자리는 지금의 강팀입니다.',
    core: TREBLES,
    draws: [{ from: CURRENT_TOP, count: 6 }],
  },
  {
    id: 'england_eras',
    name: '잉글랜드 세대 격돌',
    blurb: '98-99부터 22-23까지 잉글랜드 여덟 팀이 지금의 프리미어리그 팀을 만납니다.',
    core: [
      'hist-9899-manutd', 'hist-0304-arsenal', 'hist-0405-chelsea', 'hist-0708-manutd',
      'hist-1516-leicester', 'hist-1718-mancity', 'hist-1920-liverpool', 'hist-2223-mancity',
    ],
    draws: [
      {
        from: [
          'epl-ars', 'epl-mci', 'epl-liv', 'epl-che', 'epl-mun', 'epl-tot',
          'epl-avl', 'epl-new', 'epl-bha', 'epl-eve', 'epl-nfo', 'epl-cry',
        ],
        count: 7,
      },
    ],
  },
  {
    id: 'spain_italy',
    name: '스페인·이탈리아 황금기',
    blurb: '라리가와 세리에 A의 역대 열 팀 중 여덟 팀, 나머지는 지금의 두 리그 팀입니다.',
    core: [],
    draws: [
      {
        from: [
          'hist-1415-barca', 'hist-0809-barca', 'hist-1011-barca',
          'hist-1617-realmadrid', 'hist-1112-realmadrid', 'hist-0102-realmadrid',
        ],
        count: 5,
      },
      { from: ['hist-0910-inter', 'hist-8889-milan', 'hist-0607-milan', 'hist-1314-juventus'], count: 3 },
      { from: ['lal-rma', 'lal-bar', 'lal-atm', 'lal-ath', 'lal-vil', 'lal-bet', 'lal-rso'], count: 4 },
      { from: ['ser-int', 'ser-rom', 'ser-acm', 'ser-juv', 'ser-nap', 'ser-ata', 'ser-com'], count: 3 },
    ],
  },
  {
    id: 'legends_xi',
    name: '전설의 베스트 11 침공',
    blurb: '1960년대부터 2010년대까지, 연도별 베스트 11 여섯 팀이 모두 나옵니다.',
    core: ERA_XIS,
    draws: [
      { from: ALL_HISTORICAL, count: 4 },
      { from: CURRENT_TOP, count: 5 },
    ],
  },
  {
    // the two historical teams won their club's first top-flight title; none of the current clubs has one yet
    id: 'underdog_cup',
    name: '언더독 컵',
    blurb: '창단 첫 1부 우승을 이룬 두 팀이 1부 우승이 아직 없는 지금의 팀들과 만납니다.',
    core: ['hist-1516-leicester', 'hist-2324-leverkusen'],
    draws: [
      {
        from: [
          'epl-bre', 'epl-bha', 'epl-bou', 'epl-cry', 'epl-ful', 'lal-vil', 'lal-cel', 'lal-osa', 'lal-ray',
          'ser-com', 'ser-ata', 'ser-udi', 'ser-sas', 'bun-rbl', 'bun-tsg', 'bun-scf', 'bun-m05', 'bun-fca',
          'lig-ren', 'lig-bre',
        ],
        count: 13,
      },
    ],
  },
  {
    id: 'all_out_attack',
    name: '닥공 화력 대전',
    blurb: '리그에서 100골 이상 넣은 여덟 팀. 최다는 11-12 레알 마드리드의 121골입니다.',
    core: [
      'hist-1112-realmadrid', 'hist-1415-barca', 'hist-9495-ajax', 'hist-1617-realmadrid',
      'hist-1718-mancity', 'hist-0809-barca', 'hist-7172-ajax', 'hist-1920-bayern',
    ],
    draws: [
      {
        from: [
          'lal-rma', 'bun-bay', 'lal-bar', 'lig-psg', 'epl-mci', 'epl-ars', 'ser-int', 'epl-liv', 'epl-che',
          'lal-atm', 'epl-mun', 'ser-rom',
        ],
        count: 7,
      },
    ],
  },
  {
    id: 'tactician_war',
    name: '명장 전술 전쟁',
    blurb: '과르디올라의 네 팀, 무리뉴의 세 팀, 퍼거슨의 두 팀이 나옵니다.',
    core: [
      'hist-0809-barca', 'hist-1011-barca', 'hist-1718-mancity', 'hist-2223-mancity',
      'hist-0405-chelsea', 'hist-0910-inter', 'hist-1112-realmadrid',
      'hist-9899-manutd', 'hist-0708-manutd',
    ],
    draws: [
      {
        from: [
          'lig-psg', 'lal-bar', 'epl-ars', 'lal-atm', 'epl-che', 'epl-avl', 'ser-nap', 'ser-rom', 'ser-juv',
        ],
        count: 6,
      },
    ],
  },
  {
    id: 'iron_wall',
    name: '짠물 수비전',
    blurb: '리그에서 24골 이하만 내준 여덟 팀. 최소는 04-05 첼시의 15실점입니다.',
    core: [
      'hist-0405-chelsea', 'hist-1213-bayern', 'hist-7172-ajax', 'hist-1415-barca',
      'hist-1011-barca', 'hist-0708-manutd', 'hist-1314-juventus', 'hist-2324-leverkusen',
    ],
    draws: [
      {
        from: [
          'epl-ars', 'lig-psg', 'lal-rma', 'epl-mci', 'lal-bar', 'bun-bay', 'epl-liv', 'ser-int', 'lal-atm',
          'epl-che', 'ser-juv', 'epl-new',
        ],
        count: 7,
      },
    ],
  },
  {
    // every current club here has won the European Cup or the Champions League
    id: 'big_ear_reunion',
    name: '빅이어 동창회',
    blurb: '유럽 정상에 오른 역대 여덟 팀과, 그 컵을 들어 본 지금의 클럽 일곱 팀입니다.',
    core: [],
    draws: [
      { from: EUROPEAN_CHAMPIONS, count: 8 },
      {
        from: [
          'lal-rma', 'lal-bar', 'bun-bay', 'epl-liv', 'ser-acm', 'ser-int', 'epl-mun', 'ser-juv', 'epl-nfo',
          'epl-che', 'bun-bvb', 'epl-avl', 'lig-om', 'lig-psg', 'epl-mci',
        ],
        count: 7,
      },
    ],
  },
];

export const TOURNEY_THEME_BY_ID: Readonly<Record<TourneyThemeId, TourneyTheme>> = Object.fromEntries(
  TOURNEY_THEMES.map((t) => [t.id, t]),
) as Record<TourneyThemeId, TourneyTheme>;

/** How many different current clubs the ten themes can draw. */
export const TOURNEY_CURRENT_CLUB_COUNT = new Set(
  TOURNEY_THEMES.flatMap((t) => [...t.core, ...t.draws.flatMap((d) => d.from)]).filter((id) => !/^(hist|era)-/.test(id)),
).size;

export function isTourneyThemeId(value: unknown): value is TourneyThemeId {
  return typeof value === 'string' && Object.hasOwn(TOURNEY_THEME_BY_ID, value);
}
