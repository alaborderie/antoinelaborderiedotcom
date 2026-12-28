---
name: antoinelaborderiedotcom
description: >
  Architecture and editing context for Antoine Laborderie's bilingual portfolio (antoinelaborderie.com). Use when updating its content, fixing the Rust/Axum/Askama application, or preparing its deployment.
metadata:
  author: alaborderie
  version: 1.2.0
---

# antoinelaborderiedotcom — Personal Portfolio

**Repo**: https://github.com/alaborderie/antoinelaborderiedotcom
**Live**: https://antoinelaborderie.com
**Status**: Active

Run every command from the repository root.

## Purpose

Bilingual freelance portfolio (English at `/`, French at `/fr`) for Antoine Laborderie, a Bordeaux-based full-stack engineer focused on DevEx, AI, and agentic coding.

Public offer: fixed-price projects, quote on request. Contact is `mailto:antoine.laborderie@gmail.com` and the Malt profile. Keep that offer. The home-page tests reject the strings `€600` and `600 €`.

## Where things are

One Rust binary serves every page. Askama compiles `templates/` into it, and the pages embed `static/styles.css` and `static/main.js`, so an edit to any of them needs a rebuild. Askama fails the build when a template does not compile. The server reads the rest of `static/` from its working directory at run time.

- `src/main.rs` holds the routes, the redirects, the cache and security headers, the home page metadata and the tests.
- `src/pages.rs` holds the text and the path of every detail page: case studies, offers, profile and guides.
- `templates/content/en.html` and `templates/content/fr.html` hold the home page text.
- `src/structured_data/` holds the JSON-LD of the home pages.
- `templates/analytics.html` holds the PostHog options and events.

Pages stay usable without JavaScript: the document starts as `studio-no-js`. TLS terminates upstream, so the app redirects only the `www` host. When the font file changes, change the version in its name, because browsers cache it for a year.

## Editing content

Change both languages together:

1. `templates/content/en.html` and `templates/content/fr.html`
2. Titles, descriptions, and canonicals in `english()` / `french()` in `src/main.rs`
3. `src/structured_data/en.json` and `src/structured_data/fr.json`
4. The matching assertions in `src/main.rs` (`cargo test`)

When the public content revision date changes, update `LAST_MODIFIED` (sitemap `lastmod` only). When `static/styles.css`, `static/main.js`, or a social image changes, bump `ASSET_VERSION` in `src/main.rs`. Both constants are dates of the content or asset revision, not the request or build time.

Legal copy is `templates/legal.html` (publisher, OVH host, PostHog analytics). Keep its analytics text in line with the options and events in `templates/analytics.html` and with three PostHog project settings outside the repo: cookieless tracking on, client IP data discarded, events retention 13 months.

## Local development

[docs/local.md](../../../docs/local.md) says how to start the site. `.github/workflows/rust.yml` lists the checks that gate a pull request.

To prove a change in the running site, use the `verify-antoinelaborderiedotcom` skill. Its `features/` directory maps every user-facing feature to the journey that proves it.

## Deployment

The Kubernetes manifest lives outside this repository, in `landing-website.yaml` of `alaborderie/k3s-ovh-config`. On `main`, `.github/workflows/rust.yml` publishes the image to GHCR and restarts `deployment/landing-website` over SSH. A change is not live until that workflow ends. The legal notice names OVH SAS as the host.

### Analytics key

The server reads the PostHog project API key from `POSTHOG_KEY` once, at startup, and logs whether analytics is on or off, never the key. When the variable is unset, empty, or holds anything but letters, digits, `_` and `-`, no page contacts PostHog. No key lives in this repository.

To turn analytics on:

1. In PostHog Cloud EU (`eu.posthog.com`), create a project for this site alone. Turn on cookieless tracking, discard client IP data and set events retention to 13 months, as the legal notice promises. Copy its project API key (`phc_…`).
2. In `alaborderie/k3s-ovh-config`, add the GitHub Actions secret `LANDING_POSTHOG_KEY` with that key, then run its `Deploy to K3s VPS` workflow. Ansible renders the Secret `landing-website-secrets` (key `posthog-key`), the Deployment maps it to `POSTHOG_KEY`, and the pods restart when the Secret changes.

Locally, `POSTHOG_KEY=phc_… cargo run` turns the snippet on.
