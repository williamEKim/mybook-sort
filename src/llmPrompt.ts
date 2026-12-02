// The text a user pastes into an AI chat together with photos of their shelves, so the AI answers with a CSV that
// mybooksort can import. The wording lives in the locale files; this only puts the pieces together.

export function buildPrompt(t: (key: string, vars?: Record<string, string | number>) => string, layoutText: string | null): string {
  const parts = [t("llm.intro"), t("llm.flow", { place: layoutText ? t("llm.askPlace") : t("llm.noPlace") }), t("llm.csv"), t("llm.rules"), t("llm.exclude"), t("llm.work"), t("llm.answer")];
  if (layoutText) parts.splice(3, 0, t("llm.layout", { layout: layoutText }));
  return parts.join("\n\n");
}
