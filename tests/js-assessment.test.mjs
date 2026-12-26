import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXIT_CODES, runAssessment } from '../scripts/run-js-assessment.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const FIXTURES = path.join(HERE, 'fixtures', 'js-assessment');
const RUNNER = path.join(ROOT, 'scripts', 'run-js-assessment.mjs');

test('passes pair-budget (array output shape) against published JSON examples', () => {
  const report = runAssessment({
    exerciseId: 'pair-budget',
    solutionPath: path.join(FIXTURES, 'pair-budget-pass.mjs'),
  });
  assert.equal(report.exitCode, EXIT_CODES.PASS);
  assert.equal(report.results.length, 3);
  assert.ok(report.results.every((r) => r.status === 'PASS'));
});

test('passes review-brackets (boolean output shape, CommonJS export) against published JSON examples', () => {
  const report = runAssessment({
    exerciseId: 'review-brackets',
    solutionPath: path.join(FIXTURES, 'review-brackets-pass.cjs'),
  });
  assert.equal(report.exitCode, EXIT_CODES.PASS);
  assert.equal(report.results.length, 4);
  assert.ok(report.results.every((r) => r.status === 'PASS'));
});

test('reports wrong output with failing exit code', () => {
  const report = runAssessment({
    exerciseId: 'pair-budget',
    solutionPath: path.join(FIXTURES, 'wrong-output.mjs'),
  });
  assert.equal(report.exitCode, EXIT_CODES.WRONG_OUTPUT);
  assert.equal(report.results[0].status, 'FAIL');
  assert.equal(report.results[2].status, 'PASS');
});

test('reports missing solve export with dedicated exit code', () => {
  const report = runAssessment({
    exerciseId: 'review-brackets',
    solutionPath: path.join(FIXTURES, 'missing-export.mjs'),
  });
  assert.equal(report.exitCode, EXIT_CODES.MISSING_EXPORT);
  assert.match(report.error, /solve/i);
});

test('reports runtime exception with failing exit code', () => {
  const report = runAssessment({
    exerciseId: 'pair-budget',
    solutionPath: path.join(FIXTURES, 'throws-error.mjs'),
  });
  assert.equal(report.exitCode, EXIT_CODES.RUNTIME_ERROR);
  assert.ok(report.results.every((r) => r.status === 'ERROR'));
  assert.match(report.results[0].error, /boom during evaluation/);
});

test('terminates hanging solution when timeout is exceeded', () => {
  const report = runAssessment({
    exerciseId: 'review-brackets',
    solutionPath: path.join(FIXTURES, 'infinite-loop.mjs'),
    timeoutMs: 150,
  });
  assert.equal(report.exitCode, EXIT_CODES.TIMEOUT);
  assert.match(report.error, /timed out after 150ms/i);
});

test('CLI exits non-zero for unsupported exercise and exits zero on passing fixture', () => {
  const bad = spawnSync(
    process.execPath,
    [RUNNER, '--exercise', 'unknown-drill', '--solution', path.join(FIXTURES, 'pair-budget-pass.mjs')],
    { encoding: 'utf8' }
  );
  assert.equal(bad.status, EXIT_CODES.USAGE_ERROR);

  const ok = spawnSync(
    process.execPath,
    [RUNNER, '--exercise', 'pair-budget', '--solution', path.join(FIXTURES, 'pair-budget-pass.mjs')],
    { encoding: 'utf8' }
  );
  assert.equal(ok.status, EXIT_CODES.PASS);
  assert.match(ok.stdout, /Summary: 3\/3 passed/);
});

function withTempSolution(filename, source, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-assess-test-'));
  const filePath = path.join(dir, filename);
  try {
    fs.writeFileSync(filePath, source, 'utf8');
    run(filePath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('ignores learner console.log output written to stdout', () => {
  withTempSolution(
    'logs.mjs',
    `export function solve(prices, budget) {
      console.log('debug', prices, budget);
      const seen = new Map();
      for (let i = 0; i < prices.length; i++) {
        const need = budget - prices[i];
        if (seen.has(need)) return [seen.get(need), i];
        seen.set(prices[i], i);
      }
      return [];
    }`,
    (solutionPath) => {
      const report = runAssessment({ exerciseId: 'pair-budget', solutionPath });
      assert.equal(report.exitCode, EXIT_CODES.PASS);
      assert.equal(report.results.length, 3);
    }
  );
});

test('snapshots each example return value before the next example runs', () => {
  withTempSolution(
    'shared-array.mjs',
    `const shared = [];
    export function solve(prices, budget) {
      shared.length = 0;
      const seen = new Map();
      for (let i = 0; i < prices.length; i++) {
        const need = budget - prices[i];
        if (seen.has(need)) {
          shared.push(seen.get(need), i);
          return shared;
        }
        seen.set(prices[i], i);
      }
      return shared;
    }`,
    (solutionPath) => {
      const report = runAssessment({ exerciseId: 'pair-budget', solutionPath });
      assert.equal(report.exitCode, EXIT_CODES.PASS);
      assert.ok(report.results.every((r) => r.status === 'PASS'));
    }
  );
});

test('contains unserializable return values to the failing example', () => {
  withTempSolution(
    'bigint-once.mjs',
    `let count = 0;
    export function solve() {
      count += 1;
      if (count === 1) return 1n;
      return [];
    }`,
    (solutionPath) => {
      const report = runAssessment({ exerciseId: 'pair-budget', solutionPath });
      assert.equal(report.exitCode, EXIT_CODES.RUNTIME_ERROR);
      assert.equal(report.results.length, 3);
      assert.equal(report.results[0].status, 'ERROR');
      assert.equal(report.results[1].status, 'FAIL');
      assert.equal(report.results[2].status, 'PASS');
    }
  );
});

test('classifies self-sent SIGTERM as runtime error instead of timeout', () => {
  withTempSolution(
    'sigterm.mjs',
    `export function solve() {
      process.kill(process.pid, 'SIGTERM');
    }`,
    (solutionPath) => {
      const report = runAssessment({ exerciseId: 'review-brackets', solutionPath, timeoutMs: 2000 });
      assert.equal(report.exitCode, EXIT_CODES.RUNTIME_ERROR);
      assert.match(report.error, /SIGTERM/);
    }
  );
});
