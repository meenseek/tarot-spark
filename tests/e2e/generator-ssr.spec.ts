import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("renders a restored result without JavaScript", async ({ page }) => {
  await page.goto(
    "/?topic=love&style=direct&drawStyle=balanced&cards=the-fool,the-magician,the-high-priestess",
  );

  await expect(page.getByText("The Fool").first()).toBeVisible();
  await expect(page.getByText("The Magician").first()).toBeVisible();
  await expect(page.getByText("The High Priestess").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy prompt" })).toBeVisible();
  await expect(page.getByTestId("current-reading-style")).toHaveCount(0);
});

test("renders a localized cardless preset without JavaScript", async ({
  page,
}) => {
  await page.goto(
    "/ko?topic=career-direction&spread=deep&style=direct&privateContext=ignored",
  );

  await expect(page.locator('select[name="tarot-topic"]')).toHaveValue(
    "career-direction",
  );
  await expect(page.locator('input[name="tarot-spread"]:checked')).toHaveValue(
    "deep",
  );
  await expect(page.locator('input[name="reading-style"]')).toHaveCount(0);
  const settings = page.getByTestId("reading-preferences");
  await expect(settings.getByRole("radio", { name: "심화 6장" })).toBeChecked();
  await expect(settings.getByRole("radio", { name: "빠른 3장" })).toBeVisible();
  await expect(
    settings.getByRole("radio", { name: "빠른 3장" }),
  ).toBeDisabled();
  await expect(
    settings.getByRole("radio", { name: "심화 6장" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("textbox", {
      name: "상황이나 궁금한 점 (선택)",
      exact: true,
    }),
  ).toHaveValue("");
  await expect(page.getByTestId("instant-reading-availability")).toContainText(
    "이 주제는 여기서 바로 해석할 수 있어요.",
  );
  await expect(
    page.getByTestId("reading-setup-form").locator(":scope > details"),
  ).toHaveCount(1);
});

test("renders a selected career question without JavaScript", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(
    "/ko?topic=career-direction&question=career-underused-strength",
  );

  await expect(page.getByTestId("selected-public-question")).toContainText(
    "내가 놓치고 있는 강점은?",
  );
  await expect(page.getByTestId("public-question-option")).toHaveCount(14);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("renders the complete localized guide and CTA without JavaScript", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/ko/three-card-tarot-reading");

  await expect(
    page.getByRole("heading", {
      name: "과거·현재·미래를 정하지 않고 카드 세 장 읽는 법",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "전체 예시: 연인, 소드 2, 별",
    }),
  ).toBeVisible();
  await expect(page.getByText(/직접 확인할 일:/).first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: "카드 세 장 뽑기" }),
  ).toHaveAttribute("href", "/ko?spread=quick");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("renders all relationship question choices at 320px without JavaScript", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/ko/relationship-tarot-questions");

  await expect(
    page.getByRole("heading", {
      name: "그 사람과 나 사이, 무엇을 물어보면 좋을까요?",
    }),
  ).toBeVisible();
  await page.locator("#perception > summary").click();
  await expect(
    page.getByRole("heading", {
      exact: true,
      name: "우리는 서로를 어떻게 보고 있을까?",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "서로의 인상 읽기" }),
  ).toHaveAttribute("href", "/ko?topic=feelings&question=mutual-view");
  await expect(page.locator('a[href*="question="]')).toHaveCount(30);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("renders all 62 question choices at 320px without JavaScript", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/ko/tarot-questions");

  await expect(
    page.getByRole("heading", {
      name: "타로 질문을 고르고 카드를 뽑아보세요.",
    }),
  ).toBeVisible();
  await expect(page.getByTestId("question-category")).toHaveCount(18);
  await expect(
    page.locator('[data-testid="question-category"][open]'),
  ).toHaveCount(1);
  await expect(page.locator('a[href*="question="]')).toHaveCount(62);
  await expect(
    page.getByText(/자격 있는 전문가의 조언을 대신하지 않습니다/),
  ).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("renders a selected relationship question preset without JavaScript", async ({
  page,
}) => {
  await page.goto("/ko?topic=feelings&question=mutual-view");

  await expect(page.getByTestId("selected-public-question")).toContainText(
    "우리는 서로를 어떻게 보고 있을까?",
  );
  await expect(page.locator('select[name="tarot-topic"]')).toHaveValue(
    "feelings",
  );
});
