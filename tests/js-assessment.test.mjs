import test from 'node:test';
import assert from 'node:assert/strict';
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
