"use client";

import {
  Button,
  InlineMessage,
  Textarea,
  TextField,
} from "@measure-twice/react";
import Image from "next/image";
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import { secondaryButtonClassName } from "@/components/visual/class-names";
import { TarotCardArt } from "@/components/visual/TarotCardArt";
import type { DrawnCard, InstantReading, ReadingTurn } from "@/domain/tarot";
import type { TarotReadingCopy } from "../i18n";
import type { CopyState, InstagramImageStatus, ShareFeedback } from "../types";
import {
  InstantReadingPanel,
  type InstantReadingStatus,
} from "./InstantReadingPanel";

type ReadingResultProps = {
  readonly cards: readonly DrawnCard[];
  readonly afterPromptAction?: ReactNode;
  readonly canShareInstagramImage: boolean;
  readonly copy: TarotReadingCopy;
  readonly copyState: CopyState;
  readonly currentCustomization?: ReactNode;
  readonly instantReadingNotice?: string | undefined;
  readonly hasKakaoShare: boolean;
  readonly hasNativeShare: boolean;
  readonly hasUserContext: boolean;
  readonly instagramImageStatus: InstagramImageStatus;
  readonly instantReading: InstantReading | undefined;
  readonly previousTurns: readonly ReadingTurn[];
  readonly onStartFresh: () => void;
  readonly onInstantReadingView?: (() => void) | undefined;
  readonly instantReadingEnabled: boolean;
  readonly instantReadingQuestionAvailable: boolean;
  readonly instantReadingStatus: InstantReadingStatus;
  readonly contextNotice?: string;
  readonly prompt: string;
  readonly promptReadyRef?: Ref<HTMLElement>;
  readonly reservePrivateContextSpace: boolean;
  readonly resultActions?: ReactNode;
  readonly shareFeedback: ShareFeedback | undefined;
  readonly shareUrl: string;
  readonly onInstagramShare: () => void;
  readonly onCancelInstantReading: () => void;
  readonly onGenerateInstantReading: () => void;
  readonly onKakaoShare: () => void;
  readonly onCopyPrompt: () => void;
  readonly onPrepareInstagramImage: () => void;
  readonly onShareReading: () => void;
};

