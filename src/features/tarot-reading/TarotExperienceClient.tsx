"use client";

import { Button } from "@measure-twice/react";
import { AttributionLink as Link } from "@/components/layout/AttributionLink";
import {
  type MouseEvent,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { CelestialMark } from "@/components/visual/CelestialMark";
import { secondaryButtonClassName } from "@/components/visual/class-names";
import {
  buildPrompt,
  drawCards,
  getDefaultReadingStyle,
  getDefaultSpread,
  getDefaultTopic,
  getAnswerTarget,
  getReadingTaxonomy,
  getSpread,
  getTopic,
  getTopicTaxonomy,
  isInstantReadingTaxonomyEligible,
  maxUserContextLength,
  parseInstantReadingResponse,
  type DrawnCard,
  previousTurnLimit,
  type ReadingTurn,
  type InstantReadingRequest,
  type InstantReading,
  type LocaleTarotData,
  type ReadingStyleId,
  type SpreadId,
  type TopicId,
} from "@/domain/tarot";
import { optionalServicesDocumentReloadEvent } from "@/features/privacy-consent/events";
import type {
  PublicQuestion,
  PublicQuestionGroup,
  PublicQuestionId,
} from "@/features/reading-questions/registry";
import { localeNames, supportedLocales, type Locale } from "@/i18n/config";
import { formatTemplateStrict } from "@/i18n/template";
import {
  captureAnalyticsInvocation,
  trackInstantReading,
  getAnalyticsAttributionPayload,
  isAnalyticsInvocationEligible,
  runWhenAnalyticsReady,
  trackEvent,
  type ShareMethod,
  type ShareOutcome,
} from "./analytics";
import { CardOverview } from "./components/CardOverview";
import { DrawDeck } from "./components/DrawDeck";
import { TarotCardArt } from "@/components/visual/TarotCardArt";
import { getRelationshipQuestionPath } from "@/features/relationship-questions/paths";
import { SituationContextInput } from "./components/SituationContextInput";
import { CurrentPromptCustomization } from "./components/CurrentPromptCustomization";
import type { InstantReadingStatus } from "./components/InstantReadingPanel";
import { LanguageSwitch } from "./components/LanguageSwitch";
import { ReadingPreferences } from "./components/ReadingPreferences";
import { ReadingResult } from "./components/ReadingResult";
import { PublicQuestionPicker } from "./components/PublicQuestionPicker";
import { TopicSelector } from "./components/TopicSelector";
import type { TarotReadingCopy } from "./i18n";
import {
  buildReadingUrl,
  clearPrivateContextHandoff,
  getLocalizedGeneratorHref,
  getLocalizedReadingHref,
  getLocalizedShareReadingHref,
  getReadingAttributionFromUrl,
  getPrivateContextStorage,
  getReadingStateFromUrl,
  getShareBaseUrl,
  readPrivateContextHandoff,
  type ReadingUrlAttribution,
  type ReadingUrlState,
  type ShareSourceId,
  storePrivateContextHandoff,
} from "./reading-state";
import {
  createResultSession,
  createSetupSession,
  readingSessionReducer,
  type CurrentResult,
} from "./reading-session";
import type { CopyState, InstagramImageStatus, ShareFeedback } from "./types";
import type { TarotExperienceViewMode } from "./TarotExperience";

const shortcuts = {
  relationship: [
    ["first-contact", "contact"],
    ["how-they-see-me", "feelings"],
    ["broken-contact-pattern", "silence"],
  ],
  career: [
    ["career-manager-view", "manager"],
    ["career-stay-or-prepare", "move"],
    ["career-interview-strengths", "interview"],
  ],
  self: [
    ["self-priority-now", "priority"],
    ["self-energy-focus", "focus"],
    ["self-repeating-delay", "delay"],
  ],
} as const;

const kakaoSdkScriptId = "kakao-javascript-sdk";
const kakaoSdkScriptUrl =
  "https://t1.kakaocdn.net/kakao_js_sdk/2.8.1/kakao.min.js";
const kakaoSdkIntegrity =
  "sha384-OL+ylM/iuPLtW5U3XcvLSGhE8JzReKDank5InqlHGWPhb4140/yrBw0bg0y7+C9J";
const instantReadingClientTimeoutMs = 56_000;
const emptyDrawnCards: readonly DrawnCard[] = [];
const instagramShareImageFilename = "tarot-spark.png";

let kakaoSdkLoadPromise: Promise<KakaoSdk> | undefined;

type PublicPageLink = {
  readonly href: string;
  readonly label: string;
};

type PreparedInstagramImage = {
  readonly file: File;
  readonly shareChangeId: number;
};

type InstagramImagePreparation = {
  readonly shareChangeId: number;
  readonly status: InstagramImageStatus;
};

type TarotExperienceClientProps = {
  readonly initialAttribution?: ReadingUrlAttribution | undefined;
  readonly initialReadingState?: ReadingUrlState | undefined;
  readonly locale: Locale;
  readonly copy: TarotReadingCopy;
  readonly dailyQuestionPath: string;
  readonly instantReadingEnabled: boolean;
  readonly instantReadingQuestionEnabled: boolean;
  readonly kakaoAllowedOrigins: readonly string[];
  readonly kakaoJavaScriptKey: string | undefined;
  readonly publicPageLinks: readonly PublicPageLink[];
  readonly publicPageNavigationLabel: string;
  readonly publicQuestionGroups: readonly PublicQuestionGroup[];
  readonly publicQuestions: readonly PublicQuestion[];
  readonly shareSiteUrl: string;
  readonly skipToContentLabel: string;
  readonly tarotData: LocaleTarotData;
  readonly viewMode: TarotExperienceViewMode;
};

type DrawAnnouncementRequest = {
  readonly cardCount: number;
  readonly sequence: number;
};

export function TarotExperienceClient({
  initialAttribution,
  initialReadingState,
  locale,
  copy,
  dailyQuestionPath,
  instantReadingEnabled,
  instantReadingQuestionEnabled,
  kakaoAllowedOrigins,
  kakaoJavaScriptKey,
  publicPageLinks,
  publicPageNavigationLabel,
  publicQuestionGroups,
  publicQuestions,
  shareSiteUrl,
  skipToContentLabel,
  tarotData,
  viewMode,
}: TarotExperienceClientProps) {
  const defaultTopic = getDefaultTopic(tarotData.topics);
  const defaultSpread = getDefaultSpread(tarotData.spreads);
  const defaultReadingStyle = getDefaultReadingStyle(tarotData.readingStyles);
  const seedReadingState =
    initialReadingState ??
    (typeof window === "undefined"
      ? undefined
      : getReadingStateFromUrl(tarotData, window.location.href));
  const [session, dispatchSession] = useReducer(
    readingSessionReducer,
    undefined,
    () => {
      const inputs = {
        topicId: seedReadingState?.topicId ?? defaultTopic.id,
        spreadId: seedReadingState?.spreadId ?? defaultSpread.id,
        styleId: defaultReadingStyle.id,
        privateContext: "",
        ...(seedReadingState?.questionId
          ? { questionId: seedReadingState.questionId }
          : {}),
      };

      return seedReadingState && seedReadingState.cards.length > 0
        ? createResultSession({
            cards: seedReadingState.cards,
            drawStyleId: seedReadingState.drawStyleId,
            inputs,
          })
        : createSetupSession(inputs);
    },
  );
  const sessionRef = useRef(session);
  const [readingAttribution] = useState<ReadingUrlAttribution | undefined>(
    () =>
      initialAttribution ??
      (typeof window === "undefined"
        ? undefined
        : (getReadingAttributionFromUrl(window.location.href) ?? undefined)),
  );
  const [drawSequenceId, setDrawSequenceId] = useState(0);
  const [drawAnnouncement, setDrawAnnouncement] = useState("");
  const [drawAnnouncementRequest, setDrawAnnouncementRequest] =
    useState<DrawAnnouncementRequest>();
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [shareFeedback, setShareFeedback] = useState<ShareFeedback>();
  const [instagramImagePreparation, setInstagramImagePreparation] =
    useState<InstagramImagePreparation>();
  const [preparedInstagramImage, setPreparedInstagramImage] =
    useState<PreparedInstagramImage>();
  const [instantReading, setInstantReading] = useState<{
    value: InstantReading;
    onView: () => void;
  }>();
  const [previousTurns, setPreviousTurns] = useState<readonly ReadingTurn[]>(
    [],
  );
  const continuing = previousTurns.length > 0 && !instantReading;
  const [instantReadingStatus, setInstantReadingStatus] =
    useState<InstantReadingStatus>("idle");
  const drawSequenceIdRef = useRef(0);
  const instantReadingRequestRef = useRef<AbortController | undefined>(
    undefined,
  );
  const promptOperationIdRef = useRef(0);
  const shareOperationIdRef = useRef(0);
  const instagramImagePreparationIdRef = useRef(0);
  const instagramImageRequestRef = useRef<AbortController | undefined>(
    undefined,
  );
  const emittedResultViewKeysRef = useRef(new Set<string>());
  const resultViewCurrentlyVisibleRef = useRef(false);
  const resultViewTargetRef = useRef<HTMLElement | null>(null);
  const readingWorkspaceRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<HTMLDetailsElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const editHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const shouldScrollToResultRef = useRef(false);
  const resultScrollBehaviorRef = useRef<ScrollBehavior>("auto");
  const shouldFocusResultRef = useRef(false);
  const shouldFocusEditRef = useRef(false);
  const shouldRestoreEditTriggerFocusRef = useRef(false);
  const pendingPrivateContextHandoff = useRef<string | undefined>(undefined);
  const currentOrigin = useSyncExternalStore(
    subscribeToCurrentOrigin,
    getCurrentOriginSnapshot,
    getServerOriginSnapshot,
  );
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydratedSnapshot,
    getServerHydratedSnapshot,
  );
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const hasKakaoShare = canUseKakaoShare(
    kakaoJavaScriptKey,
    kakaoAllowedOrigins,
    shareSiteUrl,
    currentOrigin,
  );

  const currentResult = session.mode === "setup" ? undefined : session.current;
  const instantReadingTaxonomyEligible = currentResult
    ? isInstantReadingTaxonomyEligible(
        getReadingTaxonomy(
          currentResult.inputs.topicId,
          currentResult.inputs.questionId,
        ),
      )
    : false;
  const formInputs =
    session.mode === "result" ? session.current.inputs : session.draft;
  const formTaxonomyEligible = isInstantReadingTaxonomyEligible(
    getReadingTaxonomy(formInputs.topicId, formInputs.questionId),
  );
  const formInstantReadingAvailable =
    instantReadingEnabled && locale === "ko" && formTaxonomyEligible;
  const instantReadingQuestionAvailable =
    viewMode === "generator" &&
    formInstantReadingAvailable &&
    instantReadingQuestionEnabled;
  const availabilityNotice = !instantReadingEnabled
    ? undefined
    : !formTaxonomyEligible
      ? copy.instantReading.unsupportedTopic
      : locale !== "ko"
        ? copy.instantReading.koreanOnly
        : copy.instantReading.available;
  const cards = currentResult?.cards ?? emptyDrawnCards;
  const selectedDomainId = getTopicTaxonomy(formInputs.topicId).domainId;
  const selectedSpread = getSpread(tarotData.spreads, formInputs.spreadId);
  const selectedQuestion = formInputs.questionId
    ? publicQuestions.find((question) => question.id === formInputs.questionId)
    : undefined;
  const currentTopic = currentResult
    ? getTopic(tarotData.topics, currentResult.inputs.topicId)
    : undefined;
  const currentSpread = currentResult
    ? getSpread(tarotData.spreads, currentResult.inputs.spreadId)
    : undefined;
  const instagramImageStatus =
    currentResult &&
    instagramImagePreparation?.shareChangeId === currentResult.shareChangeId
      ? instagramImagePreparation.status
      : "idle";
  const nativeShareData =
    currentResult && currentTopic
      ? getReadingShareData(
          copy,
          shareSiteUrl,
          locale,
          currentTopic.label,
          currentResult,
          cards,
          "native",
        )
      : undefined;
  const hasNativeShare = Boolean(
    isHydrated && nativeShareData && canNativeShare(nativeShareData),
  );
  const canShareInstagramImage = Boolean(
    isHydrated &&
    preparedInstagramImage &&
    currentResult &&
    preparedInstagramImage.shareChangeId === currentResult.shareChangeId &&
    canNativeFileShare(preparedInstagramImage.file),
  );

  useEffect(() => {
    instagramImageRequestRef.current?.abort();
    instagramImageRequestRef.current = undefined;
    instagramImagePreparationIdRef.current += 1;

    return () => {
      instagramImageRequestRef.current?.abort();
    };
  }, [currentResult?.shareChangeId]);
  const currentQuestion = currentResult?.inputs.questionId
    ? publicQuestions.find(
        (question) => question.id === currentResult.inputs.questionId,
      )
    : undefined;
  const analyticsAttribution =
    getAnalyticsAttributionPayload(readingAttribution);
  const resultViewKey = currentResult
    ? `card-instance:${currentResult.cardInstanceId}`
    : undefined;
  const visibleQuestionGroups = useMemo(
    () =>
      publicQuestionGroups.filter(
        ({ domainId }) => domainId === selectedDomainId,
      ),
    [publicQuestionGroups, selectedDomainId],
  );

  useEffect(() => {
    if (viewMode === "shared") {
      clearPrivateContextHandoff(getPrivateContextStorage());
      return;
    }

    const transferredContext = readPrivateContextHandoff(
      getPrivateContextStorage(),
    );

    if (transferredContext === undefined) {
      return;
    }

    let shouldRestore = true;

    queueMicrotask(() => {
      if (!shouldRestore) {
        return;
      }

      pendingPrivateContextHandoff.current = transferredContext;
      dispatchSession(
        session.mode === "setup"
          ? {
              type: "SET_DRAFT_PRIVATE_CONTEXT",
              privateContext: transferredContext,
            }
          : {
              type: "SET_CURRENT_PRIVATE_CONTEXT",
              privateContext: transferredContext,
            },
      );
      setCopyState("idle");
      setShareFeedback(undefined);
    });

    return () => {
      shouldRestore = false;
    };
  }, [session.mode, viewMode]);

  useEffect(() => {
    const target = resultViewTargetRef.current;

    if (
      !target ||
      !resultViewKey ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    let disposed = false;
    let cancelAnalyticsReady: () => void = () => undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.find((candidate) => candidate.target === target);
        const isVisible = Boolean(
          entry?.isIntersecting && entry.intersectionRatio > 0,
        );

        resultViewCurrentlyVisibleRef.current = isVisible;
        cancelAnalyticsReady();

        if (!isVisible) {
          return;
        }

        cancelAnalyticsReady = runWhenAnalyticsReady(() => {
          if (
            disposed ||
            !resultViewCurrentlyVisibleRef.current ||
            emittedResultViewKeysRef.current.has(resultViewKey)
          ) {
            return;
          }

          emittedResultViewKeysRef.current.add(resultViewKey);
          if (!currentResult || !currentTopic || !currentSpread) {
            return;
          }

          trackEvent("result_view", {
            ...getAnalyticsAttributionPayload(readingAttribution),
            locale,
            topic_id: currentTopic.id,
            card_count: cards.length,
            draw_style_id: currentResult.drawStyleId,
            spread_id: currentSpread.id,
            style_id: currentResult.inputs.styleId,
            ...(currentResult.inputs.questionId
              ? { question_id: currentResult.inputs.questionId }
              : {}),
          });
        });
      },
      { threshold: 0.01 },
    );

    observer.observe(target);

    return () => {
      disposed = true;
      resultViewCurrentlyVisibleRef.current = false;
      cancelAnalyticsReady();
      observer.disconnect();
    };
  }, [
    cards.length,
    currentResult,
    currentSpread,
    currentTopic,
    locale,
    readingAttribution,
    resultViewKey,
    session.mode,
  ]);

  useEffect(() => {
    const pendingContext = pendingPrivateContextHandoff.current;

    const activeContext =
      session.mode === "setup"
        ? session.draft.privateContext
        : session.current.inputs.privateContext;

    if (pendingContext === undefined || pendingContext !== activeContext) {
      return;
    }

    clearPrivateContextHandoff(getPrivateContextStorage());
    pendingPrivateContextHandoff.current = undefined;
  }, [session]);

  useEffect(() => {
    if (!drawAnnouncementRequest) {
      return;
    }

    const announcementTimer = window.setTimeout(() => {
      setDrawAnnouncement(
        formatTemplateStrict(
          copy.drawStatus,
          {
            count: String(drawAnnouncementRequest.cardCount),
          },
          `${locale} tarot-reading.drawStatus`,
        ),
      );
    }, 0);

    return () => {
      window.clearTimeout(announcementTimer);
    };
  }, [copy.drawStatus, drawAnnouncementRequest, locale]);

  useEffect(() => {
    if (!shouldFocusResultRef.current || cards.length === 0) {
      return;
    }

    shouldFocusResultRef.current = false;
    resultHeadingRef.current?.focus();

    if (!shouldScrollToResultRef.current) {
      return;
    }

    shouldScrollToResultRef.current = false;
    const workspace = readingWorkspaceRef.current;

    if (!workspace || typeof workspace.scrollIntoView !== "function") {
      return;
    }

    const prefersReducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    workspace.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : resultScrollBehaviorRef.current,
      block: "start",
    });
  }, [cards.length, drawSequenceId]);

  useEffect(() => {
    if (session.mode === "edit-next-draw" && shouldFocusEditRef.current) {
      shouldFocusEditRef.current = false;
      editHeadingRef.current?.focus({ preventScroll: true });
      editHeadingRef.current?.scrollIntoView?.({
        behavior: "auto",
        block: "start",
      });
      return;
    }

    if (session.mode === "result" && shouldRestoreEditTriggerFocusRef.current) {
      shouldRestoreEditTriggerFocusRef.current = false;
      editTriggerRef.current?.focus();
    }
  }, [session.mode]);

  useEffect(() => {
    const preserveContextBeforeReload = () => {
      const privateContext =
        session.mode === "setup"
          ? session.draft.privateContext
          : session.current.inputs.privateContext;
      storePrivateContextHandoff(getPrivateContextStorage(), privateContext);
    };

    window.addEventListener(
      optionalServicesDocumentReloadEvent,
      preserveContextBeforeReload,
    );

    return () => {
      window.removeEventListener(
        optionalServicesDocumentReloadEvent,
        preserveContextBeforeReload,
      );
    };
  }, [session]);

  useEffect(
    () => () => {
      instantReadingRequestRef.current?.abort();
      instantReadingRequestRef.current = undefined;
    },
    [],
  );

  const prompt = useMemo(
    () =>
      currentResult && currentTopic && currentSpread
        ? buildPrompt(
            {
              answerTarget: getAnswerTarget(
                tarotData.answerTargets,
                currentQuestion?.defaultAnswerTargetId ??
                  currentTopic.taxonomy.defaultAnswerTargetId,
              ),
              cards,
              readingStyle: defaultReadingStyle,
              ...(currentQuestion
                ? {
                    questionFocus: currentQuestion.focus,
                    questionId: currentQuestion.id,
                  }
                : {}),
              spread: currentSpread,
              template: tarotData.promptTemplate,
              topic: currentTopic,
              userContext: currentResult.inputs.privateContext,
            },
            `${locale} tarot promptTemplate`,
          )
        : "",
    [
      cards,
      defaultReadingStyle,
      currentQuestion,
      currentResult,
      currentSpread,
      currentTopic,
      locale,
      tarotData.answerTargets,
      tarotData.promptTemplate,
    ],
  );
  const contextCountLabel = useMemo(
    () =>
      formatTemplateStrict(
        copy.contextCountLabel,
        {
          count: String(formInputs.privateContext.length),
          max: String(maxUserContextLength),
        },
        `${locale} tarot-reading.contextCountLabel`,
      ),
    [copy.contextCountLabel, formInputs.privateContext.length, locale],
  );
  const drawButtonLabel = useMemo(
    () =>
      formatTemplateStrict(
        copy.drawButton,
        { count: String(selectedSpread.cardCount) },
        `${locale} tarot-reading.drawButton`,
      ),
    [copy.drawButton, locale, selectedSpread.cardCount],
  );
  const publicReadingState = useMemo<ReadingUrlState>(
    () =>
      currentResult
        ? {
            cards: currentResult.cards,
            drawStyleId: currentResult.drawStyleId,
            spreadId: currentResult.inputs.spreadId,
            styleId: currentResult.inputs.styleId,
            topicId: currentResult.inputs.topicId,
            ...(currentResult.inputs.questionId
              ? { questionId: currentResult.inputs.questionId }
              : {}),
          }
        : {
            cards: emptyDrawnCards,
            drawStyleId: formInputs.styleId,
            spreadId: formInputs.spreadId,
            styleId: formInputs.styleId,
            topicId: formInputs.topicId,
            ...(formInputs.questionId
              ? { questionId: formInputs.questionId }
              : {}),
          },
    [currentResult, formInputs],
  );
  const languageLinks = useMemo(
    () =>
      supportedLocales.map((targetLocale) => ({
        href:
          viewMode === "shared"
            ? getLocalizedShareReadingHref(
                targetLocale,
                publicReadingState,
                readingAttribution,
              )
            : getLocalizedReadingHref(
                targetLocale,
                publicReadingState,
                readingAttribution,
              ),
        label: localeNames[targetLocale],
        locale: targetLocale,
      })),
    [publicReadingState, readingAttribution, viewMode],
  );

  function chooseTopic(topicId: TopicId) {
    if (session.mode === "result" || formInputs.topicId === topicId) {
      return;
    }

    dispatchSession({ type: "SET_DRAFT_TOPIC", topicId });
    if (session.mode === "setup") {
      replaceBrowserUrl(
        getBrowserReadingUrl(
          topicId,
          formInputs.spreadId,
          formInputs.styleId,
          formInputs.styleId,
          [],
          undefined,
          readingAttribution,
        ),
      );
    }
    trackEvent("topic_click", {
      ...analyticsAttribution,
      locale,
      topic_id: topicId,
    });
  }

  function choosePublicQuestion(questionId: PublicQuestionId) {
    if (session.mode === "result" || formInputs.questionId === questionId) {
      return;
    }

    const question = publicQuestions.find(({ id }) => id === questionId);

    if (!question) {
      return;
    }

    dispatchSession({ type: "SET_DRAFT_QUESTION", questionId });
    if (session.mode === "setup") {
      replaceBrowserUrl(
        getBrowserReadingUrl(
          question.topicId,
          formInputs.spreadId,
          formInputs.styleId,
          formInputs.styleId,
          [],
          questionId,
          readingAttribution,
        ),
      );
    }
  }

  function clearPublicQuestion() {
    if (session.mode === "result" || !formInputs.questionId) return;

    dispatchSession({ type: "CLEAR_DRAFT_QUESTION" });
    if (session.mode === "setup") {
      replaceBrowserUrl(
        getBrowserReadingUrl(
          formInputs.topicId,
          formInputs.spreadId,
          formInputs.styleId,
          formInputs.styleId,
          [],
          undefined,
          readingAttribution,
        ),
      );
    }
  }

  function chooseSpread(spreadId: SpreadId) {
    if (session.mode === "result" || formInputs.spreadId === spreadId) {
      return;
    }

    dispatchSession({ type: "SET_DRAFT_SPREAD", spreadId });
    if (session.mode === "setup") {
      replaceBrowserUrl(
        getBrowserReadingUrl(
          formInputs.topicId,
          spreadId,
          formInputs.styleId,
          formInputs.styleId,
          [],
          formInputs.questionId,
          readingAttribution,
        ),
      );
    }
  }

  function changeDraftUserContext(value: string) {
    dispatchSession({
      type: "SET_DRAFT_PRIVATE_CONTEXT",
      privateContext: value,
    });
  }

  function changeCurrentUserContext(value: string) {
    if (!currentResult || currentResult.inputs.privateContext === value) {
      return;
    }

    if (instantReadingQuestionAvailable) {
      if (instantReading) setPreviousTurns([]);
      resetInstantReading();
    }

    dispatchSession({
      type: "SET_CURRENT_PRIVATE_CONTEXT",
      privateContext: value,
    });
    setCopyState("idle");
  }

  function startFollowUp() {
    const editor = editorRef.current;
    if (!editor || !instantReading || !currentResult || !currentTopic) return;
    const question =
      currentResult.inputs.privateContext.trim() ||
      currentQuestion?.title ||
      currentTopic.label;
    const turn = { question, answer: instantReading.value.text };
    setPreviousTurns([...previousTurns, turn].slice(-previousTurnLimit));
    resetInstantReading();
    dispatchSession({
      type: "SET_CURRENT_PRIVATE_CONTEXT",
      privateContext: "",
    });
    setCopyState("idle");
    editor.open = true;
    editor.querySelector("textarea")?.focus();
  }

  function startFresh() {
    resetInstantReading();
    setPreviousTurns([]);
    const editor = editorRef.current;
    if (editor) {
      editor.open = true;
      editor.querySelector("textarea")?.focus();
    }
  }

  function preserveContextForLocaleChange(targetLocale: Locale) {
    if (targetLocale !== locale) {
      const resultContentRoot =
        viewMode === "generator"
          ? readingWorkspaceRef.current
          : resultViewTargetRef.current;

      resultContentRoot?.querySelectorAll("details").forEach((details) => {
        details.open = false;
      });
    }

    if (viewMode === "generator" && targetLocale !== locale) {
      const privateContext =
        session.mode === "setup"
          ? session.draft.privateContext
          : session.current.inputs.privateContext;
      storePrivateContextHandoff(getPrivateContextStorage(), privateContext);
    }
  }

  function startDraw(event: MouseEvent<HTMLButtonElement>, picks: DrawnCard[]) {
    if (session.mode === "result") {
      return;
    }

    performDraw(event, formInputs, "DRAW_COMMIT", picks);
  }

  function redraw(event: MouseEvent<HTMLButtonElement>) {
    if (session.mode === "result") {
      performDraw(event, session.current.inputs, "REDRAW_COMMIT");
    }
  }

  function performDraw(
    event: MouseEvent<HTMLButtonElement>,
    inputs: typeof formInputs,
    action: "DRAW_COMMIT" | "REDRAW_COMMIT",
    picks?: DrawnCard[],
  ) {
    setPreviousTurns([]);
    resetInstantReading();
    shouldScrollToResultRef.current = true;
    resultScrollBehaviorRef.current = event.detail > 0 ? "smooth" : "auto";
    shouldFocusResultRef.current = true;
    trackEvent("draw_start", {
      ...analyticsAttribution,
      locale,
      topic_id: inputs.topicId,
      draw_style_id: inputs.styleId,
      spread_id: inputs.spreadId,
      style_id: inputs.styleId,
      ...(inputs.questionId ? { question_id: inputs.questionId } : {}),
    });

    const spread = getSpread(tarotData.spreads, inputs.spreadId);
    const drawnCards = picks ?? drawCards(tarotData.cards, spread.cardCount);
    const nextDrawSequenceId = drawSequenceIdRef.current + 1;
    drawSequenceIdRef.current = nextDrawSequenceId;
    setDrawSequenceId(nextDrawSequenceId);
    setDrawAnnouncement("");
    setDrawAnnouncementRequest({
      cardCount: drawnCards.length,
      sequence: nextDrawSequenceId,
    });
    dispatchSession({ type: action, cards: drawnCards });
    setCopyState("idle");
    setShareFeedback(undefined);
    replaceBrowserUrl(
      getBrowserReadingUrl(
        inputs.topicId,
        inputs.spreadId,
        inputs.styleId,
        inputs.styleId,
        drawnCards,
        inputs.questionId,
        readingAttribution,
      ),
    );

    drawnCards.forEach(({ card }, index) => {
      trackEvent("card_selected", {
        ...analyticsAttribution,
        locale,
        topic_id: inputs.topicId,
        card_order: index + 1,
        card_id: card.id,
        draw_style_id: inputs.styleId,
        spread_id: inputs.spreadId,
        style_id: inputs.styleId,
        ...(inputs.questionId ? { question_id: inputs.questionId } : {}),
      });
    });
  }

  function resultAnalytics(result: NonNullable<typeof currentResult>) {
    return {
      ...analyticsAttribution,
      locale,
      topic_id: result.inputs.topicId,
      card_count: result.cards.length,
      draw_style_id: result.drawStyleId,
      spread_id: result.inputs.spreadId,
      style_id: result.inputs.styleId,
      ...(result.inputs.questionId
        ? { question_id: result.inputs.questionId }
        : {}),
    };
  }

  async function generateInstantReading() {
    if (
      !instantReadingEnabled ||
      !instantReadingTaxonomyEligible ||
      locale !== "ko" ||
      cards.length === 0 ||
      !currentResult
    ) {
      return;
    }

    const userQuestion = instantReadingQuestionAvailable
      ? currentResult.inputs.privateContext.trim()
      : "";
    if (continuing && !userQuestion) return;
    instantReadingRequestRef.current?.abort();
    const controller = new AbortController();
    instantReadingRequestRef.current = controller;
    const readingRequest = {
      cards: cards.map(({ card }) => ({ cardId: card.id })),
      spreadId: currentResult.inputs.spreadId,
      styleId: currentResult.inputs.styleId,
      topicId: currentResult.inputs.topicId,
      ...(currentResult.inputs.questionId
        ? { questionId: currentResult.inputs.questionId }
        : {}),
      ...(userQuestion ? { userQuestion } : {}),
      ...(continuing && userQuestion ? { previousTurns } : {}),
    } satisfies InstantReadingRequest;

    setInstantReading(undefined);
    setInstantReadingStatus("loading");
    const analytics = trackInstantReading(resultAnalytics(currentResult));
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, instantReadingClientTimeoutMs);

    try {
      const response = await fetch("/api/reading", {
        body: JSON.stringify(readingRequest),
        headers: {
          "Content-Type": "application/json",
        },
        method: "POST",
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error("Instant reading is unavailable.");
      }

      const payload: unknown = await response.json();
      const nextReading = parseInstantReadingResponse(payload, readingRequest);

      if (timedOut || !nextReading) {
        throw new Error("Instant reading response is invalid.");
      }

      if (instantReadingRequestRef.current === controller) {
        analytics.success();
        setInstantReading({ value: nextReading, onView: analytics.view });
        setInstantReadingStatus("success");
      }
    } catch (error) {
      if (instantReadingRequestRef.current !== controller) {
        return;
      }

      if (
        controller.signal.aborted &&
        !timedOut &&
        getErrorName(error) === "AbortError"
      ) {
        return;
      }

      setInstantReading(undefined);
      analytics.unavailable();
      setInstantReadingStatus("unavailable");
    } finally {
      window.clearTimeout(timeoutId);
      if (instantReadingRequestRef.current === controller) {
        instantReadingRequestRef.current = undefined;
      }
    }
  }

  function cancelInstantReading() {
    const controller = instantReadingRequestRef.current;
    instantReadingRequestRef.current = undefined;
    controller?.abort();
    setInstantReading(undefined);
    setInstantReadingStatus("idle");
  }

  function resetInstantReading() {
    instantReadingRequestRef.current?.abort();
    instantReadingRequestRef.current = undefined;
    setInstantReading(undefined);
    setInstantReadingStatus("idle");
  }

  async function copyPrompt() {
    if (!prompt || !currentResult) {
      return;
    }

    const operationId = promptOperationIdRef.current + 1;
    promptOperationIdRef.current = operationId;
    const promptChangeId = currentResult.promptChangeId;
    const analyticsInvocation = captureAnalyticsInvocation();
    const analyticsPayload = {
      ...resultAnalytics(currentResult),
      surface: "reading_result",
    } as const;
    setCopyState("idle");

    try {
      await writeClipboard(prompt);

      if (isAnalyticsInvocationEligible(analyticsInvocation)) {
        trackEvent("prompt_copy", analyticsPayload);
      }

      const activeSession = sessionRef.current;
      const activeResult =
        activeSession.mode === "setup" ? undefined : activeSession.current;
      if (
        promptOperationIdRef.current === operationId &&
        activeSession.mode !== "setup" &&
        activeResult?.promptChangeId === promptChangeId
      ) {
        setCopyState("copied");
      }
    } catch {
      const activeSession = sessionRef.current;
      if (
        promptOperationIdRef.current === operationId &&
        activeSession.mode !== "setup" &&
        activeSession.current.promptChangeId === promptChangeId
      ) {
        setCopyState("failed");
      }
    }
  }

  async function shareToKakaoTalk() {
    if (!currentResult || !currentTopic || !kakaoJavaScriptKey) {
      return;
    }

    const attempt = beginShareAttempt("kakaotalk");
    if (!attempt) {
      return;
    }

    if (
      !canUseKakaoShare(
        kakaoJavaScriptKey,
        kakaoAllowedOrigins,
        shareSiteUrl,
        window.location.origin,
      )
    ) {
      completeShareAttempt(attempt, "failed", "failed");
      return;
    }

    const shareText = getShareText(
      copy.shareText,
      currentTopic.label,
      cards,
      `${locale} tarot-reading.shareText`,
    );
    const shareUrl = getShareUrl(
      shareSiteUrl,
      locale,
      currentResult.inputs.topicId,
      currentResult.inputs.spreadId,
      currentResult.inputs.styleId,
      currentResult.drawStyleId,
      cards,
      currentResult.inputs.questionId,
      "kakao",
    );

    try {
      const kakao = await getInitializedKakaoSdk(kakaoJavaScriptKey);

      await Promise.resolve(
        kakao.Share.sendDefault({
          objectType: "text",
          text: shareText,
          link: {
            mobileWebUrl: shareUrl,
            webUrl: shareUrl,
          },
        }),
      );
      completeShareAttempt(attempt, "opened", "opened");
    } catch {
      completeShareAttempt(attempt, "failed", "failed");
    }
  }

  async function shareReading() {
    if (!currentResult || !currentTopic || !nativeShareData) {
      return;
    }

    const method = hasNativeShare ? "native" : "copy_url";
    const attempt = beginShareAttempt(method);
    if (!attempt) {
      return;
    }

    try {
      if (hasNativeShare && navigator.share) {
        await navigator.share(nativeShareData);
        completeShareAttempt(attempt, "shared", "shared");
      } else {
        await writeClipboard(
          getShareUrl(
            shareSiteUrl,
            locale,
            currentResult.inputs.topicId,
            currentResult.inputs.spreadId,
            currentResult.inputs.styleId,
            currentResult.drawStyleId,
            cards,
            currentResult.inputs.questionId,
            "copy",
          ),
        );
        completeShareAttempt(attempt, "copied", "copied");
      }
    } catch (error) {
      if (isAbortError(error)) {
        completeShareAttempt(attempt, "cancelled");
        return;
      }

      try {
        await writeClipboard(
          getShareUrl(
            shareSiteUrl,
            locale,
            currentResult.inputs.topicId,
            currentResult.inputs.spreadId,
            currentResult.inputs.styleId,
            currentResult.drawStyleId,
            cards,
            currentResult.inputs.questionId,
            "copy",
          ),
        );
        completeShareAttempt(attempt, "copied", "copied");
      } catch {
        completeShareAttempt(attempt, "failed", "failed");
      }
    }
  }

  async function prepareInstagramImage() {
    if (!currentResult || !currentOrigin) {
      return;
    }

    if (
      preparedInstagramImage?.shareChangeId === currentResult.shareChangeId ||
      instagramImageStatus === "loading"
    ) {
      return;
    }

    const preparationId = instagramImagePreparationIdRef.current + 1;
    instagramImagePreparationIdRef.current = preparationId;
    instagramImageRequestRef.current?.abort();
    const controller = new AbortController();
    instagramImageRequestRef.current = controller;
    const shareChangeId = currentResult.shareChangeId;
    setInstagramImagePreparation({ shareChangeId, status: "loading" });
    setPreparedInstagramImage(undefined);

    try {
      const response = await fetch(
        getShareImageUrl(
          currentOrigin,
          locale,
          currentResult.inputs.topicId,
          currentResult.inputs.spreadId,
          currentResult.inputs.styleId,
          currentResult.drawStyleId,
          cards,
        ),
        { signal: controller.signal },
      );

      if (!response.ok) {
        throw new Error(`Share image request failed: ${response.status}`);
      }

      const blob = await response.blob();
      const activeSession = sessionRef.current;
      const activeResult =
        activeSession.mode === "setup" ? undefined : activeSession.current;

      if (
        controller.signal.aborted ||
        preparationId !== instagramImagePreparationIdRef.current ||
        activeResult?.shareChangeId !== shareChangeId
      ) {
        return;
      }

      setPreparedInstagramImage({
        file: new File([blob], instagramShareImageFilename, {
          type: "image/png",
        }),
        shareChangeId,
      });
      setInstagramImagePreparation({ shareChangeId, status: "ready" });
    } catch (error) {
      if (
        isAbortError(error) ||
        preparationId !== instagramImagePreparationIdRef.current
      ) {
        return;
      }

      setInstagramImagePreparation({ shareChangeId, status: "failed" });
    } finally {
      if (instagramImageRequestRef.current === controller) {
        instagramImageRequestRef.current = undefined;
      }
    }
  }

  async function shareInstagramImage() {
    if (
      !currentResult ||
      preparedInstagramImage?.shareChangeId !== currentResult.shareChangeId
    ) {
      await prepareInstagramImage();
      return;
    }

    const attempt = beginShareAttempt("instagram_image");
    if (!attempt) {
      return;
    }

    try {
      if (canShareInstagramImage && navigator.share) {
        const sharePromise = navigator.share({
          files: [preparedInstagramImage.file],
        });
        await sharePromise;
        completeShareAttempt(attempt, "shared", "shared");
      } else {
        startImageDownload(preparedInstagramImage.file);
        completeShareAttempt(attempt, "download_started", "download_started");
      }
    } catch (error) {
      if (isAbortError(error)) {
        completeShareAttempt(attempt, "cancelled");
        return;
      }

      completeShareAttempt(attempt, "failed", "failed");
    }
  }

  function beginShareAttempt(method: ShareMethod) {
    if (!currentResult) {
      return undefined;
    }

    const operationId = shareOperationIdRef.current + 1;
    shareOperationIdRef.current = operationId;
    setShareFeedback(undefined);
    const attempt = {
      analyticsInvocation: captureAnalyticsInvocation(),
      operationId,
      shareChangeId: currentResult.shareChangeId,
      payload: {
        ...analyticsAttribution,
        locale,
        topic_id: currentResult.inputs.topicId,
        card_count: currentResult.cards.length,
        draw_style_id: currentResult.drawStyleId,
        method,
        spread_id: currentResult.inputs.spreadId,
        style_id: currentResult.inputs.styleId,
        ...(currentResult.inputs.questionId
          ? { question_id: currentResult.inputs.questionId }
          : {}),
      },
    };

    trackEvent("share_click", attempt.payload);
    return attempt;
  }

  function completeShareAttempt(
    attempt: NonNullable<ReturnType<typeof beginShareAttempt>>,
    outcome: ShareOutcome,
    status?: ShareFeedback["status"],
  ) {
    if (isAnalyticsInvocationEligible(attempt.analyticsInvocation)) {
      trackEvent("share_result", { ...attempt.payload, outcome });
    }

    const activeSession = sessionRef.current;
    const activeResult =
      activeSession.mode === "setup" ? undefined : activeSession.current;
    if (
      shareOperationIdRef.current !== attempt.operationId ||
      activeSession.mode === "setup" ||
      activeResult?.shareChangeId !== attempt.shareChangeId
    ) {
      return;
    }

    setShareFeedback(
      status ? { method: attempt.payload.method, status } : undefined,
    );
  }

  function enterEditNextDraw() {
    if (session.mode !== "result") {
      return;
    }

    shouldFocusEditRef.current = true;
    setDrawSequenceId(0);
    dispatchSession({ type: "ENTER_EDIT" });
  }

  function cancelEditNextDraw() {
    if (session.mode !== "edit-next-draw") {
      return;
    }

    shouldRestoreEditTriggerFocusRef.current = true;
    dispatchSession({ type: "CANCEL_EDIT" });
  }

  const createOwnReadingHref = getLocalizedGeneratorHref(
    locale,
    readingAttribution,
  );
  const manualShareUrl = currentResult
    ? getShareUrl(
        shareSiteUrl,
        locale,
        currentResult.inputs.topicId,
        currentResult.inputs.spreadId,
        currentResult.inputs.styleId,
        currentResult.drawStyleId,
        cards,
        currentResult.inputs.questionId,
        "copy",
      )
    : "";
  function renderReadingResult() {
    return (
      <ReadingResult
        afterPromptAction={
          viewMode === "shared" ? (
            <a
              className={`${secondaryButtonClassName} w-full sm:w-fit`}
              data-testid="shared-create-own"
              href={createOwnReadingHref}
            >
              {copy.sharedReading.createOwn}
            </a>
          ) : undefined
        }
        canShareInstagramImage={canShareInstagramImage}
        cards={cards}
        copy={copy}
        copyState={copyState}
        currentCustomization={
          viewMode === "generator" && session.mode === "result" ? (
            <CurrentPromptCustomization
              editorRef={editorRef}
              contextCountLabel={contextCountLabel}
              contextPlaceholder={currentTopic?.contextPlaceholder ?? ""}
              copy={copy}
              instantReadingQuestionAvailable={instantReadingQuestionAvailable}
              continuing={continuing}
              onContextChange={changeCurrentUserContext}
              userContext={currentResult?.inputs.privateContext ?? ""}
            />
          ) : undefined
        }
        hasKakaoShare={hasKakaoShare}
        hasNativeShare={hasNativeShare}
        hasUserContext={Boolean(
          currentResult?.inputs.privateContext.trim().length,
        )}
        instagramImageStatus={instagramImageStatus}
        previousTurns={previousTurns}
        onStartFresh={startFresh}
        instantReading={instantReading?.value}
        onInstantReadingView={instantReading?.onView}
        instantReadingEnabled={
          viewMode === "generator" &&
          locale === "ko" &&
          instantReadingEnabled &&
          instantReadingTaxonomyEligible
        }
        instantReadingStatus={instantReadingStatus}
        instantReadingQuestionAvailable={instantReadingQuestionAvailable}
        instantReadingNotice={
          viewMode === "generator" && !formInstantReadingAvailable
            ? availabilityNotice
            : undefined
        }
        {...(currentTopic?.id === "money-life"
          ? { contextNotice: copy.moneyDisclaimer }
          : {})}
        onCancelInstantReading={cancelInstantReading}
        onGenerateInstantReading={generateInstantReading}
        onInstagramShare={shareInstagramImage}
        onKakaoShare={shareToKakaoTalk}
        onCopyPrompt={copyPrompt}
        onPrepareInstagramImage={prepareInstagramImage}
        onShareReading={shareReading}
        prompt={prompt}
        {...(viewMode === "generator"
          ? { promptReadyRef: resultViewTargetRef }
          : {})}
        reservePrivateContextSpace={viewMode === "generator"}
        resultActions={
          viewMode === "generator" && session.mode === "result" ? (
            <div className="grid gap-2 sm:flex sm:flex-wrap">
              {instantReadingStatus === "success" &&
                instantReadingQuestionAvailable && (
                  <Button
                    className="ts-primary-action sm:grow"
                    type="button"
                    onClick={startFollowUp}
                  >
                    {copy.instantReading.follow}
                  </Button>
                )}
              <Button
                className={
                  instantReadingStatus === "success" &&
                  !instantReadingQuestionAvailable &&
                  !currentResult?.inputs.privateContext.trim()
                    ? "ts-primary-action"
                    : "ts-secondary-action"
                }
                data-testid="redraw-action"
                disabled={!isHydrated}
                onClick={redraw}
                {...(instantReadingStatus === "success" &&
                !instantReadingQuestionAvailable &&
                !currentResult?.inputs.privateContext.trim()
                  ? {}
                  : { tone: "neutral" as const, variant: "outline" as const })}
                type="button"
              >
                {copy.redrawSameSettings}
              </Button>
              <Button
                className="ts-secondary-action"
                data-testid="next-reading-action"
                disabled={!isHydrated}
                onClick={enterEditNextDraw}
                ref={editTriggerRef}
                tone="neutral"
                variant="outline"
                type="button"
              >
                {copy.editNextReading}
              </Button>
            </div>
          ) : undefined
        }
        shareFeedback={shareFeedback}
        shareUrl={manualShareUrl}
      />
    );
  }

  const generatorIntroduction = (
    <div
      className="grid content-start gap-3 sm:gap-4"
      data-testid="generator-intro"
    >
      <CelestialMark className="hidden h-8 w-16 text-ts-gold sm:block" />
      <h1
        id={
          session.mode === "edit-next-draw"
            ? "edit-next-reading-heading"
            : undefined
        }
        ref={session.mode === "edit-next-draw" ? editHeadingRef : undefined}
        tabIndex={session.mode === "edit-next-draw" ? -1 : undefined}
        className={`focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action max-w-2xl font-ts-display text-4xl font-semibold leading-[1.12] tracking-[-0.02em] text-ts-ink sm:text-[2.75rem] lg:text-5xl ${
          locale === "ko" ? "[word-break:keep-all]" : "[text-wrap:balance]"
        }`}
      >
        {session.mode === "edit-next-draw" ? (
          copy.editNextHeading
        ) : session.mode === "result" ? (
          copy.cardOverviewLabel
        ) : selectedQuestion ? (
          <span data-testid="draw-question">{selectedQuestion.title}</span>
        ) : (
          copy.heading
        )}
      </h1>
      {session.mode !== "result" && (
        <p className="max-w-xl text-base leading-7 text-ts-muted">
          {session.mode === "edit-next-draw"
            ? copy.editNextIntro
            : formInstantReadingAvailable
              ? copy.instantReading.entryIntro
              : copy.intro}
        </p>
      )}
    </div>
  );

  const readingSetupForm = session.mode !== "result" && (
    <div
      className="ts-reading-setup grid gap-2 sm:gap-4"
      data-testid="reading-setup-form"
    >
      <TopicSelector
        description={copy.topicSelectorDescription}
        disabled={!isHydrated}
        groupLabels={{
          career: copy.topicGroupCareer,
          relationship: copy.topicGroupRelationship,
          self: copy.topicGroupSelf,
        }}
        heading={copy.topicSelectorLabel}
        onSelect={chooseTopic}
        selectLabel={copy.topicSelectLabel}
        selectedTopicId={formInputs.topicId}
        topics={tarotData.topics}
      />

      <div className="grid grid-cols-3 gap-1" data-testid="quick-questions">
        {shortcuts[selectedDomainId].map(([id, label]) => (
          <button
            type="button"
            className="min-h-11 rounded-ts-control border border-ts-border bg-ts-surface px-1 text-xs font-medium text-ts-action hover:bg-ts-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action aria-pressed:border-ts-action aria-pressed:bg-ts-blush sm:text-sm"
            key={id}
            aria-pressed={formInputs.questionId === id}
            disabled={!isHydrated}
            onClick={() =>
              formInputs.questionId === id
                ? clearPublicQuestion()
                : choosePublicQuestion(id)
            }
          >
            {copy.deck[label]}
          </button>
        ))}
      </div>
      {session.mode === "edit-next-draw" && selectedQuestion && (
        <p
          className="text-sm font-semibold text-ts-ink"
          data-testid="draw-question"
        >
          {selectedQuestion.title}
        </p>
      )}
      {formInputs.topicId === "money-life" ? (
        <p
          className="rounded-ts-control border border-ts-gold/50 bg-ts-blush px-4 py-3 text-sm font-medium leading-6 text-ts-ink"
          data-testid="money-reading-disclaimer"
        >
          {copy.moneyDisclaimer}
        </p>
      ) : null}

      <ReadingPreferences
        copy={copy}
        disabled={!isHydrated}
        onSpreadChange={chooseSpread}
        selectedSpreadId={formInputs.spreadId}
        spreads={tarotData.spreads}
      />

      <DrawDeck
        key={formInputs.spreadId}
        cards={tarotData.cards}
        count={selectedSpread.cardCount}
        copy={copy}
        disabled={!isHydrated}
        drawLabel={drawButtonLabel}
        onDraw={startDraw}
        onCancel={
          session.mode === "edit-next-draw" ? cancelEditNextDraw : undefined
        }
      />
      <SituationContextInput
        contextCountLabel={contextCountLabel}
        contextPlaceholder={
          getTopic(tarotData.topics, formInputs.topicId).contextPlaceholder
        }
        copy={copy}
        instantReadingQuestionAvailable={instantReadingQuestionAvailable}
        onContextChange={changeDraftUserContext}
        userContext={formInputs.privateContext}
      />

      <PublicQuestionPicker
        copy={copy}
        groups={visibleQuestionGroups}
        key={selectedDomainId}
        onClear={clearPublicQuestion}
        onSelect={choosePublicQuestion}
        selectedQuestion={selectedQuestion}
      />

      {availabilityNotice && (
        <p
          className="text-sm leading-6 text-ts-muted"
          data-testid="instant-reading-availability"
        >
          {availabilityNotice}
        </p>
      )}

      <p className="text-xs leading-5 text-ts-muted">{copy.disclaimer}</p>
    </div>
  );

  const readingWorkspace = (
    <section
      aria-label={copy.workspaceLabel}
      className={
        session.mode !== "result"
          ? "hidden lg:grid"
          : "grid gap-4 rounded-ts-panel border border-ts-divider bg-ts-surface p-4 shadow-ts-paper sm:p-6"
      }
      data-testid="reading-workspace"
      ref={readingWorkspaceRef}
    >
      {session.mode === "result" &&
      currentResult &&
      currentTopic &&
      currentSpread ? (
        <div className="grid gap-4" data-testid="reading-result-observer">
          <div className="grid gap-1">
            <h2
              className="font-ts-display text-2xl font-semibold text-ts-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ts-action"
              ref={resultHeadingRef}
              tabIndex={-1}
            >
              {copy.resultHeading}
            </h2>
            <p className="text-sm font-semibold text-ts-action">
              {currentTopic.label}
            </p>
            {currentQuestion ? (
              <p
                className="text-sm font-medium leading-6 text-ts-ink"
                data-testid="current-public-question"
              >
                {copy.selectedQuestionLabel}: {currentQuestion.title}
              </p>
            ) : null}
            <p
              className="text-sm leading-6 text-ts-ink"
              data-testid="current-question-frame"
            >
              {currentQuestion?.summary ?? currentTopic.resultFrame}
            </p>
            <p className="text-xs leading-5 text-ts-muted">
              {copy.currentReadingSettings}: {currentSpread.label}
            </p>
          </div>

          <CardOverview
            ariaLabel={copy.cardOverviewLabel}
            cards={cards}
            retryLabel={copy.instantReading.retry}
            revealSequence={drawSequenceId}
          />

          {renderReadingResult()}
          <p className="text-xs leading-5 text-ts-muted">{copy.disclaimer}</p>
        </div>
      ) : (
        <figure data-testid="deck-preview" className="grid gap-6 py-5">
          <div className="flex items-center justify-center px-4">
            {(["the-fool", "the-lovers", "the-star"] as const).map((cardId) => (
              <div
                className="relative aspect-[5/7] w-1/3 overflow-hidden rounded-ts-control shadow-ts-card first:-rotate-12 last:rotate-12 even:z-10 even:-translate-y-4"
                key={cardId}
              >
                <TarotCardArt
                  cardId={cardId}
                  retryLabel={copy.instantReading.retry}
                  loading="lazy"
                  sizes="120px"
                />
              </div>
            ))}
          </div>
          <figcaption className="text-center text-sm text-ts-muted">
            {copy.deck.sample}
          </figcaption>
        </figure>
      )}
    </section>
  );

  const drawStatus = (
    <p
      aria-atomic="true"
      aria-live="polite"
      className="sr-only"
      data-draw-announcement-sequence={drawAnnouncementRequest?.sequence}
      data-testid="draw-status"
      role="status"
    >
      {drawAnnouncement}
    </p>
  );

  if (viewMode === "shared") {
    return (
      <SiteShell
        brand={copy.brand}
        brandHref={createOwnReadingHref}
        footerAriaLabel={publicPageNavigationLabel}
        footerLinks={publicPageLinks}
        localeControl={
          <LanguageSwitch
            activeLocale={locale}
            ariaLabel={copy.languageSwitchLabel}
            links={languageLinks}
            onLocaleChange={preserveContextForLocaleChange}
          />
        }
        skipToContentLabel={skipToContentLabel}
      >
        <section
          className="mx-auto grid w-full max-w-4xl flex-1 gap-6 py-8"
          data-testid="shared-reading-view"
        >
          <div className="grid gap-3 border-b border-ts-divider pb-6">
            <CelestialMark className="h-8 w-16 text-ts-gold" />
            <h1
              className={`max-w-3xl font-ts-display text-4xl font-semibold leading-[1.12] tracking-[-0.02em] text-ts-ink sm:text-5xl ${
                locale === "ko"
                  ? "[word-break:keep-all]"
                  : "[text-wrap:balance]"
              }`}
            >
              {copy.sharedReading.heading}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-ts-muted">
              {copy.sharedReading.intro}
            </p>
            {currentResult && currentTopic && currentSpread && (
              <div className="grid gap-1 text-sm leading-6">
                <p className="font-semibold text-ts-action">
                  {currentTopic.label}
                </p>
                {currentQuestion ? (
                  <p className="font-medium text-ts-ink">
                    {copy.selectedQuestionLabel}: {currentQuestion.title}
                  </p>
                ) : null}
                <p className="text-ts-muted">
                  {copy.currentReadingSettings}: {currentSpread.label}
                </p>
              </div>
            )}
          </div>

          <section
            aria-label={copy.workspaceLabel}
            className="grid gap-5 rounded-ts-panel border border-ts-divider bg-ts-surface p-4 shadow-ts-paper sm:p-5"
            data-testid="reading-result-observer"
            ref={resultViewTargetRef}
          >
            <CardOverview
              ariaLabel={copy.cardOverviewLabel}
              cards={cards}
              retryLabel={copy.instantReading.retry}
              revealSequence={0}
            />
            <div data-testid="shared-reading-result-content">
              {renderReadingResult()}
            </div>
            <p className="text-xs leading-5 text-ts-muted">{copy.disclaimer}</p>
          </section>
        </section>
      </SiteShell>
    );
  }

  return (
    <SiteShell
      brand={copy.brand}
      brandHref={createOwnReadingHref}
      brandNavigation="document"
      footerAriaLabel={publicPageNavigationLabel}
      footerLinks={publicPageLinks}
      localeControl={
        <div className="grid max-w-sm gap-2">
          <LanguageSwitch
            activeLocale={locale}
            ariaLabel={copy.languageSwitchLabel}
            links={languageLinks}
            onLocaleChange={preserveContextForLocaleChange}
          />
          {session.mode === "edit-next-draw" && (
            <p
              className="text-xs leading-5 text-ts-muted"
              data-testid="next-reading-locale-notice"
            >
              {copy.editLocaleNotice}
            </p>
          )}
        </div>
      }
      skipToContentLabel={skipToContentLabel}
    >
      <section
        className="grid flex-1 gap-6 py-5 sm:gap-8 sm:py-8"
        data-layout-mode={session.mode}
        data-testid="generator-layout"
      >
        <div
          className={`w-full gap-5 sm:gap-8 ${
            session.mode !== "result"
              ? "grid lg:grid-cols-[0.85fr_1.15fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12"
              : "mx-auto grid max-w-5xl"
          }`}
          data-testid="generator-state-layout"
        >
          <div className="lg:col-start-1 lg:row-start-1">
            {generatorIntroduction}
          </div>
          {session.mode !== "result" && (
            <section
              aria-labelledby={
                session.mode === "edit-next-draw"
                  ? "edit-next-reading-heading"
                  : undefined
              }
              className="mx-auto w-full max-w-4xl sm:rounded-ts-panel sm:border sm:border-ts-divider sm:bg-ts-surface sm:p-6 sm:shadow-ts-paper lg:col-start-2 lg:row-span-2 lg:row-start-1"
              data-testid="reading-setup-panel"
            >
              {readingSetupForm}
            </section>
          )}
          <div
            className={
              session.mode !== "result"
                ? "hidden lg:block lg:col-start-1 lg:row-start-2 lg:max-w-sm"
                : undefined
            }
          >
            {readingWorkspace}
          </div>
        </div>

        {session.mode === "result" && (
          <p className="mx-auto max-w-xl text-center text-sm leading-6 text-ts-muted">
            {copy.dailyReturn}
          </p>
        )}
        <Link
          className={`${secondaryButtonClassName} mx-auto w-full max-w-4xl`}
          data-testid="daily-question-link"
          href={dailyQuestionPath}
        >
          {copy.dailyQuestionLink}
        </Link>
        <Link
          href={getRelationshipQuestionPath(locale)}
          className="mx-auto inline-flex min-h-11 items-center text-sm font-semibold text-ts-action underline underline-offset-4"
        >
          {copy.deck.browse}
        </Link>
        {drawStatus}
      </section>
    </SiteShell>
  );
}

