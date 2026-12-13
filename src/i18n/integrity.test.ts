import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  answerTargetIds,
  careerQuestionDefinitions,
  careerQuestionFocusIds,
  getTopicTaxonomy,
  publicQuestionDefinitions,
  readingDomainIds,
  readingStyleIds,
  readingWritingProfileIds,
  selfQuestionDefinitions,
  selfQuestionFocusIds,
  spreadIds,
  tarotCardIds,
  topicIds,
} from "@/domain/tarot";
import { publicPageIds } from "@/features/public-pages";
import {
  relationshipQuestionDefinitions,
  relationshipQuestionFocusIds,
} from "@/features/relationship-questions/registry";
import enDailyQuestion from "@/messages/en/daily-question.json";
import enCareerQuestions from "@/messages/en/career-questions.json";
import enPublicPages from "@/messages/en/public-pages.json";
import enPrivacyConsent from "@/messages/en/privacy-consent.json";
import enRelationshipFlow from "@/messages/en/relationship-flow.json";
import enRelationshipQuestions from "@/messages/en/relationship-questions.json";
import enSelfQuestions from "@/messages/en/self-questions.json";
import enTarotMessages from "@/messages/en/tarot-domain.json";
import enTarotQuestions from "@/messages/en/tarot-questions.json";
import enCopy from "@/messages/en/tarot-reading.json";
import koDailyQuestion from "@/messages/ko/daily-question.json";
import koCareerQuestions from "@/messages/ko/career-questions.json";
import koPublicPages from "@/messages/ko/public-pages.json";
import koPrivacyConsent from "@/messages/ko/privacy-consent.json";
import koRelationshipFlow from "@/messages/ko/relationship-flow.json";
import koRelationshipQuestions from "@/messages/ko/relationship-questions.json";
import koSelfQuestions from "@/messages/ko/self-questions.json";
import koTarotMessages from "@/messages/ko/tarot-domain.json";
import koTarotQuestions from "@/messages/ko/tarot-questions.json";
import koCopy from "@/messages/ko/tarot-reading.json";
import {
  defaultLocale,
  prefixedLocales,
  supportedLocales,
  type Locale,
} from "./config";
import { getTarotData } from "./tarot-data";
import { assertTemplatePlaceholders } from "./template";

const uiCopyByLocale = {
  en: enCopy,
  ko: koCopy,
} satisfies Record<Locale, unknown>;

const tarotMessagesByLocale = {
  en: enTarotMessages,
  ko: koTarotMessages,
} satisfies Record<Locale, unknown>;

const publicPageMessagesByLocale = {
  en: enPublicPages,
  ko: koPublicPages,
} satisfies Record<Locale, unknown>;

const dailyQuestionMessagesByLocale = {
  en: enDailyQuestion,
  ko: koDailyQuestion,
} satisfies Record<Locale, unknown>;

const privacyConsentMessagesByLocale = {
  en: enPrivacyConsent,
  ko: koPrivacyConsent,
} satisfies Record<Locale, unknown>;

const relationshipFlowMessagesByLocale = {
  en: enRelationshipFlow,
  ko: koRelationshipFlow,
} satisfies Record<Locale, unknown>;

const relationshipQuestionMessagesByLocale = {
  en: enRelationshipQuestions,
  ko: koRelationshipQuestions,
} satisfies Record<Locale, unknown>;

const careerQuestionMessagesByLocale = {
  en: enCareerQuestions,
  ko: koCareerQuestions,
} satisfies Record<Locale, unknown>;

const selfQuestionMessagesByLocale = {
  en: enSelfQuestions,
  ko: koSelfQuestions,
} satisfies Record<Locale, unknown>;

const tarotQuestionExplorerMessagesByLocale = {
  en: enTarotQuestions,
  ko: koTarotQuestions,
} satisfies Record<Locale, unknown>;

