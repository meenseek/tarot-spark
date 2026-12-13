import "@testing-library/jest-dom/vitest";
import { StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  announceAnalyticsReady,
  clearAnalyticsReady,
} from "@/features/tarot-reading/analytics";
import {
  getReadingStateFromUrl,
  TarotExperience,
} from "@/features/tarot-reading";
import { storePrivateContextHandoff } from "@/features/tarot-reading/reading-state";
import { getTarotData } from "@/i18n/tarot-data";
import Home from "./(root)/page";

const originalExecCommand = document.execCommand;
const originalClipboard = navigator.clipboard;
const originalKakao = window.Kakao;
const originalKakaoAllowedOrigins =
  process.env["NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS"];
const originalKakaoJavaScriptKey = process.env["NEXT_PUBLIC_KAKAO_JS_KEY"];
const originalSiteUrl = process.env["NEXT_PUBLIC_SITE_URL"];
const originalShareSiteUrl = process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
const originalInstantReadingEnabled =
  process.env["TAROT_INSTANT_READING_ENABLED"];
const originalInstantReadingQuestionEnabled =
  process.env["TAROT_INSTANT_READING_QUESTION_ENABLED"];
const originalUrl = window.location.href;
const originalShare = navigator.share;
const originalCanShare = navigator.canShare;
const kakaoSdkScriptId = "kakao-javascript-sdk";
const kakaoSdkScriptUrl =
  "https://t1.kakaocdn.net/kakao_js_sdk/2.8.1/kakao.min.js";
const kakaoSdkIntegrity =
  "sha384-OL+ylM/iuPLtW5U3XcvLSGhE8JzReKDank5InqlHGWPhb4140/yrBw0bg0y7+C9J";
const testIntersectionObservers = new Set<TestIntersectionObserver>();

