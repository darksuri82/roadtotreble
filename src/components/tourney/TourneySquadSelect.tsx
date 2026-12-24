import { ArrowRight, Dices } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { TOURNEY_THEME_BY_ID } from '../../data/tournamentThemes';
import { formatFormationShort } from '../../data/formations';
import { TACTICS } from '../../engine/tacticEngine';
import { readCareerSaveSummary, useGame } from '../../store/GameContext';
import type { TourneySetup, TourneySquad } from '../../types/mixedTournament';
import { formatCupCode } from '../../utils/cupLink';
import { formatManagerTitle } from '../../utils/managerTitle';
import { formatDecimal1 } from '../../utils/numberFormat';
import { starterAverageOvr } from '../../utils/teamOvr';
import { InfoHelpButton } from '../common/InfoHelpButton';
import { JerseySvg } from '../common/JerseySvg';
import { PixelManagerAvatar } from '../common/PixelManagerAvatar';
import { loadDreamDraft } from '../dream/dreamDraftSave';
import { buildDreamDraftSquad, findTourneyCareerSquad, listRecordSquads } from './tourneySquad';

/** The records can hold dozens of teams; the rest opens on request. */
const RECORDS_SHOWN = 6;

interface TourneySquadSelectProps {
  setup: TourneySetup;
  onPick: (squad: TourneySquad) => void;
  onDraft: () => void;
  onBack: () => void;
}

function SquadRow({
  squad,
  chip,
  primary = false,
  onPick,
}: {
  squad: TourneySquad;
  chip: ReactNode;
  primary?: boolean;
  onPick: (squad: TourneySquad) => void;
}) {
  const { userClub, manager } = squad;
  return (
    <div className="flex items-center justify-between gap-3 p-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <JerseySvg
          primaryColor={userClub.primaryColor}
          secondaryColor={userClub.secondaryColor}
          pattern={userClub.pattern}
          label={userClub.shortName}
          size={32}
        />
        <PixelManagerAvatar
          avatar={manager.avatar}
          clubPrimaryColor={userClub.primaryColor}
          clubSecondaryColor={userClub.secondaryColor}
          size={28}
          className="hidden shrink-0 sm:block"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-xs font-black text-white break-keep">{userClub.name}</span>
            {chip}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400 break-keep tabular-nums">
            {formatManagerTitle(manager.name)} · {formatFormationShort(squad.formation)} ·{' '}
            {TACTICS[squad.defaultTactic].shortName}
            <span className="hidden sm:inline"> · </span>
            <span className="block sm:inline">
              선발 OVR <strong className="text-slate-200">{formatDecimal1(starterAverageOvr(squad.starters))}</strong>
            </span>
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onPick(squad)}
        className={`min-h-9 shrink-0 px-3.5 py-1.5 text-xs ${
          primary ? 'btn-primary' : 'btn-ghost border-emerald-500/45 text-emerald-200 hover:bg-emerald-500/10'
        }`}
      >
        출전
      </button>
    </div>
  );
}

/** v14.0 who plays this draw: a team from the records, the career's team, or sixteen new picks. */
export function TourneySquadSelect({ setup, onPick, onDraft, onBack }: TourneySquadSelectProps) {
  const { state, legacyState } = useGame();
  const { hallOfFame, dynastyArchive } = legacyState;
  const [showAll, setShowAll] = useState(false);

  const career = useMemo(() => findTourneyCareerSquad(state), [state]);
  const stillDrafting = useMemo(() => !career && readCareerSaveSummary() !== null, [career]);
  const records = useMemo(() => listRecordSquads({ hallOfFame, dynastyArchive }), [hallOfFame, dynastyArchive]);
  const drafted = useMemo(
    () => buildDreamDraftSquad({ userClub: state.userClub, manager: state.manager }, loadDreamDraft()),
    [state.userClub, state.manager],
  );
  const shown = showAll ? records : records.slice(0, RECORDS_SHOWN);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel px-4 py-3">
        <div className="min-w-0">
          <h2 className="hud-title hud-title--gold text-base">{TOURNEY_THEME_BY_ID[setup.themeId].name}</h2>
          <p className="mt-0.5 pl-2.5 font-mono text-[11px] text-slate-500 break-all">{formatCupCode(setup)}</p>
        </div>
        <button type="button" onClick={onBack} className="btn-ghost min-h-9 px-3 py-1.5 text-xs">
          대진 다시 고르기
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-lg border border-emerald-500/35 bg-panel p-4 sm:p-5">
          <h3 className="hud-title text-base">내 팀으로 출전</h3>

          {career && (
            <div className="rounded-lg border border-sky-400/45 bg-sky-950/25">
              <SquadRow
                squad={career}
                primary
                onPick={onPick}
                chip={<span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">이번 시즌</span>}
              />
            </div>
          )}

          {records.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                명예의 전당 ({records.length})
              </div>
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-canvas">
                {shown.map((r) => (
                  <SquadRow
                    key={r.key}
                    squad={r.squad}
                    onPick={onPick}
                    chip={
                      <span className="hud-chip border-amber-500/35 bg-amber-500/15 text-amber-300">
                        {r.kind === 'dynasty' ? '왕조 ' : ''}
                        {r.grade} {r.score.toLocaleString()}
                      </span>
                    }
                  />
                ))}
              </div>
              {records.length > shown.length && (
                <button type="button" onClick={() => setShowAll(true)} className="btn-ghost min-h-9 w-full text-xs">
                  {records.length - shown.length}팀 더 보기
                </button>
              )}
            </div>
          )}

          {!career && records.length === 0 && (
            <div className="empty-state">
              {stillDrafting
                ? '이번 시즌은 아직 선수를 뽑는 중입니다. 드래프트를 마치면 그 팀으로 나갑니다.'
                : '진행 중인 시즌이나 명예의 전당 팀이 없습니다.'}
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-lg border border-sky-500/35 bg-panel p-4 sm:p-5">
          <h3 className="hud-title hud-title--sky flex items-center gap-1.5 text-base">
            <span>새로 뽑아서 출전</span>
            <InfoHelpButton
              title="새로 뽑아서 출전"
              align="left"
              items={[
                '포메이션, 전술, 감독 특성을 고르고 룰렛으로 선발 11명과 벤치 5명을 뽑습니다.',
                '여기서는 클래식 카드가 4% 확률로 나옵니다.',
                '남은 자리는 한 번에 채워도 됩니다.',
              ]}
            />
          </h3>
          {drafted && (
            <div className="rounded-lg border border-sky-400/45 bg-sky-950/25">
              <SquadRow
                squad={drafted}
                onPick={onPick}
                chip={<span className="hud-chip border-sky-400/35 bg-sky-500/15 text-sky-300">드림 매치 팀</span>}
              />
            </div>
          )}
          <button
            id="tourney-draft-btn"
            type="button"
            onClick={onDraft}
            className={`w-full gap-2 px-4 py-3 text-sm ${
              career || records.length > 0 || drafted
                ? 'btn-ghost border-sky-400/45 text-sky-100 hover:bg-sky-500/10'
                : 'btn-primary'
            }`}
          >
            <Dices className="h-4 w-4 shrink-0" />
            16명 뽑기
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </section>
      </div>
    </div>
  );
}
