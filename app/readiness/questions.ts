// Ordered IDs are stable for active attempts and saved roadmap evidence.
export const readinessSetVersion = 1;
type Topic = { name: string; task: string; items: string[] };
type Section = { name: string; minutes: number; track: string; topics: Topic[] };

export const sections: Section[] = [
  { name: "DSA concepts", minutes: 10, track: "dsa", topics: [
    { name: "Search and arrays", task: "Trace binary search on an even-length array and check a missing target.", items: [
      "readiness-binary-search-precondition",
      "readiness-binary-search-halving-count",
      "readiness-prefix-sum-range",
    ] },
    { name: "Graph traversal", task: "Draw a cyclic graph and trace the BFS queue from one vertex.", items: [
      "readiness-unweighted-graph-traversal",
      "readiness-bfs-discovery",
    ] },
  ] },
  { name: "Quantitative aptitude", minutes: 10, track: "aptitude", topics: [
    { name: "Percentages", task: "Solve two successive percentage changes using multipliers.", items: [
      "readiness-successive-fee-changes",
      "readiness-open-ticket-percentage",
      "readiness-original-bag-price",
    ] },
    { name: "Ratios and averages", task: "Practise a weighted average and one ratio split.", items: [
      "readiness-ratio-split",
      "readiness-updated-mean",
      "readiness-combined-mean",
    ] },
    { name: "Rates and work", task: "Convert times to hours and add individual work rates before solving.", items: [
      "readiness-cyclist-speed",
      "readiness-combined-pump-rates",
      "readiness-crossing-a-bridge",
      "readiness-machine-production-rate",
    ] },
  ] },
  { name: "Logical reasoning", minutes: 5, track: "aptitude", topics: [
    { name: "Deduction", task: "Draw sets and test whether each conclusion must hold.", items: [
      "readiness-deductive-conclusion",
      "readiness-contrapositive-reasoning",
      "readiness-disjoint-sets",
    ] },
    { name: "Ordering", task: "Write each ordering rule as an arrow and check the resulting sequence.", items: [
      "readiness-ordering-constraints",
      "readiness-queue-position",
    ] },
  ] },
  { name: "CS fundamentals", minutes: 10, track: "cs-fundamentals", topics: [
    { name: "Databases", task: "Trace a LEFT JOIN with unmatched rows and compare COUNT variants.", items: [
      "readiness-left-join-semantics",
      "readiness-count-non-null-values",
      "readiness-transaction-atomicity",
    ] },
    { name: "Operating systems", task: "Compare process and thread memory, then trace a round-robin schedule.", items: [
      "readiness-thread-memory",
      "readiness-round-robin-scheduling",
      "readiness-page-fault",
    ] },
    { name: "Networking", task: "Explain DNS lookup and contrast TCP with UDP.", items: [
      "readiness-dns-resolution",
      "readiness-reliable-transport",
    ] },
    { name: "Object-oriented programming", task: "Write a class with private state and override one method in a subclass.", items: [
      "readiness-encapsulation",
      "readiness-dynamic-dispatch",
    ] },
  ] },
];
