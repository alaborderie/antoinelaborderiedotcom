# Home page

The home page presents Antoine Laborderie's freelance offer in English at `/` and in French at `/fr`. A visitor reads six sections (case studies, services, about, questions, guides, contact), moves between them from the top navigation (900 px wide and below, the section links move to a second line), switches language, and contacts Antoine through the [enquiry form](./enquiry.md), by email or on Malt. Search engines and link previews get a title, a description, canonical and alternate links, structured data and a social image.

## Sub-features

- `home-page` serves each locale as an indexable page with its language, one `h1`, canonical and alternate links, and the eight section anchors.
- `home-nav` scrolls to a section from each link of the top navigation, and opens the Peaksys case from the hero.
- `home-services` shows six service cards whose names match the services in the page's JSON-LD and that each link to their own page.
- `home-language-switch` moves between `/` and `/fr` from the navigation.
- `home-contact` offers one email link, two links to the same Malt profile and the enquiry form.
- `home-without-javascript` shows all content and opens project details when JavaScript is off, and hides the form.
- `home-social-preview` names a social image that exists and is a PNG.

## How to get to it (user POV)

- Open `/` for English or `/fr` for French.
- Choose `FR` or `EN` in the top navigation of the other home page or of a 404 page. On a legal page or a detail page that switch leads to the other language of that page.
- Choose the `Antoine Laborderie` brand link in the navigation of a legal, 404 or detail page, or the home link in the footer.
- Choose `Back to home` or `Accueil en français` on a 404 page (`Retour à l’accueil` or `Home in English` on the French one).
- Follow an old link that redirects to a home page. See [Redirects](./redirects.md).

## Driving it with verify.mjs

Run `$V drive home`. `features.mjs` holds the steps and the expected result of each check.

Preconditions:

- `$V doctor` reports `healthy`.

## Gotchas

- The email link opens the visitor's mail client. The driver reads its `href` and does not click it. The form's draft is proved in [Project enquiry](./enquiry.md).
- External links (Malt, GitHub, LinkedIn, project sites) are read, not followed. Their destinations are outside this site, and the Malt links open in the same tab.
- The copy differs per locale. Assert structure and cross-checks such as cards against JSON-LD, not sentences, so a content edit in both languages does not break the map.
- `src/main.rs` tests lock exact English and French strings and reject a day rate. `build-and-deploy/ci-checks` runs them.
- The contact section holds the only form. A change that adds a second form makes `home-contact` fail on purpose.
- The six service cards, the six offer pages and the six `Service` items in JSON-LD change together. [Detail pages](./detail-pages.md) covers the pages.
