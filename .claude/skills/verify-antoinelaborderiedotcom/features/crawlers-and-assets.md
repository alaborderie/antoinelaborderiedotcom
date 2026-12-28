# Crawlers and assets

Search engines read `robots.txt` and a sitemap of the 32 indexable pages. Browsers and link previews fetch the favicon and the files under `/static/`. Every answer carries an HSTS header and a cache lifetime that fits its content, and text answers are compressed when the client asks.

## Sub-features

- `robots` allows every crawler and names the sitemap.
- `sitemap` lists the two home pages, the two legal pages and the 28 detail pages with a last-modified date and language alternates, and each listed URL is a real page that names itself as canonical.
- `favicon` serves an SVG icon at `/favicon.ico`.
- `static-files` serves every file of `static/` with a one-day cache lifetime, one year for the font.
- `compression` answers with Brotli or gzip when asked.
- `transport-and-cache-policy` sends HSTS and the baseline security headers (`nosniff`, `DENY` framing, strict-origin referrer policy, disabled camera/microphone/geolocation permissions and a CSP that forbids framing and objects) on every answer, five minutes of cache for pages and redirects, one day for static files and none for errors.

## How to get to it (user POV)

- A crawler requests `/robots.txt`, then `/sitemap.xml`.
- A browser requests `/favicon.ico` for the tab icon.
- A link preview requests `/static/og-image.png?v=<ASSET_VERSION>`, the URL the home pages and the detail pages name as their social image.
- Any client requests a file under `/static/`, such as `/static/antoine-laborderie.webp`.
- A browser sends `Accept-Encoding: br` or `gzip` with any request.

## Driving it with verify.mjs

Run `$V drive crawlers-and-assets`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.
- On `local` and `image`, the working tree's `static/` is the one the instance was built from.

## Gotchas

- The pages embed their CSS and JavaScript. `/static/styles.css` and `/static/main.js` stay public, but no page links to them. Only the two home pages carry `main.js`, and legal, 404 and detail pages carry the CSS. During a rollout, a page therefore never gets the CSS of another release.
- On `prod`, `static-files` checks status and cache only. `build-and-deploy/live-release` compares the bytes with `origin/main`.
- A file added to `static/` is public as soon as the image is deployed. `static-files` picks it up from the directory listing.
- The sitemap lists exactly the pages of `DETAIL_PAGES` in `features.mjs` plus the four fixed ones. A new page fails `sitemap` until the list is updated.
- The sitemap's `lastmod` is the `LAST_MODIFIED` constant, a content revision date. It does not change with each deploy.
- The driver sends no `Accept-Encoding` except in `compression`, so bodies are plain everywhere else.
- The cache lifetime follows the request path and the status, not the content. `/favicon.ico` serves a file of `static/` with the five-minute lifetime, and a www redirect of a `/static/` path gets one day.
- Images other than SVG are never compressed. `compression` asks for a page and the stylesheet only.
