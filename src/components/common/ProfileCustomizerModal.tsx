import {
  ArrowLeftRight,
  Check,
  Lock,
  Save,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ModalBodyLock } from '../../hooks/useBodyScrollLock';
import { masteryForOutfit } from '../../data/masteryCodex';
import type {
  ManagerAvatarConfig,
  ManagerGenderId,
  ManagerOutfitId,
  UserClubProfile,
} from '../../types/game';
import { DEFAULT_MANAGER_NAME } from '../../types/game';
import type { JerseyPattern } from '../../types/league';
import type { MasteryDefinition, MasteryStorageState } from '../../types/mastery';
import {
  type ClubPreset,
  DEFAULT_USER_CLUB_PROFILE,
  deleteClubPreset,
  loadClubPresets,
  MAX_CLUB_PRESETS,
  normalizeClubProfile,
  saveClubPreset,
} from '../../utils/clubPresets';
import { loadLegacyState } from '../../engine/legacyEngine';
import { lockedOutfitMastery } from '../../engine/masteryEngine';
import { rememberOutfitBeforeReward } from '../../engine/masteryState';
import { ManagerCareerBanner } from '../legacy/ManagerCareerBanner';
import { JerseySvg } from './JerseySvg';
import {
  GENDER_OPTIONS,
  getHairStyleOptionsForGender,
  getOutfitOptionsForGender,
  HAIR_COLOR_OPTIONS,
  normalizeAvatarForGender,
  type OutfitOption,
  PixelManagerAvatar,
  SKIN_TONE_OPTIONS,
} from './PixelManagerAvatar';

export const PRIMARY_COLORS = [
  '#10b981',
  '#047857',
  '#ef4444',
  '#b91c1c',
  '#7f1d1d',
  '#2563eb',
  '#1e3a8a',
  '#0ea5e9',
  '#14b8a6',
  '#f59e0b',
  '#f97316',
  '#eab308',
  '#84cc16',
  '#7c3aed',
  '#ec4899',
  '#f8fafc',
  '#334155',
  '#0f172a',
];

export const SECONDARY_COLORS = [
  '#0f172a',
  '#ffffff',
  '#fbbf24',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#991b1b',
  '#38bdf8',
  '#1d4ed8',
  '#1e3a8a',
  '#7c3aed',
  '#ec4899',
  '#f97316',
  '#84cc16',
  '#94a3b8',
  '#e2e8f0',
];

/** v12.88 screen readers hear a colour name, not a hex code */
const COLOR_NAMES: Record<string, string> = {
  '#10b981': '에메랄드',
  '#047857': '딥 그린',
  '#ef4444': '레드',
  '#b91c1c': '크림슨',
  '#7f1d1d': '버건디',
  '#991b1b': '와인 레드',
  '#2563eb': '로열 블루',
  '#1d4ed8': '블루',
  '#1e3a8a': '네이비',
  '#0ea5e9': '스카이 블루',
  '#38bdf8': '라이트 블루',
  '#14b8a6': '틸',
  '#f59e0b': '앰버',
  '#fbbf24': '골드',
  '#f97316': '오렌지',
  '#eab308': '옐로',
  '#84cc16': '라임',
  '#7c3aed': '퍼플',
  '#ec4899': '핑크',
  '#f8fafc': '화이트',
  '#ffffff': '화이트',
  '#e2e8f0': '라이트 그레이',
  '#94a3b8': '그레이',
  '#334155': '슬레이트',
  '#0f172a': '블랙 네이비',
};

function colorName(hex: string): string {
  return COLOR_NAMES[hex.toLowerCase()] ?? hex.toUpperCase();
}

export const JERSEY_PATTERN_OPTIONS: { id: JerseyPattern; label: string }[] = [
  { id: 'solid', label: '솔리드' },
  { id: 'stripes', label: '세로줄' },
  { id: 'pinstripes', label: '핀스트라이프' },
  { id: 'hoops', label: '가로줄' },
  { id: 'sash', label: '사선' },
  { id: 'half', label: '하프' },
  { id: 'chevron', label: 'V 쉐브론' },
  { id: 'quarters', label: '쿼터' },
  { id: 'center_band', label: '센터 밴드' },
  { id: 'chest_band', label: '체스트 밴드' },
  { id: 'checkered', label: '체커보드' },
  { id: 'gradient', label: '그라데이션' },
];

