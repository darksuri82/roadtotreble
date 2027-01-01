import { ArrowRight, Check, Dices, Loader2, LogOut } from 'lucide-react';
import { useState } from 'react';
import { FORMATION_LIST } from '../../../data/formations';
import { MANAGER_TRAIT_LIST } from '../../../data/managerTraits';
import { TACTIC_LIST } from '../../../engine/tacticEngine';
import type { FormationId, ManagerTraitId } from '../../../types/game';
import type { TacticId } from '../../../types/league';
import type {
  MpDraftRoll,
  MpLeagueLive,
  MpLeaguePickRow,
  MpLeagueSquadPayload,
} from '../../../types/mpLeague';
import type { MpRoomPlayerRow, MpRoomRow } from '../../../types/multiplayer';
import { PixelManagerAvatar } from '../../common/PixelManagerAvatar';
import { MpLeagueDraftBoard } from './MpLeagueDraftBoard';
import { pickUiRandomIndex } from '../../../utils/uiRandom';

interface MpLeagueSnakeDraftProps {
  room: MpRoomRow;
  players: MpRoomPlayerRow[];
  playerId: string;
  live: MpLeagueLive;
  picks: MpLeaguePickRow[];
  onlinePlayerIds: string[];
  ackKeys: string[];
  onSavePayload: (payload: MpLeagueSquadPayload) => Promise<void>;
  onSetRoll: (roll: MpDraftRoll) => void;
  onAck: (key: string) => void;
  onLeaveRoom: () => void;
}

