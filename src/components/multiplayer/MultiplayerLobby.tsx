import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  LogOut,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Swords,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LEAGUES } from '../../engine/dataLoader';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import {
  buildInviteUrl,
  DEFAULT_MP_LEAGUE_POOL,
  sanitizeRoomCode,
} from '../../services/multiplayerService';
import type { ManagerAvatarConfig, UserClubProfile } from '../../types/game';
import type { LeagueId } from '../../types/league';
import { normalizeMpLeagueSettings } from '../../types/mpLeague';
import type {
  MpRoomMode,
  MpRoomSettings,
  MpRoomSnapshot,
} from '../../types/multiplayer';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { MpLeagueLobbyRoom } from './league/MpLeagueLobbyRoom';
import { MpProfileCustomizerModal } from './MpProfileCustomizerModal';
import { LEAGUE_SHORT_LABELS } from '../../data/leagueShortLabels';

const LEAGUE_OPTIONS: { id: LeagueId; shortLabel: string; count: number }[] =
  LEAGUES.map((l) => ({
    id: l.id,
    shortLabel: LEAGUE_SHORT_LABELS[l.id],
    count: l.clubs.length,
  }));

interface MultiplayerLobbyProps {
  playerId: string;
  nickname: string;
  onChangeNickname: (next: string) => void;
  avatar: ManagerAvatarConfig;
  clubProfile: UserClubProfile;
  snapshot: MpRoomSnapshot | null;
  onlinePlayerIds: string[];
  connectionStatus: 'connecting' | 'connected' | 'reconnecting';
  busy: boolean;
  errorMsg: string | null;
  savedReconnectCode: string | null;
  initialJoinCode: string;
  onCreateRoom: (mode: MpRoomMode, settings: MpRoomSettings) => void;
  onJoinRoom: (code: string) => void;
  onUpdateSettings: (settings: MpRoomSettings) => void;
  onUpdateCustomProfile?: (payload: {
    nickname: string;
    avatar: ManagerAvatarConfig;
    clubProfile: UserClubProfile;
  }) => void;
  onToggleReady: (nextReady: boolean) => void;
  onStartDraft: () => void;
  onLeaveRoom: () => void;
  onCloseMultiplayer: () => void;
}

