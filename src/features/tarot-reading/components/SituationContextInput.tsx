import { Textarea } from "@measure-twice/react";
import { maxUserContextLength } from "@/domain/tarot";
import type { TarotReadingCopy } from "../i18n";

type SituationContextInputProps = {
  readonly useResultNotice?: boolean;
  readonly continuing?: boolean;
  readonly contextCountLabel: string;
  readonly contextPlaceholder: string;
  readonly copy: TarotReadingCopy;
  readonly instantReadingQuestionAvailable: boolean;
  readonly onContextChange: (value: string) => void;
  readonly userContext: string;
};

export function SituationContextInput({
  useResultNotice = false,
  continuing = false,
  contextCountLabel,
  contextPlaceholder,
  copy,
  instantReadingQuestionAvailable,
  onContextChange,
  userContext,
}: SituationContextInputProps) {
  return (
    <section
      aria-label={copy.contextLabel}
      className="grid gap-2"
      data-testid="situation-context"
    >
      {!useResultNotice && (
        <p className="text-sm leading-6 text-ts-muted" id="tarot-context-help">
          {instantReadingQuestionAvailable
            ? copy.instantReading.questionNotice
            : copy.contextHelp}
        </p>
      )}
      <Textarea
        announceError={false}
        required={continuing}
        aria-describedby={
          useResultNotice
            ? "result-private-context tarot-context-count"
            : "tarot-context-help tarot-context-count"
        }
        className="ts-textarea-input ts-textarea-input--context"
        id="tarot-user-context"
        label={
          continuing
            ? copy.contextInputLabel
            : `${copy.contextInputLabel} (${copy.contextOptional})`
        }
        maxLength={maxUserContextLength}
        onChange={(event) =>
          onContextChange(
            event.currentTarget.value.slice(0, maxUserContextLength),
          )
        }
        placeholder={contextPlaceholder}
        rows={4}
        value={userContext}
        wrapperClassName="ts-field ts-context-field"
      />
      <div className="grid gap-1 text-xs leading-5 text-ts-muted">
        <p className="text-right tabular-nums" id="tarot-context-count">
          {contextCountLabel}
        </p>
      </div>
    </section>
  );
}
