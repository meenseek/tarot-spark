import { Button } from "@measure-twice/react";
import { useId, useState, type MouseEvent } from "react";
import { TarotCardBack } from "@/components/visual/TarotCardBack";
import {
  drawCards,
  type DrawnCard,
  type LocaleTarotData,
} from "@/domain/tarot";
import type { TarotReadingCopy } from "../i18n";

type DrawDeckProps = {
  readonly cards: LocaleTarotData["cards"];
  readonly count: number;
  readonly copy: TarotReadingCopy;
  readonly drawLabel: string;
  readonly disabled: boolean;
  readonly onCancel?: (() => void) | undefined;
  readonly onDraw: (
    event: MouseEvent<HTMLButtonElement>,
    cards: DrawnCard[],
  ) => void;
};

const positions = [0, 1, 2, 3, 4, 5, 6];

export function DrawDeck({
  cards,
  count,
  copy,
  drawLabel,
  disabled,
  onCancel,
  onDraw,
}: DrawDeckProps) {
  const id = useId();
  const [hand, setHand] = useState<DrawnCard[]>([]);
  const [picks, setPicks] = useState<number[]>([]);
  const full = picks.length === count;

  function choose(index: number) {
    if (picks.includes(index)) {
      setPicks(picks.filter((pick) => pick !== index));
    } else if (!full) {
      if (!hand.length) setHand(drawCards(cards, positions.length));
      setPicks([...picks, index]);
    }
  }

  function reveal(event: MouseEvent<HTMLButtonElement>) {
    const selected = picks.flatMap((index) => hand.slice(index, index + 1));
    const remaining = cards.filter(
      (card) => !selected.some((pick) => pick.card.id === card.id),
    );
    onDraw(
      event,
      full
        ? selected
        : [...selected, ...drawCards(remaining, count - selected.length)],
    );
  }

  return (
    <>
      <fieldset
        className="grid min-w-0 gap-1"
        disabled={disabled}
        data-testid="draw-deck"
      >
        <legend className="sr-only">{copy.deck.choose}</legend>
        <div className="ts-hand mx-auto grid w-full max-w-md grid-cols-7">
          {positions.map((index) => {
            const order = picks.indexOf(index);
            return (
              <button
                type="button"
                key={index}
                aria-pressed={order >= 0}
                aria-describedby={
                  order >= 0 ? `${id}-order-${index}` : undefined
                }
                aria-label={`${copy.deck.card} ${index + 1}`}
                disabled={full && order < 0}
                className="ts-pick relative rounded-ts-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action"
                onClick={() => choose(index)}
              >
                <span className="ts-pick-art pointer-events-none absolute inset-0">
                  <TarotCardBack className="h-full w-full" />
                  {order >= 0 && (
                    <span
                      id={`${id}-order-${index}`}
                      className="absolute inset-0 m-auto grid size-6 place-items-center rounded-full bg-ts-action text-sm font-semibold text-ts-on-action"
                    >
                      <span className="sr-only">{copy.deck.order} </span>
                      {order + 1}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <p
          aria-live="polite"
          aria-atomic="true"
          className="text-center text-sm leading-6 text-ts-muted"
        >
          {full
            ? copy.deck.ready
            : picks.length
              ? copy.deck.undo
              : copy.deck.choose}
          <span className="ml-2 font-semibold tabular-nums text-ts-action">
            {picks.length} / {count}
          </span>
        </p>
      </fieldset>
      <div
        className={`grid gap-2 ${onCancel ? "sm:grid-cols-2" : ""}`}
        data-testid="reading-setup-actions"
      >
        {onCancel && (
          <Button
            className="ts-secondary-action"
            onClick={onCancel}
            tone="neutral"
            type="button"
            variant="outline"
          >
            {copy.cancelEdit}
          </Button>
        )}
        <Button className="ts-primary-action" onClick={reveal} type="button">
          {full ? copy.deck.reveal : picks.length ? copy.deck.fill : drawLabel}
        </Button>
      </div>
    </>
  );
}
