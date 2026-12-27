import { expect, test } from "@playwright/test";
import { quizzes } from "../../lib/catalog";
import { orderedOptions, validOptionSeed } from "../../lib/option-order";

test("all 24 permutations preserve canonical answer identity, including legacy attempts", () => {
  const options = Object.freeze(["A", "B", "C", "D"]);
  const permutations = new Set<string>();
  for (let seed = 0; seed < 256; seed++) {
    const order = orderedOptions(options, seed, "example");
    const indices = order.map(item => item.index);
    permutations.add(indices.join(","));
    expect([...indices].sort()).toEqual([0, 1, 2, 3]);
    expect(orderedOptions(options, seed, "example")).toEqual(order);
    for (const correct of [0, 1, 2, 3]) {
      const displayed = order.find(item => item.text === options[correct])!;
      expect(displayed.index).toBe(correct);
      expect(order.filter(item => item.index === correct)).toHaveLength(1);
    }
  }
  expect(permutations.size).toBe(24);
  expect(orderedOptions(options).map(item => item.text)).toEqual(options);
  for (const invalid of [null, "0", -1, 2 ** 32, 0.5, Infinity, NaN]) {
    expect(validOptionSeed(invalid)).toBe(false);
  }
  expect(validOptionSeed(0)).toBe(true);
  expect(validOptionSeed(0xffffffff)).toBe(true);
  expect(validOptionSeed(undefined)).toBe(true);
});

test("single practice keeps the original answer index after shuffle and reload", async ({ page }) => {
  const q = quizzes[0];
  const key = "openflow.option-order.v1.practice:" + q.id;
  let seed = 0;
  while (orderedOptions(q.options, seed, q.id)[q.answer].index === q.answer) seed++;
  const order = orderedOptions(q.options, seed, q.id).map(item => item.text);
  await page.addInitScript(({ key, seed }) => {
    if (sessionStorage.getItem(key) === null) sessionStorage.setItem(key, String(seed));
  }, { key, seed });
  await page.goto("/practice/" + q.id);
  await expect(page.locator("fieldset label")).toHaveText(order);
  const correct = page.getByRole("radio", { name: q.options[q.answer], exact: true });
  await correct.check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("heading", { name: "Correct", exact: true })).toBeVisible();
  expect(await page.evaluate(id => localStorage.getItem("openflow.practice.v2.answer:" + id), q.id)).toBe(String(q.answer));
  await page.reload();
  await expect(correct).toBeChecked();
  await expect(page.locator("fieldset label")).toHaveText(order);
  // Control the RNG so this assertion cannot fail because of a random collision.
  await page.evaluate(() => { Math.random = () => 0.25; });
  await page.getByRole("button", { name: "Try again" }).click();
  const renewed = 2 ** 30;
  await expect(page.locator("fieldset label")).toHaveText(orderedOptions(q.options, renewed, q.id).map(item => item.text));
  expect(await page.evaluate(key => sessionStorage.getItem(key), key)).toBe(String(renewed));
  await expect(correct).not.toBeChecked();
});

test("practice remains usable when tab storage is blocked", async ({ page }) => {
  const q = quizzes[0];
  await page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });
  });
  await page.goto("/practice/" + q.id);
  await page.getByRole("radio", { name: q.options[q.answer], exact: true }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("heading", { name: "Correct", exact: true })).toBeVisible();
});

test("mock and retry order survive reload without replacing canonical answers or score", async ({ page }) => {
  await page.goto("/mock");
  await page.getByRole("button", { name: "Begin mock" }).click();
  const first = page.locator("#mock-question-1");
  await expect(first.getByRole("radio").first()).toBeVisible();
  const snapshot = await page.evaluate(() => JSON.parse(sessionStorage.getItem("openflow.mock.v1")!));
  expect(typeof snapshot.optionSeed).toBe("number");
  const q = quizzes.find(q => q.id === snapshot.ids[0])!;
  const order = orderedOptions(q.options, snapshot.optionSeed, q.id).map(item => item.text);
  await expect(first.locator("label")).toHaveText(order);
  const correct = first.getByRole("radio", { name: q.options[q.answer], exact: true });
  await correct.check();
  await page.reload();
  await expect(correct).toBeChecked();
  await expect(first.locator("label")).toHaveText(order);
  const restored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("openflow.mock.v1")!));
  expect(restored.end).toBe(snapshot.end);
  expect(restored.optionSeed).toBe(snapshot.optionSeed);
  expect(restored.answers[q.id]).toBe(q.answer);
  await page.getByRole("button", { name: "Finish and review" }).click();
  await expect(page.getByRole("heading", { name: "Your score · 1 / 6" })).toBeVisible();
  await page.getByRole("button", { name: "Retry 5 missed" }).click();
  const missed = quizzes.find(q => q.id === snapshot.ids[1])!;
  const retryItem = page.locator(".mock-item").filter({ has: page.getByRole("heading", { level: 3, name: missed.title, exact: true }) });
  await expect(retryItem.getByRole("radio").first()).toBeVisible();
  const retry = await page.evaluate(() => JSON.parse(sessionStorage.getItem("openflow.mock.v1.retry")!));
  expect(typeof retry.optionSeed).toBe("number");
  const retryOrder = orderedOptions(missed.options, retry.optionSeed, missed.id).map(item => item.text);
  await expect(retryItem.locator("label")).toHaveText(retryOrder);
  await page.reload();
  await expect(retryItem.locator("label")).toHaveText(retryOrder);
  // Correct retries retire the radio immediately; assert the resulting queue, not checked state.
  await retryItem.getByRole("radio", { name: missed.options[missed.answer], exact: true }).click();
  await expect(page.getByText("4 questions left in the queue.")).toBeVisible();
  expect(await page.evaluate(id => JSON.parse(sessionStorage.getItem("openflow.mock.v1.retry")!).answers[id], missed.id)).toBe(missed.answer);
  await expect(page.getByRole("heading", { name: "Your score · 1 / 6" })).toBeVisible();
});