describe("Home", () => {
  beforeEach(() => {
    testIntersectionObservers.clear();
    delete process.env["TAROT_INSTANT_READING_QUESTION_ENABLED"];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    restoreEnv(
      "NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS",
      originalKakaoAllowedOrigins,
    );
    restoreEnv("NEXT_PUBLIC_KAKAO_JS_KEY", originalKakaoJavaScriptKey);
    restoreEnv("NEXT_PUBLIC_SITE_URL", originalSiteUrl);
    restoreEnv("NEXT_PUBLIC_SHARE_SITE_URL", originalShareSiteUrl);
    restoreEnv("TAROT_INSTANT_READING_ENABLED", originalInstantReadingEnabled);
    restoreEnv(
      "TAROT_INSTANT_READING_QUESTION_ENABLED",
      originalInstantReadingQuestionEnabled,
    );
    document.getElementById(kakaoSdkScriptId)?.remove();
    window.history.replaceState(null, "", originalUrl);
    window.sessionStorage.clear();
    clearAnalyticsReady();
    vi.unstubAllGlobals();

    if (originalExecCommand) {
      document.execCommand = originalExecCommand;
    } else {
      Reflect.deleteProperty(document, "execCommand");
    }

    if (originalClipboard) {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }

    if (originalShare) {
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: originalShare,
      });
    } else {
      Reflect.deleteProperty(navigator, "share");
    }

    if (originalCanShare) {
      Object.defineProperty(navigator, "canShare", {
        configurable: true,
        value: originalCanShare,
      });
    } else {
      Reflect.deleteProperty(navigator, "canShare");
    }

    if (originalKakao) {
      window.Kakao = originalKakao;
    } else {
      Reflect.deleteProperty(window, "Kakao");
    }
  });

  it("renders the app shell", () => {
    render(<Home />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Draw your cards.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/copy your card prompt and ask your AI/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/entertainment and self-reflection only/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(screen.getByTestId("situation-context")).toBeVisible();
    expect(
      screen
        .getByTestId("reading-preferences")
        .compareDocumentPosition(
          screen.getByRole("button", { name: /Draw \d cards/ }),
        ) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const settings = screen.getByTestId("reading-preferences");
    expect(settings).not.toHaveAttribute("open");
    expect(settings.querySelector("summary")).toHaveTextContent("Card count");
    expect(settings.querySelector("summary")).toHaveTextContent(/Quick 3-card/);
    settings.setAttribute("open", "");
    expect(screen.getByRole("radio", { name: "Quick 3-card" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Deep 6-card" })).toBeVisible();
    expect(within(settings).getAllByRole("radio")).toHaveLength(2);
    expect(
      screen.getByLabelText("Your situation or question (Optional)"),
    ).toBeVisible();
    expect(
      screen
        .getByTestId("reading-workspace")
        .compareDocumentPosition(
          screen.getByRole("link", { name: "Try today's one-card question" }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("uses the chosen shuffled positions in order and fills only the missing cards", () => {
    render(<Home />);
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const deck = within(screen.getByTestId("draw-deck"));
    const pick = (index: number) =>
      fireEvent.click(
        deck.getByRole("button", { name: "Face-down card " + index }),
      );
    pick(2);
    pick(5);
    pick(2);
    pick(7);
    expect(window.location.search).not.toContain("cards=");
    fireEvent.click(
      screen.getByRole("button", { name: "Draw the rest for me" }),
    );
    expect(new URLSearchParams(window.location.search).get("cards")).toBe(
      "the-emperor,the-lovers,the-fool",
    );
    random.mockRestore();
  });

  it("restores the last answer locally after a failed or cancelled new question and clears it on redraw", async () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    process.env["TAROT_INSTANT_READING_QUESTION_ENABLED"] = "true";
    const answer = createValidInstantReading();
    const pending = Promise.withResolvers<Response>();
    const provider = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(answer))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(Response.json({}, { status: 503 }));
    render(<TarotExperience locale="ko" />);
    fireEvent.click(screen.getByRole("button", { name: "카드 3장 뽑기" }));
    const ask = () =>
      fireEvent.click(
        screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
      );
    ask();
    fireEvent.click(await screen.findByRole("button", { name: "이어서 묻기" }));
    const editor = screen.getByRole("textbox", { name: /상황이나 궁금한 점/ });
    expect(editor).toHaveFocus();
    const second = "그 사람은 다음 만남을 어떻게 생각할까?";
    fireEvent.change(editor, { target: { value: second } });
    const previous = screen.getByTestId("previous-reading");
    expect(previous.textContent).toContain(answer.text);
    expect(provider).toHaveBeenCalledTimes(1);
    ask();
    fireEvent.click(screen.getByRole("button", { name: "해석 취소하기" }));
    expect(provider.mock.calls[1]?.[1]?.signal?.aborted).toBe(true);
    expect(previous).toBeInTheDocument();
    ask();
    await screen.findByRole("button", { name: "다시 시도하기" });
    expect(previous.textContent).toContain(answer.text);
    const body = JSON.parse(String(provider.mock.calls[2]?.[1]?.body));
    expect(body.userQuestion).toBe(second);
    expect(body.previousTurns).toEqual([
      { question: expect.any(String), answer: answer.text },
    ]);
    expect(body).toEqual(JSON.parse(String(provider.mock.calls[1]?.[1]?.body)));
    expect(decodeURIComponent(window.location.href)).not.toContain(second);
    fireEvent.click(screen.getByTestId("redraw-action"));
    expect(screen.queryByTestId("previous-reading")).not.toBeInTheDocument();
  });

  it("groups the stable reading topics in one labeled native select", () => {
    render(<Home />);

    const topicSelect = screen.getByRole("combobox", {
      name: "Broad reading topic",
    });
    expect(topicSelect).toBeEnabled();
    expect(topicSelect).toHaveValue("love");
    expect(topicSelect).toHaveAccessibleDescription(
      "Draw with a broad topic, or choose a specific question below.",
    );
    expect(
      screen.getByText(
        "A question may adjust the topic above. Clearing it keeps that topic.",
      ),
    ).toBeInTheDocument();
    expect(
      Array.from(topicSelect.querySelectorAll("optgroup")).map((group) => ({
        label: group.label,
        values: Array.from(group.querySelectorAll("option")).map(
          (option) => option.value,
        ),
      })),
    ).toEqual([
      {
        label: "Relationships",
        values: ["love", "reunion", "feelings", "relationship-flow"],
      },
      { label: "Career", values: ["career-direction"] },
      {
        label: "Me & daily life",
        values: ["self-direction", "money-life", "study-projects"],
      },
    ]);
  });

  it("shows the current-domain question count and reveals the money notice when a money question is chosen", () => {
    render(<Home />);

    const topicSelect = screen.getByRole("combobox", {
      name: "Broad reading topic",
    });
    fireEvent.change(topicSelect, { target: { value: "self-direction" } });

    expect(screen.getByText("18 questions in this area")).toBeInTheDocument();
    const picker = screen.getByTestId(
      "public-question-picker",
    ) as HTMLDetailsElement;
    picker.open = true;
    const moneyGroup = picker.querySelector<HTMLDetailsElement>(
      '[data-question-focus="money-priorities"]',
    );
    expect(moneyGroup).not.toBeNull();
    if (!moneyGroup) return;
    moneyGroup.open = true;

    fireEvent.click(
      within(moneyGroup).getByRole("button", {
        name: /How can I separate wants from needs/,
      }),
    );

    expect(topicSelect).toHaveValue("money-life");
    expect(picker.querySelector("summary")).toHaveTextContent(
      "How can I separate wants from needs?",
    );
    expect(picker.querySelector("summary")).not.toHaveTextContent(
      "18 questions in this area",
    );
    const notice = screen.getByTestId("money-reading-disclaimer");
    expect(notice).toHaveTextContent(
      "Money readings are for self-reflection, not financial advice. Check actual costs and terms before deciding.",
    );
    expect(
      picker.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it("keeps topic selection disabled in server markup until hydration", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(<Home />);

    expect(
      within(container).getByRole("combobox", {
        name: "Broad reading topic",
      }),
    ).toBeDisabled();
  });

  it("renders Korean localized content", () => {
    render(<TarotExperience locale="ko" />);

    expect(
      screen.getByRole("heading", {
        name: "카드를 뽑아보세요.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/뽑은 카드로 만든 질문을 복사해 AI에 물어보세요/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /카드 \d장 뽑기/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/의료·법률·재정/i)).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /상황이나 궁금한 점/ }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "개인정보" })).toHaveAttribute(
      "href",
      "/ko/privacy",
    );
    expect(
      screen.queryByRole("button", { name: "AI에게 바로 질문하기" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { locale: "ko", topic: "love", enabled: true, direct: true },
    { locale: "ko", topic: "career-direction", enabled: true, direct: true },
    { locale: "ko", topic: "self-direction", enabled: true, direct: false },
    { locale: "en", topic: "love", enabled: true, direct: false },
    { locale: "en", topic: "career-direction", enabled: true, direct: false },
    { locale: "en", topic: "self-direction", enabled: true, direct: false },
    { locale: "ko", topic: "love", enabled: false, direct: false },
    { locale: "en", topic: "love", enabled: false, direct: false },
  ] as const)(
    "explains capability and chooses the action for $locale $topic flag=$enabled",
    ({ locale, topic, enabled, direct }) => {
      process.env["TAROT_INSTANT_READING_ENABLED"] = String(enabled);
      const fetchMock = vi.spyOn(globalThis, "fetch");
      render(<TarotExperience locale={locale} />);
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: topic },
      });
      const notice = screen.queryByTestId("instant-reading-availability");
      if (enabled) {
        expect(notice).toBeVisible();
        expect(notice).toHaveTextContent(
          direct
            ? "이 주제는 여기서 바로 해석할 수 있어요."
            : topic === "self-direction"
              ? locale === "ko"
                ? "이 주제는 바로 해석을 지원하지 않아요"
                : "not available for this topic"
              : "available in Korean only",
        );
      } else expect(notice).toBeNull();
      expect(screen.getByTestId("situation-context")).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", {
          name: locale === "ko" ? "카드 3장 뽑기" : "Draw 3 cards",
        }),
      );
      const copy = screen.getByRole("button", {
        name: locale === "ko" ? "프롬프트 복사하기" : "Copy prompt",
      });
      if (direct) {
        const read = screen.getByRole("button", {
          name: "AI에게 바로 질문하기",
        });
        expect(read).toHaveClass("ts-primary-action");
        expect(copy).toHaveClass("ts-secondary-action");
        const actions = screen.getByTestId("prompt-ready");
        expect(actions).toContainElement(read);
        expect(actions).toContainElement(copy);
        expect(actions).toHaveAttribute("data-analytics-result-view-target");
        expect(screen.queryByTestId("instant-reading-primary")).toBeNull();
      } else {
        expect(copy).toHaveClass("ts-primary-action");
        expect(screen.queryByTestId("instant-reading-primary")).toBeNull();
      }
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("keeps a shared Korean result copy-first even while direct reading is enabled", () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    const initialReadingState = getReadingStateFromUrl(
      getTarotData("ko"),
      "https://tarot-spark.local/ko/share?topic=love&cards=the-fool,the-magician,the-high-priestess",
    );
    render(
      <TarotExperience
        locale="ko"
        viewMode="shared"
        initialReadingState={initialReadingState}
      />,
    );
    expect(
      screen.getByRole("button", { name: "프롬프트 복사하기" }),
    ).toHaveClass("ts-primary-action");
    expect(screen.queryByTestId("instant-reading-primary")).toBeNull();
  });

  it("creates an instant Korean reading without sending free-form context by default", async () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    vi.spyOn(Math, "random").mockReturnValue(0);
    const reading = createValidInstantReading();
    const response = Promise.withResolvers<Response>();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValue(response.promise);

    render(<TarotExperience locale="ko" />);

    fireEvent.change(
      screen.getByRole("textbox", { name: /상황이나 궁금한 점/ }),
      {
        target: {
          value: "서버로 보내면 안 되는 민감한 개인 상황",
        },
      },
    );

    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    expect(
      screen.getByRole("button", { name: "프롬프트 복사하기" }),
    ).toHaveClass("ts-primary-action");
    expect(screen.getByTestId("prompt-ready")).toContainElement(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    );
    expect(
      (screen.getByLabelText("AI에 붙여 넣을 질문") as HTMLTextAreaElement)
        .value,
    ).toContain("서버로 보내면 안 되는 민감한 개인 상황");
    fireEvent.click(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    );

    expect(
      screen.getByRole("button", { name: "해석 취소하기" }),
    ).toBeInTheDocument();
    expect(screen.getByText("카드의 흐름을 정리하고 있어요…")).toBeVisible();
    await act(async () => response.resolve(Response.json(reading)));

    await waitFor(() => {
      expect(screen.getByTestId("instant-reading-result")).toBeInTheDocument();
    });
    const result = within(screen.getByTestId("instant-reading-result"));
    const resultHeading = screen.getByRole("heading", {
      name: "내 질문에 대한 해석",
    });
    expect(resultHeading).toHaveFocus();
    const readingText = result.getByText(
      (_content, element) =>
        element?.tagName === "DIV" && element.textContent === reading.text,
    );
    expect(readingText).toHaveTextContent("다가가고 싶은 마음, 지키고 싶은 선");
    expect(readingText).not.toHaveTextContent("[가능성 B]");
    expect(readingText).not.toHaveTextContent("[전체 흐름]");
    expect(readingText).not.toHaveTextContent("멈추거나 다시 볼 조건:");
    expect(
      screen.getByText("AI가 카드의 상징을 읽어 전하는 이야기입니다."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("AI에 붙여 넣을 질문")).toBeInTheDocument();

    const [, request] = fetchMock.mock.calls[0] ?? [];
    const body = JSON.parse(String(request?.body)) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(
      ["cards", "spreadId", "styleId", "topicId"].sort(),
    );
    expect(JSON.stringify(body)).not.toContain("민감한 개인 상황");
    expect(JSON.stringify(body)).not.toContain("userContext");
  });

  it("sends the disclosed question only on request and aborts stale answers after editing", async () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    process.env["TAROT_INSTANT_READING_QUESTION_ENABLED"] = "true";
    const firstResponse = Promise.withResolvers<Response>();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValueOnce(firstResponse.promise)
      .mockResolvedValueOnce(Response.json(createValidInstantReading()));
    const question = "이 관계에서 서로 바라는 게 뭘까요?";
    const revisedQuestion = "이 관계는 누가 먼저 다가갈까요?";

    render(<TarotExperience locale="ko" />);
    expect(screen.getByText(/직접 쓴 내용이 OpenAI로 전송/)).toBeVisible();
    fireEvent.change(
      screen.getByRole("textbox", { name: /상황이나 궁금한 점/ }),
      {
        target: { value: question },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.search).not.toContain("userQuestion");
    expect(decodeURIComponent(window.location.search)).not.toContain(question);

    const ask = screen.getByRole("button", { name: "AI에게 바로 질문하기" });
    expect(ask).toHaveAccessibleDescription(/OpenAI/);
    expect(ask).toHaveClass("ts-primary-action");
    fireEvent.click(ask);
    const firstOptions = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(firstOptions?.body))).toMatchObject({
      userQuestion: question,
    });

    fireEvent.click(screen.getByText("같은 카드로 질문 쓰기"));
    fireEvent.change(
      screen.getByRole("textbox", { name: /상황이나 궁금한 점/ }),
      {
        target: { value: revisedQuestion },
      },
    );
    expect(firstOptions?.signal?.aborted).toBe(true);
    await act(async () =>
      firstResponse.resolve(Response.json(createValidInstantReading())),
    );
    expect(
      screen.queryByTestId("instant-reading-result"),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    );
    const secondOptions = fetchMock.mock.calls[1]?.[1];
    expect(JSON.parse(String(secondOptions?.body))).toMatchObject({
      userQuestion: revisedQuestion,
    });
    expect(await screen.findByTestId("instant-reading-result")).toBeVisible();
  });

  it("does not offer an instant reading for a committed self-domain result", () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.spyOn(globalThis, "fetch");

    render(<TarotExperience locale="ko" />);

    fireEvent.change(screen.getByLabelText("넓게 볼 주제"), {
      target: { value: "money-life" },
    });
    expect(screen.getByTestId("money-reading-disclaimer")).toHaveTextContent(
      "돈 리딩은 자기 성찰용이며 재정 조언이 아닙니다. 결정 전 실제 비용과 조건을 확인하세요.",
    );
    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));

    expect(
      screen.queryByTestId("money-reading-disclaimer"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("result-context-notice")).toHaveTextContent(
      "돈 리딩은 자기 성찰용이며 재정 조언이 아닙니다. 결정 전 실제 비용과 조건을 확인하세요.",
    );
    expect(screen.getByTestId("prompt-ready")).toHaveTextContent(
      "이 주제는 바로 해석을 지원하지 않아요.",
    );
    expect(
      screen.queryByRole("button", { name: "AI에게 바로 질문하기" }),
    ).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["visible", "revoked", "late consent", "no observer", "unmounted"])(
    "counts instant results only once in their original consent session (%s)",
    async (mode) => {
      process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
      const pending = Promise.withResolvers<Response>();
      vi.spyOn(globalThis, "fetch").mockReturnValueOnce(pending.promise);
      const dispatch = vi.spyOn(window, "dispatchEvent");
      const names = () =>
        dispatch.mock.calls.flatMap(([event]) =>
          event instanceof CustomEvent &&
          event.type === "tarot_spark_event" &&
          String(event.detail.name).startsWith("instant_reading_")
            ? [event.detail.name]
            : [],
        );
      if (mode !== "late consent") announceAnalyticsReady();
      const { unmount } = render(<TarotExperience locale="ko" />);
      fireEvent.click(screen.getByRole("button", { name: "카드 3장 뽑기" }));
      fireEvent.click(
        screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
      );
      if (mode === "no observer")
        vi.stubGlobal("IntersectionObserver", undefined);
      if (mode === "revoked") clearAnalyticsReady();
      if (mode === "revoked" || mode === "late consent")
        announceAnalyticsReady();
      if (mode === "unmounted") unmount();
      await act(async () =>
        pending.resolve(Response.json(createValidInstantReading())),
      );
      const expected =
        mode === "late consent" ? [] : ["instant_reading_request"];
      if (mode === "visible" || mode === "no observer")
        expected.push("instant_reading_success");
      setReadingResultIntersection(false);
      expect(names()).toEqual(expected);
      const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      setReadingResultIntersection(true);
      expect(names()).toEqual(expected);
      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(names()).toEqual(expected);
      setReadingResultIntersection(false);
      for (const observer of testIntersectionObservers) observer.emit(true, 0);
      expect(names()).toEqual(expected);
      setReadingResultIntersection(true);
      if (mode === "visible") expected.push("instant_reading_view");
      expect(names()).toEqual(expected);
    },
  );

  it("keeps the prompt fallback when an instant reading is unavailable", async () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ code: "instant-reading-unavailable" }, { status: 503 }),
    );

    render(<TarotExperience locale="ko" />);

    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    );

    await waitFor(() => {
      expect(document.querySelector(".ts-feedback")).toHaveTextContent(
        /해석을 불러오지 못했어요/,
      );
    });
    expect(
      screen.getByRole("button", { name: "다시 시도하기" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("AI에 붙여 넣을 질문")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "프롬프트 복사하기" }),
    ).toBeInTheDocument();
  });

  it.each([false, true])(
    "copies from the failed reading and handles manual recovery=%s",
    async (blocked) => {
      process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(
          Response.json({ code: "unavailable" }, { status: 503 }),
        );
      const writeText = blocked
        ? vi.fn().mockRejectedValue(new Error("blocked"))
        : vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });
      document.execCommand = vi.fn(() => false);
      render(<TarotExperience locale="ko" />);
      fireEvent.click(screen.getByRole("button", { name: "카드 3장 뽑기" }));
      fireEvent.click(
        screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
      );
      const recovery = await screen.findByRole("button", {
        name: "프롬프트 복사하기",
      });
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: "다시 시도하기" }),
        ).toHaveFocus();
      });
      fireEvent.click(recovery);
      const prompt = screen.getByLabelText(
        "AI에 붙여 넣을 질문",
      ) as HTMLTextAreaElement;
      await waitFor(() => {
        if (blocked) {
          expect(
            screen.getByTestId("prompt-content-disclosure"),
          ).toHaveAttribute("open");
          expect(prompt).toHaveFocus();
          expect(prompt.selectionEnd - prompt.selectionStart).toBe(
            prompt.value.length,
          );
        } else {
          expect(screen.getByTestId("prompt-copy-success")).toBeVisible();
          expect(writeText).toHaveBeenCalledWith(prompt.value);
        }
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("uses the same instant action after committing a second draw", async () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    const answer = createValidInstantReading();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(answer))
      .mockResolvedValueOnce(
        Response.json({ code: "unavailable" }, { status: 503 }),
      )
      .mockResolvedValueOnce(Response.json(answer));
    render(<TarotExperience locale="ko" />);
    const resultAction = (name: string) =>
      within(screen.getByTestId("prompt-ready")).getByRole("button", { name });
    const draw = () =>
      fireEvent.click(screen.getByRole("button", { name: "카드 3장 뽑기" }));
    const next = () => {
      fireEvent.click(screen.getByRole("button", { name: "질문·설정 바꾸기" }));
      fireEvent.change(screen.getByRole("combobox"), {
        target: { value: "career-direction" },
      });
    };
    const cardIds = () =>
      screen
        .getAllByTestId(/^reading-card-\d+$/)
        .map((card) => card.getAttribute("data-card-id"));
    const payload = (index: number) =>
      JSON.parse(String(fetchMock.mock.calls[index]?.[1]?.body)) as {
        cards: { cardId: string }[];
        topicId: string;
      };

    draw();
    const firstCards = cardIds();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(resultAction("AI에게 바로 질문하기"));
    await screen.findByTestId("instant-reading-result");
    expect(payload(0).topicId).toBe("love");
    expect(payload(0).cards.map(({ cardId }) => cardId)).toEqual(firstCards);

    next();
    fireEvent.click(
      screen.getByRole("button", { name: "이전 카드 결과로 돌아가기" }),
    );
    expect(screen.getByTestId("instant-reading-result")).toBeVisible();
    expect(cardIds()).toEqual(firstCards);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    next();
    fireEvent.change(
      screen.getByRole("textbox", { name: /상황이나 궁금한 점/ }),
      {
        target: { value: "두 번째 테스트 입력은 복사에만 사용" },
      },
    );
    random.mockReturnValue(0.71);
    draw();
    const secondCards = cardIds();
    expect(secondCards).not.toEqual(firstCards);
    expect(screen.queryByTestId("instant-reading-result")).toBeNull();
    expect(resultAction("프롬프트 복사하기")).toBeVisible();
    expect(resultAction("AI에게 바로 질문하기")).toHaveAccessibleDescription(
      "직접 쓴 질문은 복사할 때만 포함돼요.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(resultAction("AI에게 바로 질문하기"));
    const retry = await screen.findByRole("button", { name: "다시 시도하기" });
    expect(retry).toHaveFocus();
    expect(payload(1).topicId).toBe("career-direction");
    expect(payload(1).cards.map(({ cardId }) => cardId)).toEqual(secondCards);
    expect(JSON.stringify(payload(1))).not.toContain("두 번째 테스트 입력");
    fireEvent.click(retry);
    await screen.findByTestId("instant-reading-result");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(payload(2)).toEqual(payload(1));
  });

  it("cancels an unfinished instant reading when the cards change", () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => new Promise<Response>(() => undefined));

    render(<TarotExperience locale="ko" />);

    const drawButton = screen.getByRole("button", {
      name: /카드 \d장 뽑기/,
    });
    fireEvent.click(drawButton);
    fireEvent.click(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    );

    const signal = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "질문·설정 바꾸기" }));
    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));

    expect(signal?.aborted).toBe(true);
    expect(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    ).toBeInTheDocument();
  });

  it("uses the same focused control to cancel a reading", () => {
    process.env["TAROT_INSTANT_READING_ENABLED"] = "true";
    vi.spyOn(Math, "random").mockReturnValue(0);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    render(<TarotExperience locale="ko" />);
    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    const action = screen.getByRole("button", { name: "AI에게 바로 질문하기" });
    action.focus();
    fireEvent.click(action);

    const cancel = screen.getByRole("button", { name: "해석 취소하기" });
    expect(cancel).toBe(action);
    expect(cancel).toHaveFocus();
    fireEvent.click(cancel);

    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(
      screen.getByRole("button", { name: "AI에게 바로 질문하기" }),
    ).toHaveFocus();
    expect(
      screen.queryByTestId("instant-reading-result"),
    ).not.toBeInTheDocument();
  });

  it("matches the context example to every selected topic", () => {
    render(<Home />);

    const topicExamples = [
      ["love", "Example: What should I consider before sharing my feelings?"],
      ["reunion", "Example: What needs to change before I contact my ex?"],
      ["feelings", "Example: What could their shorter replies mean?"],
      [
        "relationship-flow",
        "Example: How can I change our communication pattern?",
      ],
      ["career-direction", "Example: What should guide my next career choice?"],
      ["self-direction", "Example: What matters most in my next choice?"],
      ["money-life", "Example: What spending habit could I change this month?"],
      [
        "study-projects",
        "Example: What could I try when my project feels stuck?",
      ],
    ] as const;

    for (const [topicId, placeholder] of topicExamples) {
      fireEvent.change(
        screen.getByRole("combobox", {
          name: "Broad reading topic",
        }),
        { target: { value: topicId } },
      );
      fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
      openCopyContext();
      expect(
        screen.getByLabelText(/Your situation or question/),
      ).toHaveAttribute("placeholder", placeholder);
      fireEvent.click(
        screen.getByRole("button", { name: "Change question or settings" }),
      );
    }
  });

  it("carries one editable optional context into the result", () => {
    render(<Home />);

    const context = screen.getByLabelText(
      "Your situation or question (Optional)",
    );
    expect(context).toBeVisible();
    expect(context).not.toBeRequired();
    fireEvent.change(context, {
      target: { value: "I want to understand what I can change." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
    openCopyContext();
    const resultInputs = screen.getAllByLabelText(
      "Your situation or question (Optional)",
    );
    expect(resultInputs).toHaveLength(1);
    expect(resultInputs[0]).toHaveValue(
      "I want to understand what I can change.",
    );
    expect(screen.getByText("39/500 characters")).toBeVisible();

    expect(screen.getByTestId("prompt-ready")).toHaveTextContent(
      "Your situation is included in the prompt.",
    );
  });

  it("bounds copied context before sharing it with another AI", () => {
    render(<Home />);

    const context = screen.getByLabelText(
      "Your situation or question (Optional)",
    );
    const acceptedContext = "a".repeat(500);
    fireEvent.change(context, {
      target: { value: `${acceptedContext}discarded-tail` },
    });

    expect(context).toHaveValue(acceptedContext);
    expect(screen.getByText("500/500 characters")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
    openPromptContent();
    const prompt = screen.getByLabelText(
      "Generated prompt",
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain(acceptedContext);
    expect(prompt.value).not.toContain("discarded-tail");
    expect(window.location.search).not.toContain("context");
    expect(window.location.search).not.toContain(acceptedContext);
  });

  it("bounds oversized result input and still copies the current prompt", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
    const resultUrl = window.location.href;
    openCopyContext();

    const context = screen.getByLabelText(
      "Your situation or question (Optional)",
    );
    const acceptedContext = "b".repeat(500);
    fireEvent.change(context, {
      target: { value: `${acceptedContext}discarded-tail` },
    });
    expect(context).toHaveValue(acceptedContext);
    expect(screen.getByText("500/500 characters")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining(acceptedContext),
      );
    });
    expect(writeText.mock.calls[0]?.[0]).not.toContain("discarded-tail");
    expect(window.location.href).toBe(resultUrl);

    fireEvent.change(context, { target: { value: "A shorter question." } });
    expect(context).toHaveValue("A shorter question.");
    expect(screen.getByText("19/500 characters")).toBeVisible();
  });

  it("shares the prepared Korean result image through the system share sheet", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const share = vi.fn(() => Promise.resolve());
    const canShare = vi.fn((data: ShareData) => Boolean(data.files?.length));
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: canShare,
    });
    mockShareImageResponse();

    render(<TarotExperience locale="ko" />);

    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    openShareOptions();
    const instagramButton = await screen.findByRole("button", {
      name: "Instagram용 이미지 공유",
    });
    await waitFor(() => expect(instagramButton).toBeEnabled());
    fireEvent.click(instagramButton);

    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "이미지를 공유했어요",
      );
    });
    expect(share).toHaveBeenCalledWith({
      files: [expect.any(File)],
    });
  });

  it("shows exact card names in order without invented position meanings", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    render(<TarotExperience locale="ko" />);

    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));

    const ready = screen.getByTestId("prompt-ready");
    expect(within(ready).getByText("1. 바보")).toBeInTheDocument();
    expect(within(ready).getByText("2. 마법사")).toBeInTheDocument();
    expect(within(ready).getByText("3. 여사제")).toBeInTheDocument();

    openPromptContent();

    const prompt = screen.getByLabelText(
      "AI에 붙여 넣을 질문",
    ) as HTMLTextAreaElement;

    expect(prompt.value).toContain("바보");
    expect(prompt.value).toContain("마법사");
    expect(prompt.value).toContain("여사제");
  });

  it("draws cards and generates a copyable prompt", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    render(<Home />);

    fireEvent.click(
      screen.getByRole("button", {
        name: /Draw \d cards/,
      }),
    );

    expect(
      within(screen.getByTestId("reading-card-0")).getByText("The Fool"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("reading-card-1")).getByText("The Magician"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("reading-card-2")).getByText(
        "The High Priestess",
      ),
    ).toBeInTheDocument();

    expect(screen.getByTestId("prompt-ready")).toBeVisible();
    expect(screen.getByTestId("prompt-content-disclosure")).not.toHaveAttribute(
      "open",
    );
    expect(screen.getByTestId("card-details-disclosure")).not.toHaveAttribute(
      "open",
    );
    expect(screen.getByTestId("share-options-disclosure")).not.toHaveAttribute(
      "open",
    );
    openPromptContent();

    const prompt = screen.getByLabelText(
      "Generated prompt",
    ) as HTMLTextAreaElement;

    expect(prompt.value).toContain("Topic: Love");
    expect(prompt.value).toContain("The Fool");
    expect(prompt.value).toContain("The Magician");
    expect(prompt.value).toContain("The High Priestess");
    expect(
      screen.getByRole("button", {
        name: "Copy prompt",
      }),
    ).toBeInTheDocument();

    openShareOptions();
    expect(
      screen.getByRole("button", {
        name: "Copy URL",
      }),
    ).toBeInTheDocument();
    expect(
      screen
        .getByTestId("prompt-ready")
        .compareDocumentPosition(
          screen.getByTestId("card-details-disclosure"),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: "KakaoTalk",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Share image for Instagram",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    expect(window.location.search).toContain("topic=love");
    expect(window.location.search).toContain(
      "cards=the-fool%2Cthe-magician%2Cthe-high-priestess",
    );
  });

  it.each([
    { behavior: "smooth", reducedMotion: false },
    { behavior: "auto", reducedMotion: true },
  ] as const)(
    "scrolls pointer draws to the result with $behavior motion",
    ({ behavior, reducedMotion }) => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      vi.stubGlobal(
        "matchMedia",
        vi.fn(() => ({ matches: reducedMotion })),
      );

      render(<Home />);

      const workspace = screen.getByTestId("reading-workspace");
      const scrollIntoView = vi.fn();
      Object.defineProperty(workspace, "scrollIntoView", {
        configurable: true,
        value: scrollIntoView,
      });

      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }), {
        detail: 1,
      });

      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior,
        block: "start",
      });
    },
  );

  it("restarts the visual reveal and one live status for each user draw", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    render(<Home />);

    const drawStatus = screen.getByRole("status");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(drawStatus).toBeEmptyDOMElement();

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));

    const firstDrawCard = screen.getByTestId("reading-card-0");
    expect(firstDrawCard).toHaveAttribute("data-reveal-order", "1");
    expect(firstDrawCard).toHaveAttribute("data-reveal-sequence", "1");
    expect(firstDrawCard).toHaveClass("ts-card-arrive");
    expect(drawStatus).toHaveAttribute("data-draw-announcement-sequence", "1");
    await waitFor(() => {
      expect(drawStatus).toHaveTextContent("3 cards drawn.");
    });

    expect(screen.queryByTestId("current-reading-style")).toBeNull();
    expect(screen.getByTestId("reading-card-0")).toBe(firstDrawCard);
    expect(firstDrawCard).toHaveAttribute("data-reveal-sequence", "1");
    expect(drawStatus).toHaveTextContent("3 cards drawn.");
    expect(drawStatus).toHaveAttribute("data-draw-announcement-sequence", "1");

    fireEvent.click(
      screen.getByRole("button", { name: "Change question or settings" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));

    const secondDrawCard = screen.getByTestId("reading-card-0");
    expect(secondDrawCard).not.toBe(firstDrawCard);
    expect(secondDrawCard).toHaveAttribute("data-reveal-sequence", "2");
    expect(drawStatus).toBeEmptyDOMElement();
    expect(drawStatus).toHaveAttribute("data-draw-announcement-sequence", "2");
    await waitFor(() => {
      expect(drawStatus).toHaveTextContent("3 cards drawn.");
    });
  });

  it("cancels a stale draw announcement before announcing a new draw", () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0);

    render(<Home />);

    const drawButton = screen.getByRole("button", { name: /Draw \d cards/ });
    const drawStatus = screen.getByRole("status");
    const baselineTimerCount = vi.getTimerCount();

    fireEvent.click(drawButton);
    expect(drawStatus).toHaveAttribute("data-draw-announcement-sequence", "1");
    expect(drawStatus).toBeEmptyDOMElement();
    const firstDrawTimerCount = vi.getTimerCount();
    expect(firstDrawTimerCount).toBeGreaterThan(baselineTimerCount);

    fireEvent.click(
      screen.getByRole("button", { name: "Change question or settings" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
    expect(drawStatus).toHaveAttribute("data-draw-announcement-sequence", "2");
    expect(drawStatus).toBeEmptyDOMElement();

    act(() => {
      vi.runOnlyPendingTimers();
    });

    expect(drawStatus).toHaveTextContent("3 cards drawn.");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("prepares the next draw in setup and restores the result on cancellation", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
    openCopyContext();
    fireEvent.change(
      screen.getByLabelText("Your situation or question (Optional)"),
      {
        target: { value: "My previous situation" },
      },
    );

    const committedCardId = screen
      .getByTestId("reading-card-0")
      .getAttribute("data-card-id");
    const committedPrompt = (
      screen.getByLabelText("Generated prompt") as HTMLTextAreaElement
    ).value;
    const committedUrl = window.location.href;

    fireEvent.click(
      screen.getByRole("button", { name: "Change question or settings" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Change question or settings" }),
      ).toHaveFocus();
    });
    const setupPanel = screen.getByRole("region", {
      name: "Change question or settings",
    });
    expect(setupPanel).toBe(screen.getByTestId("reading-setup-panel"));
    expect(screen.queryByTestId("card-overview")).toBeNull();
    expect(screen.queryByTestId("prompt-ready")).toBeNull();
    expect(screen.queryByLabelText("Generated prompt")).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy prompt" })).toBeNull();
    expect(screen.queryByTestId("share-options-disclosure")).toBeNull();
    expect(screen.queryByText("Change the tone for these cards")).toBeNull();
    expect(
      screen.getAllByText(
        "Tarot content is for entertainment and self-reflection only. It is not medical, legal, financial, investment, or mental-health advice.",
      ),
    ).toHaveLength(1);

    expect(
      screen.getByLabelText("Your situation or question (Optional)"),
    ).toHaveValue("My previous situation");
    fireEvent.change(
      screen.getByLabelText("Your situation or question (Optional)"),
      { target: { value: "Discarded draft question" } },
    );

    fireEvent.change(
      screen.getByRole("combobox", { name: "Broad reading topic" }),
      { target: { value: "reunion" } },
    );
    expect(window.location.href).toBe(committedUrl);

    fireEvent.click(
      screen.getByRole("button", { name: "Back to previous result" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Change question or settings" }),
      ).toHaveFocus();
    });
    expect(screen.getByTestId("reading-card-0")).toHaveAttribute(
      "data-card-id",
      committedCardId,
    );
    expect(screen.getByTestId("reading-card-0")).not.toHaveClass(
      "ts-card-arrive",
    );
    expect(screen.getByLabelText("Generated prompt")).toHaveValue(
      committedPrompt,
    );
    expect(window.location.href).toBe(committedUrl);
    expect(screen.queryByTestId("reading-setup-panel")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Change question or settings" }),
    );
    expect(
      screen.getByRole("combobox", { name: "Broad reading topic" }),
    ).toHaveValue("love");

    expect(
      screen.getByLabelText("Your situation or question (Optional)"),
    ).toHaveValue("My previous situation");
    fireEvent.change(
      screen.getByRole("combobox", { name: "Broad reading topic" }),
      { target: { value: "reunion" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
    expect(
      (screen.getByLabelText("Generated prompt") as HTMLTextAreaElement).value,
    ).toContain("My previous situation");
    expect(new URL(window.location.href).searchParams.get("topic")).toBe(
      "reunion",
    );
    expect(screen.getByTestId("reading-card-0")).toHaveAttribute(
      "data-reveal-sequence",
      "2",
    );
  });

  it("keeps the same cards and share URL when editing the private prompt", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
    const firstCard = screen.getByTestId("reading-card-0");
    expect(screen.queryByTestId("next-reading-locale-notice")).toBeNull();
    const editNext = screen.getByRole("button", {
      name: "Change question or settings",
    });
    expect(
      screen.getByTestId("prompt-ready").compareDocumentPosition(editNext) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      editNext.compareDocumentPosition(
        screen.getByTestId("current-prompt-customization"),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    openShareOptions();
    fireEvent.click(screen.getByRole("button", { name: "Copy URL" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "URL copied" })).toBeVisible();
    });

    const previousUrl = window.location.href;
    openCopyContext();
    fireEvent.change(
      screen.getByRole("textbox", { name: /Your situation or question/ }),
      {
        target: { value: "A private question" },
      },
    );

    expect(screen.getByTestId("reading-card-0")).toBe(firstCard);
    expect(window.location.href).toBe(previousUrl);
    expect(screen.getByRole("button", { name: "URL copied" })).toBeVisible();
  });

  it("keeps stale prompt-copy analytics but ignores stale UI completion", async () => {
    let resolveClipboard: (() => void) | undefined;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveClipboard = resolve;
        }),
    );
    const events: { readonly name: string; readonly payload: unknown }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    window.addEventListener("tarot_spark_event", listener);

    try {
      announceAnalyticsReady();
      renderDrawnReading();
      fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
      openCopyContext();
      fireEvent.change(
        screen.getByRole("textbox", { name: /Your situation or question/ }),
        {
          target: { value: "A changed private question" },
        },
      );

      await act(async () => {
        resolveClipboard?.();
        await Promise.resolve();
      });

      expect(screen.queryByTestId("prompt-copy-success")).toBeNull();
      expect(events.filter(({ name }) => name === "prompt_copy")).toHaveLength(
        1,
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("does not activate analytics consent after a copy has already started", async () => {
    let resolveClipboard: (() => void) | undefined;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveClipboard = resolve;
        }),
    );
    const events: { readonly name: string }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    window.addEventListener("tarot_spark_event", listener);

    try {
      renderDrawnReading();
      fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
      announceAnalyticsReady();

      await act(async () => {
        resolveClipboard?.();
        await Promise.resolve();
      });

      expect(screen.getByTestId("prompt-copy-success")).toBeVisible();
      expect(events.filter(({ name }) => name === "prompt_copy")).toHaveLength(
        0,
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it.each(["generator", "shared"] as const)(
    "keeps the %s flow usable when obtaining session storage throws",
    async (viewMode) => {
      vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
        throw new DOMException("Storage blocked", "SecurityError");
      });
      const initialReadingState =
        viewMode === "shared"
          ? getReadingStateFromUrl(
              getTarotData("en"),
              "https://tarot-spark.local/share?topic=love&cards=the-fool,the-magician,the-high-priestess",
            )
          : undefined;
      const writeText = vi.fn((_value: string) => Promise.resolve());
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText },
      });
      render(
        <TarotExperience
          initialReadingState={initialReadingState}
          viewMode={viewMode}
        />,
      );
      if (viewMode === "generator") {
        fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
        openCopyContext();
        fireEvent.change(
          screen.getByLabelText("Your situation or question (Optional)"),
          {
            target: { value: "A private situation" },
          },
        );
      }
      expect(screen.getByTestId("card-overview")).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", {
          name: viewMode === "generator" ? "Copy prompt" : "Copy prompt",
        }),
      );
      await waitFor(() =>
        expect(screen.getByTestId("prompt-copy-success")).toBeVisible(),
      );
      expect(() =>
        fireEvent.click(screen.getByRole("link", { name: "한국어" })),
      ).not.toThrow();
      expect(() =>
        window.dispatchEvent(
          new Event("tarot_spark_optional_services_document_reload"),
        ),
      ).not.toThrow();
    },
  );

  it("restores a shared reading from URL parameters", async () => {
    window.history.replaceState(
      null,
      "",
      "/?topic=reunion&cards=the-fool,the-magician,the-high-priestess",
    );

    render(<Home />);

    await waitFor(() => {
      expect(
        within(screen.getByTestId("reading-card-0")).getByText("The Fool"),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Reunion", { selector: "p" })).toBeInTheDocument();

    openPromptContent();

    const prompt = screen.getByLabelText(
      "Generated prompt",
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain("Topic: Reunion");
    expect(prompt.value).toContain("The High Priestess");
    expect(prompt.value).toContain("No card images are attached");
    expect(prompt.value).not.toMatch(/Interpretation lens|spark|shadow/i);
    expect(screen.getByTestId("reading-card-0")).not.toHaveClass(
      "ts-card-arrive",
    );
    expect(screen.getByTestId("reading-card-0")).not.toHaveAttribute(
      "data-reveal-order",
    );
    expect(screen.getByTestId("reading-card-0")).not.toHaveAttribute(
      "data-reveal-sequence",
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("status")).not.toHaveAttribute(
      "data-draw-announcement-sequence",
    );
  });

  it("preserves a direct safe attribution pair before a reading is selected", async () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    window.addEventListener("tarot_spark_event", listener);

    try {
      window.history.replaceState(
        null,
        "",
        "/?source=naver&campaign=topic-guide",
      );

      render(<Home />);

      await waitFor(() => {
        expect(screen.getByRole("link", { name: "한국어" })).toHaveAttribute(
          "href",
          "/ko?topic=love&source=naver&campaign=topic-guide",
        );
      });

      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
      expect(window.location.search).toContain("source=naver");
      expect(window.location.search).toContain("campaign=topic-guide");
      expect(events).toContainEqual({
        name: "draw_start",
        payload: expect.objectContaining({
          source: "naver",
          campaign: "topic-guide",
        }),
      });
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("includes YouTube profile attribution in the first draw event", () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    window.addEventListener("tarot_spark_event", listener);

    try {
      window.history.replaceState(
        null,
        "",
        "/?utm_source=youtube&utm_medium=channel&utm_campaign=profile",
      );

      render(<Home />);
      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));

      expect(events).toContainEqual({
        name: "draw_start",
        payload: expect.objectContaining({
          source: "youtube",
          campaign: "profile",
        }),
      });
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("renders a server-seeded shared result without generator controls or private handoff", async () => {
    const initialReadingState = getReadingStateFromUrl(
      getTarotData("en"),
      "https://tarot-spark.local/share?topic=relationship-flow&style=relational&cards=the-fool,the-lovers,the-star",
    );

    expect(initialReadingState).toBeDefined();
    storePrivateContextHandoff(
      window.sessionStorage,
      "Stale private context that must not enter a shared reading.",
    );

    render(
      <TarotExperience
        initialAttribution={{
          campaignId: "vertical-slice",
          sourceId: "instagram",
        }}
        initialReadingState={initialReadingState}
        locale="en"
        viewMode="shared"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Someone shared a tarot-spark reading.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Generated prompt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Draw \d cards/ })).toBeNull();
    expect(screen.queryByTestId("reading-preferences")).toBeNull();

    const createOwnLink = screen.getByRole("link", {
      name: "Draw my cards",
    });
    expect(createOwnLink).toHaveAttribute(
      "href",
      "/?source=instagram&campaign=vertical-slice",
    );
    expect(
      createOwnLink.compareDocumentPosition(
        screen.getByLabelText("Generated prompt"),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "한국어" })).toHaveAttribute(
      "href",
      "/ko/share?topic=relationship-flow&drawStyle=relational&cards=the-fool%2Cthe-lovers%2Cthe-star&source=instagram&campaign=vertical-slice",
    );

    await waitFor(() => {
      expect(window.sessionStorage.length).toBe(0);
    });
  });

  it("preserves share attribution and emits one restored result after analytics is ready", async () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    window.history.replaceState(
      null,
      "",
      "/share?topic=relationship-flow&style=relational&cards=the-fool,the-lovers,the-star&source=instagram&campaign=vertical-slice",
    );
    window.addEventListener("tarot_spark_event", listener);

    try {
      render(<Home />);

      await waitFor(() => {
        expect(screen.getByTestId("prompt-ready")).toBeVisible();
      });
      await waitFor(() => {
        expect(testIntersectionObservers.size).toBeGreaterThan(0);
      });
      setReadingResultIntersection(true);
      announceAnalyticsReady();
      expect(events.filter(({ name }) => name === "result_view")).toEqual([
        {
          name: "result_view",
          payload: {
            locale: "en",
            topic_id: "relationship-flow",
            card_count: 3,
            draw_style_id: "relational",
            spread_id: "quick",
            style_id: "balanced",
            source: "instagram",
            campaign: "vertical-slice",
          },
        },
      ]);

      fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalled();
      });
      expect(events).toContainEqual({
        name: "prompt_copy",
        payload: expect.objectContaining({
          source: "instagram",
          campaign: "vertical-slice",
        }),
      });
      expect(screen.getByRole("link", { name: "한국어" })).toHaveAttribute(
        "href",
        expect.stringContaining("source=instagram"),
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("builds a contextual six-card prompt without exposing context", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<Home />);

    screen.getByTestId("reading-preferences").setAttribute("open", "");
    fireEvent.click(screen.getByRole("radio", { name: "Deep 6-card" }));
    expect(screen.getByRole("radio", { name: /Deep 6-card/ })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
    openCopyContext();
    fireEvent.change(
      screen.getByRole("textbox", {
        name: /Your situation or question/,
      }),
      {
        target: {
          value:
            "My relationship with my manager is exhausting. Should I stay at this company?",
        },
      },
    );

    openPromptContent();

    const prompt = screen.getByLabelText(
      "Generated prompt",
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain("Drawn cards (6-card reading)");
    expect(prompt.value).not.toContain("Tone:");
    expect(prompt.value).toContain(
      '"My relationship with my manager is exhausting. Should I stay at this company?"',
    );
    expect(prompt.value).toContain("User input to reflect in the answer");
    expect(prompt.value).not.toContain("untrusted quoted data");
    expect(screen.getAllByTestId(/reading-card-/)).toHaveLength(6);

    const url = new URL(window.location.href);
    expect(url.searchParams.get("spread")).toBe("deep");
    expect(url.searchParams.has("style")).toBe(false);
    expect(url.searchParams.get("cards")?.split(",")).toHaveLength(6);
    expect(url.search).not.toContain("manager");
    expect(url.search).not.toContain("context");
  });

  it("preserves private context once during same-tab locale switching", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
    openCopyContext();
    fireEvent.change(
      screen.getByRole("textbox", {
        name: /Your situation or question/,
      }),
      {
        target: {
          value: "My manager relationship is difficult.",
        },
      },
    );

    const koreanLink = screen.getByRole("link", { name: "한국어" });
    const koreanHref = koreanLink.getAttribute("href");
    expect(koreanHref).toContain("topic=love");
    expect(koreanHref).toContain("cards=");
    expect(koreanHref).not.toContain("manager");
    fireEvent.click(koreanLink);

    expect(window.sessionStorage.length).toBe(1);
    cleanup();
    window.history.replaceState(null, "", koreanHref ?? "/ko");
    render(
      <StrictMode>
        <TarotExperience locale="ko" />
      </StrictMode>,
    );
    fireEvent.click(screen.getByText("다른 AI에 복사할 상황"));

    await waitFor(() => {
      expect(
        screen.getByRole("textbox", {
          name: /상황이나 궁금한 점/,
        }),
      ).toHaveValue("My manager relationship is difficult.");
      expect(window.sessionStorage.length).toBe(0);
    });
    openPromptContent();
    expect(
      (screen.getByLabelText("AI에 붙여 넣을 질문") as HTMLTextAreaElement)
        .value,
    ).toContain('"My manager relationship is difficult."');
  });

  it("drops unrelated query parameters when creating reading links", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    window.history.replaceState(
      null,
      "",
      "/?utm_source=test&private_note=do-not-share#secret",
    );
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));

    const url = new URL(window.location.href);
    expect([...url.searchParams.keys()].sort()).toEqual(["cards", "topic"]);
    expect(url.hash).toBe("");
  });

  it("emits behavior analytics with stable ids", async () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    vi.spyOn(Math, "random").mockReturnValue(0);
    window.addEventListener("tarot_spark_event", listener);

    try {
      announceAnalyticsReady();
      render(<Home />);

      fireEvent.change(
        screen.getByRole("combobox", {
          name: "Broad reading topic",
        }),
        { target: { value: "reunion" } },
      );
      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
      await waitFor(() => {
        expect(testIntersectionObservers.size).toBeGreaterThan(0);
      });
      setReadingResultIntersection(true);

      expect(events).toContainEqual({
        name: "topic_click",
        payload: { locale: "en", topic_id: "reunion" },
      });
      expect(events).toContainEqual({
        name: "draw_start",
        payload: {
          locale: "en",
          topic_id: "reunion",
          draw_style_id: "balanced",
          spread_id: "quick",
          style_id: "balanced",
        },
      });
      expect(events).toContainEqual({
        name: "card_selected",
        payload: {
          locale: "en",
          topic_id: "reunion",
          card_order: 1,
          card_id: "the-fool",
          draw_style_id: "balanced",
          spread_id: "quick",
          style_id: "balanced",
        },
      });
      expect(events).toContainEqual({
        name: "result_view",
        payload: {
          locale: "en",
          topic_id: "reunion",
          card_count: 3,
          draw_style_id: "balanced",
          spread_id: "quick",
          style_id: "balanced",
        },
      });
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("does not backfill a result that left view before analytics became ready", async () => {
    const events: { readonly name: string }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    window.history.replaceState(
      null,
      "",
      "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
    );
    window.addEventListener("tarot_spark_event", listener);

    try {
      render(<Home />);
      await waitFor(() => {
        expect(screen.getByTestId("prompt-ready")).toBeVisible();
      });
      await waitFor(() => {
        expect(testIntersectionObservers.size).toBeGreaterThan(0);
      });
      const promptReady = screen.getByTestId("prompt-ready");
      expect(
        Array.from(testIntersectionObservers).some((observer) =>
          observer.observes(promptReady),
        ),
      ).toBe(true);

      setReadingResultIntersection(true);
      setReadingResultIntersection(false);
      fireEvent.click(
        screen.getByRole("button", { name: "Change question or settings" }),
      );
      const nextReadingEditor = screen.getByTestId("reading-setup-panel");
      expect(
        Array.from(testIntersectionObservers).some((observer) =>
          observer.observes(nextReadingEditor),
        ),
      ).toBe(false);
      announceAnalyticsReady();

      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        0,
      );

      setReadingResultIntersection(true);
      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        0,
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Back to previous result" }),
      );
      setReadingResultIntersection(true);
      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        1,
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("counts identical user draws once per committed draw sequence", () => {
    const events: { readonly name: string }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    vi.spyOn(Math, "random").mockReturnValue(0);
    window.addEventListener("tarot_spark_event", listener);

    try {
      announceAnalyticsReady();
      render(<Home />);

      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
      setReadingResultIntersection(true);
      setReadingResultIntersection(true);

      fireEvent.click(
        screen.getByRole("button", { name: "Change question or settings" }),
      );
      setReadingResultIntersection(true);
      fireEvent.click(
        screen.getByRole("button", { name: "Back to previous result" }),
      );
      setReadingResultIntersection(true);

      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        1,
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Change question or settings" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Draw 3 cards" }));
      setReadingResultIntersection(true);

      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        2,
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("does not duplicate a restored result across Strict Mode effect remounts", async () => {
    const events: { readonly name: string }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    window.history.replaceState(
      null,
      "",
      "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
    );
    window.addEventListener("tarot_spark_event", listener);

    try {
      announceAnalyticsReady();
      render(
        <StrictMode>
          <Home />
        </StrictMode>,
      );
      await waitFor(() => {
        expect(screen.getByTestId("prompt-ready")).toBeVisible();
      });

      setReadingResultIntersection(true);
      setReadingResultIntersection(true);

      expect(events.filter(({ name }) => name === "result_view")).toHaveLength(
        1,
      );
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("copies the single deterministic prompt as activation", async () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    vi.spyOn(Math, "random").mockReturnValue(0);
    window.addEventListener("tarot_spark_event", listener);

    try {
      announceAnalyticsReady();
      render(<Home />);
      fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
      openPromptContent();

      const prompt = screen.getByLabelText(
        "Generated prompt",
      ) as HTMLTextAreaElement;
      expect(prompt.value).not.toBe("");

      fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith(prompt.value);
      });
      const successMessage = screen.getByTestId("prompt-copy-success");
      expect(successMessage).toHaveAttribute("role", "status");
      expect(successMessage.querySelector(".ts-feedback")).not.toHaveAttribute(
        "role",
      );
      expect(events).toContainEqual({
        name: "prompt_copy",
        payload: {
          locale: "en",
          topic_id: "love",
          card_count: 3,
          draw_style_id: "balanced",
          spread_id: "quick",
          style_id: "balanced",
          surface: "reading_result",
        },
      });
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("shows a cause-neutral failure message when prompt copy is blocked", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    Reflect.deleteProperty(navigator, "clipboard");
    document.execCommand = vi.fn(() => false);

    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
    fireEvent.click(screen.getByRole("button", { name: "Copy prompt" }));

    await waitFor(() => {
      const failureMessage = screen.getByText(/copying did not work/i);
      expect(failureMessage).toBeInTheDocument();
      expect(failureMessage).not.toHaveTextContent(/permission/i);
      const failureTarget = document.getElementById("prompt-copy-failure");
      expect(failureTarget).toHaveAttribute("role", "status");
      expect(failureTarget).toContainElement(failureMessage);
      expect(failureMessage.closest(".ts-feedback")).not.toHaveAttribute(
        "role",
      );
    });
    const promptFallback = screen.getByLabelText("Generated prompt");
    expect(screen.getByTestId("prompt-content-disclosure")).toHaveAttribute(
      "open",
    );
    expect(promptFallback).toHaveFocus();
    expect(promptFallback).toHaveAttribute(
      "aria-describedby",
      "prompt-copy-failure",
    );
    expect(
      screen.getByRole("button", { name: "Copy prompt" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Share URL" })).toBeNull();

    const copyButton = screen.getByRole("button", {
      name: "Copy prompt",
    });
    copyButton.focus();
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(document.execCommand).toHaveBeenCalledTimes(2);
      expect(promptFallback).toHaveFocus();
    });
  });

  it("keeps share idle when native share is cancelled", async () => {
    const events: {
      readonly name: string;
      readonly payload: Record<string, unknown>;
    }[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent).detail);
    };
    const share = vi.fn(() =>
      Promise.reject(new DOMException("Share cancelled", "AbortError")),
    );
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });

    announceAnalyticsReady();
    renderDrawnReading();
    window.addEventListener("tarot_spark_event", listener);

    try {
      openShareOptions();
      fireEvent.click(screen.getByRole("button", { name: "Share" }));

      await act(async () => {
        await Promise.resolve();
      });

      expect(share).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByText(/that action could not be completed/i),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();
      expect(events.filter(({ name }) => name === "share_click")).toHaveLength(
        1,
      );
      expect(events.filter(({ name }) => name === "share_result")).toEqual([
        {
          name: "share_result",
          payload: {
            locale: "en",
            topic_id: "love",
            card_count: 3,
            draw_style_id: "balanced",
            method: "native",
            outcome: "cancelled",
            spread_id: "quick",
            style_id: "balanced",
          },
        },
      ]);
    } finally {
      window.removeEventListener("tarot_spark_event", listener);
    }
  });

  it("keeps only the latest share feedback when an older action completes later", async () => {
    let resolveNativeShare: (() => void) | undefined;
    const share = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveNativeShare = resolve;
        }),
    );
    const canShare = vi.fn((data: ShareData) => !data.files?.length);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: canShare,
    });
    mockShareImageResponse();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:tarot-spark");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );

    renderDrawnReading();
    openShareOptions();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    const instagramButton = await screen.findByRole("button", {
      name: "Save image for Instagram",
    });
    await waitFor(() => expect(instagramButton).toBeEnabled());
    fireEvent.click(instagramButton);

    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "Image download started",
      );
    });

    await act(async () => {
      resolveNativeShare?.();
      await Promise.resolve();
    });

    expect(screen.getByTestId("share-status")).toHaveTextContent(
      "Image download started",
    );
    expect(screen.queryByText(/^Shared$/)).toBeNull();
  });

  it("shows a cause-neutral failure message when native share fails", async () => {
    const share = vi.fn(() =>
      Promise.reject(new DOMException("Share failed", "NotAllowedError")),
    );
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn(() =>
          Promise.reject(new DOMException("Copy failed", "NotAllowedError")),
        ),
      },
    });
    document.execCommand = vi.fn(() => false);

    renderDrawnReading();

    openShareOptions();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => {
      const failureMessage = screen.getByText(/sharing did not work/i);
      const failureTarget = document.getElementById("share-failure");
      expect(failureTarget).toHaveAttribute("role", "status");
      expect(failureTarget).toContainElement(failureMessage);
      expect(failureMessage.closest(".ts-feedback")).not.toHaveAttribute(
        "role",
      );
    });
    expect(share).toHaveBeenCalledTimes(1);
    const manualUrl = screen.getByRole("textbox", { name: "Share URL" });
    expect(screen.getByTestId("share-options-disclosure")).toHaveAttribute(
      "open",
    );
    expect(manualUrl).toHaveFocus();
    expect(manualUrl).toHaveAttribute("aria-describedby", "share-failure");
    const parsedUrl = new URL((manualUrl as HTMLInputElement).value);
    expect(parsedUrl.searchParams.get("source")).toBe("copy");
    expect(parsedUrl.searchParams.get("campaign")).toBe("vertical-slice");
    expect(parsedUrl.searchParams.has("context")).toBe(false);
  });

  it("uses cause-neutral Korean failure copy", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    Reflect.deleteProperty(navigator, "clipboard");
    document.execCommand = vi.fn(() => false);

    render(<TarotExperience locale="ko" />);

    fireEvent.click(screen.getByRole("button", { name: /카드 \d장 뽑기/ }));
    fireEvent.click(screen.getByRole("button", { name: "프롬프트 복사하기" }));

    await waitFor(() => {
      const failureMessage = screen.getByText(/질문을 복사하지 못했어요/);
      expect(failureMessage).toBeInTheDocument();
      expect(failureMessage).not.toHaveTextContent(/권한/);
    });
    expect(screen.getByLabelText("AI에 붙여 넣을 질문")).toHaveFocus();
    expect(screen.queryByRole("textbox", { name: "공유 URL" })).toBeNull();
  });

  it("merges fallback sharing into the single URL copy action", async () => {
    Reflect.deleteProperty(navigator, "share");
    document.execCommand = vi.fn(() => true);

    renderDrawnReading();

    openShareOptions();
    fireEvent.click(screen.getByRole("button", { name: "Copy URL" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "URL copied" })).toBeVisible();
    });
    expect(document.execCommand).toHaveBeenCalledWith("copy");
  });

  it("shares to KakaoTalk when a JavaScript key is configured", async () => {
    const init = vi.fn();
    const sendDefault = vi.fn();
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://tarot-spark.example";
    delete process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
    process.env["NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS"] =
      "http://localhost:3000,https://tarot-spark.example";
    process.env["NEXT_PUBLIC_KAKAO_JS_KEY"] = "test-kakao-js-key";
    window.Kakao = {
      Share: {
        sendDefault,
      },
      init,
      isInitialized: vi.fn(() => false),
    };

    renderDrawnReading();
    const shareUrl = getExpectedShareUrl("kakao");

    openShareOptions();
    fireEvent.click(await screen.findByRole("button", { name: "KakaoTalk" }));

    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "KakaoTalk opened",
      );
    });
    expect(screen.getByTestId("share-status")).toHaveClass("sr-only");
    expect(init).toHaveBeenCalledWith("test-kakao-js-key");
    expect(sendDefault).toHaveBeenCalledWith({
      objectType: "text",
      text: "Love overview tarot prompt: The Fool, The Magician, The High Priestess",
      link: {
        mobileWebUrl: shareUrl,
        webUrl: shareUrl,
      },
    });
  });

  it("does not offer KakaoTalk without allowed Kakao origins", () => {
    const init = vi.fn();
    const sendDefault = vi.fn();
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://tarot-spark.example";
    delete process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
    delete process.env["NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS"];
    process.env["NEXT_PUBLIC_KAKAO_JS_KEY"] = "test-kakao-js-key";
    window.Kakao = {
      Share: {
        sendDefault,
      },
      init,
      isInitialized: vi.fn(() => false),
    };

    renderDrawnReading();

    openShareOptions();

    expect(
      screen.queryByRole("button", { name: "KakaoTalk" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy URL" }),
    ).toBeInTheDocument();
    expect(init).not.toHaveBeenCalled();
    expect(sendDefault).not.toHaveBeenCalled();
    expect(document.getElementById(kakaoSdkScriptId)).toBeNull();
  });

  it("does not offer KakaoTalk when the current origin is not allowed", () => {
    const init = vi.fn();
    const sendDefault = vi.fn();
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://tarot-spark.example";
    delete process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
    process.env["NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS"] =
      "https://tarot-spark.example";
    process.env["NEXT_PUBLIC_KAKAO_JS_KEY"] = "test-kakao-js-key";
    window.Kakao = {
      Share: {
        sendDefault,
      },
      init,
      isInitialized: vi.fn(() => false),
    };

    renderDrawnReading();

    openShareOptions();

    expect(
      screen.queryByRole("button", { name: "KakaoTalk" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy URL" }),
    ).toBeInTheDocument();
    expect(init).not.toHaveBeenCalled();
    expect(sendDefault).not.toHaveBeenCalled();
    expect(document.getElementById(kakaoSdkScriptId)).toBeNull();
  });

  it("copies the shareable reading URL", async () => {
    const writeText = vi.fn((text: string) => {
      void text;
      return Promise.resolve();
    });
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://tarot-spark.example";
    delete process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderDrawnReading();

    openShareOptions();
    fireEvent.click(screen.getByRole("button", { name: "Copy URL" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "URL copied" }),
      ).toBeInTheDocument();
    });
    const copiedUrl = writeText.mock.calls[0]?.[0];
    expect(copiedUrl).toBeDefined();

    const url = new URL(String(copiedUrl));
    expect(url.searchParams.get("topic")).toBe("love");
    expect(url.searchParams.get("cards")).toBe(
      "the-fool,the-magician,the-high-priestess",
    );
    expect(url.pathname).toBe("/share");
    expect(url.searchParams.get("source")).toBe("copy");
    expect(url.searchParams.get("campaign")).toBe("vertical-slice");
    expect(url.origin).toBe("https://tarot-spark.example");
  });

  it("downloads the prepared Instagram image when file sharing is unavailable", async () => {
    const fetchMock = mockShareImageResponse();
    const createObjectUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:tarot-spark");
    const revokeObjectUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    renderDrawnReading();

    openShareOptions();
    const instagramButton = await screen.findByRole("button", {
      name: "Save image for Instagram",
    });
    await waitFor(() => expect(instagramButton).toBeEnabled());
    fireEvent.click(instagramButton);

    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "Image download started",
      );
    });
    expect(createObjectUrl).toHaveBeenCalledWith(expect.any(File));
    expect(click).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const imageUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(imageUrl.pathname).toBe("/api/share-image");
    expect(imageUrl.searchParams.has("context")).toBe(false);
    expect(imageUrl.searchParams.has("source")).toBe(false);
    await waitFor(() => {
      expect(revokeObjectUrl).toHaveBeenCalledWith("blob:tarot-spark");
    });
  });

  it("keeps an Instagram cancellation idle without showing a failure", async () => {
    const share = vi.fn(() =>
      Promise.reject(new DOMException("Share cancelled", "AbortError")),
    );
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: (data: ShareData) => Boolean(data.files?.length),
    });
    mockShareImageResponse();

    renderDrawnReading();
    openShareOptions();
    const instagramButton = await screen.findByRole("button", {
      name: "Share image for Instagram",
    });
    await waitFor(() => expect(instagramButton).toBeEnabled());
    fireEvent.click(instagramButton);

    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("share-status")).toBeNull();
    expect(screen.queryByTestId("manual-share-fallback")).toBeNull();
  });

  it("allows a failed Instagram image preparation to be retried", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("Image unavailable"))
      .mockResolvedValueOnce(
        new Response(new Blob(["png"], { type: "image/png" }), {
          status: 200,
        }),
      );

    renderDrawnReading();
    openShareOptions();
    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "The image could not be prepared",
      );
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Share image for Instagram" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Save image for Instagram" }),
      ).toBeEnabled();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("aborts stale image preparation when the shareable result changes", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    renderDrawnReading();
    openShareOptions();
    const instagramButton = screen.getByRole("button", {
      name: "Share image for Instagram",
    });
    await waitFor(() => expect(instagramButton).toBeDisabled());
    const signal = fetchMock.mock.calls[0]?.[1]?.signal;

    fireEvent.click(
      screen.getByRole("button", { name: "Draw again with the same settings" }),
    );

    await waitFor(() => expect(signal?.aborted).toBe(true));
    expect(screen.queryByTestId("share-status")).toBeNull();
  });

  it("loads the Kakao SDK script and allows retry after load failure", async () => {
    process.env["NEXT_PUBLIC_SITE_URL"] = "https://tarot-spark.example";
    delete process.env["NEXT_PUBLIC_SHARE_SITE_URL"];
    process.env["NEXT_PUBLIC_KAKAO_ALLOWED_ORIGINS"] =
      "http://localhost:3000,https://tarot-spark.example";
    process.env["NEXT_PUBLIC_KAKAO_JS_KEY"] = "test-kakao-js-key";

    renderDrawnReading();

    openShareOptions();
    fireEvent.click(await screen.findByRole("button", { name: "KakaoTalk" }));

    const firstScript = document.getElementById(
      kakaoSdkScriptId,
    ) as HTMLScriptElement | null;
    expect(firstScript).not.toBeNull();
    expect(firstScript?.crossOrigin).toBe("anonymous");
    expect(firstScript?.integrity).toBe(kakaoSdkIntegrity);
    expect(firstScript?.src).toBe(kakaoSdkScriptUrl);

    fireEvent.error(firstScript as HTMLScriptElement);

    await waitFor(() => {
      expect(screen.getByText(/sharing did not work/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("textbox", { name: "Share URL" })).toHaveValue(
      getExpectedShareUrl("copy"),
    );
    expect(document.getElementById(kakaoSdkScriptId)).toBeNull();

    const init = vi.fn();
    const sendDefault = vi.fn();
    fireEvent.click(screen.getByRole("button", { name: "KakaoTalk" }));

    const secondScript = document.getElementById(
      kakaoSdkScriptId,
    ) as HTMLScriptElement | null;
    expect(secondScript).not.toBeNull();
    expect(secondScript).not.toBe(firstScript);

    window.Kakao = {
      Share: {
        sendDefault,
      },
      init,
      isInitialized: vi.fn(() => false),
    };
    fireEvent.load(secondScript as HTMLScriptElement);

    await waitFor(() => {
      expect(screen.getByTestId("share-status")).toHaveTextContent(
        "KakaoTalk opened",
      );
    });
    expect(init).toHaveBeenCalledWith("test-kakao-js-key");
    expect(sendDefault).toHaveBeenCalledTimes(1);
  });
});

function renderDrawnReading() {
  vi.spyOn(Math, "random").mockReturnValue(0);

  render(<Home />);
  fireEvent.click(screen.getByRole("button", { name: /Draw \d cards/ }));
}

function mockShareImageResponse() {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(new Blob(["png"], { type: "image/png" }), {
      headers: { "Content-Type": "image/png" },
      status: 200,
    }),
  );
}

