import bank from "../generated/assessment.json";

export type AssessmentQuestion = Omit<(typeof bank)[number], "level"> & { level: "Easy" | "Medium" | "Hard" };
export const assessmentCatalog = bank as AssessmentQuestion[];
const byId = new Map(assessmentCatalog.map(q => [q.id, q]));

// Fail the build/test rather than silently shorten or misgrade a fixed set.
export function getAssessmentQuestion(id: string): AssessmentQuestion {
  const question = byId.get(id);
  if (!question) throw new Error("Unknown assessment question: " + id);
  return question;
}
