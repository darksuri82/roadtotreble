import {
  ArrowRight,
  ChevronRight,
  Flame,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getBoardTarget, resolveTierProfile } from '../../engine/clubTierEngine';
import { chronicleRecord, type SeasonBridgeStory } from '../../engine/dynastyChronicleEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type {
  DynastySeasonNumber,
  TrophyCabinetItem,
} from '../../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import type { Player } from '../../types/player';
import { useGame } from '../../store/GameContext';
import { PixelTrophySvg } from '../common/PixelTrophySvg';
import {
  SeasonBridgePixelSceneSvg,
  type SeasonBridgeSceneMood,
} from './SeasonBridgePixelSceneSvg';
import { josa, josaOf } from '../../utils/josa';
import { formatManagerTitle } from '../../utils/managerTitle';
import { keepScoreTogether } from '../../utils/numberFormat';

export interface SeasonBridgeAwakenedHighlight {
  playerId: string;
  playerName: string;
  position: string;
  originalOvr: number;
  afterOvr: number;
  ovrGain: number;
}

export interface SeasonBridgeStoryModalProps {
  open: boolean;
  onClose: () => void;
  onProceedToOffseason: () => void;
  seasonNumber: 1 | 2;
  userClub: UserClubProfile;
  managerName: string;
  managerAvatar: ManagerAvatarConfig;
  leagueKoreanName: string;
  finalLeagueRank: number;
  leaguePoints: number;
  leagueRecord: string;
  leagueLosses: number;
  cupResultLabel: string;
  cupWon: boolean;
  uclResultLabel: string;
  uclWon: boolean;
  uclRunnerUp?: boolean;
  isTreble: boolean;
  seasonScore: number;
  seasonGrade: string;
  priorLeagueTitles: number;
  priorUclTitles: number;
  seasonTrophies: TrophyCabinetItem[];
  thisSeasonAwakened: SeasonBridgeAwakenedHighlight[];
  topAceSummary: {
    name: string;
    position: string;
    appearances?: number;
    goals: number;
    assists: number;
    avgRating: number;
    cleanSheets: number;
  } | null;
  highlightBadges: string[];
  retiringCandidate?: Player | null;
  /** v13.1.0: the rival of the season and the key player who left */
  story?: SeasonBridgeStory;
}

type BridgePick = <T>(arr: readonly T[], salt: string) => T;

/** '리버풀이었습니다' · '첼시였습니다' */
const wasPolite = (word: string): string => `${word}${josaOf(word, '이라/라') === '이라' ? '이었' : '였'}습니다`;

/** One sentence about the rival */
function bridgeRivalLine(rival: NonNullable<SeasonBridgeStory['rival']>, club: string, seasonNumber: number, pick: BridgePick): string {
  const [w, d, l] = rival.now;
  const record = chronicleRecord({ w, d, l });
  const p = w + d + l;
  if (p === 0) return '';
  const times = p === 1 ? '한 번' : `${p}번`;
  const name = rival.stage === 3 ? `숙적 ${rival.name}` : rival.stage === 2 ? `라이벌 ${rival.name}` : rival.name;
  if (rival.tie) {
    const { stage, through, final, pens } = rival.tie;
    const at = pens ? `${stage} 승부차기` : stage;
    // one meeting is the tie that was just told
    const total = p > 1 ? `시즌 맞대결은 ${record}입니다.` : '';
    const lines = final
      ? through
        ? [
            `${stage} 상대는 ${name}. ${pens ? '승부차기까지 가서' : '그 경기를 이기고'} 우승컵을 들었습니다. ${total}`,
            `${at}에서 ${josa(name, '을/를')} 꺾었습니다. ${p > 1 ? `이번 시즌 ${times} 만나 ${record}입니다.` : '우승컵이 걸린 경기였습니다.'}`,
          ]
        : [
            `${at}에서는 ${josa(name, '이/가')} 우승컵을 가져갔습니다. ${total}`,
            p > 1
              ? `${josa(name, '와/과')} ${times} 만나 ${record}. 가장 아픈 경기는 ${wasPolite(stage)}.`
              : `${stage}에서 ${josa(name, '을/를')} 만나 ${pens ? '승부차기로 ' : ''}졌습니다. 우승컵은 상대가 들었습니다.`,
          ]
      : through
        ? [
            `${at}에서는 ${josa(name, '을/를')} 넘었습니다. ${total}`,
            `${josa(name, '와/과')} 만난 ${stage}, ${pens ? '승부차기 끝에 ' : ''}올라간 쪽은 ${wasPolite(club)}. ${total}`,
          ]
        : [
            `${at}에서는 ${josa(name, '이/가')} 앞을 막았습니다. ${total}`,
            `${stage}에서 만난 ${josa(name, '을/를')} ${pens ? '승부차기에서 ' : ''}넘지 못했습니다. ${p > 1 ? `이번 시즌 ${times} 만나 ${record}입니다.` : ''}`,
          ];
    return pick(lines, 'rv-t').trim();
  }
  if (p === 1) {
    return `이번 시즌 ${josa(name, '와/과')} 한 번 만나 ${w > 0 ? '이겼습니다' : l > 0 ? '졌습니다' : '비겼습니다'}.`;
  }
  if (w === 0 && l > 0) {
    return pick(
      [
        `${josa(name, '은/는')} 끝내 넘지 못했습니다. 이번 시즌 ${p}전 ${record}입니다.`,
        `${josa(name, '을/를')} 한 번도 이기지 못했습니다. 시즌 ${seasonNumber} 맞대결은 ${p}전 ${record}입니다.`,
        `${name}전 승리는 없었습니다. 시즌 ${seasonNumber} 맞대결은 ${p}전 ${record}입니다.`,
      ],
      'rv-0',
    );
  }
  if (l === 0 && w > 0) {
    return pick(
      [
        `${name}에는 지지 않았습니다. 시즌 ${seasonNumber} 맞대결은 ${p}전 ${record}입니다.`,
        `이번 시즌 ${name}전 성적은 ${p}전 ${record}. ${josa(club, '이/가')} 앞섰습니다.`,
      ],
      'rv-1',
    );
  }
  return pick(
    [
      `이번 시즌 ${josa(josa(name, '와/과'), '은/는')} ${times} 만나 ${wasPolite(record)}.`,
      `${name}전 성적은 ${record}. ${w === l ? '승부를 가리지 못했습니다.' : w > l ? `이번 시즌은 ${josa(club, '이/가')} 앞섰습니다.` : '이번 시즌은 밀렸습니다.'}`,
    ],
    'rv-2',
  );
}

