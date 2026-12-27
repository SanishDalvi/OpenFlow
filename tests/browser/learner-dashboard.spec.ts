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

test("mission started on dashboard can be paused and resumed there", async ({ page }) => {
  await page.goto("/overview");
  const mission = page.getByRole("region", { name: "Personalised daily mission" });
  await mission.getByRole("combobox").selectOption("5");
  await mission.getByRole("button", { name: "Start mission" }).click();
  await expect(page).toHaveURL(/\/practice\/[^?]+\?mission=.*&from=overview$/);
  const exercise = page.url();
  await page.getByRole("link", { name: "Pause mission" }).click();
  await expect(page).toHaveURL(/\/overview#daily-mission-title$/);
  await expect(mission.getByText(/0 \/ 5 today/)).toBeVisible();
  await mission.getByRole("button", { name: "Resume mission" }).click();
  await expect(page).toHaveURL(exercise);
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
  await page.addInitScript(rows => {
    for (const [id, value] of rows) localStorage.setItem("openflow.practice.v2.answer:" + id, String(value));
  }, answers);
  await page.goto("/overview");
  const stats = page.getByRole("region", { name: "Practice snapshot" });
  await expect(stats.getByText("80%", { exact: true })).toBeVisible();
  await expect(stats.getByText("Based on 5 latest saved quiz answers")).toBeVisible();
});
