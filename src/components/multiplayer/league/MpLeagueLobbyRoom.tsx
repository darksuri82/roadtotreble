import {
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  LogOut,
  Palette,
  Play,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LEAGUES } from '../../../engine/dataLoader';
import { buildInviteUrl, DEFAULT_MP_LEAGUE_POOL } from '../../../services/multiplayerService';
import type { ManagerAvatarConfig, UserClubProfile } from '../../../types/game';
import type { LeagueId } from '../../../types/league';
import {
  MP_LEAGUE_MAX_PLAYERS,
  MP_LEAGUE_TURN_SEC_OPTIONS,
  normalizeMpLeagueSettings,
} from '../../../types/mpLeague';
import type { MpLeagueSettings } from '../../../types/mpLeague';
import type { MpRoomSettings, MpRoomSnapshot } from '../../../types/multiplayer';
import { JerseySvg } from '../../common/JerseySvg';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import { MpProfileCustomizerModal } from '../MpProfileCustomizerModal';
import { LEAGUE_SHORT_LABELS } from '../../../data/leagueShortLabels';

const LEAGUE_SHORT = LEAGUE_SHORT_LABELS;

interface MpLeagueLobbyRoomProps {
  snapshot: MpRoomSnapshot;
  playerId: string;
  nickname: string;
  avatar: ManagerAvatarConfig;
  clubProfile: UserClubProfile;
  onlinePlayerIds: string[];
  connectionStatus: 'connecting' | 'connected' | 'reconnecting';
  busy: boolean;
  errorMsg: string | null;
  onUpdateSettings: (settings: MpRoomSettings) => void;
  onApplyCustomProfile: (payload: {
    nickname: string;
    avatar: ManagerAvatarConfig;
    clubProfile: UserClubProfile;
  }) => void;
  onToggleReady: (nextReady: boolean) => void;
  onStart: () => void;
  onLeaveRoom: () => void;
}

