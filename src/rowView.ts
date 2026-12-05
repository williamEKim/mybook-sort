// What one list row shows (docs/design.md section 4): title and author, the place line, at most two tags with a
// "+N" for the rest, and a one-line snippet only when the search matched nothing the row shows.

import { isHiddenTag } from "./pin";
import type { Hit } from "./search";

export const ROW_TAGS = 2;

export interface RowTags {
  /** Indexes into `book.tags` of the chips shown, matched tags first, then in stored order. */
  shown: number[];
  /** Visible tags left out of the row (the "+N"). */
  more: number;
  /** Matched tags that did not fit in the row. */
  hiddenMatched: number[];
}

/** Picks the tag chips of a row. Hidden tags (`loc:`, `status:`) are never counted. */
export function rowTags(tags: readonly string[], tagRanges: Hit["tagRanges"], max = ROW_TAGS): RowTags {
  const visible = tags.map((_, i) => i).filter((i) => !isHiddenTag(tags[i]));
  const isMatched = (i: number) => (tagRanges[i]?.length ?? 0) > 0;
  const ordered = [...visible.filter(isMatched), ...visible.filter((i) => !isMatched(i))];
  const shown = ordered.slice(0, max);
  return { shown, more: visible.length - shown.length, hiddenMatched: ordered.slice(max).filter(isMatched) };
}

export type SnippetField = "description" | "publisher" | "tags";

/**
 * The field to show as a one-line snippet, or null. Only when every match is in a field the row does not show:
 * the description, the publisher, or tags pushed behind the "+N". The first of those, in that order, wins.
 */
export function snippetField(hit: Pick<Hit, "ranges" | "tagRanges">, tags: RowTags): SnippetField | null {
  const has = (r: readonly unknown[] | undefined) => (r?.length ?? 0) > 0;
  if (has(hit.ranges.title) || has(hit.ranges.author)) return null;
  if (tags.shown.some((i) => has(hit.tagRanges[i]))) return null;
  if (has(hit.ranges.description)) return "description";
  if (has(hit.ranges.publisher)) return "publisher";
  if (tags.hiddenMatched.length) return "tags";
  return null;
}
