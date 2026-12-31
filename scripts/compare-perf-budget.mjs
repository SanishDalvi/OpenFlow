import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

const REQUIRED_ROUTES = [
  "/dashboard",
  "/mock",
  "/practice/pair-budget",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonnegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function readOptions(args) {
  const options = {
    report: "docs/performance/baseline.json",
    budgets: "docs/performance/budgets.json",
  };

  for (const arg of args) {
    if (arg === "--help") {
      options.help = true;
      continue;
    }

    const match = /^--(report|budgets)=(.+)$/.exec(arg);
    if (!match) throw new Error(`Unknown or invalid option: ${arg}`);
    options[match[1]] = match[2];
  }

  return options;
}

async function loadJSON(filename) {
  let content;
  try {
    content = await readFile(filename, "utf8");
    return JSON.parse(content);
  } catch (error) {
    throw new Error(`Cannot read JSON from ${filename}: ${error.message}`);
  }
}

function validateMode(mode, label) {
  assert(object(mode), `${label}: missing measurement mode`);
  assert(object(mode.throttle), `${label}: invalid throttle configuration`);
  assert(
    Number.isFinite(mode.throttle.cpuSlowdown) &&
      mode.throttle.cpuSlowdown > 0 &&
      typeof mode.throttle.network === "string" &&
      mode.throttle.network.length > 0,
    `${label}: invalid throttle configuration`,
  );
  assert(object(mode.viewport), `${label}: invalid viewport`);
  for (const field of ["width", "height", "deviceScaleFactor"]) {
    assert(
      Number.isFinite(mode.viewport[field]) && mode.viewport[field] > 0,
      `${label}: invalid viewport.${field}`,
    );
  }
  assert(
    typeof mode.cache === "string" && mode.cache.length > 0,
    `${label}: invalid cache mode`,
  );
}

function validateBudgets(budgets) {
  assert(object(budgets), "Budget configuration must be an object");
  assert(budgets.schemaVersion === 1, "Unsupported budget schema version");
  validateMode(budgets.mode, "Budget configuration");

  assert(object(budgets.routes), "Missing route budgets");

  const names = Object.keys(budgets.routes);
  assert(
    names.length === REQUIRED_ROUTES.length &&
      REQUIRED_ROUTES.every((route) => names.includes(route)),
    "Budget configuration must contain exactly the three required routes",
  );

  for (const route of REQUIRED_ROUTES) {
    const limits = budgets.routes[route];
    assert(object(limits), `Invalid budget for ${route}`);
    assert(
      nonnegativeInteger(limits.jsBytes) &&
        nonnegativeInteger(limits.requests),
      `Invalid JS/request budget for ${route}`,
    );
  }
}

function validateReport(report) {
  assert(object(report), "Performance report must be an object");
  validateMode(
    {
      throttle: report.throttle,
      viewport: report.viewport,
      cache: report.cache,
    },
    "Report",
  );

  assert(Array.isArray(report.results), "Missing results array");

  const seen = new Set();

  for (const result of report.results) {
    assert(object(result), "Invalid route result");
    assert(
      typeof result.route === "string" && result.route.startsWith("/"),
      "Invalid route identifier",
    );
    assert(!seen.has(result.route), `Duplicate route: ${result.route}`);
    seen.add(result.route);

    assert(object(result.median), `Missing median for ${result.route}`);
    assert(
      nonnegativeInteger(result.median.jsBytes),
      `Invalid median.jsBytes for ${result.route}`,
    );
    assert(
        Number.isFinite(result.median.requests) &&
            result.median.requests >= 0 &&
            Number.isSafeInteger(result.median.requests * 2),
        `Invalid median.requests for ${result.route}`,
    );
    assert(
      Number.isSafeInteger(result.runs) && result.runs > 0,
      `Invalid run count for ${result.route}`,
    );
    assert(
      Number.isInteger(result.status) &&
        result.status >= 200 &&
        result.status < 300,
      `Unsuccessful HTTP status for ${result.route}`,
    );

    assert(
      Array.isArray(result.samples) &&
        result.samples.length === result.runs,
      `Invalid samples for ${result.route}`,
    );

    for (const sample of result.samples) {
    assert(
        object(sample) &&
        Number.isInteger(sample.status) &&
        sample.status >= 200 &&
        sample.status < 300,
        `Unsuccessful HTTP status in samples for ${result.route}`,
    );

    assert(
        nonnegativeInteger(sample.jsBytes),
        `Invalid sample.jsBytes for ${result.route}`,
    );

    assert(
        nonnegativeInteger(sample.requests),
        `Invalid sample.requests for ${result.route}`,
    );
    }
  }

  for (const route of REQUIRED_ROUTES) {
    assert(seen.has(route), `Missing required route: ${route}`);
  }

  assert(
    seen.size === REQUIRED_ROUTES.length,
    "Report contains unexpected routes",
  );
}

function compare(report, budgets) {
  validateBudgets(budgets);
  validateReport(report);

  const reportMode = {
    throttle: report.throttle,
    viewport: report.viewport,
    cache: report.cache,
  };

  assert(
    isDeepStrictEqual(reportMode, budgets.mode),
    "Incompatible measurement modes: throttle, viewport or cache differs",
  );

  const results = new Map(report.results.map((item) => [item.route, item]));
  let failed = false;

  console.log("| Route | Metric | Actual | Budget | Status |");
  console.log("| --- | --- | ---: | ---: | --- |");

  for (const route of REQUIRED_ROUTES) {
    const actual = results.get(route).median;
    const limit = budgets.routes[route];

    for (const [metric, label] of [
      ["jsBytes", "JS bytes"],
      ["requests", "Requests"],
    ]) {
      const passed = actual[metric] <= limit[metric];
      if (!passed) failed = true;

      console.log(
        `| ${route} | ${label} | ${actual[metric]} | ` +
          `${limit[metric]} | ${passed ? "PASS" : "FAIL"} |`,
      );
    }
  }

  if (failed) {
    console.error("Performance budget exceeded.");
    process.exitCode = 1;
  } else {
    console.log("All performance budgets passed.");
  }
}

async function main() {
  const options = readOptions(process.argv.slice(2));

  if (options.help) {
    console.log(
      "Usage: node scripts/compare-perf-budget.mjs " +
        "[--report=report.json] [--budgets=budgets.json]",
    );
    return;
  }

  const report = await loadJSON(options.report);
  const budgets = await loadJSON(options.budgets);
  compare(report, budgets);
}

main().catch((error) => {
  console.error(`perf-budget failed: ${error.message}`);
  process.exitCode = 1;
});
