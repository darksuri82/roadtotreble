import { getPlayerAttributes } from './attributeEngine';
import { getClubhouseEffectiveRound } from './clubhouseMapEngine';
import { getYouthScoutReport } from './youthAcademyEngine';
import type {
  ClubhouseConversationScript,
  ClubhouseNpcEntity,
  ClubhouseTimeOfDay,
  ClubhouseWeather,
} from '../types/clubhouse';
import type { GameState } from '../types/game';
import type { Player } from '../types/player';
import {
  PLAYER_ROLE_DEFINITIONS,
  ROLE_FAMILIARITY_INITIAL,
  getRoleFamiliarityKey,
} from '../types/tactics';
import { josa } from '../utils/josa';

/** How the speaker talks: an excited kid, an unhurried old hand, or a plain squad pro. */
type ClubhouseVoice = 'youth' | 'senior' | 'regular';

interface VoicedLines extends Record<ClubhouseVoice, string[]> {
  /** Said instead when the player is on the treatment table, so he never brags about today's drills */
  injured?: string[];
}
interface DialogueContextInput {
  npc: ClubhouseNpcEntity;
  state: GameState;
  weather: ClubhouseWeather;
  timeOfDay: ClubhouseTimeOfDay;
  nextOpponentName?: string | null;
  recentScriptIds?: readonly string[];
  salt?: number;
}

const NATION_CASUAL_FLAVOR: Record<string, { style: string; food: string }> = {
  BR: { style: '삼바 특유의 리듬감 있는 볼 터치', food: '슈하스코' },
  AR: { style: '끝까지 물고 늘어지는 투지', food: '아사도' },
  ES: { style: '원터치 삼각 패스 템포', food: '파에야' },
  FR: { style: '빠른 전환 스피드와 경합', food: '크루아상' },
  GB: { style: '템포 빠른 박스 투 박스 활동량', food: '피시 앤 칩스' },
  IT: { style: '빈틈없는 수비 라인과 전술 규율', food: '파스타' },
  DE: { style: '90분 내내 흔들리지 않는 압박', food: '슈니첼' },
  NL: { style: '유연한 포지션 스위칭과 공간 이해', food: '스트룹와플' },
  PT: { style: '정교한 테크닉과 침투 패스', food: '에그타르트' },
  KR: { style: '지치지 않는 활동량과 헌신적인 압박', food: '김치찌개' },
  JP: { style: '민첩한 퍼스트 터치와 오프더볼', food: '라멘' },
  HR: { style: '침착한 중원 템포 조율', food: '해산물 리조또' },
  BE: { style: '과감한 전진 패스와 폭발력', food: '벨기에 와플' },
  UY: { style: '몸을 아끼지 않는 가라 차루아 정신', food: '아사도' },
};

