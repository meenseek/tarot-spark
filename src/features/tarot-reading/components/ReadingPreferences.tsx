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
    <fieldset
      className="ts-card-count"
      data-testid="reading-preferences"
      disabled={disabled}
    >
      <legend className="ts-card-count__legend">
        {copy.spreadSelectorLabel}
      </legend>
      <div className="ts-card-count__track">
        {spreads.map((spread) => (
          <label className="ts-card-count__option" key={spread.id}>
            <input
              checked={selectedSpreadId === spread.id}
              className="ts-card-count__input"
              name="tarot-spread"
              onChange={() => onSpreadChange(spread.id)}
              type="radio"
              value={spread.id}
            />
            <span className="ts-card-count__face">{spread.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
