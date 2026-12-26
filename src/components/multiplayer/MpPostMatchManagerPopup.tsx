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
  getManagerAvatarHiResRects,
  MANAGER_AVATAR_CENTER_X,
  PixelManagerAvatar,
  resolveManagerPalette,
} from '../common/PixelManagerAvatar';
import { MANAGER_RIG_DOT } from '../../engine/clubhouseManagerRig';
import { clubNameBesideManager } from '../../utils/distinctClubNames';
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
      `저기 ${oppManager}께도 박수 한 번 보내 주시죠!`,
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
      `땅 친다고 실축이 골로 바뀌진 않습니다! 억울하면 한 판 더 하시죠!`,
      `${myManager}, 잔디 구멍 나겠습니다! 승부차기 연습은 하고 오신 거죠?`,
      ...when(goals === 0, `골도 없이 두 시간을 버티셨네요. 승부차기만 아니었으면 비길 뻔했습니다!`),
    ];
  }

  if (outcome === 'LOSS') {
    return [
      `${myManager}, 잔디 구멍 나겠습니다! 전술판 거꾸로 들고 계신 건 아니죠?`,
      `드래프트 운 탓하기 없기입니다. 다음 판에 다시 얘기하시죠!`,
      `땅 친다고 들어간 골이 취소되진 않습니다! 억울하면 재대결 버튼 누르시죠!`,
      `${myManager}, 냉수 한 잔 마시고 전술 다시 짜오세요!`,
      ...when(
        margin >= 3,
        `${oppGoals}:${myGoals}, 이 점수 맞습니까? 하이라이트는 꼭 저장해 두세요!`,
        `연습 경기인 줄 알았습니다! 골 넣기 참 편했습니다.`,
        `우리 ${oppClubName} 공격수들은 몸도 덜 풀렸는데 경기가 끝나 버렸네요.`,
      ),
      ...when(
        margin === 2,
        `두 골이면 꽤 큰 차이입니다. 포메이션부터 다시 보고 오시죠!`,
        `두 번째 골 장면은 저도 다시 보고 싶네요. ${myManager}께는 안 보여 드릴게요!`,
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
    ...when(goals > 0 && goals < 4, `넣을 만큼 넣고 막을 만큼 막았습니다. 한 판 더 해서 끝냅시다!`),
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

const LOSER_W = 80;
const LOSER_H = 66;
/** the turf he ends up on */
const LOSER_TURF_Y = 57;
/** rows of the avatar's art above his folded legs, and as many rows of the scene */
const KNEELING_ART_ROWS = 66;
const KNEELING_ROWS = KNEELING_ART_ROWS * MANAGER_RIG_DOT;

/** each fall is the loser's own avatar in a pose of its own: upright on his knees, or laid flat on the grass */
const LOSER_LOOK: Record<
  MpPostMatchSceneMeta['loserMotion'],
  { expression: ManagerExpressionId; pose: ManagerPoseId; facing: 'front' | 'back'; flat: boolean }
> = {
  turf_pound: { expression: 'crying_wail', pose: 'default', facing: 'front', flat: false },
  kneel_wail: { expression: 'crying_wail', pose: 'hands_on_head_despair', facing: 'front', flat: false },
  flat_soul_out: { expression: 'dizzy_shock', pose: 'arms_up_cheer', facing: 'front', flat: true },
  otl_faceplant: { expression: 'crying_wail', pose: 'arms_up_cheer', facing: 'back', flat: true },
};

type Dot = readonly [x: number, y: number, w: number, h: number, fill: string];

const LOSER_PROPS: Record<MpPostMatchSceneMeta['loserMotion'], readonly Dot[]> = {
  // both fists have just hit the grass, tears in front of his knees
  turf_pound: [
    [21, 52, 3, 1, '#fbbf24'], [22, 48, 2, 2, '#fde68a'], [16, 50, 2, 2, '#2f7552'], [18, 55, 3, 1, '#fbbf24'],
    [56, 52, 3, 1, '#fbbf24'], [56, 48, 2, 2, '#fde68a'], [62, 50, 2, 2, '#2f7552'], [59, 55, 3, 1, '#fbbf24'],
    [27, 62, 26, 2, '#4f97c4'], [32, 62, 13, 1, '#a9d6ee'],
  ],
  // the tactics board in two halves, one on each side
  kneel_wail: [
    [2, 49, 15, 11, '#0f172a'], [3, 50, 13, 9, '#e2e8f0'], [5, 52, 3, 2, '#ef4444'], [10, 55, 3, 2, '#0ea5e9'], [14, 51, 2, 3, '#0f172a'],
    [63, 49, 15, 11, '#0f172a'], [64, 50, 13, 9, '#e2e8f0'], [70, 52, 3, 2, '#0ea5e9'], [66, 55, 3, 2, '#ef4444'], [64, 51, 2, 3, '#0f172a'],
  ],
  // the soul leaving
  flat_soul_out: [
    [17, 4, 10, 10, '#e0f2fe'], [15, 7, 14, 7, '#bae6fd'], [18, 14, 7, 3, '#7dd3fc'], [20, 17, 3, 3, '#7dd3fc'], [19, 21, 2, 2, '#38bdf8'],
    [18, 8, 2, 2, '#0f172a'], [24, 8, 2, 2, '#0f172a'], [21, 11, 2, 2, '#0f172a'],
  ],
  // a cloud of his own, and a puddle around the face
  otl_faceplant: [
    [12, 3, 20, 6, '#475569'], [15, 1, 11, 4, '#64748b'], [14, 9, 1, 3, '#38bdf8'], [20, 10, 1, 3, '#38bdf8'], [27, 9, 1, 3, '#38bdf8'],
    [9, 35, 28, 29, '#3f7fa8'], [5, 40, 36, 19, '#3f7fa8'], [13, 62, 17, 1, '#a9d6ee'], [6, 54, 1, 4, '#a9d6ee'],
  ],
};

/** The loser after the whistle: the very avatar of the lobby and the dugout, dot for dot, brought to the ground. */
export function PixelDefeatedManagerMotionSvg({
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
  const { flat, ...look } = LOSER_LOOK[motion];
  const { bottomMain } = resolveManagerPalette(avatar, clubPrimaryColor, clubSecondaryColor);
  const { rects } = getManagerAvatarHiResRects({ avatar, clubPrimaryColor, clubSecondaryColor, ...look });
  const props = LOSER_PROPS[motion].map(([x, y, w, h, fill], idx) => (
    <rect key={idx} x={x} y={y} width={w} height={h} fill={fill} />
  ));
  return (
    <svg
      width={width}
      height={Math.round((width * LOSER_H) / LOSER_W)}
      viewBox={`0 0 ${LOSER_W} ${LOSER_H}`}
      shapeRendering="crispEdges"
      className="pixel-crisp select-none"
      aria-label="진 감독"
    >
      <rect x={2} y={flat ? 34 : LOSER_TURF_Y - 4} width={76} height={flat ? 31 : 12} fill="#0f291e" />
      <rect x={4} y={flat ? 34 : LOSER_TURF_Y - 4} width={72} height={1} fill="#1f5b43" />
      {motion === 'otl_faceplant' && props}
      {!flat && (
        <>
          <path d={`M27 ${LOSER_TURF_Y - 5}h26v1h1v7h-1v1h-12v-1h-2v1h-12v-1h-1v-7h1z`} fill="#141016" />
          <rect x={27} y={LOSER_TURF_Y - 4} width={12} height={7} fill={bottomMain} />
          <rect x={41} y={LOSER_TURF_Y - 4} width={12} height={7} fill={bottomMain} />
        </>
      )}
      {/* standing art down to the hips, over the folded legs; or the whole man on the grass, head to the left */}
      <g transform={`${flat ? `translate(9 ${46 + MANAGER_AVATAR_CENTER_X * MANAGER_RIG_DOT}) rotate(-90)` : `translate(${40 - MANAGER_AVATAR_CENTER_X * MANAGER_RIG_DOT} ${LOSER_TURF_Y - KNEELING_ROWS})`} scale(${MANAGER_RIG_DOT})`}>
        {rects
          .filter((r) => flat || r.y < KNEELING_ART_ROWS)
          .map((r, idx) => (
            <rect key={idx} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
          ))}
      </g>
      {motion !== 'otl_faceplant' && props}
    </svg>
  );
}

function ManagerStage({ row, caption, children }: { row: MpRoomPlayerRow; caption?: string; children: ReactNode }) {
  return (
    <figure className="min-w-0 rounded-lg bg-canvas p-2 text-center">
      <div className="flex h-28 items-center justify-center overflow-hidden rounded-md bg-panel">{children}</div>
      <figcaption className="mt-2 space-y-0.5">
        <strong className="block break-keep text-xs font-black leading-tight text-white">{formatManagerTitle(row.nickname)}</strong>
        <span className="block break-keep text-[11px] leading-tight text-slate-400">{caption ?? clubNameBesideManager(row.club_profile.name, row.nickname)}</span>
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
                <span className="min-w-0 break-keep text-xs font-extrabold leading-tight text-white">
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
                <span className="min-w-0 break-keep text-xs font-extrabold leading-tight text-white">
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
                className={`min-w-0 break-keep ${
                  outcome === 'WIN'
                    ? 'text-emerald-300'
                    : outcome === 'LOSS'
                      ? 'text-rose-300'
                      : 'text-amber-300'
                }`}
              >
                {speakerRow.club_profile.name.startsWith(speakerRow.nickname)
                  ? speakerRow.club_profile.name
                  : `${speakerRow.club_profile.name} · ${formatManagerTitle(speakerRow.nickname)}`}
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
