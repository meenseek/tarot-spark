import { expect, test, type Locator, type Page } from "@playwright/test";
import { rejectOptionalServices } from "./privacy-helpers";

const colors = {
  action: "rgb(112, 65, 88)",
  actionPressed: "rgb(79, 41, 63)",
  blush: "rgb(233, 210, 221)",
  blushStrong: "rgb(223, 194, 208)",
  border: "rgb(139, 115, 127)",
  canvas: "rgb(251, 247, 242)",
  divider: "rgb(217, 204, 210)",
  ink: "rgb(58, 38, 51)",
  surface: "rgb(255, 253, 252)",
} as const;

type RectGeometry = {
  readonly bottom: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly width: number;
};

async function expectVisibleSituationFocus(page: Page, input: Locator) {
  const field = page.locator(".ts-context-field").filter({ has: input });
  await expect(field).toHaveCount(1);
  await input.focus();
  await page.keyboard.press("Tab");
  await expect(input).not.toBeFocused();
  const unfocused = await field.screenshot({
    animations: "disabled",
    caret: "hide",
  });
  await page.keyboard.press("Shift+Tab");
  await expect(input).toBeFocused();
  const focused = await field.screenshot({
    animations: "disabled",
    caret: "hide",
  });
  expect(focused.equals(unfocused)).toBe(false);
}

async function getDocumentRect(locator: Locator): Promise<RectGeometry> {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();

    return {
      bottom: rect.bottom + scrollY,
      height: rect.height,
      left: rect.left,
      right: rect.right,
      top: rect.top + scrollY,
      width: rect.width,
    };
  });
}

async function serveCardArtFixture(page: Page, delayMs = 0) {
  await page.route("**/_next/image**", async (route) => {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    await route.fulfill({
      contentType: "image/jpeg",
      path: "public/cards/the-fool.jpg",
      status: 200,
    });
  });
}

async function expectCardSpreadLayout(page: Page, expectedCardCount: number) {
  const cards = page.locator('[data-testid^="reading-card-"]');
  await expect(cards).toHaveCount(expectedCardCount);
  await cards.evaluateAll(async (elements) => {
    await Promise.all(
      elements.flatMap((element) =>
        element
          .getAnimations()
          .map((animation) => animation.finished.catch(() => undefined)),
      ),
    );
  });

  const layout = await cards.evaluateAll((elements) => {
    const getRect = (element: Element) => {
      const rect = element.getBoundingClientRect();

      return {
        bottom: rect.bottom,
        height: rect.height,
        left: rect.left,
        right: rect.right,
        top: rect.top,
        width: rect.width,
      };
    };

    return elements.map((card) => {
      const frame = card.querySelector("[data-card-art-frame]");
      const [position, heading] = card.querySelectorAll(":scope > span");

      if (!frame || !heading || !position) {
        throw new Error("Card overview layout elements are missing");
      }

      const frameRect = getRect(frame);
      const frameStyle = getComputedStyle(frame);
      const frameContentWidth =
        frameRect.width -
        Number.parseFloat(frameStyle.borderLeftWidth) -
        Number.parseFloat(frameStyle.borderRightWidth);
      const frameContentHeight =
        frameRect.height -
        Number.parseFloat(frameStyle.borderTopWidth) -
        Number.parseFloat(frameStyle.borderBottomWidth);

      return {
        card: getRect(card),
        frame: frameRect,
        frameContentRatio: frameContentWidth / frameContentHeight,
        heading: getRect(heading),
        position: getRect(position),
      };
    });
  });

  const minimumArtWidth =
    (page.viewportSize()?.width ?? 1280) >= 640 ? 112 : 80;

  for (const [index, geometry] of layout.entries()) {
    expectContained(geometry.card, geometry.frame, `card ${index} frame`);
    expectContained(geometry.card, geometry.position, `card ${index} position`);
    expectContained(geometry.card, geometry.heading, `card ${index} heading`);
    expect(geometry.frameContentRatio).toBeCloseTo(5 / 7, 2);
    expect(
      geometry.frame.width,
      `card ${index} artwork prominence`,
    ).toBeGreaterThanOrEqual(
      Math.min(minimumArtWidth, geometry.card.width) - 1,
    );
    expect(
      rectanglesOverlap(geometry.frame, geometry.position),
      `card ${index} frame and position overlap`,
    ).toBe(false);
    expect(
      rectanglesOverlap(geometry.frame, geometry.heading),
      `card ${index} frame and heading overlap`,
    ).toBe(false);
  }

  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);

  return layout.map(({ frame }) => frame);
}

function expectContained(
  container: RectGeometry,
  content: RectGeometry,
  label: string,
) {
  const tolerance = 1;

  expect(content.width, label).toBeGreaterThan(0);
  expect(content.height, label).toBeGreaterThan(0);
  expect(content.left, label).toBeGreaterThanOrEqual(
    container.left - tolerance,
  );
  expect(content.right, label).toBeLessThanOrEqual(container.right + tolerance);
  expect(content.top, label).toBeGreaterThanOrEqual(container.top - tolerance);
  expect(content.bottom, label).toBeLessThanOrEqual(
    container.bottom + tolerance,
  );
}

function rectanglesOverlap(first: RectGeometry, second: RectGeometry) {
  const tolerance = 0.5;

  return (
    first.left < second.right - tolerance &&
    first.right > second.left + tolerance &&
    first.top < second.bottom - tolerance &&
    first.bottom > second.top + tolerance
  );
}

type TopicSelectContract = {
  readonly description: string;
  readonly groups: readonly {
    readonly label: string;
    readonly options: readonly {
      readonly label: string;
      readonly value: string;
    }[];
  }[];
};

const englishTopicSelectContract = {
  description: "Draw with a broad topic, or choose a specific question below.",
  groups: [
    {
      label: "Relationships",
      options: [
        { label: "Love overview", value: "love" },
        { label: "Reunion", value: "reunion" },
        { label: "Feelings", value: "feelings" },
        { label: "Relationship flow", value: "relationship-flow" },
      ],
    },
    {
      label: "Career",
      options: [{ label: "Career direction", value: "career-direction" }],
    },
    {
      label: "Me & daily life",
      options: [
        { label: "My direction", value: "self-direction" },
        { label: "Money & daily life", value: "money-life" },
        { label: "Study & projects", value: "study-projects" },
      ],
    },
  ],
} as const satisfies TopicSelectContract;

const koreanTopicSelectContract = {
  description: "넓은 주제로 바로 뽑거나, 아래에서 질문을 골라도 돼요.",
  groups: [
    {
      label: "관계",
      options: [
        { label: "연애 전반", value: "love" },
        { label: "재회", value: "reunion" },
        { label: "상대의 마음", value: "feelings" },
        { label: "관계 흐름", value: "relationship-flow" },
      ],
    },
    {
      label: "커리어",
      options: [{ label: "커리어 방향", value: "career-direction" }],
    },
    {
      label: "나와 일상",
      options: [
        { label: "나의 방향", value: "self-direction" },
        { label: "돈과 생활", value: "money-life" },
        { label: "공부와 프로젝트", value: "study-projects" },
      ],
    },
  ],
} as const satisfies TopicSelectContract;

async function expectTopicSelectLayout(
  topicSelect: Locator,
  contextLabel: string,
  contract: TopicSelectContract,
) {
  await expect(topicSelect, contextLabel).toBeVisible();
  await expect(
    topicSelect,
    `${contextLabel} description`,
  ).toHaveAccessibleDescription(contract.description);

  const geometry = await topicSelect.evaluate((element) => {
    const rect = element.getBoundingClientRect();

    return {
      height: rect.height,
      scrollWidth: element.scrollWidth,
      width: rect.width,
    };
  });
  expect(
    geometry.height,
    `${contextLabel} touch height`,
  ).toBeGreaterThanOrEqual(48);
  expect(
    geometry.scrollWidth,
    `${contextLabel} horizontal content overflow`,
  ).toBeLessThanOrEqual(geometry.width + 1);

  const groups = await topicSelect.locator("optgroup").evaluateAll((elements) =>
    elements.map((element) => ({
      label: element.getAttribute("label"),
      options: Array.from(element.querySelectorAll("option")).map((option) => ({
        label: option.textContent,
        value: option.value,
      })),
    })),
  );
  expect(groups, `${contextLabel} grouped options`).toEqual(contract.groups);
}

async function expectCardArtFrameBorders(cards: Locator) {
  const frameBorders = cards.locator("[data-card-art-frame-border]");

  await expect(frameBorders).toHaveCount(3);
  const borderStyles = await frameBorders.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);

      return {
        boxShadow: style.boxShadow,
        pointerEvents: style.pointerEvents,
        zIndex: style.zIndex,
      };
    }),
  );

  borderStyles.forEach(({ boxShadow, pointerEvents, zIndex }) => {
    expect(boxShadow).toContain(colors.divider);
    expect(boxShadow).toContain("inset");
    expect(pointerEvents).toBe("none");
    expect(zIndex).toBe("10");
  });
}

