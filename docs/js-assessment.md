# Local JavaScript Assessment Runner

OpenFlow includes a zero-dependency local JavaScript runner (`scripts/run-js-assessment.mjs`) built solely on Node.js standard library modules. It runs your submitted solution in a separate child process with a configurable timeout and compares results strictly against the published JSON examples in `content/dsa/`.

> **Safety note:** The runner executes your own local code directly in a Node.js child process with no sandboxing beyond process isolation and a timeout. Only run code you wrote or trust.

## Supported Exercises

The initial set intentionally covers two distinct output shapes:

| Exercise ID | Output Shape | Source JSON |
| --- | --- | --- |
| `pair-budget` | `number[]` (index pair or `[]`) | `content/dsa/hash-maps/pair-budget.json` |
| `review-brackets` | `boolean` | `content/dsa/stacks/review-brackets.json` |

## Solution Module Contract

Export a function named `solve` (or export a default function). Both ES modules (`.mjs`) and CommonJS modules (`.cjs` / `.js`) are supported.

```js
// pair-budget.mjs
export function solve(prices, budget) {
  const seen = new Map();
  for (let i = 0; i < prices.length; i++) {
    const need = budget - prices[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(prices[i], i);
  }
  return [];
}
```

## Invocation

```sh
node scripts/run-js-assessment.mjs --exercise pair-budget --solution ./pair-budget.mjs
node scripts/run-js-assessment.mjs --exercise review-brackets --solution ./review-brackets.mjs --timeout 1500
```

Flags:
- `--exercise`, `-e`: Supported exercise ID (`pair-budget` or `review-brackets`).
- `--solution`, `-s`: Path to your local JS module.
- `--timeout`, `-t`: Optional per-run time limit in milliseconds (`50`–`60000`, default `2000`).

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | All published examples passed |
| `1` | Wrong output on one or more examples |
| `2` | Invalid CLI arguments, unsupported exercise, or missing file |
| `3` | Missing `solve` / default function export |
| `4` | Runtime or syntax error |
| `5` | Execution exceeded `--timeout` |

## Running the Runner Tests

```sh
npm run test:js-assessment
```