async function writeClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      fallbackCopy(text);
      return;
    }
  }

  fallbackCopy(text);
}

function fallbackCopy(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";

  try {
    document.body.append(textarea);
    textarea.select();

    if (!document.execCommand("copy")) {
      throw new Error("Clipboard copy command was rejected.");
    }
  } finally {
    textarea.remove();
  }
}

function isAbortError(error: unknown) {
  return getErrorName(error) === "AbortError";
}

function getErrorName(error: unknown) {
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return "";
  }

  const { name } = error;
  return typeof name === "string" ? name : "";
}

function getShareText(
  shareTextTemplate: string,
  topicLabel: string,
  cards: readonly DrawnCard[],
  context: string,
) {
  return formatTemplateStrict(
    shareTextTemplate,
    {
      cardNames: cards.map(({ card }) => card.name).join(", "),
      topicLabel,
    },
    context,
  );
}

function getReadingShareData(
  copy: TarotReadingCopy,
  shareSiteUrl: string,
  locale: Locale,
  topicLabel: string,
  result: CurrentResult,
  cards: readonly DrawnCard[],
  sourceId: ShareSourceId,
) {
  return {
    title: copy.shareTitle,
    text: getShareText(
      copy.shareText,
      topicLabel,
      cards,
      `${locale} tarot-reading.shareText`,
    ),
    url: getShareUrl(
      shareSiteUrl,
      locale,
      result.inputs.topicId,
      result.inputs.spreadId,
      result.inputs.styleId,
      result.drawStyleId,
      cards,
      result.inputs.questionId,
      sourceId,
    ),
  } satisfies ShareData;
}

