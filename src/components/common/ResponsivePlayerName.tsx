import { formatPitchPlayerShortName, playerFamilyName, squadCardNames } from '../../utils/playerShortName';

/**
 * v12.88: family name on phones (the pitch-label rule), full name from `sm` up. With the names of the
 * player's `squad`, one who shares the family name gets the label of the pitch cards instead.
 */
export function ResponsivePlayerName({
  name,
  maxChars = 7,
  squad,
}: {
  name: string;
  maxChars?: number;
  squad?: readonly (string | null | undefined)[];
}) {
  const label = squad ? squadCardNames(squad)(name) : null;
  const short =
    label !== null && label !== playerFamilyName(name) ? label : formatPitchPlayerShortName(name, maxChars);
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
