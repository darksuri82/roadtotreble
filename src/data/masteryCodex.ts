import type {
  MasteryCategoryId,
  MasteryDefinition,
  MasteryId,
  MasteryMowId,
  MasteryReward,
} from '../types/mastery';

/** v14.0 the mastery codex: 24 entries in four shelves, 16 of them with a look to use. No gameplay effect. */
export const MASTERY_CATEGORIES: readonly { id: MasteryCategoryId; label: string }[] = [
  { id: 'career', label: '커리어 · 왕조' },
  { id: 'tactics', label: '전술 · 육성' },
  { id: 'tourney', label: '16강 토너먼트' },
  { id: 'collection', label: '컬렉션 · 역대' },
];

export const MASTERY_DEFINITIONS: readonly MasteryDefinition[] = [
  // career & dynasty
  {
    id: 'three_nations',
    category: 'career',
    title: '세 나라의 우승컵',
    condition: '서로 다른 3개국 리그에서 우승',
    target: 3,
    unit: '개국',
    reward: { kind: 'outfit', id: 'champ_trench', femaleId: 'female_champ_trench', label: '챔피언 트렌치' },
  },
  {
    id: 'five_nations',
    category: 'career',
    title: '5대 리그 우승 지도',
    condition: '5대 리그에서 모두 우승',
    target: 5,
    unit: '개국',
    reward: { kind: 'cabinet', id: 'champions_gold_gallery', label: '챔피언스 골드' },
  },
  {
    id: 'small_club_title',
    category: 'career',
    title: '작은 구단의 리그 우승',
    condition: '스몰클럽으로 리그 우승',
    target: 1,
    unit: '회',
  },
  {
    id: 'small_club_treble',
    category: 'career',
    title: '작은 구단의 트레블',
    condition: '스몰클럽으로 한 시즌에 리그, 컵, UCL 우승',
    target: 3,
    unit: '관',
    reward: { kind: 'outfit', id: 'heritage_scarf_coat', femaleId: 'female_heritage_scarf_coat', label: '머플러 코트' },
  },
  {
    id: 'dynasty_complete',
    category: 'career',
    title: '세 시즌을 끝까지',
    condition: '한 구단에서 3시즌 완주',
    target: 1,
    unit: '회',
    reward: { kind: 'cabinet', id: 'royal_navy_brass', label: '로열 네이비' },
  },
  {
    id: 'threepeat',
    category: 'career',
    title: '쓰리핏',
    condition: '리그 또는 UCL 3시즌 연속 우승',
    target: 3,
    unit: '시즌',
    reward: { kind: 'outfit', id: 'gold_lapel_suit', femaleId: 'female_gold_lapel_suit', label: '골드 라펠 수트' },
  },
  // tactics & youth
  {
    id: 'three_tactics',
    category: 'tactics',
    title: '전술판 세 장',
    condition: '서로 다른 전술 3종으로 리그나 UCL 우승',
    target: 3,
    unit: '종',
    reward: { kind: 'relic', id: 'tactics_plaque', label: '전술 기념패' },
  },
  {
    id: 'five_tactics',
    category: 'tactics',
    title: '다섯 전술, 다섯 우승',
    condition: '전술 5종 모두로 리그나 UCL 우승',
    target: 5,
    unit: '종',
    reward: { kind: 'mow', id: 'chevron_royal', label: '로열 셰브론' },
  },
  {
    id: 'unbeaten_title',
    category: 'tactics',
    title: '0패 우승',
    condition: '리그를 무패로 우승',
    target: 1,
    unit: '회',
    reward: { kind: 'relic', id: 'unbeaten_laurel', label: '무패 월계관' },
  },
  {
    id: 'academy_awakening',
    category: 'tactics',
    title: '우리가 키운 선수',
    condition: '유스 출신 선수 1명 각성',
    target: 1,
    unit: '명',
    reward: { kind: 'relic', id: 'first_boots', label: '첫 축구화' },
  },
  {
    id: 'ten_awakenings',
    category: 'tactics',
    title: '열 명의 각성',
    condition: '시즌을 마칠 때까지 각성한 선수 통산 10명',
    target: 10,
    unit: '명',
  },
  {
    id: 'sponsor_goals',
    category: 'tactics',
    title: '약속을 지킨 구단',
    condition: '한 커리어에서 스폰서 목표 5회 달성',
    target: 5,
    unit: '회',
  },
  // 16-team tournament
  {
    id: 'cup_first_title',
    category: 'tourney',
    title: '첫 토너먼트 우승',
    condition: '16강 토너먼트 우승',
    target: 1,
    unit: '회',
    reward: { kind: 'relic', id: 'mixed_cup_trophy', label: '토너먼트 우승컵' },
  },
  {
    id: 'cup_weekly_title',
    category: 'tourney',
    title: '이번 주 우승 팀',
    condition: '이번 주 대진에서 우승',
    target: 1,
    unit: '회',
    reward: { kind: 'mow', id: 'rings_arena', label: '스타디움 링' },
  },
  {
    id: 'cup_four_themes',
    category: 'tourney',
    title: '네 테마 우승',
    condition: '서로 다른 테마 4종에서 우승',
    target: 4,
    unit: '종',
    reward: { kind: 'cabinet', id: 'obsidian_marble', label: '옵시디언 대리석' },
  },
  {
    id: 'cup_final_drama',
    category: 'tourney',
    title: '결승의 마지막 휘슬',
    condition: '토너먼트 결승에서 무실점 또는 승부차기로 승리',
    target: 1,
    unit: '회',
    reward: { kind: 'relic', id: 'golden_whistle', label: '황금 휘슬' },
  },
  {
    id: 'cup_five_legends',
    category: 'tourney',
    title: '역대 다섯 팀 격파',
    condition: '토너먼트에서 서로 다른 역대 팀이나 연도별 베스트 11을 다섯 팀 이기기',
    target: 5,
    unit: '팀',
  },
  {
    id: 'cup_shared_draw',
    category: 'tourney',
    title: '건네받은 대진',
    condition: '링크나 시드 코드로 연 대진 한 번 마치기',
    target: 1,
    unit: '회',
  },
  // collection & history
  {
    id: 'story_twelve_stars',
    category: 'collection',
    title: '별 열두 개',
    condition: '스토리 모드 별 12개',
    target: 12,
    unit: '개',
    reward: { kind: 'outfit', id: 'vintage_cardigan', femaleId: 'female_vintage_cardigan', label: '빈티지 가디건' },
  },
  {
    id: 'story_all_stars',
    category: 'collection',
    title: '일곱 이야기의 끝',
    condition: '스토리 모드 별 21개',
    target: 21,
    unit: '개',
    reward: { kind: 'relic', id: 'story_book', label: '이야기책' },
  },
  {
    id: 'achievements_ten',
    category: 'collection',
    title: '업적 열 개',
    condition: '업적 10개 달성',
    target: 10,
    unit: '개',
  },
  {
    id: 'achievements_twenty',
    category: 'collection',
    title: '업적 스무 개',
    condition: '업적 20개 달성',
    target: 20,
    unit: '개',
    reward: { kind: 'mow', id: 'checker_fine', label: '정교 체커보드' },
  },
  {
    id: 'legends_ten',
    category: 'collection',
    title: '역대 열 팀 격파',
    condition: '드림 매치나 토너먼트에서 서로 다른 역대 팀 10팀에 승리',
    target: 10,
    unit: '팀',
  },
  {
    id: 'legends_all',
    category: 'collection',
    title: '역대 스물네 팀 격파',
    condition: '드림 매치나 토너먼트에서 역대 팀 24팀 모두에 승리',
    target: 24,
    unit: '팀',
  },
];

