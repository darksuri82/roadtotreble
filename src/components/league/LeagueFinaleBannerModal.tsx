import { AlertTriangle, Trophy } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useModalEscape } from '../../hooks/useTabSwipeAndKeys';
import type { UserClubProfile } from '../../types/game';
import type { Club, LeagueId, StandingRow } from '../../types/league';
import { JerseySvg } from '../common/JerseySvg';
import {
  getLeagueTrophyVariant,
  PixelTrophySvg,
} from '../common/PixelTrophySvg';

interface LeagueFinaleBannerModalProps {
  leagueId: LeagueId;
  leagueName: string;
  totalRounds: number;
  totalTeams: number;
  uclSpots: number;
  relegationSpots: number;
  userClub: UserClubProfile | Club;
  userStanding: StandingRow;
  finalRank: number;
  canEnterUcl?: boolean;
  storyNoUclReason?: string | null;
  onEnterUcl?: () => void;
  onClose: () => void;
}

export function getLeagueTrophyDisplayName(leagueId: LeagueId): string {
  switch (leagueId) {
    case 'epl':
      return '프리미어리그 크라운 트로피';
    case 'laliga':
      return '라리가 챔피언십 트로피';
    case 'seriea':
      return '세리에 A 스쿠데토 트로피';
    case 'bundesliga':
      return '분데스리가 마이스터샬레';
    case 'ligue1':
      return '리그 1 헥사고알 트로피';
  }
}

