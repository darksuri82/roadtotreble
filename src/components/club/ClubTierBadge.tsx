import { CLUB_TIER_PROFILES, resolveDisplayTier } from '../../engine/clubTierEngine';
import type { ClubTier } from '../../types/clubBusiness';

const TIER_CLASS: Record<ClubTier, string> = {
  small: 'border-amber-400/45 text-amber-300',
  mid: 'border-sky-400/45 text-sky-300',
  big: 'border-slate-400/45 text-slate-300',
};

const SHORT_LABEL: Record<ClubTier, string> = {
  small: '스몰클럽',
  mid: '중위권',
  big: '빅클럽',
};

/** Records and saves without a tier played on big-club money, so they read as 빅클럽. */
export function ClubTierBadge({
  tier,
  className = '',
}: {
  tier: ClubTier | null | undefined;
  className?: string;
}) {
  const shown = resolveDisplayTier(tier);
  return (
    <span
      title={CLUB_TIER_PROFILES[shown].label}
      className={`inline-block shrink-0 rounded border px-1.5 py-px text-[10px] font-extrabold leading-tight whitespace-nowrap ${TIER_CLASS[shown]} ${className}`}
    >
      {SHORT_LABEL[shown]}
    </span>
  );
}

/** Global boards take small-club records only since v12.89; earlier rows stay and carry this mark. */
export function PreviousRuleBadge({ className = '' }: { className?: string }) {
  return (
    <span
      title="체급 규정이 생기기 전에 €800M 예산으로 세운 기록"
      className={`inline-block shrink-0 rounded border border-line-strong px-1.5 py-px text-[10px] font-extrabold leading-tight text-slate-400 whitespace-nowrap ${className}`}
    >
      이전 규정
    </span>
  );
}
