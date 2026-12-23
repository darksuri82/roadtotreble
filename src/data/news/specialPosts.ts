import type { RivalryMomentKind } from '../../types/rivalry';
import type { MatchPost, StoryContext, StoryMemory, StoryRivalry } from '../../types/storyContext';
import { josa, josaOf } from '../../utils/josa';
import { at, exOf, isPlayoffInReach, tight } from './cues';

/** Lines of a thread in order; one that starts with 'ㄴ ' answers the line above it */
const talk = (...lines: string[]): Array<{ text: string; isReply?: boolean }> =>
  lines.map((text) => (text.startsWith('ㄴ ') ? { text, isReply: true } : { text }));

const rv = (c: StoryContext): StoryRivalry => c.rivalry!;
const record = (c: StoryContext): string => `${rv(c).w}승 ${rv(c).d}무 ${rv(c).l}패`;
const mem = (c: StoryContext): StoryMemory => c.rivalry!.memory!;
/** the strongest memory is one of these, and it was a match */
const remembers =
  (...kinds: RivalryMomentKind[]) =>
  (c: StoryContext): boolean => {
    const m = c.rivalry?.memory;
    return m !== undefined && kinds.includes(m.kind) && m.stage !== undefined && m.score !== undefined;
  };

/** They have taken something off us: nobody frets about a side he has always beaten */
const hasBite = (c: StoryContext): boolean => rv(c).l + rv(c).d > 0;
/** As far as the save knows, the two have never met before: only then does anybody ask who they are */
const firstMeeting = (c: StoryContext): boolean => c.rivalry === undefined || (c.rivalry.p <= 1 && c.rivalry.since === undefined);
const THEIR_DAY = ['ko_loss', 'heavy_loss', 'late_loss', 'collapse', 'final_loss'] as const;
/** The first match since a tie of this season, now in the league */
const afterTie =
  (kind: 'ko_win' | 'ko_loss') =>
  (c: StoryContext): boolean =>
    c.comp === 'league' && remembers(kind)(c) && mem(c).when === '이번 시즌' && mem(c).met === 0;
const cupWord = (c: StoryContext): string => (mem(c).stage!.startsWith('UCL') ? 'UCL' : '컵');
const byResult = (c: StoryContext, W: string, D: string, L: string): string => ({ W, D, L })[c.result];

/** our goals and theirs before `minute`; undefined when a goal fell in that very minute or the list is not complete */
function scoreBefore(c: StoryContext, minute: number): readonly [number, number] | undefined {
  if (c.goals.length !== c.us || c.oppGoals.length !== c.them) return undefined;
  if ([...c.goals, ...c.oppGoals].some((g) => g.minute === minute)) return undefined;
  return [c.goals.filter((g) => g.minute < minute).length, c.oppGoals.filter((g) => g.minute < minute).length];
}

/** what the tie stood at after the first leg, ours minus theirs (second legs only) */
function firstLegLead(c: StoryContext): number | undefined {
  if (c.ko?.leg !== 2 || !c.ko.agg || c.ko.extraTime) return undefined;
  const [us, them] = c.ko.agg.split(' - ').map(Number);
  return us - c.us - (them - c.them);
}
const aggMargin = (c: StoryContext): number | undefined => {
  if (!c.ko?.agg) return undefined;
  const [us, them] = c.ko.agg.split(' - ').map(Number);
  return us - them;
};

const exMinute = (c: StoryContext): number | undefined =>
  c.oppGoals.find((g) => !g.ownGoal && g.name === exOf(c).name)?.minute;
/** '2-1이었다' · '1-2였다' */
const was = (score: string): string => `${score}${josaOf(score, '이라/라') === '이라' ? '이었다' : '였다'}`;
/** A level score stands here: no shoot-out after it, no first leg to add to it */
const drawStands = (c: StoryContext): boolean => c.result === 'D' && c.comp !== 'cup' && (c.ko === undefined || c.ko.leg === 1);
/** the league run a defeat has ended: '15경기 무패' · '6연승' */
const lostRun = (c: StoryContext): string => ((c.ended?.unbeaten ?? 0) >= 8 ? `${c.ended!.unbeaten}경기 무패` : `${c.ended?.wins}연승`);
/** letters to print on a shirt */
const letters = (name: string): number => name.replace(/\s|\(.*\)/g, '').length;
/** the night a tie or a final was lost says more than its own score, which may have been level */
const thatNight = (c: StoryContext): string =>
  mem(c).kind === 'ko_loss' ? '떨어졌고' : mem(c).kind === 'final_loss' ? '우승컵을 내줬고' : `${tight(mem(c).score!)}${josaOf(mem(c).score!, '이라/라') === '이라' ? '이었고' : '였고'}`;
const goalWord = (n: number): string => (n > 0 ? `${n}골` : '무득점');
const SEASON_WORD = ['', '한', '두', '세'] as const;
const MARK = { W: '동그라미', D: '세모', L: '가위표' } as const;