export function LeagueFinaleBannerModal({
  leagueId,
  leagueName,
  totalRounds,
  totalTeams,
  uclSpots,
  relegationSpots,
  userClub,
  userStanding,
  finalRank,
  canEnterUcl = false,
  storyNoUclReason = null,
  onEnterUcl,
  onClose,
}: LeagueFinaleBannerModalProps) {
  useBodyScrollLock(true);
  useModalEscape(onClose);
  const isChampion = finalRank === 1;
  const isUclSpot = finalRank >= 2 && finalRank <= uclSpots;
  const relegationStartRank = totalTeams - relegationSpots + 1;
  const isRelegated = finalRank >= relegationStartRank;

  const gd = userStanding.goalsFor - userStanding.goalsAgainst;
  const gdLabel = gd > 0 ? `+${gd}` : `${gd}`;
  const trophyName = getLeagueTrophyDisplayName(leagueId);

  const containerThemeCls = isChampion
    ? 'modal-panel--gold'
    : isUclSpot
      ? 'border-sky-500/40'
      : isRelegated
        ? 'modal-panel--crimson'
        : '';

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className={`modal-panel modal-panel--ceremony modal-scroll relative w-full max-w-lg overflow-y-auto overflow-x-hidden p-5 sm:p-6 text-center ${containerThemeCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top status line */}
        <div className="flex items-center justify-center gap-2">
          <span
            className={`break-keep text-[11px] font-bold tabular-nums ${
              isChampion
                ? 'text-amber-300'
                : isUclSpot
                  ? 'text-sky-300'
                  : isRelegated
                    ? 'text-rose-300'
                    : 'text-emerald-300'
            }`}
          >
            {isChampion ? (
              <>
                {leagueName} {totalRounds}R 최종 우승!
              </>
            ) : isUclSpot ? (
              <>
                {leagueName} {totalRounds}R 종료 · TOP {uclSpots}
              </>
            ) : isRelegated ? (
              <>
                {leagueName} {totalRounds}R 종료 · 하위 {relegationSpots}팀 강등권
              </>
            ) : (
              <>
                {leagueName} {totalRounds}R 정규 시즌 완주
              </>
            )}
          </span>
        </div>

        {/* Center Visual Icon / Pixel Trophy */}
        <div className="my-4 flex flex-col items-center justify-center">
          {isChampion ? (
            <div className="relative flex flex-col items-center">
              <div className="sheen-sweep flex items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/10 p-3.5">
                <PixelTrophySvg
                  variant={getLeagueTrophyVariant(leagueId)}
                  size={84}
                  animate
                />
              </div>
              <span className="mt-2 break-keep text-[11px] font-bold text-amber-200">
                {trophyName} 획득
              </span>
            </div>
          ) : isUclSpot ? (
            <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-sky-400/45 bg-sky-500/12">
              <Trophy className="h-10 w-10 text-sky-300" />
            </div>
          ) : isRelegated ? (
            <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10">
              <AlertTriangle className="h-10 w-10 text-rose-400" />
            </div>
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-line-strong bg-canvas">
              <JerseySvg
                primaryColor={userClub.primaryColor}
                secondaryColor={userClub.secondaryColor}
                pattern={userClub.pattern}
                label={userClub.shortName}
                size={52}
              />
            </div>
          )}
        </div>

        {/* Headline Verdict */}
        <div className="space-y-1">
          <div className="flex min-w-0 items-center justify-center gap-2 text-xs font-bold text-slate-300">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: userClub.primaryColor }}
            />
            <span className="min-w-0 truncate">{userClub.name}</span>
          </div>

          <h2
            className={`font-display break-keep text-2xl sm:text-3xl font-black tracking-tight ${
              isChampion
                ? 'text-amber-300'
                : isUclSpot
                  ? 'text-sky-300'
                  : isRelegated
                    ? 'text-rose-300'
                    : 'text-white'
            }`}
          >
            {isChampion
              ? `👑 ${leagueName} 챔피언! (최종 1위)`
              : isUclSpot
                ? storyNoUclReason
                  ? `✨ ${leagueName} TOP ${uclSpots} 피니시 (최종 ${finalRank}위)`
                  : `🏆 챔피언스리그 진출! (최종 ${finalRank}위)`
                : isRelegated
                  ? `🔻 강등! (최종 ${finalRank}위)`
                  : `${leagueName} 최종 ${finalRank}위`}
          </h2>

          <p className="break-keep text-xs leading-relaxed text-slate-400">
            {storyNoUclReason
              ? isChampion
                ? `${totalRounds}라운드 대장정 끝에 리그 정상을 차지했습니다! (${storyNoUclReason})`
                : isRelegated
                  ? `${leagueName} 잔류 마지노선(${relegationStartRank - 1}위)을 지키지 못하고 강등권(${relegationStartRank}~${totalTeams}위)으로 시즌을 마감했습니다.`
                  : `${totalRounds}라운드 정규 리그를 최종 ${finalRank}위로 마쳤습니다. (${storyNoUclReason})`
              : isChampion
                ? `${totalRounds}라운드 대장정 끝에 정상을 차지하며 유럽 챔피언스리그 1시드(Pot 1) 자격을 획득했습니다!`
                : isUclSpot
                  ? `치열한 상위권 경쟁을 뚫고 TOP ${uclSpots}에 안착하여 UEFA 챔피언스리그 본선 티켓을 거머쥐었습니다!`
                  : isRelegated
                    ? `${leagueName} 잔류 마지노선(${relegationStartRank - 1}위)을 지키지 못하고 강등권(${relegationStartRank}~${totalTeams}위)으로 시즌을 마감했습니다.`
                    : `${totalRounds}라운드 정규 리그 일정을 모두 마쳤습니다. 아래에서 시즌 최종 성적을 확인하세요.`}
          </p>
        </div>

        {/* 4-Column Pure Regular League Summary Strip (Rank / Record / Points / GD) */}
        <div className="stagger-in mt-5 grid grid-cols-4 divide-x divide-line rounded-lg border border-line bg-canvas py-3 text-center tabular-nums">
          <div>
            <div className="whitespace-nowrap text-[10px] font-bold text-slate-400">최종 순위</div>
            <div
              className={`mt-0.5 font-display text-xl font-black ${
                isChampion
                  ? 'text-amber-300'
                  : isUclSpot
                    ? 'text-sky-300'
                    : isRelegated
                      ? 'text-rose-300'
                      : 'text-white'
              }`}
            >
              {finalRank}위
            </div>
            <div className="text-[9px] text-slate-500">/ {totalTeams}팀</div>
          </div>

          <div>
            <div className="whitespace-nowrap text-[10px] font-bold text-slate-400">최종 전적</div>
            <div className="mt-0.5 whitespace-nowrap font-display text-[13px] sm:text-lg font-extrabold leading-7 text-white">
              {userStanding.won}승 {userStanding.drawn}무 {userStanding.lost}패
            </div>
            <div className="text-[9px] text-slate-500">
              {userStanding.played}경기
            </div>
          </div>

          <div>
            <div className="whitespace-nowrap text-[10px] font-bold text-slate-400">정규 승점</div>
            <div className="mt-0.5 font-display text-xl font-black text-emerald-300">
              {userStanding.points}
            </div>
            <div className="text-[9px] text-slate-500">PTS</div>
          </div>

          <div>
            <div className="whitespace-nowrap text-[10px] font-bold text-slate-400">득실차</div>
            <div
              className={`mt-0.5 font-display text-xl font-black ${
                gd > 0
                  ? 'text-sky-300'
                  : gd < 0
                    ? 'text-rose-300'
                    : 'text-slate-200'
              }`}
            >
              {gdLabel}
            </div>
            <div className="text-[9px] text-slate-500">
              {userStanding.goalsFor}득 {userStanding.goalsAgainst}실
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col sm:flex-row-reverse items-center justify-center gap-2.5">
          {canEnterUcl && onEnterUcl && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEnterUcl();
              }}
              className={`w-full sm:w-auto px-5 py-3 text-xs ${
                isChampion
                  ? 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-400 font-extrabold text-slate-950 transition-colors duration-150 hover:bg-amber-300 cursor-pointer'
                  : 'btn-primary'
              }`}
            >
              챔피언스리그(UCL) 바로 진입 →
            </button>
          )}
          <button
            id="close-league-finale-banner-btn"
            type="button"
            onClick={onClose}
            className={`w-full sm:w-auto px-5 py-3 text-xs ${
              canEnterUcl && onEnterUcl
                ? 'btn-ghost'
                : isChampion
                  ? 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-400 font-extrabold text-slate-950 transition-colors duration-150 hover:bg-amber-300 cursor-pointer'
                  : 'btn-primary'
            }`}
          >
            시즌 결과 및 상세 결산 보기
          </button>
        </div>
      </div>
    </div>
  );
}
