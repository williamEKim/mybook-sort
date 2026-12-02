// Pinning a book is a tag, `status:pinned`: it travels with backups and CSV like any tag and needs no schema change.
// Tags that start with `loc:` (see locTag.ts) or `status:` are working data, not labels, so they are not shown as chips.

import { isLocTag } from "./locTag";
import type { Book } from "./types";

export const PIN_TAG = "status:pinned";

export const isStatusTag = (tag: string): boolean => /^status:/i.test(tag);

/** Tags the interface keeps out of sight (cards, the tag bar, tag suggestions). */
export const isHiddenTag = (tag: string): boolean => isLocTag(tag) || isStatusTag(tag);

export const isPinned = (b: Pick<Book, "tags">): boolean => b.tags.some((t) => t.toLowerCase() === PIN_TAG);

/** The tags of a book with the pin switched on or off; other tags keep their order. */
export function withPin(tags: readonly string[], on: boolean): string[] {
  const rest = tags.filter((t) => t.toLowerCase() !== PIN_TAG);
  return on ? [...rest, PIN_TAG] : rest;
}