const jsonFiles = [
  {
    label: "messages/en/tarot-reading.json",
    path: "src/messages/en/tarot-reading.json",
  },
  {
    label: "messages/ko/tarot-reading.json",
    path: "src/messages/ko/tarot-reading.json",
  },
  {
    label: "messages/en/tarot-domain.json",
    path: "src/messages/en/tarot-domain.json",
  },
  {
    label: "messages/ko/tarot-domain.json",
    path: "src/messages/ko/tarot-domain.json",
  },
  {
    label: "messages/en/public-pages.json",
    path: "src/messages/en/public-pages.json",
  },
  {
    label: "messages/ko/public-pages.json",
    path: "src/messages/ko/public-pages.json",
  },
  {
    label: "messages/en/daily-question.json",
    path: "src/messages/en/daily-question.json",
  },
  {
    label: "messages/ko/daily-question.json",
    path: "src/messages/ko/daily-question.json",
  },
  {
    label: "messages/en/privacy-consent.json",
    path: "src/messages/en/privacy-consent.json",
  },
  {
    label: "messages/ko/privacy-consent.json",
    path: "src/messages/ko/privacy-consent.json",
  },
  {
    label: "messages/en/relationship-flow.json",
    path: "src/messages/en/relationship-flow.json",
  },
  {
    label: "messages/ko/relationship-flow.json",
    path: "src/messages/ko/relationship-flow.json",
  },
  {
    label: "messages/en/relationship-questions.json",
    path: "src/messages/en/relationship-questions.json",
  },
  {
    label: "messages/ko/relationship-questions.json",
    path: "src/messages/ko/relationship-questions.json",
  },
  {
    label: "messages/en/career-questions.json",
    path: "src/messages/en/career-questions.json",
  },
  {
    label: "messages/ko/career-questions.json",
    path: "src/messages/ko/career-questions.json",
  },
  {
    label: "messages/en/self-questions.json",
    path: "src/messages/en/self-questions.json",
  },
  {
    label: "messages/ko/self-questions.json",
    path: "src/messages/ko/self-questions.json",
  },
  {
    label: "messages/en/tarot-questions.json",
    path: "src/messages/en/tarot-questions.json",
  },
  {
    label: "messages/ko/tarot-questions.json",
    path: "src/messages/ko/tarot-questions.json",
  },
] as const;

type JsonSchema =
  | "string"
  | "boolean"
  | readonly [JsonSchema]
  | JsonOptionalSchema
  | {
      readonly [key: string]: JsonSchema;
    };
type JsonObjectSchema = {
  readonly [key: string]: JsonSchema;
};
type JsonOptionalSchema = {
  readonly __optional: JsonSchema;
};

