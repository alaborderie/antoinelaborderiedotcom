# Detail pages

Fourteen pages, each in English and French, go deeper than the home page: two case studies (Peaksys, HelloWork), six fixed-price offers, a profile at `/experience` and five buyer guides. Each has one heading, a short introduction, three short sections (four on the Peaksys case, and on the profile four plus a list of open source projects), a button to the contact section of the home page and one link to a related page. A visitor reaches them from the home page and moves between a page and its twin in the other language.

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

Preconditions:

- `$V doctor` reports `healthy`.

- **Read every page.** Run `$V drive detail-pages`, check `detail-metadata`. Each of the 28 paths answers 200 with `Cache-Control: public, max-age=300`, `html[lang]` of its language, one `h1`, a title equal to `<h1> | Antoine Laborderie`, a description of more than 40 characters, its own canonical URL on `https://antoinelaborderie.com`, alternates for `en`, `fr` and `x-default` (the English page), an `og:url` equal to the canonical, `og:type` `article`, the versioned social image, no `robots` meta, and JSON-LD with a `BreadcrumbList` and one item (`Article`, `Service` or `ProfilePage`) that names the page's URL.
- **Follow the links.** Check `detail-links`. In `article.detail`, each page has three `section` elements (four on the Peaksys case, five on `/experience` and `/fr/parcours`, which also link the three GitHub projects), the back link `a.scene-number` to the home page of its language, the button `a.button-primary` to `/#contact` or `/fr#contact`, and one `a.text-link` whose target answers 200. The anchor `#projects` exists on the home pages. The navigation holds one link to the twin page, next to the four section links that lead to `/#projects`, `/#services`, `/#about` and `/#guides` (`/fr#...`). `/` links all 14 English paths and `/fr` all 14 French ones.
- **Walk through them in a browser.** Check `detail-navigation`. From `/`, choose the `Details` link of the audit card, then `FR`, then the related case study, then `Parler de mon projet` and a guide. The address goes `/devex-audit`, `/fr/audit-devex`, `/fr/realisations/hellowork`, `/fr#contact`, `/fr/guides/cout-integration-ia`.
- **Proof.** `detail-pages.detail-navigation.audit-en.png`, with the `detail-pages/` blocks of `run.log`.

## Gotchas

- The pages load no script of their own. Only the PostHog snippet runs on them, when the server has a key. [Analytics](./analytics.md) covers it.
- The six offers appear as `Service` items twice: in the JSON-LD of the home pages and in that of their own page. `src/pages.rs` builds the second one from the page's title and summary.
- The French paths do not mirror the English ones: `/fr/realisations/...` for case studies, `/fr/audit-devex`, `/fr/parcours` and `/fr/guides/...` with French slugs. Read them from `DETAIL_PAGES` in `features.mjs`.
- A new page needs a new entry in `DETAIL_PAGES`. `crawlers-and-assets/sitemap` fails until the list and the sitemap agree.
- The prefixes `/work`, `/guides`, `/fr/guides` and `/fr/realisations` are not pages. [Not found](./not-found.md) covers them.
