export type GuideTabId =
  | 'budget'
  | 'tactics'
  | 'squad'
  | 'transfer'
  | 'match'
  | 'legacy';

export const OPEN_SYSTEM_GUIDE_EVENT = 'rtt:open-system-guide';
export const OPEN_SOLO_TUTORIAL_EVENT = 'rtt:open-solo-tutorial';

export const GUIDE_TAB_LABELS: Record<GuideTabId, string> = {
  budget: '예산·FFP',
  tactics: '전술·파훼',
  squad: '스쿼드·각성',
  transfer: '이적·코치',
  match: '경기·컨디션',
  legacy: '명전·멀티',
};

/** Jump anchors inside each guidebook tab (the ids live on the guide's section headings). */
export const GUIDE_TAB_SECTIONS: Record<GuideTabId, { id: string; label: string }[]> = {
  budget: [
    { id: 'guide-budget-tier', label: '구단 체급' },
    { id: 'guide-budget-business', label: '구단 업무·스폰서' },
    { id: 'guide-budget-draft', label: '3구단 룰렛·자유 벤치' },
    { id: 'guide-budget-cost', label: 'OVR 몸값·클래식 균일가' },
    { id: 'guide-budget-ffp', label: 'FFP 1·2단계 제재' },
    { id: 'guide-budget-cash', label: '이월 현금 협상' },
  ],
  tactics: [
    { id: 'guide-tactics-5zone', label: '5대 전술·5구역 상성' },
    { id: 'guide-tactics-team-style', label: '팀 스타일·세부 지시·경기 중 지시' },
    { id: 'guide-tactics-formations', label: '10종 포메이션' },
    { id: 'guide-tactics-player-roles', label: '선수 중심 전술' },
    { id: 'guide-tactics-exposure', label: '8경기 노출도·경고' },
    { id: 'guide-tactics-impact', label: '감독 등급별 파훼 타격' },
  ],
  squad: [
    { id: 'guide-squad-position', label: '포지션 적합도' },
    { id: 'guide-squad-chemistry', label: '4색 시너지·팀 케미' },
    { id: 'guide-squad-managers', label: '14종 감독 특성' },
    { id: 'guide-squad-awakening', label: '영구 포텐 각성' },
  ],
  transfer: [
    { id: 'guide-transfer-rules', label: '현금 이적·FA·피치 프리뷰' },
    { id: 'guide-transfer-coaches', label: '수석 코치 12종 도감' },
  ],
  match: [
    { id: 'guide-match-broadcast', label: '2D 중계·자동진행' },
    { id: 'guide-match-condition', label: '체력·부상·사기' },
    { id: 'guide-match-attributes', label: '세부 능력치·공격 루트' },
  ],
  legacy: [
    { id: 'guide-legacy-competitions', label: '5대 리그·컵·UCL' },
    { id: 'guide-legacy-dynasty', label: '개막·중간점검·배당·왕조' },
    { id: 'guide-legacy-story', label: '스토리 모드 (7종)' },
    { id: 'guide-legacy-hof', label: '명전·주간 왕조·셀프 매치' },
    { id: 'guide-legacy-reset', label: '랭킹 격리·주간 초기화' },
    { id: 'guide-legacy-saves', label: '세이브·이어하기·확인 단계' },
    { id: 'guide-legacy-multi', label: '멀티 리그·1대1' },
  ],
};

export function guideSectionLabel(tab: GuideTabId, sectionId: string | undefined): string | null {
  if (!sectionId) return null;
  return GUIDE_TAB_SECTIONS[tab].find((s) => s.id === sectionId)?.label ?? null;
}

export function openSystemGuide(tab: GuideTabId = 'budget', section?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ tab: GuideTabId; section?: string }>(OPEN_SYSTEM_GUIDE_EVENT, {
      detail: { tab, section },
    }),
  );
}

export function openSoloTutorial(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_SOLO_TUTORIAL_EVENT));
}
