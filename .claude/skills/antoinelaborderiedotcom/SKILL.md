---
name: antoinelaborderiedotcom
description: >
  Architecture and editing context for Antoine Laborderie's bilingual portfolio (antoinelaborderie.com). Use when updating its content, fixing the Rust/Axum/Askama application, or preparing its deployment.
metadata:
  author: alaborderie
  version: 1.1.2
---

# antoinelaborderiedotcom — Personal Portfolio

**Repo**: https://github.com/alaborderie/antoinelaborderiedotcom
**Live**: https://antoinelaborderie.com
**Status**: Active

Run every command from the repository root.

## Purpose

Bilingual freelance portfolio (English at `/`, French at `/fr`) for Antoine Laborderie, a Bordeaux-based full-stack engineer focused on DevEx, AI, and agentic coding.

Public offer: fixed-price projects, quote on request. Contact is `mailto:antoine.laborderie@gmail.com` and the Malt profile. Keep that offer. The home-page tests reject the strings `€600` and `600 €`.

## Architecture

```
.
├── src/
│   ├── main.rs                 — Axum server, routes, handlers, tests (port 3000)
│   └── structured_data/        — JSON-LD included into the home pages
│       ├── en.json
│       └── fr.json
├── templates/                  — Askama templates (compiled into the binary)
│   ├── index.html              — Home shell: SEO, Open Graph, PostHog, JSON-LD
│   ├── content/en.html         — English home copy
│   ├── content/fr.html         — French home copy
│   ├── page.html               — Shared chrome for legal and 404 pages
│   ├── legal.html
│   └── 404.html
├── static/                     — Runtime assets (CSS, JS, portrait, social image)
├── Cargo.toml
├── Dockerfile
└── .github/workflows/rust.yml  — CI, image publish, deployment restart
```

One Rust binary serves every page. Askama compiles `templates/` into the binary at build time. `static/` is read from the process working directory at runtime.

## Tech Stack

| Component | Technology |
|-----------|------------|
| Server | Rust 2021, Axum 0.8, Tokio |
| Templates | Askama 0.13, directory `templates/` |
| HTTP | Tower and tower-http (static files, gzip, brotli) |
| Styling | Hand-written CSS in `static/styles.css` |
| Font | Schibsted Grotesk, a variable Latin subset in `static/schibsted-grotesk-v1.woff2`, preloaded and cached for a year. Change the version in the file name when the file changes |
| Client script | `static/main.js` (progressive enhancement) |
| Analytics | PostHog Cloud EU (`eu.i.posthog.com`) on the home page only (`templates/index.html`), with `cookieless_mode: "always"`, autocapture and session recording off. The project key comes from the `POSTHOG_KEY` environment variable at startup. Without it no page loads PostHog |
| Structured data | `src/structured_data/{en,fr}.json` for the home pages, `structured_data()` in `src/pages.rs` for the detail pages |

`static/main.js` animates the home page. The templates hold every word: the script turns the list of portal elements into a graph and a card, plays the interview line by line, and moves the pet food bag through its six steps. The waves, the portrait outline and the two liquid shapes (WebGL) are decoration. Each scene starts when it is on screen, stops when it leaves, and shows its final state under reduced motion. Pages stay usable without the script: the document starts as `studio-no-js`.

`over 9,000` links to a Dragon Ball Z scene on YouTube. The script opens it in a dialog from `www.youtube-nocookie.com`, which the CSP allows in `frame-src`. Nothing contacts YouTube before the click, and the legal notice says so.

## Routes

| Path | Behavior |
|------|----------|
| `/` | English home |
| `/fr` | French home |
| `/legal-notice`, `/fr/mentions-legales` | Localized legal notice |
| `/en`, trailing slashes, `/concept`, `/concept-spatial` | Permanent redirects to `/` or `/fr` |
| `www.antoinelaborderie.com` | 301 to the apex, preserving path and query. TLS terminates upstream, so the app only redirects the `www` host |
| `/robots.txt`, `/sitemap.xml` | Sitemap lists `/`, `/fr`, and both legal URLs, with `lastmod` from `LAST_MODIFIED` |
| `/favicon.ico` | `static/favicon.svg` |
| `/static/*` | `ServeDir` over `static/` |
| anything else | Bilingual 404 (`noindex`) |

Response policy in `http_policy`: HSTS `max-age=31536000`; `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy: camera=(), microphone=(), geolocation=()`; a CSP allowing inline site assets and PostHog and frames from `www.youtube-nocookie.com`, while forbidding objects and any site that frames this one; HTML `public, max-age=300`; static assets `public, max-age=86400`; errors `no-store`. Home templates append `?v={ASSET_VERSION}` to CSS, JS, and the Open Graph image.

## Page sections

Home anchors, in order: `#peaksys`, `#hellowork`, `#royalcanin` (all inside `#projects`), `#about`, `#services`, `#guides`, `#faq`, `#contact`.

