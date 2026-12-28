import { expect, test } from "@playwright/test";
import { quizzes } from "../../lib/catalog";

test.describe("Mock per-track breakdown", () => {
  test("hides breakdown during active mock and shows exact mixed counts after submit, reload, and retry", async ({ page }) => {
    await page.goto("/mock");

    // Seed a deterministic 6-question mock session in sessionStorage
    await page.evaluate(() => {
      const session = {
        ids: [
          "average-after-addition", // Aptitude, answer: 1
          "gcd-two-integers", // Aptitude, answer: 1
          "die-event-probability", // Aptitude, answer: 1
          "http-401-vs-403", // CS fundamentals, answer: 0
          "oop-dispatch", // CS fundamentals, answer: 1
          "db-atomicity", // CS fundamentals, answer: 2
        ],
        answers: {},
        end: Date.now() + 8 * 60 * 1000,
        finished: false,
      };
      sessionStorage.setItem("openflow.mock.v1", JSON.stringify(session));
    });
    await page.reload();

    // Active mock: no breakdown shown
    await expect(page.getByRole("list", { name: "Per-track breakdown" })).toHaveCount(0);

    const fieldsets = page.locator("fieldset");
    await expect(fieldsets).toHaveCount(6);

    const items = ["average-after-addition","gcd-two-integers","die-event-probability","http-401-vs-403","oop-dispatch","db-atomicity"].map(id => quizzes.find(q => q.id === id)!);
    await expect(fieldsets.nth(0).locator("label")).toHaveText(items[0].options);

    // Aptitude: 1 correct (index 1), 1 incorrect (index 0 instead of 1), 1 unanswered
    await fieldsets.nth(0).getByRole("radio", { name: items[0].options[1], exact: true }).check();
    await fieldsets.nth(1).getByRole("radio", { name: items[1].options[0], exact: true }).check();

    // CS fundamentals: 2 correct (0, 1), 1 incorrect (0 instead of 2), 0 unanswered
    await fieldsets.nth(3).getByRole("radio", { name: items[3].options[0], exact: true }).check();
    await fieldsets.nth(4).getByRole("radio", { name: items[4].options[1], exact: true }).check();
    await fieldsets.nth(5).getByRole("radio", { name: items[5].options[0], exact: true }).check();

    await page.getByRole("button", { name: "Finish and review" }).click();

    await expect(page.getByRole("heading", { name: "Your score · 3 / 6" })).toBeVisible();
    const breakdown = page.getByRole("list", { name: "Per-track breakdown" });
    await expect(breakdown).toBeVisible();
    await expect(breakdown).toContainText("Aptitude: 1 correct, 1 incorrect, 1 unanswered");
    await expect(breakdown).toContainText("CS fundamentals: 2 correct, 1 incorrect, 0 unanswered");

    // Reload preserves score and per-track breakdown (1 + 2 = 3)
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your score · 3 / 6" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Per-track breakdown" })).toContainText(
      "Aptitude: 1 correct, 1 incorrect, 1 unanswered",
    );
    await expect(page.getByRole("list", { name: "Per-track breakdown" })).toContainText(
      "CS fundamentals: 2 correct, 1 incorrect, 0 unanswered",
    );

    // Retry missed questions preserves original score
    await page.getByRole("button", { name: "Retry 3 missed" }).click();
    await expect(page.getByRole("heading", { name: "Retrying missed questions" })).toBeVisible();
    await expect(page.getByText("Original score 3 / 6")).toBeVisible();
  });

  test("shows per-track breakdown when an active mock expires", async ({ page }) => {
    await page.goto("/mock");
    await page.getByRole("button", { name: "Begin mock" }).click();

    // Force session end to the past in sessionStorage and reload to trigger expiry
    const updated = await page.evaluate(() => {
      const raw = sessionStorage.getItem("openflow.mock.v1");
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      parsed.end = Date.now() - 1000;
      sessionStorage.setItem("openflow.mock.v1", JSON.stringify(parsed));
      return true;
    });
    expect(updated).toBe(true);
    await page.reload();

    const breakdown = page.getByRole("list", { name: "Per-track breakdown" });
    await expect(breakdown).toBeVisible();
    await expect(breakdown).toContainText("Aptitude: 0 correct, 0 incorrect, 3 unanswered");
    await expect(breakdown).toContainText("CS fundamentals: 0 correct, 0 incorrect, 3 unanswered");
  });
});
