import { useEffect, useMemo, useRef, useState } from 'react';
import { buildChronicleCards } from '../../../engine/dynastyChronicleEngine';
import { toMatchSpritePlayer } from '../../../engine/matchSpriteArt';
import { lookFromSquadRecords } from '../../../engine/playerArtIdentity';
import type { ChronicleCard } from '../../../types/chronicle';
import type { ClubTier } from '../../../types/clubBusiness';
import type { DynastyPlayerCareerRecord, DynastySeasonSnapshot } from '../../../types/dynasty';
import type { ManagerAvatarConfig, UserClubProfile } from '../../../types/game';
import type { Player } from '../../../types/player';
import { keepScoreTogether } from '../../../utils/numberFormat';
import { pickChroniclePicture, storyOf } from './chronicleDesk';
import { ChronicleVignette, type ChronicleCast } from './ChronicleVignette';

export interface DynastyChronicleSectionProps {
  id: string;
  clubTier?: ClubTier;
  clubProfile: UserClubProfile;
  managerName: string;
  managerAvatar: ManagerAvatarConfig;
  seasonSnapshots: readonly DynastySeasonSnapshot[];
  /** the ledger as it was saved: a list rebuilt from the squads holds guesses */
  ledger?: Readonly<Record<string, DynastyPlayerCareerRecord>>;
  finalStarters: readonly Player[];
  finalBench: readonly Player[];
}

/** A picture is hundreds of paths: it is drawn when the card comes near the screen, and stays */
function ChronicleCardView({ card, cast, picture, clubProfile }: { card: ChronicleCard; cast: ChronicleCast; picture: string; clubProfile: UserClubProfile }) {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const frameRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const frame = frameRef.current;
    if (near || !frame) return undefined;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: '160px' },
    );
    watcher.observe(frame);
    return () => watcher.disconnect();
  }, [near]);

  // the picture is 360 dots wide: edge to edge on a phone, dot for dot beside the text on anything wider.
  // The page and the archive window both keep 16 px at each side, and only one of them is as wide as the screen
  return (
    <article className="flex min-w-0 flex-col overflow-hidden border-y border-line bg-panel max-sm:-mx-4 sm:flex-row sm:items-start sm:gap-4 sm:rounded-lg sm:border sm:p-3">
      <div ref={frameRef} className="flex shrink-0 justify-center overflow-hidden border-b border-line bg-canvas sm:w-[362px] sm:rounded-md sm:border">
        <div className="aspect-[360/144] w-full min-w-[360px] shrink-0">
          {near && (
            <ChronicleVignette
              id={card.id}
              picture={picture}
              clubPrimary={clubProfile.primaryColor}
              clubSecondary={clubProfile.secondaryColor}
              rivalPrimary={card.rival?.primary}
              rivalSecondary={card.rival?.secondary}
              rivalManager={card.rival?.manager}
              scene={card.scene}
              cast={cast}
            />
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-4 py-3.5 sm:min-h-[146px] sm:p-0">
        <div className="space-y-1">
          <span className="hud-chip">{card.label}</span>
          <h4 className="text-sm font-black leading-snug text-white sm:text-base">{keepScoreTogether(card.headline)}</h4>
        </div>
        <p className="text-xs leading-relaxed text-slate-300 sm:text-[13px]">{keepScoreTogether(card.body)}</p>
        <dl className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {card.chips.map((c) => (
            <div key={c.label} className="flex items-baseline gap-1.5 rounded border border-line bg-canvas px-2 py-1 text-[11px]">
              <dt className="text-slate-400">{c.label}</dt>
              <dd className="font-extrabold tabular-nums text-slate-100">{keepScoreTogether(c.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

export function DynastyChronicleSection({
  id,
  clubTier,
  clubProfile,
  managerName,
  managerAvatar,
  seasonSnapshots,
  ledger,
  finalStarters,
  finalBench,
}: DynastyChronicleSectionProps) {
  const cards = useMemo(
    () => buildChronicleCards({ id, clubName: clubProfile.name, managerName, clubTier, seasonSnapshots, ledger }),
    [id, clubProfile.name, managerName, clubTier, seasonSnapshots, ledger],
  );
  const shown = useMemo(() => {
    const records = [
      ...[...seasonSnapshots].reverse().flatMap((s) => [...(s.startersSnapshot ?? []), ...(s.benchSnapshot ?? [])]),
      ...finalStarters,
      ...finalBench,
    ];
    return cards.map((card) => {
      const look = card.person ? lookFromSquadRecords(records, card.person) : undefined;
      const cast: ChronicleCast = { manager: managerAvatar, ...(look ? { player: toMatchSpritePlayer(look) } : {}) };
      return { card, cast, picture: pickChroniclePicture(card.id, storyOf(card, cast.player?.isGk), id) };
    });
  }, [id, cards, seasonSnapshots, finalStarters, finalBench, managerAvatar]);

  if (shown.length === 0) {
    return <div className="empty-state py-6">이 기록에는 남은 이야기가 없습니다.</div>;
  }
  return (
    <div className="space-y-3">
      {shown.map(({ card, cast, picture }) => (
        <ChronicleCardView key={card.id} card={card} cast={cast} picture={picture} clubProfile={clubProfile} />
      ))}
    </div>
  );
}
