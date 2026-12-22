import {
  MessageSquareQuote,
  Trophy,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import type { ManagerAvatarConfig } from '../../types/game';
import { DEFAULT_MANAGER_AVATAR } from '../../types/game';
import type { MatchResult } from '../../types/league';
import type { MpRoomPlayerRow } from '../../types/multiplayer';
import { JerseySvg } from '../common/JerseySvg';
import { pickSeededIndex, pickUiRandomIndex } from '../../utils/uiRandom';
import {
  type ManagerExpressionId,
  type ManagerPoseId,
  PixelManagerAvatar,
  resolveManagerPalette,
} from '../common/PixelManagerAvatar';
import { formatManagerTitle } from '../../utils/managerTitle';

export type MpMatchOutcome = 'WIN' | 'LOSS' | 'DRAW';

export type MpPostMatchSceneVariantId =
  | 'trophy_vs_turf_pound'
  | 'shades_vs_kneel_wail'
  | 'fireworks_vs_flat_soul'
  | 'crown_vs_otl_faceplant';

export interface MpPostMatchSceneMeta {
  id: MpPostMatchSceneVariantId;
  winnerCaption: string;
  loserCaption: string;
  winnerExpression: ManagerExpressionId;
  winnerPose: ManagerPoseId;
  loserMotion: 'turf_pound' | 'kneel_wail' | 'flat_soul_out' | 'otl_faceplant';
}

export const MP_POST_MATCH_SCENES: MpPostMatchSceneMeta[] = [
  {
    id: 'trophy_vs_turf_pound',
    winnerCaption: '두 팔 번쩍',
    loserCaption: '잔디 치며 오열',
    winnerExpression: 'cheer_grin',
    winnerPose: 'arms_up_cheer',
    loserMotion: 'turf_pound',
  },
  {
    id: 'shades_vs_kneel_wail',
    winnerCaption: '선글라스에 팔짱',
    loserCaption: '전술판 반으로 쪼갬',
    winnerExpression: 'cool_shades',
    winnerPose: 'arms_crossed_smug',
    loserMotion: 'kneel_wail',
  },
  {
    id: 'fireworks_vs_flat_soul',
    winnerCaption: '어퍼컷 세리머니',
    loserCaption: '대자로 뻗음',
    winnerExpression: 'smug_wink',
    winnerPose: 'fist_pump',
    loserMotion: 'flat_soul_out',
  },
  {
    id: 'crown_vs_otl_faceplant',
    winnerCaption: '두 팔 들고 만세',
    loserCaption: '땅에 얼굴 묻음',
    winnerExpression: 'cheer_grin',
    winnerPose: 'arms_up_cheer',
    loserMotion: 'otl_faceplant',
  },
];

export function buildPostMatchDialoguePool(params: {
  outcome: MpMatchOutcome;
  myNickname: string;
  myClubName: string;
  oppNickname: string;
  oppClubName: string;
  myGoals: number;
  oppGoals: number;
  decidedByPenalties?: boolean;
}): string[] {
  const {
    outcome,
    myNickname,
    myClubName,
    oppNickname,
    oppClubName,
    myGoals,
    oppGoals,
    decidedByPenalties,
  } = params;

  const oppManager = `${formatManagerTitle(oppNickname)}님`;
  const myManager = `${formatManagerTitle(myNickname)}님`;
  const margin = Math.abs(myGoals - oppGoals);
  const goals = myGoals + oppGoals;
  // v12.91 every line has to be true of the score it is said about
  const when = (fits: boolean, ...lines: string[]) => (fits ? lines : []);

  if (outcome === 'WIN' && decidedByPenalties) {
    return [
      `마지막 키커가 걸어갈 때 저는 눈 감고 있었습니다. 뜨니까 이겨 있더군요!`,
      `승부차기도 실력입니다. ${oppManager}, 이건 인정하셔야죠.`,
      `120분을 버티고 마지막에 웃은 건 우리 ${myClubName}입니다!`,
      `${oppManager}, 다음엔 승부차기 전에 끝냅시다. 심장이 남아나질 않아요.`,
      `키커 순서 적은 종이는 액자에 넣어 두겠습니다.`,
      ...when(goals === 0, `골은 안 났지만 이긴 건 이긴 겁니다. 승부차기까지 갈 줄은 저도 몰랐네요.`),
      ...when(goals >= 4, `${goals}골을 주고받고도 승부차기라니. 관중석은 본전 뽑았습니다!`),
    ];
  }

  if (outcome === 'WIN') {
    return [
      `오늘 밤 주인공은 우리 ${myClubName}입니다!`,
      `${oppManager}, 전술판은 저한테 두고 가세요. 공부 좀 하겠습니다.`,
      `저기 잔디 치고 계신 ${oppManager}께 박수 한 번 부탁드립니다!`,
      `선수들이 경기 전에 약속한 그대로 해줬습니다. 저는 박수만 쳤네요.`,
      ...when(
        margin >= 3,
        `${myGoals}:${oppGoals}, 다시 읽어도 기분 좋은 점수네요!`,
        `${oppClubName} 수비진이 우리 공격수 등번호만 외우다 갔습니다!`,
        `${oppManager}, 수업료는 ${margin}골 차로 받겠습니다!`,
      ),
      ...when(
        margin === 2,
        `두 골 차면 할 말 없으시죠? ${oppManager}, 다음엔 포메이션 바꿔서 오세요.`,
        `두 번째 골 들어갈 때 ${oppManager} 표정을 봤어야 했는데요!`,
      ),
      ...when(
        margin === 1,
        `한 골이면 충분합니다. 나머지는 버티는 재미죠!`,
        `종료 휘슬 듣고 다리가 풀렸습니다. 그래도 이긴 건 우리입니다!`,
      ),
      ...when(oppGoals === 0, `무실점입니다. 우리 골키퍼 장갑은 빨지 않아도 되겠어요.`),
      ...when(oppGoals >= 2, `${oppGoals}골이나 내준 건 비밀로 해 주세요. 더 넣었으니까요!`),
    ];
  }

  if (outcome === 'LOSS' && decidedByPenalties) {
    // a shootout loss: no line about an easy game or a pure tactical gap
    return [
      `승부차기에서 떨리는 게 여기까지 보였습니다! 키커 순서는 직접 정하신 거죠?`,
      `끝까지 버틴 건 인정합니다. 마지막 키커는 우리 ${oppClubName} 쪽이 더 강심장이었네요!`,
      `땅 친다고 실축이 골로 바뀌진 않습니다! 억울하면 리매치로 설욕해 보시죠!`,
      `${myManager}, 잔디 구멍 나겠습니다! 승부차기 연습은 하고 오신 거죠?`,
      ...when(goals === 0, `골도 없이 두 시간을 버티셨네요. 승부차기만 아니었으면 말이죠!`),
    ];
  }

  if (outcome === 'LOSS') {
    return [
      `${myManager}, 잔디 구멍 나겠습니다! 전술판 거꾸로 들고 계신 건 아니죠?`,
      `드래프트 운 탓하기 없기입니다. 다음 판에 다시 얘기하시죠!`,
      `땅 친다고 들어간 골이 취소되진 않습니다! 억울하면 리매치로 설욕해 보시죠!`,
      `${myManager}, 냉수 한 잔 마시고 전술 다시 짜오세요!`,
      ...when(
        margin >= 3,
        `${oppGoals}:${myGoals}, 이 점수 맞습니까? 하이라이트는 꼭 저장해 두세요!`,
        `연습 경기인 줄 알았습니다! 골 넣기 참 편했습니다.`,
        `우리 ${oppClubName} 공격수들은 몸도 덜 풀렸는데 경기가 끝나 버렸네요.`,
      ),
      ...when(
        margin === 2,
        `두 골이면 꽤 큰 차이입니다. 바로 재대결 버튼 누를 용기는 있으신가요?`,
        `두 번째 골 장면은 저도 다시 보고 싶네요. ${myManager}은 안 보셔도 됩니다!`,
      ),
      ...when(
        margin === 1,
        `아깝죠? 그 한 골이 원래 제일 멉니다!`,
        `한 골 차라 변명거리는 많으시겠네요. 들어 드리겠습니다!`,
      ),
      ...when(myGoals === 0, `${myClubName} 공격진은 우리 골키퍼랑 인사는 하고 가셨나요?`),
      ...when(myGoals >= 2, `${myGoals}골 넣고도 지는 건 저도 못 해본 경험입니다!`),
    ];
  }

  return [
    `${oppManager}, 이건 끝난 게 아닙니다. 다음 판에서 결판을 냅시다!`,
    `${myClubName} vs ${oppClubName}, 비긴 채로 자려니 잠이 안 오겠는데요.`,
    ...when(goals === 0, `골이 없었네요. 골키퍼 둘만 신난 밤입니다.`, `0:0도 수비는 만점입니다. 바로 한 판 더 하시죠!`),
    ...when(goals >= 4, `${goals}골이나 나왔는데 비겼습니다. 수비 얘기는 서로 하지 맙시다!`, `이렇게 넣고도 못 이기다니, 감독 둘 다 반성문 써야겠습니다.`),
    ...when(goals > 0 && goals < 4, `넣을 만큼 넣고 막을 만큼 막았습니다. 바로 재대결로 끝장을 봅시다!`),
  ];
}

export function pickPostMatchDialogue(
  pool: string[],
  seedText?: string,
  offset = 0,
): string {
  if (pool.length === 0) return '';
  if (!seedText) {
    return pool[pickUiRandomIndex(pool.length)];
  }
  let hash = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  const idx = (hash + Math.max(0, offset)) % pool.length;
  return pool[idx];
}

/**
 * Renders the Losing Custom Manager in 4 hilarious full-body defeated pixel-art motions
 * (1: Turf-pounding on hands & knees, 2: Kneeling wail + snapped tactic board,
 *  3: Laid out flat on back with ghost soul escaping, 4: OTL face-planted in tears)
 * using the manager's exact custom skin tone, hair color/bald gleam, and outfit colors!
 */
function PixelDefeatedManagerMotionSvg({
  avatar,
  clubPrimaryColor,
  clubSecondaryColor,
  motion,
  width = 128,
}: {
  avatar?: Partial<ManagerAvatarConfig> | null;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  motion: MpPostMatchSceneMeta['loserMotion'];
  width?: number;
}) {
  const pal = resolveManagerPalette(
    avatar,
    clubPrimaryColor,
    clubSecondaryColor,
  );
  const { cfg, skin, hair, topMain, topShade, bottomMain, shoeMain } = pal;
  const isBald = cfg.hairStyle === 'bald' || cfg.hairStyle === 'shaved';
  const O = '#141016';

  const W = 44;
  const H = 36;
  const pixels: (string | null)[][] = Array.from({ length: H }, () =>
    Array<string | null>(W).fill(null),
  );

  const px = (x: number, y: number, color: string) => {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      pixels[y][x] = color;
    }
  };

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        px(x + dx, y + dy, color);
      }
    }
  };

  // Pitch turf strip at bottom (y=30..34)
  rect(2, 31, 40, 3, '#0f291e');
  rect(4, 31, 36, 1, '#10b981');

  if (motion === 'turf_pound') {
    // =======================================================================
    // MOTION 1: ON HANDS & KNEES POUNDING THE TURF (엎드려 땅 치며 오열)
    // =======================================================================
    // Dark storm cloud & rain drops overhead (y=2..11)
    rect(12, 2, 16, 4, '#334155');
    rect(10, 3, 20, 3, '#475569');
    rect(14, 1, 10, 2, '#64748b');
    px(13, 8, '#38bdf8');
    px(13, 9, '#38bdf8');
    px(19, 7, '#38bdf8');
    px(19, 8, '#38bdf8');
    px(25, 8, '#38bdf8');
    px(25, 9, '#38bdf8');

    // Tear puddle on the turf under face (x=6..15, y=30..32)
    rect(6, 30, 10, 2, '#38bdf8');
    rect(8, 30, 6, 1, '#bae6fd');

    // Horizontal torso on all fours (x=17..29, y=20..26)
    rect(17, 19, 13, 1, O);
    rect(17, 20, 12, 6, topMain);
    rect(18, 24, 11, 2, topShade);
    rect(17, 26, 12, 1, O);

    // Kneeling legs & shoes at right (x=28..38, y=23..31)
    rect(28, 22, 7, 5, bottomMain);
    rect(29, 27, 6, 4, bottomMain);
    rect(28, 30, 6, 1, O);
    rect(35, 25, 3, 6, shoeMain);
    rect(35, 24, 3, 1, O);

    // Back supporting arm planted on turf (x=17..19, y=26..31)
    rect(17, 26, 3, 3, topMain);
    rect(17, 29, 3, 2, skin.base);

    // Lowered head facing down toward turf (x=7..17, y=17..27)
    rect(8, 17, 9, 9, skin.base);
    rect(7, 18, 10, 7, skin.base);
    rect(8, 16, 9, 1, O);
    rect(7, 17, 1, 8, O);
    rect(8, 26, 9, 1, O);

    // Hair / Bald crown / Cap on top-left of lowered head
    if (isBald) {
      rect(9, 17, 7, 3, skin.base);
      rect(10, 18, 2, 1, '#ffffff');
    } else if (cfg.hairStyle === 'cap') {
      rect(7, 16, 10, 5, clubPrimaryColor);
      rect(8, 17, 8, 2, clubSecondaryColor);
      rect(6, 20, 4, 2, '#141a24');
    } else {
      rect(7, 16, 10, 5, hair.base);
      rect(9, 17, 6, 2, hair.highlight);
      rect(7, 18, 3, 6, hair.base);
      if (
        cfg.hairStyle === 'long_wave' ||
        cfg.hairStyle === 'ponytail' ||
        cfg.hairStyle === 'twintail' ||
        cfg.hairStyle === 'half_up' ||
        cfg.hairStyle === 'braid' ||
        cfg.hairStyle === 'long_tied'
      ) {
        rect(14, 16, 6, 4, hair.base);
      }
    }

    // Crying face & waterfall tears pouring straight into the turf puddle!
    rect(10, 22, 3, 1, O); // shut crying eye
    rect(10, 23, 2, 7, '#38bdf8'); // tear stream 1
    px(11, 25, '#bae6fd');
    rect(14, 23, 2, 7, '#38bdf8'); // tear stream 2
    rect(12, 24, 2, 2, '#881337'); // wailing mouth

    // Raised/slamming left arm & fist pounding the ground! (x=3..8, y=22..30)
    rect(5, 23, 3, 4, topMain);
    rect(3, 27, 4, 3, skin.base);
    rect(3, 26, 4, 1, O);
    rect(3, 30, 4, 1, O);

    // Turf impact shockwaves & flying grass tufts around slamming fist!
    px(1, 27, '#fbbf24');
    px(2, 26, '#fde68a');
    px(1, 29, '#10b981');
    px(8, 28, '#fbbf24');
    px(9, 27, '#fde68a');
    px(2, 24, '#f43f5e');
    px(3, 23, '#f43f5e');
  } else if (motion === 'kneel_wail') {
    // =======================================================================
    // MOTION 2: KNEELING HEAD-CLUTCH WAIL + SNAPPED TACTIC BOARD (무릎 꿇고 절규)
    // =======================================================================
    // Purple gloom lines overhead (x=14..26, y=1..5)
    rect(14, 1, 1, 4, '#a855f7');
    rect(18, 2, 1, 4, '#9333ea');
    rect(22, 1, 1, 4, '#a855f7');
    rect(26, 2, 1, 4, '#9333ea');

    // Head (x=14..25, y=7..17)
    rect(14, 7, 12, 10, skin.base);
    rect(14, 6, 12, 1, O);
    rect(13, 8, 1, 8, O);
    rect(26, 8, 1, 8, O);
    rect(15, 17, 10, 1, O);

    if (isBald) {
      rect(16, 8, 3, 1, '#ffffff');
    } else {
      rect(14, 6, 12, 4, hair.base);
      rect(16, 7, 8, 1, hair.highlight);
    }

    // Crying eyes + sideways fountain tears shooting left & right!
    rect(16, 12, 3, 1, O);
    rect(21, 12, 3, 1, O);
    // Fountain tear arcs
    rect(9, 12, 5, 2, '#38bdf8');
    rect(7, 14, 3, 4, '#38bdf8');
    rect(26, 12, 5, 2, '#38bdf8');
    rect(30, 14, 3, 4, '#38bdf8');
    // Wailing mouth
    rect(18, 14, 4, 2, '#881337');
    rect(18, 14, 4, 1, '#ffffff');

    // Both hands clutching sides of head (x=11..13 & x=26..28, y=9..18)
    rect(11, 12, 2, 7, topMain);
    rect(11, 9, 2, 3, skin.base);
    rect(27, 12, 2, 7, topMain);
    rect(27, 9, 2, 3, skin.base);

    // Torso (x=14..25, y=18..26)
    rect(14, 18, 12, 8, topMain);
    rect(19, 18, 2, 6, clubSecondaryColor);

    // Folded kneeling legs on the turf (x=12..27, y=26..31)
    rect(12, 26, 16, 4, bottomMain);
    rect(11, 29, 3, 2, shoeMain);
    rect(26, 29, 3, 2, shoeMain);

    // Broken tactic board snapped in two on the grass (x=31..41, y=27..31)
    rect(31, 27, 4, 4, '#e2e8f0');
    rect(32, 28, 2, 2, '#0f172a');
    rect(37, 28, 4, 3, '#e2e8f0');
    rect(38, 29, 2, 1, '#ef4444');
  } else if (motion === 'flat_soul_out') {
    // =======================================================================
    // MOTION 3: LAID FLAT ON BACK ON GRASS + GHOST SOUL FLOATING OUT (영혼 가출)
    // =======================================================================
    // Floating translucent white/cyan pixel ghost soul rising above body! (x=18..27, y=2..14)
    rect(20, 3, 6, 7, '#e0f2fe');
    rect(19, 5, 8, 5, '#bae6fd');
    rect(21, 10, 4, 3, '#7dd3fc');
    px(22, 13, '#7dd3fc');
    px(23, 15, '#38bdf8');
    // Soul eyes
    px(21, 6, '#0f172a');
    px(24, 6, '#0f172a');
    rect(22, 8, 2, 1, '#0f172a');

    // Manager lying flat horizontally on back on the pitch (x=6..38, y=22..31)
    // Head on left (x=6..15, y=21..30)
    rect(7, 21, 9, 9, skin.base);
    rect(6, 22, 1, 7, O);
    rect(7, 20, 9, 1, O);
    rect(7, 30, 9, 1, O);

    if (isBald) {
      rect(7, 22, 3, 7, skin.base);
      px(8, 23, '#ffffff');
    } else {
      rect(6, 21, 4, 9, hair.base);
      rect(7, 20, 6, 2, hair.base);
    }

    // Dizzy X-eyes & open gasping mouth facing up
    px(11, 23, O);
    px(13, 23, O);
    px(12, 24, O);
    px(11, 25, O);
    px(13, 25, O);
    rect(14, 24, 2, 3, '#881337');

    // Horizontal torso on back (x=16..28, y=23..30)
    rect(16, 23, 12, 7, topMain);
    rect(16, 22, 12, 1, O);
    rect(16, 30, 12, 1, O);
    // Arms splayed flat
    rect(18, 28, 8, 2, topShade);
    rect(25, 28, 2, 2, skin.base);

    // Legs & shoes pointing up at right (x=28..38, y=24..30)
    rect(28, 24, 7, 6, bottomMain);
    rect(28, 23, 7, 1, O);
    rect(35, 22, 3, 8, shoeMain);
    rect(35, 21, 3, 1, O);
  } else {
    // =======================================================================
    // MOTION 4: OTL FACE-PLANTED ON THE TURF (땅에 얼굴 파묻고 좌절 OTL)
    // =======================================================================
    // Despair lightning & dark cloud overhead (x=14..28, y=2..10)
    rect(15, 2, 12, 4, '#1e1b4b');
    rect(13, 3, 16, 3, '#312e81');
    px(20, 7, '#facc15');
    px(19, 8, '#facc15');
    px(20, 9, '#facc15');
    px(19, 10, '#facc15');

    // Face planted flat on the grass (x=7..16, y=23..31)
    rect(7, 30, 11, 2, '#38bdf8'); // tear puddle
    rect(8, 23, 8, 7, skin.base);
    rect(8, 22, 8, 1, O);
    if (!isBald) {
      rect(8, 22, 8, 4, hair.base);
      rect(9, 23, 5, 1, hair.highlight);
    } else {
      rect(10, 23, 2, 1, '#ffffff');
    }
    // Hands planted flat beside head (x=5..8, y=29..31)
    rect(5, 29, 3, 2, skin.base);

    // Arched back / torso sloping upward toward hips (x=16..28, y=18..27)
    rect(16, 20, 6, 7, topMain);
    rect(21, 18, 8, 8, topMain);
    rect(16, 19, 6, 1, O);
    rect(21, 17, 8, 1, O);
    // Arms reaching down to ground
    rect(14, 24, 3, 6, topShade);

    // Bent kneeling legs & shoes at right (x=28..37, y=20..31)
    rect(28, 20, 5, 10, bottomMain);
    rect(33, 28, 4, 3, shoeMain);
    rect(28, 30, 9, 1, O);
  }

  const rects: { x: number; y: number; w: number; fill: string }[] = [];
  for (let y = 0; y < H; y += 1) {
    let x = 0;
    while (x < W) {
      const col = pixels[y][x];
      if (!col) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < W && pixels[y][x + w] === col) {
        w += 1;
      }
      rects.push({ x, y, w, fill: col });
      x += w;
    }
  }

  return (
    <svg
      width={width}
      height={Math.round((width * H) / W)}
      viewBox={`0 0 ${W} ${H}`}
      shapeRendering="crispEdges"
      className="pixel-crisp select-none"
      aria-label="패장 좌절 도트 모션"
    >
      {rects.map((r, idx) => (
        <rect
          key={idx}
          x={r.x}
          y={r.y}
          width={r.w}
          height={1}
          fill={r.fill}
        />
      ))}
    </svg>
  );
}

