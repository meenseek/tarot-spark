import "server-only";

export const openaiInstantReadingModel = "gpt-6.3-astra";

export type InstantReadingProviderConfig = {
  readonly apiKey: string;
};

export function isInstantReadingEnabled() {
  return process.env["TAROT_INSTANT_READING_ENABLED"] === "true";
}

export function isInstantReadingQuestionEnabled() {
  return (
    isInstantReadingEnabled() &&
    process.env["TAROT_INSTANT_READING_QUESTION_ENABLED"] === "true"
  );
}

export function getInstantReadingProviderConfig():
  | InstantReadingProviderConfig
  | undefined {
  const apiKey = process.env["OPENAI_API_KEY"]?.trim();

  return apiKey ? { apiKey } : undefined;
}