export function MultiplayerLobby({
  playerId,
  nickname,
  onChangeNickname,
  avatar,
  clubProfile,
  snapshot,
  onlinePlayerIds,
  connectionStatus,
  busy,
  errorMsg,
  savedReconnectCode,
  initialJoinCode,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onUpdateCustomProfile,
  onToggleReady,
  onStartDraft,
  onLeaveRoom,
  onCloseMultiplayer,
}: MultiplayerLobbyProps) {
  const [selectedMode, setSelectedMode] = useState<MpRoomMode>('1v1_blind_draft');
  const [joinCode, setJoinCode] = useState<string>(sanitizeRoomCode(initialJoinCode));
  const [createPool, setCreatePool] = useState<LeagueId[]>([...DEFAULT_MP_LEAGUE_POOL]);
  const [createKnockout, setCreateKnockout] = useState<boolean>(true);
  const [createLeagueId, setCreateLeagueId] = useState<LeagueId>('epl');
  const [createUcl, setCreateUcl] = useState<boolean>(true);
  const isLeagueMode = selectedMode === 'multi_league';
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState<boolean>(false);

  const toggleCreateLeague = (id: LeagueId) => {
    setCreatePool((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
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

  const handleCopy = async (type: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback copy via prompt-free textarea
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedType(type);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedType(null);
    }, 1800);
  };

  // Graceful fallback if Supabase env vars are missing
  if (!isSupabaseConfigured) {
    return (
      <div className="mx-auto max-w-2xl px-3 py-6 sm:px-5 sm:py-10 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onCloseMultiplayer}
            className="btn-ghost min-h-9 px-3 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            타이틀로
          </button>
        </div>

        <div className="rounded-lg border border-amber-500/35 bg-panel p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="hud-title hud-title--gold text-base">
              멀티플레이 서버에 연결할 수 없습니다
            </h2>
            <p className="text-xs leading-relaxed text-slate-400 break-keep">
              잠시 뒤 다시 들어와 주세요. 싱글플레이는 서버 없이도 됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseMultiplayer}
            className="btn-primary px-5 py-2.5 text-xs"
          >
            싱글플레이로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: Entry Screen (Create Room or Join Room)
  // =========================================================================
  if (!snapshot) {
    return (
      <div className="mx-auto max-w-4xl px-3 py-4 sm:px-5 sm:py-7 space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCloseMultiplayer}
            className="btn-ghost min-h-9 px-3 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            타이틀로
          </button>
          <div className="flex items-center gap-2">
            <span className="hud-title hud-title--sky text-sm whitespace-nowrap">
              멀티플레이 로비
            </span>
          </div>
        </div>

        {/* Saved Reconnect Banner (if player refreshed while in a room) */}
        {savedReconnectCode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/[0.07] px-4 py-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-bold text-emerald-200">
              <RefreshCw className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span className="whitespace-nowrap">진행 중이던 방이 있습니다</span>
              <span className="rounded bg-canvas px-2 py-0.5 font-mono tracking-[0.18em] text-emerald-300">
                {savedReconnectCode}
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => onJoinRoom(savedReconnectCode)}
              className="btn-ghost border-emerald-500/50 min-h-9 bg-raised enabled:hover:bg-hover px-3.5 text-xs text-white"
            >
              다시 들어가기
            </button>
          </div>
        )}

        {/* Mode Selector + Profile Bar */}
        <div className="rounded-lg border border-line bg-panel p-4 space-y-4">
          {/* Extensible Mode Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSelectedMode('1v1_blind_draft')}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 sm:px-3.5 py-2.5 sm:py-3 text-left transition-colors duration-150 cursor-pointer ${
                selectedMode === '1v1_blind_draft'
                  ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-white'
                  : 'border-line text-slate-400 hover:bg-hover'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold truncate">
                    1대1 블라인드 대전
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                    비공개 드래프트 · 실시간 중계
                  </div>
                </div>
              </div>
            </button>

            <button
              id="mp-mode-league-btn"
              type="button"
              onClick={() => setSelectedMode('multi_league')}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 sm:px-3.5 py-2.5 sm:py-3 text-left transition-colors duration-150 cursor-pointer ${
                isLeagueMode
                  ? 'border-sky-400/55 bg-sky-500/[0.08] text-white'
                  : 'border-line text-slate-400 hover:bg-hover'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold truncate">
                    멀티 리그
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                    2~4명 · 리그 · UCL
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Manager Profile Strip */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 border-t border-line pt-4">
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex h-10 w-9 items-center justify-center rounded-md bg-canvas">
                <PixelManagerAvatar
                  avatar={avatar}
                  clubPrimaryColor={clubProfile.primaryColor}
                  clubSecondaryColor={clubProfile.secondaryColor}
                  size={30}
                />
              </div>
              <JerseySvg
                primaryColor={clubProfile.primaryColor}
                secondaryColor={clubProfile.secondaryColor}
                pattern={clubProfile.pattern}
                label={clubProfile.shortName}
                size={30}
              />
            </div>

            <div className="flex-1 min-w-[140px]">
              <label
                htmlFor="mp-nickname-input"
                className="block text-[10px] font-bold text-slate-400 mb-1 truncate"
              >
                감독 닉네임 · {clubProfile.name} ({clubProfile.shortName})
              </label>
              <input
                id="mp-nickname-input"
                type="text"
                maxLength={14}
                value={nickname}
                onChange={(e) => onChangeNickname(e.target.value)}
                placeholder="감독 이름 입력"
                className="h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-xs font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus:border-emerald-500/60"
              />
            </div>

            <button
              id="mp-open-customizer-btn"
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="btn-ghost border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 w-full sm:w-auto h-9 px-3 text-xs shrink-0"
            >
              <Palette className="h-3.5 w-3.5 text-emerald-400" />
              감독 · 구단 커스텀
            </button>
          </div>
        </div>

        {customizerOpen && (
          <MpProfileCustomizerModal
            initialNickname={nickname}
            initialAvatar={avatar}
            initialClubProfile={clubProfile}
            onApply={(payload) => {
              onChangeNickname(payload.nickname);
              onUpdateCustomProfile?.(payload);
            }}
            onClose={() => setCustomizerOpen(false)}
          />
        )}

        {errorMsg && (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs font-bold text-rose-200 break-keep">
            {errorMsg}
          </div>
        )}

        {/* Two Action Cards: Create vs Join */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {/* Create Room */}
          <div className="rounded-lg border border-line bg-panel p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="hud-title text-sm">
                  방 만들기
                </h3>
                <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                  들어간 뒤에도 변경 가능
                </span>
              </div>

              {/* Draft Pool Multi-select */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-300">선수를 뽑을 리그</span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {createPool.length}/5 리그
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LEAGUE_OPTIONS.map((lg) => {
                    const active = createPool.includes(lg.id);
                    return (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => toggleCreateLeague(lg.id)}
                        className={`min-h-9 rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          active
                            ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-emerald-200'
                            : 'border-line text-slate-500 hover:bg-hover hover:text-slate-300'
                        }`}
                      >
                        {lg.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isLeagueMode ? (
                <>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-300">진행 리그</div>
                    <div className="flex flex-wrap gap-1.5">
                      {LEAGUE_OPTIONS.map((lg) => (
                        <button
                          key={lg.id}
                          type="button"
                          onClick={() => setCreateLeagueId(lg.id)}
                          className={`min-h-9 rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                            createLeagueId === lg.id
                              ? 'border-sky-400/55 bg-sky-500/12 text-sky-200'
                              : 'border-line text-slate-500 hover:bg-hover hover:text-slate-300'
                          }`}
                        >
                          {lg.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                    <span className="text-[11px] font-bold text-slate-300">챔피언스리그</span>
                    <button
                      type="button"
                      onClick={() => setCreateUcl((v) => !v)}
                      className={`min-h-9 min-w-12 shrink-0 rounded-md px-2.5 py-1 text-[11px] font-extrabold tabular-nums transition-colors duration-150 cursor-pointer ${
                        createUcl
                          ? 'bg-sky-500/15 text-sky-300 border border-sky-400/40'
                          : 'text-slate-400 border border-line-strong'
                      }`}
                    >
                      {createUcl ? '켬' : '끔'}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="text-[11px] font-bold text-slate-300 break-keep">
                    90분에 비기면 연장 · 승부차기
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreateKnockout((v) => !v)}
                    className={`min-h-9 min-w-12 shrink-0 rounded-md px-2.5 py-1 text-[11px] font-extrabold tabular-nums transition-colors duration-150 cursor-pointer ${
                      createKnockout
                        ? 'bg-emerald-500/[0.07] text-emerald-300 border border-emerald-500/60'
                        : 'text-slate-400 border border-line-strong'
                    }`}
                  >
                    {createKnockout ? '켬' : '끔'}
                  </button>
                </div>
              )}
            </div>

            <button
              id="mp-create-room-btn"
              type="button"
              disabled={busy || createPool.length === 0}
              onClick={() =>
                onCreateRoom(selectedMode, {
                  draftLeaguePool: createPool,
                  knockoutRules: createKnockout,
                  draftGeneration: 1,
                  matchNumber: 1,
                  ...(isLeagueMode
                    ? {
                        league: normalizeMpLeagueSettings({
                          leagueId: createLeagueId,
                          uclEnabled: createUcl,
                        }),
                      }
                    : {}),
                })
              }
              className="btn-primary w-full gap-2 py-3 text-sm"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              방 만들기
            </button>
          </div>

          {/* Join by Code */}
          <div className="rounded-lg border border-line bg-panel p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="hud-title hud-title--sky text-sm">
                  초대 코드로 참가
                </h3>
                <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                  6자리 코드
                </span>
              </div>

              <div className="space-y-2">
                <input
                  id="mp-join-code-input"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && joinCode.length === 6 && !busy) {
                      onJoinRoom(joinCode);
                    }
                  }}
                  placeholder="예: A7K9M2"
                  className="w-full rounded-lg border border-line-strong bg-canvas px-4 py-3 text-center font-mono text-xl font-black tracking-[0.28em] text-white uppercase tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 placeholder:text-slate-600 focus:border-sky-400/60"
                />
              </div>
            </div>

            <button
              id="mp-join-room-btn"
              type="button"
              disabled={busy || joinCode.length !== 6}
              onClick={() => onJoinRoom(joinCode)}
              className="btn-ghost border-sky-400/45 text-sky-200 hover:bg-sky-500/10 w-full gap-2 py-3 text-sm"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Swords className="w-4 h-4" />
              )}
              방 참가하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: Active Lobby Room
  // =========================================================================
  if (snapshot.room.mode === 'multi_league') {
    return (
      <MpLeagueLobbyRoom
        snapshot={snapshot}
        playerId={playerId}
        nickname={nickname}
        avatar={avatar}
        clubProfile={clubProfile}
        onlinePlayerIds={onlinePlayerIds}
        connectionStatus={connectionStatus}
        busy={busy}
        errorMsg={errorMsg}
        onUpdateSettings={onUpdateSettings}
        onApplyCustomProfile={(payload) => {
          onChangeNickname(payload.nickname);
          onUpdateCustomProfile?.(payload);
        }}
        onToggleReady={onToggleReady}
        onStart={onStartDraft}
        onLeaveRoom={onLeaveRoom}
      />
    );
  }

  const { room, players } = snapshot;
  const isHost = room.host_player_id === playerId;
  // v12.91 the host left the lobby (the seat is gone): the guest is told so and keeps the guest seat
  const hostPlayer = players.find((p) => p.player_id === room.host_player_id) ?? null;
  const guestPlayer = players.find((p) => p.player_id !== room.host_player_id) ?? null;
  const hostLeft = !isHost && !hostPlayer;
  const myPlayer = players.find((p) => p.player_id === playerId) ?? null;

  const inviteUrl = buildInviteUrl(room.code);
  const canStartDraft = Boolean(hostPlayer && guestPlayer && guestPlayer.is_ready);

  const handleToggleRoomLeague = (id: LeagueId) => {
    if (!isHost) return;
    const prev = room.settings.draftLeaguePool ?? DEFAULT_MP_LEAGUE_POOL;
    if (prev.includes(id) && prev.length <= 1) return;
    const next = prev.includes(id)
      ? prev.filter((x) => x !== id)
      : [...prev, id];
    onUpdateSettings({ ...room.settings, draftLeaguePool: next });
  };

  const handleToggleRoomKnockout = () => {
    if (!isHost) return;
    onUpdateSettings({
      ...room.settings,
      knockoutRules: !room.settings.knockoutRules,
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-3 py-4 sm:px-5 sm:py-6 space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="hud-title text-sm whitespace-nowrap">
            1대1 블라인드 대전 로비
          </span>
          <span
            className={`hud-chip ${
              connectionStatus === 'connected'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomizerOpen(true)}
            className="btn-ghost border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 min-h-9 px-3 text-xs"
          >
            <Palette className="w-3.5 h-3.5 text-emerald-400" />
            감독 · 구단 커스텀
          </button>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="btn-ghost min-h-9 px-3 text-xs text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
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
          onApply={(payload) => {
            onChangeNickname(payload.nickname);
            onUpdateCustomProfile?.(payload);
          }}
          onClose={() => setCustomizerOpen(false)}
        />
      )}

      {/* Invite Code & 1-Click Share Bar */}
      <div className="rounded-lg border border-line bg-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="hud-eyebrow mb-1">
            초대 코드
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-black leading-none tracking-[0.25em] text-white tabular-nums">
            {room.code}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy('code', room.code)}
            className="btn-ghost px-3.5 py-2 text-xs"
          >
            {copiedType === 'code' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
            {copiedType === 'code' ? '코드 복사됨' : '코드 복사'}
          </button>
          <button
            type="button"
            onClick={() => handleCopy('link', inviteUrl)}
            className="btn-ghost border-sky-400/45 text-sky-200 hover:bg-sky-500/10 px-3.5 py-2 text-xs"
          >
            {copiedType === 'link' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-sky-300" />
            )}
            {copiedType === 'link' ? '링크 복사됨' : '초대 링크 복사'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/[0.07] px-3.5 py-2.5 text-xs font-bold text-rose-200 break-keep">
          {errorMsg}
        </div>
      )}

      {hostLeft && (
        <div className="rounded-md border border-amber-400/40 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs font-bold text-amber-200 break-keep">
          방장이 방을 나갔습니다. 다시 들어오기를 기다리거나 방을 나가 새로 만드세요.
        </div>
      )}

      {/* 2-Seat Player Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { label: '홈 · 방장', player: hostPlayer, isHostSeat: true },
          { label: '원정 · 도전자', player: guestPlayer, isHostSeat: false },
        ].map(({ label, player, isHostSeat }) => {
          const isOnline = player ? onlinePlayerIds.includes(player.player_id) : false;
          const isMe = player?.player_id === playerId;
          return (
            <div
              key={label}
              className={`min-w-0 rounded-lg border bg-panel p-4 space-y-3 ${
                isMe
                  ? 'border-emerald-500/40'
                  : 'border-line'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-400 whitespace-nowrap">
                  {isHostSeat && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                  {label}
                  {isMe && (
                    <span className="hud-chip border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                      내 팀
                    </span>
                  )}
                </span>
                {player && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-bold whitespace-nowrap ${
                      isOnline ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    {isOnline ? '접속 중' : '오프라인'}
                  </span>
                )}
              </div>

              {player ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-11 w-10 items-center justify-center rounded-md bg-canvas shrink-0">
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
                      <div className="truncate text-sm font-extrabold text-white">
                        {player.nickname}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {player.club_profile.name}
                      </div>
                    </div>
                  </div>

                  {isHostSeat ? (
                    <span className="hud-chip shrink-0 border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                      방장
                    </span>
                  ) : (
                    <span
                      className={`hud-chip shrink-0 px-2 py-0.5 text-[11px] ${
                        player.is_ready
                          ? 'border-emerald-500/40 bg-emerald-500/[0.07] text-emerald-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {player.is_ready ? '준비 완료' : '대기 중'}
                    </span>
                  )}
                </div>
              ) : (
                <div className="empty-state flex-row gap-2 px-3 py-3.5 font-semibold">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  {isHostSeat ? '방장이 다시 들어오기를 기다리는 중' : '친구가 초대 코드로 들어오기를 기다리는 중'}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Room Settings (Host editable, Guest read-only) */}
      <div className="rounded-lg border border-line bg-panel p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="hud-title">경기 설정</span>
          <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
            {isHost ? '방장만 변경 가능' : '방장이 정합니다'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {LEAGUE_OPTIONS.map((lg) => {
              const active = (room.settings.draftLeaguePool ?? DEFAULT_MP_LEAGUE_POOL).includes(
                lg.id,
              );
              return (
                <button
                  key={lg.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => handleToggleRoomLeague(lg.id)}
                  className={`min-h-9 rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors duration-150 ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/[0.07] text-emerald-200'
                      : 'border-line text-slate-500'
                  } ${isHost ? 'cursor-pointer hover:border-emerald-400/60 hover:text-white' : 'cursor-default'}`}
                >
                  {lg.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!isHost}
            onClick={handleToggleRoomKnockout}
            className={`min-h-9 rounded-md border px-3 py-1 text-[11px] font-bold whitespace-nowrap tabular-nums transition-colors duration-150 ${
              room.settings.knockoutRules
                ? 'border-amber-400/40 bg-amber-500/12 text-amber-200'
                : 'border-line text-slate-400'
            } ${isHost ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
          >
            비기면 연장 · 승부차기: {room.settings.knockoutRules ? '켬' : '끔'}
          </button>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="flex items-center justify-end gap-2">
        {isHost ? (
          <button
            id="mp-start-draft-btn"
            type="button"
            disabled={busy || !canStartDraft}
            onClick={onStartDraft}
            className="btn-primary w-full sm:w-auto gap-2 px-6 py-3 text-sm"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            {!guestPlayer
              ? '상대가 들어오면 시작'
              : !guestPlayer.is_ready
                ? '상대가 준비하면 시작'
                : '블라인드 드래프트 시작'}
          </button>
        ) : (
          <button
            id="mp-toggle-ready-btn"
            type="button"
            disabled={busy || !myPlayer}
            onClick={() => onToggleReady(!myPlayer?.is_ready)}
            className={`w-full sm:w-auto gap-2 px-6 py-3 text-sm ${
              myPlayer?.is_ready
                ? 'btn-ghost'
                : 'btn-primary'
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
