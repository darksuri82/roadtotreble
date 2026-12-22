import { textWidthUnits } from './playerShortName';

/** Size of a one-line name tag over a pixel room (11px bold text in a small bordered box). */
export const NAME_TAG_HEIGHT = 15;
export const NAME_TAG_FONT_PX = 11;

export function nameTagWidth(text: string, padding = 12): number {
  return Math.ceil(textWidthUnits(text) * NAME_TAG_FONT_PX + padding);
}

export interface TagRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface NameTagInput {
  id: string;
  /** Centre and top edge of the tag at its usual place, in screen pixels. */
  cx: number;
  top: number;
  width: number;
  /** Places to try in order, as a move from `top`. */
  offsets: readonly number[];
  /** The face of the tag's own person (one of `faces`): it never pushes the tag away. */
  ownFace?: TagRect;
}

/** v12.91.0 With people this small on screen a tag is as big as a man, so it may only touch its own. */
export const SMALL_FIGURE_PX = 30;

/**
 * Where a tag under the boots may move: one row lower or right over his own head. Any further and it reads as
 * the name of the man below, so a figure drawn small has only the two places that touch it.
 */
export function nameTagOffsets(feetTop: number, headTop: number): number[] {
  const row = NAME_TAG_HEIGHT + 1;
  const overHead = headTop - row - feetTop;
  return feetTop - headTop < SMALL_FIGURE_PX ? [0, overHead] : [0, row, overHead];
}

function hits(a: TagRect, b: TagRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * Keeps name tags readable: earlier tags keep their place, a later one moves up or down to its next free
 * place, and only a tag with no place left is hidden (`null`). `solid` boxes (buttons) are never covered;
 * `faces` are left free as long as a place without one exists, and so are whole `bodies` after that.
 * `strict` hides a tag that has only places over somebody left.
 */
export function placeNameTags(
  tags: readonly NameTagInput[],
  solid: readonly TagRect[] = [],
  faces: readonly TagRect[] = [],
  bodies: readonly TagRect[] = [],
  strict = false,
): Map<string, number | null> {
  const placed: TagRect[] = [...solid];
  const out = new Map<string, number | null>();
  for (const tag of tags) {
    const rectAt = (offset: number): TagRect => ({
      left: tag.cx - tag.width / 2,
      right: tag.cx + tag.width / 2,
      top: tag.top + offset,
      bottom: tag.top + offset + NAME_TAG_HEIGHT,
    });
    const free = tag.offsets.filter((o) => !placed.some((b) => hits(rectAt(o), b)));
    const offFaces = free.filter((o) => !faces.some((f) => f !== tag.ownFace && hits(rectAt(o), f)));
    const offBodies = offFaces.find((o) => !bodies.some((b) => hits(rectAt(o), b)));
    const best = offBodies ?? (strict ? null : (offFaces[0] ?? free[0] ?? null));
    out.set(tag.id, best);
    if (best !== null) placed.push(rectAt(best));
  }
  return out;
}
