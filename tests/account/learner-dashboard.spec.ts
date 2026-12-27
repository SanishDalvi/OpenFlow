import { expect, test } from "@playwright/test";
import { catalog, isDrill, quizzes } from "../../lib/catalog";

test("dashboard uses account answers, not this browser's guest progress; retries load errors", async ({ page }) => {
  const drill = catalog.find(q => isDrill(q))!;
  const quiz = quizzes[0];
  let fail = true;
  await page.addInitScript(id => {
    sessionStorage.setItem("fixture-session", "signed-in");
    localStorage.setItem("openflow.practice.v2.answer:" + id, "true");
  }, drill.id);
  await page.route("**/fixture-study", route => route.fulfill({ json: { data: [] } }));
  await page.route("**/fixture-reviews", route => {
    const input = route.request().postDataJSON();
    if (input.answers) return route.fulfill({ json: fail
      ? { data: null, error: { message: "unavailable" } }
      : { data: [{ exercise_id: quiz.id, answer: quiz.answer }] } });
    expect(input.where.learner_id).toBe("learner-1");
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto("/overview?signed-in");
  await expect(page.locator("main").getByRole("alert").filter({ hasText: "Could not load your saved progress" })).toBeVisible();
  const mission = page.getByRole("region", { name: "Personalised daily mission" });
  await expect(mission.getByText("Saved progress is unavailable. Retry progress above to continue your mission.")).toBeVisible();
  await expect(mission.getByText("Loading mission…")).toHaveCount(0);
  await expect(mission.getByRole("button", { name: "Start mission" })).toHaveCount(0);
  const stats = page.getByRole("region", { name: "Practice snapshot" });
  await expect(stats.getByRole("progressbar")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Retry progress" }).click();
  await expect(page.getByText("Account progress", { exact: true })).toBeVisible();
  await expect(stats.getByRole("progressbar", { name: "Exercises solved" })).toHaveAttribute("value", "1");
  await expect(stats.getByText("1 attempted · Includes self-assessed drills")).toBeVisible();
  await expect(mission.getByRole("button", { name: "Start mission" })).toBeVisible();
  await expect(mission.getByText("Saved progress is unavailable.", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry progress" })).toHaveCount(0);
  expect(await page.evaluate(id => localStorage.getItem("openflow.practice.v2.answer:" + id), drill.id)).toBe("true");
});