export function MpLeagueSnakeDraft(props: MpLeagueSnakeDraftProps) {
  const { room, players, playerId, live, onlinePlayerIds, onSavePayload, onLeaveRoom } = props;
  const meRow = players.find((p) => p.player_id === playerId) ?? null;
  const myPayload = meRow?.league_payload ?? null;

  const [traitId, setTraitId] = useState<ManagerTraitId>(
    () => myPayload?.managerTraitId ?? MANAGER_TRAIT_LIST[0].id,
  );
  const [formationDraft, setFormationDraft] = useState<FormationId>(
    () => myPayload?.formation ?? '4-3-3',
  );
  const [tacticDraft, setTacticDraft] = useState<TacticId>(
    () => myPayload?.tactic ?? 'possession',
  );
  const [savingSetup, setSavingSetup] = useState(false);

  if (live.stage !== 'setup') {
    return <MpLeagueDraftBoard {...props} />;
  }

  const handleConfirmSetup = async () => {
    setSavingSetup(true);
    await onSavePayload({
      managerTraitId: traitId,
      formation: formationDraft,
      tactic: tacticDraft,
      starters: [],
      bench: [],
      setupReady: true,
      rev: (myPayload?.rev ?? 0) + 1,
      by: 'player',
    });
    setSavingSetup(false);
  };

  const handleCancelSetup = async () => {
    if (!myPayload) return;
    setSavingSetup(true);
    await onSavePayload({
      ...myPayload,
      setupReady: false,
      rev: (myPayload.rev ?? 0) + 1,
      by: 'player',
    });
    setSavingSetup(false);
  };

  const header = (
    <div className="rounded-lg border border-line bg-panel px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="hud-title hud-title--sky text-sm whitespace-nowrap">
          감독 선택
        </span>
        <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">#{room.code}</span>
      </div>
      <button
        type="button"
        onClick={onLeaveRoom}
        className="min-h-9 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-bold text-slate-400 transition-colors duration-150 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
      >
        <LogOut className="w-3 h-3" />
        나가기
      </button>
    </div>
  );


  const iAmReady = Boolean(myPayload?.setupReady);
  return (
    <div className="mx-auto max-w-6xl px-2.5 py-3 sm:px-4 sm:py-5 space-y-3">
      {header}
      <div className="flex flex-wrap gap-2">
        {players.map((p) => (
          <div
            key={p.player_id}
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
              p.league_payload?.setupReady
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-line bg-panel'
            }`}
          >
            <PixelManagerAvatar
              avatar={p.avatar_json}
              clubPrimaryColor={p.club_profile.primaryColor}
              clubSecondaryColor={p.club_profile.secondaryColor}
              size={26}
            />
            <span className="text-xs font-bold text-slate-200">{p.nickname}</span>
            {onlinePlayerIds.includes(playerId) && !onlinePlayerIds.includes(p.player_id) && (
              <span className="text-[11px] font-bold text-amber-300">연결 끊김</span>
            )}
            {p.league_payload?.setupReady ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />
            )}
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="hud-title hud-title--gold text-base">
            감독 특성 · 포메이션
          </h2>
          <button
            type="button"
            disabled={iAmReady}
            onClick={() => {
              const picked =
                MANAGER_TRAIT_LIST[pickUiRandomIndex(MANAGER_TRAIT_LIST.length)];
              if (picked) setTraitId(picked.id);
            }}
            className="min-h-9 btn-ghost px-3 py-1.5 text-xs"
          >
            <Dices className="w-3.5 h-3.5 text-amber-400" />
            랜덤 추천
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MANAGER_TRAIT_LIST.map((trait) => {
            const active = traitId === trait.id;
            return (
              <button
                key={trait.id}
                type="button"
                disabled={iAmReady}
                onClick={() => setTraitId(trait.id)}
                className={`min-w-0 rounded-lg border p-2.5 sm:p-3 text-left transition-colors cursor-pointer space-y-1 disabled:cursor-default ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/12 text-white'
                    : 'border-line bg-raised text-slate-300 hover:border-line-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold truncate">{trait.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </div>
                <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                  {trait.tagline}
                </div>
                <div>
                  <span
                    className={`inline-block max-w-full truncate rounded border px-1.5 py-px align-top text-[10px] font-bold tabular-nums whitespace-nowrap ${
                      trait.philosophyTarget > 0 ? 'border-amber-400/30 bg-amber-500/10 text-amber-200' : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                    }`}
                  >
                    {trait.philosophyTarget > 0
                      ? `궁합 ${trait.philosophyTarget}명까지 효과 증가`
                      : '인원 무관'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-line">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-bold text-slate-400">포메이션</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {FORMATION_LIST.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={iAmReady}
                  onClick={() => setFormationDraft(f.id)}
                  className={`min-h-9 min-w-0 rounded-lg border py-1.5 px-1 text-[11px] font-bold transition-colors cursor-pointer truncate disabled:cursor-default ${
                    formationDraft === f.id
                      ? 'border-emerald-400/55 bg-emerald-500/15 text-white'
                      : 'border-line bg-raised text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f.id === '4-4-2-diamond'
                    ? '4-4-2◇'
                    : f.id === '3-5-2-dm'
                      ? '3-5-2 DM'
                      : f.id}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-bold text-slate-400">기본 전술</div>
            <div className="grid grid-cols-5 gap-1">
              {TACTIC_LIST.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={iAmReady}
                  onClick={() => setTacticDraft(t.id)}
                  className={`min-h-9 min-w-0 rounded-lg border py-1.5 px-0.5 text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer truncate disabled:cursor-default ${
                    tacticDraft === t.id
                      ? 'border-emerald-400/55 bg-emerald-500/15 text-white'
                      : 'border-line bg-raised text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.shortName}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          {iAmReady ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingSetup}
                onClick={() => void handleCancelSetup()}
                className="btn-ghost px-3.5 py-2.5 text-xs"
              >
                준비 취소
              </button>
              <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-sky-400/45 bg-sky-500/10 px-5 py-2.5 text-sm font-bold text-sky-200">
                <Loader2 className="w-4 h-4 animate-spin" />
                다른 감독을 기다리는 중
              </div>
            </div>
          ) : (
            <button
              id="mpl-confirm-setup-btn"
              type="button"
              disabled={savingSetup}
              onClick={() => void handleConfirmSetup()}
              className="btn-primary gap-2 px-6 py-2.5 text-sm"
            >
              준비 완료
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
