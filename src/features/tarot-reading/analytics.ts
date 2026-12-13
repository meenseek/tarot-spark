"use client";

import type {
  ReadingStyleId,
  SpreadId,
  TarotCardId,
  TopicId,
} from "@/domain/tarot";
import type { Locale } from "@/i18n/config";
import type { PublicQuestionId } from "@/features/reading-questions/registry";
import type { ReadingUrlAttribution } from "./reading-state";

export type InstantReadingEventName =
  | "instant_reading_request"
  | "instant_reading_success"
  | "instant_reading_unavailable"
  | "instant_reading_view";

export type AnalyticsEventName =
  | InstantReadingEventName
  | "topic_click"
  | "draw_start"
  | "card_selected"
  | "result_view"
  | "prompt_copy"
  | "share_click"
  | "share_result";

export type ShareMethod =
  | "kakaotalk"
  | "native"
  | "copy_url"
  | "instagram_image";

export type ShareOutcome =
  | "shared"
  | "opened"
  | "copied"
  | "download_started"
  | "cancelled"
  | "failed";

type ReadingAnalyticsContext = {
  readonly locale: Locale;
  readonly topic_id: TopicId;
} & AnalyticsAttributionPayload;

export type AnalyticsAttributionPayload =
  | {
      readonly campaign?: never;
      readonly source?: never;
    }
  | {
      readonly campaign: ReadingUrlAttribution["campaignId"];
      readonly source: ReadingUrlAttribution["sourceId"];
    };

type DrawAnalyticsContext = ReadingAnalyticsContext & {
  readonly draw_style_id: ReadingStyleId;
  readonly spread_id: SpreadId;
  readonly style_id: ReadingStyleId;
  readonly question_id?: PublicQuestionId;
};

type ResultPayload = DrawAnalyticsContext & { readonly card_count: number };

type AnalyticsEventPayloads = Record<InstantReadingEventName, ResultPayload> & {
  readonly topic_click: ReadingAnalyticsContext;
  readonly draw_start: DrawAnalyticsContext;
  readonly card_selected: DrawAnalyticsContext & {
    readonly card_order: number;
    readonly card_id: TarotCardId;
  };
  readonly result_view: ResultPayload;
  readonly prompt_copy: DrawAnalyticsContext & {
    readonly card_count: number;
    readonly surface: "reading_result";
  };
  readonly share_click: DrawAnalyticsContext & {
    readonly card_count: number;
    readonly method: ShareMethod;
  };
  readonly share_result: DrawAnalyticsContext & {
    readonly card_count: number;
    readonly method: ShareMethod;
    readonly outcome: ShareOutcome;
  };
};

const analyticsReadyEvent = "tarot_spark_analytics_ready";

declare global {
  interface Window {
    tarotSparkAnalyticsEpoch?: number;
    tarotSparkAnalyticsReady?: boolean;
  }
}

export type AnalyticsInvocation = {
  readonly eligible: boolean;
  readonly epoch: number;
};

export function getAnalyticsAttributionPayload(
  attribution: ReadingUrlAttribution | undefined,
): AnalyticsAttributionPayload {
  return attribution
    ? {
        campaign: attribution.campaignId,
        source: attribution.sourceId,
      }
    : {};
}

export function trackEvent<Name extends AnalyticsEventName>(
  name: Name,
  payload: AnalyticsEventPayloads[Name],
) {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent("tarot_spark_event", {
      detail: {
        name,
        payload,
      },
    }),
  );
}

export function trackInstantReading(payload: ResultPayload) {
  const invocation = captureAnalyticsInvocation();
  function emit(name: InstantReadingEventName) {
    if (isAnalyticsInvocationEligible(invocation)) trackEvent(name, payload);
  }
  emit("instant_reading_request");
  let viewed = false;
  return {
    success: () => emit("instant_reading_success"),
    unavailable: () => emit("instant_reading_unavailable"),
    view() {
      if (viewed) return;
      viewed = true;
      emit("instant_reading_view");
    },
  };
}

export function runWhenAnalyticsReady(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  if (window.tarotSparkAnalyticsReady) {
    callback();
    return () => undefined;
  }

  const listener = () => {
    callback();
  };

  window.addEventListener(analyticsReadyEvent, listener, { once: true });

  return () => {
    window.removeEventListener(analyticsReadyEvent, listener);
  };
}

export function captureAnalyticsInvocation(): AnalyticsInvocation {
  if (typeof window === "undefined") {
    return { eligible: false, epoch: 0 };
  }

  return {
    eligible: Boolean(window.tarotSparkAnalyticsReady),
    epoch: window.tarotSparkAnalyticsEpoch ?? 0,
  };
}

export function isAnalyticsInvocationEligible(invocation: AnalyticsInvocation) {
  return (
    invocation.eligible &&
    Boolean(window.tarotSparkAnalyticsReady) &&
    invocation.epoch === (window.tarotSparkAnalyticsEpoch ?? 0)
  );
}

export function announceAnalyticsReady() {
  if (!window.tarotSparkAnalyticsReady) {
    window.tarotSparkAnalyticsEpoch =
      (window.tarotSparkAnalyticsEpoch ?? 0) + 1;
  }
  window.tarotSparkAnalyticsReady = true;
  window.dispatchEvent(new Event(analyticsReadyEvent));
}

export function clearAnalyticsReady() {
  if (window.tarotSparkAnalyticsReady) {
    window.tarotSparkAnalyticsEpoch =
      (window.tarotSparkAnalyticsEpoch ?? 0) + 1;
  }
  window.tarotSparkAnalyticsReady = false;
}
