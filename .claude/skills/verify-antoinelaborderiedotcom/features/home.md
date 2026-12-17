# Home page

The home page presents Antoine Laborderie's freelance offer in English at `/` and in French at `/fr`. A visitor reads six sections (case studies, services, about, questions, guides, contact), moves between them from the top navigation (900 px wide and below, it keeps only the brand, the language switch and `Contact`), switches language, starts the [Push to prod demo](./demo.md), and contacts Antoine through the [enquiry form](./enquiry.md), by email or on Malt. Search engines and link previews get a title, a description, canonical and alternate links, structured data and a social image.

## Sub-features

- `home-page` serves each locale as an indexable page with its language, one `h1`, canonical and alternate links, and the eight section anchors.
- `home-nav` scrolls to a section from each link of the top navigation and from the hero's link to the services.
- `home-services` shows six service cards whose names match the services in the page's JSON-LD and that each link to their own page.
- `home-language-switch` moves between `/` and `/fr` from the navigation.
- `home-contact` offers one email link, two links to the same Malt profile and the enquiry form.
- `home-without-javascript` shows all content and opens project details when JavaScript is off, and hides the demo button and the form.
- `home-social-preview` names a social image that exists and is a PNG.

## How to get to it (user POV)

- Open `/` for English or `/fr` for French.
- Choose `FR` or `EN` in the top navigation of the other home page or of a 404 page. On a legal page or a detail page that switch leads to the other language of that page.
- Choose the `Antoine Laborderie` brand link in the navigation of a legal, 404 or detail page, or the home link in the footer.
- Choose `Back to home` or `Accueil en français` on a 404 page (`Retour à l’accueil` or `Home in English` on the French one).
- Follow an old link that redirects to a home page. See [Redirects](./redirects.md).

## Driving it with verify.mjs

Preconditions:

- `$V doctor` reports `healthy`.

- **Open each locale.** Open `/` and `/fr`. Run `$V drive home`, check `home-page`. Each answers 200 with `Cache-Control: public, max-age=300`, `html[lang]` of the locale, exactly one `h1`, a title, a meta description, its own canonical URL, alternates for `en`, `fr` and `x-default`, no `robots` meta, and one element for each of `#projects`, `#services`, `#about`, `#skills`, `#experience`, `#faq`, `#guides` and `#contact`. `#skills` and `#experience` are anchors inside `#about`.
- **Use the navigation.** In the navigation named `Primary navigation` (`Navigation principale` in French), choose the links to `#projects`, `#services`, `#about`, `#guides` and `Contact ↗` (`#contact`). Check `home-nav`. After each click the section's top edge is within the upper half of the viewport. Back at the top, the hero link `See services` (`Voir les offres`), `header a.text-link[href="#services"]`, scrolls to `#services` too.
- **Read the services.** Check `home-services`. `#services` holds six `article` cards in a [carousel](./interactions.md). Their `h3` names equal the `name` of the six `Service` items in the `application/ld+json` script, and each card has an in-site `Details` link.
- **Switch language.** Choose the link `FR` in the navigation, then `EN`. Check `home-language-switch`. The address becomes `/fr` with `lang="fr"`, then `/` with `lang="en"`.
- **Contact.** Check `home-contact`. The page has one `mailto:` link without parameters (the closing section), two links to the same `https://www.malt.fr/profile/...` (closing and about sections), links to `#contact` in the navigation and the hero, and one visible `form#brief`. [Project enquiry](./enquiry.md) drives the form.
- **Turn JavaScript off.** Open `/` in a context without JavaScript. Check `home-without-javascript`. `html` keeps the single class `studio-no-js`, no service card, work scene, question, guide or contact link is transparent or hidden, `.launch` and `form#brief` have no size, and a click on the first project's `summary` opens its `details`.
- **Preview a shared link.** Check `home-social-preview`. `og:locale` is `en_GB` or `fr_FR`, `twitter:card` is `summary_large_image`, `og:image` and `twitter:image` are the same `https://antoinelaborderie.com/static/og-image.png?v=...` URL, and that path answers 200 as `image/png`.
- **Proof.** `home.home-page.en.png`, `home.home-page.fr.png` and `home.home-without-javascript.no-js.png`, with the `home/` blocks of `run.log`.

## Gotchas

- The email link opens the visitor's mail client. The driver reads its `href` and does not click it. The form's draft is proved in [Project enquiry](./enquiry.md).
- External links (Malt, GitHub, LinkedIn, project sites) are read, not followed. Their destinations are outside this site, and the Malt links open in the same tab.
- The copy differs per locale. Assert structure and cross-checks such as cards against JSON-LD, not sentences, so a content edit in both languages does not break the map.
- `src/main.rs` tests lock exact English and French strings and reject a day rate. `build-and-deploy/ci-checks` runs them.
- The contact section holds the only form. A change that adds a second form makes `home-contact` fail on purpose.
- The six service cards, the six offer pages and the six `Service` items in JSON-LD change together. [Detail pages](./detail-pages.md) covers the pages.
