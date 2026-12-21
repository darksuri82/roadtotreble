import { Check } from 'lucide-react';
import { useState } from 'react';
import {
  getStaffCoachById,
  STAFF_COACH_CATEGORY_LABELS,
} from '../../engine/staffCoachEngine';
import { TACTICS } from '../../engine/tacticEngine';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import type { StaffCoachId } from '../../types/game';
import type { TacticId } from '../../types/league';
import { InfoHelpButton } from './InfoHelpButton';
import { PixelManagerAvatar } from './PixelManagerAvatar';

const CATEGORY_BADGE_CLASS = {
  tactic: 'border-sky-500/35 bg-sky-500/12 text-sky-300',
  line: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
  system: 'border-amber-500/35 bg-amber-500/12 text-amber-300',
} as const;

export type StaffCoachArmedChoice = StaffCoachId | 'skip' | null;

interface StaffCoachCardGridProps {
  offeredCoachIds: StaffCoachId[];
  activeTactic: TacticId;
  armedChoice: StaffCoachArmedChoice;
  onPress: (coachId: StaffCoachId) => void;
}

/** v12.88: shared by the standalone modal and the last step of the mid-season review */
export function StaffCoachCardGrid({
  offeredCoachIds,
  activeTactic,
  armedChoice,
  onPress,
}: StaffCoachCardGridProps) {
  const coaches = offeredCoachIds
    .map((id) => getStaffCoachById(id))
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-3.5 pb-1">
      {coaches.map((coach) => {
        const isTacticMatched =
          coach.category === 'tactic' &&
          coach.tacticId === activeTactic;
        const linkedTacticName = coach.tacticId
          ? TACTICS[coach.tacticId]?.name
          : null;

        return (
          <div
            key={coach.id}
            className={`flex flex-col justify-between rounded-lg border p-3.5 bg-raised ${
              isTacticMatched ? 'border-sky-400/50' : 'border-line'
            }`}
          >
            <div>
              {/* Category & Match pill */}
              <div className="flex items-center justify-between gap-1.5 mb-2.5 sm:mb-3">
                <span className={`hud-chip ${CATEGORY_BADGE_CLASS[coach.category]}`}>
                  {STAFF_COACH_CATEGORY_LABELS[coach.category]}
                </span>
                {isTacticMatched && (
                  <span className="text-[10px] font-bold text-sky-200 whitespace-nowrap">
                    현재 전술 일치
                  </span>
                )}
              </div>

              {/* Portrait + Name */}
              <div className="flex items-center gap-3 mb-2.5 sm:mb-3">
                <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-md border border-line bg-canvas overflow-hidden">
                  <PixelManagerAvatar
                    avatar={coach.avatar}
                    clubPrimaryColor={coach.clubPrimaryColor}
                    clubSecondaryColor={coach.clubSecondaryColor}
                    size={44}
                    pose="default"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-white leading-tight break-keep">
                    {coach.name}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-400 mt-0.5 break-keep">
                    {coach.roleTitle}
                  </div>
                  {linkedTacticName && (
                    <div className="text-[10px] font-bold text-sky-300/90 mt-1 whitespace-nowrap">
                      대상 전술: {linkedTacticName}
                    </div>
                  )}
                </div>
              </div>

              {/* Effect Highlight */}
              <div className="rounded-md bg-canvas px-2.5 py-2 mb-2.5">
                <div className="text-xs font-extrabold text-emerald-300 break-keep">
                  {coach.shortBadge}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed mt-1 break-keep">
                  {coach.effectSummary}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onPress(coach.id)}
              className={`mt-2 w-full min-h-10 px-3 py-2 text-xs ${
                armedChoice === coach.id || isTacticMatched ? 'btn-primary' : 'btn-ghost'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {armedChoice === coach.id ? '한 번 더 눌러 영입 확정' : '수석 코치 영입'}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function StaffCoachRulesHelp() {
  return (
    <InfoHelpButton
      title="수석 코치 영입 규칙"
      align="right"
      guideTab="transfer"
      guideSection="guide-transfer-coaches"
      items={[
        '겨울 이적시장(시즌 중반)에 전술 특화 / 라인 강화 / 시스템 유틸 3개 분야에서 각 1명씩 총 3명이 추천됩니다.',
        'FFP 1·2단계 제재 여부와 무관하게 수석 코치 1명은 정상 선임할 수 있습니다.',
        '선임한 코치의 버프는 시즌 종료 및 UCL 토너먼트까지 계속 유지됩니다.',
      ]}
    />
  );
}

export function StaffCoachSkipButton({
  armed,
  onPress,
}: {
  armed: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={`btn-ghost shrink-0 min-h-10 px-3 py-2 text-xs ${
        armed ? 'border-rose-400/50 text-rose-200' : ''
      }`}
    >
      {armed ? '한 번 더 누르면 이번 시즌 코치 없이 진행' : '코치 없이 진행'}
    </button>
  );
}

/**
 * v12.61: hiring and skipping each take a second tap (a season-long choice is never one stray tap).
 * Returns the armed state plus press handlers so both hosts share the same two-tap rule.
 */
export function useStaffCoachChoice(
  onHire: (coachId: StaffCoachId) => void,
  onSkip: () => void,
) {
  const [armedChoice, setArmedChoice] = useState<StaffCoachArmedChoice>(null);
  const pressCoach = (coachId: StaffCoachId) => {
    if (armedChoice !== coachId) {
      setArmedChoice(coachId);
      return;
    }
    onHire(coachId);
  };
  const pressSkip = () => {
    if (armedChoice !== 'skip') {
      setArmedChoice('skip');
      return;
    }
    onSkip();
  };
  return { armedChoice, pressCoach, pressSkip };
}

interface StaffCoachHireModalProps {
  offeredCoachIds: StaffCoachId[];
  activeTactic: TacticId;
  onHire: (coachId: StaffCoachId) => void;
  onSkip: () => void;
}

export function StaffCoachHireModal({
  offeredCoachIds,
  activeTactic,
  onHire,
  onSkip,
}: StaffCoachHireModalProps) {
  useBodyScrollLock(true);
  const { armedChoice, pressCoach, pressSkip } = useStaffCoachChoice(onHire, onSkip);

  return (
    <div className="modal-backdrop fixed inset-0 z-[72] flex items-center justify-center p-3 sm:p-4">
      <div className="modal-panel flex w-full max-w-3xl max-h-[90dvh] flex-col overflow-hidden">
        {/* Header */}
        <div className="modal-header shrink-0 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="hud-chip border-emerald-500/30 bg-emerald-500/12 text-emerald-300">후반기 수석 코치 선임</span>
              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                겨울 이적시장 합류
              </span>
            </div>
            <h2 className="modal-title mt-1.5">
              후반기를 함께할 수석 코치 1명을 선택하세요
            </h2>
          </div>
          <StaffCoachRulesHelp />
        </div>

        {/* Body (Single Scroll Container) */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5">
          <StaffCoachCardGrid
            offeredCoachIds={offeredCoachIds}
            activeTactic={activeTactic}
            armedChoice={armedChoice}
            onPress={pressCoach}
          />
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 justify-between sm:px-5">
          <span className="min-w-0 text-[11px] text-slate-400 break-keep">
            현재 기본 전술:{' '}
            <strong className="text-slate-200">
              {TACTICS[activeTactic]?.name ?? activeTactic}
            </strong>
          </span>
          <StaffCoachSkipButton armed={armedChoice === 'skip'} onPress={pressSkip} />
        </div>
      </div>
    </div>
  );
}
