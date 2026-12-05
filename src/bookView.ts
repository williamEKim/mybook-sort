// What the read-only book-info view shows (docs/design.md section 6): format, title, author, publisher, place,
// tags, description. Empty optional rows are left out; a blank author still shows as "unknown author".
// Hidden tags (`loc:`, `status:`) stay visible here, unlike in the list.

import type { Book } from "./types";

const KNOWN_FORMATS = ["physical", "ebook", "edoc"];

export interface BookViewFields {
  /** i18n key of the format line, or null when the book has none. */
  formatKey: string | null;
  title: string;
  /** null = the author is blank, shown as "unknown author". */
  author: string | null;
  /** null = no row. */
  publisher: string | null;
  tags: string[];
  /** null = no row. */
  description: string | null;
}

export function bookViewFields(book: Pick<Book, "title" | "author" | "publisher" | "tags" | "description" | "format">): BookViewFields {
  const text = (v: string) => (v.trim() ? v : null);
  return {
    formatKey: KNOWN_FORMATS.includes(book.format) ? `format.${book.format}` : null,
    title: book.title,
    author: text(book.author),
    publisher: text(book.publisher),
    tags: [...book.tags],
    description: text(book.description),
  };
}
