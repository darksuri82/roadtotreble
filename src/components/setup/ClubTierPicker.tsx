import { Check, Globe2 } from 'lucide-react';
import {
  CLUB_TIER_ORDER,
  CLUB_TIER_PROFILES,
  TIER_RANKING_NOTICE,
  startingSponsorM,
} from '../../engine/clubTierEngine';
import type { ClubTier } from '../../types/clubBusiness';
import { InfoHelpButton } from '../common/InfoHelpButton';

const SLACK_LABEL: Record<ClubTier, string> = {
  small: '빡빡함',
  mid: '보통',
  big: '넉넉함',
};

/** v12.89 STEP 1: the size of the club decides money, wage slack, sponsors and the board's target. */
export function ClubTierPicker({
  value,
  onChange,
}: {
  value: ClubTier | undefined;
  onChange: (tier: ClubTier) => void;
}) {
  return (
    <section
      id="club-tier-picker"
      className="rounded-lg border border-line bg-panel p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-1.5">
        <h2 className="hud-title text-sm sm:text-base">구단 체급</h2>
        <InfoHelpButton
          title="구단 체급"
          align="left"
          guideTab="budget"
          guideSection="guide-budget-tier"
          items={[
            '체급은 내 팀 살림만 바꿉니다. 상대 구단의 전력은 어느 체급이나 같습니다.',
            '드래프트에서 남긴 예산은 절반만 이적 자금으로 넘어갑니다.',
            '이사회 목표보다 순위가 낮으면 시즌이 끝나고 받는 이사회 지원금과 스폰서가 줄어듭니다.',
            '커리어를 시작하면 체급은 바꾸지 못합니다.',
          ]}
        />
      </div>

      <div role="radiogroup" aria-label="구단 체급" className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-3">
        {CLUB_TIER_ORDER.map((id) => {
          const p = CLUB_TIER_PROFILES[id];
          const selected = value === id;
          const rows: [string, string][] = [
            ['드래프트 예산', `€${p.draftCapM}M`],
            ['개막 지원금', `€${p.openingGrantM}M`],
            ['기본 스폰서', `약 €${startingSponsorM(id)}M`],
            ['재정 여유', SLACK_LABEL[id]],
            ['이사회 목표', p.boardTargetSummary],
          ];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-tier={id}
              onClick={() => onChange(id)}
              className={`flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors duration-150 cursor-pointer ${
                selected
                  ? 'border-emerald-500 bg-emerald-500/[0.07]'
                  : 'border-line bg-canvas hover:border-line-strong'
              }`}
            >
              <span className="flex w-full items-center gap-2">
                <span className="font-display text-base font-bold text-white whitespace-nowrap">{p.label}</span>
                <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">{p.difficultyLabel}</span>
                {selected && (
                  <span className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-slate-950">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
              </span>
              <span className="text-[11px] text-slate-400 break-keep">{p.tagline}</span>
              <span className="grid w-full grid-cols-2 gap-x-3 gap-y-1 text-[11px] md:grid-cols-1">
                {rows.map(([label, text]) => (
                  <span
                    key={label}
                    className={`flex min-w-0 items-baseline justify-between gap-x-2 ${label === '이사회 목표' ? 'col-span-2 md:col-span-1' : ''}`}
                  >
                    <span className="text-slate-400 whitespace-nowrap">{label}</span>
                    <strong className="text-right text-slate-100 tabular-nums break-keep">{text}</strong>
                  </span>
                ))}
              </span>
              {p.rankingEligible && (
                <span className="mt-auto inline-flex w-fit items-center gap-1 rounded border border-amber-400/50 bg-amber-500/12 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
                  <Globe2 className="h-3 w-3" />
                  글로벌 랭킹 등록 가능
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-400 break-keep">기본 스폰서는 시즌이 끝나면 받습니다.</p>

      {value && !CLUB_TIER_PROFILES[value].rankingEligible && (
        <p className="text-[11px] font-semibold text-amber-200 break-keep">{TIER_RANKING_NOTICE}</p>
      )}
    </section>
  );
}
