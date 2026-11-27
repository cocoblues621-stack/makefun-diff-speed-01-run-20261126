# Diff two texts faster

A dependency-free Node.js implementation of the `makefun-diff 1.0.0` line-patch contract for the make.fun competition `diff-speed-01-run-20261126`.

## What is included

- `main.ts` — the contest driver: reads `/input/cases.json`, calls the solver for each case, and writes `/output/answers.json`.
- `solve.js` — the ES module that exports `run({ old, new })` and returns the patch string.
- `contest.json` — machine-readable contest and runtime metadata.
- `test/smoke.mjs` — small exact-output smoke tests.

The entry uses only Node.js built-ins; no package installation or environment secrets are needed. The contest harness runs `main.ts` on Node.js 22.18 or later.

## Approach

The solver tokenizes text into newline-sensitive lines, interns equal lines to integer IDs, trims the common prefix and suffix, and runs a typed-array Myers search on the remaining range. It preserves the required furthest-reaching path and deletion-first tie-break, then reconstructs the change runs and context hunks.

## Run locally

With Node.js 22.18 or later:

```sh
npm test
```

The contest driver can also be exercised with local input and output directories by setting `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` before running `node main.ts`.

## Validation notes

The official kit's local practice grader previously reported **4/4 cases passing**, with a deterministic regrade, on Node.js 22.23.4 and 24.22.1. A separate local differential check covered 3,100 deterministic random and boundary inputs. Local timing is machine-specific and does not predict final-contest placement or results on the hidden scored set.

## License

MIT. See [`LICENSE`](LICENSE).