export const MASTERY_BY_ID: Readonly<Record<MasteryId, MasteryDefinition>> = Object.fromEntries(
  MASTERY_DEFINITIONS.map((m) => [m.id, m]),
) as Record<MasteryId, MasteryDefinition>;

/** Which shelf a reward sits on, as the cards name it. */
export const MASTERY_REWARD_KIND_LABEL: Record<MasteryReward['kind'], string> = {
  outfit: '감독 의상',
  mow: '잔디 무늬',
  cabinet: '트로피함',
  relic: '장식품',
};

export const MASTERY_MOW_LABELS: Record<MasteryMowId, string> = {
  checker_fine: '정교 체커보드',
  chevron_royal: '로열 셰브론',
  rings_arena: '스타디움 링',
};

/** The mastery that opens a reward ('outfit:champ_trench' → 'three_nations'). */
const MASTERY_BY_REWARD: ReadonlyMap<string, MasteryDefinition> = new Map(
  MASTERY_DEFINITIONS.flatMap((m) => (m.reward ? [[`${m.reward.kind}:${m.reward.id}`, m] as const] : [])),
);

export function masteryForReward(kind: MasteryReward['kind'], id: string): MasteryDefinition | null {
  return MASTERY_BY_REWARD.get(`${kind}:${id}`) ?? null;
}

/** Both outfits of a pair point at the same mastery; every other outfit points at none. */
const MASTERY_BY_OUTFIT: ReadonlyMap<string, MasteryDefinition> = new Map(
  MASTERY_DEFINITIONS.flatMap((m) =>
    m.reward?.kind === 'outfit'
      ? [
          [m.reward.id as string, m] as const,
          [m.reward.femaleId as string, m] as const,
        ]
      : [],
  ),
);

export function masteryForOutfit(outfitId: string): MasteryDefinition | null {
  return MASTERY_BY_OUTFIT.get(outfitId) ?? null;
}
