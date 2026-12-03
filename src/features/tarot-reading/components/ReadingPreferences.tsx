import { Radio, RadioGroup } from "@measure-twice/react";
import type { Spread, SpreadId } from "@/domain/tarot";
import type { TarotReadingCopy } from "../i18n";

type ReadingPreferencesProps = {
  readonly copy: TarotReadingCopy;
  readonly onSpreadChange: (spreadId: SpreadId) => void;
  readonly selectedSpreadId: SpreadId;
  readonly spreads: readonly Spread[];
};

export function ReadingPreferences({
  copy,
  onSpreadChange,
  selectedSpreadId,
  spreads,
}: ReadingPreferencesProps) {
  return (
    <details
      aria-label={copy.personalizationHeading}
      className="grid gap-2 border-t border-ts-divider pt-2"
      data-testid="reading-preferences"
    >
      <summary className="cursor-pointer py-3 text-sm font-semibold text-ts-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action">
        {copy.personalizationHeading}
        <span className="ml-2 font-normal text-ts-muted">
          {spreads.find((spread) => spread.id === selectedSpreadId)?.label}
        </span>
      </summary>
      <RadioGroup
        announceError={false}
        className="ts-choice-group ts-choice-group--settings"
        legend={copy.spreadSelectorLabel}
        name="tarot-spread"
        onValueChange={(value) => onSpreadChange(value as SpreadId)}
        value={selectedSpreadId}
      >
        {spreads.map((spread) => (
          <Radio
            appearance="card"
            key={spread.id}
            label={spread.label}
            value={spread.id}
            wrapperClassName="ts-choice-card ts-choice-card--setting"
          />
        ))}
      </RadioGroup>
    </details>
  );
}
