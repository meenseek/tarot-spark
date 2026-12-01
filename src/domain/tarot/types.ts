import type { ReadingStyleId, SpreadId, TarotCardId, TopicId } from "./ids";
import type { ReadingWritingMessages } from "./reading-writing";
import type { AnswerTargetId, ReadingTaxonomy } from "./taxonomy";

export type { ReadingStyleId, SpreadId, TarotCardId, TopicId } from "./ids";

export type Topic = {
  readonly id: TopicId;
  readonly taxonomy: ReadingTaxonomy;
  readonly label: string;
  readonly contextPlaceholder: string;
  readonly promptLead: string;
  readonly resultFrame: string;
  readonly safetyInstruction?: string;
};

export type AnswerTarget = {
  readonly id: AnswerTargetId;
  readonly instruction: string;
};

export type Spread = {
  readonly id: SpreadId;
  readonly label: string;
  readonly description: string;
  readonly promptLabel: string;
  readonly cardCount: 3 | 6;
};

export type ReadingStyle = {
  readonly id: ReadingStyleId;
  readonly label: string;
  readonly description: string;
  readonly instruction: string;
};

export type TarotCard = {
  readonly id: TarotCardId;
  readonly name: string;
  readonly meaning: string;
  readonly reflection: string;
};

export type PromptTemplate = ReadingWritingMessages & {
  readonly immersiveNarrationInstruction: string;
  readonly cardLine: string;
  readonly questionFocusBlock: string;
  readonly topicSafetyBlock: string;
  readonly topicFocusBlock: string;
  readonly userContextBlock: string;
  readonly prioritizeWrittenContext?: boolean;
  readonly lines: readonly string[];
};

export type DrawnCard = {
  readonly card: TarotCard;
};

export type LocaleTarotData = {
  readonly answerTargets: readonly AnswerTarget[];
  readonly topics: readonly Topic[];
  readonly spreads: readonly Spread[];
  readonly readingStyles: readonly ReadingStyle[];
  readonly promptTemplate: PromptTemplate;
  readonly cards: readonly TarotCard[];
};