const uiCopySchema = {
  metadata: {
    title: "string",
    description: "string",
  },
  brand: "string",
  heading: "string",
  intro: "string",
  personalizationHeading: "string",
  spreadSelectorLabel: "string",
  contextLabel: "string",
  contextInputLabel: "string",
  contextOptional: "string",
  contextHelp: "string",
  contextCountLabel: "string",
  topicSelectorLabel: "string",
  topicSelectorDescription: "string",
  topicSelectLabel: "string",
  topicGroupRelationship: "string",
  topicGroupCareer: "string",
  topicGroupSelf: "string",
  questionPickerSummary: "string",
  questionPickerCount: "string",
  questionPickerIntro: "string",
  selectedQuestionLabel: "string",
  selectedQuestionFocusLabel: "string",
  clearQuestionLabel: "string",
  cardCountLabel: "string",
  deck: {
    choose: "string",
    card: "string",
    order: "string",
    undo: "string",
    ready: "string",
    reveal: "string",
    fill: "string",
    contact: "string",
    feelings: "string",
    silence: "string",
    manager: "string",
    move: "string",
    interview: "string",
    priority: "string",
    focus: "string",
    delay: "string",
    browse: "string",
    sample: "string",
  },
  drawButton: "string",
  drawStatus: "string",
  resultHeading: "string",
  cardOverviewLabel: "string",
  currentReadingSettings: "string",
  customizeCurrent: "string",
  customizeCurrentIntro: "string",
  editNextReading: "string",
  redrawSameSettings: "string",
  editNextHeading: "string",
  editNextIntro: "string",
  editLocaleNotice: "string",
  cancelEdit: "string",
  workspaceLabel: "string",
  sharedReading: {
    heading: "string",
    intro: "string",
    createOwn: "string",
  },
  instantReading: {
    ready: "string",
    previous: "string",
    follow: "string",
    followNotice: "string",
    startFresh: "string",
    generate: "string",
    questionNotice: "string",
    editQuestion: "string",
    editQuestionHelp: "string",
    loading: "string",
    cancel: "string",
    retry: "string",
    unavailable: "string",
    disclosure: "string",
    resultHeading: "string",
    entryIntro: "string",
    available: "string",
    unsupportedTopic: "string",
    koreanOnly: "string",
  },
  promptReady: "string",
  promptContextIncluded: "string",
  promptCopySuccess: "string",
  promptContentDisclosure: "string",
  promptContentClose: "string",
  cardDetailsDisclosure: "string",
  shareOptionsDisclosure: "string",
  cardDetails: {
    meaning: "string",
    reflection: "string",
  },
  generatedPromptLabel: "string",
  copyPrompt: "string",
  instantContextNotice: "string",
  copyUrl: "string",
  copiedUrl: "string",
  instagramImageShare: "string",
  instagramImageDownload: "string",
  instagramImagePreparing: "string",
  instagramImageShared: "string",
  instagramImageDownloadStarted: "string",
  instagramImagePrepareFailed: "string",
  kakaoShare: "string",
  kakaoShared: "string",
  share: "string",
  shared: "string",
  promptCopyBlockedAction: "string",
  shareBlockedAction: "string",
  manualShareUrlLabel: "string",
  emptyHeading: "string",
  emptyBody: "string",
  moneyDisclaimer: "string",
  disclaimer: "string",
  languageSwitchLabel: "string",
  dailyQuestionLink: "string",
  dailyReturn: "string",
  socialImageAlt: "string",
  shareTitle: "string",
  shareText: "string",
} as const satisfies JsonSchema;

const tarotMessagesSchema = {
  answerTargets: exactRecordSchema(answerTargetIds, {
    instruction: "string",
  }),
  promptTemplate: {
    narrationInstruction: "string",
    immersiveNarrationInstruction: "string",
    readingInstructions: ["string"],
    questionWritingInstructions: optionalSchema(
      exactRecordSchema(
        publicQuestionDefinitions.map(({ id }) => id),
        optionalSchema("string"),
      ),
    ),
    writingProfiles: exactRecordSchema(readingWritingProfileIds, {
      instruction: "string",
      example: "string",
      deepExample: optionalSchema("string"),
      overviewInstruction: optionalSchema("string"),
    }),
    cardLine: "string",
    questionFocusBlock: "string",
    topicSafetyBlock: "string",
    topicFocusBlock: "string",
    userContextBlock: "string",
    prioritizeWrittenContext: "boolean",
    lines: ["string"],
  },
  spreads: exactRecordSchema(spreadIds, {
    label: "string",
    description: "string",
    promptLabel: "string",
  }),
  readingStyles: exactRecordSchema(readingStyleIds, {
    label: "string",
    description: "string",
    instruction: "string",
  }),
  topics: exactRecordSchema(topicIds, {
    label: "string",
    contextPlaceholder: "string",
    promptLead: "string",
    resultFrame: "string",
    safetyInstruction: optionalSchema("string"),
  }),
} satisfies JsonSchema;