export function MpLeagueLobbyRoom({
  snapshot,
  playerId,
  nickname,
  avatar,
  clubProfile,
  onlinePlayerIds,
  connectionStatus,
  busy,
  errorMsg,
  onUpdateSettings,
  onApplyCustomProfile,
  onToggleReady,
  onStart,
  onLeaveRoom,
}: MpLeagueLobbyRoomProps) {
  const { room, players } = snapshot;
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);

  const isHost = room.host_player_id === playerId;
  const myPlayer = players.find((p) => p.player_id === playerId) ?? null;
  const hostLeft = !isHost && !players.some((p) => p.player_id === room.host_player_id);
  const league: MpLeagueSettings = normalizeMpLeagueSettings(room.settings.league);
  const pool = room.settings.draftLeaguePool?.length
    ? room.settings.draftLeaguePool
    : DEFAULT_MP_LEAGUE_POOL;
  const guests = players.filter((p) => p.player_id !== room.host_player_id);
  const canStart = players.length >= 2 && guests.every((p) => p.is_ready);
  const seats = Array.from({ length: MP_LEAGUE_MAX_PLAYERS }, (_, i) => players[i] ?? null);

  const patchLeague = (changes: Partial<MpLeagueSettings>) => {
    if (!isHost) return;
    const nextLeague = { ...league, ...changes };
    if (
      nextLeague.leagueId === league.leagueId &&
      nextLeague.uclEnabled === league.uclEnabled &&
      nextLeague.turnSec === league.turnSec &&
      nextLeague.maxPlayers === league.maxPlayers &&
      nextLeague.autoMs === league.autoMs
    ) {
      return;
    }
    onUpdateSettings({ ...room.settings, league: nextLeague });
  };

  const togglePool = (id: LeagueId) => {
    if (!isHost) return;
    if (pool.includes(id) && pool.length <= 1) return;
    const next = pool.includes(id)
      ? pool.filter((x) => x !== id)
      : [...pool, id];
    onUpdateSettings({ ...room.settings, draftLeaguePool: next, league });
  };

  const copyTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const copy = async (type: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback copy (a blocked clipboard would otherwise say "copied" with nothing in it)
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(type);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(null);
    }, 1800);
  };

  const chipCls = (active: boolean) =>
    `min-h-9 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
      active
        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
        : 'border-line bg-raised text-slate-500'
    } ${isHost ? 'cursor-pointer hover:border-emerald-400/60' : 'cursor-default'}`;

  return (
    <div className="mx-auto max-w-4xl px-3 py-4 sm:px-5 sm:py-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="hud-title hud-title--sky text-base whitespace-nowrap">
            멀티 리그 로비
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
              connectionStatus === 'connected'
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {connectionStatus === 'connected' ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            {connectionStatus === 'connected'
              ? '실시간'
              : connectionStatus === 'reconnecting'
                ? '다시 연결 중'
                : '연결 중'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomizerOpen(true)}
            className="min-h-9 btn-ghost px-3 py-1.5 text-xs border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"
          >
            <Palette className="w-3.5 h-3.5" />
            감독 · 구단 커스텀
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-9 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong px-3 py-1.5 text-xs font-bold text-slate-300 transition-colors duration-150 hover:border-rose-500/40 hover:text-rose-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            방 나가기
          </button>
        </div>
      </div>

      {customizerOpen && (
        <MpProfileCustomizerModal
          initialNickname={myPlayer?.nickname ?? nickname}
          initialAvatar={myPlayer?.avatar_json ?? avatar}
          initialClubProfile={myPlayer?.club_profile ?? clubProfile}
          onApply={onApplyCustomProfile}
          onClose={() => setCustomizerOpen(false)}
        />
      )}

      <div className="rounded-lg border border-line bg-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="hud-eyebrow">
            초대 코드
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-black tracking-[0.25em] text-white tabular-nums">
            {room.code}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copy('code', room.code)}
            className="btn-ghost px-3.5 py-2 text-xs"
          >
            {copied === 'code' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
            {copied === 'code' ? '코드 복사됨' : '코드 복사'}
          </button>
          <button
            type="button"
            onClick={() => void copy('link', buildInviteUrl(room.code))}
            className="btn-ghost px-3.5 py-2 text-xs border-sky-400/40 text-sky-200 hover:bg-sky-500/10"
          >
            {copied === 'link' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-slate-400" />
            )}
            {copied === 'link' ? '링크 복사됨' : '초대 링크 복사'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 px-3.5 py-2.5 text-xs font-bold text-rose-200">
          {errorMsg}
        </div>
      )}

      {hostLeft && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs font-bold text-amber-200 break-keep">
          방장이 방을 나갔습니다. 다시 들어오기를 기다리거나 방을 나가 새로 만드세요.
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {seats.map((player, idx) => {
          const isHostSeat = player?.player_id === room.host_player_id;
          const isMe = player?.player_id === playerId;
          const online = player ? onlinePlayerIds.includes(player.player_id) : false;
          return (
            <div
              key={player?.player_id ?? `empty-${idx}`}
              className={`rounded-lg border p-3.5 ${
                isMe ? 'border-emerald-500/40 bg-raised' : 'border-line bg-panel'
              }`}
            >
              {player ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-11 w-10 items-center justify-center rounded-lg bg-canvas shrink-0">
                      <PixelManagerAvatar
                        avatar={player.avatar_json}
                        clubPrimaryColor={player.club_profile.primaryColor}
                        clubSecondaryColor={player.club_profile.secondaryColor}
                        size={32}
                      />
                    </div>
                    <JerseySvg
                      primaryColor={player.club_profile.primaryColor}
                      secondaryColor={player.club_profile.secondaryColor}
                      pattern={player.club_profile.pattern}
                      label={player.club_profile.shortName}
                      size={32}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 truncate text-sm font-extrabold text-white">
                        {isHostSeat && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        <span className="truncate">{player.nickname}</span>
                        {isMe && (
                          <span className="hud-chip shrink-0 border-emerald-500/40 bg-emerald-500/12 text-emerald-300">
                            내 팀
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-400">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            online ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        {player.club_profile.name}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                      isHostSeat
                        ? 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                        : player.is_ready
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                          : 'border-line text-slate-500'
                    }`}
                  >
                    {isHostSeat ? '방장' : player.is_ready ? '준비 완료' : '대기 중'}
                  </span>
                </div>
              ) : (
                <div className="flex h-11 items-center justify-center rounded-md border border-dashed border-line-strong text-xs font-bold text-slate-500">
                  빈 자리
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="hud-title text-sm">리그 설정</span>
          <span className="text-[10px] font-bold text-slate-400">
            {isHost ? '방장만 변경 가능' : '방장이 정합니다'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400">진행 리그</div>
          <div className="flex flex-wrap gap-1.5">
            {LEAGUES.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={!isHost}
                onClick={() => patchLeague({ leagueId: l.id })}
                className={chipCls(league.leagueId === l.id)}
              >
                {LEAGUE_SHORT[l.id]} · {l.totalRounds}R
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400">선수를 뽑을 리그</div>
          <div className="flex flex-wrap gap-1.5">
            {LEAGUES.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={!isHost}
                onClick={() => togglePool(l.id)}
                className={chipCls(pool.includes(l.id))}
              >
                {LEAGUE_SHORT[l.id]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isHost}
            onClick={() => patchLeague({ uclEnabled: !league.uclEnabled })}
            className={`min-h-9 rounded-lg border px-3 py-1 text-[11px] font-bold transition-colors ${
              league.uclEnabled
                ? 'border-sky-400/45 bg-sky-500/12 text-sky-200'
                : 'border-line bg-raised text-slate-500'
            } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
          >
            챔피언스리그: {league.uclEnabled ? '켬' : '끔'}
          </button>
          <div className="flex items-center gap-1 rounded-lg bg-canvas px-2">
            <span className="text-[11px] font-bold text-slate-400">지명 시간</span>
            {MP_LEAGUE_TURN_SEC_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                disabled={!isHost}
                onClick={() => patchLeague({ turnSec: sec })}
                className={`min-h-9 rounded px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  league.turnSec === sec
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-500'
                } ${isHost ? 'cursor-pointer hover:text-slate-300' : 'cursor-default'}`}
              >
                {sec}초
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        {isHost ? (
          <button
            id="mpl-start-btn"
            type="button"
            disabled={busy || !canStart}
            onClick={onStart}
            className="btn-primary w-full sm:w-auto gap-2 px-6 py-3 text-sm"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            {players.length < 2
              ? '친구가 들어오면 시작'
              : !canStart
                ? '모두 준비하면 시작'
                : `멀티 리그 시작 (${players.length}명)`}
          </button>
        ) : (
          <button
            id="mpl-toggle-ready-btn"
            type="button"
            disabled={busy || !myPlayer}
            onClick={() => onToggleReady(!myPlayer?.is_ready)}
            className={`w-full sm:w-auto gap-2 px-6 py-3 text-sm ${
              myPlayer?.is_ready ? 'btn-ghost' : 'btn-primary'
            }`}
          >
            <Check className="w-4 h-4" />
            {myPlayer?.is_ready ? '준비 취소' : '준비 완료'}
          </button>
        )}
      </div>
    </div>
  );
}