- **Hero**: job title, link to the contact form, experience, missions, location and terms
- **Missions**: one full screen each for Peaksys, HelloWork and Royal Canin. The interview and the bag are invented examples
- **Background**: main technologies, Cosmo Connected, Drivn, Michel Paris
- **Services**: six fixed-price offers, each a row that links to its page
- **Method**, **Guides**, **Questions**, **Contact** (email form, Malt)

The French copy says "repository", never "dépôt". Shared pieces are `templates/content/contact.html`, `portrait.html`, `bag.svg` and `chevron.svg`.

Visible copy, `<title>`, meta description, and JSON-LD service names are the same facts in two languages. `src/main.rs` tests assert the English and French strings, the six service names, canonical URLs, and the absence of a day rate.

## Editing content

Change both languages together:

1. `templates/content/en.html` and `templates/content/fr.html`
2. Titles, descriptions, and canonicals in `english()` / `french()` in `src/main.rs`
3. `src/structured_data/en.json` and `src/structured_data/fr.json`
4. The matching assertions in `src/main.rs` (`cargo test`)

When the public content revision date changes, update `LAST_MODIFIED` (sitemap `lastmod` only). When `static/styles.css`, `static/main.js`, or a social image changes, bump `ASSET_VERSION` in `src/main.rs`. Both constants are dates of the content or asset revision, not the request or build time.

Legal copy is `templates/legal.html` (publisher, OVH host, PostHog analytics). Keep its analytics text in line with the `posthog.init` options in `templates/index.html` and with three PostHog project settings outside the repo: cookieless tracking on, client IP data discarded, events retention 13 months. It extends `templates/page.html`.

## Local development

```bash
cargo run
```

Open http://localhost:3000. The listener binds `0.0.0.0:3000`.

Checks that match CI:

```bash
cargo fmt -- --check
cargo clippy -- -D warnings
cargo test
cargo build --release
npm test
```

To prove a change in the running site, use the `verify-antoinelaborderiedotcom` skill. Its `features/` directory maps every user-facing feature to the journey that proves it.

Template edits need a rebuild. Askama fails the build when a template does not compile.

## Deployment

Workflow: `.github/workflows/rust.yml`.

On every pull request and on every push to `main`:

1. `build` — `cargo build --release`
2. `fmt` — `cargo fmt -- --check`
3. `clippy` — `cargo clippy -- -D warnings`
4. `test` — `cargo test`
5. `browser` — `npm ci`, the Chromium headless shell, then `npm test`

On `main` only, after those five jobs:

6. `deploy` builds `Dockerfile` and pushes `ghcr.io/alaborderie/antoinelaborderiedotcom:latest` (GHCR login uses `secrets.PAT_TOKEN`)
7. `rollout` SSHes to the VPS and runs `sudo kubectl rollout restart deployment landing-website`

The Kubernetes manifest lives outside this repository, in `landing-website.yaml` of `alaborderie/k3s-ovh-config`. The workflow publishes the image and restarts `deployment/landing-website`. The legal notice names OVH SAS as the host.

### Analytics key

The server reads the PostHog project API key from `POSTHOG_KEY` once, at startup, and logs whether analytics is on or off, never the key. When the variable is unset, empty, or holds anything but letters, digits, `_` and `-`, the home pages ship no PostHog snippet and no page contacts PostHog. No key lives in this repository.

To turn analytics on:

1. In PostHog Cloud EU (`eu.posthog.com`), create a project for this site alone. Turn on cookieless tracking, discard client IP data and set events retention to 13 months, as the legal notice promises. Copy its project API key (`phc_…`).
2. In `alaborderie/k3s-ovh-config`, add the GitHub Actions secret `LANDING_POSTHOG_KEY` with that key, then run its `Deploy to K3s VPS` workflow. Ansible renders the Secret `landing-website-secrets` (key `posthog-key`), the Deployment maps it to `POSTHOG_KEY`, and the pods restart when the Secret changes.

Locally, `POSTHOG_KEY=phc_… cargo run` turns the snippet on.

The image is a multi-stage build: `cargo install --path .` in the Rust stage, then a Debian stage with the binary and `static/` copied to `/app/static`. Templates are already inside the binary. The container `WORKDIR` is `/app`, which is what `ServeDir::new("static")` expects.

## Key files

| File | Purpose |
|------|---------|
| `src/main.rs` | Routes, cache and host policy, page metadata, tests |
| `src/structured_data/` | Schema.org JSON-LD for both locales |
| `templates/` | Askama HTML |
| `static/styles.css` | All styling |
| `static/main.js` | Progressive enhancement |
| `Cargo.toml` | Package manifest |
| `Dockerfile` | Runtime image (binary + `static/`) |
| `.github/workflows/rust.yml` | CI, GHCR publish, rollout restart |

## Agent notes

- Keep English and French copy, metadata, and JSON-LD aligned, then update the tests that lock those strings.
- Public pricing stays fixed-price, quote on request.
- CSS and JS are source files served as-is.
- A content change is not live until the `main` workflow pushes the image and the rollout restarts `landing-website`.
