import { expect, test } from "@playwright/test";
import { catalog, isDrill, quizzes } from "../../lib/catalog";

const drill = catalog.find(q => isDrill(q))!;
const quiz = quizzes[0];
const wrong = (quiz.answer + 1) % quiz.options.length;

test("dashboard shows real guest progress and preserves practice filters", async ({ page }) => {
  await page.addInitScript(({ drillId, quizId, wrong }) => {
    localStorage.setItem("openflow.practice.v2.answer:" + drillId, "true");
    localStorage.setItem("openflow.practice.v2.answer:" + quizId, String(wrong));
  }, { drillId: drill.id, quizId: quiz.id, wrong });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole("heading", { name: "Your dashboard" })).toBeVisible();
  const stats = page.getByRole("region", { name: "Practice snapshot" });
  await expect(stats.getByRole("progressbar", { name: "Exercises solved" })).toHaveAttribute("value", "1");
  await expect(stats.getByText("2 attempted · Includes self-assessed drills")).toBeVisible();
  await expect(stats.getByText("Answer at least 5 quizzes (1 recorded)")).toBeVisible();
  const quizTrack = page.getByRole("region", { name: "Your learning tracks" }).getByRole("article").filter({ has: page.getByRole("heading", { name: quiz.track, exact: true }) });
  await expect(quizTrack.getByRole("link", { name: "Review " + quiz.title })).toHaveAttribute("href", "/practice/" + quiz.id);
  await stats.getByRole("link", { name: "Review missed quizzes" }).click();
  await expect(page).toHaveURL(/\/dashboard\?missed=1$/);
  await expect(page.getByRole("heading", { name: "Practice library" })).toBeVisible();
});

test("dashboard mission can be paused, resumed, advanced and finished on dashboard", async ({ page }) => {
  // Five known, due quizzes make the mission order and each real submission deterministic.
  await page.clock.setFixedTime(new Date(2026, 11, 23, 12));
  const due = quizzes.slice(-5);
  await page.goto("/overview");
  await page.evaluate(ids => localStorage.setItem("openflow.study.review-queue.v1",
    JSON.stringify(ids.map(id => ({ id, dueDate: "2026-01-01", streak: 0 })))), due.map(q => q.id));
  await page.reload();
  const mission = page.getByRole("region", { name: "Personalised daily mission" });
  await mission.getByRole("combobox").selectOption("5");
  await mission.getByRole("button", { name: "Start mission" }).click();
  for (const [index, item] of due.entries()) {
    await expect(page).toHaveURL(/\/practice\/[^?]+\?mission=.*&from=overview$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.title);
    if (index === 1) {
      const exercise = page.url();
      await page.getByRole("link", { name: "Pause mission" }).click();
      await expect(page).toHaveURL(/\/overview#daily-mission-title$/);
      await expect(mission.getByText(/1 \/ 5 today/)).toBeVisible();
      await mission.getByRole("button", { name: "Resume mission" }).click();
      await expect(page).toHaveURL(exercise);
    }
    const advance = page.getByRole("button", { name: index === due.length - 1 ? "Finish mission" : "Next in mission" });
    await expect(advance).toBeDisabled();
    await page.getByRole("radio", { name: item.options[item.answer], exact: true }).check();
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(advance).toBeEnabled();
    await advance.click();
  }
  await expect(page).toHaveURL(/\/overview#daily-mission-title$/);
  await expect(mission.getByText(/Mission complete\./)).toBeVisible();
  await page.reload();
  await expect(mission.getByText(/5 \/ 5 today · Missions completed in the last 7 days · 1/)).toBeVisible();
  await expect(mission.getByRole("button", { name: "Start mission" })).toHaveCount(0);
});

test("dashboard fits a small phone and a desktop without horizontal overflow", async ({ page }) => {
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/overview");
    await expect(page.getByRole("button", { name: "Start mission" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await page.getByRole("button", { name: "Start mission" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test("quiz accuracy uses latest valid answers and ignores drills", async ({ page }) => {
  const answers = quizzes.slice(0, 5).map((q, index) => [q.id, index === 0 ? wrong : q.answer] as const);
  await page.addInitScript(({ rows, drillId }) => {
    for (const [id, value] of rows) localStorage.setItem("openflow.practice.v2.answer:" + id, String(value));
    localStorage.setItem("openflow.practice.v2.answer:" + drillId, "true");
  }, { rows: answers, drillId: drill.id });
  await page.goto("/overview");
  const stats = page.getByRole("region", { name: "Practice snapshot" });
  await expect(stats.getByRole("progressbar", { name: "Exercises solved" })).toHaveAttribute("value", "5");
  await expect(stats.getByText("6 attempted · Includes self-assessed drills")).toBeVisible();
  await expect(stats.getByText("80%", { exact: true })).toBeVisible();
  await expect(stats.getByText("Based on 5 latest saved quiz answers")).toBeVisible();
});
