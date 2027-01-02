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
  legacy: '기록·멀티',
};

/** Jump anchors inside each guidebook tab (the ids live on the guide's section headings). */
export const GUIDE_TAB_SECTIONS: Record<GuideTabId, { id: string; label: string }[]> = {
  budget: [
    { id: 'guide-budget-tier', label: '구단 체급' },
    { id: 'guide-budget-business', label: '핸드폰·구단 업무' },
    { id: 'guide-budget-draft', label: '룰렛 드래프트' },
    { id: 'guide-budget-cost', label: '드래프트 몸값·시장가' },
    { id: 'guide-budget-ffp', label: 'FFP 1·2단계' },
    { id: 'guide-budget-cash', label: '이적 자금' },
    { id: 'guide-budget-words', label: '줄임말' },
  ],
  tactics: [
    { id: 'guide-tactics-5zone', label: '전술 5종·상성' },
    { id: 'guide-tactics-team-style', label: '팀 스타일·경기 중 지시' },
    { id: 'guide-tactics-formations', label: '포메이션' },
    { id: 'guide-tactics-player-roles', label: '선수 중심 전술' },
    { id: 'guide-tactics-exposure', label: '전술 노출도' },
    { id: 'guide-tactics-impact', label: '전술이 읽혔을 때' },
  ],
  squad: [
    { id: 'guide-squad-position', label: '포지션 적합도' },
    { id: 'guide-squad-chemistry', label: '시너지·팀 케미' },
    { id: 'guide-squad-managers', label: '감독 특성' },
    { id: 'guide-squad-awakening', label: '훈련장·각성' },
  ],
  transfer: [
    { id: 'guide-transfer-rules', label: '이적·임대·FA' },
    { id: 'guide-transfer-coaches', label: '수석코치' },
  ],
  match: [
    { id: 'guide-match-broadcast', label: '2D 중계·지휘' },
    { id: 'guide-match-condition', label: '체력·부상·사기' },
    { id: 'guide-match-attributes', label: '세부 능력치·공격 루트' },
  ],
  legacy: [
    { id: 'guide-legacy-competitions', label: '리그·컵·UCL' },
    { id: 'guide-legacy-dynasty', label: '3시즌 왕조·시즌 행사' },
    { id: 'guide-legacy-story', label: '스토리 모드' },
    { id: 'guide-legacy-hof', label: '명예의 전당·드림 매치' },
    { id: 'guide-legacy-reset', label: '글로벌 랭킹' },
    { id: 'guide-legacy-saves', label: '저장·소리' },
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
