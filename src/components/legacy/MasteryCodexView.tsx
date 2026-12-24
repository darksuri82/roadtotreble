import { Check } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { MASTERY_CATEGORIES, MASTERY_MOW_LABELS, MASTERY_REWARD_KIND_LABEL, masteryForReward } from '../../data/masteryCodex';
import { isTourneyThemeId, TOURNEY_THEME_BY_ID } from '../../data/tournamentThemes';
import { getLeagueById } from '../../engine/dataLoader';
import {
  getMasteryTotals,
  listMasteryProgress,
  type MasteryEquipAction,
  type MasteryProgress,
  resolveEquippedCabinet,
  resolveEquippedMow,
  resolveShownRelics,
} from '../../engine/masteryEngine';
import { createEmptyMasteryState, readOutfitBeforeReward, rememberOutfitBeforeReward } from '../../engine/masteryState';
import { TACTICS } from '../../engine/tacticEngine';
import { formatKstDisplayDate } from '../../services/globalRankingService';
import { useGame } from '../../store/GameContext';
import type { ManagerAvatarConfig, ManagerOutfitId, UserClubProfile } from '../../types/game';
import type { MasteryCategoryId, MasteryFacts, MasteryId, MasteryReward, MasteryStorageState } from '../../types/mastery';
import { loadActiveUserProfile, saveActiveUserProfile } from '../../utils/clubPresets';
import { InfoHelpButton } from '../common/InfoHelpButton';
import {
  normalizeAvatarForGender,
  OUTFIT_OPTIONS,
  PixelManagerAvatar,
} from '../common/PixelManagerAvatar';
import { PixelRelicSvg } from '../common/PixelRelicSvg';
import { CabinetSwatch, MasteryRewardPreview, MowSwatch } from './MasteryRewardPreview';

type CodexFilter = MasteryCategoryId | 'all';

export interface MasteryCodexPanelProps {
  mastery: MasteryStorageState;
  /** the user's own manager */
  avatar: ManagerAvatarConfig;
  club: Pick<UserClubProfile, 'primaryColor' | 'secondaryColor'>;
  onEquip: (action: MasteryEquipAction) => void;
  onWearOutfit: (outfit: ManagerOutfitId) => void;
  /** back to what was worn before the reward */
  onTakeOffOutfit: () => void;
  initialFilter?: CodexFilter;
}

const leagueNames = (f: MasteryFacts) => f.leagues.map((id) => getLeagueById(id).koreanName);
const tacticNames = (f: MasteryFacts) => f.titleTactics.map((id) => TACTICS[id].shortName);

/** Goals that collect different things: the names of those already counted. */
const COUNTED_NAMES: Partial<Record<MasteryId, (f: MasteryFacts) => string[]>> = {
  three_nations: leagueNames,
  five_nations: leagueNames,
  three_tactics: tacticNames,
  five_tactics: tacticNames,
  cup_four_themes: (f) => f.cup.titleThemes.filter(isTourneyThemeId).map((id) => TOURNEY_THEME_BY_ID[id].name),
};

/** What is really in use now, never what was last pressed. */
function isRewardInUse(reward: MasteryReward, mastery: MasteryStorageState, avatar: ManagerAvatarConfig): boolean {
  if (reward.kind === 'outfit') return avatar.outfit === reward.id || avatar.outfit === reward.femaleId;
  if (reward.kind === 'mow') return resolveEquippedMow(mastery) === reward.id;
  if (reward.kind === 'cabinet') return resolveEquippedCabinet(mastery) === reward.id;
  return resolveShownRelics(mastery).includes(reward.id);
}

function LookCell({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-canvas">
        {children}
      </div>
      <dl className="min-w-0">
        <dt className="text-[10px] leading-tight text-slate-500">{label}</dt>
        <dd className="mt-0.5 text-[11px] font-bold leading-tight text-slate-100 break-keep">{value}</dd>
      </dl>
    </div>
  );
}

