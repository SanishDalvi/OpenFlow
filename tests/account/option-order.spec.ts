import { expect, test } from "@playwright/test";
import { quizzes } from "../../lib/catalog";
import { orderedOptions } from "../../lib/option-order";

test("failed account retry keeps the displayed answer order; successful clear renews it", async ({ page }) => {
  const q = quizzes[0];
  const key = "openflow.option-order.v1.practice:" + q.id;
  let answer: number | undefined = q.answer;
  let fail = true;
  await page.addInitScript(({ key }) => sessionStorage.setItem(key, "0"), { key });
  await page.route("**/fixture-study", route => route.fulfill({ json: { data: [] } }));
  await page.route("**/fixture-evidence", route => route.fulfill({ json: [] }));
  await page.route("**/fixture-reviews", async route => {
    const input = route.request().postDataJSON();
    if (input.answers) return route.fulfill({ json: { data: answer === undefined ? [] : [{ exercise_id: q.id, answer }] } });
    if (input.delete) {
      expect(input.delete).toEqual({ learner_id: "learner-1", exercise_id: q.id });
      if (fail) return route.fulfill({ json: { error: { message: "unavailable" } } });
      answer = undefined;
      return route.fulfill({ json: { error: null } });
    }
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto("/practice/" + q.id + "?signed-in");
  const retry = page.getByRole("button", { name: "Try again" });
  const labels = page.locator("fieldset label");
  await expect(retry).toBeEnabled();
  const original = orderedOptions(q.options, 0, q.id).map(item => item.text);
  await expect(labels).toHaveText(original);
  await page.evaluate(() => { Math.random = () => 0.25; });
  await retry.click();
  await expect(page.getByText("Could not save this answer. Please try again.")).toBeVisible();
  await expect(retry).toBeEnabled();
  await expect(labels).toHaveText(original);
  expect(await page.evaluate(key => sessionStorage.getItem(key), key)).toBe("0");
  fail = false;
  await retry.click();
  await expect(page.getByRole("radio", { name: q.options[q.answer], exact: true })).toBeEnabled();
  const seed = 2 ** 30;
  await expect(labels).toHaveText(orderedOptions(q.options, seed, q.id).map(item => item.text));
  expect(await page.evaluate(key => sessionStorage.getItem(key), key)).toBe(String(seed));
  await expect(retry).toHaveCount(0);
});