/** v14.0 the outfits free to wear or already earned (the random look picks from these only) */
export function getOpenOutfitOptions(
  gender: ManagerGenderId,
  mastery: MasteryStorageState | null | undefined,
): OutfitOption[] {
  return getOutfitOptionsForGender(gender).filter((opt) => !lockedOutfitMastery(mastery, opt.id));
}

/** v14.0 the mastery that keeps an outfit shut; what is already worn stays open, on either gender */
export function getOutfitLock(
  mastery: MasteryStorageState | null | undefined,
  outfitId: ManagerOutfitId,
  worn: readonly ManagerOutfitId[],
): MasteryDefinition | null {
  const lock = lockedOutfitMastery(mastery, outfitId);
  return lock && worn.some((id) => masteryForOutfit(id) === lock) ? null : lock;
}

export interface ProfileCustomizerModalProps {
  initialNickname: string;
  initialAvatar: ManagerAvatarConfig;
  initialClubProfile: UserClubProfile;
  title?: string;
  managerLabel?: string;
  confirmLabel?: string;
  onApply: (payload: {
    nickname: string;
    avatar: ManagerAvatarConfig;
    clubProfile: UserClubProfile;
  }) => void;
  onClose: () => void;
}

export function ProfileCustomizerModal({
  initialNickname,
  initialAvatar,
  initialClubProfile,
  title = '감독 · 구단 커스텀',
  managerLabel = '감독 이름 (최대 14자)',
  confirmLabel = '저장 · 적용',
  onApply,
  onClose,
}: ProfileCustomizerModalProps) {
  const [nickname, setNickname] = useState<string>(initialNickname);
  const [avatar, setAvatar] = useState<ManagerAvatarConfig>(() =>
    normalizeAvatarForGender(initialAvatar),
  );
  const [clubProfile, setClubProfile] = useState<UserClubProfile>(() =>
    normalizeClubProfile(initialClubProfile),
  );
  const [presets, setPresets] = useState<ClubPreset[]>(() => loadClubPresets());
  // v14.0 one read while the window is open: the career line and the earned outfits
  const [legacy] = useState(() => loadLegacyState());
  const [openedOutfit] = useState<ManagerOutfitId>(avatar.outfit);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showTransientNotice = (msg: string) => {
    setSavedNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setSavedNotice(null);
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activeGender: ManagerGenderId =
    avatar.gender === 'female' ? 'female' : 'male';
  const isBald = avatar.hairStyle === 'bald' || avatar.hairStyle === 'shaved';
  const genderHairOptions = getHairStyleOptionsForGender(activeGender);
  const genderOutfitOptions = getOutfitOptionsForGender(activeGender).map((opt) => ({
    ...opt,
    lock: getOutfitLock(legacy.mastery, opt.id, [openedOutfit, avatar.outfit]),
  }));
  const openOutfitCount = genderOutfitOptions.filter((opt) => !opt.lock).length;

  const handleGenderChange = (nextGender: ManagerGenderId) => {
    if (nextGender === activeGender) return;
    setAvatar((prev) => normalizeAvatarForGender(prev, nextGender));
  };

  const handleRandomizeAvatar = () => {
    const pick = <T,>(arr: readonly T[]): T =>
      arr[Math.floor(Math.random() * arr.length)];
    const hairList = getHairStyleOptionsForGender(activeGender);
    const outfitList = getOpenOutfitOptions(activeGender, legacy.mastery);
    setAvatar({
      gender: activeGender,
      skinTone: pick(SKIN_TONE_OPTIONS).id,
      hairStyle: pick(hairList).id,
      hairColor: pick(HAIR_COLOR_OPTIONS).id,
      outfit: pick(outfitList).id,
    });
  };

  const handleSwapJerseyColors = () => {
    setClubProfile((prev) => ({
      ...prev,
      primaryColor: prev.secondaryColor,
      secondaryColor: prev.primaryColor,
    }));
  };

  const handleRandomizeJersey = () => {
    const pick = <T,>(arr: readonly T[]): T =>
      arr[Math.floor(Math.random() * arr.length)];
    const primary = pick(PRIMARY_COLORS);
    const secondaryCandidates = SECONDARY_COLORS.filter(
      (c) => c.toLowerCase() !== primary.toLowerCase(),
    );
    const secondary = pick(
      secondaryCandidates.length > 0 ? secondaryCandidates : SECONDARY_COLORS,
    );
    const pattern = pick(JERSEY_PATTERN_OPTIONS).id;
    setClubProfile((prev) => ({
      ...prev,
      primaryColor: primary,
      secondaryColor: secondary,
      pattern,
    }));
  };

  const handleApplyPreset = (preset: ClubPreset) => {
    setClubProfile(normalizeClubProfile(preset));
    if (preset.managerName) {
      setNickname(preset.managerName);
    }
    if (preset.managerAvatar) {
      setAvatar(normalizeAvatarForGender(preset.managerAvatar));
    }
    showTransientNotice(`'${preset.name}' 프리셋을 불러왔습니다.`);
  };

  const handleSaveAsPreset = () => {
    const cleanName = clubProfile.name.trim() || DEFAULT_USER_CLUB_PROFILE.name;
    const cleanShort = (
      clubProfile.shortName.trim() || DEFAULT_USER_CLUB_PROFILE.shortName
    )
      .toUpperCase()
      .slice(0, 4);
    const cleanManager = nickname.trim() || DEFAULT_MANAGER_NAME;
    const nextClub: UserClubProfile = normalizeClubProfile({
      ...clubProfile,
      name: cleanName,
      shortName: cleanShort,
    });
    setClubProfile(nextClub);
    setPresets(
      saveClubPreset(nextClub, {
        name: cleanManager,
        avatar,
      }),
    );
    showTransientNotice('프리셋에 저장했습니다.');
  };

  const handleDeletePreset = (id: string) => {
    setPresets(deleteClubPreset(id));
  };

  const handleConfirm = () => {
    const cleanName = clubProfile.name.trim() || DEFAULT_USER_CLUB_PROFILE.name;
    const cleanShort = (
      clubProfile.shortName.trim() || DEFAULT_USER_CLUB_PROFILE.shortName
    )
      .toUpperCase()
      .slice(0, 4);
    const cleanManager = nickname.trim() || DEFAULT_MANAGER_NAME;
    const finalClub: UserClubProfile = {
      ...clubProfile,
      name: cleanName,
      shortName: cleanShort,
    };
    rememberOutfitBeforeReward(openedOutfit, avatar.outfit);
    onApply({
      nickname: cleanManager,
      avatar,
      clubProfile: finalClub,
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <ModalBodyLock />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal-panel flex w-full max-w-4xl max-h-[90dvh] flex-col overflow-hidden break-keep"
      >
        {/* Top Bar */}
        <div className="modal-header shrink-0 sm:px-5">
          <h2 className="modal-title min-w-0">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="modal-close shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4">
          {/* Saved Presets Strip */}
          <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="hud-title text-xs tabular-nums whitespace-nowrap">
                저장된 프리셋 ({presets.length}/{MAX_CLUB_PRESETS})
              </div>
              <button
                type="button"
                onClick={handleSaveAsPreset}
                className="btn-ghost min-h-9 border-emerald-500/40 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
              >
                <Save className="h-3 w-3 shrink-0" />
                지금 모습 저장
              </button>
            </div>

            {savedNotice && (
              <div className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold text-emerald-300">
                {savedNotice}
              </div>
            )}

            {presets.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {presets.map((preset) => {
                  const isCurrent =
                    clubProfile.name.trim().toLowerCase() ===
                      preset.name.trim().toLowerCase() &&
                    clubProfile.primaryColor.toLowerCase() ===
                      preset.primaryColor.toLowerCase() &&
                    clubProfile.secondaryColor.toLowerCase() ===
                      preset.secondaryColor.toLowerCase() &&
                    clubProfile.pattern === preset.pattern;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => handleApplyPreset(preset)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        // Enter on the delete button inside must delete, not load the preset
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleApplyPreset(preset);
                        }
                      }}
                      className={`group relative flex items-center gap-2.5 rounded-md border p-2.5 text-left transition-colors duration-150 cursor-pointer ${
                        isCurrent
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-line bg-raised hover:border-line-strong hover:bg-hover'
                      }`}
                    >
                      {preset.managerAvatar ? (
                        <div className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md bg-canvas">
                          <PixelManagerAvatar
                            avatar={preset.managerAvatar}
                            clubPrimaryColor={preset.primaryColor}
                            clubSecondaryColor={preset.secondaryColor}
                            size={26}
                          />
                        </div>
                      ) : null}
                      <JerseySvg
                        primaryColor={preset.primaryColor}
                        secondaryColor={preset.secondaryColor}
                        pattern={preset.pattern}
                        label={preset.shortName}
                        size={28}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-extrabold text-white">
                          {preset.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {preset.managerName
                            ? `${preset.managerName} · ${preset.shortName}`
                            : preset.shortName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePreset(preset.id);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer shrink-0"
                        title="프리셋 삭제"
                        aria-label={`${preset.name} 프리셋 삭제`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state py-4">
                저장된 프리셋이 없습니다. 꾸민 뒤 [지금 모습 저장]을 누르세요.
              </div>
            )}
          </div>

          {/* 2-Column Customizer: Left = Manager Avatar, Right = Club & Jersey */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Left: Manager Avatar & Name */}
            <div className="rounded-lg border border-line bg-canvas p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="hud-title text-xs">감독 외형 · 이름</div>
                <button
                  type="button"
                  onClick={handleRandomizeAvatar}
                  className="btn-ghost min-h-9 px-2 py-1 text-[11px]"
                >
                  <Shuffle className="h-3 w-3 text-emerald-400 shrink-0" />
                  랜덤 외형
                </button>
              </div>

              {/* v12.88 on a phone the preview stays in view while hair / colour / outfit are picked */}
              <div className="flex items-center gap-3 max-md:sticky max-md:top-0 max-md:z-10 max-md:-mx-4 max-md:bg-canvas max-md:px-4 max-md:py-2">
                <div className="flex h-20 w-18 shrink-0 items-center justify-center rounded-md border border-line bg-raised">
                  <PixelManagerAvatar
                    avatar={avatar}
                    clubPrimaryColor={clubProfile.primaryColor}
                    clubSecondaryColor={clubProfile.secondaryColor}
                    size={58}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <label
                    htmlFor="profile-custom-manager-name"
                    className="block text-[10px] font-bold text-slate-400"
                  >
                    {managerLabel}
                  </label>
                  <input
                    id="profile-custom-manager-name"
                    type="text"
                    maxLength={14}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="감독 이름 입력"
                    className="w-full min-h-9 rounded-md border border-line-strong bg-raised px-3 py-1.5 text-xs font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus:border-emerald-400"
                  />
                </div>
              </div>

              {/* Gender */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400">성별</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {GENDER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleGenderChange(opt.id)}
                      className={`min-h-9 rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        activeGender === opt.id
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                          : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      {opt.id === 'male' ? '남성 감독' : '여성 감독'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skin Tone */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400">피부톤</div>
                <div className="flex flex-wrap gap-1.5">
                  {SKIN_TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, skinTone: opt.id }))
                      }
                      className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        avatar.skinTone === opt.id
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                          : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/40"
                        style={{ backgroundColor: opt.base }}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hair Style */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold tabular-nums text-slate-400">
                    헤어스타일 ({genderHairOptions.length}종)
                  </span>
                  {isBald && (
                    <span className="font-bold text-amber-300">명장 광택</span>
                  )}
                  {avatar.hairStyle === 'cap' && (
                    <span className="font-bold text-sky-300">팀 색을 따라갑니다</span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {genderHairOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAvatar((prev) => ({ ...prev, hairStyle: opt.id }))
                      }
                      className={`min-h-8 rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 cursor-pointer truncate ${
                        avatar.hairStyle === opt.id
                          ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                          : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hair Color */}
              {!isBald && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-slate-400">
                    머리색 ({HAIR_COLOR_OPTIONS.length}종)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HAIR_COLOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setAvatar((prev) => ({ ...prev, hairColor: opt.id }))
                        }
                        className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                          avatar.hairColor === opt.id
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                            : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-slate-400/32"
                          style={{ backgroundColor: opt.base }}
                        />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Outfit */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold tabular-nums text-slate-400">
                  감독 의상 ({openOutfitCount < genderOutfitOptions.length ? `${openOutfitCount}/` : ''}
                  {genderOutfitOptions.length}종)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {genderOutfitOptions.map((opt) => {
                    const swatch = opt.usesTeamColor
                      ? clubProfile.primaryColor
                      : opt.previewColor;
                    const lockedText = opt.lock
                      ? `${opt.label} · 잠김 · ${opt.lock.condition}`
                      : undefined;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(opt.lock)}
                        title={lockedText}
                        aria-label={lockedText}
                        onClick={() =>
                          setAvatar((prev) => ({ ...prev, outfit: opt.id }))
                        }
                        className={`inline-flex min-h-8 min-w-0 items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-[11px] font-semibold transition-colors duration-150 ${
                          opt.lock
                            ? 'cursor-not-allowed border-line bg-raised text-slate-500'
                            : avatar.outfit === opt.id
                              ? 'cursor-pointer border-emerald-500/60 bg-emerald-500/10 text-white'
                              : 'cursor-pointer border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                        }`}
                      >
                        {opt.lock ? (
                          <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-400/32"
                            style={{ backgroundColor: swatch }}
                          />
                        )}
                        <span className="min-w-0 line-clamp-2 break-keep leading-tight">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                {openOutfitCount < genderOutfitOptions.length && (
                  <p className="pt-0.5 text-[11px] leading-snug text-slate-400">
                    잠긴 의상은 명예의 전당 마스터리 도감에서 엽니다.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Club Name & Jersey Customizer */}
            <div className="rounded-lg border border-line bg-canvas p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="hud-title hud-title--sky text-xs">구단명 · 유니폼</div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSwapJerseyColors}
                    className="btn-ghost min-h-9 px-2 py-1 text-[11px]"
                  >
                    <ArrowLeftRight className="h-3 w-3 text-sky-400 shrink-0" />
                    색상 반전
                  </button>
                  <button
                    type="button"
                    onClick={handleRandomizeJersey}
                    className="btn-ghost min-h-9 px-2 py-1 text-[11px]"
                  >
                    <Shuffle className="h-3 w-3 text-sky-400 shrink-0" />
                    랜덤 유니폼
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-20 w-18 shrink-0 items-center justify-center rounded-md border border-line bg-raised">
                  <JerseySvg
                    primaryColor={clubProfile.primaryColor}
                    secondaryColor={clubProfile.secondaryColor}
                    pattern={clubProfile.pattern}
                    label={clubProfile.shortName}
                    size={54}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <label
                      htmlFor="profile-custom-club-name"
                      className="block text-[10px] font-bold text-slate-400 mb-0.5"
                    >
                      구단명 (최대 20자)
                    </label>
                    <input
                      id="profile-custom-club-name"
                      type="text"
                      maxLength={20}
                      value={clubProfile.name}
                      onChange={(e) =>
                        setClubProfile((prev) => ({
                          ...prev,
                          name: e.target.value,
                        }))
                      }
                      placeholder="예: FC 유나이티드 드림"
                      className="w-full min-h-9 rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-custom-club-short"
                      className="block text-[10px] font-bold text-slate-400 mb-0.5"
                    >
                      구단 약칭 (최대 4자)
                    </label>
                    <input
                      id="profile-custom-club-short"
                      type="text"
                      maxLength={4}
                      value={clubProfile.shortName}
                      onChange={(e) =>
                        setClubProfile((prev) => ({
                          ...prev,
                          shortName: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="예: FUD"
                      className="w-24 min-h-9 rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs font-bold text-white uppercase outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus:border-sky-400"
                    />
                  </div>
                </div>
              </div>

              {/* Jersey Pattern */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-slate-400">
                  유니폼 패턴 ({JERSEY_PATTERN_OPTIONS.length}종)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {JERSEY_PATTERN_OPTIONS.map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() =>
                        setClubProfile((prev) => ({ ...prev, pattern: pat.id }))
                      }
                      className={`min-h-8 rounded-md border px-1.5 py-1.5 text-[11px] font-bold transition-colors duration-150 cursor-pointer truncate ${
                        clubProfile.pattern === pat.id
                          ? 'border-sky-400/70 bg-sky-500/12 text-white'
                          : 'border-line bg-raised text-slate-400 hover:border-line-strong hover:text-slate-200'
                      }`}
                    >
                      {pat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Color */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-400">
                    메인 색
                  </span>
                  <label className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line-strong px-2 py-1 text-[10px] font-bold tabular-nums text-slate-300 cursor-pointer hover:border-sky-400 hover:bg-hover">
                    <input
                      type="color"
                      aria-label="메인 색 직접 고르기"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(clubProfile.primaryColor)
                          ? clubProfile.primaryColor
                          : '#10b981'
                      }
                      onChange={(e) =>
                        setClubProfile((prev) => ({
                          ...prev,
                          primaryColor: e.target.value,
                        }))
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>{clubProfile.primaryColor.toUpperCase()}</span>
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRIMARY_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`메인 색 ${colorName(hex)}`}
                      title={colorName(hex)}
                      onClick={() =>
                        setClubProfile((prev) => ({ ...prev, primaryColor: hex }))
                      }
                      className={`h-7 w-7 sm:h-6 sm:w-6 rounded-md border-2 transition cursor-pointer ${
                        clubProfile.primaryColor.toLowerCase() ===
                        hex.toLowerCase()
                          ? 'border-white'
                          : 'border-line-strong opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Secondary Color */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-400">
                    보조 색
                  </span>
                  <label className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line-strong px-2 py-1 text-[10px] font-bold tabular-nums text-slate-300 cursor-pointer hover:border-sky-400 hover:bg-hover">
                    <input
                      type="color"
                      aria-label="보조 색 직접 고르기"
                      value={
                        /^#[0-9a-fA-F]{6}$/.test(clubProfile.secondaryColor)
                          ? clubProfile.secondaryColor
                          : '#0f172a'
                      }
                      onChange={(e) =>
                        setClubProfile((prev) => ({
                          ...prev,
                          secondaryColor: e.target.value,
                        }))
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>{clubProfile.secondaryColor.toUpperCase()}</span>
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SECONDARY_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`보조 색 ${colorName(hex)}`}
                      title={colorName(hex)}
                      onClick={() =>
                        setClubProfile((prev) => ({
                          ...prev,
                          secondaryColor: hex,
                        }))
                      }
                      className={`h-7 w-7 sm:h-6 sm:w-6 rounded-md border-2 transition cursor-pointer ${
                        clubProfile.secondaryColor.toLowerCase() ===
                        hex.toLowerCase()
                          ? 'border-white'
                          : 'border-line-strong opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <ManagerCareerBanner
            profile={legacy.careerProfile}
            compact
          />
        </div>

        {/* Footer */}
        <div className="modal-footer shrink-0 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost px-4 py-2 text-xs"
          >
            취소
          </button>
          <button
            id="mp-apply-custom-profile-btn"
            type="button"
            onClick={handleConfirm}
            className="btn-primary min-w-0 px-5 py-2 text-xs"
          >
            <Check className="h-4 w-4 shrink-0" />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