function getBrowserReadingUrl(
  topicId: TopicId,
  spreadId: SpreadId,
  styleId: ReadingStyleId,
  drawStyleId: ReadingStyleId,
  cards: readonly DrawnCard[],
  questionId: PublicQuestionId | undefined,
  attribution?: ReadingUrlAttribution,
) {
  return buildReadingUrl(
    window.location.href,
    {
      cards,
      drawStyleId,
      spreadId,
      styleId,
      topicId,
      ...(questionId ? { questionId } : {}),
    },
    attribution,
  );
}

function getShareUrl(
  shareSiteUrl: string,
  locale: Locale,
  topicId: TopicId,
  spreadId: SpreadId,
  styleId: ReadingStyleId,
  drawStyleId: ReadingStyleId,
  cards: readonly DrawnCard[],
  questionId: PublicQuestionId | undefined,
  sourceId: ShareSourceId = "copy",
) {
  return buildReadingUrl(
    getShareBaseUrl(shareSiteUrl, locale),
    {
      cards,
      drawStyleId,
      spreadId,
      styleId,
      topicId,
      ...(questionId ? { questionId } : {}),
    },
    {
      campaignId: "vertical-slice",
      sourceId,
    },
  );
}

function getShareImageUrl(
  origin: string,
  locale: Locale,
  topicId: TopicId,
  spreadId: SpreadId,
  styleId: ReadingStyleId,
  drawStyleId: ReadingStyleId,
  cards: readonly DrawnCard[],
) {
  const url = new URL("/api/share-image", origin);
  url.searchParams.set("locale", locale);
  url.searchParams.set("topic", topicId);
  url.searchParams.set("spread", spreadId);
  url.searchParams.set("style", styleId);
  if (drawStyleId !== styleId) {
    url.searchParams.set("drawStyle", drawStyleId);
  }
  url.searchParams.set("cards", cards.map(({ card }) => card.id).join(","));

  return url.toString();
}

