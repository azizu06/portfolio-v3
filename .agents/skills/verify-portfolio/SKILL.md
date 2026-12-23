---
name: verify-portfolio
description: "Drive the real local Next.js portfolio app (`azizu06/portfolio-v3`) in headless Playwright Chromium to prove routes render cleanly against `src/data/` with zero console/runtime errors and preserved evidence. Use after changing portfolio UI, data, or layout."
---

# Verify Portfolio (`azizu06/portfolio-v3`)

Repeatable local verification for the Next.js portfolio using Playwright's bundled headless Chromium. Never attaches to Aziz's signed-in Chrome and never runs `.codex-project-preview-capture.spec.ts` (which captures external demos and overwrites media).

## Launch

Use Node 24.x (`~/.nvm/versions/node/v24.22.1/bin` or `nvm use 24`). Build once, then let `scripts/verify-projects.mjs` start an isolated `next start` instance on an ephemeral `127.0.0.1` port and stop only its own PID on exit:

```sh
export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"
npm run build
node --experimental-strip-types --no-warnings scripts/verify-projects.mjs
```

To drive an already-running local instance without spawning another server:

```sh
node --experimental-strip-types --no-warnings scripts/verify-projects.mjs --url http://127.0.0.1:3000
```

Ready means `GET /projects` returns HTTP `200` and includes the `Projects` heading (not merely an open socket).

## Doctor

Run this read-only preflight first whenever anything looks off:

```sh
export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"
node --experimental-strip-types --no-warnings scripts/verify-projects.mjs --doctor
```

It checks Node version, Playwright Chromium binary presence, `.next/BUILD_ID`, `src/data/projects.ts` counts, and that every local `image`/`previewVideo` asset exists under `public/`. Pass `--url <baseUrl>` to also verify a live server answers HTTP 200 on `/projects`.

## Drive

See [`features/README.md`](features/README.md) for the mapped routes and [`features/projects.md`](features/projects.md) for the `/projects` journey:

- Compares rendered project cards (count, order, title, date, description, `Winner` badge, primary link label/href, `View details` button) and `Open-source tools` items against `src/data/projects.ts`.
- Drives keyboard `Tab` focus, opens the first project's details dialog with `Enter`, checks full `details`, `technologies`, and `Links & Resources`, and closes with `Escape`.
- Checks mobile width (`390×844`) with `prefers-reduced-motion: reduce` and zero horizontal overflow.
- Exercises one safe failure case: intercepts `rehearse-architecture.webp` with HTTP `503` and verifies all cards and the Rehearse dialog remain usable with zero uncaught `pageerror`.

## Evidence

Proof artifacts persist after server teardown in `test-results/verify-projects/` (gitignored):

- `report.json` — timestamp, Node version, route, counts, per-check PASS/FAIL results, and screenshot paths.
- `desktop-1440.png` — full-page desktop render.
- `dialog-open.png` — keyboard-opened project details dialog.
- `mobile-390-reduced-motion.png` — mobile render under `prefers-reduced-motion: reduce`.

Proof standards:

- Zero `pageerror` and zero `console.error` on normal desktop, dialog, and mobile/reduced-motion passes.
- Zero failed same-origin responses (`status >= 400`) on the normal desktop pass.
- Safe failure case proves the 503 route was actually intercepted (`intercepted503Count > 0`) rather than silently skipped.

## Cleanup

`scripts/verify-projects.mjs` tears down only the child `next start` PID it spawned (SIGTERM, then SIGKILL after 5s) and closes its Playwright browser context in `finally`. Never run `pkill next` or `killall node`. Evidence in `test-results/verify-projects/` survives cleanup.

## Helpers

- `scripts/verify-projects.mjs` — executable end-to-end `/projects` verifier (`--doctor`, `--url`, `--out`, `--port`).
- `scripts/test-project-order.mjs` — fast data-only unit test (`node --experimental-strip-types --no-warnings --test scripts/test-project-order.mjs`).