/** v13.1.0 fan-board posts about rivals, old pupils, cup nights and the odd match. Entries are only ever added at the end. */
export const SPECIAL_POSTS: readonly MatchPost[] = [
  /* ---------------------------------------------------------------- heated: a club we have started to notice */
  {
    id: 'sp-heated-1',
    on: 'heated',
    fits: (c) => rv(c).p >= 2 && hasBite(c),
    boardTag: '갈드컵',
    title: (c) => `${c.opp}, 이제 그냥 일정표에 있는 팀은 아니지 않냐`,
    body: (c) =>
      `${rv(c).p}번 붙어서 ${record(c)}. 처음엔 이름도 대충 불렀는데 요즘은 대진 나오면 달력에 빨간 동그라미부터 친다.`,
    comments: (c) =>
      talk(
        '나는 아직 연필로 쳤다. 지울 수 있게',
        'ㄴ 동그라미 친 순간부터 이미 신경 쓰는 거임',
        `우리 집 달력에는 제사랑 ${c.opp}전만 표시돼 있음`,
        'ㄴ 둘 다 조용히 지나간 적이 없네 ㅋㅋ',
      ),
  },
  {
    id: 'sp-heated-2',
    on: 'heated',
    fits: (c) => c.result === 'W' && hasBite(c),
    boardTag: '경기후기',
    title: (c) => `${c.opp} 이긴 날만 고기 꺼내는 집이 있다`,
    body: (c) =>
      `원래 김치찌개였는데 ${tight(c.score)} 보더니 아내가 냉동실을 열었음. 상대가 ${c.opp}일 때만 유난이라는데 반박은 안 했다. 고기 타니까.`,
    comments: (c) =>
      talk(
        '좋은 규칙이네. 지면 뭐 먹냐',
        'ㄴ 각자 알아서 먹는다',
        '나도 그 집 식구로 등록해 줘라',
        `ㄴ 주민센터 가서 신청서에 ${josa(tight(c.score), '이라/라')}고 적어 내면 된다`,
      ),
  },
  {
    id: 'sp-heated-3',
    on: 'heated',
    fits: (c) => c.result === 'L',
    boardTag: '실시간',
    title: (c) => `${c.opp} 팬인 친구가 'ㅋ' 한 글자 보냈다`,
    body: (c) =>
      `${tight(c.score)} 끝나고 10초 만에 왔음. 읽음 표시 뜰까 봐 알림창으로만 보는 중이다. 이 팀한테 지고 나니까 전화기가 유독 무겁다.`,
    comments: () =>
      talk(
        '한 글자가 제일 얄미운 거다',
        'ㄴ 세 글자였으면 농담으로 받아 줬지',
        '결혼식 축의금으로 갚아 줘라',
        'ㄴ 봉투에 ㅋ만 써서 내라 ㅋㅋ',
      ),
  },
  {
    id: 'sp-heated-4',
    on: 'heated',
    fits: drawStands,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 ${tight(c.score)}, 앞집이랑 서로 모르는 척하는 중`,
    body: () =>
      `앞집 아저씨는 저쪽 팬이다. 비긴 날은 먼저 말 꺼내는 사람이 지는 거라 둘 다 분리수거만 열심히 함.`,
    comments: () =>
      talk('엘리베이터는 어떻게 타냐', 'ㄴ 둘 다 계단으로 간다', '아저씨네 강아지는 누구 편이냐', 'ㄴ 간식 주는 편'),
  },
  {
    id: 'sp-heated-5',
    on: 'heated',
    fits: (c) => rv(c).p >= 3,
    boardTag: '개념글',
    title: (c) => `${c.opp}전만 따로 표로 정리하는 사람이다`,
    body: (c) =>
      `${rv(c).p}번 붙어서 넣은 게 ${rv(c).gf}골, 먹은 게 ${rv(c).ga}골. ${
        rv(c).gf > rv(c).ga
          ? '남는 장사라 이 표는 볼 때마다 기분이 좋다'
          : rv(c).gf < rv(c).ga
            ? '적자인데 파일을 못 지우겠다'
            : '숫자는 본전인데 마음은 손해 본 것 같다'
      }. 오늘 칸에는 ${tight(c.score)} 넣고 저장했음.`,
    comments: (c) =>
      talk(
        '파일 이름이 궁금하다',
        rv(c).gf > rv(c).ga ? `ㄴ '보약_최종_진짜최종'` : `ㄴ '화내지말자_최종_진짜최종'`,
        '옆 칸에 그날 혈압도 적어라. 관계가 보일 거다',
      ),
  },
  {
    id: 'sp-heated-6',
    on: 'heated',
    fits: (c) => c.result === 'L' && rv(c).managerKnown,
    boardTag: '갈드컵',
    title: (c) => `${rv(c).manager} 전술 트집 잡으러 왔는데 쓸 말이 없다`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}. 꼬투리 하나 찾으려고 다시 보기를 세 번 돌렸는데 저쪽이 더 넣은 것 말고는 나오는 게 없음. 그래서 더 짜증난다.`,
    comments: () =>
      talk('트집은 정성으로 잡는 거다', 'ㄴ 정성 들였는데 세 번 다 졌다', '세 번이나 본 사람이 오늘 제일 크게 진 듯'),
  },
  {
    id: 'sp-heated-7',
    on: 'heated',
    fits: (c) => remembers('late_win', 'late_loss', 'red')(c) && mem(c).minute !== undefined && mem(c).player !== undefined,
    boardTag: '개념글',
    title: (c) => `${c.opp}하고 사이 틀어진 날을 나는 정확히 안다`,
    body: (c) =>
      `${mem(c).when} ${mem(c).stage}, ${at(mem(c).minute!)} ${mem(c).player}. 그날 이후로 저 엠블럼만 뜨면 볼륨부터 올린다. 오늘 ${tight(c.score)}도 그 밑에 적어 놨음.`,
    comments: (c) =>
      talk(
        `${at(mem(c).minute!)} 얘기 시작하면 안주가 한 접시 더 필요함`,
        'ㄴ 지난번에 듣다가 막차 놓쳤다',
        '이건 외우면서 결혼기념일은 모르지?',
        'ㄴ 그걸 네가 어떻게 아냐',
      ),
  },
  {
    id: 'sp-heated-8',
    on: 'heated',
    fits: (c) => c.result === 'L',
    boardTag: '경기후기',
    title: (c) => `${c.opp} 팬이 하는 국밥집에서 큰소리쳤다가 졌다`,
    body: (c) =>
      `지면 하루 설거지하겠다고 했음. ${josa(tight(c.score), '이라/라')}서 지금 고무장갑 끼고 한 글자씩 쓰는 중이다. 장갑이 작다.`,
    comments: () =>
      talk('국밥집이면 전부 뚝배기 아니냐', 'ㄴ 맞다. 손목이 간다', '이겼으면 뭐 받기로 했는데', 'ㄴ 깍두기 추가'),
  },

  /* ---------------------------------------------------------------------------- rival: stage 2 and 3 */
  {
    id: 'sp-rival-1',
    on: 'rival',
    fits: (c) => c.result === 'W' && mem(c)?.sinceW === 0 && remembers('ko_loss', 'final_loss', 'heavy_loss')(c),
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `${mem(c).when} ${mem(c).stage} 때 접어 둔 유니폼을 꺼냈다`,
    body: (c) =>
      `그날 ${mem(c).kind === 'ko_loss' ? '떨어지고 나서' : mem(c).kind === 'final_loss' ? '우승컵 내주고 나서' : `${tight(mem(c).score!)} 보고`} 서랍 맨 밑에 넣었거든. 오늘 ${c.opp}전 ${tight(c.score)} 끝나고 입어 봤는데 접힌 자국이 안 펴진다.`,
    comments: () =>
      talk(
        '다리미 온도 낮춰라. 등 이름 떨어진다',
        'ㄴ 태워 먹은 사람 말이니까 들어라',
        '자국은 그냥 둬라. 그것도 기록임',
        'ㄴ 배 쪽만 안 맞는다는 얘기는 왜 뺐냐 ㅋㅋ',
      ),
  },
  {
    id: 'sp-rival-2',
    on: 'rival',
    fits: (c) => c.result === 'W' && rv(c).streak >= 2 && hasBite(c),
    boardTag: '실시간',
    title: (c) => `${c.opp} 상대로 ${rv(c).streak}연승인데 왜 아직도 배가 아프냐`,
    body: (c) =>
      `이기면 편해질 줄 알았다. 오늘도 킥오프 전에 화장실 두 번 갔고 ${tight(c.score)} 끝나고 나서야 물을 마셨음. 나만 그럼?`,
    comments: () =>
      talk(
        '병원 가라',
        'ㄴ 의사도 우리 팬이라 같이 아프다고 함',
        '이 팀은 이기고 나면 또 만날 날부터 걱정된다',
        'ㄴ 이긴 날 하루는 쉬자. 물 마셔라',
      ),
  },
  {
    id: 'sp-rival-3',
    on: 'rival',
    fits: (c) => c.late !== undefined,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${at(c.late!.minute)}에 ${c.opp} 게시판 들어간 사람 손 들어라`,
    body: (c) =>
      `${c.late!.name} 골 나오자마자 눌렀는데 접속이 안 됨. 우리가 다 몰려간 거지. 양심껏 새로고침은 한 사람당 두 번만 하자.`,
    comments: () =>
      talk('나 세 번 눌렀다. 미안하다', 'ㄴ 범인 여기 있네', '들어갔다가 글 안 쓰고 나온 게 제일 예의 바른 거다', `ㄴ 나는 'ㅎㅎ'만 쓰고 나옴`),
  },
  {
    id: 'sp-rival-4',
    on: 'rival',
    fits: (c) => rv(c).stage === 3,
    boardTag: '개념글',
    title: (c) => `숙적이랑 ${rv(c).p}번 붙은 기록을 세 줄로 줄이면`,
    body: (c) =>
      `하나, ${record(c)}. 둘, ${rv(c).gf}골 넣고 ${rv(c).ga}골 먹음. 셋, 그동안 던진 슬리퍼 여덟 짝. ${
        c.result === 'W' ? `오늘은 ${josa(tight(c.score), '이라/라')} 두 짝 다 발에 있음` : `오늘 ${tight(c.score)} 나오고 한 짝은 아직 소파 밑에 있다`
      }.`,
    comments: () =>
      talk('여덟 짝이면 네 켤레네. 짝은 맞냐', 'ㄴ 왼쪽만 여덟 개', '넷, 고장 난 선풍기. 다들 하나씩 있잖아'),
  },
  {
    id: 'sp-rival-5',
    on: 'rival',
    fits: (c) => c.result === 'W' && rv(c).memory?.kind === 'betrayal' && mem(c).player !== undefined && (mem(c).sinceW ?? 0) === 0,
    boardTag: '경기후기',
    title: (c) => `${mem(c).player} 데려간 팀을 ${josa(tight(c.score), '으로/로')} 이겼다`,
    body: (c) =>
      `${mem(c).when}에 그 발표 보고 등 이름 위에 반창고 붙이고 다닌 사람이다. 오늘 ${c.opp}전 끝나고 떼 봤는데 이름보다 반창고 자국이 더 선명함.`,
    comments: () =>
      talk('그 유니폼을 아직 입는 게 대단하다', 'ㄴ 정가 주고 샀다고', '나는 그 위에 내 이름 새로 박았다', 'ㄴ 글자 수는 맞았냐'),
  },
  {
    id: 'sp-rival-6',
    on: 'rival',
    fits: (c) => c.result === 'W' && c.venue === 'away',
    boardTag: '경기후기',
    title: (c) => `${c.opp} 원정에서 이기고 나올 때 지킬 것 세 가지`,
    body: (c) =>
      `1. 목도리는 가방에. 2. 노래는 지하철 문 닫힌 다음에. 3. 맞은편에 저쪽 팬이 앉으면 광고판만 보기. 오늘 ${josa(tight(c.score), '이라/라')} 셋 다 힘들었다.`,
    comments: () =>
      talk(
        '2번 못 지켜서 한 정거장 먼저 내린 적 있음',
        'ㄴ 후렴까지만 참지 그랬냐',
        '3번 하다가 치과 광고 문구를 다 외웠다',
        'ㄴ 임플란트 상담은 받았냐 ㅋㅋ',
      ),
  },
  {
    id: 'sp-rival-7',
    on: 'rival',
    fits: (c) => c.us - c.them === 1,
    boardTag: '실시간',
    title: (c) => `${c.opp}전 보고 나면 빨대가 납작해져 있다`,
    body: (c) =>
      `한 골 차(${tight(c.score)})라서 콜라는 그대로고 빨대만 씹었다. ${rv(c).label}전은 표 살 때 빨대도 한 묶음 끼워 팔아라.`,
    comments: (c) =>
      talk(
        '나는 종이컵 테두리를 다 뜯어 놨다',
        `ㄴ ${c.opp}전에는 스테인리스 컵 써라`,
        '그걸 보던 우리 집 강아지가 자기 껌을 양보함 ㅋㅋ',
      ),
  },
  {
    id: 'sp-rival-8',
    on: 'rival',
    fits: (c) => c.us - c.them >= 2,
    boardTag: '속보',
    title: (c) => `${c.opp} 팬인 부장님이 내일 연차 쓰신단다`,
    body: (c) =>
      `${tight(c.score)} 끝나고 사내 메신저 켜 보니 신청이 올라와 있음. 사유는 '개인 사정'. 우리 부서 전원이 그 사정을 안다.`,
    comments: () =>
      talk(
        '책상에 우리 팀 머그컵 하나 올려놔 드려라',
        'ㄴ 이번 고과는 포기한 거냐',
        '결재 내가 했으면 반려다. 와서 얘기는 듣고 가셔야지',
      ),
  },
  {
    id: 'sp-rival-9',
    on: 'rival',
    fits: (c) => c.result === 'L' && rv(c).streak <= -3,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.opp}한테 ${-rv(c).streak}연패, 리모컨에서 건전지를 뺐다`,
    body: (c) =>
      `오늘 ${tight(c.score)}. 처음 졌을 땐 화났고 그다음엔 억울했는데 이제는 재방송 못 보게 건전지부터 뺀다. 가족들도 이유를 안 묻는다.`,
    comments: () =>
      talk(
        '그 건전지로 계산기 돌려서 왜 지는지 좀 봐라',
        'ㄴ 계산기도 모른대',
        '이 팀 만날 때만이라도 다르게 나와야 됨. 매번 결과가 같잖아',
        'ㄴ 작전판에 저쪽 엠블럼 붙여 놓고 시작하자',
      ),
  },
  {
    id: 'sp-rival-10',
    on: 'rival',
    fits: (c) => c.result === 'L' && remembers(...THEIR_DAY)(c) && mem(c).sinceW === 0 && mem(c).sinceL === 0,
    boardTag: '경기후기',
    title: (c) => `${mem(c).when} ${mem(c).stage}에 이어 또 이 팀이냐`,
    body: (c) =>
      `그때는 ${thatNight(c)}, 오늘은 ${tight(c.score)}. 두 번 다 끝나자마자 현관 불부터 껐다. 아랫집 ${c.opp} 팬이 인사하러 올까 봐.`,
    comments: () =>
      talk('인사하러 오면 뭐라고 하냐', 'ㄴ 자는 척한다. 코도 곤다', '현관 불만 끄면 뭐 하냐. 방금 네 한숨 소리 다 들렸다'),
  },
  {
    id: 'sp-rival-11',
    on: 'rival',
    fits: (c) => c.result === 'L',
    boardTag: '실시간',
    title: (c) => `나만 ${c.opp}한테 지면 회사 가기 싫냐`,
    body: (c) =>
      `팀장이 그쪽 팬이라 회의 첫마디가 벌써 들린다. "어제 축구 봤어?" ${josa(tight(c.score), '이라/라')} 못 봤다고 할 건데 내 목소리가 쉬었음.`,
    comments: () =>
      talk('목캔디 챙겨 가라', 'ㄴ 챙기면 더 들킨다', '회의실에 제일 먼저 들어가 있어라. 늦게 들어가면 다 쳐다봄'),
  },
  {
    id: 'sp-rival-12',
    on: 'rival',
    fits: (c) => c.lateLoss !== undefined,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${at(c.lateLoss!.minute)}까지 '수고했다' 써 놓고 전송만 남았었다`,
    body: (c) =>
      `${c.opp} 팬인 친구한테 보낼 거였음. ${
        c.lateLoss!.name ? `${josa(c.lateLoss!.name, '이/가')} 넣고 나서` : '자책골 나오고 나서'
      } 전송 버튼 말고 전원 버튼을 눌렀다. ${tight(c.score)}.`,
    comments: () => talk('나는 이미 보냈다…', 'ㄴ 답장은 왔냐', `ㄴ '너도'라고 왔음 ㅠㅠ`, '이제 종료 휘슬 듣고 써라. 나도 그렇게 배웠다'),
  },
  {
    id: 'sp-rival-13',
    on: 'rival',
    fits: (c) => c.result === 'L' && rv(c).p >= 3 && rv(c).l >= rv(c).w + 2,
    boardTag: '갈드컵',
    title: (c) => `${c.opp}, 이쯤이면 ${josa(rv(c).label, '이/가')} 아니라 선생님 아니냐`,
    body: (c) => `${rv(c).p}번 만나서 ${record(c)}. 오늘 ${tight(c.score)}까지 수업료는 충분히 냈다. 스승의 날에 카네이션 보내자.`,
    comments: () =>
      talk(
        '자존심 상하는데 숫자가 맞네',
        'ㄴ 숫자 앞에서는 조용히 하자',
        '서로 싫어하면 라이벌이다. 승패는 상관없음',
        'ㄴ 저쪽이 우리를 싫어하긴 하냐 ㅠㅠ',
      ),
  },
  {
    id: 'sp-rival-14',
    on: 'rival',
    fits: (c) => c.result === 'L' && c.venue === 'home',
    boardTag: '경기후기',
    title: (c) => `우리 동네에 ${c.opp} 유니폼이 이렇게 많았냐`,
    body: (c) =>
      `${tight(c.score)} 끝나고 집까지 걸어오면서 여덟 벌 셌다. 집 앞 편의점 의자에도 한 벌 앉아서 컵라면 먹고 있었음.`,
    comments: () =>
      talk('원정 온 사람들이지. 내일이면 없다', 'ㄴ 편의점 그 사람은 우리 앞 동 산다', '그 와중에 숫자를 센 게 제일 슬프네'),
  },
  {
    id: 'sp-rival-15',
    on: 'rival',
    fits: (c) => c.result === 'L' && c.shots >= c.oppShots + 2,
    boardTag: '개념글',
    title: (c) => `[기록] ${c.opp}전, 더 차고 졌다`,
    body: (c) =>
      `슈팅 ${c.shots} 대 ${c.oppShots}. 유효슈팅 ${c.onTarget} 대 ${c.oppOnTarget}. 스코어 ${tight(c.score)}. 뒤로 갈수록 기분이 나빠지는 한 줄이다.`,
    comments: (c) =>
      talk(
        c.onTarget <= c.oppOnTarget ? '골문 안으로 간 건 저쪽이 안 적네. 답 나왔다' : '유효슈팅까지 앞섰으면 저쪽 골키퍼한테 따져야지',
        'ㄴ 이런 기록은 이긴 날에 올려라',
        '정리 깔끔해서 추천은 눌렀는데 손이 떨린다',
      ),
  },
  {
    id: 'sp-rival-16',
    on: 'rival',
    fits: drawStands,
    boardTag: '실시간',
    title: (c) => `${c.opp}전은 비기면 진 날보다 단톡방이 시끄럽다`,
    body: (c) =>
      `${tight(c.score)} 끝나고 안 읽은 메시지가 이백 개. 절반은 '이길 수 있었다' 절반은 '안 진 게 어디냐'. 그 둘을 같은 사람이 쓴 것도 봤다.`,
    comments: () => talk('그 사람이 나다', 'ㄴ 전반이랑 후반에 생각이 달랐대', '알림 끄고 봤더니 내가 제일 먼저 잠들었음'),
  },
  {
    id: 'sp-rival-17',
    on: 'rival',
    fits: (c) => drawStands(c) && rv(c).p >= 3 && Math.abs(rv(c).w - rv(c).l) <= 1 && rv(c).koWon === rv(c).koLost,
    boardTag: '갈드컵',
    title: (c) => `${c.opp}하고 ${rv(c).p}번 붙었는데 아직도 결판이 안 난다`,
    body: (c) =>
      `${record(c)}. 공원에서 장기 두는 할아버지들도 이쯤이면 한 수 물러 준다. 오늘 ${tight(c.score)}도 결국 장기판 덮고 일어난 셈.`,
    comments: () =>
      talk('장기는 시간 제한이라도 있지', 'ㄴ 우리도 있다. 90분', '우리가 장군 하면 저쪽이 멍군 한다. 이 팀이랑은 평생 이럴 듯'),
  },
  {
    id: 'sp-rival-18',
    on: 'rival',
    fits: (c) => c.lateLevel !== undefined && drawStands(c),
    boardTag: '실시간',
    title: (c) => `${at(c.lateLevel!.minute)}까지 형이 내 어깨를 두드리고 있었다`,
    body: (c) =>
      `형은 ${c.opp} 팬이다. 위로하는 척하던 손이었는데 ${c.lateLevel!.name} 동점골 나오니까 스르르 내려감. ${tight(c.score)}, 이제 내가 두드려 줬다.`,
    comments: () =>
      talk('그 손 사진 찍었어야지', 'ㄴ 찍었다. 흔들렸는데 형 얼굴은 나옴', '형제가 한집에서 그게 되냐', 'ㄴ 신발장도 칸을 나눠 쓴다'),
  },
  {
    id: 'sp-rival-19',
    on: 'rival',
    fits: (c) => c.redUs.length + c.redThem.length > 0,
    boardTag: '경기후기',
    title: (c) => `${rv(c).label}전은 카드값이 많이 나온다`,
    body: (c) => {
      const man = c.redThem[0] ?? c.redUs[0];
      return `오늘은 ${man.name}, ${at(man.minute)} 퇴장. 내 카드도 이 팀 만나는 달에는 야식 때문에 한도까지 간다. 경기장 안이나 밖이나 똑같네.`;
    },
    comments: () => talk('할부는 되냐', 'ㄴ 되는데 이자가 출전 정지다', '심판이 영수증은 안 주더라 ㅋㅋ'),
  },
  {
    id: 'sp-rival-20',
    on: 'rival',
    boardTag: '경기후기',
    title: (c) => `딸이 ${c.opp} 선수 이름을 외워 왔다`,
    body: (c) =>
      `짝꿍이 그쪽 팬이라고 한다. ${tight(c.score)} 나온 날 밥상에서 할 얘기냐. 일단 우리 선수 열한 명 받아쓰기부터 시켰음.`,
    comments: () =>
      talk('받아쓰기 몇 점 나왔냐', 'ㄴ 백 점. 근데 저쪽 선수도 백 점임', '짝꿍 바꿔 달라고 하면 유난이겠지', 'ㄴ 나는 이사도 알아봤다 ㅋㅋ'),
  },
  {
    id: 'sp-rival-21',
    on: 'rival',
    fits: (c) => c.result === 'L' && c.pledge === 'bold',
    boardTag: '갈드컵',
    title: () => `경기 전에 감독이 한 말 캡처해 둔 사람, 지워 주라`,
    body: (c) =>
      `${josa(c.manager, '이/가')} ${c.opp} 상대로 세게 한마디 했을 때 나도 프로필 글귀로 해 놨었다. ${tight(c.score)} 보고 조용히 꽃 사진으로 바꿈.`,
    comments: () => talk('무슨 꽃이냐', 'ㄴ 할미꽃', '말은 세게 할 수도 있지. 문제는 스코어도 셌다는 거다', 'ㄴ 저쪽으로 셌지'),
  },
  {
    id: 'sp-rival-22',
    on: 'rival',
    fits: (c) => c.result === 'W' && c.pledge === 'bold',
    boardTag: '개념글',
    title: (c) => `큰소리친 값은 했다, ${c.opp}전 ${tight(c.score)}`,
    body: (c) =>
      `${josa(c.manager, '이/가')} 경기 전에 세게 말할 때 나는 이불 속에서 읽었다. 지면 어쩌려고 저러나 했음. 지금 그 기사는 거실 벽에 있다.`,
    comments: () => talk('테이프는 뭘로 붙였냐', 'ㄴ 양면. 뗄 일 없을 것 같아서', '이불 속에서 읽은 사람 여기 한 명 더 있다'),
  },

  /* ---------------------------------------------------------------------- duel: two clubs after one place */
  {
    id: 'sp-duel-1',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'W' && c.rank !== undefined && c.topGap !== undefined,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${josa(c.opp, '을/를')} 이기고 전화를 세 통 했다`,
    body: (c) =>
      `엄마, 친구, 그리고 번호 잘못 누른 분. 세 분 다 축하해 주심. 지금 ${
        c.rank === 1 ? '1위다' : c.topGap === 0 ? `${c.rank}위, 1위랑 승점이 같다` : `${c.rank}위, 1위랑 승점 ${c.topGap}점 차다`
      }.`,
    comments: (c) =>
      talk(
        '세 번째 분이 제일 고맙네',
        `ㄴ 알고 보니 ${c.opp} 팬이었으면 어쩔 뻔`,
        '전화 말고 순위표 캡처만 보내라. 말이 길어지면 설레발이다',
      ),
  },
  {
    id: 'sp-duel-2',
    on: 'duel',
    fits: (c) => c.duel === 'title' && c.result === 'L' && (c.topGap ?? 0) >= 1 && c.left >= 2,
    boardTag: '경기후기',
    title: () => `매 라운드 모으던 순위표 캡처, 오늘은 안 한다`,
    body: (c) =>
      `앨범에 ${c.round}라운드 자리만 비어 있음. ${c.opp}한테 ${tight(c.score)}, 1위랑 승점 ${c.topGap}점 차. 막상 비워 놓으니까 거기만 보인다.`,
    comments: (c) =>
      talk('비워 두면 나중에 더 생각나던데', 'ㄴ 고양이 사진이라도 넣어라', `아직 ${c.left}경기 남았다. 앨범 버리지 마라`),
  },
  {
    id: 'sp-duel-3',
    on: 'duel',
    fits: (c) => c.result === 'D' && c.duel !== 'relegation',
    boardTag: '갈드컵',
    title: (c) => `${c.opp}하고 싸웠는데 웃는 건 딴 집이다`,
    body: (c) =>
      `${tight(c.score)}, 사이좋게 승점 1점씩. 피자 마지막 조각 놓고 가위바위보 비기는 사이에 구경하던 애가 집어 간 느낌이다.`,
    comments: () =>
      talk('구경하던 애가 누구냐', 'ㄴ 순위표에서 우리 근처 봐라. 다 의심된다', '1점이면 피자 테두리는 먹은 거지'),
  },
  {
    id: 'sp-duel-4',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'W' && c.rank !== undefined && c.points !== undefined,
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 이기고 나서야 배고픈 걸 알았다`,
    body: (c) =>
      `챔스 자리 걸린 싸움이라 점심부터 굶었음. ${tight(c.score)}, 지금 ${c.rank}위(승점 ${c.points}점). 휘슬 불자마자 배에서 난 소리가 해설보다 컸다.`,
    comments: () => talk('그래서 뭐 먹었냐', 'ㄴ 두부 한 모. 데우지도 않고 서서', '굶어서 이긴 거면 앞으로 네 점심은 없다'),
  },
  {
    id: 'sp-duel-5',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.season < 3 && c.result === 'L' && (c.rank ?? 0) > 4 && c.left >= 2,
    boardTag: '실시간',
    title: () => `유럽 원정 가려고 만든 여권을 서랍에 넣었다`,
    body: (c) =>
      `${c.opp}한테 ${tight(c.score)}, 지금 ${c.rank}위. 사진도 새로 찍었는데 아깝다. 유효 기간이 십 년인 게 그나마 위로됨.`,
    comments: (c) =>
      talk('십 년이면 한 번은 쓰겠지', 'ㄴ 사진보다 덜 늙었을 때 가고 싶다', `${c.left}경기 남았는데 벌써 넣냐. 식탁 위에 둬라`),
  },
  {
    id: 'sp-duel-6',
    on: 'duel',
    fits: (c) => c.result === 'W' && c.rank !== undefined && c.oppRank !== undefined && c.left >= 1,
    boardTag: '개념글',
    title: (c) => `[정리] ${c.opp}전이 왜 여섯 점짜리였냐면`,
    body: (c) =>
      `우리가 3점 받는 동안 저쪽은 못 받았다. 같은 자리 노리는 팀끼리는 이게 두 배임. 끝나고 우리 ${c.rank}위, ${c.opp} ${c.oppRank}위.`,
    comments: () => talk('학원 선생님 말투네', 'ㄴ 이거 시험에 나오냐', 'ㄴ 남은 라운드가 전부 시험이다'),
  },
  {
    id: 'sp-duel-7',
    on: 'duel',
    fits: (c) => c.duel === 'top4' && c.result === 'L' && c.rank !== undefined && c.left >= 1,
    boardTag: '갈드컵',
    title: () => `4위 안에 못 들면 오늘 때문이다 vs 아니다`,
    body: (c) =>
      `나는 오늘 때문이라고 본다. ${tight(c.score)}, ${josa(c.opp, '이/가')} 3점 가져가는 걸 눈앞에서 본 거잖아. 반대하는 사람은 세 줄 안으로 써라.`,
    comments: (c) =>
      talk('한 경기로 갈릴 거면 그 전에는 뭐 했냐', `ㄴ 그 전에 한 게 지금 ${c.rank}위임`, '세 줄 쓰다가 눈물 나서 두 글자로 줄임. 반대'),
  },
  {
    id: 'sp-duel-8',
    on: 'duel',
    fits: (c) =>
      c.duel === 'relegation' &&
      c.result === 'W' &&
      c.rank !== undefined &&
      c.rank > c.size / 2 &&
      c.points !== undefined,
    boardTag: '경기후기',
    title: () => `순위표 아래쪽 동네도 이긴 날은 잔칫집이다`,
    body: (c) =>
      `${c.opp} 잡고 ${c.rank}위, 승점 ${c.points}점. 위쪽 팀 팬들은 모를 거다. 이 동네는 한 번 이기면 일주일 내내 밥이 맛있음.`,
    comments: () => talk('잔칫상에 뭐 올렸냐', 'ㄴ 승점 3점. 오래 두고 먹을 거다', '진 쪽도 같은 동네라 오늘은 조용히 먹자'),
  },
  {
    id: 'sp-duel-9',
    on: 'duel',
    fits: (c) =>
      c.duel === 'relegation' &&
      c.result !== 'W' &&
      c.rank !== undefined &&
      c.rank > c.size / 2 &&
      c.oppRank !== undefined &&
      Math.abs(c.rank - c.oppRank) <= 4,
    boardTag: '실시간',
    title: () => `우리 팀 순위는 밑에서부터 세는 게 빠르다`,
    body: (c) =>
      `${tight(c.score)} 끝나고 ${c.rank}위. 위에서부터 세다가 손가락 아파서 방향을 바꿨음. 가다 보니까 ${c.opp}도 바로 근처에 산다.`,
    comments: (c) =>
      talk(
        '이웃끼리 인사는 하고 지내자',
        c.result === 'L' ? 'ㄴ 인사하다가 승점 3점 뺏겼다' : 'ㄴ 인사하다가 승점만 나눠 줬다',
        '계단 운동한다고 생각하자. 올라갈 층은 많다',
      ),
  },
  {
    id: 'sp-duel-10',
    on: 'duel',
    fits: (c) => c.before !== undefined && c.duel !== 'relegation',
    boardTag: '개념글',
    title: (c) => `${c.opp}전 답안지 두 장을 나란히 놓고 봤다`,
    body: (c) =>
      `${c.before!.stage} ${tight(c.before!.score)} ${MARK[c.before!.result]}, ${c.round}라운드 ${tight(c.score)} ${MARK[c.result]}. ${
        c.before!.result === c.result ? '같은 문제에 같은 답을 또 냈네' : '같은 문제를 이렇게 다르게 풀 수가 있냐'
      }.`,
    comments: () => talk('채점은 누가 했냐', 'ㄴ 내 기분이', '오답 노트는 감독님 책상 위에 있을 거다'),
  },

  {
    id: 'sp-duel-11',
    on: 'duel',
    boardTag: '실시간',
    title: (c) => `${c.opp}전 보는 동안 옆 사람이랑 한마디도 안 했다`,
    body: (c) =>
      `평소엔 해설보다 말이 많은 사이다. ${tight(c.score)} 끝나고 나서야 서로 언제 왔냐고 물어봄. 순위 붙어 있는 팀이랑 하면 이렇게 된다.`,
    comments: () => talk('둘이 싸운 줄 알았겠네', 'ㄴ 숨소리로는 대화했다', '우리 집은 TV 소리까지 줄이고 봄. 왜인지는 아무도 모른다'),
  },

  /* ------------------------------------------------------------------ old pupils on the other side */
  {
    id: 'sp-exgoal-1',
    on: 'ex_goal',
    fits: (c) => c.result === 'L' && exOf(c).attitude === 'respect',
    boardTag: '경기후기',
    hotWeight: 2,
    title: (c) => `${exOf(c).name}한테 먹으니까 욕도 안 나온다`,
    body: (c) =>
      `우리 팀에서 ${exOf(c).apps}경기 뛴 선수다. 좋아하는 것도 잠깐이고 바로 우리 쪽에 두 손을 들어 보이더라. ${josa(tight(c.score), '으로/로')} 졌는데 미워할 데가 없는 게 제일 힘듦.`,
    comments: () =>
      talk('예의를 지킬 거면 골대 밖으로 찼어야지', 'ㄴ 그건 예의가 아니라 직무 유기다', '차라리 길게 좋아했으면 미워라도 했지'),
  },
  {
    id: 'sp-exgoal-2',
    on: 'ex_goal',
    fits: (c) => c.result === 'L' && exOf(c).attitude === 'provoke',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${exOf(c).name}, 저렇게까지 좋아할 일이냐`,
    body: (c) =>
      `${exOf(c).apps}경기를 같이 한 사이다. 골 넣고 우리 팬들 앞에서 한참을 좋아하는데 ${tight(c.score)}보다 그 장면이 더 오래갈 것 같음.`,
    comments: (c) =>
      talk(
        exOf(c).via === 'sell'
          ? '팔아 놓고 서운해하는 건 좀 그렇다'
          : exOf(c).via === 'release'
            ? '내보낸 건 우리잖아. 저럴 만함'
            : '계약 끝나서 나간 사람한테 뭘 바라냐',
        'ㄴ 머리로는 아는데 배가 아프다',
        '나중에 또 만나면 야유 말고 하품으로 맞이하자',
      ),
  },
  {
    id: 'sp-exgoal-3',
    on: 'ex_goal',
    fits: (c) => c.result !== 'W' && exOf(c).via === 'sell' && exOf(c).feeM !== undefined,
    boardTag: '이적루머',
    title: (c) => `${exOf(c).name} 판 돈 €${exOf(c).feeM}M, 오늘 이자까지 나갔다`,
    body: (c) =>
      `골 먹자마자 제일 먼저 그 영수증이 생각났음. ${tight(c.score)}. 그 돈으로 누구 데려왔는지 아는 사람은 이름 좀 대 봐라. 위로가 필요하다.`,
    comments: () =>
      talk('돈은 통장에 있고 골은 전광판에 있네', 'ㄴ 통장은 안 보여 주고 전광판만 보여 줌', '그때 잘 팔았다고 박수 친 사람 많았다. 나도 쳤음'),
  },
  {
    id: 'sp-exgoal-4',
    on: 'ex_goal',
    fits: (c) => c.result === 'W' && exOf(c).attitude === 'respect',
    boardTag: '경기후기',
    title: (c) => `이겨서 하는 말인데 ${exOf(c).name} 골은 좀 반가웠다`,
    body: (c) =>
      `${josa(tight(c.score), '으로/로')} 이겼으니까 쓰는 글이다. 우리 유니폼 입고 ${exOf(c).apps}경기 뛴 선수라 이름 불릴 때 고개가 먼저 돌아가더라.`,
    comments: () =>
      talk('졌으면 내가 신고했다', 'ㄴ 지금도 신고는 할 수 있다', '나도 속으로 박수 반 번 쳤다', 'ㄴ 반 번은 어떻게 치는 거냐'),
  },
  {
    id: 'sp-exgoal-5',
    on: 'ex_goal',
    fits: (c) => c.result === 'W' && exOf(c).attitude === 'provoke',
    boardTag: '실시간',
    title: (c) => `${exOf(c).name} 골은 가져가라, 경기는 우리가 가져간다`,
    body: (c) => `우리 응원석 앞까지 신나서 뛰어오던데 다 끝나고 전광판은 ${tight(c.score)}. 옛 직장 사람들 만나서 커피만 한잔한 셈이다.`,
    comments: () =>
      talk('이긴 날은 실컷 좋아하게 둬라', 'ㄴ 사진도 찍어 줬다. 뒤에 스코어 나오게', '커피값은 받았냐. 옛정은 옛정이고 계산은 계산이다'),
  },
  {
    id: 'sp-exgoal-6',
    on: 'ex_goal',
    fits: drawStands,
    boardTag: '속보',
    title: (c) => `${exOf(c).name} 골로 비겼다. 고객센터 번호 아는 사람`,
    body: (c) =>
      `우리 유니폼 입고 ${exOf(c).apps}경기 뛴 선수한테 먹고 ${tight(c.score)}. 환불은 안 되더라도 사과 문자 정도는 와야 되는 거 아니냐.`,
    comments: () =>
      talk(
        '통화량이 많아서 상담원 연결이 늦는다고 함',
        'ㄴ 내 앞에 대기하는 사람이 다 우리 팬이다',
        `약관 맨 밑에 '친정 상대 골은 책임 안 짐'이라고 작게 써 있었음`,
      ),
  },
  {
    id: 'sp-exgoal-7',
    on: 'ex_goal',
    fits: (c) => exOf(c).vsApps >= 2 && exOf(c).vsGoals >= 1 && !exOf(c).isGk,
    boardTag: '개념글',
    title: (c) => `[찾아봄] ${exOf(c).name}, 우리 편일 때와 남의 편일 때`,
    body: (c) =>
      `우리 유니폼으로 ${exOf(c).apps}경기 ${goalWord(exOf(c).goals)}. 우리를 상대로 ${exOf(c).vsApps}경기 ${exOf(c).vsGoals}골. 괜히 찾아봤다.`,
    comments: (c) =>
      talk(
        exOf(c).vsGoals / exOf(c).vsApps > exOf(c).goals / exOf(c).apps
          ? '경기당으로 치면 남의 편일 때가 더 잘 넣네. 우리 밥이 별로였나'
          : '경기당으로 치면 우리 편일 때가 안 밀린다. 그걸로 버틴다',
        'ㄴ 나눗셈까지 한 사람이 제일 아프겠다',
        '이런 건 이긴 날에만 찾아보는 거라고 배웠다',
      ),
  },
  {
    id: 'sp-exgoal-8',
    on: 'ex_goal',
    fits: (c) => exOf(c).homegrown,
    boardTag: '경기후기',
    title: () => `아카데미에서 자란 선수한테 먹는 골은 계산이 안 된다`,
    body: (c) =>
      `${josa(exOf(c).name, '이/가')} 처음 올라왔을 때 찍은 사진이 아직 내 휴대폰에 있음. 오늘 골 장면을 그 옆에 저장할지 한참 고민했다. ${tight(c.score)}.`,
    comments: () => talk('옆에 저장해라. 둘 다 우리 애다', 'ㄴ 오늘 하루는 남의 집 애다', '잘 컸네. 잘 커서 더 화난다'),
  },
  {
    id: 'sp-exgoal-9',
    on: 'ex_goal',
    fits: (c) => exOf(c).apps >= 20 && exMinute(c) !== undefined,
    boardTag: '실시간',
    title: (c) => `${at(exMinute(c)!)}에 나도 모르게 ${exOf(c).name} 이름을 외쳤다`,
    body: (c) =>
      `공이 들어가니까 습관처럼 나왔음. 1초 뒤에 남의 유니폼인 게 보였다. ${exOf(c).apps}경기를 그렇게 봤더니 입이 눈보다 빠르더라. 거실이 조용해짐.`,
    comments: () =>
      talk('가족들이 뭐라고 하디', 'ㄴ 아버지가 리모컨 뺏어 가심', '나는 아직 그 이름 적힌 컵에 물 마신다', 'ㄴ 오늘부터 연필꽂이로 써라'),
  },
  {
    id: 'sp-exgoal-10',
    on: 'ex_goal',
    fits: (c) => exOf(c).match?.goals === 2,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${exOf(c).name}, 하나는 인사고 두 개는 선 넘은 거다`,
    body: (c) =>
      `한 골 넣을 때는 '그래 잘 지내는구나' 했다. 두 골째부터는 조금 덜 잘 지냈으면 좋겠다고 생각함. ${c.opp}전 ${tight(c.score)}.`,
    comments: () => talk('세 개였으면 뭐라고 하려고 했냐', 'ㄴ 번호 차단', '안부는 문자로 물어도 되는데 꼭 저렇게 전하네'),
  },
  {
    id: 'sp-exgoal-11',
    on: 'ex_goal',
    boardTag: '갈드컵',
    title: (c) => `${exOf(c).name} 이름 불릴 때 야유냐 박수냐`,
    body: (c) =>
      `오늘 골까지 넣었다(${tight(c.score)}). 나는 소개할 때 박수, 공 잡으면 야유 파다. 손이랑 입이 바쁜 건 인정함.`,
    comments: (c) =>
      talk(
        exOf(c).attitude === 'respect' ? '짧게 좋아하고 우리한테 손까지 들어 준 선수한테 무슨 야유냐. 박수' : '우리 앞에서 그렇게 오래 좋아했는데 박수가 나오냐. 야유',
        'ㄴ 그래서 나는 팔짱 파다',
        '옆자리 사람 헷갈리니까 하나만 해라',
      ),
  },
  {
    id: 'sp-exassist-1',
    on: 'ex_assist',
    fits: (c) => c.result !== 'W' && (exOf(c).match?.assists ?? 0) > 0,
    boardTag: '경기후기',
    title: (c) => `골 넣은 선수보다 ${exOf(c).name} 패스가 더 얄밉다`,
    body: (c) =>
      `넣은 쪽은 원래 남의 팀이잖아. 근데 공 준 사람은 우리 라커룸 어디에 수건 있는지도 아는 사람임. ${tight(c.score)}.`,
    comments: () => talk('수건 자리는 바꿔 놨겠지?', 'ㄴ 바꿔도 냄새로 찾는다', '패스 줄 사람이 그렇게 없었냐. 우리 쪽에도 많았는데'),
  },
  {
    id: 'sp-exassist-2',
    on: 'ex_assist',
    boardTag: '실시간',
    title: (c) => `${exOf(c).match?.isMom ? '경기 최우수 선수에' : '도움 기록에'} 아는 이름이 떠서 좋아했다`,
    body: (c) =>
      `${exOf(c).name}. 2초 좋아하고 유니폼 색을 확인했음. ${exOf(c).apps}경기를 우리 쪽에서 보다가 반대쪽에서 보니까 적응이 안 된다.`,
    comments: () =>
      talk('2초면 빨리 알아챈 거다. 나는 박수까지 쳤음', 'ㄴ 축하해 준 걸로 하자', '우리가 먹인 밥값은 언제 갚냐. 오늘 갚는 줄 알았다'),
  },
  {
    id: 'sp-exassist-3',
    on: 'ex_assist',
    fits: (c) => c.result === 'W' && (exOf(c).match?.assists ?? 0) > 0,
    boardTag: '갈드컵',
    title: (c) => `${exOf(c).name} 도움 찍은 건 봐준다. 이긴 건 우리니까`,
    body: (c) => `${tight(c.score)}. 옛정으로 하나 줬다고 치자. 이 말에 화나는 사람 있으면 댓글로 순서대로 화내라.`,
    comments: () => talk('1번. 옛정치고는 비싸다. 한 골이잖아', 'ㄴ 이겼으니까 할인된 거다', '2번 하려고 왔는데 스코어 보고 참는다'),
  },
  {
    id: 'sp-exwall-1',
    on: 'ex_wall',
    fits: (c) => !exOf(c).isGk,
    boardTag: '경기후기',
    title: (c) => `옛 제자 ${exOf(c).name}, 오늘은 빈손이었다`,
    body: (c) =>
      `${exOf(c).apps}경기 같이 뛴 정이 있으니 인사는 했겠지. 그래도 골은 하나도 안 줬음. ${tight(c.score)}.`,
    comments: () => talk('음료수 하나는 쥐여 줬어야지', 'ㄴ 유통 기한 지난 걸로', '정은 정이고 골문은 골문이다'),
  },
  {
    id: 'sp-exwall-2',
    on: 'ex_wall',
    fits: (c) => exOf(c).positionWord === '공격수' || exOf(c).positionWord === '미드필더',
    boardTag: '갈드컵',
    title: (c) => `${exOf(c).name} 막는 법은 우리 수비수들이 제일 잘 알지`,
    body: (c) =>
      `훈련장에서 매일 붙던 사이잖아. 시험 문제 낸 사람 옆에서 ${SEASON_WORD[Math.min(3, exOf(c).seasons)]} 시즌을 앉아 있었는데 당연히 풀지. ${tight(c.score)}, 무실점.`,
    comments: () =>
      talk('반대로 그쪽도 우리 수비수 버릇 다 알 텐데', 'ㄴ 알고도 못 넣은 거네', '이 말대로면 선수 팔 때마다 우리가 강해지겠다 ㅋㅋ'),
  },
  {
    id: 'sp-exwall-3',
    on: 'ex_wall',
    fits: (c) => (exOf(c).match?.rating ?? 9) < 6.8,
    boardTag: '개념글',
    title: (c) => `${exOf(c).name} 평점 ${exOf(c).match!.rating.toFixed(1)} 보고 마음이 넓어졌다`,
    body: (c) =>
      `우리 팀에 있을 때 저 점수였으면 게시판 난리 났음. 오늘은 '그럴 수도 있지' 소리가 나온다. ${c.opp} 상대로 ${tight(c.score)}.`,
    comments: () => talk('사람이 이렇게 간사하다', 'ㄴ 남의 집 애한테는 원래 너그러움', '나는 솔직히 조금 안쓰러웠다. 3초쯤'),
  },
  {
    id: 'sp-exwall-4',
    on: 'ex_wall',
    fits: (c) => exOf(c).isGk && (exOf(c).match?.minutes ?? 0) >= 90,
    boardTag: '실시간',
    title: (c) => `${josa(exOf(c).name, '이/가')} 지키는 골문에 ${c.us}골`,
    body: (c) =>
      `우리 골키퍼였던 사람이라 좋으면서도 미안함. 미안한 시간은 넣을 때마다 1초쯤이었다. ${c.opp}전 ${tight(c.score)}.`,
    comments: () =>
      talk('1초면 다시 보기 나오기 전에 끝났네', 'ㄴ 다시 보기 때는 그냥 좋았다', '어디로 차야 되는지 다들 알고 있던 거 아니냐'),
  },
  {
    id: 'sp-exwall-5',
    on: 'ex_wall',
    fits: (c) => !exOf(c).isGk && exOf(c).via === 'sell' && exOf(c).feeM !== undefined,
    boardTag: '이적루머',
    title: (c) => `€${exOf(c).feeM}M 받고 판 선수한테 골은 안 먹었다`,
    body: (c) =>
      `${exOf(c).name} 판 돈은 챙겼고 오늘은 ${josa(tight(c.score), '으로/로')} 이김. 중고 거래로 치면 물건 팔고 떡까지 얻어먹은 거다.`,
    comments: (c) => talk('거래 후기 별 다섯 개', `ㄴ ${c.opp} 쪽은 별 하나 남겼을 듯`, '쿨거래였으면 우리도 옷걸이 하나는 끼워 주자'),
  },
  {
    id: 'sp-exwall-6',
    on: 'ex_wall',
    boardTag: '경기후기',
    title: (c) => `${exOf(c).name} 이름 박힌 유니폼 입고 보러 간 후기`,
    body: (c) =>
      `입을 게 그거밖에 없었음. 앞에서 보면 우리 편인데 뒤에서 보면 애매해서 뒷걸음질로 다녔다. 그래도 ${josa(tight(c.score), '이라/라')} 아무도 안 따짐.`,
    comments: () => talk('계단에서 사고 안 난 게 다행', 'ㄴ 두 번 났다', '졌으면 앞뒤로 욕먹을 뻔했네'),
  },
  {
    id: 'sp-exquiet-1',
    on: 'ex_quiet',
    fits: (c) => c.result === 'L' && !exOf(c).isGk,
    boardTag: '실시간',
    title: (c) => `${exOf(c).name}만 조심하면 된다던 사람 나와라`,
    body: (c) =>
      `그게 나다. 여기다 열 번 썼음. 오늘 골도 도움도 없었는데 ${josa(tight(c.score), '으로/로')} 졌다. ${c.opp} 나머지 선수들을 깜빡함.`,
    comments: () =>
      talk('이름 부른 선수만 조용했네', 'ㄴ 앞으로 열한 명 다 부를게', '예측은 맞고 경기는 진 게 제일 억울한 거다'),
  },
  {
    id: 'sp-exquiet-2',
    on: 'ex_quiet',
    boardTag: '경기후기',
    title: (c) => `엄마는 아직도 ${exOf(c).name} 나오면 박수 치신다`,
    body: (c) =>
      `이제 남의 팀 선수라고 말씀드렸더니 "그래도 우리가 밥 먹인 애잖아" 하심. ${c.opp} 유니폼은 안 보이시나 보다.`,
    comments: () =>
      talk('어머니 말씀이 맞네', 'ㄴ 오늘 들은 해설 중에 제일 반박이 안 된다', '우리 아버지는 반대로 이름만 나와도 채널 돌리심'),
  },
  {
    id: 'sp-exquiet-3',
    on: 'ex_quiet',
    fits: (c) => !exOf(c).isGk && exOf(c).match !== undefined,
    boardTag: '갈드컵',
    title: (c) => `${exOf(c).name}, 안 보냈으면 지금 우리 팀 주전이다 vs 아니다`,
    body: (c) =>
      `우리한테 있을 때 ${exOf(c).apps}경기 ${goalWord(exOf(c).goals)}, 오늘 평점 ${exOf(c).match!.rating.toFixed(1)}. 나는 벤치라고 본다. 반박은 존댓말로만 받는다.`,
    comments: () =>
      talk('아니거든요. 주전이거든요', 'ㄴ 존댓말인데 왜 맞는 기분이냐', '하루 점수로 얘기하지 말자. 우리 선수들도 그 점수 나온 날 많다'),
  },
  {
    id: 'sp-exquiet-4',
    on: 'ex_quiet',
    fits: (c) => exOf(c).vsApps >= 3 && !exOf(c).isGk,
    boardTag: '개념글',
    title: (c) => `${josa(exOf(c).name, '은/는')} 이사 간 게 아니라 옆집으로 간 거다`,
    body: (c) =>
      `남의 유니폼 입고 우리랑 마주친 게 벌써 ${exOf(c).vsApps}번. 그동안 우리 골문에 넣은 건 ${
        exOf(c).vsGoals > 0 ? `${exOf(c).vsGoals}골` : '아직 없음'
      }. 이제 할 인사말도 떨어졌다.`,
    comments: () => talk('옆집이면 반찬이나 나눠 먹자', 'ㄴ 골은 나눠 주지 말고', '볼 때마다 유니폼 색 때문에 반 박자 늦게 알아본다'),
  },
  {
    id: 'sp-exquiet-5',
    on: 'ex_quiet',
    fits: (c) => c.result === 'W' && !exOf(c).isGk,
    boardTag: '실시간',
    title: (c) => `경기 전에 ${exOf(c).name} 무섭다고 쓴 글 지우러 왔다`,
    body: (c) =>
      `골도 도움도 없이 지나갔다. ${tight(c.score)}. 걱정을 여섯 문단이나 썼는데 지우려니 아깝네. 이름만 바꿔서 또 쓸까.`,
    comments: () => talk('지우지 마라. 캡처는 이미 했다', 'ㄴ 얼마면 되냐', '네가 걱정글 쓰면 이기더라. 계속 써라'),
  },

  /* ------------------------------------------------------------------------ the league phase in Europe */
  {
    id: 'sp-europe-1',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.rank !== undefined && c.points !== undefined,
    boardTag: '경기후기',
    title: () => `챔스 노래 나오면 아직도 일어나는 사람 나뿐이냐`,
    body: (c) =>
      `집에 나 혼자인데 왜 서 있는지 모르겠음. ${c.opp} 잡고 ${c.rank}위, 승점 ${c.points}점. 다시 앉은 건 휘슬 불고 나서다.`,
    comments: () => talk('나는 이 닦다가 섰다. 거품 문 채로', 'ㄴ 엄숙하네', '노래 끝나면 앉아도 된다. 아무도 안 보고 있음'),
  },
  {
    id: 'sp-europe-2',
    on: 'europe',
    fits: (c) => c.result === 'W' && (c.rank ?? 99) <= 8 && c.left >= 1,
    boardTag: '실시간',
    title: () => `지금 순위면 플레이오프 하는 날 할 일이 없다`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}, ${c.rank}위. 여덟 번째 줄까지는 바로 16강이라며. 그날 뭐 할지 벌써 고민하는 내가 웃기다.`,
    comments: (c) =>
      talk('설레발 신고 들어갑니다', `ㄴ 아직 ${c.left}경기 남은 건 나도 안다`, '나는 순위표 여덟 번째 줄 밑에 테이프 붙여 놨다', 'ㄴ 화면에 붙이는 거 맞냐'),
  },
  {
    id: 'sp-europe-3',
    on: 'europe',
    fits: (c) => c.result !== 'W' && (c.rank ?? 0) > 24 && c.left >= 1 && isPlayoffInReach(c),
    boardTag: '실시간',
    title: () => `순위표 스물네 번째 줄에 자를 대고 보는 중`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}, 지금 ${c.rank}위. 저 줄 위로 가야 플레이오프라도 한다. 남은 건 ${c.left}경기.`,
    comments: (c) =>
      talk(
        '자 말고 계산기를 대라',
        'ㄴ 계산기가 안 켜진다. 무서운가 봄',
        c.left === 1 ? '하나 남았으면 하나만 보면 된다. 간단하네. 간단하다고 해 줘라' : '남은 거 다 이기면 된다. 말은 이렇게 쉽다',
      ),
  },
  {
    id: 'sp-europe-4',
    on: 'europe',
    fits: (c) => c.result === 'D' && c.venue === 'away' && !c.sameLeague,
    boardTag: '경기후기',
    title: (c) => `${c.opp} 원정 가서 승점 1점, 영수증 정산해 봤다`,
    body: (c) =>
      `${tight(c.score)}. 비행기표 할부 석 달, 숙소 이틀, 핫도그 세 개. 승점 1점이 이렇게 비싼 물건인 줄 몰랐다.`,
    comments: () =>
      talk('핫도그 두 개는 빼고 계산해라', 'ㄴ 하나는 기뻐서 하나는 아쉬워서 먹은 거다', '빈손으로 온 원정보다는 싸게 샀네'),
  },
  {
    id: 'sp-europe-5',
    on: 'europe',
    fits: (c) => c.result === 'L',
    boardTag: '경기후기',
    title: () => `챔스 진 날 지하철은 왜 이렇게 조용하냐`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)} 보고 탔는데 눈 뜨니까 종점이었다. 같은 칸에 우리 유니폼 둘이 서로 못 본 척하고 있더라.`,
    comments: () =>
      talk('그 둘 중 하나가 나다', 'ㄴ 나머지 하나는 나다', '종점에서 인사라도 하지 그랬냐'),
  },
  {
    id: 'sp-europe-6',
    on: 'europe',
    fits: (c) => c.result === 'L' && c.ball >= 55,
    boardTag: '갈드컵',
    title: () => `챔스는 공 오래 만졌다고 점수 주는 대회가 아니더라`,
    body: (c) =>
      `점유율 ${c.ball}%, 슈팅 ${c.shots} 대 ${c.oppShots}, 스코어 ${tight(c.score)}. 오답 노트 쓰려고 펜 들었는데 어디서부터 틀렸는지 모르겠음.`,
    comments: () => talk('공 반납하고 골로 바꿔 달라고 해라', 'ㄴ 교환 기간 지났대', '앞으로 가는 패스에만 점수를 주면 답이 나온다'),
  },
  {
    id: 'sp-europe-7',
    on: 'europe',
    fits: (c) => !c.sameLeague && firstMeeting(c),
    boardTag: '경기후기',
    title: (c) => `${josa(c.opp, '이/가')} 어디 있는 팀이냐고 아내가 물었다`,
    body: (c) =>
      `지도 켜서 보여 주고 ${tight(c.score)}까지 설명했더니 "그래서 거기는 뭐가 맛있는데" 하심. 축구 얘기는 거기서 끝났다.`,
    comments: () => talk('중요한 질문이네. 뭐가 맛있냐', 'ㄴ 검색하다가 하이라이트를 못 봤다', '원정 가자는 뜻이다. 눈치챙겨라'),
  },
  {
    id: 'sp-europe-8',
    on: 'europe',
    fits: (c) => c.result === 'W' && c.ball < 45,
    boardTag: '개념글',
    title: (c) => `점유율 ${c.ball}%로 이기는 날도 있다`,
    body: (c) =>
      `중계 보는 내내 ${c.opp} 선수 이름만 외웠는데 끝나니까 ${josa(tight(c.score), '으로/로')} 우리가 이겨 있음.`,
    comments: (c) =>
      talk('외운 이름은 어디다 쓰냐', 'ㄴ 술자리 퀴즈로 쓴다', `슈팅 ${c.shots}개로 ${c.us}골이면 공 만진 시간은 안 따져도 되겠네`),
  },
  {
    id: 'sp-europe-9',
    on: 'europe',
    fits: (c) => c.left === 0 && c.rank !== undefined,
    boardTag: '속보',
    hotWeight: 2,
    title: (c) => `리그 페이즈 끝, 최종 ${c.rank}위`,
    body: (c) =>
      `${c.opp}전 ${josa(tight(c.score), '으로/로')} 마감. ${
        c.rank! <= 8
          ? '바로 16강이다. 플레이오프 본다고 낸 휴가는 자는 데 쓰기로 했다'
          : c.rank! <= 24
            ? '플레이오프부터 간다. 휴가를 더 내야 되는데 남은 휴가가 하루다'
            : '여기까지다. 달력에 적어 둔 날짜를 하나씩 지우는데 볼펜이라 잘 안 지워짐'
      }.`,
    comments: (c) =>
      c.rank! <= 8
        ? talk('휴가를 자는 데 쓰는 게 진짜 이긴 거다', 'ㄴ 나는 휴가 못 무른대서 집에서 순위표만 본다', '16강 상대는 아무나 와라. 나는 자고 있을게')
        : c.rank! <= 24
          ? talk('하루면 반차 두 번이다', 'ㄴ 두 경기 딱 맞네. 천재냐', '남들 쉴 때 두 경기 더 보는 거니까 이득 아니냐')
          : talk('수정액 빌려준다', 'ㄴ 달력을 새로 사는 게 빠르겠다', '새벽 알람도 지웠다. 자는 게 이렇게 쉬웠네'),
  },
  {
    id: 'sp-europe-10',
    on: 'europe',
    fits: (c) => c.result !== 'W' && (c.rank ?? 0) > 8 && (c.rank ?? 99) <= 24 && c.left >= 1,
    boardTag: '갈드컵',
    title: (c) => `${c.rank}위, 중간에 낀 순위가 제일 피곤하다`,
    body: (c) =>
      `위로 가면 바로 16강, 그대로면 플레이오프. ${c.opp}전 ${tight(c.score)} 때문에 계산기를 또 켰다. 배터리는 8퍼센트 남음.`,
    comments: () => talk('충전기부터 꽂아라', 'ㄴ 숫자가 나쁘게 나올 때마다 그냥 꺼져 줬으면 함', '그대로여도 떨어지는 건 아니잖아. 나는 만족한다'),
  },
  {
    id: 'sp-europe-11',
    on: 'europe',
    fits: (c) => drawStands(c) && c.rank !== undefined,
    boardTag: '갈드컵',
    title: (c) => `${c.opp}전 ${tight(c.score)}, 알람 두 개 맞춘 값은 했냐`,
    body: (c) =>
      `첫 번째는 끄고 두 번째에 일어났음. 승점 1점 받고 ${c.rank}위. 알람 하나에 반 점씩 번 셈이다. 이게 남는 장사냐.`,
    comments: () => talk('세 개 맞췄으면 이겼겠네', 'ㄴ 그건 시계방에서나 가능하다', '못 일어난 나도 똑같이 1점 받았다. 내가 이긴 듯'),
  },

  /* ------------------------------------------------------------------------------- two-legged ties */
  {
    id: 'sp-kofirst-1',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'won1',
    boardTag: '실시간',
    title: () => `1차전 이겼다고 벌써 숙소 링크 올린 사람 누구냐`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}. 아직 절반 남았다. 취소 수수료는 알아보고 올려라. 그리고 방은 넓은 걸로 하고.`,
    comments: () => talk('무료 취소임', 'ㄴ 이 사람은 계획이 다 있네', '2차전 끝나고 다시 올려라. 그때 입금한다'),
  },
  {
    id: 'sp-kofirst-2',
    on: 'ko_first',
    fits: (c) => c.us - c.them === 1,
    boardTag: '경기후기',
    title: () => `한 골 차 리드는 지갑에 만 원 있는 느낌이다`,
    body: (c) => `${c.opp} 1차전 ${tight(c.score)}. 있긴 있는데 마음 놓고 쓸 수가 없음. 2차전까지 이 지갑 꼭 쥐고 다닌다.`,
    comments: () => talk('만 원이면 국밥 한 그릇은 되지', 'ㄴ 요즘 안 된다', '2차전 시작하자마자 한 장 더 넣어 놓자'),
  },
  {
    id: 'sp-kofirst-3',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1',
    boardTag: '개념글',
    title: () => `2차전에 필요한 골 수 계산해 왔다`,
    body: (c) =>
      `1차전 ${tight(c.score)}. ${c.them - c.us}골 차로 이기면 연장, 거기서 하나 더 넣으면 바로 ${c.ko!.next}. 쓰고 보니까 별로 안 어려워 보인다. 졸려서 그런가.`,
    comments: () =>
      talk('자고 일어나서 다시 계산해 봐라', 'ㄴ 자고 와도 똑같이 나오면 그냥 응원한다', '먹을 때마다 하나씩 늘어나는 건 왜 안 썼냐'),
  },
  {
    id: 'sp-kofirst-4',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'lost1' && c.venue === 'away' && c.them - c.us <= 2,
    boardTag: '실시간',
    title: () => `졌지만 2차전은 우리 집에서 한다`,
    body: (c) =>
      `${c.opp} 원정 ${tight(c.score)}. 화는 나는데 불 끄고 잘 수는 있을 것 같다. 우리 집에 오면 현관에서 신발부터 벗어야 됨.`,
    comments: () => talk('슬리퍼는 안 내준다', 'ㄴ 양말에 구멍 난 선수 있으면 그쪽으로 공격해라', '보일러도 꺼 놨다'),
  },
  {
    id: 'sp-kofirst-5',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1' && c.us <= 1,
    boardTag: '경기후기',
    title: (c) => `1차전 ${tight(c.score)}, 소개팅 첫날 밥값 나눠 낸 느낌`,
    body: (c) => `${c.opp}도 우리도 손해는 안 봤는데 서로 무슨 생각인지 모르겠음. 두 번째 약속은 잡혀 있다.`,
    comments: () => talk('애프터는 확정이네', 'ㄴ 애프터에서 차이는 사람도 많다 ㅠㅠ', '2차전에는 향수 뿌리고 나가자'),
  },
  {
    id: 'sp-kofirst-6',
    on: 'ko_first',
    boardTag: '경기후기',
    title: () => `2차전 날로 잡힌 회식을 옮겼다`,
    body: (c) =>
      `총무라서 가능했음. 부장님한테는 고깃집이 그날 쉰다고 함. 1차전 ${tight(c.score)} 봤는데 2차전을 어떻게 안 보냐.`,
    comments: () => talk('고깃집이 문 열면 어쩌려고', 'ㄴ 사장님도 그날 축구 본대', '총무 오래 해라. 결승까지'),
  },
  {
    id: 'sp-kofirst-7',
    on: 'ko_first',
    fits: (c) => c.ko!.state === 'draw1' && c.venue !== 'neutral',
    boardTag: '갈드컵',
    title: () => `1차전 비긴 거 이득이다 vs 손해다`,
    body: (c) =>
      c.venue === 'away'
        ? `${c.opp} 원정에서 ${tight(c.score)}. 나는 이득이라고 본다. 2차전은 우리 집이고 내 자리도 거기 있다.`
        : `우리 집에서 ${tight(c.score)}. 나는 손해라고 본다. 2차전은 ${c.opp} 쪽으로 짐 싸서 가야 되잖아.`,
    comments: () => talk('둘 다 아니다. 0-0부터 다시 하는 거랑 똑같음', 'ㄴ 맞는 말만 해서 얄밉다', '집이고 뭐고 많이 넣는 쪽이 올라간다'),
  },
  {
    id: 'sp-kothrough-1',
    on: 'ko_through',
    fits: (c) => c.ko!.next !== '' && c.ko!.agg !== undefined && !c.ko!.pens,
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `${c.ko!.next} 확정되고 잠옷 바람으로 편의점 갔다 옴`,
    body: (c) =>
      `계산대 분이 좋은 일 있냐고 하길래 합계 ${josa(tight(c.ko!.agg!), '이라/라')}고 했음. 봉툿값을 안 받으시더라. 우리 팬이거나 내가 무서웠거나.`,
    comments: () => talk('둘 다일 수도 있음', 'ㄴ 잠옷이면 무서운 쪽', '나는 베란다에서 소리 지르다가 앞 동이랑 눈 마주쳤다'),
  },
  {
    id: 'sp-kothrough-2',
    on: 'ko_through',
    fits: (c) => c.ko!.pens !== undefined,
    boardTag: '실시간',
    hotWeight: 2,
    title: () => `승부차기 내내 냉장고 문 열고 서 있었다`,
    body: (c) =>
      `키커 나올 때마다 안에 있는 김치통만 봤음. ${josa(tight(c.ko!.pens!), '으로/로')} 이긴 건 소리 듣고 알았다. 전기 요금은 ${c.opp} 앞으로 보내라.`,
    comments: () => talk('나는 베개에 얼굴 묻고 옆 사람한테 중계 들었다', 'ㄴ 그 옆 사람이 제일 고생했네', '김치 다 익었겠다'),
  },
  {
    id: 'sp-kothrough-3',
    on: 'ko_through',
    fits: (c) => c.ko!.leg === 2 && c.result !== 'W' && c.ko!.agg !== undefined && !c.ko!.pens,
    boardTag: '경기후기',
    title: (c) => `오늘 ${c.result === 'L' ? '졌는데' : '비겼는데'} 올라갔다. 어떤 얼굴을 해야 되냐`,
    body: (c) =>
      `${tight(c.score)}인데 합계 ${tight(c.ko!.agg!)}. 박수 치려다가 옆 사람 보고 반만 쳤음. 그 사람도 나 보고 있더라.`,
    comments: () => talk('이런 날은 합계만 캡처하는 거다', 'ㄴ 스코어는 손가락으로 가렸다', '1차전에 부어 둔 적금 깬 거지. 원래 그럴 때 쓰는 거다'),
  },
  {
    id: 'sp-kothrough-4',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'final',
    boardTag: '속보',
    hotWeight: 2,
    title: () => `우승했다. 이 글 쓰려고 비밀번호 찾기까지 했다`,
    body: (c) =>
      `${c.ko!.round} ${tight(c.score)}${c.ko!.pens ? `, 승부차기 ${tight(c.ko!.pens)}` : ''}. 삼 년 만에 로그인함. ${c.opp} 팬들한테 미안하다고 쓰려다가 지웠다. 하나도 안 미안함.`,
    comments: () =>
      talk('비밀번호가 뭐였냐', `ㄴ 'dntmdgkwk'. 한글로 쳐 봐라`, '내일 유니폼 입고 동네 한 바퀴 돈다. 말리지 마라', 'ㄴ 말릴 사람도 입고 돈다'),
  },
  {
    id: 'sp-kothrough-5',
    on: 'ko_through',
    fits: (c) => c.ko!.extraTime && c.ko!.next !== '',
    boardTag: '경기후기',
    title: () => `연장까지 보고 그대로 씻고 출근했다`,
    body: (c) => `${c.opp} 덕분에 한숨도 못 잤는데 엘리베이터 거울 보니까 내가 웃고 있음. ${c.ko!.next} 간다.`,
    comments: (c) =>
      talk('회의 시간에 조심해라', 'ㄴ 눈 뜨고 자는 법 연습 중', `결재 서류 제목에 '${c.ko!.next}'이라고 적지 마라. 내가 그랬다`),
  },
  {
    id: 'sp-kothrough-6',
    on: 'ko_through',
    fits: (c) => (firstLegLead(c) ?? 0) < 0 && c.ko!.next !== '',
    boardTag: '실시간',
    title: () => `1차전 지고 응원 접는다고 쓴 사람인데 다시 받아 주냐`,
    body: (c) =>
      `합계 ${josa(tight(c.ko!.agg!), '으로/로')} ${c.ko!.next} 가는 거 보고 문 앞에 서 있다. 나갈 때 쓴 글은 잊어 줘라.`,
    comments: () => talk('그 글 공지에 박아 놨다', 'ㄴ 내려 주면 결승까지 욕 안 한다', 'ㄴ 내렸다. 들어와라'),
  },
  {
    id: 'sp-kothrough-7',
    on: 'ko_through',
    fits: (c) => c.ko!.next !== '',
    boardTag: '갈드컵',
    title: (c) => `${c.ko!.next} 상대, 센 팀이 낫냐 쉬운 팀이 낫냐`,
    body: (c) => `${josa(c.opp, '을/를')} 넘고 나니까 겁이 없어졌다. 나는 센 팀. 어차피 만날 거면 기분 좋을 때 만나자.`,
    comments: () => talk('겁은 있어야 된다. 쉬운 팀', 'ㄴ 여기까지 온 팀 중에 쉬운 팀이 어디 있냐', '제일 무서운 상대는 새벽 네 시 알람임'),
  },
  {
    id: 'sp-kothrough-8',
    on: 'ko_through',
    fits: (c) => c.ko!.stage === 'sf',
    boardTag: '경기후기',
    hotWeight: 2,
    title: () => `결승 날이 사촌 결혼식 날인지 아직 확인 안 했다`,
    body: (c) => `못 한 게 아니라 안 한 거다. 겹치면 거짓말을 해야 되니까. ${josa(c.opp, '을/를')} 넘고 결승 가는 걸 살면서 몇 번이나 보겠냐.`,
    comments: () => talk('축의금은 두 배로 보내라', 'ㄴ 신랑도 축구 보고 있을 듯', '식장에 TV 있는지부터 물어봐라'),
  },
  {
    id: 'sp-koout-1',
    on: 'ko_out',
    fits: (c) => c.ko!.next !== '' && c.ko!.agg !== undefined,
    boardTag: '경기후기',
    title: () => `냉장고에 붙인 대진표에 오늘 줄 그었다`,
    body: (c) =>
      `${c.ko!.round}, 합계 ${tight(c.ko!.agg!)}. 종이는 떼고 자석만 남겼는데 냉장고가 휑하다. 물 마시러 갈 때마다 보이겠네.`,
    comments: () => talk('거기에 배달 전단지라도 붙여라', 'ㄴ 붙이면 시켜 먹게 된다', '종이는 버리지 말고 접어 둬라. 이름 적힌 데까지는 우리 거다'),
  },
  {
    id: 'sp-koout-2',
    on: 'ko_out',
    fits: (c) => c.result === 'W' && c.ko!.agg !== undefined,
    boardTag: '갈드컵',
    title: () => `이겼는데 떨어졌다. 이게 무슨 기분이냐`,
    body: (c) =>
      `오늘 ${tight(c.score)}인데 합계 ${tight(c.ko!.agg!)}${c.ko!.pens ? `, 승부차기 ${tight(c.ko!.pens)}` : ''}. 휘슬 불고 박수 치다가 중간에 멈춤. 손을 어디다 둬야 될지 모르겠더라.`,
    comments: () => talk('주머니에 넣어라', 'ㄴ 거기 1차전 표가 들어 있어서 더 슬픔', '오늘 이긴 건 이긴 거다. 그것까지 버리지는 말자'),
  },
  {
    id: 'sp-koout-3',
    on: 'ko_out',
    fits: (c) => c.ko!.pens !== undefined,
    boardTag: '갈드컵',
    title: () => `승부차기로 진 날은 아무 이름도 안 부르기로 하자`,
    body: (c) =>
      `${c.opp}한테 ${tight(c.ko!.pens!)}. 키커로 나가 본 사람만 뭐라고 해라. 나는 조기축구에서 한 번 차 봤는데 공이 주차장으로 갔다.`,
    comments: () => talk('주차장이면 방향은 맞았냐', 'ㄴ 반대편이었다', '연습을 더 시켰어야 된다는 말은 해도 되냐', 'ㄴ 내일부터 해라'),
  },
  {
    id: 'sp-koout-4',
    on: 'ko_out',
    fits: (c) => c.ko!.stage === 'final',
    boardTag: '실시간',
    hotWeight: 2,
    title: () => `결승에서 진 날은 뭘 해야 되는지 아는 사람`,
    body: (c) =>
      `${c.ko!.round} ${tight(c.score)}${c.ko!.pens ? `, 승부차기 ${tight(c.ko!.pens)}` : ''}. 이긴 날 할 일은 적어 놨는데 진 날은 안 적어 놨음. 일단 케이크는 잘랐다.`,
    comments: () =>
      talk('케이크에 뭐라고 쓰여 있었냐', `ㄴ '우승'. 반 갈라서 '우' 먼저 먹었다`, '여기까지 온 것도 대단하다는 말은 내일부터 듣겠다'),
  },
  {
    id: 'sp-koout-5',
    on: 'ko_out',
    fits: (c) => aggMargin(c) === -1 && c.ko!.next !== '',
    boardTag: '경기후기',
    title: () => `두 경기 합쳐서 딱 한 골 모자랐다`,
    body: (c) =>
      `합계 ${tight(c.ko!.agg!)}. 1차전부터 다시 틀어 놓고 그 한 골을 찾는 중이다. 분명히 어딘가에 떨어져 있을 텐데.`,
    comments: () => talk('소파 밑도 봐라', 'ㄴ 500원짜리만 나왔다', '찾으면 댓글 달아 줘라. 안 자고 있다'),
  },
  {
    id: 'sp-koout-6',
    on: 'ko_out',
    fits: (c) => c.ko!.next !== '',
    boardTag: '실시간',
    title: () => `이제 챔스 하는 날 뭐 하고 사냐`,
    body: (c) => `남의 팀 경기를 보자니 배가 아프고 안 보자니 시간이 남는다. ${c.opp} 응원하는 건 절대 안 됨.`,
    comments: () =>
      talk('우리 이기고 간 팀이 우승해야 덜 창피하다던데', 'ㄴ 그 말 한 사람 차단했다', '커튼을 처음 빨아 봤다. 색이 원래 흰색이었음'),
  },

  /* ------------------------------------------------------------------------------- cards and gloves */
  {
    id: 'sp-redus-1',
    on: 'red_us',
    fits: (c) => (c.result === 'W' || drawStands(c)) && c.redUs.length === 1 && c.redThem.length === 0 && c.redUs[0].minute <= 80,
    boardTag: '경기후기',
    title: (c) => `한 명 없이 ${tight(c.score)}, 박수 쳐도 되지`,
    body: (c) =>
      `${at(c.redUs[0].minute)} ${c.redUs[0].name} 퇴장. 남은 시간 동안 나는 물도 안 마셨다. 열 명이 뛰는데 나만 편하면 안 될 것 같아서. 그래도 ${
        c.result === 'W' ? '이겼다' : '안 졌다'
      }.`,
    comments: () => talk('남은 열 명한테 밥 두 그릇씩 줘라', 'ㄴ 네 물도 같이 줘라', '이런 날은 교체로 들어온 선수도 풀타임 뛴 걸로 쳐 주자'),
  },
  {
    id: 'sp-redus-2',
    on: 'red_us',
    fits: (c) => {
      const then = scoreBefore(c, c.redUs[0].minute);
      return c.result === 'L' && then !== undefined && then[0] >= then[1];
    },
    boardTag: '개념글',
    title: (c) => `${at(c.redUs[0].minute)}까지는 ${was(scoreBefore(c, c.redUs[0].minute)!.join('-'))}`,
    body: (c) =>
      `${c.redUs[0].name} 퇴장 전 스코어다. 끝나고 전광판에는 ${tight(c.score)}. 그사이에 있었던 일은 말하고 싶지 않음.`,
    comments: () => talk('말 안 해도 다 봤다 ㅠㅠ', 'ㄴ 나는 카드 나올 때 불 켜고 방 청소 시작함', '종이 한 장이 이렇게 비싼 거였냐'),
  },
  {
    id: 'sp-redus-3',
    on: 'red_us',
    boardTag: '경기후기',
    title: () => `여섯 살 아들한테 빨간 카드를 설명하는 법`,
    body: (c) =>
      `${josa(c.redUs[0].name, '은/는')} 왜 먼저 가냐고 묻길래 "오늘 집에 일찍 가는 날"이라고 했더니 부러워함. ${c.opp}전 ${tight(c.score)}.`,
    comments: () =>
      talk('틀린 말은 아니네', 'ㄴ 유치원에서 써먹으면 어쩌려고', '우리 딸은 빨간 색종이 들고 다니면서 나를 거실에서 내보낸다'),
  },
  {
    id: 'sp-redus-4',
    on: 'red_us',
    fits: (c) => (c.result === 'L' || drawStands(c)) && c.redUs.length === 1 && c.redThem.length === 0 && c.redUs[0].minute <= 80,
    boardTag: '갈드컵',
    title: (c) => `카드 받은 ${c.redUs[0].name} 탓이다 vs 남은 선수들 탓이다`,
    body: (c) =>
      `${at(c.redUs[0].minute)} 퇴장. 나는 반반이라고 본다. ${tight(c.score)} 책임을 한 사람한테 다 주면 유니폼이 너무 무겁잖아.`,
    comments: () => talk('반반은 치킨에서나 하는 거고', 'ㄴ 그럼 무는 누가 주냐', '카드 받은 사람이 제일 잠 못 잔다. 오늘은 넘어가자'),
  },
  {
    id: 'sp-redthem-1',
    on: 'red_them',
    fits: (c) => {
      const then = scoreBefore(c, c.redThem[0].minute);
      return c.result === 'W' && then !== undefined && then[0] <= then[1];
    },
    boardTag: '개념글',
    title: (c) => `[기록] 퇴장 전 ${scoreBefore(c, c.redThem[0].minute)!.join('-')}, 최종 ${tight(c.score)}`,
    body: (c) =>
      `${c.opp} ${c.redThem[0].name}, ${at(c.redThem[0].minute)}. 저쪽이 열한 명일 때는 못 이기고 있었다는 얘기다. 자랑은 뒷부분만 하자.`,
    comments: () =>
      talk('솔직해서 좋네', 'ㄴ 기록이 거짓말을 못 하니까', '열한 명일 때도 이겼어야 된다는 댓글 곧 달린다', 'ㄴ 지금 쓰고 있었다'),
  },
  {
    id: 'sp-redthem-2',
    on: 'red_them',
    fits: (c) => (c.result === 'L' || drawStands(c)) && c.redThem.length === 1 && c.redThem[0].minute <= 75,
    boardTag: '실시간',
    title: (c) => `상대가 한 명 적었는데 결과가 ${tight(c.score)}`,
    body: (c) =>
      `${at(c.redThem[0].minute)}에 ${c.redThem[0].name} 나가고 나는 소파에 다리를 올렸다. 지금은 바닥에 앉아 있음. 열 명 상대로 이게 최선이었냐.`,
    comments: () => talk('다리 올린 게 잘못이다', 'ㄴ 인정. 이제 의자도 안 쓴다', '한 명 적은 팀이 꼭 두 명만큼 더 뛰더라. 어디 숨겨 놨나'),
  },
  {
    id: 'sp-redthem-3',
    on: 'red_them',
    fits: (c) => c.redThem.length === 1,
    boardTag: '경기후기',
    title: () => `음료수 사 왔더니 상대 선수가 한 명 없어졌다`,
    body: (c) =>
      `화면에 ${c.opp} 선수가 자꾸 모자란다 했더니 ${at(c.redThem[0].minute)}에 ${josa(c.redThem[0].name, '이/가')} 퇴장이란다. 중요한 장면은 꼭 내가 나갔을 때 나온다.`,
    comments: () => talk('그럼 계속 나가 있어라', 'ㄴ 진심이다. 장바구니도 챙겨라', '나는 화장실 다녀오면 스코어가 바뀌어 있음'),
  },
  {
    id: 'sp-redthem-4',
    on: 'red_them',
    fits: (c) => c.result === 'W',
    boardTag: '실시간',
    title: (c) => `${c.redThem[0].name} 퇴장, 상대 팬 친구 얼굴 중계한다`,
    body: (c) =>
      `${at(c.redThem[0].minute)}: 입 벌림. 조금 뒤: 물 마심. 종료: ${tight(c.score)} 보고 신발 신음. 인사는 안 하고 갔다.`,
    comments: () => talk('물은 누가 따라 줬냐', 'ㄴ 내가. 예의는 지켜야지', '언젠가 네가 신발 신는 날도 온다. 잘해 줘라'),
  },
  {
    id: 'sp-keeper-1',
    on: 'keeper',
    boardTag: '경기후기',
    title: () => `세이브 하나에 천 원씩 저금하기로 했다가`,
    body: (c) =>
      `오늘 하루에 ${(c.keeper!.saves * 1000).toLocaleString('en-US')}원 나감. ${josa(c.keeper!.name, '이/가')} 막을 때마다 좋으면서 지갑이 얇아진다. ${c.opp}전 ${tight(c.score)}.`,
    comments: (c) => talk('실점하면 도로 빼냐', `ㄴ 그건 ${c.opp}한테 청구한다`, '모아서 장갑 하나 사 드려라. 다 닳았을 듯'),
  },
  {
    id: 'sp-keeper-2',
    on: 'keeper',
    fits: (c) => c.them === 0 && c.oppOnTarget === c.keeper!.saves,
    boardTag: '개념글',
    title: (c) => `유효슈팅 ${c.oppOnTarget}개가 왔는데 들어간 건 없다`,
    body: (c) =>
      `${c.keeper!.name} 평점 ${c.keeper!.rating.toFixed(1)}. 택배 ${c.oppOnTarget}개 왔는데 전부 수취 거부한 셈. ${josa(c.opp, '은/는')} 반송비만 냈다.`,
    comments: (c) =>
      talk('문 앞에 두고 가지도 못하게 했네', 'ㄴ 경비실도 안 받아 줌', `근데 택배가 ${c.oppOnTarget}개나 오게 둔 사람들은 반성 좀 하자`),
  },
  {
    id: 'sp-keeper-3',
    on: 'keeper',
    boardTag: '경기후기',
    title: () => `윗집 발소리가 반가운 날이 다 있네`,
    body: (c) =>
      `${josa(c.keeper!.name, '이/가')} ${c.keeper!.saves}번 막는 동안 천장도 ${c.keeper!.saves}번 울렸다. 같은 팀 응원하는 줄 오늘 처음 알았음.`,
    comments: (c) =>
      talk('올라가서 인사해라', 'ㄴ 귤 들고 갔더니 유니폼 입고 나오심', `우리 아랫집은 우리가 골 먹을 때만 박수 친다. ${c.opp} 팬인 듯`),
  },
  {
    id: 'sp-keeper-4',
    on: 'keeper',
    fits: (c) => c.result === 'D' && c.rank !== undefined,
    boardTag: '실시간',
    title: (c) => `${tight(c.score)}, 승점 1점은 ${c.keeper!.name} 통장으로 보내라`,
    body: (c) => `세이브 ${c.keeper!.saves}개. 나머지 선수들은 교통비만 받아라. 절반은 농담이고 절반은 아니다.`,
    comments: (c) =>
      talk(
        '계좌 번호 아는 사람',
        'ㄴ 등번호만 써도 들어간다',
        c.us === 0 ? '공격수들은 교통비도 반납해라. 골이 하나도 없잖아' : '골 넣은 사람은 밥값까지 쳐 주자. 거기까지만',
      ),
  },
  {
    id: 'sp-keeper-5',
    on: 'keeper',
    fits: (c) => c.result === 'W' && c.hero?.isGk === true && c.hero.name === c.keeper!.name,
    boardTag: '갈드컵',
    title: () => `골키퍼가 제일 잘한 날, 이긴 거냐 버틴 거냐`,
    body: (c) =>
      `${c.keeper!.name} 평점 ${c.keeper!.rating.toFixed(1)}. ${josa(tight(c.score), '으로/로')} 이겼는데 우리 응원석이 둘로 갈렸다. 나는 이긴 거. 막은 사람도 우리 월급 받잖아.`,
    comments: () => talk('골키퍼도 열한 명 중에 하나다', 'ㄴ 그 하나만 땀 흘린 날이면?', 'ㄴ 그럼 버틴 걸로 하고 이긴 척하자'),
  },

  /* --------------------------------------------------------------------- first goals and first matches */
  {
    id: 'sp-firstgoal-1',
    on: 'first_goal',
    boardTag: '실시간',
    title: (c) => `${c.firstGoal!.name} 첫 골 보고 유니폼 매장으로 뛰었다`,
    body: (c) =>
      `영수증에 오늘 날짜가 찍혀야 되거든. ${
        letters(c.firstGoal!.name) >= 7
          ? '이름이 길어서 글자 추가 요금 나왔다'
          : letters(c.firstGoal!.name) <= 3
            ? '이름이 짧아서 싸게 먹혔다'
            : '글자 수 세느라 직원이랑 둘이 손가락 접었다'
      }. ${at(c.firstGoal!.minute)}, 문 닫기 전에 넣어 줘서 고맙다.`,
    comments: () => talk('영수증을 액자에 넣을 사람이네', 'ㄴ 벌써 넣었다', '나는 열 골 채우면 사려고 기다리는 중', 'ㄴ 그때는 품절이다'),
  },
  {
    id: 'sp-firstgoal-2',
    on: 'first_goal',
    fits: (c) => c.firstGoal!.age <= 23,
    boardTag: '경기후기',
    title: (c) => `${c.firstGoal!.name}, ${c.firstGoal!.age}살에 우리 팀 첫 골. 나는 그 나이에 뭐 했냐`,
    body: (c) =>
      `${at(c.firstGoal!.minute)} 골 보다가 생각해 봤는데 편의점 야간 하고 있었음. 폐기 삼각김밥은 내가 더 많이 넣었다. 입에.`,
    comments: () => talk('그것도 기록이다', 'ㄴ 적어 준 사람이 없었을 뿐', '나는 그 나이에 조기축구 후보였다', 'ㄴ 지금은 물 당번이냐'),
  },
  {
    id: 'sp-firstgoal-3',
    on: 'first_goal',
    fits: (c) => c.comp !== 'league' || c.round >= 3,
    boardTag: '속보',
    title: (c) => `오늘 ${c.firstGoal!.name} 넣는다고 한 사람이 나다`,
    body: (c) =>
      `경기 전 댓글 캡처 올린다. 시간 보이지? 점쟁이는 아니고 매번 똑같이 썼다. 우리 유니폼 입고 넣은 첫 골이 ${at(c.firstGoal!.minute)}일 줄은 나도 몰랐음.`,
    comments: () =>
      talk('고장 난 시계도 하루에 두 번은 맞는다', 'ㄴ 오늘이 그 두 번 중에 하나다', '다음 골도 매번 똑같이 찍어 줘라. 될 사람이다'),
  },
  {
    id: 'sp-firstgoal-4',
    on: 'first_goal',
    fits: (c) => c.comp !== 'league' || c.round >= 8,
    boardTag: '경기후기',
    title: (c) => `${c.firstGoal!.name} 첫 골 나올 때까지 별명 안 지어 준다던 사람`,
    body: (c) =>
      `드디어 지었다. ${at(c.firstGoal!.minute)} 골 보고 바로 후보 열 개 올렸음. 제일 표 많이 나온 걸로 공지한다.`,
    comments: () => talk('후보 중에 입으로 부를 수 있는 건 몇 개냐', 'ㄴ 두 개', '두 번째 골 나오면 새로 지어야 되냐'),
  },
  {
    id: 'sp-debut-1',
    on: 'debut',
    boardTag: '실시간',
    title: (c) => `${c.debut!.name}, ${c.debut!.age}살. 오늘 이름 외워 둬라`,
    body: (c) =>
      `1군 첫 경기 평점 ${c.debut!.rating.toFixed(1)}. 우리 조카랑 동갑이라 아냐고 물어봤더니 조카는 아직 자고 있었음.`,
    comments: () => talk('조카도 언젠가 일어난다', 'ㄴ 점심 먹으러는 일어나더라', '이름 적어 뒀다. 나중에 아는 척해야지'),
  },
  {
    id: 'sp-debut-2',
    on: 'debut',
    boardTag: '개념글',
    title: (c) => `${c.debut!.name} 데뷔전 본 사람 명단 만든다`,
    body: (c) =>
      `아카데미에서 올라온 ${c.debut!.age}살. ${c.opp}전 ${tight(c.score)}. 나중에 자랑할 거니까 번호 달고 줄 서라. 하이라이트만 본 사람은 뒷줄이다.`,
    comments: () => talk('1번', 'ㄴ 너는 지각해서 후반부터 봤잖아', '뒷줄도 괜찮으니까 이름만 올려 줘라'),
  },
  {
    id: 'sp-debut-3',
    on: 'debut',
    boardTag: '경기후기',
    title: () => `아카데미 선수 첫 경기는 우리 엄마가 제일 떨면서 본다`,
    body: (c) =>
      `${c.debut!.name}(${c.debut!.age}살) 나올 때마다 "아이고 저 어린 게" 하심. 평점 ${c.debut!.rating.toFixed(1)}라니까 용돈 줘야 된다고 하신다.`,
    comments: () => talk('용돈 전달은 누가 하냐', 'ㄴ 내가 한다. 믿어 줘라', '우리 할머니는 몇 살인지보다 밥 먹었는지를 물어보심'),
  },

  /* ------------------------------------------------------------------------------ results nobody bet on */
  {
    id: 'sp-upsetfor-1',
    on: 'upset_for',
    boardTag: '실시간',
    hotWeight: 2,
    title: (c) => `스코어 예측 글에 ${c.opp} 이긴다고 쓴 우리 팬이다`,
    body: (c) => `맞히는 재미에 눈이 멀었음. ${josa(tight(c.score), '으로/로')} 이겨서 완전히 틀렸다. 틀리고 이렇게 신나 보기는 처음이네.`,
    comments: () =>
      talk('제일 행복한 배신자다', 'ㄴ 앞으로도 계속 틀려라. 효과 있다', '우리 이긴다고 쓴 사람은 몇 명이었냐', 'ㄴ 열두 명. 다 여기 사람인 듯'),
  },
  {
    id: 'sp-upsetfor-2',
    on: 'upset_for',
    fits: (c) => c.rank !== undefined && c.oppRank !== undefined && c.rank - c.oppRank >= 5,
    boardTag: '개념글',
    title: (c) => `${c.rank}위가 ${c.oppRank}위를 이긴 날의 순위표`,
    body: (c) => `친구한테 보냈더니 휴대폰을 거꾸로 들고 찍었냐고 함. ${c.opp}전 ${tight(c.score)}. 똑바로 들었다.`,
    comments: () => talk('거꾸로 들면 우리가 위네. 그것도 저장해라', 'ㄴ 이미 배경 화면이다', '순위표 볼 맛 나는 날이 다 있다'),
  },
  {
    id: 'sp-upsetfor-3',
    on: 'upset_for',
    boardTag: '경기후기',
    title: (c) => `${josa(c.opp, '을/를')} 이겼다고 하니까 회사에서 아무도 안 믿는다`,
    body: (c) => `${tight(c.score)} 화면 보여 줬더니 합성이냐고 함. 하이라이트까지 틀었는데 이번에는 옛날 경기 아니냐고 한다.`,
    comments: () => talk('합성이면 더 크게 이기게 만들었지', 'ㄴ 그러네. 이 말 그대로 써먹는다', '사원증 대신 스코어 걸고 다녀라'),
  },
  {
    id: 'sp-upsetfor-4',
    on: 'upset_for',
    boardTag: '갈드컵',
    title: (c) => `오늘 ${c.opp}전, 운이냐 실력이냐`,
    body: (c) =>
      `슈팅 ${c.shots} 대 ${c.oppShots}, 스코어 ${tight(c.score)}. ${
        c.shots >= c.oppShots ? '더 차고 이겼는데 왜 운 소리가 나오냐' : '덜 차고 이긴 건 맞다. 근데 그건 운이 아니라 절약이라고 부르자'
      }.`,
    comments: () => talk('이긴 날은 그냥 실력이라고 해라', 'ㄴ 지면 운이고?', 'ㄴ 이제 응원할 줄 아네'),
  },
  {
    id: 'sp-upsetagainst-1',
    on: 'upset_against',
    boardTag: '속보',
    title: (c) => `${c.opp}한테 졌다는 문장을 세 번 읽었다`,
    body: (c) => `처음엔 두 팀 이름이 바뀐 줄 알았음. ${tight(c.score)}. 안 바뀌었더라. 기자도 두 번은 확인하고 올렸겠지.`,
    comments: () => talk('나는 만우절인 줄 알고 달력을 봤다', 'ㄴ 달력은 잘못이 없다', '네 번째는 내가 읽어 봤는데 똑같음'),
  },
  {
    id: 'sp-upsetagainst-2',
    on: 'upset_against',
    boardTag: '경기후기',
    title: () => `오늘 이긴다고 친척들한테까지 전화 돌린 사람이다`,
    body: (c) =>
      `상대가 ${josa(c.opp, '이라/라')} 꼭 보라고 했거든. ${tight(c.score)}. 지금 걸려 오는 전화를 하나도 못 받고 있다.`,
    comments: () => talk('큰이모 전화는 받아라', 'ㄴ 그분이 제일 무섭다', '명절에 이 얘기 또 나온다. 미리 대답 준비해 둬라'),
  },
  {
    id: 'sp-upsetagainst-3',
    on: 'upset_against',
    fits: (c) => (c.rank ?? 99) <= 8 && c.oppRank !== undefined && c.oppRank - c.rank! >= 5,
    boardTag: '개념글',
    title: (c) => `${c.rank}위 팀이 ${c.oppRank}위 팀한테 ${tight(c.score)}`,
    body: (c) => `순위표가 성적표면 ${c.opp}전은 쪽지 시험이었다. 부모님 사인 받아 오라는데 우리 반에서 아무도 손을 안 든다.`,
    comments: () => talk('사인은 내가 해 줄게. 글씨체 비슷하다', 'ㄴ 걸리면 두 배로 혼난다', '쪽지 시험도 모이면 내신이라는 게 문제지'),
  },
  {
    id: 'sp-upsetagainst-4',
    on: 'upset_against',
    boardTag: '갈드컵',
    title: () => `방심해서 졌다는 말이 나는 제일 싫다`,
    body: (c) =>
      `${c.opp}전 ${tight(c.score)}. 방심이면 정신만 차리면 된다는 뜻이잖아. 그럼 정신 차리고 또 지면 그때는 뭐라고 할 거냐.`,
    comments: () => talk('집중력 부족', 'ㄴ 단어만 바꿨네', '그냥 저쪽이 잘했다고 하자. 그게 제일 덜 아프다'),
  },
  {
    id: 'sp-upsetagainst-5',
    on: 'upset_against',
    boardTag: '경기후기',
    title: () => `축구 처음 보는 친구한테 이 경기를 골라 줬다`,
    body: (c) =>
      `"${c.opp}전은 이긴다"고 데려왔음. ${tight(c.score)} 되고 나서 원래 이런 팀이냐고 묻는데 대답을 못 했다. 친구는 상대 유니폼 색이 예쁘다고 함.`,
    comments: () => talk('친구 눈이 정확하네', 'ㄴ 넘어가기 전에 이기는 날 한 번 더 데려와라', '나도 진 날 처음 봤는데 십 년째 여기 있다. 걱정 마라'),
  },
  {
    id: 'sp-unbeaten-1',
    on: 'unbeaten',
    fits: drawStands,
    boardTag: '갈드컵',
    title: (c) => `리그 ${c.unbeatenRun}경기째 안 졌는데 왜 이렇게 허기지냐`,
    body: (c) =>
      `비긴 것까지 세서 ${c.unbeatenRun}경기다. ${c.opp}전 ${tight(c.score)}처럼 승점 1점 받는 날은 뷔페에서 샐러드만 먹고 나온 기분임.`,
    comments: (c) =>
      talk(`샐러드도 ${c.unbeatenRun}접시면 배부르다`, 'ㄴ 소스는 뿌려 줬냐', '지고 있는 팀 팬들 앞에서는 이런 글 쓰지 마라. 젓가락 날아온다'),
  },
  {
    id: 'sp-unbeaten-2',
    on: 'unbeaten',
    fits: (c) => c.rank !== undefined,
    boardTag: '경기후기',
    title: (c) => `리그 ${c.unbeatenRun}경기째 같은 양말 신고 본다`,
    body: (c) =>
      `안 지는 동안은 못 바꾼다. 빨긴 빨았고 뒤꿈치가 비친다. ${c.rank}위가 이 양말 덕이면 구단에서 새로 하나 사 줘야 된다.`,
    comments: (c) =>
      talk('구멍 나는 날 진다. 미리 꿰매라', 'ㄴ 할머니한테 맡겼다. 비밀이라고 하고', `나는 ${c.unbeatenRun}경기째 같은 자리에 앉는다. 소파가 내 모양이 됨`),
  },
  {
    id: 'sp-unbeaten-3',
    on: 'unbeaten',
    fits: (c) => c.round > c.unbeatenRun,
    boardTag: '실시간',
    title: () => `마지막으로 리그에서 진 날 뭐 했는지 기억나는 사람`,
    body: (c) => `리그에서 ${c.unbeatenRun}경기째 안 지다 보니까 지는 날 하던 일을 까먹었다. 설거지했나. 산책했나. 별로 다시 알고 싶지는 않음.`,
    comments: () => talk(`일기 찾아보니 '축구 끊는다'고 써 있음`, 'ㄴ 끊었으면 이걸 다 놓쳤지', '알려 주면 부정 탈까 봐 말 안 한다'),
  },
  {
    id: 'sp-unbeaten-4',
    on: 'unbeaten',
    fits: (c) => c.title === 'open' && (c.rank ?? 99) <= 4 && c.left >= 3,
    boardTag: '갈드컵',
    title: (c) => `리그 ${c.unbeatenRun}경기 무패. 그 단어 먼저 쓰는 사람이 춤춘다`,
    body: (c) => `지금 ${c.rank}위라 다들 입이 근질근질함. 벌써 세 명이 초성으로만 쓰고 있다. 초성은 어깨춤까지만.`,
    comments: () => talk('ㅇㅅ', 'ㄴ 어깨 올려라', '영상까지 올려야 인정함', 'ㄴ 올리면 여기 다 같이 그 단어 쓴다'),
  },
  /* ------------------------------------------------- the same club again after a tie, and scores long settled */
  {
    id: 'sp-heated-9',
    on: 'heated',
    fits: afterTie('ko_loss'),
    boardTag: '경기후기',
    title: (c) => `${cupWord(c)}에서 우리 떨어뜨린 ${c.opp}, 오늘은 리그에서 봤다`,
    body: (c) =>
      `${mem(c).stage} 탈락한 날 밤에 리그 일정표 펴고 이 경기에만 형광펜을 칠해 놨음. 오늘 ${tight(c.score)}. ${byResult(
        c,
        '형광펜값은 뽑았다',
        '칠한 게 반만 지워진 기분이다',
        '검은 펜으로 덮는 중인데 자꾸 비친다',
      )}.`,
    comments: (c) =>
      talk(
        '무슨 색으로 칠했냐',
        'ㄴ 분홍. 그것밖에 없었다',
        byResult(c, '떨어진 대회는 안 돌아와도 속은 좀 내려간다', '이 팀은 이번 시즌에 볼 만큼 봤다', '컵이고 리그고 이 팀이 우리 담당인가 봄'),
      ),
  },
  {
    id: 'sp-heated-10',
    on: 'heated',
    fits: afterTie('ko_win'),
    boardTag: '경기후기',
    title: (c) => `${cupWord(c)}에서 ${c.opp} 떨어뜨리고 떡 돌린 사람인데`,
    body: (c) =>
      `${mem(c).stage} 끝나고 저쪽 팬인 윗집에 한 접시 갖다줬거든. 오늘 리그에서는 ${tight(c.score)}. ${byResult(
        c,
        '접시 돌려 달라는 말을 못 하겠다',
        '접시는 아직 안 돌아왔다',
        '방금 빈 접시가 돌아왔다. 아주 깨끗하게 씻어서',
      )}.`,
    comments: (c) =>
      talk(
        '무슨 떡이었냐',
        'ㄴ 꿀떡. 약 올리려던 건 아니었다',
        byResult(c, '한 접시 더 돌리면 윗집 이사 간다', '다음엔 반 접시만 돌려라', '접시에 메모는 없었냐. 그게 더 무섭다'),
      ),
  },
  {
    id: 'sp-rival-23',
    on: 'rival',
    fits: afterTie('ko_loss'),
    boardTag: '갈드컵',
    title: (c) => `처남은 ${c.opp} 팬이고 우리 집 소파 가운데에 앉는다`,
    body: (c) =>
      `${mem(c).stage}에서 우리 떨어진 날 리모컨이랑 같이 넘겨줬음. 오늘 리그에서 ${tight(c.score)}. ${byResult(
        c,
        '둘 다 돌려받고 다리까지 올렸다',
        '리모컨만 돌려받았다',
        '이제 방석까지 달라고 한다',
      )}.`,
    comments: (c) =>
      talk(
        '처남이 손님 아니냐',
        'ㄴ 손님이 냉장고도 자기가 연다',
        byResult(c, '오늘 과일은 처남이 깎으라고 해라', '팔걸이에 한 명씩 앉으면 공평하겠네', '소파를 하나 더 사는 게 빠르겠다'),
      ),
  },
  {
    id: 'sp-rival-24',
    on: 'rival',
    fits: afterTie('ko_win'),
    boardTag: '실시간',
    title: (c) => `${cupWord(c)}에서 ${c.opp} 떨어뜨린 날 사진이 아직 내 프로필이다`,
    body: (c) =>
      `${mem(c).stage} 끝나고 전광판 앞에서 찍은 거임. 오늘 리그에서는 ${tight(c.score)}. ${byResult(
        c,
        '새로 찍긴 했는데 둘 중에 뭘 쓸지 못 고르겠다',
        '내릴 이유도 없고 자랑할 기운도 없다',
        '저쪽 팬인 친구가 이제 좀 내리라고 전화까지 했다',
      )}.`,
    comments: (c) =>
      talk(
        '전광판만 보이고 너는 안 보이던데',
        'ㄴ 왼쪽 아래 손가락이 나다',
        byResult(c, '반반 붙여서 쓰면 되지', '시즌 끝날 때까지는 봐준다', '내리지 마라. 우리가 올라간 건 안 없어진다'),
      ),
  },
  {
    id: 'sp-rival-25',
    on: 'rival',
    fits: (c) => c.result === 'L' && remembers(...THEIR_DAY)(c) && (mem(c).sinceW ?? 0) > 0 && mem(c).sinceL === 0,
    boardTag: '갈드컵',
    title: (c) => `${c.opp}하고는 계산 끝난 줄 알았는데 영수증이 새로 왔다`,
    body: (c) =>
      `${mem(c).when} ${mem(c).stage} 건은 그 뒤에 이겨서 갚은 걸로 쳤거든. 오늘 ${josa(tight(c.score), '으로/로')} 다시 빚쟁이다. 이 팀이랑은 정산이 안 끝남.`,
    comments: () =>
      talk('이번 건 할부로 하자', 'ㄴ 그러면 시즌 내내 생각난다', '지난번 영수증 들고 가서 바꿔 달라고 해 봐라', 'ㄴ 교환은 안 된단다'),
  },
  {
    id: 'sp-rival-26',
    on: 'rival',
    fits: (c) => c.result === 'W' && remembers(...THEIR_DAY)(c) && (mem(c).sinceW ?? 0) > 0 && mem(c).sinceL === 0,
    boardTag: '개념글',
    title: (c) => `${mem(c).when} ${mem(c).stage} 얘기는 이제 그만 꺼내기로 했다`,
    body: (c) =>
      `${c.opp}한테 당한 그날 말이다. 그 뒤로 이긴 날도 있었고 오늘도 ${josa(tight(c.score), '이라/라')} 더 꺼내면 우리만 뒤끝 긴 사람들 된다.`,
    comments: () => talk('방금 네가 꺼냈다', 'ㄴ 이게 마지막이다. 진짜로', '나는 이길 때마다 꺼낼 건데. 그래야 밥맛이 산다'),
  },
  {
    id: 'sp-heated-11',
    on: 'heated',
    fits: (c) => c.result === 'W' && rv(c).p >= 2 && !hasBite(c),
    boardTag: '실시간',
    title: (c) => `${c.opp}한테는 아직 한 번도 안 져 봤다. 작게 말한다`,
    body: (c) =>
      `${rv(c).p}번 만나서 전부 이겼고 오늘은 ${tight(c.score)}. 이런 건 크게 떠들면 깨진다고 해서 이불 뒤집어쓰고 쓰는 중임.`,
    comments: () => talk('더 작게 말해라. 저쪽에서 듣는다', 'ㄴ 이미 캡처됐다', '이런 팀한테 꼭 제일 중요한 날에 진다. 소금 뿌려 놔라'),
  },
  {
    id: 'sp-rival-27',
    on: 'rival',
    fits: (c) => c.result === 'W' && rv(c).w >= 3 && rv(c).l <= 1 && rv(c).koLost === 0 && rv(c).gf > rv(c).ga,
    boardTag: '갈드컵',
    title: (c) => `${rv(c).p}번 붙어서 ${rv(c).l === 0 ? '한 번도 안 진' : '딱 한 번 진'} 사이도 ${josa(rv(c).label, '이라/라')}고 부르냐`,
    body: (c) =>
      `${josa(c.opp, '을/를')} 만나서 ${rv(c).gf}골 넣고 ${rv(c).ga}골 먹었다. 오늘은 ${tight(c.score)}. 저쪽 팬인 매형은 요즘 내 앞에서 날씨 얘기만 한다.`,
    comments: () => talk('단골이라고 부르자', 'ㄴ 손님이 싫어할 듯', '방심하지 말라고 쓰러 왔다가 숫자 보고 그냥 간다'),
  },
  {
    id: 'sp-heated-12',
    on: 'heated',
    fits: (c) => c.result === 'W',
    boardTag: '경기후기',
    title: (c) => `${c.opp}전 이긴 날 입은 유니폼은 바로 안 빤다`,
    body: (c) =>
      `${tight(c.score)} 냄새가 남아 있으니까 하루는 거실에 걸어 둔다. 아내는 그냥 땀 냄새라고 함. 오늘 같은 날에만 하는 거니까 봐줘라.`,
    comments: () => talk('하루면 양반이지. 나는 일주일 내내 걸어 둠', 'ㄴ 거실 창문은 열고 사냐', '아내분 말씀이 맞다. 그래도 걸어 둬라'),
  },

  /* ---- a long league run ended tonight ---- */
  {
    id: 'sp-runend-1',
    on: 'run_end',
    fits: (c) => c.result === 'W',
    boardTag: '경기후기',
    title: () => '리그에서 이긴 게 하도 오랜만이라 뭘 해야 하는지 까먹었다',
    body: (c) =>
      `리그 ${c.ended?.winless}경기를 못 이기다가 오늘 ${c.opp}전 ${tight(c.score)}. 소리 한 번 지르고 그다음 순서를 몰라서 그냥 앉아 있었다.`,
    comments: () => talk('족발 시키면 된다. 번호는 아직 저장돼 있지?', 'ㄴ 단골에서 빠졌더라', '두 번째 순서는 여기 들어와서 자랑하는 거다. 잘했다'),
  },
  {
    id: 'sp-runend-2',
    on: 'run_end',
    fits: (c) => c.result === 'D',
    boardTag: '실시간',
    title: (c) => `리그 ${c.ended?.losses}연패가 끝났다. 이긴 건 아니고`,
    body: (c) => `${c.opp}전 ${tight(c.score)}. 승점 1점이 이렇게 묵직한 줄 몰랐다. 지갑에 넣고 다니고 싶은데 어디서 뽑는지 아는 사람?`,
    comments: () => talk('주민센터 무인 발급기부터 가 봐라', 'ㄴ 등본밖에 없더라. 그거라도 뽑아 왔다', '비기고 이렇게 웃는 게시판은 처음 본다'),
  },
  {
    id: 'sp-runend-3',
    on: 'run_end',
    fits: (c) => c.result === 'L' && c.them < 4 && c.left >= 1,
    boardTag: '실시간',
    title: (c) => `리그 ${josa(lostRun(c), '이/가')} 끝나서 오른손으로 양치했다`,
    body: (c) => `리그에서 안 지는 동안은 왼손으로만 닦았거든. ${c.opp}전 ${tight(c.score)} 보고 오른손을 썼더니 이렇게 편한 걸 잊고 살았다. 잇몸은 진 줄 모르는 눈치임.`,
    comments: () => talk('나는 그동안 현관 전구를 못 갈았다. 오늘 드디어 환해졌음', '그럼 내일부터 다시 왼손이냐', 'ㄴ 한 경기 이기고 나서 생각해 볼란다'),
  },

  /* ---- a bold word to a reporter, and the score ---- */
  {
    id: 'sp-pressword-1',
    on: 'press_word',
    fits: (c) => c.result === 'W' && c.ko?.state !== 'out',
    boardTag: '개념글',
    title: () => '감독이 기자한테 한 말, 오늘은 소리 내서 읽었다',
    body: (c) => `"${c.pressWord}" 그리고 ${c.opp}전 ${tight(c.score)}. 경기 전에는 눈으로만 읽었거든. 이긴 날 읽으니까 목소리가 알아서 커지더라.`,
    comments: () => talk('나는 엘리베이터에서 읽었다. 다들 쳐다봄', 'ㄴ 목소리 좀 깔지 그랬냐', '기자님도 이 맛에 물어보시는 거겠지'),
  },
  {
    id: 'sp-pressword-2',
    on: 'press_word',
    fits: (c) => c.result === 'L' && c.ko?.state !== 'adv',
    boardTag: '경기후기',
    title: () => '감독이 기자한테 한 말, 다시 읽어 봤다',
    body: (c) => `"${c.pressWord}" 결과는 ${c.opp}전 ${tight(c.score)}. 캡처는 지우려다 놔뒀다. 저 말 덕분에 경기 전까지는 재밌었으니까.`,
    comments: () => talk('나는 저 말 보고 유니폼까지 다려 놨다', 'ㄴ 구김 없이 졌네', '기자님은 제목 걱정 안 해도 돼서 좋겠다'),
  },
  {
    id: 'sp-pressword-3',
    on: 'press_word',
    fits: drawStands,
    boardTag: '갈드컵',
    title: (c) => `감독 인터뷰 캡처해 놨는데 ${josa(tight(c.score), '이면/면')} 어느 폴더에 넣냐`,
    body: (c) => `"${c.pressWord}" 이기면 배경 화면, 지면 휴지통으로 정해 놨거든. ${c.opp}한테 비기는 건 생각을 안 해 놨음.`,
    comments: () => talk('"나중에 정리" 폴더. 거기 들어가면 다시는 안 나온다', 'ㄴ 거기 벌써 사진이 삼천 장이다', '배경 화면으로 하고 앱으로 반만 가려라'),
  },
];
