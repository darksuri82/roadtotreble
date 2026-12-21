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
import { josa, josaOf } from '../utils/josa';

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
  IT: { style: '빈틈없는 수비 라인과 전술 규율', food: '정통 알 덴테 파스타' },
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
  const momCount =
    (aStat?.momCount ?? 0) + (cStat?.momCount ?? 0) + (uStat?.momCount ?? 0);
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

  const scripts: ClubhouseConversationScript[] = [];

  // ── 1) INJURED PLAYER (MEDICAL BED) ──
  if (npc.isInjured) {
    const rem = Math.max(1, npc.injuryMatchesRemaining ?? 1);
    scripts.push({
      id: 'ctx_injured_rehab',
      topicTag: `메디컬 재활 · ${rem}경기 남음`,
      openingLines: [
        `감독님, ${npc.injuryLabel ?? '부상'} 아이싱 치료 받고 있어요. 처음보다 붓기가 꽤 가라앉았습니다.`,
        `앞으로 ${rem}경기만 더 조심하면 다시 그라운드에 설 수 있을 것 같아요.`,
      ],
      choices: [
        {
          id: 'careful',
          label: '조급해하지 말고 100% 회복될 때까지 푹 쉬어.',
          toneTag: '배려',
          replyLines: [
            '그렇게 말씀해 주시니 마음이 놓입니다. 무리해서 재발하지 않도록 의무팀 지시 그대로 따르겠습니다!',
          ],
        },
        {
          id: 'plan',
          label: '복귀하자마자 네 자리가 필요해. 재활 힘내줘.',
          toneTag: '신뢰',
          replyLines: [
            '팀이 저를 기다려 준다니 재활 의욕이 확 올라가네요! 복귀전부터 바로 보탬이 되겠습니다!',
          ],
        },
        {
          id: 'snack',
          label: '침대에만 누워 있으면 심심하지? 전술 영상이라도 가져다줄까?',
          toneTag: '농담',
          replyLines: [
            '하하, 안 그래도 경기 분석 태블릿 보고 있었습니다! 돌아가면 움직임이 더 좋아져 있을 거예요.',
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
        `안녕하세요 감독님! 아직 부족한 점이 많지만 ${mainPos} 자리에서 ${topStat.label} 기본기부터 차근차근 배우고 있어요.`,
        `옆 구장에서 1군 선배들 훈련하는 걸 볼 때마다 저도 꼭 저 무대에 서고 싶다는 생각이 듭니다.`,
      ],
      choices: [
        {
          id: 'humble_guide',
          label: '서두를 필요 없어. 기본기를 탄탄히 쌓는 게 제일 빨라.',
          toneTag: '멘토링',
          replyLines: [
            '네, 감독님! 요령 피우지 않고 볼 터치 하나하나 정성 들여서 훈련하겠습니다!',
          ],
        },
        {
          id: 'watch',
          label: '스카우트 보고서 잘 보고 있어. 이번 주 연습 경기 유심히 볼게.',
          toneTag: '기대',
          replyLines: [
            '정말요?! 와, 갑자기 긴장되는데 기분 너무 좋네요! 준비한 거 전부 보여드리겠습니다!',
          ],
        },
        {
          id: 'rolemodel',
          label: '1군 선배들 중에 제일 닮고 싶은 선수가 누구야?',
          toneTag: '질문',
          replyLines: [
            starTeammate
              ? `역시 ${starTeammate.name} 선배요! 공 받기 전에 주변 살피는 시야가 진짜 클래스가 다르더라고요.`
              : '다들 너무 대단해서 매일 훈련 끝나고 선배들 영상 돌려보며 배우고 있어요!',
          ],
        },
      ],
    });

    scripts.push({
      id: 'ctx_youth_extra_drill',
      topicTag: '유스 구장 일상',
      openingLines: [
        `오늘 오전 훈련 끝나고도 ${topStat.label} 감각이 아직 들쑥날쑥해서 혼자 20분 더 남아서 연습 중이었어요.`,
        `1군 콜업 기회까지 얼마나 걸릴지 모르지만, 불렸을 때 바로 뛸 체력만큼은 만들어 두고 싶습니다.`,
      ],
      choices: [
        {
          id: 'rest_balance',
          label: '열정은 최고지만 성장기엔 회복도 훈련이야. 오늘은 여기까지 해.',
          toneTag: '조언',
          replyLines: [
            '알겠습니다 감독님! 스트레칭 꼼꼼히 하고 구내식당 가서 단백질 챙겨 먹겠습니다!',
          ],
        },
        {
          id: 'praise',
          label: '그 태도면 언젠가 반드시 기회가 온다. 응원할게.',
          toneTag: '격려',
          replyLines: [
            '감독님이 직접 그렇게 말씀해 주시니 피로가 싹 날아가네요! 감사합니닷!',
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
        '이달의 선수 상 받고 나니까 라커룸 들어올 때마다 동료들이 박수 쳐줘서 몸 둘 바를 모르겠네요!',
        '요즘은 공이 발에 착착 감기는 느낌이라 다음 경기가 기다려집니다.',
      ],
      choices: [
        {
          id: 'back_to_back',
          label: '충분히 받을 자격 있어. 다음 달까지 연속 수상 노려보자!',
          toneTag: '동기부여',
          replyLines: [
            '좋습니다 감독님! 이 리듬 그대로 이어가서 팀 순위도 꼭 끌어올려 놓겠습니다!',
          ],
        },
        {
          id: 'treat',
          label: '상 받았으면 라커룸에 커피 한 번 쏴야 하는 거 아니야?',
          toneTag: '농담',
          replyLines: [
            '하하! 안 그래도 오늘 오후 훈련 끝나고 스태프분들 것까지 싹 다 돌리려고 주문해 뒀습니다!',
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
        topicTag: '⚡ 집중 육성 성과',
        openingLines: [
          `감독님, 몇 경기째 집중 육성 세션을 병행하다 보니 확실히 ${mainPos}에서 판단 템포가 조금씩 빨라지는 게 느껴집니다.`,
          `특히 ${topStat.label} 상황에서의 안정감이 시즌 초보다 한결 좋아졌어요.`,
        ],
        choices: [
          {
            id: 'keep_pushing',
            label: '눈에 띄게 좋아지고 있어. 이 흐름 그대로 밀어붙이자.',
            toneTag: '칭찬',
            replyLines: [
              '믿고 투자해 주신 보람이 있도록 시즌 막판까지 계속 성장해 보이겠습니다!',
            ],
          },
          {
            id: 'workload',
            label: '집중 훈련하느라 다리 무겁진 않아? 컨디션 조절 잘해.',
            toneTag: '케어',
            replyLines: [
              '피지컬 코치님이 강도 조절을 잘해 주셔서 딱 기분 좋게 땀 나는 수준이에요. 걱정 마세요!',
            ],
          },
        ],
      });
    } else {
      // Early / 0R: Humble gratitude & anticipation — NEVER claims already grown!
      scripts.push({
        id: 'ctx_focused_start',
        topicTag: '⚡ 집중 육성 시작',
        openingLines: [
          `감독님, 저를 집중 육성 대상에 포함해 주셔서 정말 감사드립니다! 아직 부족한 부분이 많지만 기대에 꼭 보답하고 싶어요.`,
          `일단 ${mainPos} 기본 움직임과 ${topStat.label} 정확도부터 차근차근 끌어올려 보겠습니다.`,
        ],
        choices: [
          {
            id: 'trust_growth',
            label: '네 잠재력을 보고 뽑은 거야. 실전에서 부딪히면서 커보자.',
            toneTag: '신뢰',
            replyLines: [
              '그 말씀 잊지 않겠습니다! 매 경기 하나씩이라도 확실히 배워서 돌아오겠습니다!',
            ],
          },
          {
            id: 'focus_point',
            label: '욕심내지 말고 한 가지 무기부터 확실히 네 것으로 만들어 봐.',
            toneTag: '전술 조언',
            replyLines: [
              '맞습니다! 우선 팀이 필요로 하는 단순하고 정확한 플레이부터 완성해 보겠습니다.',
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
            `'${roleDef.name}' 역할 호흡이 이제 ${fam}%까지 올라와서 눈 감고도 동료들 위치가 그려집니다.`,
            '경기 중에도 감독님 의도대로 템포를 조율하는 재미가 쏠쏠하네요.',
          ]
        : [
            `새로 맡겨주신 '${roleDef.name}' 역할(호흡 ${fam}%)을 훈련장에서 몸에 익히는 중입니다.`,
            '아직 완벽하진 않지만 실전을 몇 번 뛰면 금방 감을 잡을 수 있을 것 같아요.',
          ],
      choices: [
        {
          id: 'video',
          label: '훈련 끝나고 전술 보드에서 동선 한 번만 더 같이 맞춰볼까?',
          toneTag: '전술 미팅',
          replyLines: [
            '너무 좋습니다 감독님! 수비 전환 시 복귀 타이밍만 한 번 더 짚어주시면 완벽할 것 같아요.',
          ],
        },
        {
          id: 'freedom',
          label: '틀에 너무 갇히지 마. 네 감각대로 과감하게 플레이해도 돼.',
          toneTag: '자유도',
          replyLines: [
            '오, 그렇게 열어주시니 훨씬 부담이 덜하네요! 자신 있게 시도해 보겠습니다!',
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
      openingLines: [
        `감독님, 솔직히 최근 ${benchStreak}경기 벤치에서 지켜보려니 발이 근질근질합니다.`,
        '물론 팀 승리가 최우선이지만, 언제든 부르시면 바로 분위기를 바꿀 준비는 끝내뒀어요.',
      ],
      choices: [
        // v12.88 a keeper is never a late joker: cup and rotation starts instead
        player.position === 'GK'
          ? {
              id: 'joker',
              label: '컵 대회와 로테이션 경기에서 골문을 맡길 거야. 감각 유지해 둬.',
              toneTag: '역할 설명',
              replyLines: [
                '알겠습니다. 언제 장갑을 끼든 골문은 확실히 지켜 보이겠습니다!',
              ],
            }
          : {
              id: 'joker',
              label: '후반 승부처에 흐름을 뒤집을 조커로 널 아껴두고 있어.',
              toneTag: '역할 설명',
              replyLines: [
                '감독님 구상에 제가 들어있다니 다행입니다. 10분을 뛰든 30분을 뛰든 확실히 흔들어 놓겠습니다!',
              ],
            },
        {
          id: 'rotation',
          label: '일정이 빡빡해져서 곧 선발 로테이션 기회가 갈 거야. 준비해 둬.',
          toneTag: '기회 약속',
          replyLines: [
            '기다리고 있겠습니다! 선발 명단에 이름 올라가는 날 바로 증명해 보이겠습니다.',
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
        '요즘 제 플레이가 스스로 봐도 좀 답답해서 머리가 복잡하네요...',
        '훈련장에서 다시 초심으로 돌아가려고 애쓰고 있습니다.',
      ],
      choices: [
        {
          id: 'reset',
          label: '누구나 슬럼프는 와. 너무 자책하지 말고 단순한 패스부터 풀어봐.',
          toneTag: '위로',
          replyLines: [
            '감독님이 그렇게 말씀해 주시니 어깨 힘 좀 빠지네요. 다음 경기는 편하게 기본부터 시작해 보겠습니다.',
          ],
        },
        {
          id: 'challenge',
          label: '위기를 넘겨야 진짜 선수지. 난 여전히 네 실력을 믿어.',
          toneTag: '신뢰',
          replyLines: [
            '감사합니다 감독님. 여기서 주저앉지 않고 반드시 반등해 보이겠습니다!',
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
        '이상하게 요즘 공이 평소보다 훨씬 천천히 보이는 기분이 들어요. 몸도 깃털처럼 가볍고요.',
        '무언가 한 단계 벽을 깰 수 있을 것 같은 묘한 예감이 듭니다!',
      ],
      choices: [
        {
          id: 'unleash',
          label: '그 감각 절대 놓치지 마. 다음 경기에서 과감하게 터뜨려 봐!',
          toneTag: '격려',
          replyLines: [
            '심장이 두근거리네요! 이 느낌 그대로 경기장에서 전부 쏟아붓겠습니다!',
          ],
        },
        {
          id: 'calm',
          label: '좋아, 흥분하지 말고 침착하게 리듬만 유지해.',
          toneTag: '조율',
          replyLines: [
            '알겠습니다 감독님. 차분하게 한 발씩 몰입해 보겠습니다!',
          ],
        },
      ],
    });
  } else if (player.awakening) {
    scripts.push({
      id: 'ctx_awakened',
      topicTag: `각성 돌파 (OVR +${player.awakening.ovrGain})`,
      openingLines: [
        `한계를 한 번 깨고(OVR +${player.awakening.ovrGain}) 나니까 경기장 전체가 예전보다 훨씬 넓게 보입니다.`,
        '지금 이 전성기 감각을 시즌 끝까지 유지하는 게 제 목표예요.',
      ],
      choices: [
        {
          id: 'leader',
          label: '네 땀이 만든 결과야. 이제 라커룸 후배들에게도 그 기운을 나눠줘.',
          toneTag: '칭찬',
          replyLines: [
            '그럼요! 어린 선수들이 물어보면 제 노하우 전부 아낌없이 알려주고 있습니다.',
          ],
        },
        {
          id: 'trophy',
          label: '이 기세면 트로피도 꿈이 아니야. 끝까지 같이 가자.',
          toneTag: '목표',
          replyLines: [
            '우승 세리머니 상상만 해도 짜릿하네요! 끝까지 앞장서서 뛰겠습니다!',
          ],
        },
      ],
    });
  }

  // ── 7) REAL SEASON FORM & STATS (ONLY WHEN ACTUALLY PLAYED >= 2 MATCHES!) ──
  if (appearances >= 2 && !npc.isAcademyYouth) {
    const statLine =
      player.position === 'GK'
        ? `${appearances}경기 무실점 ${cleanSheets}회(평균 평점 ${avgRating.toFixed(1)})`
        : `${appearances}경기 ${goals}골 ${assists}도움(평균 평점 ${avgRating.toFixed(1)}${momCount > 0 ? ` · MOM ${momCount}회` : ''})`;

    scripts.push({
      id: 'ctx_real_form',
      topicTag: `시즌 기록 · 평점 ${avgRating.toFixed(1)}`,
      openingLines:
        avgRating >= 7.15
          ? [
              `올 시즌 지금까지 ${josa(statLine, '을/를')} 찍고 있네요. 동료들이 워낙 잘 도와줘서 편하게 뛰고 있습니다.`,
              '이 페이스를 시즌 막판까지 유지하려면 체력 안배가 중요할 것 같아요.',
            ]
          : [
              `지금까지 ${statLine} 기록 중인데, 개인적으로는 스탯보다 경기 영향력을 조금 더 끌어올리고 싶습니다.`,
              '영상 돌려보면서 제가 놓쳤던 패스 선택지들을 체크하고 있어요.',
            ],
      choices: [
        {
          id: 'stat_praise',
          label:
            avgRating >= 7.15
              ? '숫자보다 경기장 안에서 보여주는 헌신이 더 값져. 잘하고 있어!'
              : '기록에 너무 쫓기지 마. 팀 밸런스 잡아주는 네 역할이 아주 커.',
          toneTag: '격려',
          replyLines: [
            '감독님이 보이지 않는 부분까지 알아주시니 정말 힘이 나네요. 다음 경기도 믿고 맡겨주세요!',
          ],
        },
        {
          id: 'stat_push',
          label:
            player.position === 'GK'
              ? '다음 경기도 클린시트 한 번 더 가보자!'
              : '다음 라운드에선 공격 포인트 하나 더 추가해 볼까?',
          toneTag: '도전',
          replyLines: [
            '콜입니다 감독님! 확실하게 결과로 보여드리겠습니다!',
          ],
        },
      ],
    });
  }

  // ── 8) PERSONAL BACKGROUND: CLASSIC ERA / FORMER CLUB / COMPATRIOT / NATIONALITY ──
  if (player.isLegend && player.classicEra) {
    scripts.push({
      id: 'bg_classic_era',
      topicTag: `${player.classicEra} 클래식 이야기`,
      openingLines: [
        `${player.classicEra} 시절${player.classicSeasonTag ? `(${player.classicSeasonTag})` : ''}엔 잔디도 지금보다 거칠고 축구화도 무거웠는데, 요즘 훈련장 시설 보면 격세지감이 느껴집니다.`,
        `그래도 큰 경기 직전 라커룸의 팽팽한 공기만큼은 옛날이나 지금이나 똑같네요.`,
      ],
      choices: [
        {
          id: 'era_wisdom',
          label: '그 시절 빅매치 멘탈 관리 비법 좀 젊은 선수들한테 풀어줘.',
          toneTag: '부탁',
          replyLines: [
            '하하, 요즘 애들 흡수력이 빨라서 얘기해 주면 금방 눈이 반짝거리더라고요. 자주 챙겨보겠습니다!',
          ],
        },
        {
          id: 'era_modern',
          label: '요즘 현대 축구 압박 템포는 적응할 만해?',
          toneTag: '질문',
          replyLines: [
            '속도는 확실히 빨라졌지만, 공이 사람보다 빠르다는 축구 본질은 그대로죠! 재밌게 뛰고 있습니다.',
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
        `아까 예전 ${prevClub} 시절 동료한테 안부 메시지가 왔는데, 여기 ${clubName} 생활이 어떻냐고 묻더라고요.`,
        '훈련장 분위기도 좋고 감독님 전술도 명확해서 옮기길 진짜 잘했다고 자랑 좀 했습니다!',
      ],
      choices: [
        {
          id: 'former_reunion',
          label: '나중에 컵이나 유럽 대항전에서 친정팀 만나면 기분 묘하겠는데?',
          toneTag: '농담',
          replyLines: [
            '만약 만나게 되면 정중하게 인사하되, 경기장 안에선 무조건 우리가 이겨야죠! 하하.',
          ],
        },
        {
          id: 'former_adapt',
          label: '잘 적응해 줘서 고마워. 불편한 점 있으면 언제든 말해.',
          toneTag: '환영',
          replyLines: [
            '벌써 몇 년은 뛴 팀처럼 편합니다. 이제 성적으로 보답할 일만 남았네요!',
          ],
        },
      ],
    });
  } else if (player.isHomegrownYouth && !npc.isAcademyYouth) {
    scripts.push({
      id: 'bg_homegrown',
      topicTag: `${clubName} 성골 출신`,
      openingLines: [
        `예전엔 저쪽 유스 구장에서 1군 형들 몰래 구경하곤 했는데, 이제 본관 라커룸에 제 사물함이 있다는 게 아직도 신기해요.`,
        `${clubName} 엠블럼을 달고 뛰는 매 순간이 꿈만 같습니다.`,
      ],
      choices: [
        {
          id: 'hg_symbol',
          label: '팬들도 성골 유스가 1군에서 뛰는 걸 제일 자랑스러워해.',
          toneTag: '칭찬',
          replyLines: [
            '저도 경기장 나갈 때마다 그 응원 소리가 제일 크게 들려요! 구단의 얼굴이 될 수 있게 더 열심히 뛰겠습니다.',
          ],
        },
        {
          id: 'hg_mentoring',
          label: '가끔 유스 구장 들러서 후배들한테 팁도 좀 줘.',
          toneTag: '제안',
          replyLines: [
            '네! 안 그래도 쉬는 시간에 가서 슈팅 자세 좀 봐주고 왔는데 다들 의욕이 대단하더라고요!',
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
      topicTag: `${player.nationality} 동포 케미`,
      openingLines: [
        `같은 ${player.nationality} 출신인 ${compatriot.name}랑 훈련 전에 모국어로 수다 떨다 보면 긴장이 싹 풀려요.`,
        natFlavor
          ? `둘이서 조만간 근처에서 ${natFlavor.food} 맛집 한번 찾아가기로 했습니다!`
          : '타국 생활에서도 같은 나라 동료가 옆에 있으니까 확실히 든든하네요.',
      ],
      choices: [
        {
          id: 'join_meal',
          label: '맛있는 집 찾으면 나한테도 주소 좀 공유해 줘!',
          toneTag: '농담',
          replyLines: [
            '오! 감독님도 좋아하실 맛일 겁니다! 다음 휴식일에 꼭 추천해 드릴게요!',
          ],
        },
        {
          id: 'pitch_link',
          label: '그 좋은 호흡을 피치 위 패스 연결로도 그대로 보여줘.',
          toneTag: '전술',
          replyLines: [
            '말씀 안 하셔도 눈빛만 마주치면 어디로 뛸지 딱 압니다! 기대해 주세요!',
          ],
        },
      ],
    });
  }

  // ── 9) TIER-HONEST POSITION & STRENGTH CRAFT TALK ──
  if (!npc.isAcademyYouth) {
    const craftLine = isWorldClass
      ? `${mainPos} 포지션에서 제 무기인 ${topStat.label}(${topStat.value}) 감각은 어느 팀을 만나도 통할 자신이 있습니다.`
      : isYouthOrDeveloping
        ? `아직 다듬을 게 많지만 ${mainPos}에서 ${topStat.label}(${topStat.value})만큼은 팀에 보탬이 되도록 매일 집중하고 있어요.`
        : `${mainPos} 자리에서 제 강점인 ${topStat.label}(${topStat.value})${josaOf(topStat.label, '을/를')} 전술 안에서 가장 효율적으로 쓰는 법을 고민 중입니다.`;

    scripts.push({
      id: 'bg_position_craft',
      topicTag: `${mainPos} · ${topStat.label} 점검`,
      openingLines: [
        craftLine,
        currentRound === 0
          ? '개막전 휘슬이 빨리 울렸으면 좋겠네요. 몸 상태가 아주 산뜻합니다!'
          : '경기마다 상대 스타일이 달라서 세밀한 디테일을 계속 조정하고 있어요.',
      ],
      choices: [
        {
          id: 'craft_praise',
          label: '자기 장점을 정확히 알고 훈련하는 선수가 결국 크게 성장해.',
          toneTag: '칭찬',
          replyLines: [
            '감사합니다 감독님! 단점도 메우면서 제 색깔은 더 뚜렷하게 만들어 보겠습니다.',
          ],
        },
        {
          id: 'craft_tip',
          label: '주변 동료들과의 거리 간격만 반 발짝 더 신경 써 봐.',
          toneTag: '코칭',
          replyLines: [
            '오, 딱 그 부분 때문에 아까 패스 각이 좁아졌었군요! 바로 수정해서 맞춰보겠습니다.',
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
      openingLines: [
        `다음 상대가 ${nextOpponentName}죠? 분석실 영상 보니까 생각보다 전환 속도가 꽤 매섭더라고요.`,
        '우리끼리 전반 초반 집중력부터 바짝 끌어올리자고 얘기 나눴습니다.',
      ],
      choices: [
        {
          id: 'opp_bold',
          label: '상대가 누구든 우리가 준비한 축구로 주도권을 잡을 거야.',
          toneTag: '자신감',
          replyLines: [
            '그 한마디 들으니까 확신이 서네요! 기선 제압 확실하게 하고 오겠습니다!',
          ],
        },
        {
          id: 'opp_careful',
          label: '맞아, 전반 15분 실점만 안 하면 우리가 충분히 유리해.',
          toneTag: '신중',
          replyLines: [
            '네, 초반 라인 간격 촘촘하게 유지하면서 차분히 기회를 노리겠습니다.',
          ],
        },
      ],
    });
  }

  // ── 11) RICH EVERYDAY CLUBHOUSE SLICE-OF-LIFE BANTER (NEVER REPETITIVE!) ──
  scripts.push({
    id: 'life_cafeteria',
    topicTag: '클럽하우스 일상 · 구내식당',
    openingLines: [
      '감독님, 오늘 구내식당 점심 메뉴 보셨어요? 닭가슴살 샐러드 옆에 토마토 파스타 냄새가 너무 좋더라고요.',
      '훈련 강도가 높아서 그런지 벌써 배에서 꼬르륵 소리가 납니다, 하하.',
    ],
    choices: [
      {
        id: 'cafe_pasta',
        label: '운동량 많을 땐 파스타 든든히 먹어둬야 후반에 안 지치지!',
        toneTag: '유쾌',
        replyLines: [
          '감독님 허락 떨어졌으니 오늘 탄수화물 걱정 없이 한 접시 꽉 채워 먹겠습니다! ㅋㅋ',
        ],
      },
      {
        id: 'cafe_diet',
        label: '경기 전엔 식단 관리가 반이야. 디저트만 살짝 참아보자.',
        toneTag: '관리',
        replyLines: [
          '으악, 딱 들켰네요! 초코 무스는 승리한 날 보상으로 아껴두겠습니다!',
        ],
      },
    ],
  });

  if (casualBuddy) {
    scripts.push({
      id: 'life_crossbar',
      topicTag: '훈련장 뒷이야기 · 크로스바 내기',
      openingLines: [
        `방금 ${casualBuddy.name}랑 훈련 끝나고 크로스바 맞추기 내기했는데, 아슬아슬하게 1cm 차이로 빗나갔지 뭐예요!`,
        '다음 판엔 무조건 제가 이겨서 음료수 받아낼 겁니다.',
      ],
      choices: [
        {
          id: 'crossbar_join',
          label: '오, 나중에 내가 트레이닝복 입고 한 번 참가해도 되나?',
          toneTag: '농담',
          replyLines: [
            `하하! 감독님 킥 실력 소문 들었습니다! ${casualBuddy.name}한테 바로 도전장 넣어둘게요!`,
          ],
        },
        {
          id: 'crossbar_safe',
          label: '분위기 좋은 건 최고지! 대신 햄스트링 안 땡기게 쿨다운 잊지 마.',
          toneTag: '케어',
          replyLines: [
            '네 감독님! 딱 세 번만 더 차보고 바로 스트레칭 들어가겠습니다!',
          ],
        },
      ],
    });

    scripts.push({
      id: 'life_locker_music',
      topicTag: '라커룸 일상 · 플레이리스트',
      openingLines: [
        `요즘 라커룸 스피커를 ${josa(casualBuddy.name, '이/가')} 독점하고 있는데, 은근히 선곡이 좋아서 다들 리듬 타고 있어요.`,
        '감독님은 경기 전에 어떤 스타일의 음악 들으시는 편이에요?',
      ],
      choices: [
        {
          id: 'music_hype',
          label: '경기 직전엔 심장 뛰는 업템포 비트가 최고지!',
          toneTag: '공감',
          replyLines: [
            '오! 감독님도 텐션 올리는 스타일이시군요! 다음 원정 버스에서도 신나는 곡 틀어놓겠습니다!',
          ],
        },
        {
          id: 'music_calm',
          label: '나는 조용히 전술 구상할 수 있는 차분한 음악을 선호해.',
          toneTag: '취향',
          replyLines: [
            '역시 지략가다운 취향이시네요! 감독실 문 앞에서는 볼륨 살짝 줄여두겠습니다, 하하.',
          ],
        },
      ],
    });
  }

  scripts.push({
    id: 'life_boots',
    topicTag: '장비 점검 · 새 축구화',
    openingLines: [
      '오늘 새로 받은 축구화 길들이고 있는데, 발볼 착화감이 생각보다 꽤 편하네요!',
      '새 신발 신고 첫 경기에서 좋은 장면 하나 꼭 만들어 보고 싶습니다.',
    ],
    choices: [
      {
        id: 'boots_blister',
        label: '새 축구화는 뒤꿈치 물집 잡히기 쉬우니 테이핑 꼼꼼히 해.',
        toneTag: '세심',
        replyLines: [
          '역시 감독님은 디테일까지 다 챙겨주시네요! 의무실 들러서 스포츠 테이프 감고 뛰겠습니다.',
        ],
      },
      {
        id: 'boots_cool',
        label: '색감 깔끔하네! 그 축구화로 멋진 활약 기대할게.',
        toneTag: '칭찬',
        replyLines: [
          '감사합니다! 이 축구화가 이번 시즌 행운의 부적이 됐으면 좋겠네요!',
        ],
      },
    ],
  });

  scripts.push({
    id: 'life_coffee',
    topicTag: '클럽하우스 일상 · 커피 타임',
    openingLines: [
      '아침에 출근하자마자 클럽하우스 로비에서 나는 원두 향이 참 좋더라고요.',
      '감독님도 오전에 늘 커피 한 잔 하시면서 전술 노트 정리하시죠?',
    ],
    choices: [
      {
        id: 'coffee_yes',
        label: '맞아, 아침 커피 한 잔 마셔야 머리가 딱 맑아지더라고.',
        toneTag: '공감',
        replyLines: [
          '하하, 감독님 책상 위 머그컵이 늘 비어 있질 않더라고요. 너무 과로하진 마세요!',
        ],
      },
      {
        id: 'coffee_tea',
        label: '요즘은 컨디션 때문에 물이나 따뜻한 차도 자주 마셔.',
        toneTag: '일상',
        replyLines: [
          '오, 저도 경기 전날엔 수면 질 챙기려고 캐모마일 차로 바꿔 마시고 있습니다!',
        ],
      },
    ],
  });

  scripts.push({
    id: 'life_fans',
    topicTag: '팬 서비스 · 출근길',
    openingLines: [
      '아까 훈련장 정문 앞에서 어린 팬이 우리 구단 유니폼 입고 손을 흔들어 주더라고요.',
      '그런 모습 볼 때마다 프로 선수로서 더 멋진 경기를 보여줘야겠다는 책임감이 듭니다.',
    ],
    choices: [
      {
        id: 'fans_sign',
        label: '훈련 끝나고 퇴근할 때 잠깐 들러서 사인해 주면 평생 기억할 거야.',
        toneTag: '따뜻함',
        replyLines: [
          '당연하죠! 아까 들어가면서 꼭 끝나고 다시 나오겠다고 약속하고 왔습니다!',
        ],
      },
      {
        id: 'fans_win',
        label: '팬들에게 최고의 선물은 결국 경기장에서의 승리야. 힘내자!',
        toneTag: '승부욕',
        replyLines: [
          '맞습니다! 다음 홈경기에서 팬분들 활짝 웃게 해드리겠습니다!',
        ],
      },
    ],
  });

  scripts.push({
    id: 'life_shuttle_run',
    topicTag: '피지컬 세션 · 체력 훈련',
    openingLines: [
      '어휴, 오늘 피지컬 코치님 셔틀런 프로그램 진짜 만만치 않던데요? 다리가 후들후들합니다.',
      '그래도 같이 뛰면서 서로 파이팅 외치니까 끝까지 완주할 수 있었어요.',
    ],
    choices: [
      {
        id: 'run_late',
        label: '후반 80분 이후에 한 발 더 뛰는 팀이 결국 승점을 가져가.',
        toneTag: '철학',
        replyLines: [
          '그 말 들으니 힘들었던 게 다 납득이 되네요! 후반 막판 역전골 만들 체력, 확실히 쌓아두겠습니다!',
        ],
      },
      {
        id: 'run_ice',
        label: '고생 많았어! 라커룸 아이스 배스에 다리 푹 담그고 회복해.',
        toneTag: '회복',
        replyLines: [
          '안 그래도 냉탕 들어갈 준비 중이었습니다! 회복 잘해서 내일도 쌩쌩하게 나오겠습니다!',
        ],
      },
    ],
  });

  if (weather === 'rain') {
    scripts.push({
      id: 'life_rainy_turf',
      topicTag: '우중 훈련 · 잔디 컨디션',
      openingLines: [
        '오늘 비가 와서 그런지 야외 잔디가 평소보다 훨씬 매끄럽고 패스 속도가 빨라졌어요!',
        '스파이크 스터드 긴 걸로 바꿔 신어야 덜 미끄러질 것 같습니다.',
      ],
      choices: [
        {
          id: 'rain_shot',
          label: '수중전엔 낮고 빠른 땅볼 패스랑 중거리 슛이 치명적이지.',
          toneTag: '전술 팁',
          replyLines: [
            '오, 공이 바운드되면서 더 빨라지니까요! 오늘 훈련 때 낮게 깔아 차는 연습 해볼게요!',
          ],
        },
        {
          id: 'rain_safe',
          label: '미끄러져서 발목 꺾이지 않게 방향 전환할 때 특히 조심해.',
          toneTag: '부상 예방',
          replyLines: [
            '알겠습니다 감독님! 웜업 5분 더 길게 잡고 안전하게 소화하겠습니다.',
          ],
        },
      ],
    });
  }

  if (timeOfDay === 'night') {
    scripts.push({
      id: 'life_night_lights',
      topicTag: '야간 훈련 · 조명탑 분위기',
      openingLines: [
        '해 지고 나서 서치라이트 켜진 잔디 위에 서 있으면 꼭 유럽 빅매치 직전 같은 기분이 들어요.',
        '밤공기가 선선해서 그런지 호흡도 평소보다 훨씬 편하네요!',
      ],
      choices: [
        {
          id: 'night_focus',
          label: '야간전 특유의 몰입감 그대로 다음 경기까지 이어가자!',
          toneTag: '집중',
          replyLines: [
            '네! 조명 아래서 팬들 함성 들을 생각하니까 벌써 가슴이 뜁니다!',
          ],
        },
        {
          id: 'night_sleep',
          label: '야간 훈련 끝나고 나면 흥분 가라앉히고 숙면 취하는 게 중요해.',
          toneTag: '컨디션',
          replyLines: [
            '따뜻한 물로 샤워하고 바로 푹 자서 내일 최상 컨디션 만들겠습니다!',
          ],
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
