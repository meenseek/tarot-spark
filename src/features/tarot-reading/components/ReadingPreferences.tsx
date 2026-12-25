import { Radio, RadioGroup } from "@measure-twice/react";
import type { Spread, SpreadId } from "@/domain/tarot";
import type { TarotReadingCopy } from "../i18n";

type ReadingPreferencesProps = {
  readonly copy: TarotReadingCopy;
  readonly disabled: boolean;
  readonly onSpreadChange: (spreadId: SpreadId) => void;
  readonly selectedSpreadId: SpreadId;
  readonly spreads: readonly Spread[];
};

export function ReadingPreferences({
  copy,
  disabled,
  onSpreadChange,
  selectedSpreadId,
  spreads,
}: ReadingPreferencesProps) {
  return (
    <RadioGroup
      announceError={false}
      className="ts-choice-group ts-choice-group--settings min-w-0"
      data-testid="reading-preferences"
      disabled={disabled}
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
  );
}