/** One or two sentences about the man who left. An empty seat is told only when nobody of his position came in since. */
function bridgeLeaverLine(leaver: NonNullable<SeasonBridgeStory['leaver']>, pick: BridgePick): string {
  const { name, club, apps, made, blanks, summer, replaced } = leaver;
  const to = club ? `${josa(club, '으로/로')} ` : '';
  const left = made
    ? `남긴 기록은 ${apps}경기 ${made}입니다.`
    : blanks
      ? `뛴 ${apps}경기 가운데 ${blanks}경기가 무실점이었습니다.`
      : `뛴 경기는 ${apps}경기입니다.`;
  const until = made
    ? `${apps}경기에 나와 ${josa(made, '을/를')} 남겼습니다.`
    : blanks
      ? `${apps}경기를 뛰었고 그중 ${blanks}경기가 무실점이었습니다.`
      : `${apps}경기를 뛰었습니다.`;
  const lines = summer
    ? [
        `개막 전에 ${to}떠난 ${name} 없이 치른 첫 시즌이었습니다. 그가 여기서 ${left}`,
        `개막 전에는 ${josa(name, '이/가')} ${to}떠났습니다. 여기서 ${left}`,
      ]
    : [
        `${josa(name, '은/는')} 시즌 도중에 ${to}떠났습니다. 여기서 ${left}`,
        `시즌 도중에 ${josa(name, '을/를')} ${to ? `${to}보냈습니다` : '내보냈습니다'}. 그 전까지 ${left}`,
        ...(replaced ? [] : [`라커룸에는 ${name}의 자리가 비어 있습니다. 시즌 도중에 ${to}떠날 때까지 ${until}`]),
      ];
  return pick(lines, 'lv');
}

/** What is certain about the next season: the league meets the same clubs twice, and a place in the squad may be empty */
function bridgeStoryHooks(story: SeasonBridgeStory | undefined, nextSeason: number): string[] {
  const { rival } = story ?? {};
  // who left before the opener, or was replaced, leaves nothing to fill in the summer
  const leaver = story?.leaver && !story.leaver.summer && !story.leaver.replaced ? story.leaver : undefined;
  const again = rival?.again ? rival : undefined;
  const behind = again ? again.now[2] > again.now[0] : false;
  if (again && leaver) {
    return [
      `${leaver.name}의 자리를 채우면 곧 시즌 ${nextSeason}입니다. ${josa(josa(again.name, '와/과'), '은/는')} 리그에서 다시 두 번 만납니다.`,
      `시즌 ${nextSeason} 일정표에도 ${again.name}전이 두 번 들어갑니다. ${leaver.name}의 자리는 여름에 새로 채웁니다.`,
      `${josa(again.name, '와/과')} 다시 만날 때는 ${leaver.name} 없이 나섭니다. 그 자리부터 정하고 시즌 ${josa(nextSeason, '으로/로')} 갑니다.`,
      `여름에 할 일은 두 가지입니다. ${leaver.name}의 자리를 채우고, ${again.name}전을 준비합니다.`,
    ];
  }
  if (again) {
    return [
      behind
        ? `시즌 ${nextSeason}에도 ${josa(again.name, '와/과')} 두 번 붙습니다. 갚을 기회도 두 번입니다.`
        : `시즌 ${nextSeason}에도 ${josa(again.name, '와/과')} 리그에서 두 번 만납니다. 그 전에 여름 이적시장이 열립니다.`,
      `정산과 재계약을 마치면 시즌 ${nextSeason}입니다. ${again.name}전 날짜는 일정표에서 금방 눈에 띌 겁니다.`,
      `여름 이적시장이 먼저입니다. 그다음은 시즌 ${nextSeason}, ${josa(again.name, '와/과')} 다시 만납니다.`,
    ];
  }
  if (leaver) {
    return [
      `여름의 첫 숙제는 ${leaver.name}의 빈자리입니다. 거기서부터 시즌 ${josa(nextSeason, '을/를')} 짭니다.`,
      `${leaver.name} 없이 시즌 ${josa(nextSeason, '을/를')} 준비합니다. 정산을 마치면 이적시장이 열립니다.`,
    ];
  }
  return [];
}

