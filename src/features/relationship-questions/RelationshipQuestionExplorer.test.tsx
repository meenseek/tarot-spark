import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  getRelationshipQuestionCatalog,
  getRelationshipQuestionExplorerMetadata,
  getRelationshipQuestionExplorerShellCopy,
  RelationshipQuestionExplorer,
} from ".";

describe("RelationshipQuestionExplorer", () => {
  afterEach(cleanup);

  it("renders seven Korean categories and 30 generator-ready questions", () => {
    const { container } = render(<RelationshipQuestionExplorer locale="ko" />);

    expect(
      screen.getByRole("heading", {
        name: "그 사람과 나 사이, 무엇을 물어보면 좋을까요?",
      }),
    ).toBeInTheDocument();
    const categoryDisclosures = Array.from(
      container.querySelectorAll<HTMLDetailsElement>(
        '[data-testid="question-category"]',
      ),
    );
    const catalog = getRelationshipQuestionCatalog("ko");

    expect(categoryDisclosures).toHaveLength(7);
    expect(categoryDisclosures.map(({ id }) => id)).toEqual(
      catalog.categories.map(({ id }) => id),
    );
    expect(categoryDisclosures.filter(({ open }) => open)).toHaveLength(1);
    expect(categoryDisclosures[0]).toHaveAttribute("open");
    expect(container.querySelectorAll('a[href*="question="]')).toHaveLength(30);
    expect(
      container.querySelector('a[href*="question=mutual-view"]'),
    ).toHaveTextContent("서로의 인상 읽기");

    const perceptionCategory =
      container.querySelector<HTMLDetailsElement>("#perception");
    expect(perceptionCategory).not.toBeNull();
    fireEvent.click(
      perceptionCategory?.querySelector("summary") as HTMLElement,
    );
    expect(perceptionCategory).toHaveAttribute("open");
    expect(
      screen.getByRole("link", { name: "서로의 인상 읽기" }),
    ).toBeVisible();
    expect(container).not.toHaveTextContent(
      catalog.questions.find(({ id }) => id === "mutual-view")?.focus ?? "",
    );
    expect(
      screen.getByRole("heading", { name: "가능성을 읽는 질문" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "카드 세 장 읽는 법 보기",
      }),
    ).toHaveAttribute("href", "/ko/three-card-tarot-reading");
    expect(
      screen.getByRole("heading", {
        name: "질문을 고른 뒤 카드를 읽는 순서",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "카드 세 장을 뽑은 뒤 완성된 질문을 복사해 평소 쓰는 AI에 붙여 넣으세요. 이름이나 개인 상황은 링크에 담기지 않습니다.",
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /그 사람 눈에 당신은 속마음을 좀처럼 드러내지 않는 사람/u,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(/거절하거나 답이 없다면 더 묻지 말고/u),
    ).toBeVisible();
    expect(screen.queryByText(/모르는 점:|대안 [AB]:/u)).toBeNull();

    expect(catalog.categories).toHaveLength(7);
    expect(catalog.questions).toHaveLength(30);
  });

  it("keeps the English page equivalent and localized", () => {
    const { container } = render(<RelationshipQuestionExplorer locale="en" />);

    expect(
      screen.getByRole("heading", {
        name: "What should I ask about this person and our relationship?",
      }),
    ).toBeInTheDocument();
    expect(
      container.querySelector('a[href*="question=mutual-view"]'),
    ).toHaveTextContent("Read our impressions");
    expect(screen.getByRole("link", { name: "한국어" })).toHaveAttribute(
      "href",
      "/ko/relationship-tarot-questions",
    );
    expect(
      screen.getByText(
        "After drawing three cards, copy the finished prompt and paste it into an AI tool you use. Names and personal details are not put in the link.",
      ),
    ).toBeVisible();
    expect(screen.getByText(/They may see you as someone/i)).toBeVisible();
    expect(screen.getByText(/If they decline or don’t reply/i)).toBeVisible();
    expect(screen.queryByText(/Unknown:|Alternative [AB]:/iu)).toBeNull();
  });

  it("keeps the mutual-view example focused on reciprocal views, not added attraction", () => {
    const ko = getRelationshipQuestionExplorerShellCopy("ko");
    const en = getRelationshipQuestionExplorerShellCopy("en");
    const koExample = [ko.workedExampleBody, ...ko.workedExampleItems].join(
      "\n",
    );
    const enExample = [en.workedExampleBody, ...en.workedExampleItems].join(
      "\n",
    );

    expect(koExample).toMatch(/상대가 나를 어떻게 보고/u);
    expect(koExample).toMatch(/내가 상대를 어떻게 보고/u);
    expect(koExample).toMatch(/같은 침묵도 다르게 느껴져요/u);
    expect(koExample).not.toMatch(/호감|연애적 끌림/u);
    expect(enExample).toMatch(/other person see me/iu);
    expect(enExample).toMatch(/I see them/iu);
    expect(enExample).toMatch(/expectations/iu);
    expect(enExample).not.toMatch(/attraction|romantic interest/iu);
    expect(ko.workedExampleItems[0]).toMatch(
      /^그 사람 눈에 당신은.*당신 눈엔 그 사람이/u,
    );
    expect(en.workedExampleItems[0]).toMatch(
      /^They may see you.*You seem to see them/u,
    );
  });

  it("connects all three cards to both perspectives and a concrete invitation", () => {
    const ko = getRelationshipQuestionExplorerShellCopy("ko");
    const en = getRelationshipQuestionExplorerShellCopy("en");
    expect(ko.methodSteps[3]).toMatch(/질문에 먼저 답하고.*한 이야기/u);
    expect(en.methodSteps[3]).toMatch(/answer.*first.*one natural story/iu);
    const korean = ko.workedExampleItems.join(" ");
    const english = en.workedExampleItems.join(" ");
    expect(korean).toMatch(
      /달 아래.*소드 에이스.*펜타클 2.*저녁엔 통화할 수 있어/u,
    );
    expect(english).toMatch(
      /The Moon.*Ace of Swords.*Two of Pentacles.*What works for you/u,
    );
    expect(korean).not.toMatch(/확정할 수 없|증명하지는 않|알 수 없/u);
    expect(english).not.toMatch(/cannot establish|do not prove|cannot know/iu);
  });

  it("publishes canonical and alternate metadata for both locales", () => {
    expect(getRelationshipQuestionExplorerMetadata("ko")).toMatchObject({
      alternates: {
        canonical: "http://localhost:3000/ko/relationship-tarot-questions",
        languages: {
          en: "http://localhost:3000/relationship-tarot-questions",
          ko: "http://localhost:3000/ko/relationship-tarot-questions",
          "x-default": "http://localhost:3000/relationship-tarot-questions",
        },
      },
    });
  });
});
