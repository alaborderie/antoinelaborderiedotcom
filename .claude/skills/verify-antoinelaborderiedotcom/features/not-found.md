# Not found

A URL that matches no page shows a 404 page in the language of the URL, with a short message in the other language and links to both home pages. The answer has status 404, is not cached and is not indexed. A missing file under `/static/` gets the same page.

## Sub-features

- `not-found-page` shows the 404 page in English for `/missing` and in French for `/fr/missing`, and leads back to the home page of that language.
- `not-found-other-language` offers the home page in the other language, from the English and from the French 404 page.
- `not-found-trimmed-urls` answers the prefixes of detail pages, which are not pages, with the 404 page in the language of the URL.
- `not-found-static` answers a missing static file with the same uncached HTML page, in French under `/static/fr/`.

## How to get to it (user POV)

- Open any path that is not a page, for example `/missing`.
- Open any path under `/fr/` that is not a page, for example `/fr/missing`.
- Trim a detail URL to its prefix, such as `/work` or `/fr/guides`.
- Request a file that does not exist under `/static/`.

## Driving it with verify.mjs

Run `$V drive not-found`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.

## Gotchas

- Only a path that starts with `/fr/` or `/static/fr/` gets the French page. `/french` and `/frmissing` get the English one.
- The French link text uses a typographic apostrophe (`’`). A straight quote does not match.
- A browser shows the page for a 404 as it does for a 200. Read the response status, not only the screen.
- The 404 page loads no analytics. `analytics/analytics-absent-elsewhere` checks that.
