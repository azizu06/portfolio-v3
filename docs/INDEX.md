# Portfolio decisions

- **Product** — [Features](../README.md#features) and [project data](../src/data/projects.ts)
  define what appears on [Projects](../src/app/projects/page.tsx). Verify individual
  contributions and awards before changing claims.
- **Design** — follow the [Cobalt sky and motion guidance](../AGENTS.md#portfolio-design-quality-rules).
  Check the [spotlight card](../src/components/portfolio/project-spotlight-card.tsx)
  against the [keyboard and mobile journey](../.agents/skills/verify-portfolio/features/projects.md).
- **Voice access** — the [signed URL route](../src/app/api/elevenlabs/signed-url/route.ts)
  keeps the API key on the server and disables caching. [Publishing the voice knowledge
  base](../AGENTS.md#delivery-and-verification) requires separate approval.
