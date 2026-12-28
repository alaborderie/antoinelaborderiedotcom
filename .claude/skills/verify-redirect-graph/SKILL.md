---
name: verify-redirect-graph
description: Exhaustively check, up to a bound, every URL a visitor or crawler can reach on antoinelaborderie.com through the real Axum router, following redirects like a browser - loops, hop count, off-site redirects, language, query loss, error caching, HSTS, 404 language, files served from static/. Use before changing routes, redirects, the fallback or not_found, the www redirect or Cache-Control/HSTS policy in http_policy, or the /static ServeDir in src/main.rs.
---

# verify-redirect-graph

**Promise.** Every link to the site (old `/concept` URLs, trailing slashes, `www.`, typos) lands on the right page in its language within two redirects, never leaves the site, and errors are never cached.

```sh
cargo test redirect_graph
```

The check is `src/redirect_graph.rs`. `cargo test` runs it with the other tests, so CI runs it on every pull request and before each deploy. A failure names each broken rule, how many requests broke it and one example. The bound is the `SEGMENTS`, `HOSTS` and `QUERIES` constants.

Fix the router when a rule breaks. Change a rule only when Antoine changes the promise. On 2026-11-10 he chose French for 404 pages under `/static/fr/`, and `NotFoundPageSpeaksTheUrlLanguage` includes it.

Not covered: methods other than GET, compressed responses, paths outside the bound, and what Traefik does before the app.
