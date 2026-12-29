import { quizzes } from "@/lib/catalog";
import { getAssessmentQuestion } from "@/lib/assessment-catalog";

export const levels = ["Easy", "Medium", "Hard"] as const;
export type Level = typeof levels[number];
export type Item = {
  id: string; track: string; topic: string; level: Level; visibility: string;
  prompt: string; options: string[]; answer: number; explanation: string;
};

// Keep the concept order stable; new concepts must be explicitly included.
export const topicTestSetVersion = 2;
export const conceptIds = [
  "concept-index",
  "concept-lower",
  "concept-subarray",
  "concept-fifo",
  "concept-trace",
  "concept-amortized",
  "concept-leaf",
  "concept-bfs",
  "concept-topo",
  "concept-linear",
  "concept-doubling",
  "concept-recurrence"
];
export const pool: Item[] = [
  ...quizzes.map(q => ({ ...q, level: q.level as Level })),
  ...conceptIds.map(getAssessmentQuestion),
];
export const byId = new Map(pool.map(q => [q.id, q]));
export const topicOf = (q: Item) => q.track + " · " + q.topic;