function canUseKakaoShare(
  kakaoJavaScriptKey: string | undefined,
  kakaoAllowedOrigins: readonly string[],
  shareSiteUrl: string,
  currentOrigin: string,
) {
  if (!kakaoJavaScriptKey || !currentOrigin) {
    return false;
  }

  try {
    return (
      kakaoAllowedOrigins.includes(new URL(currentOrigin).origin) &&
      kakaoAllowedOrigins.includes(new URL(shareSiteUrl).origin)
    );
  } catch {
    return false;
  }
}

function subscribeToCurrentOrigin(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  window.addEventListener("popstate", onStoreChange);

  return () => {
    window.removeEventListener("hashchange", onStoreChange);
    window.removeEventListener("popstate", onStoreChange);
  };
}

function subscribeToHydration() {
  return () => undefined;
}

function getHydratedSnapshot() {
  return true;
}

function getServerHydratedSnapshot() {
  return false;
}

function getCurrentOriginSnapshot() {
  return window.location.origin;
}

function getServerOriginSnapshot() {
  return "";
}

function replaceBrowserUrl(url: string) {
  window.history.replaceState(null, "", url);
}

function canNativeShare(shareData: ShareData) {
  if (typeof navigator.share !== "function") {
    return false;
  }

  try {
    return !navigator.canShare || navigator.canShare(shareData);
  } catch {
    return false;
  }
}