/** One place in every list for the whole career, moved on by a step each season: two bridges in a row never read alike */
const bridgePickOf =
  ({ runSeed = '', clubName, managerName, seasonNumber }: { runSeed?: string; clubName: string; managerName: string; seasonNumber: number }): BridgePick =>
  (arr, salt) =>
    arr[(bridgeHash(`${runSeed}|${clubName}|${managerName}|${salt}`) + seasonNumber) % arr.length];

export function resolveSeasonBridgeNarrative(
  params: Omit<Parameters<typeof resolveBridgeMood>[0], 'brief'> & { story?: SeasonBridgeStory },
): ReturnType<typeof resolveBridgeMood> {
  const { story, ...facts } = params;
  const pick = bridgePickOf(facts);
  const lines = [
    ...(story?.rival ? [bridgeRivalLine(story.rival, facts.clubName, facts.seasonNumber, pick)] : []),
    ...(story?.leaver ? [bridgeLeaverLine(story.leaver, pick)] : []),
  ];
  const base = resolveBridgeMood({ ...facts, brief: lines.length > 1 });
  const hooks = bridgeStoryHooks(story, facts.seasonNumber + 1);
  return {
    ...base,
    narration: [base.narration, ...lines].join(' '),
    nextChapterHook: hooks.length > 0 ? pick(hooks, 'st-h') : base.nextChapterHook,
  };
}

function bridgeHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function resolveBridgeMood(params: {
  seasonNumber: 1 | 2;
  clubName: string;
  managerName: string;
  leagueKoreanName: string;
  finalLeagueRank: number;
  leagueLosses: number;
  cupWon: boolean;
  uclWon: boolean;
  uclRunnerUp?: boolean;
  isTreble: boolean;
  priorLeagueTitles: number;
  priorUclTitles: number;
  /** v12.91 what the board asked for (getBoardTarget). Null for saves without a club tier. */
  boardTargetRank?: number | null;
  leaguePoints?: number;
  leagueRecord?: string;
  ace?: SeasonBridgeStoryModalProps['topAceSummary'];
  /** two stories of their own follow: the page has room for what happened, not for the mood around it */
  brief?: boolean;
  /** tells careers of the same club and manager name apart */
  runSeed?: string;
}): {
  mood: SeasonBridgeSceneMood;
  /** The near-miss picture holds its head in its hands. False when the season met its goal. */
  heartbreak: boolean;
  kicker: string;
  title: string;
  narration: string;
  nextChapterHook: string;
} {
  const {
    seasonNumber,
    clubName,
    managerName,
    leagueKoreanName,
    finalLeagueRank,
    leagueLosses,
    cupWon,
    uclWon,
    uclRunnerUp,
    isTreble,
    priorLeagueTitles,
    priorUclTitles,
    boardTargetRank = null,
    leaguePoints,
    leagueRecord,
    ace,
    brief = false,
  } = params;

  const pickBridge = bridgePickOf(params);

  const manager = formatManagerTitle(managerName);
  const nextSeason = seasonNumber + 1;
  const say = (...parts: string[]) => parts.filter(Boolean).join(' ');
  const mood = (text: string) => (brief ? '' : text);

  // Facts of this season: a line is only used when its number is really there.
  const recordLine =
    typeof leaguePoints === 'number' && leagueRecord
      ? `리그 성적은 승점 ${leaguePoints}점, ${leagueRecord}입니다.`
      : '';
  const aceLine = (() => {
    if (!ace) return '';
    if (ace.position === 'GK' || ace.position === 'DF') {
      return ace.cleanSheets > 0
        ? `${josa(ace.name, '은/는')} 공식전 ${ace.cleanSheets}경기를 무실점으로 막았습니다.`
        : '';
    }
    const output = [
      ace.goals > 0 ? `${ace.goals}골` : '',
      ace.assists > 0 ? `${ace.assists}도움` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return output ? `${josa(ace.name, '은/는')} 공식전에서 ${josa(output, '을/를')} 남겼습니다.` : '';
  })();

  const leagueBackToBack = priorLeagueTitles >= 1 && finalLeagueRank === 1;
  const uclBackToBack = priorUclTitles >= 1 && uclWon;
  const isBackToBackIntoS3 = seasonNumber === 2 && (leagueBackToBack || uclBackToBack);

  if (isBackToBackIntoS3) {
    const defended =
      leagueBackToBack && uclBackToBack
        ? `${josa(leagueKoreanName, '와/과')} 챔피언스리그`
        : leagueBackToBack
          ? leagueKoreanName
          : '챔피언스리그';
    return {
      mood: 'threepeat_tunnel',
      heartbreak: false,
      kicker: '시즌 3 · 3년 연속 우승 도전',
      title: pickBridge(
        [
          '두 번 우승했다. 이제 한 번 남았다',
          '마지막 시즌, 3년 연속 우승이 걸렸다',
          '한 시즌만 더 이기면 3년 연속 우승',
          '2년 연속 챔피언, 마지막 여름을 맞다',
        ],
        'tp-t',
      ),
      narration: pickBridge(
        [
          say(
            `지난 시즌 우승 사진 옆에 올해 사진이 나란히 걸렸습니다. ${josa(clubName, '은/는')} ${defended} 2년 연속 우승 팀입니다.`,
            recordLine,
            mood('벽에는 사진 한 장이 더 들어갈 자리가 남아 있습니다.'),
          ),
          say(
            `우승이 정해진 밤, ${josa(manager, '은/는')} 라커룸을 맨 나중에 나왔습니다. ${defended} 2년 연속 우승입니다.`,
            aceLine,
            mood('한 번 더 들면 이 팀은 3년 내내 챔피언이었던 팀으로 남습니다.'),
          ),
          say(
            `그라운드로 나가는 터널 벽에 우승 기록이 한 줄 더 새겨졌습니다. ${defended} 2년 연속 우승.`,
            mood(`${clubName} 선수들은 휴가를 떠나면서도 시즌 3 이야기를 했습니다.`),
          ),
        ],
        'tp-n',
      ),
      nextChapterHook: pickBridge(
        [
          '마지막 오프시즌입니다. 정산과 재계약을 마치고 시즌 3을 엽니다.',
          '한 살씩 더 먹은 주전들부터 살피고 시즌 3 명단을 짭니다.',
          '마지막 여름 이적시장을 거쳐 시즌 3 개막을 맞습니다.',
        ],
        'tp-h',
      ),
    };
  }

  if (isTreble || uclWon) {
    const leagueTail = isTreble
      ? '리그와 국내 컵, 챔피언스리그를 한 시즌에 다 들었습니다.'
      : finalLeagueRank === 1
        ? `${leagueKoreanName} 우승까지 함께 든 시즌입니다.`
        : cupWon
          ? `리그는 ${finalLeagueRank}위였지만 컵까지 두 개를 들었습니다.`
          : `리그는 ${finalLeagueRank}위였지만 유럽에서는 아무도 이 팀을 넘지 못했습니다.`;
    return {
      mood: 'treble_ucl',
      heartbreak: false,
      kicker: isTreble ? '트레블 · 유럽 챔피언' : '챔피언스리그 우승',
      title: isTreble
        ? pickBridge(
            [
              '트레블 팀이 됐다. 다음 시즌엔 모두가 우리를 노린다',
              '트로피 세 개를 들고 맞는 여름',
              '다 이긴 시즌, 그다음이 더 어렵다',
            ],
            'tr-t',
          )
        : pickBridge(
            [
              '빅이어를 든 밤, 이제 지키는 쪽이 됐다',
              '유럽 챔피언으로 맞는 여름',
              '빅이어가 구단 진열장에 들어왔다',
            ],
            'ucl-t',
          ),
      narration: pickBridge(
        [
          say(
            `폭죽이 다 터진 뒤에도 ${clubName} 팬들은 밤새 거리에 남았습니다.`,
            leagueTail,
            mood(`다음 시즌 상대 팀들은 ${manager}의 경기를 몇 번씩 돌려 보고 나올 겁니다.`),
          ),
          say(
            '퍼레이드 버스가 지나간 길에 색종이가 아직 남아 있습니다.',
            leagueTail,
            aceLine,
            mood(`그래도 새 시즌 순위표에서는 ${clubName}도 승점 0점에서 시작합니다.`),
          ),
          say(
            `${josa(manager, '은/는')} 빅이어를 사무실에 하룻밤만 두었습니다.`,
            leagueTail,
            mood(`다음 날 아침, 트로피가 있던 자리에는 시즌 ${nextSeason} 선수 명단이 놓였습니다.`),
          ),
        ],
        'tr-n',
      ),
      nextChapterHook: pickBridge(
        [
          `유럽 챔피언 자리를 지켜야 하는 시즌 ${nextSeason}입니다. 정산부터 합니다.`,
          `우승한 선수들을 얼마나 붙잡느냐가 시즌 ${nextSeason}의 첫 숙제입니다.`,
          `상금으로 빈자리를 채우고 시즌 ${nextSeason}에 다시 빅이어를 노립니다.`,
        ],
        'tr-h',
      ),
    };
  }

  if (finalLeagueRank === 1) {
    const isUnbeaten = leagueLosses === 0;
    const unbeatenLine = isUnbeaten ? '리그에서는 한 번도 지지 않았습니다.' : '';
    const doubleLine = cupWon ? '국내 컵까지 가져와 트로피는 두 개입니다.' : '';
    return {
      mood: 'league_double',
      heartbreak: false,
      kicker: isUnbeaten
        ? cupWon
          ? '무패 우승 · 리그와 컵 더블'
          : `${leagueKoreanName} 무패 우승`
        : cupWon
          ? '리그와 컵 더블'
          : `${leagueKoreanName} 우승`,
      title: pickBridge(
        [
          '리그는 가져왔다. 다음은 유럽이다',
          `${leagueKoreanName} 챔피언이 맞는 여름`,
          '한 번 더 이겨야 왕조라고 부른다',
          '우승 트로피 옆에 다음 시즌 일정표가 놓였다',
        ],
        'lg-t',
      ),
      narration: pickBridge(
        [
          say(
            `시상식이 끝났는데도 홈 관중은 쉽게 자리를 뜨지 않았습니다. ${josa(clubName, '이/가')} ${leagueKoreanName} 챔피언입니다.`,
            recordLine,
            unbeatenLine || doubleLine,
          ),
          say(
            `긴 시즌이 끝나고 ${leagueKoreanName} 우승컵이 ${clubName} 진열장에 들어왔습니다.`,
            doubleLine || unbeatenLine,
            aceLine,
            mood(`시즌 ${nextSeason}에는 모두가 이 팀부터 분석하고 나옵니다.`),
          ),
          say(
            `${manager}의 책상에 우승 메달과 선수 명단이 나란히 놓였습니다.`,
            unbeatenLine || doubleLine,
            mood('우승한 팀도 여름이 지나면 같은 열한 명으로 남기 어렵습니다. 누구를 지킬지부터 정해야 합니다.'),
          ),
        ],
        'lg-n',
      ),
      nextChapterHook: pickBridge(
        [
          `우승 상금을 정산하고 시즌 ${nextSeason} 타이틀 방어를 준비합니다.`,
          `재계약과 여름 영입을 마치면 시즌 ${nextSeason}입니다.`,
          `주전을 지키고 약한 자리를 메워 시즌 ${nextSeason}에 2년 연속 우승을 노립니다.`,
        ],
        'lg-h',
      ),
    };
  }

  // v12.91 the board's own target decides (the old flat "top 4" only when the save has no tier)
  const goalRank = boardTargetRank ?? 4;
  const metGoal = finalLeagueRank <= goalRank;
  const boardWish =
    boardTargetRank === null
      ? ''
      : boardTargetRank === 1
        ? '이사회는 우승을 바랐습니다.'
        : `이사회가 바란 건 ${boardTargetRank}위 이내였습니다.`;

  if (metGoal || finalLeagueRank === 2 || uclRunnerUp || cupWon) {
    const isRunnerUp = !cupWon && (Boolean(uclRunnerUp) || finalLeagueRank === 2);
    const uclFinalLine = uclRunnerUp
      ? '챔피언스리그에서는 결승까지 갔지만 마지막 한 경기를 잡지 못했습니다.'
      : '';
    const seasonFact = cupWon
      ? say(
          `국내 컵은 ${clubName}의 것이 됐고 리그는 ${finalLeagueRank}위로 끝났습니다.`,
          uclFinalLine,
        )
      : uclRunnerUp
        ? say(uclFinalLine, `리그는 ${finalLeagueRank}위였습니다.`)
        : finalLeagueRank === 2
          ? recordLine
            ? `승점 ${leaguePoints}점, ${leagueRecord}. 그래도 위에 한 팀이 더 있었습니다.`
            : '리그는 2위로 끝났습니다.'
          : say(`${josa(clubName, '은/는')} 리그를 ${finalLeagueRank}위로 마쳤습니다.`, boardWish);
    return {
      mood: 'near_miss',
      heartbreak: isRunnerUp,
      kicker: cupWon
        ? `컵 우승 · 리그 ${finalLeagueRank}위`
        : uclRunnerUp
          ? '챔피언스리그 준우승'
          : finalLeagueRank === 2
            ? '리그 준우승'
            : boardTargetRank !== null
              ? `리그 ${finalLeagueRank}위 · 이사회 목표 달성`
              : `리그 ${finalLeagueRank}위`,
      title: isRunnerUp
        ? pickBridge(
            [
              '한 걸음 모자랐다. 여름에 그 한 걸음을 채운다',
              '눈앞에서 놓친 우승컵',
              '준우승으로 끝난 시즌, 모자란 한 자리를 찾는 여름',
            ],
            'nm2-t',
          )
        : cupWon
          ? pickBridge(
              [
                '컵을 들고 끝낸 시즌',
                '트로피 하나를 들고 맞는 여름',
                '컵은 가져왔다. 다음은 리그다',
              ],
              'nm4-t',
            )
          : pickBridge(
              [
                '할 일은 했다. 여름에는 욕심을 내 볼 차례다',
                '이만하면 잘 싸웠다. 이제 더 위를 본다',
                '잘 싸운 시즌, 한 자리만 더 채우면 된다',
              ],
              'nm4-t',
            ),
      narration: pickBridge(
        [
          say(
            '해 질 녘 훈련장에 공 몇 개가 그대로 놓여 있습니다.',
            seasonFact,
            mood(`${josa(manager, '은/는')} 빈 잔디를 한참 바라봤습니다.`),
          ),
          say(
            seasonFact,
            aceLine,
            mood('어디가 모자랐는지는 한 시즌을 뛴 선수들이 제일 잘 압니다.'),
          ),
          say(
            seasonFact,
            mood(`마지막 훈련이 끝난 뒤 ${josa(manager, '은/는')} 수첩에 이름 몇 개를 적었습니다.`),
            mood('지켜야 할 선수와 새로 채워야 할 자리입니다.'),
          ),
        ],
        'nm-n',
      ),
      nextChapterHook: pickBridge(
        [
          `유스와 이적시장에서 모자란 자리를 채우고 ${josa(`시즌 ${nextSeason}`, '으로/로')} 갑니다.`,
          `누구를 지키고 누구를 데려올지 정하면 시즌 ${nextSeason}입니다.`,
          `정산부터 하고, 남은 돈으로 시즌 ${nextSeason} 스쿼드를 짭니다.`,
        ],
        'nm-h',
      ),
    };
  }

  // the board wanted more, but a place in the first four is no season to tear up
  const isNearTop = finalLeagueRank <= 4;
  const missedLine = say(
    `${josa(clubName, '은/는')} 리그를 ${finalLeagueRank}위로 끝냈습니다.`,
    boardWish,
  );
  return {
    mood: 'rebuild',
    heartbreak: false,
    kicker:
      boardTargetRank !== null
        ? `리그 ${finalLeagueRank}위 · 이사회 목표 미달`
        : `리그 ${finalLeagueRank}위 · 다시 짜는 여름`,
    title: pickBridge(
      isNearTop
        ? [
            '목표에는 모자랐다. 여름에 그 차이를 메운다',
            `${finalLeagueRank}위로는 부족하다. 다음은 그 위다`,
            `${finalLeagueRank}위도 나쁘지 않다. 목표가 더 높았을 뿐이다`,
          ]
        : [
            '이대로는 안 된다. 여름에 팀을 다시 짠다',
            '기대에 못 미친 시즌, 바꿀 것이 많다',
            '다음 시즌엔 다른 팀이 되어 돌아온다',
          ],
      'rb-t',
    ),
    narration: pickBridge(
      [
        say(
          '빗줄기가 전술실 창을 때립니다.',
          missedLine,
          mood(`${josa(manager, '은/는')} 진 경기 영상을 처음부터 다시 틀었습니다.`),
        ),
        say(
          missedLine,
          recordLine,
          mood(`${isNearTop ? '' : '핑계를 대자면 많지만 순위표는 하나입니다. '}여름에 바꿀 수 있는 건 사람과 전술입니다.`),
        ),
        say(
          '밤이 늦었는데 전술실 불이 아직 켜져 있습니다.',
          missedLine,
          mood(isNearTop ? '칠판에는 여름에 채울 자리 몇 군데가 적혀 있습니다.' : '칠판에는 남길 선수보다 바꿀 자리가 더 많이 적혔습니다.'),
        ),
      ],
      'rb-n',
    ),
    nextChapterHook: pickBridge(
      [
        isNearTop ? `정산부터 하고 모자란 자리를 채워 시즌 ${nextSeason}에 나섭니다.` : `정산부터 하고 시즌 ${nextSeason} 팀을 새로 짭니다.`,
        `새 얼굴과 새 전술로 시즌 ${nextSeason} 개막을 맞습니다.`,
        `여름 이적시장에서 명단을 바꾸고 시즌 ${nextSeason}에 다시 도전합니다.`,
      ],
      'rb-h',
    ),
  };
}

export function SeasonBridgeStoryModal({
  open,
  onClose,
  onProceedToOffseason,
  seasonNumber,
  userClub,
  managerName,
  managerAvatar,
  leagueKoreanName,
  finalLeagueRank,
  leaguePoints,
  leagueRecord,
  leagueLosses,
  cupResultLabel,
  cupWon,
  uclResultLabel,
  uclWon,
  uclRunnerUp = false,
  isTreble,
  seasonScore,
  seasonGrade,
  priorLeagueTitles,
  priorUclTitles,
  seasonTrophies,
  thisSeasonAwakened,
  topAceSummary,
  highlightBadges,
  story,
}: SeasonBridgeStoryModalProps) {
  useBodyScrollLock(open);
  const { state } = useGame();
  const [step, setStep] = useState<1 | 2>(1);
  const [revealedCount, setRevealedCount] = useState<number>(0);

  // v12.91 the same target the board judged the season by (null for saves without a club tier)
  const tierProfile = resolveTierProfile(state.clubTier);
  const boardTargetRank =
    tierProfile && state.season
      ? getBoardTarget(tierProfile.id, state.season.leagueId).rank
      : null;

  const narrative = useMemo(
    () =>
      resolveSeasonBridgeNarrative({
        seasonNumber,
        clubName: userClub.name,
        managerName,
        leagueKoreanName,
        finalLeagueRank,
        leagueLosses,
        cupWon,
        uclWon,
        uclRunnerUp,
        isTreble,
        priorLeagueTitles,
        priorUclTitles,
        boardTargetRank,
        leaguePoints,
        leagueRecord,
        ace: topAceSummary,
        story,
        runSeed: state.dynasty?.dynastyRunId,
      }),
    [
      seasonNumber,
      userClub.name,
      managerName,
      leagueKoreanName,
      finalLeagueRank,
      leagueLosses,
      cupWon,
      uclWon,
      uclRunnerUp,
      isTreble,
      priorLeagueTitles,
      priorUclTitles,
      boardTargetRank,
      leaguePoints,
      leagueRecord,
      topAceSummary,
      story,
      state.dynasty?.dynastyRunId,
    ],
  );

  // Reset to step 1 when opened
  useEffect(() => {
    if (!open) return;
    const resetTimer = window.setTimeout(() => {
      setStep(1);
      setRevealedCount(0);
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [open]);

  // Crisp, snappy stagger reveal on Step 2 (tap anywhere to reveal all instantly)
  useEffect(() => {
    if (!open || step !== 2) return;
    const t1 = window.setTimeout(() => setRevealedCount(1), 60);
    const t2 = window.setTimeout(() => setRevealedCount(2), 180);
    const t3 = window.setTimeout(() => setRevealedCount(3), 300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open, step]);

  useModalEscape(onClose, open);

  if (!open) return null;

  const nextSeasonNum = (seasonNumber + 1) as DynastySeasonNumber;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`시즌 ${seasonNumber} 마무리`}
        className="modal-panel modal-panel--ceremony modal-panel--gold relative flex w-full max-w-2xl max-h-[95dvh] flex-col overflow-hidden border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header on Step 2; Floating Close Button on Step 1 */}
        {step === 1 ? (
          <button
            type="button"
            onClick={onClose}
            className="modal-close absolute top-1 right-2 z-10"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <div className="modal-header shrink-0">
            <div className="min-w-0">
              <h2 className="modal-title modal-title--gold">
                시즌 {seasonNumber} 결산
              </h2>
              <div className="mt-0.5 truncate pl-2.5 text-[10.5px] font-semibold text-slate-400">
                {userClub.name}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="modal-close shrink-0"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Single Unified Scrollable Content */}
        <div
          className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y break-keep"
          onClick={() => {
            if (step === 2 && revealedCount < 3) setRevealedCount(3);
          }}
        >
          {step === 1 && (
            <SeasonBridgePixelSceneSvg
              mood={narrative.mood}
              userClub={userClub}
              managerAvatar={managerAvatar}
              managerName={managerName}
              seasonNumber={seasonNumber}
              heartbreak={narrative.heartbreak}
            />
          )}
          <div className={`stagger-in p-4 ${step === 1 ? 'space-y-3' : 'space-y-4 sm:p-5'}`}>
          {step === 1 ? (
            <>
              <div className="space-y-2">
                <div className="text-[11px] font-bold break-keep text-amber-300/85 tabular-nums">
                  {narrative.kicker}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-white leading-snug break-keep">
                  {narrative.title}
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  {keepScoreTogether(narrative.narration)}
                </p>
              </div>

              {/* Clean 3-Metric Season Ribbon */}
              <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-md border border-line bg-canvas text-center tabular-nums">
                <div className="min-w-0 px-2 py-2.5">
                  <div className="break-keep text-[10px] font-bold text-slate-500">
                    {leagueKoreanName}
                  </div>
                  <div className="mt-0.5 font-display text-lg sm:text-xl font-black text-white leading-none">
                    {finalLeagueRank}위
                  </div>
                  <div className="mt-1 text-[10px] text-slate-400 tabular-nums break-keep">
                    승점 {leaguePoints}
                    {leagueRecord && (
                      <span className="block sm:inline">
                        <span className="hidden sm:inline"> · </span>
                        {leagueRecord}
                      </span>
                    )}
                  </div>
                </div>
                <div className="min-w-0 px-2 py-2.5">
                  <div className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                    컵 · UCL
                  </div>
                  <div className="mt-0.5 break-keep text-xs sm:text-sm font-black text-amber-200 leading-tight">
                    컵 {cupResultLabel}
                  </div>
                  <div className="mt-1 break-keep text-[10.5px] font-bold text-sky-300">
                    UCL {uclResultLabel}
                  </div>
                </div>
                <div className="min-w-0 bg-amber-500/8 px-2 py-2.5">
                  <div className="text-[10px] font-bold text-amber-300/90 whitespace-nowrap">
                    시즌 평가
                  </div>
                  <div className="mt-0.5 font-display text-lg sm:text-xl font-black text-amber-300 leading-none">
                    {seasonGrade}
                  </div>
                  <div className="mt-1 text-[10px] text-amber-200/80 whitespace-nowrap">
                    {seasonScore.toLocaleString()}점
                  </div>
                </div>
              </div>

              <div className="border-l-2 border-emerald-500/60 pl-3 py-0.5 text-xs leading-relaxed text-slate-300">
                <span className="font-extrabold text-emerald-300 mr-1.5 whitespace-nowrap">
                  다음
                </span>
                {keepScoreTogether(narrative.nextChapterHook)}
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              {/* Block 1: Trophies Added to Cabinet */}
              <div
                className={`rounded-lg border border-amber-400/35 bg-canvas p-3.5 space-y-2.5 transition-[opacity,translate] duration-300 ${
                  revealedCount >= 1
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="hud-title hud-title--gold text-xs">
                    올 시즌 트로피
                  </div>
                  <span className="text-[10.5px] font-bold text-amber-200 tabular-nums whitespace-nowrap">
                    {seasonTrophies.length}개
                  </span>
                </div>

                {seasonTrophies.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {seasonTrophies.map((t) => (
                      <div
                        key={t.id}
                        className="flex min-w-0 items-center gap-2 rounded-md bg-raised px-2.5 py-2"
                      >
                        <PixelTrophySvg variant={t.variant} size={28} />
                        <div className="min-w-0">
                          <div className="break-keep text-[11px] font-black text-white">
                            {t.competitionLabel}
                          </div>
                          <div className="break-keep text-[10px] text-amber-200/85">
                            {t.recipientName}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    올 시즌은 트로피 없이 마쳤습니다.
                  </p>
                )}
              </div>

              {/* Block 2: This Season's Awakened Players & Team Ace */}
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 transition-[opacity,translate] duration-300 ${
                  revealedCount >= 2
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2'
                }`}
              >
                <div className="rounded-lg border border-orange-500/30 bg-canvas p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-black text-white">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Flame className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                      올 시즌 각성
                    </span>
                    <span className="text-[10.5px] text-orange-200 tabular-nums whitespace-nowrap">
                      {thisSeasonAwakened.length}명
                    </span>
                  </div>
                  {thisSeasonAwakened.length > 0 ? (
                    <div className="space-y-1.5">
                      {thisSeasonAwakened.slice(0, 3).map((a) => (
                        <div
                          key={a.playerId}
                          className="flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-1.5 text-xs tabular-nums"
                        >
                          <span className="min-w-0 break-keep font-bold text-white">
                            {a.playerName}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({a.position})
                            </span>
                          </span>
                          <span className="font-black text-orange-300 shrink-0 whitespace-nowrap">
                            {a.originalOvr}→{a.afterOvr} (+{a.ovrGain})
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      각성한 선수 없음. ⚡꿈틀까지 간 선수는 여름에 OVR이 2~3 오릅니다(30세부터는 확률).
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-emerald-500/30 bg-canvas p-3 space-y-2">
                  <div className="hud-title text-xs">
                    올 시즌 에이스
                  </div>
                  {topAceSummary ? (
                    <div className="rounded-md bg-raised px-3 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 break-keep text-xs font-black text-white">
                          {topAceSummary.name}{' '}
                          <span className="text-[10px] text-slate-400">
                            ({topAceSummary.position})
                          </span>
                        </span>
                        <span className="shrink-0 font-display text-sm font-black text-emerald-300 tabular-nums whitespace-nowrap">
                          ★ {topAceSummary.avgRating.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 tabular-nums">
                        {typeof topAceSummary.appearances === 'number' && topAceSummary.appearances > 0
                          ? `${topAceSummary.appearances}경기 · `
                          : ''}
                        {topAceSummary.position === 'GK' || topAceSummary.position === 'DF'
                          ? `무실점 ${topAceSummary.cleanSheets}경기 · ${topAceSummary.goals}골 ${topAceSummary.assists}도움`
                          : `${topAceSummary.goals}골 ${topAceSummary.assists}도움`}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">
                      출전 기록 없음
                    </p>
                  )}
                </div>
              </div>

              {/* Block 3: Season Highlight Milestones */}
              {highlightBadges.length > 0 && (
                <div
                  className={`rounded-lg border border-line bg-canvas p-3 space-y-2 transition-[opacity,translate] duration-300 ${
                    revealedCount >= 3
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-2'
                  }`}
                >
                  <div className="hud-title hud-title--sky text-xs">
                    시즌 기록
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {highlightBadges.map((b) => (
                      <span
                        key={b}
                        className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-bold text-sky-100 break-keep"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Clean Footer Navigation */}
        <div className="modal-footer shrink-0 flex-wrap justify-between">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Step dots */}
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="group flex h-9 min-w-6 cursor-pointer items-center justify-center"
                aria-label="1단계"
                aria-current={step === 1 ? 'step' : undefined}
              >
                <span
                  className={`block h-2 rounded-full transition-[width,background-color] duration-200 ${
                    step === 1 ? 'w-5 bg-amber-400' : 'w-2 bg-hover group-hover:bg-slate-500'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="group flex h-9 min-w-6 cursor-pointer items-center justify-center"
                aria-label="2단계"
                aria-current={step === 2 ? 'step' : undefined}
              >
                <span
                  className={`block h-2 rounded-full transition-[width,background-color] duration-200 ${
                    step === 2 ? 'w-5 bg-amber-400' : 'w-2 bg-hover group-hover:bg-slate-500'
                  }`}
                />
              </button>
            </div>
            {/* v12.88 step 2 already ends on the offseason CTA: the skip link is for step 1 only */}
            {step === 1 && (
              <button
                type="button"
                onClick={onProceedToOffseason}
                className="inline-flex min-h-9 items-center text-[11px] font-bold text-slate-400 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                오프시즌으로 건너뛰기
              </button>
            )}
          </div>

          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="ml-auto inline-flex min-h-10 items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 sm:gap-1.5 sm:px-4 text-xs sm:text-sm font-black text-slate-950 hover:bg-amber-300 transition-colors duration-150 cursor-pointer whitespace-nowrap"
            >
              <span>시즌 {seasonNumber} 결산 보기</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              id="bridge-start-offseason-btn"
              type="button"
              data-sfx="confirm"
              onClick={onProceedToOffseason}
              className="btn-primary ml-auto min-h-10 px-4 py-2 text-xs sm:text-sm"
            >
              <span>시즌 {nextSeasonNum} 준비 시작</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