const publicPageMessagesSchema = {
  brand: "string",
  homeLabel: "string",
  languageSwitchLabel: "string",
  pageNavigationLabel: "string",
  questionExplorerLinkLabel: "string",
  skipToContentLabel: "string",
  pages: exactRecordSchema(publicPageIds, {
    metadata: {
      title: "string",
      description: "string",
    },
    linkLabel: "string",
    title: "string",
    intro: "string",
    sections: [
      {
        heading: "string",
        paragraphs: ["string"],
        items: optionalSchema(["string"]),
        ordered: optionalSchema("boolean"),
      },
    ],
    disclaimer: optionalSchema("string"),
    cta: optionalSchema({
      heading: "string",
      body: "string",
      label: "string",
    }),
    related: optionalSchema({
      heading: "string",
      labels: ["string"],
    }),
  }),
} satisfies JsonSchema;

const dailyQuestionMessagesSchema = {
  metadata: {
    title: "string",
    description: "string",
  },
  brand: "string",
  cardArtRetry: "string",
  eyebrow: "string",
  heading: "string",
  intro: "string",
  loadingLabel: "string",
  todayCardLabel: "string",
  meaningLabel: "string",
  questionLabel: "string",
  deckNote: "string",
  homeLink: "string",
  languageSwitchLabel: "string",
  disclaimer: "string",
} satisfies JsonSchema;

const privacyConsentMessagesSchema = {
  heading: "string",
  body: "string",
  analyticsLabel: "string",
  analyticsDescription: "string",
  advertisingLabel: "string",
  advertisingDescription: "string",
  saveChoices: "string",
  rejectOptional: "string",
  settingsButton: "string",
  storageError: "string",
} satisfies JsonSchema;

const relationshipFlowMessagesSchema = {
  metadata: {
    title: "string",
    description: "string",
  },
  cardArtRetry: "string",
  eyebrow: "string",
  heading: "string",
  intro: "string",
  heroCtaButton: "string",
  benefitsHeading: "string",
  benefits: [
    {
      title: "string",
      body: "string",
    },
  ],
  stepsHeading: "string",
  steps: [
    {
      title: "string",
      body: "string",
    },
  ],
  exampleEyebrow: "string",
  exampleHeading: "string",
  exampleBody: "string",
  exampleDetails: [
    {
      title: "string",
      body: "string",
    },
  ],
  faqHeading: "string",
  faqs: [
    {
      question: "string",
      answer: "string",
    },
  ],
  ctaHeading: "string",
  ctaBody: "string",
  ctaButton: "string",
  deepCtaButton: "string",
  privacyNote: "string",
  disclaimer: "string",
} satisfies JsonSchema;

const relationshipQuestionMessagesSchema = {
  metadata: {
    title: "string",
    description: "string",
  },
  eyebrow: "string",
  title: "string",
  intro: "string",
  methodHeading: "string",
  methodIntro: "string",
  methodGuideLinkLabel: "string",
  methodSteps: ["string"],
  comparisonHeading: "string",
  weakQuestionLabel: "string",
  weakQuestion: "string",
  strongQuestionLabel: "string",
  strongQuestion: "string",
  browseHeading: "string",
  categoryNavigationLabel: "string",
  workedExampleHeading: "string",
  workedExampleBody: "string",
  workedExampleItems: ["string"],
  disclaimer: "string",
  categories: exactRecordSchema(relationshipQuestionFocusIds, {
    title: "string",
    intro: "string",
  }),
  questions: exactRecordSchema(
    relationshipQuestionDefinitions.map(({ id }) => id),
    {
      title: "string",
      summary: "string",
      focus: "string",
      ctaLabel: "string",
    },
  ),
} satisfies JsonSchema;

const careerQuestionMessagesSchema = {
  categories: exactRecordSchema(careerQuestionFocusIds, {
    title: "string",
    intro: "string",
  }),
  questions: exactRecordSchema(
    careerQuestionDefinitions.map(({ id }) => id),
    {
      title: "string",
      summary: "string",
      focus: "string",
      ctaLabel: "string",
    },
  ),
} satisfies JsonSchema;

