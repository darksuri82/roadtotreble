import { josaOf } from './josa';
import type { JosaPair } from './josa';

/**
 * v12.66: patch-note records stay as written; what the player reads leaves out source-file names and
 * uses the game's own words for the other clubs and managers.
 */
const FILE_REF = /`[^`]*\.(?:tsx?|json|sql|md|css)`/;

/** Files that hold the players and clubs themselves; every other data file just reads as 데이터. */
const ROSTER_FILE = /(?:players|clubs|uclTeams|attributeOverrides)\.(?:ts|json)/i;
const dataWord = (file: string): string => (ROSTER_FILE.test(file) ? '선수·구단 정보' : '데이터');

const TERM_RULES: Array<[RegExp, string]> = [
  [/\bAI 간\b/g, '구단 간'],
  [/\bAI 구단/g, '상대 구단'],
  [/\bAI 감독/g, '상대 감독'],
  [/\bAI 세대교체/g, '구단 세대교체'],
  [/\bAI 리빌딩/g, '구단 리빌딩'],
  [/\bAI 로스터/g, '구단 로스터'],
  [/\bAI 빅클럽/g, '빅클럽'],
  [/\bAI 강호/g, '강호'],
  [/\bAI\b/g, '상대'],
  [/봇/g, '상대'],
  [/컴퓨터/g, '상대'],
];

const PARTICLE_PAIR: Record<string, JosaPair> = {
  을: '을/를',
  를: '을/를',
  이: '이/가',
  가: '이/가',
  은: '은/는',
  는: '은/는',
  과: '과/와',
  와: '과/와',
  으로: '으로/로',
  로: '으로/로',
};

export function cleanPatchNoteText(text: string): string {
  let out = text;
  // parenthetical groups that only point at source files: "(`a.ts` · `b.tsx` 신설)"
  out = out.replace(/\s*\(([^()]*)\)/g, (match, inner: string) => (FILE_REF.test(inner) ? '' : match));
  // remaining inline file names read as what they are
  out = out.replace(/`[A-Za-z0-9_./-]+\.test\.tsx?`/g, '자체 점검');
  out = out.replace(/`[A-Za-z0-9_./-]*Engine[A-Za-z0-9_]*\.tsx?`/g, '엔진');
  out = out.replace(/`[A-Za-z0-9_./-]+\.tsx`/g, '화면');
  out = out.replace(/`[A-Za-z0-9_./-]+\.(?:ts|json|sql|md|css)`/g, dataWord);
  // bare file names (no backticks)
  out = out.replace(/\b[A-Za-z0-9_./-]+\.test\.tsx?\b/g, '자체 점검');
  out = out.replace(/\b[A-Za-z0-9_./-]*Engine[A-Za-z0-9_]*\.tsx?\b/g, '엔진');
  out = out.replace(/\b[A-Za-z0-9_./-]+\.tsx\b/g, '화면');
  out = out.replace(/\b[A-Za-z0-9_./-]+\.(?:ts|json|sql)\b/g, dataWord);
  out = out.replace(/회귀 테스트/g, '자체 점검');
  // a parenthetical left holding only those words carries nothing: drop it; repeats collapse to one
  out = out.replace(/\s*\((?:\s*(?:화면|엔진|선수·구단 정보|데이터|자체 점검)\s*(?:[·,↔+&]|신설|추가)?\s*)+\)/g, '');
  out = out.replace(/(화면|엔진|선수·구단 정보|데이터|자체 점검)(?:\s*(?:[·,↔+&]|및)\s*(?:화면|엔진|선수·구단 정보|데이터|자체 점검))+/g, '$1');
  out = out.replace(/(화면|엔진|선수·구단 정보|데이터)[와과] \1/g, '$1');
  for (const [re, to] of TERM_RULES) out = out.replace(re, to);
  // the particle written for the file name follows the word that replaced it
  out = out.replace(
    /(화면|엔진|선수·구단 정보|데이터|자체 점검|상대)(\([^()]*\))?(을|를|이|가|은|는|과|와|으로|로)(?=[\s,.·)]|$)/g,
    (_m, word: string, paren: string | undefined, particle: string) =>
      `${word}${paren ?? ''}${josaOf(word, PARTICLE_PAIR[particle])}`,
  );
  return out
    .replace(/(?:\s*[,·]\s*){2,}/g, ' · ')
    .replace(/\s+([,.)])/g, '$1')
    .replace(/ {2,}/g, ' ')
    .trim();
}
