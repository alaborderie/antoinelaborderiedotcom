use super::*;
use axum::{
    body::{to_bytes, Body},
    http::Request,
};
use std::collections::BTreeMap;
use tower::ServiceExt;

const SEGMENTS: &[&str] = &[
    "",
    "fr",
    "FR",
    "en",
    "concept",
    "concept-spatial",
    "legal-notice",
    "mentions-legales",
    "static",
    "styles.css",
    "favicon.svg",
    "x",
    "..",
    "%2e%2e",
    "%2F",
    "src",
    "main.rs",
];
const HOSTS: &[&str] = &[
    "antoinelaborderie.com",
    "www.antoinelaborderie.com",
    "WWW.antoinelaborderie.com:443",
];
const QUERIES: &[&str] = &["", "?utm_source=x&v=1"];
const PAGES: &[&str] = &[
    "/",
    "/fr",
    "/legal-notice",
    "/fr/mentions-legales",
    "/robots.txt",
    "/sitemap.xml",
    "/favicon.ico",
];

struct Hop {
    status: StatusCode,
    location: Option<String>,
    cache: String,
    hsts: bool,
    body: String,
}

async fn send(host: &str, target: &str) -> Hop {
    let response = app(Settings::default())
        .oneshot(
            Request::get(target)
                .header(header::HOST, host)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let h = response.headers();
    let hop = |name| {
        h.get(name)
            .map(|v: &HeaderValue| v.to_str().unwrap_or("<non-ascii>").to_owned())
    };
    let (status, location, cache, hsts) = (
        response.status(),
        hop(header::LOCATION),
        hop(header::CACHE_CONTROL).unwrap_or_default(),
        hop(header::STRICT_TRANSPORT_SECURITY).as_deref() == Some("max-age=31536000"),
    );
    let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    Hop {
        status,
        location,
        cache,
        hsts,
        body: String::from_utf8_lossy(&body).into_owned(),
    }
}

fn is_french(path: &str) -> bool {
    path == "/fr" || path.starts_with("/fr/")
}

type Finding = (&'static str, String);

async fn findings(
    host: &str,
    query: &str,
    targets: &[String],
    static_files: &[String],
) -> Vec<Finding> {
    let mut found = vec![];
    for start in targets {
        let first = format!("{start}{query}");
        let (mut host_now, mut target) = (host.to_owned(), first.clone());
        let mut seen = vec![];
        loop {
            let hop = send(&host_now, &target).await;
            let example = format!(
                "Host {host} GET {first} ... hop {}: {target} -> {} {}",
                seen.len(),
                hop.status,
                hop.location.as_deref().unwrap_or_default()
            );
            let mut note = |rule| found.push((rule, example.clone()));
            if !hop.hsts {
                note("EveryResponseHasHsts");
            }
            let failed = hop.status.is_client_error() || hop.status.is_server_error();
            if failed && hop.cache != "no-store" {
                note("ErrorsAreNeverCached");
            }
            if hop.status.is_server_error() {
                note("NoServerError");
            }
            let path = target.split('?').next().unwrap().to_owned();
            if hop.status == StatusCode::NOT_FOUND {
                let french = path.starts_with("/fr/") || path.starts_with("/static/fr/");
                let lang = if french { "fr" } else { "en" };
                if !hop.body.contains(&format!("<html lang=\"{lang}\"")) {
                    note("NotFoundPageSpeaksTheUrlLanguage");
                }
            }
            if hop.status == StatusCode::OK {
                if path.starts_with("/static/") {
                    if !static_files.contains(&hop.body) {
                        note("StaticServesOnlyFilesUnderStatic");
                    }
                } else if !PAGES.contains(&path.as_str()) {
                    note("OnlyKnownPagesAnswer200");
                }
            }
            if !hop.status.is_redirection() {
                break;
            }
            let Some(location) = hop.location else {
                note("RedirectHasLocation");
                break;
            };
            let next = if let Some(rest) = location.strip_prefix(SITE_URL) {
                host_now = "antoinelaborderie.com".into();
                rest.to_owned()
            } else if location.starts_with('/') && !location.starts_with("//") {
                location
            } else {
                note("RedirectsStayOnSite");
                break;
            };
            let next_path = next.split('?').next().unwrap();
            if is_french(&path) && !is_french(next_path) && PAGES.contains(&next_path) {
                note("RedirectsKeepTheLanguage");
            }
            if !next.ends_with(query) {
                note("RedirectsKeepTheQuery");
            }
            let hop = (host_now.clone(), next.clone());
            if seen.contains(&hop) {
                note("NoRedirectLoop");
                break;
            }
            seen.push(hop);
            if seen.len() > 2 {
                note("AtMostTwoRedirects");
                break;
            }
            target = next;
        }
    }
    found
}

#[tokio::test(flavor = "multi_thread")]
async fn every_url_in_the_bound_follows_the_redirect_rules() {
    let mut targets = vec![];
    for a in SEGMENTS {
        targets.push(format!("/{a}"));
        for b in SEGMENTS {
            targets.push(format!("/{a}/{b}"));
            for c in ["", "fr", "styles.css", "x", ".."] {
                targets.push(format!("/{a}/{b}/{c}"));
            }
        }
    }
    targets.sort();
    targets.dedup();
    let targets: &'static [String] = targets.leak();
    let static_files: &'static [String] = std::fs::read_dir("static")
        .unwrap()
        .map(|e| String::from_utf8_lossy(&std::fs::read(e.unwrap().path()).unwrap()).into_owned())
        .collect::<Vec<_>>()
        .leak();
    let runs: Vec<_> = HOSTS
        .iter()
        .flat_map(|host| QUERIES.iter().map(move |query| (host, query)))
        .map(|(host, query)| tokio::spawn(findings(host, query, targets, static_files)))
        .collect();
    let mut broken: BTreeMap<&str, (usize, String)> = BTreeMap::new();
    for run in runs {
        for (rule, example) in run.await.unwrap() {
            broken.entry(rule).or_insert((0, example)).0 += 1;
        }
    }
    let report: Vec<_> = broken
        .iter()
        .map(|(rule, (count, example))| format!("{rule} broken {count}x, e.g. {example}"))
        .collect();
    assert!(report.is_empty(), "{}", report.join("\n"));
}
