export const companySetVersion = 1;
export type Guide = {
  slug: string;
  name: string;
  focus: string;
  scope: string;
  source: string;
  url: string;
  exercises: string[];
  questionIds: string[];
  interview: string;
  checklist: string[];
};

// Keep programme facts separate from OpenFlow's own exercises and timings.
// Bump the round storage version if questions or their order change.
export const guides: Guide[] = [
  {
    slug: "tcs", name: "TCS", focus: "Numerical reasoning and coding",
    scope: "The All India NQT notice for graduates of 2024–26 describes Foundation and Advanced sections. The Advanced section includes coding and is required for Digital or Prime consideration. Check your own batch notice before applying.",
    source: "TCS All India NQT notice",
    url: "https://www.tcs.com/careers/india/tcs-all-india-nqt-hiring",
    exercises: ["successive-percentage-change", "joint-work", "seat-order", "meridian-passage-inference", "move-zeros-to-end", "prefix-sum-range-queries"],
    questionIds: [
      "company-tcs-factory-output",
      "company-tcs-scanner-work-rates",
      "company-tcs-shortlisted-applicants",
      "company-tcs-sum-unique-values",
    ],
    interview: "How would you answer 100,000 range-sum queries on a fixed array?",
    checklist: ["Define the prefix array and show a boundary case.", "Compare preprocessing time, query time and memory.", "Explain what changes if the array is updated."],
  },
  {
    slug: "infosys", name: "Infosys", focus: "Algorithms and edge cases",
    scope: "HackWithInfy 2026 is an Infosys coding competition. This guide focuses on algorithm practice for that programme. Other Infosys recruitment routes can use different assessments.",
    source: "Infosys HackWithInfy",
    url: "https://www.infosys.com/careers/hackwithinfy.html",
    exercises: ["pair-budget", "first-slot", "peak-window", "team-hops", "course-prerequisite-cycle", "minimum-batch-merge-cost"],
    questionIds: [
      "company-infosys-maximum-window-sum",
      "company-infosys-first-qualifying-index",
      "company-infosys-minimum-directed-path",
      "company-infosys-minimum-merge-cost",
    ],
    interview: "A course planner must reject cyclic prerequisites. Explain how you would implement and test it.",
    checklist: ["Define vertices and edge direction.", "Trace a cycle and a disconnected example.", "State the time and auxiliary space bounds."],
  },
  {
    slug: "accenture", name: "Accenture", focus: "Applied logic and debugging",
    scope: "Accenture describes technical assessments involving problem solving, logical reasoning and practical technical skills. The work depends on the role and experience level.",
    source: "Accenture recruitment FAQ",
    url: "https://www.accenture.com/in-en/careers/explore-careers/area-of-interest/journey-to-accenture",
    exercises: ["inference", "first-unique-character", "review-brackets", "sql-join", "http-401-vs-403", "git-merge"],
    questionIds: [
      "company-accenture-build-approval-condition",
      "company-accenture-distinct-request-ids",
      "company-accenture-left-join-row-count",
      "company-accenture-forbidden-response",
    ],
    interview: "A client sees duplicate orders after a network timeout. How would you investigate and prevent repeats?",
    checklist: ["Trace one request across client and server logs.", "Explain how a stable request ID can prevent duplicate work.", "Design a test for two simultaneous retries."],
  },
  {
    slug: "capgemini", name: "Capgemini", focus: "Code tracing and project interviews",
    scope: "Capgemini India explains that interview rounds and assessment types vary with the role and experience level. Use your job description to choose which project examples to prepare.",
    source: "Capgemini India interview guidance",
    url: "https://www.capgemini.com/in-en/careers/join-capgemini/interview-tips/",
    exercises: ["average-score", "order-count", "recursive-digit-sum", "oop-dispatch", "tcp-stream", "db-atomicity"],
    questionIds: [
      "company-capgemini-repeated-arithmetic-trace",
      "company-capgemini-overridden-method-dispatch",
      "company-capgemini-atomic-transfer",
      "company-capgemini-missing-response-time",
    ],
    interview: "Describe a bug you personally fixed and explain the impact to a nontechnical teammate.",
    checklist: ["State the user-visible problem.", "Separate your contribution from the team's work.", "Show the regression test or measurement that verified the fix."],
  },
];
