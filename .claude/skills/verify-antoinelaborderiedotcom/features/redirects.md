# Redirects

Old and mistyped links still land on the right page in the right language. `/en`, the retired `/concept` and `/concept-spatial` pages and every trailing-slash form, including those of the 28 detail pages, redirect permanently to a current page, keep the query string, and the `www` host redirects to the bare domain.

## Sub-features

- `old-links` redirects each of the 13 old or trailing-slash paths with a 308 to its current page.
- `query-kept` keeps the query string on each of those redirects.
- `detail-trailing-slash` redirects the trailing-slash form of each of the 28 detail pages with a 308, keeping the query, and redirects a detail path on the www host.
- `www-to-apex` redirects `www.antoinelaborderie.com` to `https://antoinelaborderie.com` with a 301, keeping path and query.
- `browser-lands` follows an old French link in a browser to the French home page.

## How to get to it (user POV)

- Follow an old link or bookmark: `/en`, `/concept`, `/concept/fr`, `/concept-spatial`, `/concept-spatial/fr`.
- Type or follow a URL with a trailing slash: `/en/`, `/fr/`, `/legal-notice/`, `/fr/mentions-legales/`, `/concept/`, `/concept/fr/`, `/concept-spatial/`, `/concept-spatial/fr/`.
- Type or follow a trailing-slash URL of a detail page, such as `/work/peaksys/` or `/fr/guides/roi-ia/`.
- Open any path on `www.antoinelaborderie.com`.
- Arrive from a campaign link that adds a query string to any of these.

## Driving it with verify.mjs

Run `$V drive redirects`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.

## Gotchas

- Path redirects are 308 and the www redirect is 301. Do not assert one code for both.
- On production, `http://` to `https://` is done by the ingress in front of the app. This map does not cover it.
- A redirect from the www host on a local instance still points at `https://antoinelaborderie.com`. Do not follow it from a local drive, or you leave the instance.
- The `verify-redirect-graph` skill checks every reachable URL up to a bound for loops, hop count and language. This map proves the links a visitor is known to use.
