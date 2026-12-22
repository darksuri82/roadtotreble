/**
 * v12.91.0: season numbers inside a sentence. "3골 2도움", but "3골" and "8도움" when the other one is
 * zero — nobody says "3골 0도움을 올렸다". Tables and chips keep both columns.
 */
export function goalAssistText(goals: number, assists: number): string {
  if (goals > 0 && assists > 0) return `${goals}골 ${assists}도움`;
  if (goals > 0) return `${goals}골`;
  if (assists > 0) return `${assists}도움`;
  return '0골 0도움';
}

/** The same for a sentence written elsewhere: every "7골 0도움" in it loses the zero. */
export function tidyGoalAssist(text: string): string {
  return text.replace(/(\d+)골 (\d+)도움/g, (_all, goals: string, assists: string) =>
    goalAssistText(Number(goals), Number(assists)),
  );
}

/** Saved lines from before v12.91.0 read "이름 (30골 0도움)". Show them the way new ones are written. */
export function tidyScorerSummary(summary: string): string {
  return tidyGoalAssist(summary.replace(/ \((\d+골 \d+도움)\)$/, '($1)'));
}
