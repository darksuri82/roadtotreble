import { Trophy, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { DomesticCupState } from '../../types/cup';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import type { Club, LeagueId } from '../../types/league';
import { USER_CLUB_ID } from '../../engine/matchEngine';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import {
  getDomesticCupTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';
import { formatManagerTitle } from '../../utils/managerTitle';

interface CupChampionModalProps {
  cup: DomesticCupState;
  leagueId: LeagueId;
  userClub: UserClubProfile;
  managerName: string;
  managerAvatar: ManagerAvatarConfig;
  clubsById: Record<string, Club>;
  onClose: () => void;
}

export function CupChampionModal({
  cup,
  leagueId,
  userClub,
  managerName,
  managerAvatar,
  clubsById,
  onClose,
}: CupChampionModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const finalNode = cup.rounds.final[0];
  const finalResult = finalNode?.result;
  const oppId =
    finalNode?.homeTeamId === USER_CLUB_ID
      ? finalNode.awayTeamId
      : finalNode?.homeTeamId;
  const oppClub = oppId ? clubsById[oppId] : null;

  let finalScoreText = '';
  if (finalResult) {
    const isHome = finalResult.homeTeamId === USER_CLUB_ID;
    const ug = isHome ? finalResult.homeGoals : finalResult.awayGoals;
    const og = isHome ? finalResult.awayGoals : finalResult.homeGoals;
    const pen = finalResult.extraTime?.penalties;
    if (pen) {
      const up = isHome ? pen.homePenGoals : pen.awayPenGoals;
      const op = isHome ? pen.awayPenGoals : pen.homePenGoals;
      finalScoreText = `${ug} - ${og} (승부차기 ${up}-${op})`;
    } else if (finalResult.extraTime) {
      finalScoreText = `${ug} - ${og} (연장)`;
    } else {
      finalScoreText = `${ug} - ${og}`;
    }
  }

  const trophyVariant = getDomesticCupTrophyVariant(leagueId);

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="modal-panel modal-panel--ceremony modal-panel--gold modal-scroll relative w-full max-w-lg overflow-y-auto overflow-x-hidden p-5 text-center sm:p-8">
        <button
          type="button"
          onClick={onClose}
          className="modal-close absolute right-3 top-3 z-10"
          aria-label="닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="stagger-in relative">
          <div className="text-[11px] font-bold text-amber-300">
            {cup.meta.name}
          </div>

          <h2 className="font-display mt-2 break-keep text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {cup.meta.koreanName} 우승
          </h2>
          <p className="mt-1 break-keep text-xs text-slate-400">
            16강부터 결승까지 네 경기를 모두 넘었습니다.
          </p>

          {/* Center Pixel Trophy + Manager Avatar Showcase */}
          <div className="mt-6 flex items-end justify-center gap-1.5 sm:gap-5">
            <div className="flex flex-col items-center">
              <div className="rounded-lg border border-line bg-canvas p-2 sm:p-2.5">
                <PixelManagerAvatar
                  avatar={managerAvatar}
                  clubPrimaryColor={userClub.primaryColor}
                  clubSecondaryColor={userClub.secondaryColor}
                  size={64}
                />
              </div>
              <span className="mt-1.5 max-w-[82px] sm:max-w-[92px] truncate text-[11px] font-bold text-slate-300">
                {formatManagerTitle(managerName)}
              </span>
            </div>

            <div className="relative flex flex-col items-center">
              <div className="sheen-sweep rounded-lg border border-amber-400/30 bg-amber-500/10 px-1 py-4 sm:px-6">
                <PixelTrophySvg variant={trophyVariant} size={96} animate />
              </div>
            </div>

            <div className="flex flex-col items-center">
              <div className="flex h-[94px] w-[76px] items-center justify-center rounded-lg border border-line bg-canvas p-2 sm:w-[84px] sm:p-2.5">
                <JerseySvg
                  primaryColor={userClub.primaryColor}
                  secondaryColor={userClub.secondaryColor}
                  pattern={userClub.pattern}
                  label={userClub.shortName}
                  size={56}
                />
              </div>
              <span className="mt-1.5 max-w-[82px] sm:max-w-[92px] truncate text-[11px] font-bold text-emerald-300">
                {userClub.name}
              </span>
            </div>
          </div>

          {/* Final Match Recap */}
          {oppClub && finalScoreText && (
            <div className="mt-6 border-y border-line px-2 py-3">
              <div className="text-[11px] font-semibold text-slate-500">
                결승 스코어
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-sm font-bold text-white">
                <span className="whitespace-nowrap text-emerald-300">{userClub.shortName}</span>
                <span className="font-display whitespace-nowrap text-lg tabular-nums text-amber-300">
                  {finalScoreText}
                </span>
                <span className="min-w-0 truncate font-semibold text-slate-400">
                  {oppClub.name}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 transition-colors duration-150 hover:bg-amber-300"
          >
            <Trophy className="h-4 w-4" />
            트로피 들어 올리기
          </button>
        </div>
      </div>
    </div>
  );
}