function canNativeFileShare(file: File) {
  if (
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }

  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function startImageDownload(file: File) {
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.download = file.name;
  link.href = objectUrl;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

async function getInitializedKakaoSdk(javaScriptKey: string) {
  const kakao = await loadKakaoSdk();

  if (!kakao.isInitialized()) {
    kakao.init(javaScriptKey);
  }

  return kakao;
}

async function loadKakaoSdk() {
  if (window.Kakao) {
    return window.Kakao;
  }

  kakaoSdkLoadPromise =
    kakaoSdkLoadPromise ??
    new Promise<KakaoSdk>((resolve, reject) => {
      const existingScript = document.getElementById(kakaoSdkScriptId);

      if (existingScript) {
        existingScript.addEventListener("load", () => {
          resolveLoadedKakaoSdk(resolve, reject);
        });
        existingScript.addEventListener("error", reject);
        return;
      }

      const script = document.createElement("script");
      script.crossOrigin = "anonymous";
      script.id = kakaoSdkScriptId;
      script.integrity = kakaoSdkIntegrity;
      script.src = kakaoSdkScriptUrl;
      script.addEventListener("load", () => {
        resolveLoadedKakaoSdk(resolve, reject);
      });
      script.addEventListener("error", reject);

      document.head.append(script);
    }).catch((error: unknown) => {
      kakaoSdkLoadPromise = undefined;
      document.getElementById(kakaoSdkScriptId)?.remove();
      throw error;
    });

  return kakaoSdkLoadPromise;
}

function resolveLoadedKakaoSdk(
  resolve: (kakao: KakaoSdk) => void,
  reject: (reason?: unknown) => void,
) {
  if (window.Kakao) {
    resolve(window.Kakao);
    return;
  }

  reject(new Error("Kakao JavaScript SDK did not attach to window."));
}

type KakaoSdk = {
  readonly Share: {
    readonly sendDefault: (args: KakaoTextShareArgs) => unknown;
  };
  readonly init: (javaScriptKey: string) => void;
  readonly isInitialized: () => boolean;
};

type KakaoTextShareArgs = {
  readonly objectType: "text";
  readonly text: string;
  readonly link: {
    readonly mobileWebUrl: string;
    readonly webUrl: string;
  };
};

declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}