const selfQuestionMessagesSchema = {
  categories: exactRecordSchema(selfQuestionFocusIds, {
    title: "string",
    intro: "string",
  }),
  questions: exactRecordSchema(
    selfQuestionDefinitions.map(({ id }) => id),
    {
      title: "string",
      summary: "string",
      focus: "string",
      ctaLabel: "string",
    },
  ),
} satisfies JsonSchema;

const tarotQuestionExplorerMessagesSchema = {
  metadata: {
    title: "string",
    description: "string",
  },
  eyebrow: "string",
  title: "string",
  intro: "string",
  resultContext: "string",
  browseHeading: "string",
  categoryNavigationLabel: "string",
  disclaimer: "string",
  domains: exactRecordSchema(readingDomainIds, {
    title: "string",
    intro: "string",
  }),
} satisfies JsonSchema;

describe("i18n integrity", () => {
  it("keeps locale files aligned with supported locales", () => {
    expect(Object.keys(uiCopyByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(tarotMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(publicPageMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(dailyQuestionMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(privacyConsentMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(relationshipFlowMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(relationshipQuestionMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(careerQuestionMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(selfQuestionMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
    expect(Object.keys(tarotQuestionExplorerMessagesByLocale).sort()).toEqual(
      [...supportedLocales].sort(),
    );
  });

  it("keeps prefixed locale paths canonical", () => {
    expect(prefixedLocales).not.toContain(defaultLocale);
    expect([...prefixedLocales, defaultLocale].sort()).toEqual(
      [...supportedLocales].sort(),
    );
  });

  it("keeps UI copy keys identical across locales", () => {
    expect(collectShapePaths(koCopy)).toEqual(collectShapePaths(enCopy));
  });

  it("keeps tarot message keys identical across locales", () => {
    expect(collectShapePaths(koTarotMessages)).toEqual(
      collectShapePaths(enTarotMessages),
    );
  });

  it("keeps public page message keys identical across locales", () => {
    expect(collectShapePaths(koPublicPages)).toEqual(
      collectShapePaths(enPublicPages),
    );
  });

  it("keeps daily question message keys identical across locales", () => {
    expect(collectShapePaths(koDailyQuestion)).toEqual(
      collectShapePaths(enDailyQuestion),
    );
  });

  it("keeps privacy consent message keys identical across locales", () => {
    expect(collectShapePaths(koPrivacyConsent)).toEqual(
      collectShapePaths(enPrivacyConsent),
    );
  });

  it("keeps relationship flow message keys identical across locales", () => {
    expect(collectShapePaths(koRelationshipFlow)).toEqual(
      collectShapePaths(enRelationshipFlow),
    );
  });

  it("keeps relationship question message keys identical across locales", () => {
    expect(collectShapePaths(koRelationshipQuestions)).toEqual(
      collectShapePaths(enRelationshipQuestions),
    );
  });

  it("keeps career question message keys identical across locales", () => {
    expect(collectShapePaths(koCareerQuestions)).toEqual(
      collectShapePaths(enCareerQuestions),
    );
  });

  it("keeps self question message keys identical across locales", () => {
    expect(collectShapePaths(koSelfQuestions)).toEqual(
      collectShapePaths(enSelfQuestions),
    );
  });

  it("keeps tarot question explorer keys identical across locales", () => {
    expect(collectShapePaths(koTarotQuestions)).toEqual(
      collectShapePaths(enTarotQuestions),
    );
  });

  it("matches supported locale JSON schemas exactly", () => {
    const schemaErrors = [
      ...collectLocaleSchemaErrors(uiCopyByLocale, uiCopySchema, "$.uiCopy"),
      ...collectLocaleSchemaErrors(
        tarotMessagesByLocale,
        tarotMessagesSchema,
        "$.tarotMessages",
      ),
      ...collectLocaleSchemaErrors(
        publicPageMessagesByLocale,
        publicPageMessagesSchema,
        "$.publicPageMessages",
      ),
      ...collectLocaleSchemaErrors(
        dailyQuestionMessagesByLocale,
        dailyQuestionMessagesSchema,
        "$.dailyQuestionMessages",
      ),
      ...collectLocaleSchemaErrors(
        privacyConsentMessagesByLocale,
        privacyConsentMessagesSchema,
        "$.privacyConsentMessages",
      ),
      ...collectLocaleSchemaErrors(
        relationshipFlowMessagesByLocale,
        relationshipFlowMessagesSchema,
        "$.relationshipFlowMessages",
      ),
      ...collectLocaleSchemaErrors(
        relationshipQuestionMessagesByLocale,
        relationshipQuestionMessagesSchema,
        "$.relationshipQuestionMessages",
      ),
      ...collectLocaleSchemaErrors(
        careerQuestionMessagesByLocale,
        careerQuestionMessagesSchema,
        "$.careerQuestionMessages",
      ),
      ...collectLocaleSchemaErrors(
        selfQuestionMessagesByLocale,
        selfQuestionMessagesSchema,
        "$.selfQuestionMessages",
      ),
      ...collectLocaleSchemaErrors(
        tarotQuestionExplorerMessagesByLocale,
        tarotQuestionExplorerMessagesSchema,
        "$.tarotQuestionExplorerMessages",
      ),
    ];

    expect(schemaErrors).toEqual([]);
  });

  it("materializes tarot data in canonical id order", () => {
    for (const locale of supportedLocales) {
      const data = getTarotData(locale);

      expect(
        data.answerTargets.map((answerTarget) => answerTarget.id),
        `answer target order for ${locale}`,
      ).toEqual(answerTargetIds);
      expect(
        data.topics.map((topic) => topic.id),
        `topic order for ${locale}`,
      ).toEqual(topicIds);
      expect(
        data.topics.map(({ id, taxonomy }) => [id, taxonomy]),
        `topic taxonomy for ${locale}`,
      ).toEqual(topicIds.map((id) => [id, getTopicTaxonomy(id)]));
      expect(
        data.spreads.map((spread) => spread.id),
        `spread order for ${locale}`,
      ).toEqual(spreadIds);
      expect(
        data.readingStyles.map((style) => style.id),
        `reading style order for ${locale}`,
      ).toEqual(readingStyleIds);
      expect(
        data.cards.map((card) => card.id),
        `card order for ${locale}`,
      ).toEqual(tarotCardIds);
    }
  });

  it("keeps template placeholders exact", () => {
    const templateErrors = supportedLocales.flatMap((locale) => {
      const copy = uiCopyByLocale[locale];
      const tarotMessages = tarotMessagesByLocale[locale];

      return [
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot-reading.cardCountLabel`,
          copy.cardCountLabel,
          ["count"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot-reading.contextCountLabel`,
          copy.contextCountLabel,
          ["count", "max"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot-reading.questionPickerCount`,
          copy.questionPickerCount,
          ["count"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot-reading.shareText`,
          copy.shareText,
          ["cardNames", "topicLabel"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.cardLine`,
          tarotMessages.promptTemplate.cardLine,
          ["cardIndex", "cardMeaning", "cardName"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.questionFocusBlock`,
          tarotMessages.promptTemplate.questionFocusBlock,
          ["questionFocus"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.topicFocusBlock`,
          tarotMessages.promptTemplate.topicFocusBlock,
          ["topicPromptLead"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.topicSafetyBlock`,
          tarotMessages.promptTemplate.topicSafetyBlock,
          ["topicSafetyInstruction"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.userContextBlock`,
          tarotMessages.promptTemplate.userContextBlock,
          ["userContext"],
        ),
        ...collectTemplatePlaceholderErrors(
          `${locale} tarot promptTemplate.lines`,
          tarotMessages.promptTemplate.lines.join("\n"),
          [
            "answerTargetInstruction",
            "cards",
            "readingFocusBlock",
            "readingInstructions",
            "readingStyleInstruction",
            "spreadLabel",
            "topicSafetyBlock",
            "topicLabel",
            "userContextBlock",
          ],
        ),
      ];
    });

    expect(templateErrors).toEqual([]);
  });

  it("does not duplicate JSON object keys", () => {
    const duplicateKeys = jsonFiles.flatMap(({ label, path: jsonPath }) => {
      const text = readFileSync(path.join(process.cwd(), jsonPath), "utf8");
      return findDuplicateJsonKeys(text).map((duplicate) => ({
        ...duplicate,
        file: label,
      }));
    });

    expect(duplicateKeys).toEqual([]);
  });

  it("does not leave localized strings blank", () => {
    const blankStrings = [
      ...collectBlankStringPaths(uiCopyByLocale, "$.uiCopyByLocale"),
      ...collectBlankStringPaths(tarotMessagesByLocale, "$.tarotMessages"),
      ...collectBlankStringPaths(
        publicPageMessagesByLocale,
        "$.publicPageMessages",
      ),
      ...collectBlankStringPaths(
        dailyQuestionMessagesByLocale,
        "$.dailyQuestionMessages",
      ),
      ...collectBlankStringPaths(
        privacyConsentMessagesByLocale,
        "$.privacyConsentMessages",
      ),
      ...collectBlankStringPaths(
        relationshipFlowMessagesByLocale,
        "$.relationshipFlowMessages",
      ),
      ...collectBlankStringPaths(
        relationshipQuestionMessagesByLocale,
        "$.relationshipQuestionMessages",
      ),
      ...collectBlankStringPaths(
        careerQuestionMessagesByLocale,
        "$.careerQuestionMessages",
      ),
      ...collectBlankStringPaths(
        selfQuestionMessagesByLocale,
        "$.selfQuestionMessages",
      ),
      ...collectBlankStringPaths(
        tarotQuestionExplorerMessagesByLocale,
        "$.tarotQuestionExplorerMessages",
      ),
    ];

    expect(blankStrings).toEqual([]);
  });
});

function exactRecordSchema(
  keys: readonly string[],
  itemSchema: JsonSchema,
): JsonObjectSchema {
  return Object.fromEntries(keys.map((key) => [key, itemSchema]));
}

function optionalSchema(schema: JsonSchema): JsonOptionalSchema {
  return { __optional: schema };
}

function collectLocaleSchemaErrors<T extends Record<Locale, unknown>>(
  localizedValues: T,
  schema: JsonSchema,
  path: string,
) {
  return supportedLocales.flatMap((locale) =>
    collectSchemaErrors(localizedValues[locale], schema, `${path}.${locale}`),
  );
}

function collectSchemaErrors(
  value: unknown,
  schema: JsonSchema,
  path: string,
): string[] {
  if (isOptionalSchema(schema)) {
    return value === undefined
      ? []
      : collectSchemaErrors(value, schema.__optional, path);
  }

  if (schema === "string") {
    return typeof value === "string" ? [] : [`${path} expected string`];
  }

  if (schema === "boolean") {
    return typeof value === "boolean" ? [] : [`${path} expected boolean`];
  }

  if (Array.isArray(schema)) {
    if (!Array.isArray(value)) {
      return [`${path} expected array`];
    }

    const itemSchema = schema[0];

    if (itemSchema === undefined) {
      return value.length === 0 ? [] : [`${path} expected empty array`];
    }

    return value.flatMap((item, index) =>
      collectSchemaErrors(item, itemSchema, `${path}[${index}]`),
    );
  }

  if (!isRecord(value)) {
    return [`${path} expected object`];
  }

  const objectSchema = schema as JsonObjectSchema;
  const expectedKeys = Object.keys(objectSchema).sort();
  const actualKeys = Object.keys(value).sort();
  const missingKeys = expectedKeys.filter(
    (key) => !actualKeys.includes(key) && !isOptionalSchema(objectSchema[key]),
  );
  const unexpectedKeys = actualKeys.filter(
    (key) => !expectedKeys.includes(key),
  );
  const keyErrors = [
    formatSchemaKeyError(path, "missing", missingKeys),
    formatSchemaKeyError(path, "unexpected", unexpectedKeys),
  ].filter((message): message is string => message !== undefined);

  return [
    ...keyErrors,
    ...expectedKeys.flatMap((key) => {
      const childSchema = objectSchema[key];

      if (childSchema === undefined || !(key in value)) {
        return [];
      }

      return collectSchemaErrors(value[key], childSchema, `${path}.${key}`);
    }),
  ];
}

function isOptionalSchema(
  schema: JsonSchema | undefined,
): schema is JsonOptionalSchema {
  return (
    typeof schema === "object" &&
    schema !== null &&
    !Array.isArray(schema) &&
    Object.keys(schema).length === 1 &&
    "__optional" in schema
  );
}

function formatSchemaKeyError(
  path: string,
  label: string,
  keys: readonly string[],
) {
  return keys.length > 0
    ? `${path} ${label} keys: ${keys.join(", ")}`
    : undefined;
}

function collectTemplatePlaceholderErrors(
  context: string,
  template: string,
  expectedKeys: readonly string[],
) {
  try {
    assertTemplatePlaceholders(template, expectedKeys, context);
    return [];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

function collectShapePaths(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) {
    return [
      path,
      ...value.flatMap((item, index) =>
        collectShapePaths(item, `${path}[${index}]`),
      ),
    ];
  }

  if (isRecord(value)) {
    return [
      path,
      ...Object.keys(value)
        .sort()
        .flatMap((key) => collectShapePaths(value[key], `${path}.${key}`)),
    ];
  }

  return [path];
}

function collectBlankStringPaths(value: unknown, path = "$"): string[] {
  if (typeof value === "string") {
    return value.trim().length === 0 ? [path] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      collectBlankStringPaths(item, `${path}[${index}]`),
    );
  }

  if (isRecord(value)) {
    return Object.keys(value).flatMap((key) =>
      collectBlankStringPaths(value[key], `${path}.${key}`),
    );
  }

  return [];
}

function findDuplicateJsonKeys(text: string) {
  const duplicates: { readonly key: string; readonly offset: number }[] = [];
  const stack: { readonly keys: Set<string> }[] = [];
  let index = 0;

  while (index < text.length) {
    const character = text[index];

    if (character === "{") {
      stack.push({ keys: new Set<string>() });
      index += 1;
      continue;
    }

    if (character === "}") {
      stack.pop();
      index += 1;
      continue;
    }

    if (character !== '"') {
      index += 1;
      continue;
    }

    const parsedString = parseJsonString(text, index);
    const nextTokenIndex = findNextNonWhitespaceIndex(text, parsedString.end);

    if (stack.length > 0 && text[nextTokenIndex] === ":") {
      const currentObject = stack[stack.length - 1];

      if (currentObject?.keys.has(parsedString.value)) {
        duplicates.push({ key: parsedString.value, offset: index });
      }

      currentObject?.keys.add(parsedString.value);
    }

    index = parsedString.end;
  }

  return duplicates;
}

function parseJsonString(text: string, start: number) {
  let index = start + 1;
  let value = "";

  while (index < text.length) {
    const character = text[index];

    if (character === "\\") {
      value += text[index + 1] ?? "";
      index += 2;
      continue;
    }

    if (character === '"') {
      return { value, end: index + 1 };
    }

    value += character;
    index += 1;
  }

  throw new Error(`Unterminated JSON string at offset ${start}.`);
}

function findNextNonWhitespaceIndex(text: string, start: number) {
  let index = start;

  while (/\s/.test(text[index] ?? "")) {
    index += 1;
  }

  return index;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
