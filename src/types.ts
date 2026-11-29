export type Format = "" | "physical" | "ebook" | "edoc";

export interface Book {
  id: number;
  title: string;
  author: string;
  publisher: string;
  tags: string[];
  description: string;
  format: Format | string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface BookInput {
  title: string;
  author: string;
  publisher: string;
  tags: string[];
  description: string;
  format: Format | string;
}

export interface Settings {
  dataDir: string;
  defaultDataDir: string;
  isDefault: boolean;
  warning: { dir: string; error: string } | null;
  version: string;
}

export interface Relocated {
  settings: Settings;
  reusedExisting: boolean;
}

export interface ImportSummary {
  added: number;
  skipped: number;
}
