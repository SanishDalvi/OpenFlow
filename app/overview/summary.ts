import { catalog, isDrill, tracks } from "@/lib/catalog";
import { practiceState, type PracticeAnswers } from "@/lib/learning-insights";

// A snapshot of the latest saved practice answers, not historical attempts.
export function summarizeProgress(answers: PracticeAnswers) {
  const items = catalog.map(question => ({ question, state: practiceState(question, answers) }));
  const solved = items.filter(item => item.state === "solved").length;
  const attempted = items.filter(item => item.state !== "new").length;
  const answeredQuizzes = items.filter(item => !isDrill(item.question) && item.state !== "new");
  const missed = answeredQuizzes.filter(item => item.state === "review").length;
  return {
    total: items.length,
    solved,
    attempted,
    missed,
    quizCount: answeredQuizzes.length,
    quizAccuracy: answeredQuizzes.length >= 5
      ? Math.round((answeredQuizzes.length - missed) / answeredQuizzes.length * 100)
      : null,
    tracks: tracks.map(track => {
      const group = items.filter(item => item.question.track === track);
      const next = group.find(item => item.state === "review") ?? group.find(item => item.state === "new");
      return { track, total: group.length, solved: group.filter(item => item.state === "solved").length, next };
    }),
  };
}
