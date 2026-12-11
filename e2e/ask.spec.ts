import { expect, test, type Page } from "@playwright/test";

const apiBase = process.env.VITE_CASCADEIQ_API_BASE_URL ?? "http://127.0.0.1:8000";
const allowedHosts = new Set([
  new URL("http://127.0.0.1:5173").host,
  new URL(apiBase).host,
  "fonts.googleapis.com",
  "fonts.gstatic.com",
]);

async function installGuards(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (!allowedHosts.has(new URL(request.url()).host)) {
      errors.push(`Unexpected request host: ${request.url()}`);
    }
  });
  page.on("requestfailed", (request) => {
    if (!request.url().includes("/api/ask")) errors.push(`Request failed: ${request.url()}`);
  });
  await page.goto("/");
  return () => expect(errors, errors.join("\n")).toEqual([]);
}

async function answer(page: Page, body: object, status = 200, headers?: Record<string, string>) {
  let count = 0;
  await page.route(`${apiBase}/api/ask`, async (route) => {
    count++;
    await route.fulfill({
      status,
      contentType: "application/json",
      headers,
      body: JSON.stringify(body),
    });
  });
  const input = page.getByLabel("Your question");
  const sendButton = page.getByRole("button", { name: "Send" });
  for (let attempt = 0; attempt < 20; attempt++) {
    await input.fill(`When is the examination? ${attempt}`);
    if (await sendButton.isEnabled()) break;
    await page.waitForTimeout(100);
  }
  await expect(sendButton).toBeEnabled();
  await input.fill("When is the examination?");
  await sendButton.click();
  return () => expect(count).toBe(1);
}

test("answered response uses one POST, safe markdown, and exact source cards", async ({ page }) => {
  const checkGuards = await installGuards(page);
  const checkRequest = await answer(page, {
    status: "answered",
    answer:
      "**Answer**\n- See https://example.edu/notices/a/really/long/path/that-used-to-overflow-the-answer-card. [1]",
    sources: [
      {
        notice_id: "one",
        title: "Exam notice",
        published_at: "2026-07-28",
        source_url: "https://example.edu/notice",
      },
    ],
    sources_kind: "cited",
  });
  await expect(page.getByText("Answer", { exact: true }).last()).toBeVisible();
  await expect(page.locator("strong")).toHaveText("Answer");
  await expect(page.getByText("Exam notice")).toBeVisible();
  const inlineLink = page.getByRole("link", { name: /Open link:/ });
  await expect(inlineLink).toHaveText("Open link ↗");
  await expect(inlineLink).toHaveAttribute(
    "href",
    "https://example.edu/notices/a/really/long/path/that-used-to-overflow-the-answer-card",
  );
  await expect(page.getByRole("link", { name: /Open official notice/ })).toHaveAttribute(
    "target",
    "_blank",
  );
  await expect(page.getByRole("link", { name: /Open official notice/ })).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  checkRequest();
  checkGuards();
});

test("renders related sources and all status outcomes without fallback results", async ({
  page,
}) => {
  const checkGuards = await installGuards(page);
  const responses = [
    { status: "not_found", answer: "Nothing found." },
    {
      status: "redirect",
      answer: "Try these.",
      links: [{ label: "Help", url: "https://example.edu/help" }],
    },
    {
      status: "ai_unavailable",
      sources_kind: "related",
      sources: [
        {
          notice_id: "r",
          title: "Related",
          published_at: "2026-07-28",
          source_url: "https://example.edu/r",
        },
      ],
    },
    { status: "invalid_citation", sources_kind: "related", sources: [] },
    { status: "error", answer: "Failed." },
  ];
  let index = 0;
  await page.route(`${apiBase}/api/ask`, async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(responses[index++]),
    }),
  );
  for (const expected of ["Nothing found.", "Help", "Related", "Citation issue", "Failed."]) {
    await page.getByLabel("Your question").fill(`Question ${index}`);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(expected, { exact: true }).last()).toBeVisible();
  }
  checkGuards();
});

test("shows request IDs and retries 500 errors", async ({ page }) => {
  const checkGuards = await installGuards(page);
  let count = 0;
  await page.route(`${apiBase}/api/ask`, async (route) => {
    count++;
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: { "X-Request-ID": "req-123" },
      body: JSON.stringify({ status: "error", message: "Backend failed" }),
    });
  });
  await page.getByLabel("Your question").fill("Why?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Request ID: req-123")).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => count).toBe(2);
  checkGuards();
});

