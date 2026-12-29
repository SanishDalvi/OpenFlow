import { expect, test } from "@playwright/test";
import { catalog, getExerciseById, quizzes } from "../../lib/catalog";
import { assessmentCatalog, getAssessmentQuestion } from "../../lib/assessment-catalog";
import { guides } from "../../app/companies/guides";
import { sections } from "../../app/readiness/questions";
import { conceptIds, pool } from "../../app/topic-tests/pool";

test("all timed set IDs resolve and are separate from practice progress", () => {
  const readiness = sections.flatMap(s => s.topics.flatMap(t => t.items));
  const company = guides.flatMap(g => g.questionIds);
  const ids = [...readiness, ...company, ...conceptIds];
  expect(readiness).toHaveLength(30);
  expect(company).toHaveLength(16);
  expect(conceptIds).toHaveLength(12);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(assessmentCatalog.map(q => q.id))).toEqual(new Set(ids));
  for (const id of ids) {
    expect(getAssessmentQuestion(id).visibility).toBe("assessment");
    expect(getExerciseById(id)).toBeUndefined();
  }
  expect(catalog.every(q => q.visibility === "practice")).toBe(true);
  expect(pool.map(q => q.id)).toEqual([...quizzes.map(q => q.id), ...conceptIds]);
  expect(() => getAssessmentQuestion("missing-assessment-id")).toThrow();
});

test("assessment-only questions are not practice routes", async ({ page }) => {
  const response = await page.goto("/practice/concept-index");
  expect(response?.status()).toBe(404);
});
