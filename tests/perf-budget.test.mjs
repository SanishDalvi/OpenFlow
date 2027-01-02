
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const routes = [
    "/dashboard",
    "/mock",
    "/practice/pair-budget",
];

const mode = {
    throttle: { cpuSlowdown: 1, network: "unthrottled" },
    viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
    cache: "disabled through CDP Network.setCacheDisabled, fresh browser context per run",
};

function fixtures() {
    return {
        report: {
            ...structuredClone(mode),
            results: routes.map((route) => ({
                route,
                runs: 5,
                status: 200,
                median: {
                    jsBytes: 100000,
                    requests: 30,
                },
                samples: Array.from({ length: 5 }, () => ({
                    status: 200,
                    jsBytes: 100000,
                    requests: 30,
                })),
            })),
        },
        budgets: {
            schemaVersion: 1,
            mode: structuredClone(mode),
            routes: Object.fromEntries(
                routes.map((route) => [
                    route,
                    { jsBytes: 110000, requests: 33 },
                ]),
            ),
        },
    };
}

function run(report, budgets) {
    const dir = mkdtempSync(path.join(tmpdir(), "openflow-perf-"));

    try {
        const reportFile = path.join(dir, "report.json");
        const budgetFile = path.join(dir, "budgets.json");

        writeFileSync(reportFile, JSON.stringify(report));
        writeFileSync(budgetFile, JSON.stringify(budgets));

        return spawnSync(
            process.execPath,
            [
                "scripts/compare-perf-budget.mjs",
                `--report=${reportFile}`,
                `--budgets=${budgetFile}`,
            ],
            { encoding: "utf8" },
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

test("passes when all route metrics fit the budgets", () => {
    const { report, budgets } = fixtures();
    const result = run(report, budgets);

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /All performance budgets passed/);
});

test("accepts values exactly at their budgets", () => {
    const { report, budgets } = fixtures();

    report.results[0].median = {
        jsBytes: 110000,
        requests: 33,
    };

    assert.equal(run(report, budgets).status, 0);
});

test("fails when JavaScript transfer exceeds its budget", () => {
    const { report, budgets } = fixtures();
    report.results[0].median.jsBytes = 110001;

    const result = run(report, budgets);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /FAIL/);
});

test("fails when requests exceed their budget", () => {
    const { report, budgets } = fixtures();
    report.results[1].median.requests = 34;

    assert.equal(run(report, budgets).status, 1);
});

test("rejects duplicate routes", () => {
    const { report, budgets } = fixtures();
    report.results[1].route = "/dashboard";

    const result = run(report, budgets);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Duplicate route/);
});

test("rejects missing routes", () => {
    const { report, budgets } = fixtures();
    report.results.pop();

    const result = run(report, budgets);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Missing required route/);
});

test("rejects incompatible throttle modes", () => {
    const { report, budgets } = fixtures();
    report.throttle = {
        cpuSlowdown: 4,
        network: "Slow 4G",
    };

    const result = run(report, budgets);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Incompatible measurement modes/);
});

test("rejects incompatible viewport modes", () => {
    const { report, budgets } = fixtures();
    report.viewport.width = 375;

    assert.equal(run(report, budgets).status, 1);
});

test("rejects malformed median values", () => {
    const { report, budgets } = fixtures();
    report.results[0].median.jsBytes = -1;

    const result = run(report, budgets);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid median.jsBytes/);
});

test("rejects malformed budget configurations", () => {
    const { report, budgets } = fixtures();
    delete budgets.routes["/mock"];

    assert.equal(run(report, budgets).status, 1);
});

test("rejects unsupported budget versions", () => {
    const { report, budgets } = fixtures();
    budgets.schemaVersion = 99;

    assert.equal(run(report, budgets).status, 1);
});

test("rejects unsuccessful route HTTP status", () => {
  const { report, budgets } = fixtures();

  report.results[0].status = 500;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsuccessful HTTP status/);
});

test("rejects a failed later sample", () => {
  const { report, budgets } = fixtures();

  // The route summary remains successful.
  // Only the third measurement failed.
  report.results[0].samples[2].status = 500;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /Unsuccessful HTTP status in samples/,
  );
});

test("rejects mismatched sample count", () => {
  const { report, budgets } = fixtures();

  report.results[0].samples.pop();

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid samples/);
});

test("rejects missing sample status", () => {
  const { report, budgets } = fixtures();

  delete report.results[0].samples[1].status;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /Unsuccessful HTTP status in samples/,
  );
});

test("rejects negative JavaScript bytes in an individual sample", () => {
  const { report, budgets } = fixtures();

  report.results[0].samples[2].jsBytes = -1;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid sample.jsBytes/);
});

test("rejects negative request counts in an individual sample", () => {
  const { report, budgets } = fixtures();

  report.results[1].samples[3].requests = -1;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid sample.requests/);
});

test("rejects missing individual sample metrics", () => {
  for (const field of ["jsBytes", "requests"]) {
    const { report, budgets } = fixtures();

    delete report.results[0].samples[1][field];

    const result = run(report, budgets);

    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      new RegExp(`Invalid sample\\.${field}`),
    );
  }
});

test("rejects non-integer individual sample metrics", () => {
  for (const field of ["jsBytes", "requests"]) {
    const { report, budgets } = fixtures();
    report.results[0].samples[1][field] = 2.5;

    const result = run(report, budgets);

    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      new RegExp(`Invalid sample\\.${field} for /dashboard`),
    );
  }
});

test("reports the field and route for an invalid request median", () => {
  const { report, budgets } = fixtures();
  report.results[0].median.requests = -1;

  const result = run(report, budgets);

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /Invalid median\.requests for \/dashboard/,
  );
});

test("accepts half-integer request medians from even run counts", () => {
  const { report, budgets } = fixtures();
  const route = report.results[0];

  route.runs = 4;
  route.samples = Array.from({ length: 4 }, (_, index) => ({
    status: 200,
    jsBytes: 100000,
    requests: index < 2 ? 30 : 31,
  }));
  route.median.requests = 30.5;

  const result = run(report, budgets);

  assert.equal(result.status, 0, result.stderr);
});