function ManagerStage({ row, caption, children }: { row: MpRoomPlayerRow; caption?: string; children: ReactNode }) {
  return (
    <figure className="min-w-0 rounded-lg bg-canvas p-2 text-center">
      <div className="flex h-28 items-center justify-center overflow-hidden rounded-md bg-panel">{children}</div>
      <figcaption className="mt-2 space-y-0.5">
        <strong className="block truncate text-xs font-black text-white">{formatManagerTitle(row.nickname)}</strong>
        <span className="block truncate text-[11px] text-slate-400">{caption ?? row.club_profile.name}</span>
      </figcaption>
    </figure>
  );
}

interface MpPostMatchManagerPopupProps {
  matchId: string;
  outcome: MpMatchOutcome;
  isHost?: boolean;
  myRow: MpRoomPlayerRow;
  oppRow: MpRoomPlayerRow;
  myGoals: number;
  oppGoals: number;
  finalResult: MatchResult;
  seriesSummaryText: string;
  onClose: () => void;
}

export function resolveMpPostMatchPenScores(params: {
  finalResult: MatchResult;
  isHost?: boolean;
  mySeat: number;
  oppSeat: number;
}): { myPenScore: number | null; oppPenScore: number | null } {
  const pen = params.finalResult.extraTime?.penalties;
  if (!pen) return { myPenScore: null, oppPenScore: null };
  const viewerIsHost =
    params.isHost !== undefined ? params.isHost : params.mySeat < params.oppSeat;
  const myTeamId = viewerIsHost ? 'mp-host' : 'mp-guest';
  const myIsHome = params.finalResult.homeTeamId === myTeamId;
  return {
    myPenScore: myIsHome ? pen.homePenGoals : pen.awayPenGoals,
    oppPenScore: myIsHome ? pen.awayPenGoals : pen.homePenGoals,
  };
}