test.beforeEach(async ({ context }) => {
  await rejectOptionalServices(context);
});

test.describe.serial("canonical shell boundary", () => {
  const routes = [
    "/",
    "/daily",
    "/relationship-flow",
    "/relationship-tarot-questions",
    "/tarot-questions",
    "/about",
  ] as const;

  for (const width of [390, 1280] as const) {
    test(`stays consistent across public pages at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ height: 844, width });
      let expectedBoundary:
        | {
            footerLeft: number;
            footerRight: number;
            headerLeft: number;
            headerRight: number;
          }
        | undefined;

      for (const route of routes) {
        await page.goto(route);

        const boundary = await page.evaluate(() => {
          const header = document.querySelector('[data-testid="site-header"]');
          const footer = document.querySelector('[data-testid="site-footer"]');

          if (!header || !footer) {
            throw new Error("Shared shell landmarks are missing");
          }

          const headerRect = header.getBoundingClientRect();
          const footerRect = footer.getBoundingClientRect();

          return {
            footerLeft: footerRect.left,
            footerRight: footerRect.right,
            headerLeft: headerRect.left,
            headerRight: headerRect.right,
            viewportWidth: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
          };
        });

        expect(
          boundary.scrollWidth,
          `${route} at ${width}px`,
        ).toBeLessThanOrEqual(boundary.viewportWidth);
        expect(boundary.headerLeft, route).toBe(boundary.footerLeft);
        expect(boundary.headerRight, route).toBe(boundary.footerRight);

        const comparableBoundary = {
          footerLeft: boundary.footerLeft,
          footerRight: boundary.footerRight,
          headerLeft: boundary.headerLeft,
          headerRight: boundary.headerRight,
        };
        expectedBoundary ??= comparableBoundary;
        expect(comparableBoundary, `${route} at ${width}px`).toEqual(
          expectedBoundary,
        );
      }
    });
  }
});

test("skips keyboard focus to the localized main landmark", async ({
  page,
}) => {
  const localeCases = [
    { label: "Skip to main content", path: "/" },
    { label: "본문으로 건너뛰기", path: "/ko" },
  ] as const;

  for (const localeCase of localeCases) {
    await page.goto(localeCase.path);

    const skipLink = page.getByRole("link", { name: localeCase.label });
    const main = page.locator("main#site-main-content");

    await page.keyboard.press("Tab");
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();
    await assertFocusOutline(skipLink, page);
    await expect(skipLink).toHaveCSS("border-width", "2px");
    await expect(skipLink).toHaveCSS("box-shadow", "none");

    await page.keyboard.press("Enter");
    await expect
      .poll(() => new URL(page.url()).hash)
      .toBe("#site-main-content");
    await expect(main).toBeFocused();
  }
});

test("uses state-specific generator layouts and one filled result action", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1280 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);

  const generatorLayout = page.getByTestId("generator-layout");
  const generatorIntro = page.getByTestId("generator-intro");
  const generatorStateLayout = page.getByTestId("generator-state-layout");
  const setupPanel = page.getByTestId("reading-setup-panel");
  const setupWorkspace = page.getByTestId("reading-workspace");
  const dailyQuestionLink = page.getByTestId("daily-question-link");
  const setupActions = page.getByTestId("reading-setup-actions");
  const setupDrawButton = page.getByRole("button", {
    name: "Draw 3 cards",
  });
  const topicChoice = page.getByTestId("topic-choice");
  const topicSelect = page.getByTestId("topic-select");

  await expect(generatorLayout).toHaveAttribute("data-layout-mode", "setup");
  await expect(setupWorkspace).toBeVisible();
  const generatorIntroBox = await generatorIntro.boundingBox();
  const generatorStateLayoutBox = await generatorStateLayout.boundingBox();
  const setupPanelBox = await setupPanel.boundingBox();
  const setupWorkspaceBox = await setupWorkspace.boundingBox();
  const dailyQuestionLinkBox = await dailyQuestionLink.boundingBox();
  const setupActionsBox = await setupActions.boundingBox();
  const setupDrawButtonBox = await setupDrawButton.boundingBox();
  const topicChoiceBox = await topicChoice.boundingBox();
  const topicSelectBox = await topicSelect.boundingBox();
  expect(generatorIntroBox).not.toBeNull();
  expect(generatorStateLayoutBox).not.toBeNull();
  expect(setupPanelBox).not.toBeNull();
  expect(setupWorkspaceBox).not.toBeNull();
  expect(dailyQuestionLinkBox).not.toBeNull();
  expect(setupActionsBox).not.toBeNull();
  expect(setupDrawButtonBox).not.toBeNull();
  expect(topicChoiceBox).not.toBeNull();
  expect(topicSelectBox).not.toBeNull();
  expect(setupPanelBox?.y ?? 0).toBeCloseTo(generatorIntroBox?.y ?? 0, 0);
  expect(setupPanelBox?.x ?? 0).toBeGreaterThanOrEqual(
    (generatorIntroBox?.x ?? 0) + (generatorIntroBox?.width ?? 0),
  );
  expect(setupWorkspaceBox?.y ?? 0).toBeGreaterThanOrEqual(
    (generatorIntroBox?.y ?? 0) + (generatorIntroBox?.height ?? 0),
  );
  expect(setupWorkspaceBox?.x).toBe(generatorIntroBox?.x);
  expect((setupPanelBox?.x ?? 0) + (setupPanelBox?.width ?? 0)).toBeCloseTo(
    (generatorStateLayoutBox?.x ?? 0) + (generatorStateLayoutBox?.width ?? 0),
    0,
  );
  expect(dailyQuestionLinkBox?.y ?? 0).toBeGreaterThanOrEqual(
    (setupPanelBox?.y ?? 0) + (setupPanelBox?.height ?? 0),
  );
  expect(generatorStateLayoutBox?.width ?? 0).toBeGreaterThan(
    setupPanelBox?.width ?? Number.POSITIVE_INFINITY,
  );
  expect(topicChoiceBox).toMatchObject({
    x: setupActionsBox?.x,
    width: setupActionsBox?.width,
  });
  expect(
    Math.abs(
      (topicChoiceBox?.x ?? 0) +
        (topicChoiceBox?.width ?? 0) -
        ((topicSelectBox?.x ?? 0) + (topicSelectBox?.width ?? 0)),
    ),
  ).toBeLessThanOrEqual(2);
  expect(
    (await page.getByTestId("reading-setup-form").boundingBox())?.width ?? 0,
  ).toBeLessThan(640);
  const topicSelectRootBox = await topicSelect.evaluate((element) => {
    const box = element.closest(".ts-topic-select")?.getBoundingClientRect();
    return { x: box?.x, width: box?.width };
  });
  expect(topicSelectRootBox).toMatchObject({
    x: topicChoiceBox?.x,
    width: topicChoiceBox?.width,
  });
  expect(setupDrawButtonBox).toMatchObject({
    x: setupActionsBox?.x,
    width: setupActionsBox?.width,
  });
  await expect(topicSelect).toBeInViewport();
  await expect(setupPanel.locator(".ts-primary-action")).toHaveCount(1);
  const preferencesBox = await page
    .getByTestId("reading-preferences")
    .boundingBox();
  expect(
    (preferencesBox?.y ?? 0) + (preferencesBox?.height ?? 0),
  ).toBeLessThanOrEqual(setupActionsBox?.y ?? 0);
  await setupDrawButton.scrollIntoViewIfNeeded();
  await expect(setupDrawButton).toBeInViewport();

  await setupDrawButton.click();
  await expect(generatorLayout).toHaveAttribute("data-layout-mode", "result");
  const resultWorkspace = page.getByTestId("reading-workspace");
  const resultWorkspaceBox = await resultWorkspace.boundingBox();
  expect(resultWorkspaceBox).not.toBeNull();
  expect(resultWorkspaceBox?.width ?? 0).toBeGreaterThan(
    setupPanelBox?.width ?? Number.POSITIVE_INFINITY,
  );

  const promptCopy = page.getByRole("button", { name: "Copy prompt" });
  await expect(promptCopy).toHaveCSS("background-color", colors.action);
  const resultWorkspaceRect = await getDocumentRect(resultWorkspace);
  const cardOverview = page.getByTestId("card-overview");
  const promptReady = page.getByTestId("prompt-ready");

  await page
    .getByRole("button", { name: "Change question or settings" })
    .click();
  await expect(generatorLayout).toHaveAttribute(
    "data-layout-mode",
    "edit-next-draw",
  );
  const nextReadingEditor = page.getByRole("region", {
    name: "Change question or settings",
  });
  await expect(nextReadingEditor).toBeVisible();
  await expect(page.getByTestId("reading-setup-panel")).toBeVisible();
  await expect(cardOverview).toHaveCount(0);
  await expect(promptReady).toHaveCount(0);
  const nextPanelBox = await nextReadingEditor.boundingBox();
  expect(nextPanelBox).toMatchObject({
    x: setupPanelBox?.x,
    width: setupPanelBox?.width,
  });
  await expect(
    page.getByRole("heading", { name: "Change question or settings" }),
  ).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Change question or settings" }),
  ).toBeInViewport();
  const editorFilledPrimaryCount = await nextReadingEditor
    .locator("button")
    .evaluateAll(
      (buttons, actionColor) =>
        buttons.filter(
          (button) => getComputedStyle(button).backgroundColor === actionColor,
        ).length,
      colors.action,
    );
  expect(editorFilledPrimaryCount).toBe(1);
  const cancelEditButton = page.getByRole("button", {
    name: "Back to previous result",
  });
  const editDrawButton = page.getByRole("button", { name: "Draw 3 cards" });
  const cancelEditButtonBox = await cancelEditButton.boundingBox();
  const editDrawButtonBox = await editDrawButton.boundingBox();
  expect(cancelEditButtonBox).not.toBeNull();
  expect(editDrawButtonBox).not.toBeNull();
  expect(cancelEditButtonBox?.y).toBe(editDrawButtonBox?.y);
  expect(cancelEditButtonBox?.width).toBe(editDrawButtonBox?.width);

  for (const width of [390, 639, 640] as const) {
    await page.setViewportSize({ height: 844, width });
    const responsiveCancelEditButtonBox = await cancelEditButton.boundingBox();
    const responsiveEditDrawButtonBox = await editDrawButton.boundingBox();
    expect(
      responsiveCancelEditButtonBox,
      `${width}px cancel action`,
    ).not.toBeNull();
    expect(
      responsiveEditDrawButtonBox,
      `${width}px draw action`,
    ).not.toBeNull();

    if (width < 640) {
      expect(
        responsiveEditDrawButtonBox?.y ?? 0,
        `${width}px stacked edit actions`,
      ).toBeGreaterThanOrEqual(
        (responsiveCancelEditButtonBox?.y ?? 0) +
          (responsiveCancelEditButtonBox?.height ?? 0),
      );
    } else {
      expect(
        responsiveCancelEditButtonBox?.y,
        `${width}px paired edit actions`,
      ).toBe(responsiveEditDrawButtonBox?.y);
      expect(
        responsiveCancelEditButtonBox?.width,
        `${width}px equal edit actions`,
      ).toBe(responsiveEditDrawButtonBox?.width);
    }

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `${width}px edit action overflow`,
    ).toBe(true);
  }

  await page.setViewportSize({ height: 900, width: 1280 });
  await page.getByRole("button", { name: "Back to previous result" }).click();
  expect(await getDocumentRect(resultWorkspace)).toMatchObject({
    left: resultWorkspaceRect.left,
    right: resultWorkspaceRect.right,
    top: resultWorkspaceRect.top,
    width: resultWorkspaceRect.width,
  });

  await page.setViewportSize({ height: 900, width: 1280 });
  await page.goto("/ko");
  await page.getByRole("button", { name: "카드 3장 뽑기" }).click();
  const localizedResultWorkspace = page.getByTestId("reading-workspace");
  await expect(
    page.getByRole("button", { name: "프롬프트 복사하기" }),
  ).toHaveCSS("background-color", colors.surface);
  await page.mouse.move(0, 0);
  await expect(
    page.getByRole("button", { name: "AI에게 바로 질문하기" }),
  ).toHaveCSS("background-color", colors.action);
  const filledPrimaryCount = await localizedResultWorkspace
    .locator("button")
    .evaluateAll(
      (buttons, actionColor) =>
        buttons.filter(
          (button) => getComputedStyle(button).backgroundColor === actionColor,
        ).length,
      colors.action,
    );
  expect(filledPrimaryCount).toBe(1);
});

for (const ko of [true, false]) {
  for (const width of [
    320, 360, 390, 640, 751, 755, 767, 768, 1023, 1024, 1280,
  ]) {
    test(`keeps draw settings compact: ${ko ? "ko" : "en"} ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ height: 900, width });
      await page.goto(ko ? "/ko" : "/");
      await page.evaluate(() => document.fonts.ready);
      const form = page.getByTestId("reading-setup-form");
      const actionsBox = await page
        .getByTestId("reading-setup-actions")
        .boundingBox();
      const draw = page.getByRole("button", {
        name: ko ? "카드 3장 뽑기" : "Draw 3 cards",
        exact: true,
      });
      const drawBox = await draw.boundingBox();
      expect(drawBox, `${width}px full-width draw`).toMatchObject({
        x: actionsBox?.x,
        width: actionsBox?.width,
      });
      const panelBox = await page
        .getByTestId("reading-setup-panel")
        .boundingBox();
      const dailyBox = await page
        .getByTestId("daily-question-link")
        .boundingBox();
      if (width < 1024) {
        expect(panelBox).toMatchObject({
          x: dailyBox?.x,
          width: dailyBox?.width,
        });
      } else {
        const stateBox = await page
          .getByTestId("generator-state-layout")
          .boundingBox();
        expect((panelBox?.x ?? 0) + (panelBox?.width ?? 0)).toBeCloseTo(
          (stateBox?.x ?? 0) + (stateBox?.width ?? 0),
          0,
        );
        expect(panelBox?.width ?? 0).toBeLessThan(stateBox?.width ?? 0);
        await expect(page.getByTestId("topic-select")).toBeInViewport();
      }
      await expect(form.locator(":scope > details")).toHaveCount(1);
      await expect(form.getByRole("textbox")).toBeVisible();
      const preferences = page.getByTestId("reading-preferences");
      await expect(preferences).toHaveAccessibleName(
        ko ? "카드 수" : "Number of cards",
      );
      await expect(preferences.locator("xpath=ancestor::details")).toHaveCount(
        0,
      );
      await expect(form.getByRole("radio")).toHaveCount(2);
      const names = ko
        ? ["빠른 3장", "심화 6장"]
        : ["Quick 3-card", "Deep 6-card"];
      for (const name of names) {
        const radio = page.getByRole("radio", { name, exact: true });
        await expect(radio).toBeVisible();
        const target = page
          .locator(".ts-card-count__option")
          .filter({ has: radio });
        const box = await target.boundingBox();
        expect(box?.height, `${width}px choice height`).toBeGreaterThanOrEqual(
          48,
        );
        const centerOffset = await target.evaluate((el) => {
          const face = el.querySelector(".ts-card-count__face");
          if (!face) throw new Error("Segment face missing");
          const text = document.createRange();
          text.selectNodeContents(face);
          const box = el.getBoundingClientRect();
          const line = text.getBoundingClientRect();
          return {
            x: Math.abs(box.x + box.width / 2 - line.x - line.width / 2),
            y: Math.abs(box.y + box.height / 2 - line.y - line.height / 2),
          };
        });
        expect(
          centerOffset.x,
          `${width}px ${name} horizontal center`,
        ).toBeLessThanOrEqual(1);
        expect(
          centerOffset.y,
          `${width}px ${name} vertical center`,
        ).toBeLessThanOrEqual(1);
        expect(
          await target.evaluate(
            (el) =>
              el.scrollWidth <= Math.ceil(el.getBoundingClientRect().width),
          ),
          `${width}px ${name} option overflow`,
        ).toBe(true);
      }
      const quick = page.getByRole("radio", {
        name: ko ? "빠른 3장" : "Quick 3-card",
        exact: true,
      });
      const deep = page.getByRole("radio", {
        name: ko ? "심화 6장" : "Deep 6-card",
        exact: true,
      });
      await expect(quick).toBeChecked();
      const quickBox = await page
        .locator(".ts-card-count__option")
        .filter({ has: quick })
        .boundingBox();
      const deepBox = await page
        .locator(".ts-card-count__option")
        .filter({ has: deep })
        .boundingBox();
      expect(quickBox?.y).toBe(deepBox?.y);
      expect(quickBox?.width).toBe(deepBox?.width);
      expect(quickBox?.height).toBe(deepBox?.height);
      expect(deepBox?.x).toBeGreaterThan(quickBox?.x ?? 0);
      const deckBox = await page.getByTestId("draw-deck").boundingBox();
      expect((deepBox?.y ?? 0) + (deepBox?.height ?? 0)).toBeLessThanOrEqual(
        deckBox?.y ?? 0,
      );
      if (width <= 390) {
        await expect(preferences).toBeInViewport({ ratio: 1 });
      }
      const topic = page.getByTestId("topic-select");
      await expectTopicSelectLayout(
        topic,
        `${width}px ${ko ? "Korean" : "English"} setup`,
        ko ? koreanTopicSelectContract : englishTopicSelectContract,
      );
      const topicBox = await page.getByTestId("topic-choice").boundingBox();
      const selectRootBox = await topic.evaluate((el) => {
        const box = el.closest(".ts-topic-select")?.getBoundingClientRect();
        return { x: box?.x ?? 0, width: box?.width ?? 0 };
      });
      expect(topicBox).toMatchObject({
        x: actionsBox?.x,
        width: actionsBox?.width,
      });
      const formWidth = (await form.boundingBox())?.width ?? 0;
      if (formWidth < 640) {
        expect(selectRootBox).toMatchObject({
          x: topicBox?.x,
          width: topicBox?.width,
        });
      } else {
        expect(selectRootBox.width).toBeLessThanOrEqual(449);
        expect(selectRootBox.x).toBeGreaterThan(topicBox?.x ?? 0);
        expect(
          Math.abs(
            (topicBox?.x ?? 0) +
              (topicBox?.width ?? 0) -
              selectRootBox.x -
              selectRootBox.width,
          ),
        ).toBeLessThanOrEqual(2);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${width}px overflow`,
      ).toBe(true);
      if (width === 320) {
        // Measure the visible controls without opening any settings.
        expect(
          await draw.evaluate((el) => el.getBoundingClientRect().top + scrollY),
        ).toBeLessThanOrEqual(1400);
        // System-font wrapping varies between macOS and Linux.
        expect((await form.boundingBox())?.height).toBeLessThanOrEqual(
          ko ? 950 : 1050,
        );
      }
      const before = await topic.boundingBox();
      await topic.selectOption("career-direction");
      expect(await topic.boundingBox()).toEqual(before);
      expect(new URL(page.url()).searchParams.get("topic")).toBe(
        "career-direction",
      );

      await expect(preferences.locator(".ts-card-count__track")).toHaveCount(1);

      const picker = page.getByTestId("public-question-picker");
      await picker.locator(":scope > summary").click();
      const options = page.getByTestId("public-question-option");
      const firstOption = await options.nth(0).boundingBox();
      const secondOption = await options.nth(1).boundingBox();
      if (formWidth < 640) {
        expect(secondOption?.y ?? 0).toBeGreaterThanOrEqual(
          (firstOption?.y ?? 0) + (firstOption?.height ?? 0),
        );
      } else {
        expect(secondOption?.y).toBe(firstOption?.y);
      }
      for (const option of await options.all()) {
        expect(
          await option.evaluate(
            (element) =>
              element.scrollWidth <=
              Math.ceil(element.getBoundingClientRect().width),
          ),
        ).toBe(true);
      }
      await picker.locator(":scope > summary").click();
      await draw.scrollIntoViewIfNeeded();
      await expect(draw).toBeInViewport();
    });
  }
}

test("completes an expanded-question setup by keyboard in short windows", async ({
  page,
}) => {
  for (const ko of [true, false]) {
    for (const width of [390, 1280]) {
      await page.setViewportSize({ height: 600, width });
      await page.goto(ko ? "/ko" : "/");
      const form = page.getByTestId("reading-setup-form");
      const topic = page.getByTestId("topic-select");
      const picker = page.getByTestId("public-question-picker");
      const summary = picker.locator(":scope > summary");
      await tabTo(page, topic);
      const quick = form.getByRole("radio", {
        name: ko ? /빠른 3장/ : /Quick 3-card/,
      });
      const deep = form.getByRole("radio", {
        name: ko ? /심화 6장/ : /Deep 6-card/,
      });
      await tabTo(page, quick);
      await page.keyboard.press("ArrowRight");
      await expect(deep).toBeChecked();
      await expect(deep).toBeFocused();
      await tabTo(page, summary);
      await page.keyboard.press("Enter");
      await expect(picker).toHaveAttribute("open", "");
      await tabTo(page, page.getByTestId("public-question-option").first());
      await page.keyboard.press("Enter");
      await expect(picker).not.toHaveAttribute("open", "");
      await expect(summary).toBeFocused();
      await expect(deep).toBeChecked();
      await expect(form.getByRole("radio")).toHaveCount(2);
      const draw = page.getByRole("button", {
        name: ko ? "카드 6장 뽑기" : "Draw 6 cards",
        exact: true,
      });
      for (
        let step = 0;
        step < 6 &&
        !(await draw.evaluate((element) => element === document.activeElement));
        step++
      ) {
        await page.keyboard.press("Shift+Tab");
      }
      await expect(draw).toBeFocused();
      await expect(draw).toBeInViewport();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("prompt-ready")).toBeVisible();
      await expect(page.getByTestId("card-overview").locator("li")).toHaveCount(
        6,
      );
      await expect(page.getByTestId("reading-setup-form")).toHaveCount(0);
    }
  }
});

test("keeps the grouped topic select compact in the next-reading editor", async ({
  page,
}) => {
  const localeCases = [
    {
      editAction: "Change question or settings",
      label: "English",
      path: "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
      widths: [390, 640, 764, 1024, 1280],
    },
    {
      editAction: "질문·설정 바꾸기",
      label: "Korean",
      path: "/ko?topic=love&cards=the-fool,the-magician,the-high-priestess",
      widths: [390, 764, 1280],
    },
  ] as const;

  for (const localeCase of localeCases) {
    for (const width of localeCase.widths) {
      await page.setViewportSize({ height: 900, width });
      await page.goto(localeCase.path);
      await page.getByRole("button", { name: localeCase.editAction }).click();

      const topicSelect = page.getByTestId("topic-select");
      await expectTopicSelectLayout(
        topicSelect,
        `${width}px ${localeCase.label} next-reading editor`,
        localeCase.label === "English"
          ? englishTopicSelectContract
          : koreanTopicSelectContract,
      );
      await expect(topicSelect).toHaveValue("love");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        `${width}px ${localeCase.label} next-reading editor overflow`,
      ).toBe(true);
    }
  }
});

test("keeps the complete question catalog in stable fragment disclosures", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/ko/relationship-tarot-questions#perception");

  const categories = page.getByTestId("question-category");
  const perceptionCategory = page.locator("#perception");

  await expect(categories).toHaveCount(7);
  await expect(
    page.locator('[data-testid="question-category"][open]'),
  ).toHaveCount(1);
  await expect(page.locator('a[href*="question="]')).toHaveCount(30);
  await expect(page).toHaveURL(/#perception$/);
  await expect
    .poll(async () => {
      const box = await perceptionCategory.boundingBox();
      return Boolean(box && box.y >= 0 && box.y < 844);
    })
    .toBe(true);

  await perceptionCategory.locator("summary").click();
  await expect(perceptionCategory).toHaveAttribute("open", "");
  await expect(
    page.getByRole("link", { name: "서로의 인상 읽기" }),
  ).toBeVisible();
});

test("locks the semantic token values and primary visual roles", async ({
  page,
}) => {
  await page.goto("/");

  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);

    return {
      action: style.getPropertyValue("--ts-color-action").trim(),
      blush: style.getPropertyValue("--ts-color-blush").trim(),
      border: style.getPropertyValue("--ts-color-border").trim(),
      canvas: style.getPropertyValue("--ts-color-canvas").trim(),
      ink: style.getPropertyValue("--ts-color-ink").trim(),
      panelRadius: style.getPropertyValue("--ts-radius-panel").trim(),
      surface: style.getPropertyValue("--ts-color-surface").trim(),
    };
  });

  expect(tokens).toEqual({
    action: "#704158",
    blush: "#e9d2dd",
    border: "#8b737f",
    canvas: "#fbf7f2",
    ink: "#3a2633",
    panelRadius: ".875rem",
    surface: "#fffdfc",
  });

  await expect(page.getByRole("main")).toHaveCSS(
    "background-color",
    colors.canvas,
  );
  await expect(page.getByRole("button", { name: "Draw 3 cards" })).toHaveCSS(
    "background-color",
    colors.action,
  );
  await expect(
    page.getByRole("combobox", { name: "Broad reading topic" }),
  ).toHaveValue("love");
  await page.getByRole("button", { name: "Draw 3 cards" }).click();
  await expect(page.getByTestId("reading-workspace")).toHaveCSS(
    "background-color",
    colors.surface,
  );
  await expect(page.getByTestId("reading-workspace")).toHaveCSS(
    "border-radius",
    "14px",
  );
});

test("preserves app-owned textarea geometry after package styles", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/");
  await expect(page.getByTestId("situation-context")).toBeVisible();
  const setupContext = page.getByLabel(
    "Your situation or question (Optional)",
    {
      exact: true,
    },
  );
  await expect(setupContext).toBeVisible();
  const contextDisclosureText = await page
    .getByTestId("situation-context")
    .innerText();
  expect(
    contextDisclosureText.match(/Your situation or question/g),
  ).toHaveLength(1);
  await expect(
    page.getByText("Your situation or question (Optional)", { exact: true }),
  ).toBeVisible();
  await expect(setupContext).toHaveCSS("min-height", "72px");
  await expect(setupContext).toHaveCSS("padding", "12px");
  await expect(setupContext).toHaveCSS("font-size", "16px");
  await expect(setupContext).toHaveCSS("line-height", "28px");
  await expectVisibleSituationFocus(page, setupContext);

  await page.setViewportSize({ height: 900, width: 640 });
  await expect(setupContext).toHaveCSS("min-height", "72px");

  await page.goto(
    "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
  );
  await page
    .getByTestId("current-prompt-customization")
    .locator("summary")
    .click();

  const currentContext = page.getByLabel(
    "Your situation or question (Optional)",
  );
  await expect(currentContext).toBeVisible();
  await expect(currentContext).toHaveCSS("min-height", "72px");
  await expect(currentContext).toHaveCSS("padding", "12px");

  await page
    .getByTestId("prompt-content-disclosure")
    .locator("summary")
    .click();

  const generatedPrompt = page.getByLabel("Generated prompt");
  await expect(generatedPrompt).toBeVisible();
  await expect(generatedPrompt).toHaveCSS("min-height", "224px");
  await expect(generatedPrompt).toHaveCSS("padding", "16px");
});

test("keeps native segmented selection and keyboard focus in forced colors", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const quick = page.getByRole("radio", { name: /Quick 3-card/ });
  const deep = page.getByRole("radio", { name: /Deep 6-card/ });
  const quickFace = page
    .locator(".ts-card-count__option")
    .filter({ has: quick })
    .locator(".ts-card-count__face");
  const deepFace = page
    .locator(".ts-card-count__option")
    .filter({ has: deep })
    .locator(".ts-card-count__face");
  const system = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.forcedColorAdjust = "none";
    document.body.append(probe);
    const read = (value: string) => {
      probe.style.color = value;
      return getComputedStyle(probe).color;
    };
    const result = {
      highlight: read("Highlight"),
      highlightText: read("HighlightText"),
    };
    probe.remove();
    return result;
  });
  await expect(quick).toBeChecked();
  await expect(quickFace).toHaveCSS("background-color", system.highlight);
  await expect(quickFace).toHaveCSS("color", system.highlightText);
  await expect(quickFace).toHaveCSS("border-top-color", system.highlight);
  await expect(deepFace).not.toHaveCSS("background-color", system.highlight);
  await tabTo(page, quick);
  await expect(quickFace).toHaveCSS("outline-style", "solid");
  await expect(quickFace).toHaveCSS("outline-width", "2px");
  await expect(quickFace).toHaveCSS("outline-color", system.highlight);
  await page.keyboard.press("ArrowRight");
  await expect(deep).toBeFocused();
  await expect(deep).toBeChecked();
  await expect(quick).not.toBeChecked();
  await expect(deepFace).toHaveCSS("background-color", system.highlight);
  await expect(deepFace).toHaveCSS("color", system.highlightText);
  await expect(quickFace).not.toHaveCSS("background-color", system.highlight);
  await expect(deepFace).toHaveCSS("outline-width", "2px");
});

test("keeps situation-textarea keyboard focus visible in forced colors", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  expect(
    await page.evaluate(() => matchMedia("(forced-colors: active)").matches),
  ).toBe(true);
  await page.goto("/");
  await page.getByRole("button", { name: "Draw 3 cards" }).click();
  await page
    .getByTestId("current-prompt-customization")
    .locator("summary")
    .click();

  const context = page.getByLabel("Your situation or question (Optional)", {
    exact: true,
  });
  await expectVisibleSituationFocus(page, context);
});

test("keeps one native segmented track, visible selection and full-target activation", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/");

  const count = page.getByTestId("reading-preferences");
  const track = count.locator(".ts-card-count__track");
  const quick = count.getByRole("radio", { name: /Quick 3-card/ });
  const deep = count.getByRole("radio", { name: /Deep 6-card/ });
  const quickOption = page
    .locator(".ts-card-count__option")
    .filter({ has: page.getByRole("radio", { name: /Quick 3-card/ }) });
  const deepOption = page
    .locator(".ts-card-count__option")
    .filter({ has: page.getByRole("radio", { name: /Deep 6-card/ }) });
  const quickFace = quickOption.locator(".ts-card-count__face");
  const deepFace = deepOption.locator(".ts-card-count__face");
  await expect(quick).toBeChecked();
  await expect(quick).toBeEnabled();
  await expect(quickOption).toBeVisible();
  await expect(deepOption).toBeVisible();
  await expect(track).toHaveCSS("border-top-color", "rgb(139, 115, 127)");
  await expect(track).toHaveCSS("background-color", "rgb(251, 247, 242)");
  await expect(quickFace).toHaveCSS("background-color", "rgb(233, 210, 221)");
  await expect(quickFace).toHaveCSS("border-top-color", "rgb(112, 65, 88)");
  await expect(quickFace).toHaveCSS("font-weight", "600");
  await expect(deepFace).toHaveCSS("font-weight", "500");
  await expect(quick).toHaveCSS("opacity", "0");
  await expect(deep).toHaveCSS("opacity", "0");
  const deepSize = await deepOption.evaluate((element) => ({
    height: element.clientHeight,
    width: element.clientWidth,
  }));
  expect(deepSize.height).toBeGreaterThanOrEqual(48);
  await deepOption.click({
    position: { x: deepSize.width - 4, y: deepSize.height / 2 },
  });
  await expect(deep).toBeChecked();
  await expect(quick).not.toBeChecked();
  await page.mouse.move(0, 0);
  await expect(deepFace).toHaveCSS("background-color", "rgb(233, 210, 221)");
  await expect(deepFace).toHaveCSS("border-top-color", "rgb(112, 65, 88)");
  await expect(deepFace).toHaveCSS("font-weight", "600");
  await expect(quickFace).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(quickFace).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  await expect(quickFace).toHaveCSS("font-weight", "500");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(deep).toBeFocused();
  await expect(deepFace).toHaveCSS("outline-style", "solid");
  await expect(deepFace).toHaveCSS("outline-width", "2px");
  await expect(deepFace).toHaveCSS("outline-color", "rgb(112, 65, 88)");
  await page.keyboard.press("ArrowLeft");
  await expect(quick).toBeFocused();
  await expect(quick).toBeChecked();
  await expect(deep).not.toBeChecked();
  await expect(quickFace).toHaveCSS("outline-width", "2px");
  await expect(
    page.getByRole("button", { name: "Draw 3 cards", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("reading-result-observer")).toHaveCount(0);
});

test("keeps active, hover, pressed, and keyboard-focus states explicit", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto("/");

  const englishLocale = page.getByRole("link", {
    exact: true,
    name: "English",
  });
  const topicSelect = page.getByRole("combobox", {
    name: "Broad reading topic",
  });
  const drawButton = page.getByRole("button", { name: "Draw 3 cards" });

  const localeStyle = await englishLocale.evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      boxShadow: style.boxShadow,
      fontWeight: style.fontWeight,
    };
  });
  expect(localeStyle.boxShadow).toContain(colors.action);
  expect(localeStyle.boxShadow).toContain("inset");
  expect(Number(localeStyle.fontWeight)).toBeGreaterThanOrEqual(700);
  await expect(englishLocale).toHaveAttribute("aria-current", "page");

  await englishLocale.hover();
  await expect
    .poll(() => computedStyle(englishLocale, "backgroundColor"))
    .toBe(colors.blushStrong);

  await page.mouse.down();
  try {
    await page.waitForTimeout(240);
    expect(await computedStyle(englishLocale, "color")).toBe(
      colors.actionPressed,
    );
    expect(await computedStyle(englishLocale, "boxShadow")).toContain(
      colors.actionPressed,
    );
  } finally {
    await page.mouse.up();
  }

  await page.goto("/");
  await tabTo(page, englishLocale);
  await assertFocusOutline(englishLocale, page);
  await tabTo(page, topicSelect);
  await expect(topicSelect).toBeFocused();
  const topicFocusOffset = await topicSelect.evaluate((element) => {
    const root = element.closest(".ts-topic-select");

    if (!root) throw new Error("Topic select application root is missing");

    return getComputedStyle(root)
      .getPropertyValue("--mt-focus-ring-offset")
      .trim();
  });
  expect(topicFocusOffset).toContain("calc(");
  expect(topicFocusOffset).not.toBe("2px");
  await expect(topicSelect).toHaveValue("love");
  await topicSelect.press("c");
  await expect(topicSelect).toHaveValue("career-direction");
  expect(new URL(page.url()).searchParams.get("topic")).toBe(
    "career-direction",
  );
  await topicSelect.selectOption("love");
  await expect(topicSelect).toHaveValue("love");
  await tabTo(page, drawButton);
  await assertFocusOutline(drawButton, page);

  await drawButton.click();
  const copyPromptButton = page.getByRole("button", {
    name: "Copy prompt",
  });
  await tabTo(page, copyPromptButton);
  await assertFocusOutline(copyPromptButton, page);
});

test("removes decorative motion when reduced motion is requested", async ({
  page,
}) => {
  await serveCardArtFixture(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await page.getByRole("button", { name: "Draw 3 cards" }).click();

  const card = page.getByTestId("reading-card-0");
  const art = card.locator("[data-art-id]");
  const plane = card.locator("[data-card-plane]");
  await expect(art).toHaveAttribute("data-art-ready", "true", {
    timeout: 10_000,
  });
  const cardAnimation = await getAnimationTiming(card);
  const planeAnimation = await getAnimationTiming(plane);

  expect(maximumCssSeconds(cardAnimation.duration)).toBeLessThanOrEqual(0.001);
  expect(maximumCssSeconds(planeAnimation.duration)).toBeLessThanOrEqual(0.001);
  expect(maximumCssSeconds(cardAnimation.delay)).toBe(0);
  expect(maximumCssSeconds(planeAnimation.delay)).toBe(0);
  await expect(card.locator("[data-card-visual-state]")).toHaveAttribute(
    "data-card-visual-state",
    "front",
  );
});

test("stages only a user-initiated card reveal with locked timing", async ({
  page,
}) => {
  await serveCardArtFixture(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Draw 3 cards" }).click();

  const firstCard = page.getByTestId("reading-card-0");
  const secondCard = page.getByTestId("reading-card-1");
  const firstArt = firstCard.locator("[data-art-id]");
  const secondArt = secondCard.locator("[data-art-id]");
  const firstPlane = firstCard.locator("[data-card-plane]");
  const secondPlane = secondCard.locator("[data-card-plane]");

  await expect(firstCard).toHaveAttribute("data-reveal-sequence", "1");
  await expect(firstCard).toHaveCSS("animation-duration", "0.52s");
  await expect(firstCard).toHaveCSS("animation-delay", "0s");
  await expect(secondCard).toHaveCSS("animation-delay", "0.08s");
  await expect(firstCard).toHaveCSS("--ts-card-tilt", "-1.15deg");
  await expect(secondCard).toHaveCSS("--ts-card-tilt", "1.15deg");
  await expect(firstArt).toHaveAttribute("data-art-ready", "true", {
    timeout: 10_000,
  });
  await expect(secondArt).toHaveAttribute("data-art-ready", "true", {
    timeout: 10_000,
  });
  await expect(firstPlane).toHaveClass(/ts-card-plane-flip/);
  await firstPlane.evaluate((element) => {
    element.getAnimations().forEach((animation) => animation.pause());
  });
  await secondPlane.evaluate((element) => {
    element.getAnimations().forEach((animation) => animation.pause());
  });
  await expect(firstPlane).toHaveCSS("animation-duration", "0.48s");
  await expect(firstPlane).toHaveCSS("animation-delay", "0.12s");
  await expect(secondPlane).toHaveCSS("animation-delay", "0.2s");
  await expect(firstPlane).toHaveCSS("animation-name", "ts-card-plane-flip");
  await expect(firstCard.locator('[data-card-face="back"]')).toHaveCSS(
    "backface-visibility",
    "hidden",
  );
  await expect(firstCard.locator('[data-card-face="front"]')).toHaveCSS(
    "backface-visibility",
    "hidden",
  );
  const flipKeyframes = await firstPlane.evaluate((element) => {
    const [animation] = element.getAnimations();
    const effect = animation?.effect as KeyframeEffect | null;

    return effect?.getKeyframes().map(({ transform }) => transform) ?? [];
  });
  expect(flipKeyframes).toEqual(["rotateY(0deg)", "rotateY(180deg)"]);

  await page
    .getByRole("button", { name: "Change question or settings" })
    .click();
  await page.getByRole("button", { name: "Draw 3 cards" }).click();
  await expect(page.getByTestId("reading-card-0")).toHaveAttribute(
    "data-reveal-sequence",
    "2",
  );

  await page.goto(
    "/?topic=relationship-flow&style=relational&cards=the-fool,the-lovers,the-star",
  );
  await expect(page.getByTestId("reading-card-0")).not.toHaveClass(
    /ts-card-arrive/,
  );
  await expect(page.getByTestId("reading-card-0")).not.toHaveAttribute(
    "data-reveal-sequence",
  );
  const restoredArt = page
    .getByTestId("reading-card-0")
    .locator("[data-art-id]");
  await expect(restoredArt).toHaveAttribute("data-art-ready", "true");
  const restoredPlane = page
    .getByTestId("reading-card-0")
    .locator("[data-card-plane]");
  await expect(restoredPlane).toHaveCSS("animation-name", "none");
  await expect(restoredPlane).toHaveCSS(
    "transform",
    "matrix3d(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1)",
  );
});

test("keeps the card back visible until delayed card art can reveal", async ({
  page,
}) => {
  await serveCardArtFixture(page, 1_200);
  await page.goto("/");
  await page.getByRole("button", { name: "Draw 3 cards" }).click();

  const firstCard = page.getByTestId("reading-card-0");
  const image = firstCard.locator("[data-art-id]");
  const plane = firstCard.locator("[data-card-plane]");

  await firstCard.evaluate(async (element) => {
    const arrivalAnimations = element.getAnimations().filter((animation) => {
      const effect = animation.effect as KeyframeEffect | null;

      return (
        animation instanceof CSSAnimation &&
        animation.animationName === "ts-card-arrive" &&
        effect?.target === element
      );
    });
    const [arrivalAnimation] = arrivalAnimations;

    if (!arrivalAnimation || arrivalAnimations.length !== 1) {
      throw new Error(
        `Expected exactly one card arrival animation, found ${arrivalAnimations.length}`,
      );
    }

    await arrivalAnimation.finished;
  });
  await expect(firstCard.locator("[data-card-back]")).toBeVisible();
  await expect(firstCard.locator("[data-card-visual-state]")).toHaveAttribute(
    "data-card-visual-state",
    "pending",
  );
  await expect(image).toHaveAttribute("data-art-ready", "false");
  await expect(image).toHaveCSS("opacity", "0");
  await expect(plane).toHaveCSS("animation-name", "none");

  await expect(image).toHaveAttribute("data-art-ready", "true", {
    timeout: 10_000,
  });
  await expect(plane).toHaveClass(/ts-card-plane-flip/);
  await expect(plane).toHaveCSS("animation-name", "ts-card-plane-flip");
  await expectCardArtFrameBorders(
    page.locator('[data-testid^="reading-card-"]'),
  );
});

test("keeps Korean result title words intact without changing English", async ({
  page,
}) => {
  const cards = "the-fool,the-magician,the-high-priestess";
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ height: 900, width });
    await page.goto(`/ko?cards=${cards}`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts.ready);
    for (const [id, text] of [
      ["prompt-ready-heading", "내 카드 해석 보기"],
    ] as const) {
      const heading = page.locator(`#${id}`);
      await expect(heading).toBeVisible();
      await expect(heading).toHaveText(text);
      await expect(heading).toHaveCSS("word-break", "keep-all");
      const words = await heading.evaluate((element) => {
        const node = element.firstChild;
        if (!(node instanceof Text)) throw new Error("Missing heading text");
        return Array.from(node.data.matchAll(/[가-힣]+/g), (match) => ({
          word: match[0],
          tops: Array.from(match[0], (_, index) => {
            const range = document.createRange();
            range.setStart(node, match.index + index);
            range.setEnd(node, match.index + index + 1);
            const rect = range.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0)
              throw new Error("Unmeasurable title character");
            return rect.top;
          }),
        }));
      });
      expect(words.length, `${width}px ${id} measured words`).toBeGreaterThan(
        0,
      );
      for (const { word, tops } of words) {
        expect(tops.length).toBeGreaterThan(0);
        expect(tops, `${width}px ${id} ${word} stays on one line`).toEqual(
          Array(tops.length).fill(tops[0]),
        );
      }
      const box = await heading.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }

  for (const width of [390, 1280]) {
    await page.setViewportSize({ height: 900, width });
    await page.goto(`/?cards=${cards}`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => document.fonts.ready);
    const heading = page.locator("#prompt-ready-heading");
    await expect(heading).toHaveText("Your prompt for an AI tool is ready.");
    await expect(heading).toHaveCSS("word-break", "normal");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

for (const width of [320, 360, 390] as const) {
  test(`keeps the complete Korean reading flow inside ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ height: 844, width });
    await page.goto("/ko");
    await expect(page.getByTestId("reading-workspace")).toBeHidden();
    await page.getByRole("button", { name: "카드 3장 뽑기" }).click();
    await expect(page.getByTestId("card-overview")).toBeVisible();
    await expect(page.locator('[data-testid^="reading-card-"]')).toHaveCount(3);
    await expect(
      page.getByRole("button", { name: "프롬프트 복사하기" }),
    ).toBeVisible();

    const interactiveTargets = page.locator(
      "main a:visible, main button:visible, main textarea:visible",
    );
    const count = await interactiveTargets.count();

    for (let index = 0; index < count; index += 1) {
      const box = await interactiveTargets.nth(index).boundingBox();
      expect(box, `interactive target ${index}`).not.toBeNull();
      expect(
        box?.height ?? 0,
        `interactive target ${index}`,
      ).toBeGreaterThanOrEqual(44);
      expect(
        box?.width ?? 0,
        `interactive target ${index}`,
      ).toBeGreaterThanOrEqual(44);
    }
  });
}

test("keeps restored and shared card spreads readable across breakpoints", async ({
  page,
}) => {
  const cases = [
    {
      cardCount: 3,
      path: "/?topic=relationship-flow&style=relational&cards=the-fool,the-lovers,the-star",
      width: 639,
    },
    {
      cardCount: 6,
      path: "/ko?topic=love&spread=deep&cards=the-fool,the-magician,the-high-priestess,the-empress,the-emperor,the-lovers",
      width: 640,
    },
    {
      cardCount: 3,
      path: "/share?topic=relationship-flow&style=relational&cards=the-fool,the-lovers,the-star",
      shared: true,
      width: 1024,
    },
  ] as const;

  for (const currentCase of cases) {
    await page.setViewportSize({ height: 844, width: currentCase.width });
    await page.goto(currentCase.path);
    await expectCardSpreadLayout(page, currentCase.cardCount);

    if ("shared" in currentCase) {
      const resultContent = page.getByTestId("shared-reading-result-content");
      await expect(resultContent).toBeVisible();
      const resultTop = await resultContent.evaluate(
        (element) => element.getBoundingClientRect().top,
      );
      const cardBottoms = await page
        .locator('[data-testid^="reading-card-"]')
        .evaluateAll((elements) =>
          elements.map((element) => element.getBoundingClientRect().bottom),
        );
      expect(resultTop).toBeGreaterThanOrEqual(Math.max(...cardBottoms) - 1);
    }
  }
});

test("reflows generated and shared results at the 320px viewport produced by 200 percent zoom", async ({
  page,
}) => {
  const paths = [
    "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
    "/ko?topic=love&spread=deep&cards=the-fool,the-magician,the-high-priestess,the-empress,the-emperor,the-lovers",
    "/share?topic=relationship-flow&cards=the-fool,the-lovers,the-star",
  ];

  await page.setViewportSize({ height: 844, width: 320 });

  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByTestId("card-overview")).toBeVisible();

    const geometry = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      itemBounds: Array.from(
        document.querySelectorAll('[data-testid^="reading-card-"]'),
      ).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }));

    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
    for (const bounds of geometry.itemBounds) {
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(geometry.viewportWidth + 1);
    }
  }
});

test("keeps compact Korean share actions inside a 320px viewport", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 320 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto(
    "/ko?topic=love&cards=the-fool,the-magician,the-high-priestess",
  );
  const shareImageReady = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/share-image",
  );
  await page.getByTestId("share-options-disclosure").locator("summary").click();
  expect((await shareImageReady).ok()).toBe(true);
  await expect(
    page.getByRole("button", { name: "Instagram용 이미지 저장" }),
  ).toBeEnabled();
  const actionCount = await page
    .getByTestId("share-actions")
    .getByRole("button")
    .count();
  expect(actionCount).toBeGreaterThanOrEqual(2);
  expect(actionCount).toBeLessThanOrEqual(3);

  const actionGeometry = await page
    .getByTestId("share-actions")
    .evaluate((element) => ({
      container: element.getBoundingClientRect().toJSON(),
      items: Array.from(element.children).map((child) =>
        child.getBoundingClientRect().toJSON(),
      ),
    }));

  for (const item of actionGeometry.items) {
    expect(item.left).toBeGreaterThanOrEqual(actionGeometry.container.left);
    expect(item.right).toBeLessThanOrEqual(actionGeometry.container.right + 1);
    expect(item.height).toBeGreaterThanOrEqual(48);
  }

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("keeps the quick reading result start in view after a pointer draw", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Draw 3 cards" }).click();

  const result = page.getByTestId("reading-result-observer");
  await expect(result).toBeVisible();
  await expect
    .poll(async () =>
      result.evaluate((element) => {
        const rect = element.getBoundingClientRect();

        return rect.top >= 0 && rect.top < innerHeight;
      }),
    )
    .toBe(true);
});

test("keeps failed-art retry UI inside the enlarged frame", async ({
  page,
}) => {
  await page.setViewportSize({ height: 844, width: 320 });
  await page.route("**/_next/image**", async (route) => {
    const optimizedUrl = new URL(route.request().url()).searchParams.get("url");

    if (optimizedUrl === "/cards/the-fool.jpg") {
      await route.fulfill({
        body: "failed card art",
        contentType: "text/plain",
        status: 500,
      });
      return;
    }

    await route.fulfill({
      contentType: "image/jpeg",
      path: "public/cards/the-fool.jpg",
      status: 200,
    });
  });
  await page.goto(
    "/?topic=love&cards=the-fool,the-magician,the-high-priestess",
  );

  const firstCard = page.getByTestId("reading-card-0");
  const retryButton = firstCard.getByRole("button", { name: "Try again" });
  await expect(retryButton).toBeVisible({ timeout: 10_000 });
  await expect(firstCard.locator("[data-card-back]")).toBeVisible();
  await expectCardSpreadLayout(page, 3);

  const geometry = await firstCard.evaluate((card) => {
    const frame = card.querySelector("[data-card-art-frame]");
    const retry = card.querySelector("[data-card-art-retry]");

    if (!frame || !retry) {
      throw new Error("Card frame or retry control is missing");
    }

    const frameRect = frame.getBoundingClientRect();
    const retryRect = retry.getBoundingClientRect();

    return {
      frame: {
        bottom: frameRect.bottom,
        height: frameRect.height,
        left: frameRect.left,
        right: frameRect.right,
        top: frameRect.top,
        width: frameRect.width,
      },
      retry: {
        bottom: retryRect.bottom,
        height: retryRect.height,
        left: retryRect.left,
        right: retryRect.right,
        top: retryRect.top,
        width: retryRect.width,
      },
    };
  });

  expectContained(geometry.frame, geometry.retry, "card art retry control");
  expect(geometry.retry.height).toBeGreaterThanOrEqual(24);
});

for (const width of [320, 390] as const) {
  test(`reserves the hydrated Daily panel height at ${width}px`, async ({
    baseURL,
    browser,
  }) => {
    if (!baseURL) {
      throw new Error("Playwright baseURL is required");
    }
    const contextOptions = {
      baseURL,
      viewport: { height: 844, width },
    };
    const staticContext = await browser.newContext({
      ...contextOptions,
      javaScriptEnabled: false,
    });
    const hydratedContext = await browser.newContext(contextOptions);

    try {
      const staticPage = await staticContext.newPage();
      await staticPage.goto("/ko/daily");
      await expect(staticPage.getByTestId("daily-placeholder")).toBeVisible();
      const placeholderGeometry = await staticPage
        .getByTestId("daily-placeholder")
        .evaluate((element) => {
          const panel = element.parentElement;
          if (!panel) {
            throw new Error("Daily placeholder panel is missing");
          }
          const childBox = element.getBoundingClientRect();
          const panelBox = panel.getBoundingClientRect();
          return {
            bottomInset: panelBox.bottom - childBox.bottom,
            childHeight: childBox.height,
            panelHeight: panelBox.height,
            topInset: childBox.top - panelBox.top,
          };
        });

      const hydratedPage = await hydratedContext.newPage();
      await hydratedPage.goto("/ko/daily");
      await expect(hydratedPage.getByTestId("daily-card")).toBeVisible();
      const hydratedGeometry = await hydratedPage
        .getByTestId("daily-card")
        .evaluate((element) => {
          const panel = element.parentElement;
          if (!panel) {
            throw new Error("Hydrated Daily panel is missing");
          }
          const childBox = element.getBoundingClientRect();
          const panelBox = panel.getBoundingClientRect();
          return {
            bottomInset: panelBox.bottom - childBox.bottom,
            childHeight: childBox.height,
            panelHeight: panelBox.height,
            topInset: childBox.top - panelBox.top,
          };
        });

      for (const dimension of [
        "panelHeight",
        "childHeight",
        "topInset",
        "bottomInset",
      ] as const) {
        expect(
          Math.abs(
            placeholderGeometry[dimension] - hydratedGeometry[dimension],
          ),
          `${width}px Daily ${dimension} shift`,
        ).toBeLessThanOrEqual(1);
      }
    } finally {
      await staticContext.close();
      await hydratedContext.close();
    }
  });
}

test.describe.serial("restored illustrated card art", () => {
  const cardBatches = [
    [
      ["the-fool", "The Fool"],
      ["the-magician", "The Magician"],
      ["the-high-priestess", "The High Priestess"],
      ["the-empress", "The Empress"],
      ["the-emperor", "The Emperor"],
      ["the-lovers", "The Lovers"],
    ],
    [
      ["the-chariot", "The Chariot"],
      ["strength", "Strength"],
      ["the-hermit", "The Hermit"],
      ["wheel-of-fortune", "Wheel of Fortune"],
      ["temperance", "Temperance"],
      ["the-star", "The Star"],
    ],
  ] as const;

  for (const [batchIndex, batch] of cardBatches.entries()) {
    test(`maps batch ${batchIndex + 1} to approved art`, async ({ page }) => {
      test.setTimeout(60_000);

      await page.goto(
        `/?topic=love&spread=deep&cards=${batch
          .map(([cardId]) => cardId)
          .join(",")}`,
      );

      for (const [cardId, cardName] of batch) {
        const card = page.locator(`[data-card-id="${cardId}"]`);
        const art = card.locator(`[data-art-id="${cardId}"]`);

        await card.scrollIntoViewIfNeeded();
        await expect(card.getByText(cardName, { exact: true })).toBeVisible();
        try {
          await expect(art).toHaveAttribute("data-art-ready", "true", {
            timeout: 10_000,
          });
        } catch (error) {
          const imageState = await page
            .evaluate((currentCardId) => {
              const image = document.querySelector<HTMLImageElement>(
                `[data-art-id="${currentCardId}"]`,
              );

              return {
                collectionError: null,
                complete: image?.complete ?? null,
                currentSrc: image?.currentSrc ?? null,
                dataArtReady: image?.getAttribute("data-art-ready") ?? null,
                naturalWidth: image?.naturalWidth ?? null,
              };
            }, cardId)
            .catch((collectionError: unknown) => ({
              collectionError:
                collectionError instanceof Error
                  ? collectionError.message
                  : String(collectionError),
              complete: null,
              currentSrc: null,
              dataArtReady: null,
              naturalWidth: null,
            }));

          if (error instanceof Error) {
            error.message = `Card art state at readiness timeout: ${JSON.stringify(imageState)}\n\n${error.message}`;
          }

          throw error;
        }

        const decodedImage = await art.evaluate((element) => {
          const image = element as HTMLImageElement;

          return {
            complete: image.complete,
            naturalWidth: image.naturalWidth,
          };
        });

        expect(decodedImage.complete).toBe(true);
        expect(decodedImage.naturalWidth).toBeGreaterThan(0);
      }
    });
  }
});

test("loads enlarged art for restored cards", async ({ page }) => {
  const cardIds = ["swords-7", "pentacles-5", "cups-7"];
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`/?topic=love&cards=${cardIds.join(",")}`);

  const details = page.getByTestId("card-details-disclosure");
  const art = page.getByTestId("card-detail-art").locator("[data-art-id]");
  await expect(art).toHaveCount(0);
  await details.locator("summary").focus();
  await details.locator("summary").press("Enter");
  await expect(art).toHaveCount(cardIds.length);

  for (const cardId of cardIds) {
    const image = page
      .getByTestId("card-detail-art")
      .locator(`[data-art-id="${cardId}"]`);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveAttribute("loading", "lazy");
    await expect(image).toHaveAttribute("data-art-ready", "true");
    const decoded = await image.evaluate(async (element) => {
      const image = element as HTMLImageElement;
      await image.decode();
      return {
        complete: image.complete,
        currentSrc: image.currentSrc,
        naturalWidth: image.naturalWidth,
      };
    });
    expect(decoded.complete).toBe(true);
    expect(decoded.naturalWidth).toBeGreaterThan(0);
    expect(new URL(decoded.currentSrc).searchParams.get("url")).toBe(
      `/cards/${cardId}.jpg`,
    );
  }
});

test("loads final art for localized cards across the full deck", async ({
  page,
}) => {
  await page.goto(
    "/ko?topic=love&spread=deep&cards=wands-queen,swords-3,cups-ace,pentacles-king,the-devil,the-world",
    { waitUntil: "domcontentloaded" },
  );
  await page.evaluate(() => document.fonts.ready);

  for (const [cardId, cardName] of [
    ["wands-queen", "완드 퀸"],
    ["swords-3", "소드 3"],
    ["cups-ace", "컵 에이스"],
    ["pentacles-king", "펜타클 킹"],
    ["the-devil", "악마"],
    ["the-world", "세계"],
  ] as const) {
    const card = page.locator(`[data-card-id="${cardId}"]`);
    await expect(card.getByText(cardName, { exact: true })).toBeVisible();
    const art = card.locator(`[data-art-id="${cardId}"]`);
    await expect(art).toHaveAttribute("data-art-ready", "true");
    const decodedArt = await art.evaluate(async (element) => {
      const image = element as HTMLImageElement;
      await image.decode();
      return { complete: image.complete, naturalWidth: image.naturalWidth };
    });
    expect(decodedArt.complete).toBe(true);
    expect(decodedArt.naturalWidth).toBeGreaterThan(0);
  }

  const resourceEvidence = await page.evaluate(() => {
    const resources = performance.getEntriesByType(
      "resource",
    ) as PerformanceResourceTiming[];
    const fonts = resources.filter((entry) =>
      /\.woff2?(?:[?#]|$)/.test(entry.name),
    );
    const images = resources.filter(
      (entry) => new URL(entry.name).pathname === "/_next/image",
    );
    const summarize = (entries: PerformanceResourceTiming[]) => ({
      count: entries.length,
      encodedBodyBytes: entries.reduce(
        (total, entry) => total + entry.encodedBodySize,
        0,
      ),
      transferBytes: entries.reduce(
        (total, entry) => total + entry.transferSize,
        0,
      ),
      requests: entries.map((entry) => ({
        path: new URL(entry.name).pathname + new URL(entry.name).search,
        encodedBodyBytes: entry.encodedBodySize,
        transferBytes: entry.transferSize,
      })),
    });
    return {
      fonts: summarize(fonts),
      images: summarize(images),
      fontStatus: document.fonts.status,
      loadedNotoFaces: Array.from(document.fonts).filter(
        (font) =>
          font.family.includes("Noto Sans KR") && font.status === "loaded",
      ).length,
      sameOriginFonts: fonts.every(
        (entry) => new URL(entry.name).origin === location.origin,
      ),
    };
  });
  console.log(
    `LOCAL_ART_RESOURCE_EVIDENCE ${JSON.stringify(resourceEvidence)}`,
  );
  expect(resourceEvidence.fontStatus).toBe("loaded");
  expect(resourceEvidence.loadedNotoFaces).toBeGreaterThan(0);
  expect(resourceEvidence.fonts.count).toBeGreaterThan(0);
  expect(resourceEvidence.sameOriginFonts).toBe(true);
  expect(resourceEvidence.images.count).toBeGreaterThanOrEqual(6);
});

test("uses the same paper system on Daily and public pages", async ({
  page,
}) => {
  await page.goto("/daily");
  const dailyCard = page.getByTestId("daily-card");
  await expect(dailyCard).toBeVisible();
  await expect(page.getByTestId("daily-question-block")).toHaveCSS(
    "background-color",
    colors.blush,
  );
  await expect(page.getByTestId("daily-question-block")).toHaveCSS(
    "border-radius",
    "16px",
  );
  const dailyCardId = await dailyCard.getAttribute("data-card-id");
  expect(dailyCardId).not.toBeNull();
  await expect(
    dailyCard.locator(`[data-art-id="${dailyCardId}"]`),
  ).toBeVisible();

  await page.goto("/privacy");
  await expect(page.getByRole("main")).toHaveCSS(
    "background-color",
    colors.canvas,
  );
  await expect(
    page.getByRole("article").filter({ hasText: "Privacy Policy" }),
  ).toHaveCSS("background-color", colors.surface);
});

async function computedStyle(
  locator: Locator,
  property: keyof CSSStyleDeclaration,
) {
  return locator.evaluate(
    (element, styleProperty) =>
      getComputedStyle(element)[styleProperty] as unknown as string,
    property,
  );
}

async function getAnimationTiming(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);

    return {
      delay: style.animationDelay,
      duration: style.animationDuration,
    };
  });
}

function maximumCssSeconds(value: string) {
  return value
    .split(",")
    .map((part) => {
      const normalizedPart = part.trim();
      const numericValue = Number.parseFloat(normalizedPart);

      return normalizedPart.endsWith("ms")
        ? numericValue / 1_000
        : numericValue;
    })
    .reduce((maximum, current) => Math.max(maximum, current), 0);
}

async function assertFocusOutline(
  locator: Locator,
  page: Page,
  focusedLocator = locator,
) {
  await expect(focusedLocator).toBeFocused();
  const style = await locator.evaluate((element) => {
    const computed = getComputedStyle(element);

    return {
      color: computed.outlineColor,
      offset: computed.outlineOffset,
      style: computed.outlineStyle,
      width: computed.outlineWidth,
    };
  });
  expect(style).toEqual({
    color: colors.action,
    offset: "2px",
    style: "solid",
    width: "2px",
  });

  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(box?.x ?? 0).toBeGreaterThanOrEqual(2);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
    (viewport?.width ?? 0) - 2,
  );
}

async function tabTo(page: Page, target: Locator) {
  for (let index = 0; index < 20; index += 1) {
    await page.keyboard.press("Tab");

    if (
      await target.evaluate((element) => element === document.activeElement)
    ) {
      return;
    }
  }

  throw new Error("Keyboard focus did not reach the target within 20 tabs.");
}
