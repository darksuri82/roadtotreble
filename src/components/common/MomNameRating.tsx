import { splitRecordNameTag } from '../../types/player';

/** v12.88 MOM name with its era tag as a chip and the rating as 평점 (no stacked parentheses) */
export function MomNameRating({ name, rating }: { name: string; rating: number }) {
  const { base, tag } = splitRecordNameTag(name);
  return (
    <>
      <span className="font-bold">{base}</span>
      {tag && (
        <span className="ml-1 inline-block rounded border border-current/30 px-1 align-[1px] text-[9.5px] font-black leading-[1.4] opacity-80">
          {tag}
        </span>
      )}
      <span className="ml-1.5 whitespace-nowrap tabular-nums">평점 {rating.toFixed(1)}</span>
    </>
  );
}