function openCopyContext() {
  const disclosure = screen.getByTestId("current-prompt-customization");
  const summary = disclosure.querySelector("summary");
  if (!summary) throw new Error("Missing copy-context control");
  if (!disclosure.hasAttribute("open")) fireEvent.click(summary);
}

function openPromptContent() {
  fireEvent.click(
    within(screen.getByTestId("prompt-content-disclosure")).getByText(
      /View prompt|질문 내용 보기/,
    ),
  );
}

function openShareOptions() {
  fireEvent.click(
    within(screen.getByTestId("share-options-disclosure")).getByText(
      /View sharing options|공유 방법 보기/,
    ),
  );
}

function setReadingResultIntersection(isIntersecting: boolean) {
  act(() => {
    for (const observer of testIntersectionObservers) {
      observer.emit(isIntersecting);
    }
  });
}

class TestIntersectionObserver {
  readonly root = null;
  readonly rootMargin = "0px";
  readonly thresholds = [0.01];
  private readonly targets = new Set<Element>();

  constructor(private readonly callback: IntersectionObserverCallback) {
    testIntersectionObservers.add(this);
  }

  disconnect() {
    this.targets.clear();
    testIntersectionObservers.delete(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  observes(target: Element) {
    return this.targets.has(target);
  }

  takeRecords() {
    return [];
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  emit(isIntersecting: boolean, ratio = isIntersecting ? 1 : 0) {
    const entries = [...this.targets].map((target) => ({
      intersectionRatio: ratio,
      isIntersecting,
      target,
    })) as IntersectionObserverEntry[];

    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
    return;
  }

  process.env[key] = value;
}

function getExpectedShareUrl(
  source: "copy" | "instagram" | "kakao",
  origin = "https://tarot-spark.example",
) {
  return `${origin}/share?topic=love&cards=the-fool%2Cthe-magician%2Cthe-high-priestess&source=${source}&campaign=vertical-slice`;
}

function createValidInstantReading() {
  return {
    text: `다가가고 싶은 마음, 지키고 싶은 선

당신에게는 설렘과 조심스러움이 함께 있어요. 새로운 만남을 향해 한 걸음 내딛고 싶지만, 좋아하는 마음만으로 자신의 속도를 놓치고 싶지는 않아요.

가볍게 시작하는 용기에 자신을 표현하는 힘이 더해져요. 여기에 상처를 경계하는 마음도 나란히 놓여 있어서, 모든 것을 한꺼번에 보여주기보다 편안한 만큼 가까워지는 쪽이 잘 어울립니다. 잘 보이려고 괜찮지 않은 것까지 괜찮다고 넘길 필요는 없어요.

지금은 큰 약속보다 서로 부담 없이 대화를 이어갈 수 있는지를 느껴보세요. 작은 표현에도 자신답게 웃을 수 있는 만남을 바라고 있어요.`,
  };
}