export function MasteryCodexPanel({
  mastery,
  avatar: rawAvatar,
  club,
  onEquip,
  onWearOutfit,
  onTakeOffOutfit,
  initialFilter = 'all',
}: MasteryCodexPanelProps) {
  const [filter, setFilter] = useState<CodexFilter>(initialFilter);
  const avatar = normalizeAvatarForGender(rawAvatar);
  const progress = listMasteryProgress(mastery);
  const totals = getMasteryTotals(mastery);
  const mow = resolveEquippedMow(mastery);
  const cabinet = resolveEquippedCabinet(mastery);
  const relics = resolveShownRelics(mastery);
  const shelves = MASTERY_CATEGORIES.map((category) => {
    const entries = progress.filter((p) => p.definition.category === category.id);
    return { ...category, entries, unlocked: entries.filter((p) => p.unlocked).length };
  });

  const toggleReward = (reward: MasteryReward, inUse: boolean) => {
    if (reward.kind === 'outfit') {
      if (inUse) onTakeOffOutfit();
      else onWearOutfit(avatar.gender === 'female' ? reward.femaleId : reward.id);
    } else if (reward.kind === 'mow') onEquip({ kind: 'mow', id: inUse ? null : reward.id });
    else if (reward.kind === 'cabinet') onEquip({ kind: 'cabinet', id: inUse ? 'mahogany' : reward.id });
    else onEquip({ kind: 'relic', id: reward.id, shown: !inUse });
  };

  return (
    <div className="space-y-3 break-keep">
      <div className="rounded-lg border border-line bg-panel p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-1.5">
            <h3 className="hud-title hud-title--gold">마스터리 도감</h3>
            <InfoHelpButton
              title="마스터리 도감"
              align="left"
              items={['예전 기록도 셉니다.', '우승 전술은 시즌을 마칠 때의 기본 전술로 셉니다.', '보상은 모두 꾸미기이고 경기력에는 영향이 없습니다.']}
            />
          </div>
          <span className="font-mono text-white tabular-nums">
            {totals.unlocked} / {totals.total} ({totals.percent}%)
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
          <div
            className="h-full w-full origin-left rounded-full bg-amber-400 transition-transform duration-300 motion-reduce:transition-none"
            style={{ transform: `scaleX(${totals.unlocked / totals.total})` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3 sm:grid-cols-4">
          <LookCell
            label={MASTERY_REWARD_KIND_LABEL.outfit}
            value={OUTFIT_OPTIONS.find((o) => o.id === avatar.outfit)?.label ?? ''}
          >
            <PixelManagerAvatar
              avatar={avatar}
              clubPrimaryColor={club.primaryColor}
              clubSecondaryColor={club.secondaryColor}
              size={28}
              className="shrink-0 self-end"
            />
          </LookCell>
          <LookCell label="잔디" value={mow ? MASTERY_MOW_LABELS[mow] : '구장 자동'}>
            <MowSwatch id={mow} size={28} />
          </LookCell>
          <LookCell
            label={MASTERY_REWARD_KIND_LABEL.cabinet}
            value={masteryForReward('cabinet', cabinet)?.reward?.label ?? '기본 마호가니'}
          >
            <CabinetSwatch id={cabinet} size={28} />
          </LookCell>
          <LookCell label={MASTERY_REWARD_KIND_LABEL.relic} value={`${relics.length}개 진열`}>
            <PixelRelicSvg id={relics[0] ?? 'mixed_cup_trophy'} size={24} locked={relics.length === 0} />
          </LookCell>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="마스터리 분류">
        {[{ id: 'all' as const, label: '전체', unlocked: totals.unlocked, entries: progress }, ...shelves].map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={filter === chip.id}
            onClick={() => setFilter(chip.id)}
            className={`min-h-9 rounded-md border px-2 py-1 text-[11px] font-semibold tabular-nums transition-colors duration-150 cursor-pointer whitespace-nowrap sm:px-2.5 sm:text-xs ${
              filter === chip.id
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-line text-slate-400 hover:text-slate-200'
            }`}
          >
            {chip.label} {chip.unlocked}/{chip.entries.length}
          </button>
        ))}
      </div>

      {shelves
        .filter((shelf) => filter === 'all' || filter === shelf.id)
        .map((shelf) => (
          <section key={shelf.id} aria-label={shelf.label}>
            {filter === 'all' && <h3 className="hud-title hud-title--mono mb-2 mt-1 text-xs">{shelf.label}</h3>}
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-3">
              {shelf.entries.map((entry) => (
                <MasteryCard
                  key={entry.definition.id}
                  entry={entry}
                  counted={entry.unlocked ? [] : (COUNTED_NAMES[entry.definition.id]?.(mastery.facts) ?? [])}
                  inUse={Boolean(
                    entry.definition.reward && isRewardInUse(entry.definition.reward, mastery, avatar),
                  )}
                  avatar={avatar}
                  club={club}
                  onToggle={toggleReward}
                />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

function MasteryCard({
  entry,
  counted,
  inUse,
  avatar,
  club,
  onToggle,
}: {
  entry: MasteryProgress;
  counted: readonly string[];
  inUse: boolean;
  avatar: ManagerAvatarConfig;
  club: MasteryCodexPanelProps['club'];
  onToggle: (reward: MasteryReward, inUse: boolean) => void;
}) {
  const { definition, current, target, unlocked, unlockedAt } = entry;
  const { reward } = definition;
  const used = unlocked && inUse;
  const isRelic = reward?.kind === 'relic';
  const action = isRelic ? (used ? '진열 중' : '진열') : used ? '해제' : '장착';
  return (
    <li
      className={`flex gap-2.5 rounded-lg border p-2.5 ${unlocked ? 'border-amber-400/40 bg-panel' : 'border-line bg-canvas'}`}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <h4 className={`text-[13px] font-extrabold leading-snug ${unlocked ? 'text-white' : 'text-slate-200'}`}>
          {unlocked && <Check className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-amber-400" aria-label="달성" />}
          {definition.title}
        </h4>
        <p className="mt-0.5 text-[11px] leading-snug text-balance text-slate-400">{definition.condition}</p>
        <div className="mt-auto pt-1.5">
          {counted.length > 0 && <p className="mb-1 text-[11px] leading-snug text-slate-300">{counted.join(', ')}</p>}
          <div className="flex items-baseline justify-between gap-2 text-[11px] leading-tight tabular-nums">
            <span className={`font-bold ${unlocked ? 'text-amber-300' : 'text-slate-300'}`}>
              {current} / {target}
              {definition.unit}
            </span>
            {unlockedAt && <span className="text-[10px] text-slate-500">{formatKstDisplayDate(unlockedAt)}</span>}
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-hover">
            <div
              className={`h-full w-full origin-left rounded-full ${unlocked ? 'bg-amber-400' : 'bg-slate-400'}`}
              style={{ transform: `scaleX(${current / target})` }}
            />
          </div>
          {reward && (
            <p className="mt-1.5 text-[11px] leading-tight text-slate-500">
              {MASTERY_REWARD_KIND_LABEL[reward.kind]} ·{' '}
              <span className={unlocked ? 'font-bold text-slate-200' : 'text-slate-400'}>{reward.label}</span>
              {used && !isRelic && <span className="ml-1.5 whitespace-nowrap font-bold text-emerald-300">장착 중</span>}
            </p>
          )}
        </div>
      </div>
      {reward && (
        <div className="flex w-[58px] shrink-0 flex-col gap-1">
          <div
            className={`box-content flex h-14 w-14 items-center justify-center overflow-hidden rounded-md border ${
              used ? 'border-emerald-400/60 bg-canvas' : 'border-line bg-canvas'
            }`}
          >
            <MasteryRewardPreview
              reward={reward}
              locked={!unlocked}
              avatar={avatar}
              clubPrimaryColor={club.primaryColor}
              clubSecondaryColor={club.secondaryColor}
            />
          </div>
          {unlocked && (
            <button
              type="button"
              aria-pressed={isRelic ? used : undefined}
              aria-label={`${reward.label} ${action}`}
              onClick={() => onToggle(reward, used)}
              className={`btn-ghost min-h-9 w-full px-1 text-[11px] transition-colors duration-150 ${
                used
                  ? isRelic
                    ? 'border-emerald-400/45 bg-emerald-500/14 text-emerald-100'
                    : 'text-slate-300'
                  : 'border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/10'
              }`}
            >
              {action}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

const NO_MASTERY = createEmptyMasteryState();

/** v14.0 the 마스터리 도감 tab of the record window: 24 goals and the looks they open. */
export function MasteryCodexView() {
  const { state, legacyState, equipMastery, updateManagerProfile } = useGame();
  // A story season is managed by someone else in another club. The codex keeps dressing the user's own manager:
  // sending it through the running game would store that manager and club as the user's profile.
  const inStory = Boolean(state.storyMode);
  const [ownProfile, setOwnProfile] = useState(() => loadActiveUserProfile());
  const avatar = inStory ? ownProfile.managerAvatar : state.manager.avatar;

  const wear = (outfit: ManagerOutfitId) => {
    if (inStory) {
      const saved = loadActiveUserProfile();
      setOwnProfile(saveActiveUserProfile({ ...saved, managerAvatar: { ...saved.managerAvatar, outfit } }));
    } else updateManagerProfile({ avatar: { outfit } });
  };

  return (
    <MasteryCodexPanel
      mastery={legacyState.mastery ?? NO_MASTERY}
      avatar={avatar}
      club={inStory ? ownProfile.clubProfile : state.userClub}
      onEquip={equipMastery}
      onWearOutfit={(outfit) => {
        rememberOutfitBeforeReward(avatar.outfit, outfit);
        wear(outfit);
      }}
      onTakeOffOutfit={() => wear(normalizeAvatarForGender({ ...avatar, outfit: readOutfitBeforeReward() }).outfit)}
    />
  );
}
