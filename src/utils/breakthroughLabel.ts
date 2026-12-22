/** Saved careers keep the original tag strings; every screen shows the calmer wording for them. */
const BREAKTHROUGH_TAG_LABELS: Record<string, string> = {
  '유스 리그 폭주': '유스 리그 맹활약',
  '아카데미 역대급 폭발': '쉬는 동안 급성장',
  '역대급 폭발': '쉬는 동안 급성장',
};

export function breakthroughLabel(tag: string | null | undefined): string {
  if (!tag) return '부쩍 성장';
  return BREAKTHROUGH_TAG_LABELS[tag] ?? tag;
}
