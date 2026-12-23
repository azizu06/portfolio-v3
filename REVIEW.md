# Portfolio review

Use the base [agent guide](AGENTS.md) and [decision index](docs/INDEX.md).
Report each new defect once with its trigger, impact and evidence.

- For [project data](src/data/projects.ts), verify order, award scope, public links
  and personal contribution. Run `node --experimental-strip-types --test scripts/test-project-order.mjs`.
  Replay the CrisisLens correction (836d577) when the rubric or reviewer changes.
  Flag the old “1st Place Winner” claim. Accept the documented Databricks Challenge
  win at Hacklytics 2026 with the Devpost link. The [test](scripts/test-project-order.mjs)
  rejects an overall first-place claim even if the UI matches the data.
- For cards, media or layout, run [verify-portfolio](.agents/skills/verify-portfolio/SKILL.md)
  after the production build. Compare desktop and mobile screenshots with the Cobalt
  sky design. Check visible keyboard focus, dialog open and close, reduced motion,
  overflow and the injected image failure. Keep local evidence out of Git.
- For voice changes, check the server-only key and uncached signed URL response.
  Keep hosted publication and external demo capture out of validation.
