# Agent notes

Astro 7 on Cloudflare Workers (`@astrojs/cloudflare` v14). Use bun.

- Run `bun run check` before finishing. It runs `astro check`, oxlint with the vendored anti-slop
  rules in `tools/oxlint/anti-slop` (don't edit those), and prettier.
- Pages that read the PDS are on demand (`export const prerender = false`) and cached via
  `routeRules` in `astro.config.mjs`. Add a rule for any new on-demand route. Everything else is
  prerendered.
- The Worker is on the free plan (10ms CPU per request). Keep heavy work (image generation, big
  record scans) in prerendered routes, and don't add module-level data caches in on-demand code;
  the route cache handles freshness.
- Read ATProto records through `src/lib/atproto.ts` with a schema (`@atcute/lexicons/validations`),
  so records are validated, never cast.
- Use the `paper`, `ink`, `muted`, `rule` and `wash` colors and the `link` / `on-video` utilities
  from `src/styles/global.css`. The site is strictly monochrome.
- There are no framework islands. Render content as HTML in `.astro` components and add behavior with
  small `<script>` tags. React is only used for social card markup at build time.
- Static assets don't support `Range` requests, so don't point `<video src>` straight at one.
  `Background.astro` plays its clips from memory.
- Dev server: `astro dev --background`, managed with `astro dev stop|status|logs`.

Docs: https://docs.astro.build, https://developers.cloudflare.com/workers/
