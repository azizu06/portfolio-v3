# Projects showcase (`/projects`)

## Sub-features

- Ordered grid of `ProjectSpotlightCard` entries sourced from `projects` in `src/data/projects.ts` (title, date, description, `Winner` badge when `award` is set, tech badges, `View details` button, primary action link).
- Interactive project details `<Dialog>` showing full `details`, `keyFeatures`, complete `technologies` list, and `Links & Resources` (`GitHub` + primary demo/Devpost link), closable via `Escape` or close button.
- `Open-source tools` section sourced from `openSourceTools` in `src/data/projects.ts` with GitHub links, star counts, and fork counts.
- Responsive layout across desktop (`1440×900`) and mobile (`390×844`) with `prefers-reduced-motion: reduce` support.
- Graceful degradation when an individual preview image fails to load (HTTP `503`).

## How to get to it (user POV)

Open `/projects` directly or click the `Projects` navigation link from the landing page. Scroll through the project cards and `Open-source tools` list, click or press `Enter` on `View details` to inspect a project's modal, and press `Escape` to return to the grid.

## Driving it with Playwright

Run the bundled verifier (Playwright headless Chromium, isolated ephemeral `next start` server):

```sh
export PATH="$HOME/.nvm/versions/node/v24.22.1/bin:$PATH"
node --experimental-strip-types --no-warnings scripts/verify-projects.mjs
```

Observable end state proving PASS:

- Exit code `0` and `test-results/verify-projects/report.json` with `"status": "PASS"`.
- Rendered cards match `projects` in `src/data/projects.ts` (count, order, text, badges, links, loaded images) and `openSourceTools` on desktop and mobile.
- Keyboard `Tab` focuses an interactive control; `Enter` on `View details` opens `[role="dialog"]` with full project details, all technologies, and expected hrefs; `Escape` closes it.
- Mobile (`390×844`) with `reducedMotion: "reduce"` has `matchMedia('(prefers-reduced-motion: reduce)').matches === true`, `scrollWidth <= innerWidth + 1`, and zero `console.error` / `pageerror`.
- Safe failure case intercepts `rehearse-architecture.webp` with HTTP `503` (`intercepted503Count > 0`), keeps all cards and the Rehearse dialog functional, and emits zero uncaught `pageerror`.

## Gotchas

- Run with Node `24.x` (`package.json` engines). `.next/BUILD_ID` must exist (`npm run build`) unless pointing `--url` at an already-running server.
- Images below the fold use Next.js lazy loading; the verifier scrolls through the document before asserting `img.complete && img.naturalWidth > 0`.
- Never run `.codex-project-preview-capture.spec.ts` as part of `/projects` verification — it records live external demos and overwrites `public/assets/project-previews/`.
- Never attach to Aziz's signed-in Chrome (`chrome-devtools-axi` / `channel: "chrome"`); always use Playwright's bundled headless Chromium.
- On loopback (`127.0.0.1` / `localhost`) runs only, `verify-projects.mjs` stubs Vercel edge telemetry (`/_vercel/insights/*`, `/_vercel/speed-insights/*`) because those endpoints exist only on Vercel's edge proxy; every other same-origin 4xx/5xx, `console.error`, and `pageerror` fails the run.
