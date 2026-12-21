import { formatPitchPlayerShortName } from '../../utils/playerShortName';

/** v12.88: family name on phones (the pitch-label rule), full name from `sm` up */
export function ResponsivePlayerName({
  name,
  maxChars = 7,
}: {
  name: string;
  maxChars?: number;
}) {
  const short = formatPitchPlayerShortName(name, maxChars);
  if (short === name) return <>{name}</>;
  return (
    <>
      <span className="sm:hidden" title={name}>
        {short}
      </span>
      <span className="hidden sm:inline">{name}</span>
    </>
  );
}
