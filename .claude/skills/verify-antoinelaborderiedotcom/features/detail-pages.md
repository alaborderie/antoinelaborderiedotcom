# Detail pages

Fourteen pages, each in English and French, go deeper than the home page: two case studies (Peaksys, HelloWork), six fixed-price offers, a profile at `/experience` and five buyer guides. Each has one heading, a short introduction, short sections, a button to the contact section of the home page and one link to a related page. A visitor reaches them from the home page and moves between a page and its twin in the other language.

## Sub-features

- `detail-metadata` serves each of the 28 pages as an indexable page with its language, one `h1`, title, description, own canonical URL, alternates for `en`, `fr` and `x-default`, and social tags.
- `detail-links` checks the back link, the contact button, the related link and its target, the language switch to the twin page, and that each home page links its 14 detail pages.
- `detail-navigation` walks from a service card to an offer page, its French twin, a related case study, the contact section and a guide.

## How to get to it (user POV)

- On `/` or `/fr`, choose the hero link `See the Peaksys case` (`Voir le cas Peaksys`), a `Read the case study` (`Lire le cas`) link under `Experience` (`Expériences`), which the navigation link of the same name opens, the `Details` (`Détails`) link of a service card, `/experience` (`/fr/parcours`) from the about section, or a guide from `Guides`.
- Open a path directly. English: `/work/peaksys`, `/work/hellowork`, `/devex-audit`, `/agentic-coding`, `/ai-integration`, `/backstage`, `/automation`, `/full-stack-developer`, `/experience`, `/guides/ai-feature-cost`, `/guides/coding-agents`, `/guides/choosing-backstage`, `/guides/migrating-repositories`, `/guides/ai-roi`. French paths are listed in `DETAIL_PAGES` in `features.mjs`.
- Choose `FR` or `EN` in the navigation of a detail page.
- Follow the link of a trailing-slash form. See [Redirects](./redirects.md).

## Driving it with verify.mjs

Run `$V drive detail-pages`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.

## Gotchas

- The pages load no script of their own. Only the PostHog snippet runs on them, when the server has a key. [Analytics](./analytics.md) covers it.
- The six offers appear as `Service` items twice: in the JSON-LD of the home pages and in that of their own page. `src/pages.rs` builds the second one from the page's title and summary.
- The French paths do not mirror the English ones: `/fr/realisations/...` for case studies, `/fr/audit-devex`, `/fr/parcours` and `/fr/guides/...` with French slugs. Read them from `DETAIL_PAGES` in `features.mjs`.
- A new page needs a new entry in `DETAIL_PAGES`. `crawlers-and-assets/sitemap` fails until the list and the sitemap agree.
- The prefixes `/work`, `/guides`, `/fr/guides` and `/fr/realisations` are not pages. [Not found](./not-found.md) covers them.