function getTopStatMeta(player: Player): { label: string; value: number } {
  const attrs = getPlayerAttributes(player);
  if (player.position === 'GK' && attrs.gk) {
    const list = [
      { label: '반사신경', value: attrs.gk.ref },
      { label: '다이빙', value: attrs.gk.div },
      { label: '위치선정', value: attrs.gk.pos },
      { label: '핸들링', value: attrs.gk.han },
      { label: '후방 킥', value: attrs.gk.kic },
    ].sort((a, b) => b.value - a.value);
    return list[0];
  }
  const list = [
    { label: '슈팅', value: attrs.sho },
    { label: '패스', value: attrs.pas },
    { label: '크로스', value: attrs.cro },
    { label: '드리블', value: attrs.dri },
    { label: '공중볼', value: attrs.aer },
    { label: '수비·태클', value: attrs.def },
    { label: '스피드', value: attrs.pac },
    { label: '피지컬', value: attrs.phy },
  ].sort((a, b) => b.value - a.value);
  return list[0];
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates a rich, tier-accurate, branching interactive conversation pool
 * (mixing real live stats/background with natural everyday clubhouse banter)
 * and picks a fresh non-repeating script on every click!
 */
export function buildClubhouseConversationPool(
  input: DialogueContextInput,
): ClubhouseConversationScript[] {
  const { npc, state, weather, timeOfDay, nextOpponentName } = input;
  const player = npc.player;
  const season = state.season;
  const currentRound = getClubhouseEffectiveRound(state);
  const clubName = state.userClub.name;
  const mainPos = player.mainPositions[0] ?? player.position;
  const topStat = getTopStatMeta(player);

  const squad = [...state.starters, ...state.bench].filter(
    (p): p is Player => Boolean(p),
  );
  const otherTeammates = squad.filter((p) => p.id !== player.id);
  const starTeammate =
    [...otherTeammates].sort((a, b) => b.ovr - a.ovr)[0] ?? null;
  const compatriot =
    otherTeammates.find((p) => p.nationalityCode === player.nationalityCode) ??
    null;
  const casualBuddy =
    otherTeammates[
      hashSeed(`${player.id}:buddy:${input.salt ?? 0}`) %
        Math.max(1, otherTeammates.length)
    ] ?? null;

  const aStat = season?.allPlayerStats?.[player.id];
  const cStat = season?.cupPlayerStats?.[player.id];
  const uStat = season?.uclPlayerStats?.[player.id];
  const appearances =
    (aStat?.appearances ?? 0) +
    (cStat?.appearances ?? 0) +
    (uStat?.appearances ?? 0);
  const goals =
    (aStat?.goals ?? 0) + (cStat?.goals ?? 0) + (uStat?.goals ?? 0);
  const assists =
    (aStat?.assists ?? 0) + (cStat?.assists ?? 0) + (uStat?.assists ?? 0);
  const cleanSheets =
    (aStat?.cleanSheets ?? 0) +
    (cStat?.cleanSheets ?? 0) +
    (uStat?.cleanSheets ?? 0);
  const ratingSum =
    (aStat?.ratingSum ?? 0) +
    (cStat?.ratingSum ?? 0) +
    (uStat?.ratingSum ?? 0);
  const avgRating = appearances > 0 ? ratingSum / appearances : 0;

  const cond = season?.playerConditions?.[player.id];
  const benchStreak = cond?.consecutiveBenchMatches ?? 0;
  const awakeningProgress =
    season?.awakeningProgressByPlayerId?.[player.id] ?? 0;
  const hasPremonition = Boolean(season?.awakeningPremonitions?.[player.id]);

  // Strict OVR/maturity tier so low-OVR youths NEVER brag like Ballon d'Or superstars!
  const isYouthOrDeveloping = npc.isAcademyYouth || player.ovr <= 79;
  const isWorldClass = !npc.isAcademyYouth && player.ovr >= 87;

  const isGoalkeeper = player.position === 'GK';
  const voice: ClubhouseVoice = npc.isAcademyYouth
    ? 'youth'
    : player.isLegend || (player.age ?? 0) >= 32
      ? 'senior'
      : player.age !== undefined && player.age <= 20
        ? 'youth'
        : 'regular';
  const say = (lines: VoicedLines): string[] =>
    npc.isInjured && lines.injured ? lines.injured : lines[voice];

  const scripts: ClubhouseConversationScript[] = [];

  // ── 1) INJURED PLAYER (MEDICAL BED) ──
  if (npc.isInjured) {
    const rem = Math.max(1, npc.injuryMatchesRemaining ?? 1);
    const injuryName = npc.injuryLabel ?? '부상';
    scripts.push({
      id: 'ctx_injured_rehab',
      topicTag: `재활 · ${rem}경기 남음`,
      openingLines: say({
        youth: [
          `${injuryName} 때문에 얼음찜질 중이에요. 몰래 공 만지다가 물리치료 선생님한테 혼났어요...`,
          `${rem}경기만 참으면 된대요. 벌써 세고 있어요.`,
        ],
        senior: [
          `${injuryName}입니다. 붓기는 많이 빠졌고, 물리치료사 말은 잘 듣고 있습니다.`,
          `${rem}경기면 됩니다. 서두르다 두 번 다친 선수를 많이 봐서요.`,
        ],
        regular: [
          `${injuryName} 때문에 얼음찜질 중입니다. 붓기는 꽤 빠졌어요.`,
          `물리치료 선생님이 ${rem}경기만 더 참으라고 하시네요.`,
        ],
      }),
      choices: [
        {
          id: 'careful',
          label: '조급해하지 마. 다 나을 때까지 푹 쉬어.',
          toneTag: '배려',
          replyLines: [
            '그 말씀 들으니 마음이 놓이네요. 두 번 다치지 않게 의무팀 말 잘 듣겠습니다.',
          ],
        },
        {
          id: 'plan',
          label: '복귀하면 바로 네가 필요해. 재활 힘내 줘.',
          toneTag: '신뢰',
          replyLines: [
            '기다려 주신다니 재활할 맛이 나네요. 돌아오는 첫 경기부터 뛰겠습니다!',
          ],
        },
        {
          id: 'snack',
          label: '누워만 있으면 심심하지? 전술 영상이라도 가져다줄까?',
          toneTag: '농담',
          replyLines: [
            '하하, 지난 경기 영상은 벌써 세 번 봤습니다. 다음 상대 걸로 부탁드려요.',
          ],
        },
      ],
    });
  }

  // ── 2) ACADEMY YOUTH (STRICTLY HUMBLE & HUNGRY — ZERO OVER-CONFIDENT BRAGGING!) ──
  if (npc.isAcademyYouth) {
    const report = getYouthScoutReport(player);
    scripts.push({
      id: 'ctx_youth_dream',
      topicTag: `유스 아카데미 · ${report.tierLabel}`,
      openingLines: [
        `안녕하세요, 감독님! 저 ${mainPos} 보고 있어요. 요즘은 ${topStat.label} 연습을 제일 많이 해요.`,
        '옆 구장에서 1군 형들 훈련 소리가 들리면 자꾸 고개가 돌아가요.',
      ],
      choices: [
        {
          id: 'humble_guide',
          label: '서두를 필요 없어. 기본기부터 쌓는 게 제일 빨라.',
          toneTag: '멘토링',
          replyLines: [
            '네! 공 잡는 것부터 다시 하겠습니다!',
          ],
        },
        {
          id: 'watch',
          label: '네 보고서 잘 보고 있어. 이번 주 연습 경기 유심히 볼게.',
          toneTag: '기대',
          replyLines: [
            '정말요? 어, 갑자기 긴장되는데... 그래도 기분 좋아요!',
          ],
        },
        {
          id: 'rolemodel',
          label: '1군 선배들 중에 제일 닮고 싶은 선수가 누구야?',
          toneTag: '질문',
          replyLines: [
            starTeammate
              ? `${starTeammate.name} 선배요! 공 받기 전에 벌써 주변을 다 보고 있더라고요. 따라 해 봤는데 잘 안돼요.`
              : '한 명만은 못 고르겠어요. 훈련 끝나면 형들 영상 돌려 보는 게 낙이에요!',
          ],
        },
      ],
    });

    scripts.push({
      id: 'ctx_youth_extra_drill',
      topicTag: '유스 구장 일상',
      openingLines: [
        `${topStat.label} 훈련이 모자란 것 같아서 혼자 20분 더 남아 있었어요.`,
        '언제 1군에서 불러 주실지 모르니까, 뛸 체력은 미리 만들어 두려고요.',
      ],
      choices: [
        {
          id: 'rest_balance',
          label: '열정은 좋은데 네 나이엔 쉬는 것도 훈련이야. 오늘은 여기까지.',
          toneTag: '조언',
          replyLines: [
            '넵! 스트레칭하고 밥 먹으러 가겠습니다!',
          ],
        },
        {
          id: 'praise',
          label: '그 태도면 기회는 온다. 지켜볼게.',
          toneTag: '격려',
          replyLines: [
            '와, 그 말씀 들으니까 하나도 안 피곤해요! 감사합니다!',
          ],
        },
      ],
    });
  }

  // ── 3) POTM HOT STREAK ──
  if (npc.isPotm) {
    scripts.push({
      id: 'ctx_potm_hot',
      topicTag: '이달의 선수 (POTM)',
      openingLines: [
        ...say({
          youth: ['이달의 선수 상 받았다고 집에 전화했더니 저보다 더 좋아하세요!'],
          senior: ['이달의 선수라니, 라커룸에서 한참 놀림받았습니다. 그래도 싫지는 않네요.'],
          regular: ['상 받고 라커룸에 들어갔더니 다들 박수를 치더라고요. 좀 쑥스러웠습니다.'],
        }),
        npc.isInjured
          ? '하필 이럴 때 다쳐서 아쉽네요. 얼른 나아야죠.'
          : isGoalkeeper
            ? '요즘은 공이 장갑에 와서 붙는 느낌이에요. 다음 경기가 기다려집니다.'
            : '요즘은 공이 발에 착착 붙네요. 다음 경기가 기다려집니다.',
      ],
      choices: [
        {
          id: 'back_to_back',
          label: '받을 만했어. 다음 달에도 노려보자!',
          toneTag: '동기부여',
          replyLines: [
            npc.isInjured
              ? '복귀하자마자 다시 노려 보겠습니다!'
              : '좋습니다, 감독님. 이 리듬 그대로 이어 가겠습니다!',
          ],
        },
        {
          id: 'treat',
          label: '상 받았으면 라커룸에 커피 한 번 쏴야지?',
          toneTag: '농담',
          replyLines: [
            '안 그래도 스태프분들 것까지 주문해 뒀습니다. 감독님은 아메리카노 맞으시죠?',
          ],
        },
      ],
    });
  }

  // ── 4) FOCUSED DEVELOPMENT (STRICTLY PROGRESS-AWARE — NEVER CLAIMS GROWTH AT 0R!) ──
  if (npc.isFocused && !npc.isAcademyYouth) {
    const hasTrainedEnough = appearances >= 3 || awakeningProgress >= 25;
    if (hasTrainedEnough) {
      scripts.push({
        id: 'ctx_focused_grown',
        topicTag: '집중 육성 · 성과',
        openingLines: [
          `따로 훈련을 봐 주신 뒤로 ${mainPos}에서 판단이 조금씩 빨라지는 것 같습니다.`,
          `코치님도 ${topStat.label} 쪽은 시즌 초보다 낫다고 하시네요.`,
        ],
        choices: [
          {
            id: 'keep_pushing',
            label: '눈에 보일 만큼 좋아졌어. 이대로 가자.',
            toneTag: '칭찬',
            replyLines: [
              npc.isInjured
                ? '감사합니다. 복귀하는 날에는 30분 먼저 나와 있겠습니다!'
                : '감사합니다. 내일도 30분 먼저 나와 있겠습니다!',
            ],
          },
          {
            id: 'workload',
            label: '추가 훈련하느라 다리 무겁진 않아?',
            toneTag: '케어',
            replyLines: [
              npc.isInjured
                ? '지금은 푹 쉬고 있습니다. 물리치료 선생님이 계단도 못 뛰게 하세요.'
                : '피지컬 코치님이 딱 기분 좋게 땀 날 만큼만 시켜 주세요. 걱정 마세요!',
            ],
          },
        ],
      });
    } else {
      // Early / 0R: Humble gratitude & anticipation — NEVER claims already grown!
      scripts.push({
        id: 'ctx_focused_start',
        topicTag: '집중 육성 · 시작',
        openingLines: [
          '따로 훈련까지 챙겨 주셔서 감사합니다. 아직 보여 드린 게 없어서 어깨가 무겁네요.',
          npc.isInjured
            ? `나으면 ${mainPos} 움직임이랑 ${topStat.label}부터 하나씩 잡아 보겠습니다.`
            : `일단 ${mainPos} 움직임이랑 ${topStat.label}부터 하나씩 잡아 보겠습니다.`,
        ],
        choices: [
          {
            id: 'trust_growth',
            label: '가능성을 보고 뽑은 거야. 경기에서 부딪히면서 커 보자.',
            toneTag: '신뢰',
            replyLines: [
              '그 말씀 적어 두겠습니다. 한 경기에 하나씩은 꼭 배워 올게요!',
            ],
          },
          {
            id: 'focus_point',
            label: '욕심내지 말고 무기 하나부터 네 것으로 만들어 봐.',
            toneTag: '전술 조언',
            replyLines: [
              '네, 쉬운 플레이부터 실수 없이 해 보겠습니다.',
            ],
          },
        ],
      });
    }
  }

  // ── 5) ASSIGNED TACTICAL ROLE (STRICTLY FAMILIARITY & APPEARANCE AWARE) ──
  if (npc.assignedRoleId && !npc.isAcademyYouth) {
    const roleDef = PLAYER_ROLE_DEFINITIONS[npc.assignedRoleId];
    const fam = Math.round(
      season?.roleFamiliarity?.[
        getRoleFamiliarityKey(player.id, npc.assignedRoleId)
      ] ?? ROLE_FAMILIARITY_INITIAL,
    );
    const isMastered = fam >= 92 && appearances >= 2;
    scripts.push({
      id: isMastered ? 'ctx_role_mastered' : 'ctx_role_learning',
      topicTag: `전술 역할 · ${roleDef.shortName} (${fam}%)`,
      openingLines: isMastered
        ? [
            `'${roleDef.name}' 역할이 이제 몸에 붙었어요. 안 보고도 동료들이 어디 있는지 압니다.`,
            '처음엔 헷갈렸는데, 요즘은 경기가 끝나도 머리가 안 아파요.',
          ]
        : [
            `새로 맡겨 주신 '${roleDef.name}' 역할은 아직 몸에 익히는 중입니다.`,
            '실전에서 몇 번 더 뛰면 감이 올 것 같아요. 어제는 꿈에서도 자리를 잡고 있었습니다.',
          ],
      choices: [
        {
          id: 'video',
          label: '훈련 끝나고 전술판 앞에서 동선 한 번 더 맞춰 볼까?',
          toneTag: '전술 미팅',
          replyLines: [
            '좋습니다. 공을 뺏겼을 때 어디로 돌아와야 하는지만 한 번 더 짚어 주세요.',
          ],
        },
        {
          id: 'freedom',
          label: '틀에 갇히지 마. 네 감각대로 해도 돼.',
          toneTag: '자유도',
          replyLines: [
            '그렇게 열어 주시면 훨씬 편하죠. 한번 과감하게 해 보겠습니다!',
          ],
        },
      ],
    });
  }

  // ── 6) BENCH STREAK / LOW MORALE / PREMONITION / AWAKENED ──
  if (benchStreak >= 2 && !npc.isAcademyYouth) {
    scripts.push({
      id: 'ctx_bench_hungry',
      topicTag: `최근 ${benchStreak}경기 벤치`,
      openingLines: say({
        youth: [
          `감독님, 저 ${benchStreak}경기째 벤치인데요... 혹시 제가 뭘 더 하면 될까요?`,
          '몸은 매번 제일 먼저 풀고 있어요!',
        ],
        senior: [
          `${benchStreak}경기째 벤치에서 봤습니다. 덕분에 상대 약점은 다 외웠네요.`,
          '필요하실 때 불러 주십시오. 준비는 제가 알아서 하겠습니다.',
        ],
        regular: [
          `솔직히 말씀드리면, ${benchStreak}경기째 벤치에 앉아 있으니 발이 근질근질합니다.`,
          '팀이 이기는 게 먼저인 건 압니다. 그래도 부르시면 바로 뛸 수 있어요.',
        ],
        injured: [
          `${benchStreak}경기째 그라운드를 못 밟았습니다. 다치기까지 하니 속이 타네요.`,
          '나으면 저 여기 있다고 다시 말씀드리러 갈게요.',
        ],
      }),
      choices: [
        // v12.88 a keeper is never a late joker: cup and rotation starts instead
        isGoalkeeper
          ? {
              id: 'joker',
              label: '컵 대회랑 로테이션 경기에서 골문을 맡길 거야. 감각 유지해 둬.',
              toneTag: '역할 설명',
              replyLines: [
                '알겠습니다. 장갑은 늘 챙겨 두고 있겠습니다.',
              ],
            }
          : {
              id: 'joker',
              label: '후반에 흐름을 뒤집을 카드로 널 아껴 두고 있어.',
              toneTag: '역할 설명',
              replyLines: [
                npc.isInjured
                  ? '그 말씀이면 됐습니다. 재활부터 끝내고 오겠습니다.'
                  : '그 말씀이면 됐습니다. 10분이면 충분해요.',
              ],
            },
        {
          id: 'rotation',
          label: npc.isInjured
            ? '복귀하면 선발 기회가 갈 거야. 잘 회복하고 와.'
            : '일정이 빡빡해서 곧 선발 기회가 갈 거야. 준비해 둬.',
          toneTag: '기회 약속',
          replyLines: [
            '기다리고 있겠습니다. 선발 명단에 이름이 올라가면 그날 바로 보여 드릴게요.',
          ],
        },
      ],
    });
  }

  if (npc.morale <= -1 && !npc.isAcademyYouth) {
    scripts.push({
      id: 'ctx_low_morale',
      topicTag: '컨디션 점검',
      openingLines: [
        '요즘은 제가 봐도 좀 답답합니다. 집에 가서도 놓친 장면만 떠올라요.',
        npc.isInjured
          ? '누워 있으니까 생각만 많아지네요.'
          : '훈련장에서 처음부터 다시 해 보는 중이에요.',
      ],
      choices: [
        {
          id: 'reset',
          label: npc.isInjured
            ? '누구나 그럴 때가 있어. 지금은 푹 쉬는 게 일이야.'
            : '누구나 그럴 때가 있어. 쉬운 패스부터 풀어 봐.',
          toneTag: '위로',
          replyLines: [
            npc.isInjured
              ? '그 말씀 들으니 잠은 잘 올 것 같습니다.'
              : '어깨 힘이 좀 빠지네요. 다음 경기는 기본부터 편하게 해 보겠습니다.',
          ],
        },
        {
          id: 'challenge',
          label: '여기를 넘겨야 진짜 선수지. 난 네 실력을 믿어.',
          toneTag: '신뢰',
          replyLines: [
            '...감사합니다, 감독님. 경기장에서 돌려드리겠습니다.',
          ],
        },
      ],
    });
  }

  if (hasPremonition) {
    scripts.push({
      id: 'ctx_premonition',
      topicTag: '잠재력 꿈틀',
      openingLines: [
        npc.isInjured
          ? '쉬는 동안 영상을 보는데, 이상하게 공 가는 길이 먼저 보여요.'
          : '요즘 이상하게 공이 천천히 보여요. 몸도 가볍고요.',
        '말하면 달아날까 봐 감독님한테만 말씀드리는 거예요.',
      ],
      choices: [
        {
          id: 'unleash',
          label: npc.isInjured
            ? '그 감각 놓치지 마. 복귀하면 과감하게 해 봐!'
            : '그 감각 놓치지 마. 다음 경기에서 과감하게 해 봐!',
          toneTag: '격려',
          replyLines: [
            '네! 이번에는 망설이지 않겠습니다!',
          ],
        },
        {
          id: 'calm',
          label: '좋아, 들뜨지 말고 지금 리듬만 지켜.',
          toneTag: '조율',
          replyLines: [
            '알겠습니다. 평소처럼 먹고, 평소처럼 자겠습니다.',
          ],
        },
      ],
    });
  } else if (player.awakening) {
    scripts.push({
      id: 'ctx_awakened',
      topicTag: `각성 (OVR +${player.awakening.ovrGain})`,
      openingLines: [
        '한계를 한 번 깨고 나니까 경기장이 예전보다 훨씬 넓게 보입니다.',
        '이 감각을 시즌 끝까지 가져가는 게 목표예요.',
      ],
      choices: [
        {
          id: 'leader',
          label: '네가 흘린 땀 덕분이야. 이제 동료들도 좀 챙겨 줘.',
          toneTag: '칭찬',
          replyLines: [
            '물어보면 다 알려 주고 있습니다. 귀찮을 정도로 물어봐요.',
          ],
        },
        {
          id: 'trophy',
          label: '이 기세면 트로피도 꿈은 아니야. 끝까지 같이 가자.',
          toneTag: '목표',
          replyLines: [
            '시상대에서 어디 설지는 벌써 정해 놨습니다. 끝까지 뛰겠습니다!',
          ],
        },
      ],
    });
  }

  // ── 7) REAL SEASON FORM & STATS (ONLY WHEN ACTUALLY PLAYED >= 2 MATCHES!) ──
  if (appearances >= 2 && !npc.isAcademyYouth) {
    const outputLine = [
      goals > 0 ? `${goals}골` : '',
      assists > 0 ? `${assists}도움` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const formLine = isGoalkeeper
      ? `${appearances}경기에서 무실점 ${cleanSheets}번`
      : `${appearances}경기${outputLine ? ` ${outputLine}` : ''}`;

    scripts.push({
      id: 'ctx_real_form',
      topicTag: `시즌 기록 · 평점 ${avgRating.toFixed(1)}`,
      openingLines:
        avgRating >= 7.15
          ? [
              `벌써 ${josa(formLine, '이에요/예요')}. 동료들이 많이 도와준 덕분입니다.`,
              npc.isInjured
                ? '흐름이 좋을 때 다쳐서 아쉽지만, 돌아와서 이어 가겠습니다.'
                : '체력만 잘 나누면 시즌 끝까지 이대로 갈 수 있을 것 같아요.',
            ]
          : [
              `지금까지 ${formLine}. 솔직히 이것보다는 더 할 수 있습니다.`,
              '어제도 영상을 돌려 봤는데, 놓친 장면이 세 번은 보이더라고요.',
            ],
      choices: [
        {
          id: 'stat_praise',
          label:
            avgRating >= 7.15
              ? '숫자보다 네가 뛰는 모습이 더 좋아. 잘하고 있어!'
              : '기록에 쫓기지 마. 팀 균형을 잡는 네 역할이 커.',
          toneTag: '격려',
          replyLines: [
            npc.isInjured
              ? '보이지 않는 데까지 봐 주셔서 힘이 나네요. 재활도 빨리 끝내 보겠습니다.'
              : '보이지 않는 데까지 봐 주셔서 힘이 나네요. 다음 경기도 맡겨 주세요!',
          ],
        },
        {
          id: 'stat_push',
          label: npc.isInjured
            ? '복귀전에서 기록 하나 더 쌓아 볼까?'
            : isGoalkeeper
              ? '다음 경기는 무실점으로 가 보자!'
              : '다음 경기엔 골이든 도움이든 하나 더 해 볼까?',
          toneTag: '도전',
          replyLines: [
            '콜입니다, 감독님. 약속했다고 적어 두세요.',
          ],
        },
      ],
    });
  }

  // ── 8) PERSONAL BACKGROUND: CLASSIC ERA / FORMER CLUB / COMPATRIOT / NATIONALITY ──
  if (player.isLegend && player.classicEra) {
    const isRecentEra = player.classicEra === '00s' || player.classicEra === '10s';
    const eraLabel = `${isRecentEra ? '20' : '19'}${player.classicEra.replace('s', '년대')}`;
    const eraTimeTag = player.classicSeasonTag ? `(${player.classicSeasonTag})` : '';
    scripts.push({
      id: 'bg_classic_era',
      topicTag: `${eraLabel} 이야기`,
      openingLines: [
        isRecentEra
          ? `${eraLabel}${eraTimeTag}에도 훈련은 힘들었는데, 요즘은 뛴 거리까지 다 재더군요. 숨을 데가 없습니다.`
          : `${eraLabel}${eraTimeTag}엔 잔디도 거칠고 축구화도 무거웠는데, 요즘 훈련장은 딴 세상 같습니다.`,
        '그래도 큰 경기 전 라커룸 공기는 그때나 지금이나 똑같네요.',
      ],
      choices: [
        {
          id: 'era_wisdom',
          label: '그 시절 큰 경기는 어떻게 버텼는지 젊은 선수들한테 좀 풀어 줘.',
          toneTag: '부탁',
          replyLines: [
            '한번 시작하면 길어지는데 괜찮으시겠습니까? 요즘 친구들은 또 금방 알아듣더군요.',
          ],
        },
        {
          id: 'era_modern',
          label: '요즘 축구 압박 속도는 적응할 만해?',
          toneTag: '질문',
          replyLines: [
            '빨라지긴 했지요. 그래도 사람보다 공이 빠른 건 그대로입니다. 재밌게 뛰고 있습니다.',
          ],
        },
      ],
    });
  } else if (player.formerClubs && player.formerClubs.length > 0) {
    const prevClub = player.formerClubs[0];
    scripts.push({
      id: 'bg_former_club',
      topicTag: `전 구단 · ${prevClub}`,
      openingLines: [
        `아까 ${prevClub} 시절 동료한테 메시지가 왔는데, 여기 생활은 어떠냐고 묻더라고요.`,
        '훈련장도 좋고 밥도 맛있어서 오길 잘했다고 자랑 좀 했습니다.',
      ],
      choices: [
        {
          id: 'former_reunion',
          label: '나중에 그 팀 만나면 기분 묘하겠는데?',
          toneTag: '농담',
          replyLines: [
            '인사는 깍듯하게 하고, 휘슬 울리면 이겨야죠. 하하.',
          ],
        },
        {
          id: 'former_adapt',
          label: '잘 적응해 줘서 고마워. 불편한 거 있으면 언제든 말해.',
          toneTag: '환영',
          replyLines: [
            '벌써 몇 년은 뛴 팀 같습니다. 주차 자리만 조금 더 가까우면 좋겠네요.',
          ],
        },
      ],
    });
  } else if (player.isHomegrownYouth && !npc.isAcademyYouth) {
    scripts.push({
      id: 'bg_homegrown',
      topicTag: `${clubName} 성골 출신`,
      openingLines: [
        '예전엔 저쪽 유스 구장에서 형들 훈련을 몰래 구경했는데, 이제 라커룸에 제 사물함이 있어요.',
        `아직도 출근할 때 ${clubName} 엠블럼 앞에서 한 번 멈춰 서게 됩니다.`,
      ],
      choices: [
        {
          id: 'hg_symbol',
          label: '팬들은 우리 아카데미 출신이 뛰는 걸 제일 자랑스러워해.',
          toneTag: '칭찬',
          replyLines: [
            '입장할 때 제 이름 불러 주는 소리가 제일 크게 들려요. 더 열심히 뛸게요!',
          ],
        },
        {
          id: 'hg_mentoring',
          label: '가끔 유스 구장 들러서 후배들한테 팁도 좀 줘.',
          toneTag: '제안',
          replyLines: [
            '안 그래도 쉬는 시간에 다녀왔어요. 질문이 너무 많아서 지각할 뻔했습니다.',
          ],
        },
      ],
    });
  }

  if (compatriot) {
    const natFlavor =
      NATION_CASUAL_FLAVOR[(player.nationalityCode || '').toUpperCase().slice(0, 2)];
    scripts.push({
      id: 'bg_compatriot_chem',
      topicTag: `같은 나라 동료 · ${player.nationality}`,
      openingLines: [
        `같은 ${player.nationality} 출신 ${josa(compatriot.name, '과/와')} 훈련 전에 수다를 떨다 보면 긴장이 싹 풀려요.`,
        natFlavor
          ? `쉬는 날에 둘이서 ${natFlavor.food} 잘하는 집을 찾아가기로 했습니다.`
          : '같은 나라 동료가 옆에 있으니까 든든하네요.',
      ],
      choices: [
        {
          id: 'join_meal',
          label: '맛있는 집 찾으면 나한테도 주소 좀 보내 줘.',
          toneTag: '농담',
          replyLines: [
            '감독님 입맛에도 맞을 겁니다. 다음 휴식일에 꼭 보내 드릴게요!',
          ],
        },
        {
          id: 'pitch_link',
          label: '그 호흡, 경기장에서도 그대로 보여 줘.',
          toneTag: '전술',
          replyLines: [
            '말 안 해도 어디로 뛸지 압니다. 기대하셔도 좋아요.',
          ],
        },
      ],
    });
  }

  // ── 9) TIER-HONEST POSITION & STRENGTH CRAFT TALK ──
  if (!npc.isAcademyYouth) {
    const craftLine = isWorldClass
      ? `${mainPos}에서 제 ${topStat.label}, 어느 팀을 만나도 통합니다.`
      : (player.age ?? 0) >= 32
        ? `나이는 먹었어도 ${topStat.label}만큼은 아직 제 몫을 합니다.`
        : isYouthOrDeveloping
          ? `아직 다듬을 게 많아요. 그래도 ${topStat.label}만큼은 팀에 보탬이 되려고 매일 하고 있습니다.`
          : `${mainPos}에서 제 ${josa(topStat.label, '을/를')} 어떻게 하면 더 살릴 수 있을지 고민 중입니다.`;

    scripts.push({
      id: 'bg_position_craft',
      topicTag: `${mainPos} · ${topStat.label} 점검`,
      openingLines: [
        craftLine,
        npc.isInjured
          ? '얼른 나아서 다시 보여 드리고 싶네요.'
          : currentRound === 0
            ? '개막전 휘슬이 빨리 울렸으면 좋겠네요. 몸이 가볍습니다.'
            : '경기마다 상대가 다르니까 조금씩 바꿔 가며 준비하고 있어요.',
      ],
      choices: [
        {
          id: 'craft_praise',
          label: '자기 장점을 아는 선수가 결국 더 커.',
          toneTag: '칭찬',
          replyLines: [
            '감사합니다. 모자란 데를 메우면서 그 장점은 더 날카롭게 만들어 보겠습니다.',
          ],
        },
        {
          id: 'craft_tip',
          label: '동료들과의 간격만 반 발짝 더 신경 써 봐.',
          toneTag: '코칭',
          replyLines: [
            '아, 그래서 패스 길이 자꾸 막혔군요. 다음 훈련 때 바로 맞춰 보겠습니다.',
          ],
        },
      ],
    });
  }

  // ── 10) UPCOMING MATCH TALK ──
  if (nextOpponentName) {
    scripts.push({
      id: 'ctx_next_opponent',
      topicTag: `다음 경기 · vs ${nextOpponentName}`,
      openingLines: npc.isAcademyYouth
        ? [
            `${nextOpponentName}전은 유스 애들끼리 다 같이 보러 가기로 했어요.`,
            '저희 목소리가 제일 클 거예요!',
          ]
        : npc.isInjured
          ? [
              `다음 상대 ${nextOpponentName} 영상은 재활실에서 보고 있습니다.`,
              '눈에 띄는 게 있으면 애들한테 말해 주려고요.',
            ]
          : [
              `다음 상대 ${nextOpponentName} 영상을 봤는데, 공을 뺏고 올라오는 속도가 꽤 빠르더라고요.`,
              '선수들끼리 초반 15분은 집중하자고 얘기했습니다.',
            ],
      choices: [
        {
          id: 'opp_bold',
          label: '상대가 누구든 우리가 준비한 대로 한다.',
          toneTag: '자신감',
          replyLines: [
            npc.isAcademyYouth
              ? '와, 그 말 애들한테 그대로 전해도 돼요?'
              : '그 말씀 라커룸에 그대로 전하겠습니다.',
          ],
        },
        {
          id: 'opp_careful',
          label: '처음 15분만 실점하지 않으면 우리 쪽으로 온다.',
          toneTag: '신중',
          replyLines: [
            npc.isAcademyYouth
              ? '그럼 저 15분까지는 시계만 보고 있을 것 같아요.'
              : npc.isInjured
                ? '그 15분은 저도 숨 참고 보겠습니다.'
                : '네, 초반엔 간격부터 지키겠습니다. 기회는 분명 올 거예요.',
          ],
        },
      ],
    });
  }

  // ── 11) RICH EVERYDAY CLUBHOUSE SLICE-OF-LIFE BANTER (NEVER REPETITIVE!) ──
  const mealName = timeOfDay === 'night' ? '저녁' : '점심';
  scripts.push({
    id: 'life_cafeteria',
    topicTag: '클럽하우스 일상 · 구내식당',
    openingLines: say({
      youth: [
        `감독님, 오늘 ${mealName}에 파스타 나온대요! 저 식당 앞을 벌써 두 번 지나갔어요.`,
        '영양사 선생님이 제 접시만 유심히 보세요...',
      ],
      senior: [
        `오늘 ${mealName}에 파스타가 나온다지만, 저는 늘 먹던 닭가슴살로 갑니다.`,
        '어린 친구들이 접시 쌓는 걸 보면 좀 부럽긴 하네요.',
      ],
      regular: [
        `오늘 ${mealName} 메뉴 보셨어요? 토마토 파스타 냄새가 복도까지 나더라고요.`,
        '훈련 끝나기도 전에 배에서 소리가 났습니다.',
      ],
      injured: [
        `오늘 ${mealName} 메뉴 보셨어요? 토마토 파스타 냄새가 재활실까지 옵니다.`,
        '재활만 했는데 왜 이렇게 배가 고플까요.',
      ],
    }),
    choices: [
      {
        id: 'cafe_pasta',
        label: '든든히 먹어야지. 한 접시 더 해!',
        toneTag: '유쾌',
        replyLines: say({
          youth: ['진짜죠? 영양사 선생님한테 감독님이 허락하셨다고 말할 거예요!'],
          senior: ['감독님 말씀이니 오늘만 먹겠습니다. 영양사한테는 비밀입니다.'],
          regular: ['감독님 허락 떨어졌으니 오늘은 곱빼기로 가겠습니다.'],
        }),
      },
      {
        id: 'cafe_diet',
        label: '식단이 반이야. 디저트만 참아 보자.',
        toneTag: '관리',
        replyLines: say({
          youth: ['으악, 초코 무스 챙겨 둔 거 어떻게 아셨어요?'],
          senior: ['걱정 마십시오. 디저트는 시즌이 끝나면 먹습니다.'],
          regular: ['들켰네요. 초코 무스는 이긴 날 먹겠습니다.'],
        }),
      },
    ],
  });

  if (casualBuddy) {
    scripts.push({
      id: 'life_crossbar',
      topicTag: '훈련장 뒷이야기 · 크로스바 내기',
      openingLines: say({
        youth: [
          `감독님, 저 방금 ${josa(casualBuddy.name, '을/를')} 크로스바 맞히기에서 이겼어요!`,
          '한 번만 더 하자고 하는데, 그냥 도망칠까요?',
        ],
        senior: [
          `${josa(casualBuddy.name, '이/가')} 크로스바 맞히기를 하자고 조르길래 딱 한 번 찼습니다.`,
          '맞았습니다. 그래서 두 번은 안 찼지요.',
        ],
        regular: [
          `방금 ${josa(casualBuddy.name, '과/와')} 크로스바 맞히기 내기를 했는데, 종이 한 장 차이로 빗나갔습니다.`,
          '음료수는 제가 샀는데, 다음에는 꼭 받아 낼 겁니다.',
        ],
        injured: [
          `${josa(casualBuddy.name, '이/가')} 크로스바 내기를 하는데 저는 심판만 봤습니다.`,
          '판정이 짜다고 투덜대네요. 나으면 저도 낄 겁니다.',
        ],
      }),
      choices: [
        {
          id: 'crossbar_join',
          label: '나도 트레이닝복 입고 한번 껴도 되나?',
          toneTag: '농담',
          replyLines: [
            `감독님 킥 실력은 소문으로 들었습니다. ${casualBuddy.name}한테 바로 말해 둘게요!`,
          ],
        },
        {
          id: 'crossbar_safe',
          label: '분위기 좋네. 대신 햄스트링 안 당기게 마무리 운동 잊지 마.',
          toneTag: '케어',
          replyLines: say({
            youth: ['네! 딱 세 번만 더 차고요!'],
            senior: ['저는 벌써 다 풀었습니다. 몸이 재산이니까요.'],
            regular: ['세 번만 더 차고 스트레칭하러 가겠습니다.'],
            injured: ['저는 앉아만 있었습니다. 애들한테 전할게요.'],
          }),
        },
      ],
    });

    scripts.push({
      id: 'life_locker_music',
      topicTag: '라커룸 일상 · 플레이리스트',
      openingLines: say({
        youth: [
          '오늘 라커룸에서 처음으로 제 노래를 틀었는데, 한 곡 만에 꺼졌어요.',
          '감독님은 무슨 노래 들으세요? 참고하려고요.',
        ],
        senior: [
          `라커룸 스피커는 ${josa(casualBuddy.name, '이/가')} 잡고 있는데, 제 노래는 한 번도 안 틀어 주네요.`,
          '감독님은 어느 시절 음악을 들으십니까?',
        ],
        regular: [
          `요즘 라커룸 스피커는 ${josa(casualBuddy.name, '이/가')} 잡고 있습니다. 선곡이 은근히 괜찮아요.`,
          '감독님은 경기 전에 어떤 음악 들으세요?',
        ],
      }),
      choices: [
        {
          id: 'music_hype',
          label: '경기 직전엔 심장 뛰는 빠른 곡이지!',
          toneTag: '공감',
          replyLines: say({
            youth: ['오, 그럼 다음엔 제 선곡 편 들어 주세요!'],
            senior: ['젊으시네요. 저는 그 시간에 귀마개를 낍니다.'],
            regular: ['그럼 다음 원정 버스에서는 볼륨 좀 올리겠습니다.'],
          }),
        },
        {
          id: 'music_calm',
          label: '나는 조용한 음악이 좋아. 전술 생각하기 편하거든.',
          toneTag: '취향',
          replyLines: say({
            youth: ['아... 그럼 감독실 앞에서는 작게 틀게요!'],
            senior: ['역시 말이 통하는군요. 한 곡 추천해 드리지요.'],
            regular: ['감독실 앞을 지날 때는 볼륨을 줄이겠습니다.'],
          }),
        },
      ],
    });
  }

  scripts.push({
    id: 'life_boots',
    topicTag: '장비 점검 · 새 축구화',
    openingLines: say({
      youth: [
        '새 축구화 받았어요! 장비 담당님이 끈 묶는 법까지 다시 알려 주셨어요.',
        '아까워서 아직 잔디를 못 밟겠어요.',
      ],
      senior: [
        '장비 담당이 새 축구화를 줬는데, 저는 아직 헌 신발이 더 편합니다.',
        '길들이는 데 일주일은 걸리겠네요.',
      ],
      regular: [
        '장비 담당님이 새 축구화를 꺼내 주셨는데, 발볼이 생각보다 편하네요.',
        '이거 신고 첫 경기에서 좋은 장면 하나 만들고 싶습니다.',
      ],
    }),
    choices: [
      {
        id: 'boots_blister',
        label: '새 신발은 뒤꿈치 물집 조심해. 테이핑 꼼꼼히 하고.',
        toneTag: '세심',
        replyLines: say({
          youth: ['끈만 묶어 봤는데 벌써 아파요. 재활실 다녀올게요!'],
          senior: ['물집이라면 이골이 났습니다. 테이프는 늘 챙겨 다니지요.'],
          regular: ['재활실에 들러서 테이프 감고 신겠습니다.'],
        }),
      },
      {
        id: 'boots_cool',
        label: '색 좋네! 그 신발로 하나 보여 줘.',
        toneTag: '칭찬',
        replyLines: say({
          youth: ['잘 뛰면 이 신발 평생 안 버릴 거예요!'],
          senior: ['색이 좀 튀긴 합니다만, 발이 편하면 됐지요.'],
          regular: ['알겠습니다. 첫 경기 끝나면 흙 묻은 채로 보여 드리죠.'],
        }),
      },
    ],
  });

  scripts.push({
    id: 'life_coffee',
    topicTag: '클럽하우스 일상 · 커피',
    openingLines: say({
      youth: [
        '저도 형들처럼 커피 마셔 봤는데, 써서 반도 못 마셨어요.',
        '감독님은 그걸 하루에 몇 잔이나 드세요?',
      ],
      senior: [
        '아침 커피는 로비 창가 자리가 제일 좋습니다. 오래된 습관이지요.',
        '감독님 머그컵도 늘 거기 있더군요.',
      ],
      regular: [
        '아침에 로비에 들어오면 커피 냄새부터 나서 좋습니다.',
        '감독님은 그 시간에 벌써 전술 노트를 펴고 계시던데요.',
      ],
    }),
    choices: [
      {
        id: 'coffee_yes',
        label: '아침 커피 한 잔은 마셔야 머리가 돌아가.',
        toneTag: '공감',
        replyLines: say({
          youth: ['저는 우유 타서 다시 도전해 볼게요!'],
          senior: ['그럼 내일은 제가 한 잔 내려 드리지요.'],
          regular: ['책상 위 컵이 벌써 세 개던데요. 잠은 주무시죠?'],
        }),
      },
      {
        id: 'coffee_tea',
        label: '요즘은 몸 생각해서 따뜻한 차를 더 마셔.',
        toneTag: '일상',
        replyLines: say({
          youth: ['오, 그럼 저도 차로 할래요. 달달한 걸로요!'],
          senior: ['잘하셨습니다. 저도 오후에는 커피를 안 댑니다.'],
          regular: ['저도 경기 전날에는 캐모마일로 바꿉니다. 잠이 잘 와요.'],
        }),
      },
    ],
  });

  scripts.push({
    id: 'life_fans',
    topicTag: '팬 서비스 · 출근길',
    openingLines: say({
      youth: [
        '훈련장 앞에서 어떤 아이가 저한테 사인해 달라고 했어요! 저 맞냐고 세 번 물어봤어요.',
        '사인이 아직 없어서 그냥 이름을 썼어요.',
      ],
      senior: [
        '정문 앞에서 사인을 해 줬는데, 그 아이 아버지가 제 팬이었다는군요.',
        '시간 참 빠릅니다.',
      ],
      regular: [
        '훈련장 정문에서 우리 유니폼 입은 꼬마 팬이 손을 흔들어 주더라고요.',
        '창문 내리고 한참 인사했습니다.',
      ],
    }),
    choices: [
      {
        id: 'fans_sign',
        label: '퇴근할 때 잠깐 들러서 사인해 줘. 평생 기억할 거야.',
        toneTag: '따뜻함',
        replyLines: say({
          youth: ['그럼 저녁까지 사인 연습부터 해 둘게요!'],
          senior: ['사진도 같이 찍어 주려고요. 급할 것 없으니까요.'],
          regular: ['끝나고 다시 나오겠다고 벌써 약속했습니다.'],
        }),
      },
      {
        id: 'fans_win',
        label: '팬들한테는 이기는 게 제일 좋은 선물이야.',
        toneTag: '승부욕',
        replyLines: say({
          youth: ['그럼 다음 홈경기는 꼭 이겨야겠네요!'],
          senior: ['맞습니다. 이긴 날은 사인 줄도 길어지지요.'],
          regular: ['다음 홈경기에서는 웃으면서 돌아가게 해 드려야죠.'],
        }),
      },
    ],
  });

  scripts.push({
    id: 'life_shuttle_run',
    topicTag: '체력 훈련 · 셔틀런',
    openingLines: say({
      youth: [
        '셔틀런 뛰다가 하늘이 노래졌어요... 그래도 꼴찌는 아니었어요!',
        '피지컬 코치님이 내일 또 한다고 웃으셨어요. 그게 더 무서워요.',
      ],
      senior: [
        '셔틀런은 몇 번을 뛰어도 똑같이 힘들군요.',
        '그래도 어린 친구 둘은 제쳤습니다.',
      ],
      regular: [
        '피지컬 코치님 셔틀런, 오늘은 진짜 독했습니다. 아직도 다리가 떨려요.',
        '마지막 한 바퀴는 서로 소리 질러 주면서 겨우 뛰었습니다.',
      ],
      injured: [
        '다들 셔틀런 뛰는 소리가 재활실까지 들리네요.',
        '이럴 때만은 누워 있는 게 조금 다행입니다.',
      ],
    }),
    choices: [
      {
        id: 'run_late',
        label: '80분 넘어서 한 발 더 뛰는 팀이 승점을 가져가.',
        toneTag: '철학',
        replyLines: say({
          youth: ['그럼 내일은 한 바퀴 더 뛸게요! ...반 바퀴요.'],
          senior: ['그 80분을 위해 저는 덜 뛰는 법도 익혔습니다. 하하.'],
          regular: ['그 말 들으니 덜 억울하네요. 80분에도 뛸 다리 만들어 두겠습니다.'],
          injured: ['나으면 제일 먼저 뛰겠습니다. 80분 넘어서까지요.'],
        }),
      },
      {
        id: 'run_ice',
        label: '다들 고생했네. 다리 잘 풀고 푹 쉬어.',
        toneTag: '회복',
        replyLines: say({
          youth: ['냉탕은 셔틀런보다 더 싫어요! ...다녀오겠습니다.'],
          senior: ['냉탕은 제가 단골입니다. 자리도 정해져 있어요.'],
          regular: ['안 그래도 냉탕 가는 길이었습니다. 내일 멀쩡하게 나오겠습니다.'],
          injured: ['저는 온찜질하러 갑니다. 다들 냉탕에서 소리 지르고 있겠네요.'],
        }),
      },
    ],
  });

  if (weather === 'rain') {
    scripts.push({
      id: 'life_rainy_turf',
      topicTag: '빗속 훈련 · 잔디 상태',
      openingLines: say({
        youth: [
          '비 맞으면서 훈련하니까 더 재밌어요! 벌써 세 번 넘어졌어요.',
          '장비 담당님이 제 유니폼 보고 한숨 쉬셨어요.',
        ],
        senior: [
          '이런 날은 첫 터치가 전부지요. 공이 서지를 않습니다.',
          '스터드부터 긴 걸로 바꿔 신었습니다.',
        ],
        regular: [
          '비가 와서 잔디가 미끄럽습니다. 공도 평소보다 훨씬 빨리 굴러가요.',
          '스터드를 긴 걸로 바꿔 달라고 장비 담당님께 부탁해 뒀습니다.',
        ],
        injured: [
          '창밖에 비가 오네요. 이런 날 뛰는 걸 제일 좋아하는데요.',
          '오늘은 실내에서 재활만 했습니다.',
        ],
      }),
      choices: [
        {
          id: 'rain_shot',
          label: '이런 날엔 낮고 빠른 공이 무섭지.',
          toneTag: '전술 팁',
          replyLines: npc.isInjured
            ? ['나으면 그것부터 연습하겠습니다. 비 오는 날 골라서요.']
            : isGoalkeeper
              ? ['맞습니다. 앞에서 한 번 튀면 골치 아파요. 오늘은 그것만 받아 보겠습니다.']
              : say({
                  youth: ['그럼 오늘은 낮게만 차 볼게요!'],
                  senior: ['골키퍼가 제일 싫어하는 공이지요. 몇 번 보여 드리겠습니다.'],
                  regular: ['튀면서 더 빨라지니까요. 오늘은 낮게 깔아 차 보겠습니다.'],
                }),
        },
        {
          id: 'rain_safe',
          label: '바닥 미끄러우니까 발목 조심해.',
          toneTag: '부상 예방',
          replyLines: say({
            youth: ['네! 넘어지는 건 이제 그만할게요!'],
            senior: ['발목은 보물입니다. 조심하겠습니다.'],
            regular: ['몸부터 5분 더 풀고 들어가겠습니다.'],
            injured: ['네, 계단에서도 조심하고 있습니다.'],
          }),
        },
      ],
    });
  }

  if (timeOfDay === 'night') {
    scripts.push({
      id: 'life_night_lights',
      topicTag: '야간 훈련 · 조명탑',
      openingLines: say({
        youth: [
          '조명 켜지니까 그림자가 네 개나 생겨요! 꼭 큰 경기 뛰는 것 같아요.',
          '딱 10분만 더 뛰고 들어갈게요.',
        ],
        senior: [
          '밤 훈련은 조용해서 좋습니다. 공 차는 소리만 들리지요.',
          '큰 경기는 대개 이 시간에 열리니까요.',
        ],
        regular: [
          '해 지고 조명 켜진 잔디에 서 있으면 꼭 챔피언스리그 밤 같습니다.',
          '공기도 선선해서 숨쉬기가 편하네요.',
        ],
        injured: [
          '창밖에 조명이 켜졌네요. 이 시간 잔디 냄새가 제일 그립습니다.',
          '재활실에서는 소독약 냄새만 나거든요.',
        ],
      }),
      choices: [
        {
          id: 'night_focus',
          label: '이 집중력 그대로 다음 경기까지 가자!',
          toneTag: '집중',
          replyLines: say({
            youth: ['네! 오늘 배운 거 안 잊어버릴게요!'],
            senior: ['들뜨지 않고 그대로 가져가겠습니다.'],
            regular: ['관중석까지 꽉 찼다고 생각하고 뛰는 중입니다.'],
            injured: ['네. 저도 재활 끝까지 집중하겠습니다.'],
          }),
        },
        {
          id: 'night_sleep',
          label: '밤에는 일찍 자. 잘 쉬는 것도 실력이야.',
          toneTag: '컨디션',
          replyLines: say({
            youth: ['오늘은 휴대폰 안 보고 바로 잘게요! 진짜로요.'],
            senior: ['열 시면 눕습니다. 걱정 마십시오.'],
            regular: ['따뜻한 물로 씻고 바로 눕겠습니다.'],
          }),
        },
      ],
    });
  }

  return scripts;
}

/**
 * Picks a fresh, non-repeating interactive conversation script every time the manager talks to an NPC!
 */
export function pickDynamicClubhouseConversation(
  input: DialogueContextInput,
): ClubhouseConversationScript {
  const pool = buildClubhouseConversationPool(input);
  const recentSet = new Set(input.recentScriptIds ?? []);
  const freshPool = pool.filter((s) => !recentSet.has(s.id));
  const candidates = freshPool.length > 0 ? freshPool : pool;

  // On the very first talk with a `!` urgent player (injured / POTM / bench unhappy / low morale),
  // favor the urgent context script first, then mix seamlessly with personal + everyday banter!
  const salt = input.salt ?? 0;
  if (
    salt === 0 &&
    candidates.length > 0 &&
    (input.npc.isInjured || input.npc.isPotm || input.npc.hasExclamation) &&
    candidates[0].id.startsWith('ctx_')
  ) {
    return candidates[0];
  }

  const idx =
    hashSeed(
      `${input.npc.player.id}:r${getClubhouseEffectiveRound(input.state)}:s${salt}:${candidates.length}`,
    ) % candidates.length;
  return candidates[idx];
}