export function ReadingResult({
  cards,
  afterPromptAction,
  canShareInstagramImage,
  copy,
  copyState,
  currentCustomization,
  instantReadingNotice,
  hasKakaoShare,
  hasNativeShare,
  hasUserContext,
  instagramImageStatus,
  instantReading,
  previousTurns,
  onStartFresh,
  instantReadingEnabled,
  onInstantReadingView,
  instantReadingQuestionAvailable,
  instantReadingStatus,
  contextNotice,
  prompt,
  promptReadyRef,
  reservePrivateContextSpace,
  resultActions,
  shareFeedback,
  shareUrl,
  onInstagramShare,
  onCancelInstantReading,
  onGenerateInstantReading,
  onKakaoShare,
  onCopyPrompt,
  onPrepareInstagramImage,
  onShareReading,
}: ReadingResultProps) {
  const cardDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const [cardDetailsOpen, setCardDetailsOpen] = useState(false);
  useEffect(() => {
    setCardDetailsOpen(cardDetailsRef.current?.open ?? false);
  }, []);
  const instantActionRef = useRef<HTMLButtonElement | null>(null);
  const promptDisclosureRef = useRef<HTMLDetailsElement | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shareDisclosureRef = useRef<HTMLDetailsElement | null>(null);
  const manualShareUrlRef = useRef<HTMLInputElement | null>(null);
  const hasShareFailure = shareFeedback?.status === "failed";
  const shareStatusText = getShareStatusText(
    copy,
    shareFeedback,
    instagramImageStatus,
  );

  useEffect(() => {
    if (copyState !== "failed") {
      return;
    }

    if (promptDisclosureRef.current) {
      promptDisclosureRef.current.open = true;
    }
    promptTextareaRef.current?.focus();
    promptTextareaRef.current?.select();
  }, [copyState]);

  useEffect(() => {
    if (!hasShareFailure) {
      return;
    }

    if (shareDisclosureRef.current) {
      shareDisclosureRef.current.open = true;
    }
    manualShareUrlRef.current?.focus();
    manualShareUrlRef.current?.select();
  }, [hasShareFailure]);

  const continuing =
    instantReadingQuestionAvailable &&
    previousTurns.length > 0 &&
    !instantReading;
  const showContextNotice =
    hasUserContext ||
    continuing ||
    (instantReadingQuestionAvailable && !!currentCustomization);
  const canAsk = instantReadingEnabled && instantReadingStatus !== "success";
  const isLoading = instantReadingStatus === "loading";
  const askFirst =
    instantReadingEnabled &&
    (!hasUserContext || instantReadingQuestionAvailable);

  const copyButton = (
    <Button
      className={askFirst ? "ts-secondary-action" : "ts-primary-action"}
      onClick={onCopyPrompt}
      {...(askFirst
        ? { tone: "neutral" as const, variant: "outline" as const }
        : {})}
      type="button"
    >
      {copy.copyPrompt}
    </Button>
  );
  return (
    <div className="grid gap-4">
      {cards.length > 0 ? (
        <>
          <section
            aria-labelledby="prompt-ready-heading"
            className="grid gap-3 rounded-ts-control border border-ts-divider bg-ts-canvas p-4 sm:p-5"
            data-analytics-result-view-target=""
            data-testid="prompt-ready"
            ref={promptReadyRef}
          >
            <h2
              className="font-ts-display text-xl font-semibold text-ts-ink [&:lang(ko)]:break-keep"
              id="prompt-ready-heading"
            >
              {instantReadingEnabled
                ? copy.instantReading.ready
                : copy.promptReady}
            </h2>
            <ol className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-ts-action">
              {cards.map(({ card }, index) => (
                <li key={card.id}>
                  {index + 1}. {card.name}
                </li>
              ))}
            </ol>
            {instantReadingNotice && (
              <p className="text-sm leading-6 text-ts-muted">
                {instantReadingNotice}
              </p>
            )}
            {contextNotice && (
              <p
                className="text-xs font-medium leading-5 text-ts-action"
                data-testid="result-context-notice"
              >
                {contextNotice}
              </p>
            )}
            {(showContextNotice || reservePrivateContextSpace) && (
              <p
                aria-hidden={!showContextNotice || undefined}
                className={`text-xs leading-5 text-ts-muted${showContextNotice ? "" : " invisible"}`}
                id="result-private-context"
              >
                {continuing
                  ? copy.instantReading.followNotice
                  : instantReadingQuestionAvailable
                    ? copy.instantReading.questionNotice
                    : instantReadingEnabled
                      ? copy.instantContextNotice
                      : copy.promptContextIncluded}
              </p>
            )}
            {continuing && (
              <button
                type="button"
                className="min-h-11 justify-self-start text-sm font-semibold text-ts-action underline underline-offset-4"
                onClick={onStartFresh}
              >
                {copy.instantReading.startFresh}
              </button>
            )}
            {instantReadingQuestionAvailable && currentCustomization}
            <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
              {!instantReadingQuestionAvailable && copyButton}
              {canAsk && (
                <Button
                  aria-describedby={
                    showContextNotice ? "result-private-context" : undefined
                  }
                  className={
                    askFirst ? "ts-primary-action" : "ts-secondary-action"
                  }
                  onClick={
                    isLoading
                      ? onCancelInstantReading
                      : onGenerateInstantReading
                  }
                  ref={instantActionRef}
                  disabled={continuing && !hasUserContext && !isLoading}
                  {...(askFirst
                    ? {}
                    : {
                        tone: "neutral" as const,
                        variant: "outline" as const,
                      })}
                  type="button"
                >
                  {isLoading
                    ? copy.instantReading.cancel
                    : instantReadingStatus === "unavailable"
                      ? copy.instantReading.retry
                      : copy.instantReading.generate}
                </Button>
              )}
              {instantReadingQuestionAvailable && copyButton}
            </div>
          </section>

          {copyState === "copied" && (
            <div
              aria-live="polite"
              data-testid="prompt-copy-success"
              role="status"
            >
              <InlineMessage className="ts-feedback" tone="success">
                {copy.promptCopySuccess}
              </InlineMessage>
            </div>
          )}

          {copyState === "failed" && (
            <div aria-live="polite" id="prompt-copy-failure" role="status">
              <InlineMessage className="ts-feedback" tone="danger">
                {copy.promptCopyBlockedAction}
              </InlineMessage>
            </div>
          )}

          {afterPromptAction}

          {instantReadingEnabled && (
            <InstantReadingPanel
              actionRef={instantActionRef}
              copy={copy.instantReading}
              reading={instantReading}
              onView={onInstantReadingView}
              status={instantReadingStatus}
            />
          )}
          {instantReadingQuestionAvailable && previousTurns.length > 0 && (
            <details
              data-testid="previous-reading"
              className="rounded-ts-control border border-ts-divider p-3"
            >
              <summary className="min-h-11 cursor-pointer py-2 font-semibold text-ts-action">
                {copy.instantReading.previous}
              </summary>
              {previousTurns.map((turn, index) => (
                <div
                  key={index}
                  className="grid gap-2 py-2 [overflow-wrap:anywhere]"
                >
                  <strong className="whitespace-pre-wrap">
                    {turn.question}
                  </strong>
                  <p className="whitespace-pre-wrap text-base leading-8">
                    {turn.answer}
                  </p>
                </div>
              ))}
            </details>
          )}
          {resultActions}
          {!instantReadingQuestionAvailable && currentCustomization}

          <details
            className="group rounded-ts-control border border-ts-divider bg-ts-surface"
            data-testid="prompt-content-disclosure"
            ref={promptDisclosureRef}
            suppressHydrationWarning
          >
            <summary className={disclosureSummaryClassName}>
              <span className="font-semibold text-ts-ink">
                <span className="group-open:hidden">
                  {copy.promptContentDisclosure}
                </span>
                <span className="hidden group-open:inline">
                  {copy.promptContentClose}
                </span>
              </span>
              <DisclosureChevron />
            </summary>
            <div className="border-t border-ts-divider p-4">
              <Textarea
                announceError={false}
                aria-describedby={
                  copyState === "failed" ? "prompt-copy-failure" : undefined
                }
                className="ts-readonly-control ts-textarea-input ts-textarea-input--prompt"
                label={copy.generatedPromptLabel}
                readOnly
                ref={promptTextareaRef}
                value={prompt}
                wrapperClassName="ts-field"
              />
            </div>
          </details>

          <details
            className="group rounded-ts-control border border-ts-divider bg-ts-surface"
            data-testid="card-details-disclosure"
            ref={cardDetailsRef}
            onToggle={(event) => setCardDetailsOpen(event.currentTarget.open)}
            suppressHydrationWarning
          >
            <summary className={disclosureSummaryClassName}>
              <span className="font-semibold text-ts-ink">
                {copy.cardDetailsDisclosure}
              </span>
              <span className="flex items-center gap-2 text-xs text-ts-muted">
                <span>{cards.length}</span>
                <DisclosureChevron />
              </span>
            </summary>
            <div
              className="grid gap-3 border-t border-ts-divider p-4"
              data-testid="card-detail-list"
            >
              {cards.map(({ card }, index) => (
                <article
                  className="grid gap-4 border-b border-ts-divider pb-6 last:border-0 last:pb-0"
                  key={card.id}
                >
                  <div className="grid gap-1 border-b border-ts-divider pb-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ts-action">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <h3 className="font-ts-display text-xl font-semibold text-ts-ink">
                      {card.name}
                    </h3>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
                    <div
                      className="relative mx-auto aspect-[5/7] w-[140px] overflow-hidden rounded-ts-inset bg-ts-surface sm:w-[180px]"
                      data-testid="card-detail-art"
                    >
                      {cardDetailsOpen && (
                        <TarotCardArt
                          cardId={card.id}
                          retryLabel={copy.instantReading.retry}
                          loading="lazy"
                          sizes="(min-width: 640px) 180px, 140px"
                        />
                      )}
                    </div>
                    <div className="grid content-start gap-4">
                      <CardDetail
                        label={copy.cardDetails.meaning}
                        value={card.meaning}
                      />
                      <CardDetail
                        label={copy.cardDetails.reflection}
                        value={card.reflection}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </details>

          <details
            className="group rounded-ts-control border border-ts-divider bg-ts-surface"
            data-testid="share-options-disclosure"
            ref={shareDisclosureRef}
            suppressHydrationWarning
            onToggle={(event) => {
              if (event.currentTarget.open) {
                onPrepareInstagramImage();
              }
            }}
          >
            <summary className={disclosureSummaryClassName}>
              <span className="font-semibold text-ts-ink">
                {copy.shareOptionsDisclosure}
              </span>
              <DisclosureChevron />
            </summary>
            <div className="grid gap-3 border-t border-ts-divider p-4">
              <div
                className="mx-auto flex w-full min-w-0 max-w-sm gap-2"
                data-testid="share-actions"
              >
                {hasKakaoShare && (
                  <button
                    aria-label={copy.kakaoShare}
                    className={`${secondaryButtonClassName} relative h-12 w-12 shrink-0 p-0`}
                    data-testid="kakao-share-action"
                    onClick={onKakaoShare}
                    title={copy.kakaoShare}
                    type="button"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#FEE500]">
                      <Image
                        alt=""
                        aria-hidden="true"
                        className="h-4 w-4"
                        height={16}
                        src="/brand/kakaotalk-symbol.svg"
                        width={16}
                      />
                    </span>
                    {shareFeedback?.method === "kakaotalk" &&
                      shareFeedback.status === "opened" && <SuccessBadge />}
                  </button>
                )}
                <button
                  aria-label={
                    instagramImageStatus === "ready" && !canShareInstagramImage
                      ? copy.instagramImageDownload
                      : copy.instagramImageShare
                  }
                  className={`${secondaryButtonClassName} relative h-12 w-12 shrink-0 p-0 disabled:cursor-wait disabled:opacity-60`}
                  data-testid="instagram-share-action"
                  disabled={instagramImageStatus === "loading"}
                  onClick={onInstagramShare}
                  title={
                    instagramImageStatus === "ready" && !canShareInstagramImage
                      ? copy.instagramImageDownload
                      : copy.instagramImageShare
                  }
                  type="button"
                >
                  <Image
                    alt=""
                    aria-hidden="true"
                    className="h-auto w-5 shrink-0"
                    height={20}
                    src="/brand/instagram-glyph-gradient.png"
                    width={20}
                  />
                  {shareFeedback?.method === "instagram_image" &&
                    (shareFeedback.status === "shared" ||
                      shareFeedback.status === "download_started") && (
                      <SuccessBadge />
                    )}
                </button>
                <button
                  className={`${secondaryButtonClassName} min-w-0 flex-1 px-3`}
                  data-testid="general-share-action"
                  onClick={onShareReading}
                  type="button"
                >
                  <span className="min-w-0 truncate leading-5">
                    {getShareButtonLabel(copy, shareFeedback, hasNativeShare)}
                  </span>
                </button>
              </div>
              {shareStatusText && (
                <p
                  aria-live="polite"
                  className={
                    shareStatusText === copy.instagramImagePrepareFailed
                      ? "text-sm leading-5 text-ts-muted"
                      : "sr-only"
                  }
                  data-testid="share-status"
                  role="status"
                >
                  {shareStatusText}
                </p>
              )}
              {hasShareFailure && (
                <div className="grid gap-2" data-testid="manual-share-fallback">
                  <div aria-live="polite" id="share-failure" role="status">
                    <InlineMessage className="ts-feedback" tone="danger">
                      {copy.shareBlockedAction}
                    </InlineMessage>
                  </div>
                  <TextField
                    announceError={false}
                    aria-describedby="share-failure"
                    className="ts-manual-share-input ts-readonly-control"
                    label={copy.manualShareUrlLabel}
                    readOnly
                    ref={manualShareUrlRef}
                    value={shareUrl}
                    wrapperClassName="ts-field"
                  />
                </div>
              )}
            </div>
          </details>
        </>
      ) : (
        <div className="rounded-ts-control border border-ts-divider bg-ts-canvas p-4">
          <h2 className="text-xl font-semibold text-ts-ink">
            {copy.emptyHeading}
          </h2>
          <p className="mt-2 text-sm leading-6 text-ts-muted">
            {copy.emptyBody}
          </p>
        </div>
      )}
    </div>
  );
}

const disclosureSummaryClassName =
  "flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-ts-control px-4 py-3 text-sm marker:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action [&::-webkit-details-marker]:hidden";

function DisclosureChevron() {
  return (
    <span
      aria-hidden="true"
      className="text-base text-ts-action transition-transform duration-[var(--ts-motion-fast)] group-open:rotate-180"
    >
      ⌄
    </span>
  );
}

function CardDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid content-start gap-1">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ts-action">
        {label}
      </p>
      <p className="m-0 text-sm leading-6 text-ts-muted">{value}</p>
    </div>
  );
}

function getShareButtonLabel(
  copy: TarotReadingCopy,
  shareFeedback: ShareFeedback | undefined,
  hasNativeShare: boolean,
) {
  if (shareFeedback?.method === "native" && shareFeedback.status === "shared") {
    return copy.shared;
  }

  if (shareFeedback?.method === "native" && shareFeedback.status === "copied") {
    return copy.copiedUrl;
  }

  if (
    shareFeedback?.method === "copy_url" &&
    shareFeedback.status === "copied"
  ) {
    return copy.copiedUrl;
  }

  return hasNativeShare ? copy.share : copy.copyUrl;
}

function getShareStatusText(
  copy: TarotReadingCopy,
  shareFeedback: ShareFeedback | undefined,
  instagramImageStatus: InstagramImageStatus,
) {
  if (shareFeedback?.status === "failed") {
    return "";
  }

  if (shareFeedback?.method === "kakaotalk") {
    return shareFeedback.status === "opened" ? copy.kakaoShared : "";
  }

  if (shareFeedback?.method === "instagram_image") {
    if (shareFeedback.status === "shared") {
      return copy.instagramImageShared;
    }

    if (shareFeedback.status === "download_started") {
      return copy.instagramImageDownloadStarted;
    }
  }

  if (shareFeedback?.method === "native") {
    if (shareFeedback.status === "shared") {
      return copy.shared;
    }

    if (shareFeedback.status === "copied") {
      return copy.copiedUrl;
    }
  }

  if (shareFeedback?.method === "copy_url") {
    return shareFeedback.status === "copied" ? copy.copiedUrl : "";
  }

  if (instagramImageStatus === "loading") {
    return copy.instagramImagePreparing;
  }

  if (instagramImageStatus === "failed") {
    return copy.instagramImagePrepareFailed;
  }

  return "";
}

function SuccessBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ts-action text-xs text-ts-on-action"
    >
      ✓
    </span>
  );
}
