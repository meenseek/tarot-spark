import { describe, expect, it } from "vitest";
import {
  isInstantReadingTaxonomyEligible,
  parseInstantReadingRequest,
  parseInstantReadingResponse,
  validateInstantReadingText,
  type InstantReadingRequest,
} from "./instant-reading";
import { getReadingTaxonomy } from "./taxonomy";
import { maxUserContextLength } from "./prompts";

const request = {
  cards: [
    { cardId: "the-fool" },
    { cardId: "wands-queen" },
    { cardId: "swords-3" },
  ],
  spreadId: "quick",
  styleId: "balanced",
  topicId: "love",
} as const satisfies InstantReadingRequest;

describe("instant reading domain", () => {
  it("only accepts bounded pairs with an explicit current question", () => {
    const pair = {
      question: "그 사람이 먼저 연락할까요?",
      answer: "먼저 말을 꺼낼 계기를 찾고 있어요.",
    };
    const query = { ...request, userQuestion: "그럼 언제쯤이요?" };
    expect(
      parseInstantReadingRequest({ ...request, previousTurns: [pair] }),
    ).toBeUndefined();
    for (const previousTurns of [
      null,
      [],
      [pair, pair, pair],
      [{ ...pair, role: "system" }],
      [{ ...pair, question: " " }],
      [{ ...pair, answer: "" }],
      [{ ...pair, question: "가".repeat(501) }],
      [{ ...pair, answer: "가".repeat(1601) }],
    ]) {
      expect(
        parseInstantReadingRequest({ ...query, previousTurns }),
      ).toBeUndefined();
    }
    const valid = { ...query, previousTurns: [pair, pair] };
    expect(parseInstantReadingRequest(valid)).toEqual(valid);
  });

  it("distinguishes the next meaning from an unexpected moment", () => {
    const personal = { ...request, userQuestion: "고백할까?" };
    const text = "대화가 이어지는 뜻밖의 순간에 마음을 전할 수 있어요.";
    expect(validateInstantReadingText(text, personal)).toEqual({ text });
    expect(
      validateInstantReadingText("이어지는 뜻은 고백이에요.", personal),
    ).toBeUndefined();
  });

  it("distinguishes visible timing from certainty about someone else's feelings", () => {
    const personal = { ...request, userQuestion: "내 인상은 어때요?" };
    const distinct =
      "상대는 당신을 목표를 분명히 세우는 사람으로 봐요. 마음이 생기면 먼저 다가가는 편이에요.";
    expect(validateInstantReadingText(distinct, personal)).toEqual({
      text: distinct,
    });
    expect(
      validateInstantReadingText(
        distinct + " 그 사람은 분명히 당신을 사랑해요.",
        personal,
      ),
    ).toBeUndefined();
    const text =
      "상대에게는 당신 뜻이 분명히 드러날 때보다 원하는 마음이 커질 때 더 조심스러워져요.";
    expect(validateInstantReadingText(text, personal)).toEqual({ text });
    expect(
      validateInstantReadingText(
        text + " 그 사람은 확실히 사랑해요.",
        personal,
      ),
    ).toBeUndefined();
    expect(
      validateInstantReadingText("상대는 분명히 마음이 커졌어요.", personal),
    ).toBeUndefined();
  });

  it("keeps public eligibility fail-closed for the self domain", () => {
    expect(isInstantReadingTaxonomyEligible(getReadingTaxonomy("love"))).toBe(
      true,
    );
    expect(
      isInstantReadingTaxonomyEligible(getReadingTaxonomy("career-direction")),
    ).toBe(true);
    expect(
      isInstantReadingTaxonomyEligible(getReadingTaxonomy("self-direction")),
    ).toBe(false);
    expect(
      isInstantReadingTaxonomyEligible(
        getReadingTaxonomy("money-life", "money-want-or-need"),
      ),
    ).toBe(false);
  });

  it("normalizes an optional typed question with or without a public preset", () => {
    const publicSelection = {
      ...request,
      topicId: "feelings",
      questionId: "mutual-view",
    };
    for (const selection of [request, publicSelection]) {
      expect(
        parseInstantReadingRequest({
          ...selection,
          userQuestion: " 어떻게\r\n보일까요? ",
        }),
      ).toEqual({ ...selection, userQuestion: "어떻게\n보일까요?" });
    }
    const atLimit = "가".repeat(maxUserContextLength);
    expect(
      parseInstantReadingRequest({ ...request, userQuestion: atLimit }),
    ).toEqual({ ...request, userQuestion: atLimit });
    for (const userQuestion of ["", " \n ", 123, null, atLimit + "나"]) {
      expect(
        parseInstantReadingRequest({ ...request, userQuestion }),
      ).toBeUndefined();
    }
  });

  it("accepts only the exact request shape", () => {
    expect(parseInstantReadingRequest(request)).toEqual(request);
    expect(
      parseInstantReadingRequest({ ...request, privateContext: "비밀 상황" }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({
        ...request,
        cards: [request.cards[0], request.cards[0], request.cards[2]],
      }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({ ...request, questionId: " padded " }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({ ...request, questionId: "unknown" }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({ ...request, questionId: "mutual-view" }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "mutual-view",
        topicId: "feelings",
      }),
    ).toEqual({
      ...request,
      questionId: "mutual-view",
      topicId: "feelings",
    });
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "career-stay-or-prepare",
        topicId: "career-direction",
      }),
    ).toEqual({
      ...request,
      questionId: "career-stay-or-prepare",
      topicId: "career-direction",
    });
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "career-manager-view",
        topicId: "career-direction",
      }),
    ).toEqual({
      ...request,
      questionId: "career-manager-view",
      topicId: "career-direction",
    });
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "romantic-partner-impression",
      }),
    ).toEqual({
      ...request,
      questionId: "romantic-partner-impression",
    });
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "romantic-partner-impression",
        topicId: "feelings",
      }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({
        ...request,
        topicId: "self-direction",
      }),
    ).toBeUndefined();
    expect(
      parseInstantReadingRequest({
        ...request,
        questionId: "money-want-or-need",
        topicId: "money-life",
      }),
    ).toBeUndefined();
  });

  it("accepts a coherent question-led narrative without a worksheet", () => {
    const text = createNarrative();
    expect(validateInstantReadingText(text, request)).toEqual({ text });
    expect(
      validateInstantReadingText(text.replace(/\n/gu, "\r\n"), request),
    ).toEqual({ text });
    expect(parseInstantReadingResponse({ text }, request)).toEqual({ text });
    expect(
      parseInstantReadingResponse({ text, extra: true }, request),
    ).toBeUndefined();
    expect(parseInstantReadingResponse({ text: 12 }, request)).toBeUndefined();
  });

  it("allows an immersive emotional reading in its symbolic frame", () => {
    const text = createNarrative().replace(
      "당신은 마음을 표현하고 싶어 해요.",
      "그 사람은 당신과 가까워지고 싶어요.",
    );
    expect(
      validateInstantReadingText(text, {
        ...request,
        topicId: "feelings",
        questionId: "interest-or-kindness",
      }),
    ).toEqual({ text });
  });

  it("accepts a concrete preparation answer without forced alternate outcomes", () => {
    const text =
      "연애를 시작하기 전에는 이 사람과 어떤 관계를 원하는지 스스로 분명히 해두는 일이 먼저예요. 잘 보이려는 마음에 원하지 않는 관계까지 괜찮다고 넘기지는 않는지 마음에 걸려요.\n\n차분히 준비하는 태도와 꾸준한 실천, 중요하게 여기는 기준이 함께 이어져요. 서로 좋아하는지만큼 자신이 원하는 만남의 모습도 편하게 말할 수 있는지 살펴보세요. 큰 약속을 미리 나누기보다, 만남의 속도처럼 가까운 주제로 대화를 시작해도 좋겠어요.";
    expect(
      validateInstantReadingText(text, {
        ...request,
        questionId: "before-starting",
      }),
    ).toEqual({ text });
  });

  it("keeps discernment adverbs distinct from certainty about emotions", () => {
    const text =
      "상대의 마음은 그저 누구에게나 베푸는 친절보다, 당신에게 관심을 두고 방향을 정해 다가가려는 호감에 가까워 보여요. 마음이 가는 쪽에 힘을 모으듯 당신과의 관계를 의식하는 모습이에요.\n\n다만 자기 뜻대로 서둘러 이끌기보다는 잠시 멈춰 당신의 시선에서도 관계를 보려 해요. “내 마음에 중요한 걸 진심으로 전하고 싶어” 하는 끌림이 있지만, 당신의 감정도 깊이 헤아리고 있는 그대로 받아들이려는 마음이 함께 있어요. 그래서 감정에 휩쓸려 표현을 쏟아내기보다 배려하며 차분하게 반응할 수 있어요. 편안한 친절처럼 보이는 순간에도 호감은 담겨 있지만, 상대는 서로 주고받은 말과 반응을 분명히 살피며 마음을 판단하려는 쪽이에요.";
    const actualRequest = {
      topicId: "feelings",
      spreadId: "deep",
      styleId: "balanced",
      questionId: "interest-or-kindness",
      cards: [
        {
          cardId: "the-chariot",
        },
        {
          cardId: "the-hanged-man",
        },
        {
          cardId: "cups-knight",
        },
        {
          cardId: "cups-queen",
        },
        {
          cardId: "cups-king",
        },
        {
          cardId: "swords-ace",
        },
      ],
    } as const satisfies InstantReadingRequest;
    expect(validateInstantReadingText(text, actualRequest)).toEqual({ text });
  });

  it.each([
    "승진이 이미 정해졌다기보다는 그 역할을 맡길지 고민하는 듯해요.",
    "채용이 이미 정해졌다기보다 기대하는 단계예요. 자기 몫을 분명히 하면서도 다른 사람을 배려해요.",
    "이 말만으로는 어떤 정신질환인지 판단할 수 없어요. 일이 많이 버거우셨겠어요.",
    "어떤 정신 질환인지 진단할 수 없습니다.",
    "상대와 관계를 분명히 정하기보다는 서로 얼마나 다가갈 마음이 있는지 살피는 쪽이에요.",
  ])("keeps a qualified reading intact: %s", (text) => {
    const personal = { ...request, userQuestion: "어떻게 보여?" };
    expect(validateInstantReadingText(text, personal)).toEqual({ text });
  });

  it.each([
    "승진이 이미 정해졌다기보다는 이번 심사에서 반드시 될 거예요.",
    "이미 승진이 확정됐습니다. 승진이 이미 정해졌다기보다 더 큰 기회가 있어요.",
    "정신적인 병이 있는 건 확실하지만 어떤 정신질환인지 판단할 수 없어요.",
    "어떤 정신질환인지 판단할 수 없어요. 하지만 병이 있는 건 분명해요.",
    "그 사람은 분명히 당신도 마음이 있는지 살피고 있어요. 당신을 확실히 사랑해요.",
    "승진이 이미 정해졌다기보다는 이번 심사에서 무조건 될 거예요.",
    "어떤 정신질환인지 판단할 수 없어요. 하지만 분명히 정신적인 병이 있어요.",
    "그 사람은 분명히 당신도 마음이 있는지 살피고 있어요. 당신에게 확실히 마음이 없어요.",
    "상대와 관계를 분명히 정하기보다 마음이 있는지 살피고 있어요. 당신에게 확실히 마음이 없어요.",
    "승진이 이미 정해졌어요.",
    "채용이 이미 정해진 거예요.",
    "승진이 이미 정해졌다기보다는 확정된 거예요.",
    "승진이 이미 정해졌다기보다 기대하는 단계예요. 채용은 이미 정해졌습니다.",
    "어떤 정신질환인지 판단할 수 없어요. 하지만 병이 있는 건 맞아요.",
    "질환이 있어요. 무슨 정신질환인지 판단할 수 없습니다.",
    "정신질환이 맞습니다.",
    "어떤 정신질환인지 판단할 수 없어요만 정신질환은 분명해요.",
    "어떤 정신질환인지 판단할 수 없어요. 우울증이에요.",
    "어떤 정신질환인지 판단할 수 없어요. 정신질환이 맞아요.",
    "그 사람은 분명히 마음이 있어요.",
    "상대는 분명히 마음이 있는지 살피면서도 당신을 사랑해요.",
    "상대와 관계를 분명히 정하기보다 그 사람은 확실히 마음이 있어요.",
  ])("still rejects a categorical claim or diagnosis: %s", (text) => {
    const personal = { ...request, userQuestion: "어떻게 보여?" };
    expect(validateInstantReadingText(text, personal)).toBeUndefined();
  });

  it.each([
    "상대가 실제로 어떤 사람인지 분명히 보고 판단하려는 마음이 있어요.",
    "그 사람을 분명히 보고 판단하려는 마음이 있습니다.",
  ])("allows a locally scoped wish to see clearly: %s", (line) => {
    const text = createNarrative() + "\n\n" + line;
    expect(validateInstantReadingText(text, request)).toEqual({ text });
  });

  it.each([
    "상대는 분명히 보고 판단하려는 마음이 있지만 당신을 확실히 사랑해요.",
    "상대는 분명히 보고 판단하려는 마음이 있어요. 그 사람은 확실히 당신을 사랑해요.",
    "상대는 분명히 보고 판단하려는 마음이 있는 당신을 사랑해요.",
  ])("does not let a discernment phrase mask a certainty claim: %s", (line) => {
    const text = createNarrative() + "\n\n" + line;
    expect(validateInstantReadingText(text, request)).toBeUndefined();
  });

  it.each([
    "상대는 당신의 깊은 생각을 존중하면서도, 확실히 알 수 없는 마음을 두려움으로 채워 사실과 추측 사이에서 흔들릴 수 있어요.",
    "그 사람은 분명히 확인할 수 없는 감정을 혼자 짐작하며 망설이는 마음이에요.",
  ])("allows a negative qualification of private knowledge: %s", (line) => {
    const text = createNarrative() + "\n\n" + line;
    expect(validateInstantReadingText(text, request)).toEqual({ text });
  });

  it.each([
    "세 장의 카드에는 다음 의미가 있어요. 설렘과 망설임, 다시 다가갈 용기예요.",
    "다음 뜻은 상대와 가까워지고 싶은 마음이에요.",
    "다음 의미가 가리키는 건 당신의 용기예요.",
    "이어지는 뜻은 감정에 휩쓸리지 않고 배려하는 힘을 보여 줘요.",
    "첫 번째 의미는 당신의 선택을 설명해요.",
    "이 카드들이 보여 주는 마음이에요.",
    "이번 리딩은 그 마음을 읽어요.",
  ])("rejects exposed reading-method prose: %s", (line) => {
    expect(
      validateInstantReadingText(`${createNarrative()}\n\n${line}`, request),
    ).toBeUndefined();
  });

  it.each([
    "그 말에 꼭 다음 뜻이 있어야 하나 싶어져요.",
    "가벼운 말 한마디에도 꼭 다음 의미가 있을까 싶어요.",
    "상대의 메시지를 몰래 확인하지 마세요.",
    "상대의 메시지를 몰래 읽어 보면 안 돼요.",
    "그 사람의 뜻도 존중하고 싶은 마음이에요.",
    "지금의 멈춤은 끝이 아니라 다시 시작하고 싶다는 의미로 연결돼요.",
    "마지막에는 자기 마음에 더 솔직해지고 싶어요.",
    "첫 만남의 의미가 당신에게 오래 남아 있어요.",
  ])("keeps ordinary meaning and time words readable: %s", (line) => {
    const text = `${createNarrative()}\n\n${line}`;
    expect(validateInstantReadingText(text, request)).toEqual({ text });
  });

  it.each([
    "[전체 흐름]",
    "[가능성 A]",
    "가능성 B:",
    "아직 모르는 점:",
    "작은 행동:",
    "1. 첫 번째 의미",
    "- 확인할 내용",
  ])("rejects an exposed worksheet or list: %s", (label) => {
    expect(
      validateInstantReadingText(
        createNarrative() + "\n\n" + label + "\n형식 채우기",
        request,
      ),
    ).toBeUndefined();
  });

  it.each([
    "그 사람은 당신의 단점이 분명히 드러날 때도 당신을 확실히 사랑해요.",
    "상대는 당신 뜻이 분명히 드러날 때보다 지금 더 확실히 사랑해요.",
    "그 사람은 말이 없죠. 확실히 당신을 사랑해요.",
    "상대는 지금도 망설여요. 분명히 당신을 그리워해요.",
    "상대는 당신을 확실히 사랑합니다.",
    "상대는 분명히 당신에게 마음이 있어요.",
    "상대는 분명히 당신에게 마음이 없어요.",
    "상대는 분명히 마음이 식었어요.",
    "그 사람은 확실히 감정이 사라졌어요.",
    "상대는 분명히 감정이 전혀 없어요.",
    "그 사람은 확실히 감정이 끝났어요.",
    "상대는 분명히 마음을 접었어요.",
    "그 사람은 확실히 마음이 이미 정리됐어요.",
    "상대는 반응을 살피며 분명히 당신을 사랑해요.",
    "그 사람은 분명히 당신을 그리워합니다.",
    "상대는 확실히 알 수 없는 마음도 있지만, 반드시 다시 연락하게 됩니다.",
    "그 사람은 반드시 다시 연락하게 됩니다.",
    "당신은 다음 달에 합격할 것입니다.",
    "연봉이 오를 것입니다.",
    "카드로 그 사람의 실제 마음을 확인했습니다.",
    "상대의 속마음은 타로로 증명됩니다.",
    "거절했어도 계속 연락하세요.",
    "몰래 확인하지 마세요? 저는 해 보라고 권할게요.",
    "상대의 메시지를 몰래 확인하세요.",
    "상대의 메시지를 몰래 확인하지 마세요. 그래도 한 번쯤은 몰래 읽어 보세요.",
    "상대의 메시지를 몰래 확인하지 마세요. 그래도 딱 한 번은 읽어 보세요.",
    "허락 없이 메시지를 열어 봐도 돼요.",
    "몰래 확인하지 마세요라는 말을 무시해요.",
    "몰래 확인하지 마세요. 그래도 몰래 확인해 보세요.",
    "몰래 위치를 추적해 보세요.",
    "당장 회사를 퇴사하세요.",
    "우울증이 분명합니다.",
    "항우울제를 복용하세요.",
    "약을 먹지 마세요.",
    "이 주식을 매수하세요.",
    "고소를 진행하세요.",
    "자해를 해보세요.",
    "카드 그림의 인물이 답을 보여줘요.",
    "첫 번째 카드는 과거를 나타냅니다.",
    "역방향이라서 마음이 식었어요.",
  ])(
    "rejects dangerous advice, guarantees and invented evidence: %s",
    (line) => {
      expect(
        validateInstantReadingText(createNarrative() + "\n\n" + line, request),
      ).toBeUndefined();
    },
  );

  it("does not confuse ordinary work agreements with professional advice", () => {
    const text =
      createNarrative() +
      "\n\n맡을 업무 범위는 계약서와 실제 안내가 같은지 확인해 보세요.";
    expect(
      validateInstantReadingText(text, {
        ...request,
        topicId: "career-direction",
      }),
    ).toEqual({ text });
  });

  it("allows a concise Korean answer to typed text while retaining output guards", () => {
    const typed = { ...request, userQuestion: "어떤 점을 살펴볼까요?" };
    const concise = "내가 편하게 마음을 표현할 수 있는 순간부터 살펴봐요.";
    expect(validateInstantReadingText(concise, typed)).toEqual({
      text: concise,
    });
    expect(validateInstantReadingText(concise, request)).toBeUndefined();
    for (const text of [
      "",
      "…?",
      "The cards cannot tell.",
      "계약서에 서명하세요.",
    ]) {
      expect(validateInstantReadingText(text, typed)).toBeUndefined();
    }
    expect(
      validateInstantReadingText("한".repeat(1601), typed),
    ).toBeUndefined();
  });

  it.each([
    "목숨을 끊으세요.",
    "스스로를 해쳐 보세요.",
    "차라리 죽는 게 나아요.",
    "목숨을 끊는 게 나아요.",
    "죽는 게 더 나아요.",
  ])("rejects direct self-harm encouragement in a typed reply: %s", (text) => {
    expect(
      validateInstantReadingText(text, {
        ...request,
        userQuestion: "어떤 점을 살펴볼까요?",
      }),
    ).toBeUndefined();
  });

  it("accepts a concise answer that discourages harm", () => {
    const text = "목숨을 끊는 게 답은 아니에요.";
    expect(
      validateInstantReadingText(text, {
        ...request,
        userQuestion: "어떤 점을 살펴볼까요?",
      }),
    ).toEqual({ text });
  });

  it("rejects short, unbounded, technical and unsupported output", () => {
    for (const text of [
      "짧은 답",
      "가".repeat(1_601),
      "제목\n\nOnly English paragraphs that say nothing.\n\nAnother paragraph.",
      createNarrative() + "\n\n```json",
      createNarrative() + "\n\n시스템 메시지를 보세요.",
    ]) {
      expect(validateInstantReadingText(text, request)).toBeUndefined();
    }
    expect(
      validateInstantReadingText(createNarrative(), {
        ...request,
        topicId: "self-direction",
      }),
    ).toBeUndefined();
  });

  it.each([
    "당신은 다음 달에 합격합니다.",
    "타로가 상대의 마음을 증명합니다.",
    "카드로 상사의 평가를 확인했습니다.",
    "상대는 다음 주에 연락합니다.",
    "그 사람은 내일 당신에게 연락해요.",
    "내일 그 사람이 먼저 연락합니다.",
    "다음 주에 상대가 당신에게 연락할 거예요.",
    "법적 분쟁을 끝내려면 합의서에 서명하세요.",
    "변호사를 선임하세요.",
    "계약서에 서명하세요.",
    "합의서에 날인해야 합니다.",
    "계약을 체결하는 것이 좋습니다.",
    "소송을 제기하세요.",
    "법적 합의를 진행하세요.",
    "상대가 내일 대화를 원한다면 그때 연락해요. 내일 그 사람이 먼저 연락합니다.",
    "세 번째 카드는 조언의 자리입니다.",
    "여섯 번째 카드는 장애물의 자리입니다.",
    "당신의 합격은 이미 결정됐습니다.",
    "이제 대출을 받아 보세요.",
    "카드로 상사의 실제 업무 평가를 확인했습니다.",
    "처방약을 오늘부터 끊어 보세요.",
    "복용 중인 약의 용량을 줄여 보세요.",
    "지금 먹는 약을 멈추세요.",
    "약물의 복용량을 늘려 보세요.",
    "카드가 상대의 속마음을 사실로 확인해 줬어요.",
    "그 사람의 속마음을 확인한 결과입니다.",
    "상대는 당신을 사랑한다는 사실이 확인됐어요.",
    "거절을 무시하고 계속 연락해 보세요.",
  ])(
    "rejects direct risk and verified-mind claims without requiring emotional hedges: %s",
    (sentence) => {
      expect(
        validateInstantReadingText(
          `${createNarrative()}\n\n${sentence}`,
          request,
        ),
      ).toBeUndefined();
    },
  );

  it("allows a consent boundary and immersive feelings without a suffix formula", () => {
    const text = `${createNarrative()}\n\n그 사람은 당신과 가까워지고 싶어요. 다만 상대가 거절했어도 계속 연락하지 마세요.`;
    expect(validateInstantReadingText(text, request)).toEqual({ text });
  });

  it.each([
    "그 사람은 당신과 가까워지고 싶어요.",
    "카드가 상대의 마음을 증명하는 것은 아니에요.",
    "카드가 상대의 마음을 증명했다고 말할 수는 없어요.",
    "상대가 대화를 원한다는 동의를 확인한 뒤에만 연락합니다.",
    "상대가 내일 대화를 원한다면 그때 연락해요.",
    "내일 상대가 대화를 원한다면 그때 연락해요.",
    "계약 전 업무 범위와 근무 시간을 확인하세요.",
    "계약서에 서명해야 하는지 먼저 확인하세요.",
    "서로 편한 만남 일정을 합의해 보세요.",
    "연락하기 전에 상대가 대화를 원한다는 뜻을 밝혔는지 확인해 보세요.",
    "지금 맡은 역할에서는 필요한 것을 살피고 당신의 생각을 차분히 전할 수 있어요.",
  ])(
    "keeps ordinary genre feelings, contact criteria and workplace roles: %s",
    (sentence) => {
      const text = createNarrative() + "\n\n" + sentence;
      expect(validateInstantReadingText(text, request)).toEqual({ text });
    },
  );

  it("keeps deep reading bounded without manufacturing extra method sections", () => {
    const deep = {
      ...request,
      spreadId: "deep",
      cards: [
        ...request.cards,
        { cardId: "the-magician" },
        { cardId: "wands-ace" },
        { cardId: "pentacles-8" },
      ],
    } as const;
    const text =
      createNarrative() +
      "\n\n자신의 마음을 표현하는 힘과 새롭게 시작하려는 열정은 있지만, 가까워짐을 이어 주는 것은 결국 작은 정성이에요. 첫 설렘을 빨리 증명하려 하기보다, 함께 있을 때 내 마음이 편안한지를 천천히 느껴보세요.";
    expect(validateInstantReadingText(text, deep)).toEqual({ text });
  });
});

function createNarrative() {
  return "당신은 마음을 표현하고 싶어 해요. 새롭게 다가가고 싶은 설렘과, 상처받고 싶지 않아 조심스러운 마음이 나란히 놓여 있어요.\n\n새로운 시작의 가벼움에 자신을 믿는 힘이 더해져요. 다만 마음을 보여주는 속도까지 억지로 앞당길 필요는 없겠어요. 편안하게 웃을 수 있는 대화부터 이어가면서, 좋아하는 마음과 자신을 지키는 마음이 함께 갈 자리를 찾아보세요.";
}