test("does not submit empty or double-clicked questions and escapes script text", async ({
  page,
}) => {
  const checkGuards = await installGuards(page);
  let count = 0;
  await page.route(`${apiBase}/api/ask`, async (route) => {
    count++;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "answered", answer: "<script>alert(1)</script>" }),
    });
  });
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByLabel("Your question").fill("<script>alert(1)</script>");
  await page.getByRole("button", { name: "Send" }).dblclick();
  await expect(page.getByText("<script>alert(1)</script>")).toBeVisible();
  expect(count).toBe(1);
  checkGuards();
});

test("keeps the composer fixed while long conversations scroll on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.route(`${apiBase}/api/ask`, async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "answered",
        answer: Array.from({ length: 30 }, (_, index) => `Line ${index + 1}`).join("\n"),
      }),
    }),
  );

  const composer = page.locator("form");
  const conversation = page.locator('[aria-live="polite"]');
  await expect(composer).toHaveCSS("position", "fixed");

  for (let index = 0; index < 2; index++) {
    const input = page.getByLabel("Your question");
    const sendButton = page.getByRole("button", { name: "Send" });
    const question = `Question ${index + 1}`;
    for (let attempt = 0; attempt < 20; attempt++) {
      await input.fill(`${question} ${attempt}`);
      if (await sendButton.isEnabled()) break;
      await page.waitForTimeout(100);
    }
    await expect(sendButton).toBeEnabled();
    await input.fill(question);
    await sendButton.click();
    await expect(page.getByText("Line 30", { exact: true })).toHaveCount(index + 1);
  }

  const scrollable = await conversation.evaluate((element) => {
    const node = element as HTMLElement;
    node.scrollTop = 0;
    return node.scrollHeight > node.clientHeight;
  });
  expect(scrollable).toBe(true);

  const composerBeforeScroll = await composer.boundingBox();
  await conversation.evaluate((element) => {
    const node = element as HTMLElement;
    node.scrollTop = node.scrollHeight;
  });
  const composerAfterScroll = await composer.boundingBox();
  expect(composerBeforeScroll).not.toBeNull();
  expect(composerAfterScroll).not.toBeNull();
  expect(composerAfterScroll?.y).toBe(composerBeforeScroll?.y);
  expect(composerAfterScroll!.y + composerAfterScroll!.height).toBeCloseTo(844, 0);

  const pageCanScroll = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight,
  );
  expect(pageCanScroll).toBe(false);
});

test("shows the waking-up hint for a slow response", async ({ page }) => {
  const checkGuards = await installGuards(page);
  await page.route(`${apiBase}/api/ask`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 9_000));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "answered", answer: "Ready." }),
    });
  });
  await page.getByLabel("Your question").fill("Slow question");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText("The server may be waking up. This can take up to a minute."),
  ).toBeVisible({ timeout: 10_000 });
  checkGuards();
});

test.describe("live backend", () => {
  test("answers the live question set", async ({ page }, testInfo) => {
    test.skip(!process.env.E2E_LIVE, "backend not running");
    try {
      const health = await page.request.get(`${apiBase}/health`, { timeout: 5_000 });
      if (!health.ok()) testInfo.skip(true, "backend not running");
    } catch {
      testInfo.skip(true, "backend not running");
    }
    const checkGuards = await installGuards(page);
    for (const question of [
      "When is Ritu's six-month PhD progress presentation?",
      "What schedule was published for the May-2026 makeup examination?",
      "What is the hostel fee for the next session?",
      "Calculate my SGPA",
      "What is the minimum attendance percentage?",
      "When is Ritu's six-month PhD progress presentation?",
    ]) {
      const responsePromise = page.waitForResponse(
        (response) =>
          response.url() === `${apiBase}/api/ask` && response.request().method() === "POST",
      );
      await page.getByLabel("Your question").fill(question);
      await page.getByRole("button", { name: "Send" }).click();
      const response = await responsePromise;
      expect(response.status()).toBe(200);
      console.log(
        JSON.stringify({
          question,
          status: (await response.json()).status,
          requestId: response.headers()["x-request-id"],
        }),
      );
      await expect(page.locator("body")).toContainText(
        /source: CascadeIQ API|No reliable source found|Unable to answer|AI unavailable/,
      );
    }
    checkGuards();
  });
});
