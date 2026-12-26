#!/usr/bin/env node
/**
 * Local JavaScript assessment runner for OpenFlow DSA coding drills (#29).
 *
 * Uses only Node.js standard library modules and reads published exercise
 * JSON files directly as the single source of expected results.
 *
 * Usage:
 *   node scripts/run-js-assessment.mjs --exercise pair-budget --solution ./solve.mjs [--timeout 2000]
 *
 * Exit codes:
 *   0 — all published examples passed
 *   1 — wrong output on one or more examples
 *   2 — invalid arguments, unsupported exercise, or missing solution file
 *   3 — missing `solve` export (must export function `solve` or default function)
 *   4 — runtime or syntax error while loading/running the submission
 *   5 — execution exceeded the configured time limit
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SUPPORTED_EXERCISES = Object.freeze({
  'pair-budget': 'content/dsa/hash-maps/pair-budget.json',
  'review-brackets': 'content/dsa/stacks/review-brackets.json',
});

export const DEFAULT_TIMEOUT_MS = 2000;

export const EXIT_CODES = Object.freeze({
  PASS: 0,
  WRONG_OUTPUT: 1,
  USAGE_ERROR: 2,
  MISSING_EXPORT: 3,
  RUNTIME_ERROR: 4,
  TIMEOUT: 5,
});

const CHILD_HARNESS = `
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const [solutionPath, examplesJson, resultPath] = process.argv.slice(1);
const examples = JSON.parse(examplesJson);

function writeResult(payload) {
  fs.writeFileSync(resultPath, JSON.stringify(payload), 'utf8');
}

let mod;
try {
  mod = await import(pathToFileURL(solutionPath).href);
} catch (err) {
  writeResult({ kind: 'runtime_error', message: String(err?.stack || err) });
  process.exit(0);
}

const fn =
  typeof mod?.solve === 'function'
    ? mod.solve
    : typeof mod?.default === 'function'
      ? mod.default
      : typeof mod?.default?.solve === 'function'
        ? mod.default.solve
        : null;

if (!fn) {
  writeResult({ kind: 'missing_export', message: 'Solution must export a function named solve (or a default function).' });
  process.exit(0);
}

const outcomes = [];
for (let i = 0; i < examples.length; i++) {
  const [args] = examples[i];
  try {
    const clonedArgs = structuredClone(args);
    const actual = await fn(...clonedArgs);
    // Snapshot and verify serializability per example so mutated shared arrays or
    // unserializable values (BigInt, cyclic objects) stay isolated to this example.
    const serialized = JSON.stringify(actual);
    if (serialized === undefined) {
      outcomes.push({ index: i, ok: false, error: 'Returned value is undefined (expected a JSON-serializable value).' });
    } else {
      outcomes.push({ index: i, ok: true, actual: JSON.parse(serialized) });
    }
  } catch (err) {
    outcomes.push({ index: i, ok: false, error: String(err?.stack || err) });
  }
}

writeResult({ kind: 'ok', outcomes });
`;

export function parseArgs(argv) {
  let exercise = '';
  let solution = '';
  let timeoutMs = DEFAULT_TIMEOUT_MS;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--exercise' || token === '-e') {
      exercise = argv[++i] ?? '';
    } else if (token === '--solution' || token === '-s') {
      solution = argv[++i] ?? '';
    } else if (token === '--timeout' || token === '-t') {
      const raw = argv[++i];
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 50 || parsed > 60_000) {
        return { error: `Invalid --timeout "${raw}". Expected an integer between 50 and 60000 ms.` };
      }
      timeoutMs = parsed;
    } else if (token === '--help' || token === '-h') {
      return { help: true };
    } else {
      return { error: `Unknown argument: ${token}` };
    }
  }

  if (!exercise || !solution) {
    return { error: 'Both --exercise <id> and --solution <path> are required.' };
  }
  return { exercise, solution, timeoutMs };
}

export function loadExercise(exerciseId, rootDir = ROOT) {
  if (!Object.hasOwn(SUPPORTED_EXERCISES, exerciseId)) {
    const supported = Object.keys(SUPPORTED_EXERCISES).join(', ');
    throw new Error(`Unsupported exercise "${exerciseId}". Supported exercises: ${supported}.`);
  }
  const jsonPath = path.join(rootDir, SUPPORTED_EXERCISES[exerciseId]);
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  if (!Array.isArray(data.examples) || data.examples.length === 0) {
    throw new Error(`Exercise "${exerciseId}" has no published examples.`);
  }
  return { ...data, sourcePath: SUPPORTED_EXERCISES[exerciseId] };
}

function valuesEqual(actual, expected) {
  try {
    assert.deepStrictEqual(actual, expected);
    return true;
  } catch {
    return false;
  }
}

export function runAssessment({ exerciseId, solutionPath, timeoutMs = DEFAULT_TIMEOUT_MS, rootDir = ROOT }) {
  let exercise;
  try {
    exercise = loadExercise(exerciseId, rootDir);
  } catch (err) {
    return { exitCode: EXIT_CODES.USAGE_ERROR, error: err.message, results: [] };
  }

  const resolvedSolution = path.resolve(solutionPath);
  if (!fs.existsSync(resolvedSolution) || !fs.statSync(resolvedSolution).isFile()) {
    return {
      exitCode: EXIT_CODES.USAGE_ERROR,
      error: `Solution file not found: ${resolvedSolution}`,
      results: [],
    };
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openflow-js-assess-'));
  const resultPath = path.join(tempDir, 'result.json');
  let child;
  let rawResult = '';
  try {
    child = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', CHILD_HARNESS, resolvedSolution, JSON.stringify(exercise.examples), resultPath],
      {
        encoding: 'utf8',
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
      }
    );
    if (fs.existsSync(resultPath)) {
      rawResult = fs.readFileSync(resultPath, 'utf8');
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  if (child.error?.code === 'ETIMEDOUT') {
    return {
      exitCode: EXIT_CODES.TIMEOUT,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: `Execution timed out after ${timeoutMs}ms.`,
      results: [],
    };
  }

  if (child.signal) {
    return {
      exitCode: EXIT_CODES.RUNTIME_ERROR,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: (child.stderr || `Child terminated by signal ${child.signal}.`).trim(),
      results: [],
    };
  }

  if (child.status !== 0) {
    const msg = (child.stderr || child.stdout || `Child exited with status ${child.status}`).trim();
    return {
      exitCode: EXIT_CODES.RUNTIME_ERROR,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: msg,
      results: [],
    };
  }

  let payload;
  try {
    payload = JSON.parse(rawResult || '{}');
  } catch {
    return {
      exitCode: EXIT_CODES.RUNTIME_ERROR,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: 'Could not read assessment result payload.',
      results: [],
    };
  }

  if (payload.kind === 'missing_export') {
    return {
      exitCode: EXIT_CODES.MISSING_EXPORT,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: payload.message,
      results: [],
    };
  }

  if (payload.kind === 'runtime_error') {
    return {
      exitCode: EXIT_CODES.RUNTIME_ERROR,
      exerciseId: exercise.id,
      sourcePath: exercise.sourcePath,
      error: payload.message,
      results: [],
    };
  }

  const results = [];
  let hasRuntimeError = false;
  let hasWrongOutput = false;

  for (let i = 0; i < exercise.examples.length; i++) {
    const [args, expected] = exercise.examples[i];
    const outcome = payload.outcomes?.[i];
    if (!outcome || !outcome.ok) {
      hasRuntimeError = true;
      results.push({
        index: i + 1,
        status: 'ERROR',
        args,
        expected,
        error: outcome?.error ?? 'No outcome returned for example.',
      });
    } else if (valuesEqual(outcome.actual, expected)) {
      results.push({
        index: i + 1,
        status: 'PASS',
        args,
        expected,
        actual: outcome.actual,
      });
    } else {
      hasWrongOutput = true;
      results.push({
        index: i + 1,
        status: 'FAIL',
        args,
        expected,
        actual: outcome.actual,
      });
    }
  }

  const exitCode = hasRuntimeError
    ? EXIT_CODES.RUNTIME_ERROR
    : hasWrongOutput
      ? EXIT_CODES.WRONG_OUTPUT
      : EXIT_CODES.PASS;

  return {
    exitCode,
    exerciseId: exercise.id,
    sourcePath: exercise.sourcePath,
    results,
  };
}

function formatReport(report) {
  const lines = [];
  if (report.exerciseId) {
    lines.push(`Exercise: ${report.exerciseId} (${report.sourcePath})`);
  }
  if (report.error) {
    lines.push(`ERROR: ${report.error}`);
  }
  for (const r of report.results) {
    if (r.status === 'PASS') {
      lines.push(`  [PASS] Example ${r.index}: input=${JSON.stringify(r.args)} => ${JSON.stringify(r.actual)}`);
    } else if (r.status === 'FAIL') {
      lines.push(`  [FAIL] Example ${r.index}: input=${JSON.stringify(r.args)} expected=${JSON.stringify(r.expected)} actual=${JSON.stringify(r.actual)}`);
    } else {
      lines.push(`  [ERROR] Example ${r.index}: input=${JSON.stringify(r.args)} expected=${JSON.stringify(r.expected)} error=${r.error}`);
    }
  }
  if (report.results.length > 0) {
    const passed = report.results.filter((r) => r.status === 'PASS').length;
    lines.push(`Summary: ${passed}/${report.results.length} passed (exit ${report.exitCode})`);
  }
  return lines.join('\n');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(
      'Usage: node scripts/run-js-assessment.mjs --exercise <pair-budget|review-brackets> --solution <path> [--timeout <ms>]'
    );
    process.exit(EXIT_CODES.PASS);
  }
  if (parsed.error) {
    console.error(`ERROR: ${parsed.error}`);
    process.exit(EXIT_CODES.USAGE_ERROR);
  }

  const report = runAssessment({
    exerciseId: parsed.exercise,
    solutionPath: parsed.solution,
    timeoutMs: parsed.timeoutMs,
  });
  console.log(formatReport(report));
  process.exit(report.exitCode);
}
