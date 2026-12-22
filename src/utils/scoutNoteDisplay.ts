/**
 * v12.91: the player popup shows a scouting note only when someone wrote it for that player.
 *
 * Most notes in `activePlayers.json` are one of 18 sentence frames with the club and position
 * swapped in ("○○ 소속 CB 스쿼드 자원"), which repeats what the popup header already says.
 * The data itself stays as it is; this file only decides what reaches the screen.
 *
 * Frames are matched by the whole sentence, not by `player.club`: a drafted or transferred player
 * keeps the note that names the previous club.
 */

const POSITIONS = '[A-Z]{2,3}(?:/[A-Z]{2,3})*';

/** `{구단}` + rest of the sentence, anchored at both ends so a hand-written note never matches. */
const FRAME_TAILS: readonly string[] = [
  ` 소속 ${POSITIONS} 스쿼드 자원`,
  ` 1군 로테이션의 핵심 ${POSITIONS} 선수`,
  `의 확고한 주전 ${POSITIONS} 전력`,
  `[을를] 이끄는 월드클래스 ${POSITIONS} 핵심 자원`,
  '의 후방 빌드업과 대인 수비를 이끄는 센터백',
  '의 공수 연결과 전진 패스를 주도하는 중앙 미드필더',
  '의 박스 안 위치 선정과 마무리 능력을 갖춘 최전방 공격수',
  '의 골문을 지키는 안정적인 수문장',
  '의 중원 압박과 수비 보호의 핵심 수비형 미드필더',
  '의 왕성한 활동량으로 우측면을 커버하는 라이트백',
  '의 창의적인 키패스로 공격을 조율하는 플레이메이커',
  '의 우측면 돌파와 찬스 메이킹에 능한 공격 자원',
  '의 측면 오버래핑과 수비 밸런스를 갖춘 레프트백',
  '의 안쪽으로 파고드는 드리블과 슈팅이 날카로운 윙어',
  '의 우측면 기동력과 크로스 품질이 뛰어난 미드필더',
  '의 공격 가담과 크로스가 예리한 우측 윙백',
  '의 측면 돌파와 헌신적 수비 가담이 돋보이는 미드필더',
  '의 공수 전환 속도가 돋보이는 좌측 윙백',
  // every player of the 16 clubs in uclTeams.json carries this one
  ' UEFA 챔피언스리그 주전 멤버',
  // fallback written when a story or season player has no note of their own
  ' 소속',
];

const FRAME_PATTERN = new RegExp(`^\\S(?:.*\\S)?(?:${FRAME_TAILS.join('|')})$`);

/** True when the note is one of the stock sentences with only the club or position filled in. */
export function isTemplateScoutNote(note: string): boolean {
  return FRAME_PATTERN.test(note.trim());
}

/** The note to print, or `null` when there is nothing worth a line of its own. */
export function getDisplayScoutNote(note: string | null | undefined): string | null {
  const text = note?.trim() ?? '';
  if (!text || isTemplateScoutNote(text)) return null;
  return text;
}
