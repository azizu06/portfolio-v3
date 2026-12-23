# Portfolio verification feature map

Mapped user-facing surfaces for `azizu06/portfolio-v3`:

| Feature | Route | Verifier | Status |
| --- | --- | --- | --- |
| [Projects showcase](projects.md) | `/projects` | `node --experimental-strip-types --no-warnings scripts/verify-projects.mjs` | Automated |

Do not use `.codex-project-preview-capture.spec.ts` as a regression test; it captures external project demos and overwrites media.