export function MpPostMatchManagerPopup({
  matchId,
  outcome,
  isHost,
  myRow,
  oppRow,
  myGoals,
  oppGoals,
  finalResult,
  seriesSummaryText,
  onClose,
}: MpPostMatchManagerPopupProps) {
  const pen = finalResult.extraTime?.penalties;
  const { myPenScore, oppPenScore } = resolveMpPostMatchPenScores({
    finalResult,
    isHost,
    mySeat: myRow.seat,
    oppSeat: oppRow.seat,
  });

  const pool = buildPostMatchDialoguePool({
    outcome,
    myNickname: myRow.nickname,
    myClubName: myRow.club_profile.name,
    oppNickname: oppRow.nickname,
    oppClubName: oppRow.club_profile.name,
    myGoals,
    oppGoals,
    decidedByPenalties: Boolean(pen),
  });

  // v12.65: the quote and the pixel scene follow the match id, so a reopened popup and both
  // managers see the same pair for the same match.
  const [randomQuote] = useState<string>(() => {
    if (pool.length === 0) return '';
    return pool[pickSeededIndex(pool.length, `${matchId}|${outcome}|quote`)];
  });

  const [randomScene] = useState<MpPostMatchSceneMeta>(() => {
    const idx = pickSeededIndex(MP_POST_MATCH_SCENES.length, `${matchId}|scene`);
    return MP_POST_MATCH_SCENES[idx];
  });

  const winnerRow = outcome === 'LOSS' ? oppRow : myRow;
  const loserRow = outcome === 'LOSS' ? myRow : oppRow;
  const speakerRow = outcome === 'LOSS' ? oppRow : myRow;

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <ModalBodyLock />
      <div
        className={`modal-panel modal-scroll relative w-full max-w-xl overflow-y-auto overflow-x-hidden ${
          outcome === 'WIN'
            ? 'modal-panel--gold'
            : outcome === 'LOSS'
              ? 'modal-panel--crimson'
              : ''
        }`}
      >
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="modal-close absolute top-3 right-3 z-10"
          aria-label="닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="stagger-in p-4 sm:p-6 space-y-4">
          {/* Header Badge & Scoreboard */}
          <div className="flex flex-col items-center text-center space-y-2">
            <span
              className={`inline-flex items-center gap-1.5 px-8 text-sm font-extrabold break-keep ${
                outcome === 'WIN'
                  ? 'text-emerald-300'
                  : outcome === 'LOSS'
                    ? 'text-rose-300'
                    : 'text-amber-300'
              }`}
            >
              {outcome === 'WIN' ? (
                <>
                  <Trophy className="h-3.5 w-3.5 shrink-0" />
                  승리
                </>
              ) : outcome === 'LOSS' ? (
                <>
                  패배
                </>
              ) : (
                <>
                  무승부
                </>
              )}
            </span>

            {/* Scoreboard Strip */}
            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2 sm:gap-3 sm:px-4">
              <div className="flex min-w-0 items-center justify-end gap-1.5">
                <JerseySvg
                  primaryColor={myRow.club_profile.primaryColor}
                  secondaryColor={myRow.club_profile.secondaryColor}
                  pattern={myRow.club_profile.pattern}
                  label={myRow.club_profile.shortName}
                  size={24}
                />
                <span className="min-w-0 truncate text-xs font-extrabold text-white">
                  {myRow.club_profile.name}
                </span>
              </div>

              <div className="font-display text-xl sm:text-2xl font-black text-white tabular-nums px-1.5">
                <span
                  className={
                    outcome === 'WIN' ? 'text-emerald-400' : 'text-white'
                  }
                >
                  {myGoals}
                </span>
                <span className="mx-1 text-slate-500">:</span>
                <span
                  className={
                    outcome === 'LOSS' ? 'text-rose-400' : 'text-white'
                  }
                >
                  {oppGoals}
                </span>
                {pen && myPenScore !== null && oppPenScore !== null && (
                  <div className="text-[10px] font-bold text-amber-300">
                    (PK {myPenScore}:{oppPenScore})
                  </div>
                )}
              </div>

              <div className="flex min-w-0 items-center gap-1.5">
                <span className="min-w-0 truncate text-xs font-extrabold text-white">
                  {oppRow.club_profile.name}
                </span>
                <JerseySvg
                  primaryColor={oppRow.club_profile.primaryColor}
                  secondaryColor={oppRow.club_profile.secondaryColor}
                  pattern={oppRow.club_profile.pattern}
                  label={oppRow.club_profile.shortName}
                  size={24}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {outcome === 'DRAW' ? (
              [myRow, oppRow].map((row) => (
                <ManagerStage key={row.seat} row={row}>
                  <PixelManagerAvatar
                    avatar={row.avatar_json ?? DEFAULT_MANAGER_AVATAR}
                    clubPrimaryColor={row.club_profile.primaryColor}
                    clubSecondaryColor={row.club_profile.secondaryColor}
                    expression="fierce_glare"
                    pose="arms_crossed_smug"
                    size={80}
                  />
                </ManagerStage>
              ))
            ) : (
              <>
                <ManagerStage row={winnerRow} caption={randomScene.winnerCaption}>
                  <PixelManagerAvatar
                    avatar={winnerRow.avatar_json ?? DEFAULT_MANAGER_AVATAR}
                    clubPrimaryColor={winnerRow.club_profile.primaryColor}
                    clubSecondaryColor={winnerRow.club_profile.secondaryColor}
                    expression={randomScene.winnerExpression}
                    pose={randomScene.winnerPose}
                    size={80}
                  />
                </ManagerStage>
                <ManagerStage row={loserRow} caption={randomScene.loserCaption}>
                  <PixelDefeatedManagerMotionSvg
                    avatar={loserRow.avatar_json ?? DEFAULT_MANAGER_AVATAR}
                    clubPrimaryColor={loserRow.club_profile.primaryColor}
                    clubSecondaryColor={loserRow.club_profile.secondaryColor}
                    motion={randomScene.loserMotion}
                    width={132}
                  />
                </ManagerStage>
              </>
            )}
          </div>

          {/* Single Random Dialogue Bubble (No manual reroll button) */}
          <div
            className={`relative border-l-2 py-1 pl-3.5 ${
              outcome === 'WIN'
                ? 'border-emerald-400/70'
                : outcome === 'LOSS'
                  ? 'border-rose-500/70'
                  : 'border-amber-400/70'
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-bold">
              <span
                className={`min-w-0 truncate ${
                  outcome === 'WIN'
                    ? 'text-emerald-300'
                    : outcome === 'LOSS'
                      ? 'text-rose-300'
                      : 'text-amber-300'
                }`}
              >
                {speakerRow.club_profile.name} · {formatManagerTitle(speakerRow.nickname)}
              </span>
              <span className="max-w-[55%] shrink-0 truncate text-[11px] text-slate-400 tabular-nums">
                {seriesSummaryText}
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <p className="text-sm font-bold leading-relaxed text-white break-keep">
                “{randomQuote}”
              </p>
            </div>
          </div>

          {/* Primary Action */}
          <button
            id="mp-close-postmatch-popup-btn"
            type="button"
            onClick={onClose}
            className="btn-primary w-full whitespace-normal break-keep px-3 py-3 text-sm"
          >
            경기 리포트 보기
          </button>
        </div>
      </div>
    </div>
  );
}
