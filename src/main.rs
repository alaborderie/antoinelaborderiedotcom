mod pages;
use askama::Template;
use axum::{
    extract::{OriginalUri, Request, State},
    http::{header, uri::Authority, HeaderName, HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{Html, IntoResponse, Redirect, Response},
    routing::get,
    Router,
};
use std::fmt::{self, Write as _};
use tower_http::{compression::CompressionLayer, services::ServeDir};

const SITE_URL: &str = "https://antoinelaborderie.com";
// Content revision date, not the date of the request or build.
const LAST_MODIFIED: &str = "2026-12-24";
// Bump when CSS, JavaScript or social images change, including same-day releases.
const ASSET_VERSION: &str = "2026-12-24";
const PUBLIC_SECURITY_HEADERS: [(&str, &str); 5] = [
    ("x-content-type-options", "nosniff"),
    ("x-frame-options", "DENY"),
    ("referrer-policy", "strict-origin-when-cross-origin"),
    (
        "permissions-policy",
        "camera=(), microphone=(), geolocation=()",
    ),
    (
        "content-security-policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline' https://*.posthog.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.posthog.com; connect-src 'self' https://*.posthog.com; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    ),
];

/// Serialized JSON-LD embedded as its own script element. Escaping the
/// document here keeps the template free of raw script interpolation.
pub(crate) struct JsonLd<T>(T);

impl<T> JsonLd<T> {
    pub(crate) fn new(json: T) -> Self {
        Self(json)
    }
}

impl<T: AsRef<str>> fmt::Display for JsonLd<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("<script type=\"application/ld+json\">")?;
        for ch in self.0.as_ref().chars() {
            match ch {
                '<' => f.write_str("\\u003c")?,
                '>' => f.write_str("\\u003e")?,
                '&' => f.write_str("\\u0026")?,
                '\u{2028}' => f.write_str("\\u2028")?,
                '\u{2029}' => f.write_str("\\u2029")?,
                ch => f.write_char(ch)?,
            }
        }
        f.write_str("</script>")
    }
}

impl<T: AsRef<str>> askama::filters::HtmlSafe for JsonLd<T> {}

#[derive(Template)]
#[template(path = "index.html")]
struct IndexTemplate {
    script: &'static str,
    styles: &'static str,
    asset_version: &'static str,
    lang: &'static str,
    title: &'static str,
    description: &'static str,
    canonical: &'static str,
    og_locale: &'static str,
    og_image_alt: &'static str,
    is_french: bool,
    json_ld: JsonLd<&'static str>,
    posthog_key: Option<&'static str>,
    calendly_url: Option<&'static str>,
}

#[derive(Template)]
#[template(path = "legal.html")]
struct LegalTemplate {
    styles: &'static str,
    is_french: bool,
    canonical: &'static str,
}

#[derive(Template)]
#[template(path = "404.html")]
struct NotFoundTemplate {
    styles: &'static str,
    is_french: bool,
}

/// Reads the PostHog project API key from the environment. Analytics stays off
/// when it is missing or is not a token the page can embed as is.
fn posthog_key(raw: Option<String>) -> Option<&'static str> {
    let key = raw?.trim().to_owned();
    if key.is_empty() {
        return None;
    }
    if !key
        .bytes()
        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        eprintln!("POSTHOG_KEY holds characters a PostHog project key never has; analytics is off");
        return None;
    }
    Some(Box::leak(key.into_boxed_str()))
}

#[derive(Clone, Copy, Default)]
struct Settings {
    posthog_key: Option<&'static str>,
    calendly_url: Option<&'static str>,
}

fn booking_link(raw: &str) -> Option<&str> {
    let url = raw.trim();
    let path = url.strip_prefix("https://calendly.com/")?;
    (!path.is_empty()
        && path.split('/').all(|segment| {
            !segment.is_empty()
                && segment
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
        }))
    .then_some(url)
}

fn app(settings: Settings) -> Router {
    Router::new()
        .merge(pages::routes())
        .route("/", get(english))
        .route("/fr", get(french))
        .route("/legal-notice", get(legal_english))
        .route("/fr/mentions-legales", get(legal_french))
        .route(
            "/legal-notice/",
            get(|| async { Redirect::permanent("/legal-notice") }),
        )
        .route(
            "/fr/mentions-legales/",
            get(|| async { Redirect::permanent("/fr/mentions-legales") }),
        )
        .route("/en", get(|| async { Redirect::permanent("/") }))
        .route("/en/", get(|| async { Redirect::permanent("/") }))
        .route("/fr/", get(|| async { Redirect::permanent("/fr") }))
        .route("/concept", get(|| async { Redirect::permanent("/") }))
        .route("/concept/fr", get(|| async { Redirect::permanent("/fr") }))
        .route("/concept/", get(|| async { Redirect::permanent("/") }))
        .route("/concept/fr/", get(|| async { Redirect::permanent("/fr") }))
        .route(
            "/concept-spatial",
            get(|| async { Redirect::permanent("/") }),
        )
        .route(
            "/concept-spatial/fr",
            get(|| async { Redirect::permanent("/fr") }),
        )
        .route(
            "/concept-spatial/",
            get(|| async { Redirect::permanent("/") }),
        )
        .route(
            "/concept-spatial/fr/",
            get(|| async { Redirect::permanent("/fr") }),
        )
        .route("/robots.txt", get(robots))
        .route("/sitemap.xml", get(sitemap))
        .route("/favicon.ico", get(favicon))
        .nest_service(
            "/static",
            ServeDir::new("static").not_found_service(get(not_found)),
        )
        .fallback(not_found)
        .layer(CompressionLayer::new())
        .layer(middleware::from_fn(http_policy))
        .with_state(settings)
}

async fn http_policy(request: Request, next: Next) -> Response {
    let query = request.uri().query().map(str::to_owned);
    let is_static = request.uri().path().starts_with("/static/");
    let is_font = is_static && request.uri().path().ends_with(".woff2");
    let is_www = request
        .headers()
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
        .and_then(|host| host.parse::<Authority>().ok())
        .is_some_and(|host| {
            host.host()
                .eq_ignore_ascii_case("www.antoinelaborderie.com")
        });

    let mut response = if is_www {
        let path = request
            .uri()
            .path_and_query()
            .map_or("/", |path| path.as_str());
        (
            StatusCode::MOVED_PERMANENTLY,
            [(header::LOCATION, format!("{SITE_URL}{path}"))],
        )
            .into_response()
    } else {
        next.run(request).await
    };

    if response.status().is_redirection() {
        if let (Some(query), Some(location)) = (query, response.headers().get(header::LOCATION)) {
            if let Ok(location) = location.to_str() {
                if !location.contains('?') {
                    if let Ok(location) = HeaderValue::from_str(&format!("{location}?{query}")) {
                        response.headers_mut().insert(header::LOCATION, location);
                    }
                }
            }
        }
    }

    // TLS terminates upstream. Do not redirect by URI scheme here.
    response.headers_mut().insert(
        header::STRICT_TRANSPORT_SECURITY,
        HeaderValue::from_static("max-age=31536000"),
    );
    for (name, value) in PUBLIC_SECURITY_HEADERS {
        response.headers_mut().insert(
            HeaderName::from_static(name),
            HeaderValue::from_static(value),
        );
    }
    let cache = if response.status().is_client_error() || response.status().is_server_error() {
        "no-store"
    } else if is_font {
        // Font file names carry their version, so a URL never changes content.
        "public, max-age=31536000, immutable"
    } else if is_static {
        // Templates version asset URLs; old query versions still resolve to the
        // current files, so keep a bounded lifetime rather than immutable caching.
        "public, max-age=86400"
    } else {
        "public, max-age=300"
    };
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    response
}

fn healthcheck() -> bool {
    use std::io::{Read, Write};
    use std::time::Duration;

    let listen = std::env::var("LISTEN_ADDR").unwrap_or_else(|_| "0.0.0.0:3000".into());
    let addr = match listen.rsplit_once(':') {
        Some((host, port)) if host == "0.0.0.0" || host == "[::]" => {
            format!("127.0.0.1:{port}")
        }
        _ => listen,
    };
    let Ok(mut stream) = std::net::TcpStream::connect(addr.as_str()) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
    if stream
        .write_all(b"GET /robots.txt HTTP/1.0\r\nHost: localhost\r\n\r\n")
        .is_err()
    {
        return false;
    }
    let mut response = [0u8; 64];
    let Ok(read) = stream.read(&mut response) else {
        return false;
    };
    String::from_utf8_lossy(&response[..read])
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        == Some("200")
}

fn healthcheck_requested(mut args: impl Iterator<Item = std::ffi::OsString>) -> bool {
    args.nth(1).as_deref() == Some(std::ffi::OsStr::new("--healthcheck"))
}

#[tokio::main]
async fn main() {
    if healthcheck_requested(std::env::args_os()) {
        std::process::exit(if healthcheck() { 0 } else { 1 });
    }
    let addr = std::env::var("LISTEN_ADDR").unwrap_or_else(|_| "0.0.0.0:3000".into());
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    println!(
        "Server running at http://{}",
        listener.local_addr().unwrap()
    );
    let posthog_key = posthog_key(std::env::var("POSTHOG_KEY").ok());
    println!(
        "PostHog analytics {}",
        if posthog_key.is_some() { "on" } else { "off" }
    );
    let calendly_url = std::env::var("CALENDLY_URL").ok().and_then(|raw| {
        booking_link(raw.trim_end_matches('/'))
            .map(|url| &*Box::leak(url.to_owned().into_boxed_str()))
    });
    axum::serve(
        listener,
        app(Settings {
            posthog_key,
            calendly_url,
        }),
    )
    .await
    .unwrap();
}

async fn english(State(settings): State<Settings>) -> Response {
    render(IndexTemplate {
        script: include_str!("../static/main.js"),
        styles: include_str!("../static/styles.css"),
        asset_version: ASSET_VERSION,
        lang: "en",
        title: "Freelance DevEx & AI Engineer in Bordeaux | Antoine Laborderie",
        description: "Freelance full-stack engineer in Bordeaux, France. I automate reviews and migrations, build developer portals and integrate AI into products. Fixed-price projects.",
        canonical: "https://antoinelaborderie.com/",
        og_locale: "en_GB",
        og_image_alt: "Antoine Laborderie — Full-stack engineer · DevEx & AI · Agentic coding",
        is_french: false,
        json_ld: JsonLd::new(include_str!("structured_data/en.json")),
        posthog_key: settings.posthog_key,
        calendly_url: settings.calendly_url,
    })
}
async fn french(State(settings): State<Settings>) -> Response {
    render(IndexTemplate {
        script: include_str!("../static/main.js"),
        styles: include_str!("../static/styles.css"),
        asset_version: ASSET_VERSION,
        lang: "fr",
        title: "Développeur freelance à Bordeaux · DevEx & IA | Antoine Laborderie",
        description: "Développeur full stack à Bordeaux, j’automatise vos revues de code et vos migrations, crée vos outils internes et intègre l’IA à vos applications. Au forfait.",
        canonical: "https://antoinelaborderie.com/fr",
        og_locale: "fr_FR",
        og_image_alt: "Antoine Laborderie — Développeur Full Stack · DevEx & IA · Agentic coding",
        is_french: true,
        json_ld: JsonLd::new(include_str!("structured_data/fr.json")),
        posthog_key: settings.posthog_key,
        calendly_url: settings.calendly_url,
    })
}

async fn legal_english() -> Response {
    render(LegalTemplate {
        styles: include_str!("../static/styles.css"),
        is_french: false,
        canonical: "https://antoinelaborderie.com/legal-notice",
    })
}

async fn legal_french() -> Response {
    render(LegalTemplate {
        styles: include_str!("../static/styles.css"),
        is_french: true,
        canonical: "https://antoinelaborderie.com/fr/mentions-legales",
    })
}

async fn not_found(OriginalUri(uri): OriginalUri) -> Response {
    let mut response = render(NotFoundTemplate {
        styles: include_str!("../static/styles.css"),
        is_french: uri.path().starts_with("/fr/") || uri.path().starts_with("/static/fr/"),
    });
    if response.status().is_success() {
        *response.status_mut() = StatusCode::NOT_FOUND;
    }
    response
}

fn render(template: impl Template) -> Response {
    match template.render() {
        Ok(body) => Html(body).into_response(),
        Err(error) => {
            eprintln!("Template rendering failed: {error}");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

async fn robots() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
        format!("User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n"),
    )
}
async fn sitemap() -> impl IntoResponse {
    let pairs = [("/", "/fr"), ("/legal-notice", "/fr/mentions-legales")];
    let entries = pairs.into_iter().chain(pages::PAGES.iter().map(|[en,fr]| (en.path, fr.path)))
    .flat_map(|(en, fr)| [en, fr].map(|path| format!(
        r#"<url><loc>{SITE_URL}{path}</loc><lastmod>{LAST_MODIFIED}</lastmod><xhtml:link rel="alternate" hreflang="en" href="{SITE_URL}{en}"/><xhtml:link rel="alternate" hreflang="fr" href="{SITE_URL}{fr}"/><xhtml:link rel="alternate" hreflang="x-default" href="{SITE_URL}{en}"/></url>"#
    ))).collect::<Vec<_>>().join("\n");
    (
        [(header::CONTENT_TYPE, "application/xml; charset=utf-8")],
        format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
{entries}
</urlset>"#
        ),
    )
}
async fn favicon() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "image/svg+xml")],
        include_str!("../static/favicon.svg"),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{to_bytes, Body},
        http::Request,
    };
    use tower::ServiceExt;

    async fn request(path: &str) -> (StatusCode, axum::http::HeaderMap, String) {
        request_with(None, path).await
    }

    async fn request_with(
        posthog_key: Option<&'static str>,
        path: &str,
    ) -> (StatusCode, axum::http::HeaderMap, String) {
        let response = app(Settings {
            posthog_key,
            ..Default::default()
        })
        .oneshot(Request::get(path).body(Body::empty()).unwrap())
        .await
        .unwrap();
        let status = response.status();
        let headers = response.headers().clone();
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        (status, headers, String::from_utf8_lossy(&body).into_owned())
    }

    #[tokio::test]
    async fn page_carries_its_own_release_assets() {
        for path in [
            "/",
            "/fr",
            "/legal-notice",
            "/fr/mentions-legales",
            "/missing",
        ] {
            let (_, _, html) = request(path).await;
            assert!(
                html.contains(include_str!("../static/styles.css")),
                "{path}"
            );
            assert!(!html.contains("href=\"/static/styles.css"), "{path}");
            if path == "/" || path == "/fr" {
                assert!(html.contains(include_str!("../static/main.js")), "{path}");
                assert!(!html.contains("src=\"/static/main.js"), "{path}");
            }
        }
    }

    #[tokio::test]
    async fn french_static_not_found_uses_explicit_locale_contract() {
        for path in ["/fr/missing", "/static/fr/", "/static/fr/missing.css"] {
            let (status, headers, html) = request(path).await;
            assert_eq!(status, StatusCode::NOT_FOUND);
            assert_eq!(headers[header::CACHE_CONTROL], "no-store");
            assert!(html.contains("<html lang=\"fr\""), "{path}");
        }
    }

    #[tokio::test]
    async fn serves_indexable_localized_pages_with_complete_metadata() {
        let (status, _, en) = request("/").await;
        assert_eq!(status, StatusCode::OK);
        assert!(en.contains("<html lang=\"en\""));
        assert!(en.contains("Freelance DevEx &#38; AI Engineer in Bordeaux | Antoine Laborderie"));
        assert!(en.contains("Less repetitive"));
        assert!(en.contains("rel=\"canonical\" href=\"https://antoinelaborderie.com/\""));
        assert!(en.contains("property=\"og:type\" content=\"profile\""));
        assert!(en.contains("name=\"twitter:card\" content=\"summary_large_image\""));
        assert!(en.contains("href=\"/fr\""));
        assert!(!en.contains("noindex"));
        assert_eq!(en.matches("<h1").count(), 1);
        assert_json_ld_is_valid(&en);

        let (status, _, fr) = request("/fr").await;
        assert_eq!(status, StatusCode::OK);
        assert!(fr.contains("<html lang=\"fr\""));
        assert!(
            fr.contains("Développeur freelance à Bordeaux · DevEx &#38; IA | Antoine Laborderie")
        );
        assert!(fr.contains("Moins de tâches"));
        assert!(fr.contains("rel=\"canonical\" href=\"https://antoinelaborderie.com/fr\""));
        assert!(fr.contains("property=\"og:locale\" content=\"fr_FR\""));
        assert!(fr.contains("href=\"/\""));
        assert!(!fr.contains("noindex"));
        assert_eq!(fr.matches("<h1").count(), 1);
        assert_json_ld_is_valid(&fr);
    }

    #[tokio::test]
    async fn serves_machine_and_public_assets_with_real_404s() {
        let (_, headers, robots) = request("/robots.txt").await;
        assert_eq!(headers[header::CONTENT_TYPE], "text/plain; charset=utf-8");
        assert!(robots.contains("Sitemap:"));
        let (_, headers, sitemap) = request("/sitemap.xml").await;
        assert_eq!(
            headers[header::CONTENT_TYPE],
            "application/xml; charset=utf-8"
        );
        assert!(sitemap.contains("<loc>https://antoinelaborderie.com/fr</loc>"));
        assert!(!sitemap.contains("concept"));
        assert_eq!(request("/favicon.ico").await.0, StatusCode::OK);
        assert_eq!(request("/static/styles.css").await.0, StatusCode::OK);
        assert_eq!(request("/static/main.js").await.0, StatusCode::OK);
        assert_eq!(
            request("/static/concept.css").await.0,
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            request("/static/concept-spatial.js").await.0,
            StatusCode::NOT_FOUND
        );
        assert_eq!(request("/missing").await.0, StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn permanently_redirects_legacy_and_trailing_slash_routes() {
        for (path, location) in [
            ("/en", "/"),
            ("/en/", "/"),
            ("/fr/", "/fr"),
            ("/legal-notice/", "/legal-notice"),
            ("/fr/mentions-legales/", "/fr/mentions-legales"),
            ("/concept", "/"),
            ("/concept/", "/"),
            ("/concept/fr", "/fr"),
            ("/concept/fr/", "/fr"),
            ("/concept-spatial", "/"),
            ("/concept-spatial/", "/"),
            ("/concept-spatial/fr", "/fr"),
            ("/concept-spatial/fr/", "/fr"),
        ] {
            let (status, headers, _) = request(path).await;
            assert_eq!(status, StatusCode::PERMANENT_REDIRECT);
            assert_eq!(headers[header::LOCATION], location);
            let query = "utm_source=newsletter&tag=a%2Fb&tag=c+ d".replace(' ', "%20");
            let (status, headers, _) = request(&format!("{path}?{query}")).await;
            assert_eq!(status, StatusCode::PERMANENT_REDIRECT);
            assert_eq!(headers[header::LOCATION], format!("{location}?{query}"));
        }
    }

    #[tokio::test]
    async fn serves_localized_legal_notices_with_publisher_and_host_details() {
        for (path, lang, heading, alternate, analytics) in [
            (
                "/legal-notice",
                "en",
                "Legal notice",
                "/fr/mentions-legales",
                [
                    "configured without cookies",
                    "how far it was scrolled",
                    "kept for 13 months",
                ],
            ),
            (
                "/fr/mentions-legales",
                "fr",
                "Mentions légales",
                "/legal-notice",
                [
                    "configuré sans cookies",
                    "profondeur de défilement",
                    "conservées 13 mois",
                ],
            ),
        ] {
            let (status, _, body) = request(path).await;
            assert_eq!(status, StatusCode::OK);
            for text in [
                heading,
                "Antoine Laborderie",
                "844 240 168 00030",
                "55 rue de la Peloue",
                "33127 Saint-Jean-d’Illac",
                "OVH SAS",
                "2 rue Kellermann",
                "59100 Roubaix",
                "https://www.ovhcloud.com",
                "mailto:antoine.laborderie@gmail.com",
                "PostHog Cloud EU",
                "https://www.cnil.fr",
            ]
            .into_iter()
            .chain(analytics)
            {
                assert!(body.contains(text), "{path}: missing {text}");
            }
            assert!(body.contains(&format!("<html lang=\"{lang}\"")));
            assert!(body.contains(&format!(
                "rel=\"canonical\" href=\"https://antoinelaborderie.com{path}\""
            )));
            assert!(body.contains(&format!("href=\"{alternate}\"")));
            assert!(!body.contains("TODO"));
        }
    }

    #[tokio::test]
    async fn public_content_loads_cookieless_posthog_eu_analytics_with_a_key() {
        for path in [
            "/",
            "/fr",
            "/fr/automatisation",
            "/work/hellowork",
            "/guides/ai-roi",
        ] {
            let (_, _, body) = request_with(Some("phc_test-key_1"), path).await;
            for text in [
                "posthog.init(\"phc_test-key_1\"",
                "api_host: \"https://eu.i.posthog.com\"",
                "cookieless_mode: \"always\"",
                "person_profiles: \"never\"",
                "autocapture: false",
                "capture_dead_clicks: false",
                "capture_heatmaps: false",
                "capture_performance: false",
                "capture_exceptions: false",
                "disable_session_recording: true",
                "disable_surveys: true",
                "email_prepared",
                "booking_clicked",
            ] {
                assert!(body.contains(text), "{path}: missing {text}");
            }
        }
        for path in [
            "/legal-notice",
            "/fr/mentions-legales",
            "/missing",
            "/fr/missing",
        ] {
            let (_, _, body) = request_with(Some("phc_test-key_1"), path).await;
            assert!(!body.contains("i.posthog.com"), "{path}: loads PostHog");
        }
    }

    #[tokio::test]
    async fn no_page_loads_analytics_without_a_key() {
        for path in [
            "/fr/automatisation",
            "/work/hellowork",
            "/",
            "/fr",
            "/legal-notice",
            "/fr/mentions-legales",
            "/missing",
            "/fr/missing",
        ] {
            let (_, _, body) = request(path).await;
            assert!(!body.contains("i.posthog.com"), "{path}: loads PostHog");
            assert!(!body.contains("email_prepared"));
            assert!(!body.contains("posthog.init"), "{path}: starts PostHog");
            assert!(!body.contains("phc_"), "{path}: embeds a PostHog key");
            assert!(!body.contains("umami"), "{path}: still loads Umami");
        }
    }

    #[test]
    fn healthcheck_flag_is_read_from_os_arguments() {
        fn check(values: &[&str]) -> bool {
            healthcheck_requested(values.iter().map(|value| (*value).into()))
        }
        assert!(!check(&["server"]));
        assert!(!check(&["server", "--other"]));
        assert!(check(&["server", "--healthcheck"]));
        assert!(check(&["other-server", "--healthcheck"]));

        #[cfg(unix)]
        {
            use std::os::unix::ffi::OsStringExt;
            let invalid = std::ffi::OsString::from_vec(vec![0xff]);
            let argv = vec![invalid.clone(), "--healthcheck".into()];
            assert!(healthcheck_requested(argv.into_iter()));
            let argv = vec!["server".into(), invalid];
            assert!(!healthcheck_requested(argv.into_iter()));
        }
    }

    #[test]
    fn posthog_key_turns_analytics_off_unless_it_is_an_embeddable_token() {
        assert_eq!(posthog_key(None), None);
        assert_eq!(posthog_key(Some(String::new())), None);
        assert_eq!(posthog_key(Some(" \n".into())), None);
        assert_eq!(posthog_key(Some("phc_a\"b".into())), None);
        assert_eq!(posthog_key(Some("phc_a</script>".into())), None);
        assert_eq!(
            posthog_key(Some(" phc_ab-1_C\n".into())),
            Some("phc_ab-1_C")
        );
    }

    #[tokio::test]
    async fn missing_pages_offer_bilingual_navigation_with_404_status() {
        for path in ["/missing", "/fr/missing", "/static/missing.css"] {
            let (status, headers, body) = request(path).await;
            assert_eq!(status, StatusCode::NOT_FOUND);
            assert_eq!(headers[header::CONTENT_TYPE], "text/html; charset=utf-8");
            assert!(body.contains("Page not found"));
            assert!(body.contains("Page introuvable"));
            assert!(body.contains("href=\"/\""));
            assert!(body.contains("href=\"/fr\""));
            assert!(body.contains("noindex"));
        }
    }

    #[tokio::test]
    async fn redirects_only_www_host_to_apex_preserving_path_and_query() {
        for host in [
            "www.antoinelaborderie.com",
            "WWW.ANTOINELABORDERIE.COM",
            "www.antoinelaborderie.com:443",
        ] {
            let response = app(Settings::default())
                .oneshot(
                    Request::get("/fr?source=www&lang=fr")
                        .header(header::HOST, host)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::MOVED_PERMANENTLY);
            assert_eq!(
                response.headers()[header::LOCATION],
                "https://antoinelaborderie.com/fr?source=www&lang=fr"
            );
            assert_eq!(
                response.headers()[header::STRICT_TRANSPORT_SECURITY],
                "max-age=31536000"
            );
        }
        for host in [
            "antoinelaborderie.com",
            "localhost:3000",
            "www.antoinelaborderie.com.attacker.example",
        ] {
            let response = app(Settings::default())
                .oneshot(
                    Request::get("/")
                        .header(header::HOST, host)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::OK);
            assert!(!response.headers().contains_key(header::LOCATION));
        }
    }

    #[tokio::test]
    async fn sends_security_and_content_appropriate_cache_headers() {
        for (path, cache) in [
            ("/", "public, max-age=300"),
            ("/fr", "public, max-age=300"),
            ("/legal-notice", "public, max-age=300"),
            ("/static/styles.css", "public, max-age=86400"),
            ("/static/main.js", "public, max-age=86400"),
            (
                "/static/overpass-v1.woff2",
                "public, max-age=31536000, immutable",
            ),
            ("/missing", "no-store"),
            ("/static/missing.css", "no-store"),
        ] {
            let (_, headers, _) = request(path).await;
            assert_eq!(
                headers[header::STRICT_TRANSPORT_SECURITY],
                "max-age=31536000",
                "{path}"
            );
            assert_eq!(headers[header::CACHE_CONTROL], cache, "{path}");
        }
    }

    #[tokio::test]
    async fn sends_baseline_security_headers_on_every_response() {
        for path in [
            "/",
            "/fr",
            "/legal-notice",
            "/robots.txt",
            "/sitemap.xml",
            "/favicon.ico",
            "/static/styles.css",
            "/en",
            "/missing",
            "/static/missing.css",
        ] {
            let (_, headers, _) = request(path).await;
            for (name, expected) in [
                ("x-content-type-options", "nosniff"),
                ("x-frame-options", "DENY"),
                ("referrer-policy", "strict-origin-when-cross-origin"),
                (
                    "permissions-policy",
                    "camera=(), microphone=(), geolocation=()",
                ),
            ] {
                assert_eq!(
                    headers.get(name).and_then(|value| value.to_str().ok()),
                    Some(expected),
                    "{path}: {name}"
                );
            }
            let csp = headers
                .get("content-security-policy")
                .and_then(|value| value.to_str().ok())
                .unwrap_or_default();
            assert!(csp.contains("default-src 'self'"), "{path}: {csp}");
            assert!(csp.contains("frame-ancestors 'none'"), "{path}: {csp}");
            assert!(csp.contains("object-src 'none'"), "{path}: {csp}");
        }

        let response = app(Settings::default())
            .oneshot(
                Request::get("/fr?source=www")
                    .header(header::HOST, "www.antoinelaborderie.com")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::MOVED_PERMANENTLY);
        assert_eq!(response.headers()["x-content-type-options"], "nosniff");
        assert_eq!(response.headers()["x-frame-options"], "DENY");
        assert!(response.headers()["content-security-policy"]
            .to_str()
            .unwrap()
            .contains("frame-ancestors 'none'"));
    }

    #[tokio::test]
    async fn links_versioned_assets_on_every_page_and_serves_them_with_caching() {
        let version = ASSET_VERSION;
        for path in ["/", "/fr"] {
            let (_, _, body) = request(path).await;
            assert_eq!(
                body.matches(&format!(
                    "content=\"https://antoinelaborderie.com/static/og-image.png?v={version}\""
                ))
                .count(),
                2
            );
        }

        for asset in ["styles.css", "main.js", "og-image.png"] {
            let response = app(Settings::default())
                .oneshot(
                    Request::get(format!("/static/{asset}?v={version}"))
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{asset}");
            assert_eq!(
                response.headers()[header::CACHE_CONTROL],
                "public, max-age=86400"
            );
        }
    }

    #[tokio::test]
    async fn negotiates_gzip_and_brotli_for_html_and_styles() {
        for path in ["/", "/static/styles.css"] {
            for encoding in ["gzip", "br"] {
                let response = app(Settings::default())
                    .oneshot(
                        Request::get(path)
                            .header(header::ACCEPT_ENCODING, encoding)
                            .body(Body::empty())
                            .unwrap(),
                    )
                    .await
                    .unwrap();
                assert_eq!(response.status(), StatusCode::OK);
                assert_eq!(response.headers()[header::CONTENT_ENCODING], encoding);
                assert!(response.headers()[header::VARY]
                    .to_str()
                    .unwrap()
                    .to_ascii_lowercase()
                    .contains("accept-encoding"));
                let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
                assert!(!bytes.is_empty());
            }
        }
    }

    #[tokio::test]
    async fn sitemap_lists_localized_pages_with_lastmod_and_reciprocal_alternates() {
        let (_, _, xml) = request("/sitemap.xml").await;
        assert_eq!(xml.matches("<url>").count(), 4 + 2 * pages::PAGES.len());
        for (path, en, fr) in [
            ("/", "/", "/fr"),
            ("/fr", "/", "/fr"),
            ("/legal-notice", "/legal-notice", "/fr/mentions-legales"),
            (
                "/fr/mentions-legales",
                "/legal-notice",
                "/fr/mentions-legales",
            ),
        ] {
            let entry = xml
                .split("<url>")
                .find(|entry| {
                    entry.contains(&format!("<loc>https://antoinelaborderie.com{path}</loc>"))
                })
                .unwrap();
            assert!(entry.contains("<lastmod>2026-12-24</lastmod>"));
            for (lang, target) in [("en", en), ("fr", fr), ("x-default", en)] {
                assert!(entry.contains(&format!(
                    "hreflang=\"{lang}\" href=\"https://antoinelaborderie.com{target}\""
                )));
            }
        }
    }

    #[tokio::test]
    async fn positions_fixed_price_services_and_email_contact_in_both_languages() {
        for (path, title, cta, services, legal) in [
            (
                "/",
                "Full-stack engineer · DevEx & AI · Agentic coding",
                "Discuss your project",
                [
                    "Find out what slows developers down",
                    "Bring agents into code review",
                    "Add an AI feature to your product",
                    "Bring your services into Backstage",
                    "Roll out changes across repositories",
                    "Ship a first version of your application",
                ],
                "/legal-notice",
            ),
            (
                "/fr",
                "Développeur Full Stack · DevEx & IA · Agentic coding",
                "Discuter de votre projet",
                [
                    "Identifiez ce qui ralentit vos développeurs",
                    "Intégrez des agents à vos revues de code",
                    "Ajoutez une fonctionnalité IA à votre produit",
                    "Réunissez vos services dans Backstage",
                    "Déployez une migration sur plusieurs dépôts",
                    "Livrez une première version de votre application",
                ],
                "/fr/mentions-legales",
            ),
        ] {
            let (_, _, body) = request(path).await;
            assert!(body.contains("href=\"#services\""));
            assert!(body.contains(cta));
            assert!(body.contains("Shepherd"));
            assert!(body.contains(&format!("href=\"{legal}\"")));
            for forbidden in [
                "LLM",
                "Claude Code",
                "600 €",
                "€600",
                "Platform Engineer —",
                "href=\"https://cosmoconnected.com\"",
            ] {
                assert!(!body.contains(forbidden), "{path}: {forbidden}");
            }
            let profile = if path == "/" {
                "/experience"
            } else {
                "/fr/parcours"
            };
            assert!(body.contains(&format!("href=\"{profile}\"")));
            assert!(request(profile).await.2.contains("Cosmo Connected"));
            let hero = body
                .split("<header class=\"threshold\"")
                .nth(1)
                .unwrap()
                .split("</header>")
                .next()
                .unwrap();
            assert!(hero.contains("href=\"#contact\""));
            assert!(hero.contains("DevEx"));
            let primary = body
                .split("class=\"final-primary\"")
                .nth(1)
                .unwrap()
                .split('>')
                .next()
                .unwrap();
            assert!(primary.contains("href=\"mailto:antoine.laborderie@gmail.com"));
            let data = assert_json_ld_is_valid(&body);
            assert_eq!(data["@graph"][0]["jobTitle"], title);
            let offered: Vec<_> = data["@graph"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|item| item["@type"] == "Service")
                .collect();
            assert_eq!(offered.len(), services.len());
            let visible_services = body
                .split("id=\"services\"")
                .nth(1)
                .unwrap()
                .split("</section>")
                .next()
                .unwrap();
            assert_eq!(
                visible_services.matches("<article>").count(),
                services.len()
            );
            for service in services {
                assert!(
                    visible_services.contains(&format!("<h3>{service}</h3>")),
                    "{path}: {service}"
                );
                assert!(offered.iter().any(|item| item["name"] == service));
            }
        }
    }

    #[tokio::test]
    async fn localized_details_have_reciprocal_routes_and_metadata() {
        let (_, _, sitemap) = request("/sitemap.xml").await;
        for [en, fr] in pages::PAGES {
            for (page, lang, other) in [(en, "en", fr), (fr, "fr", en)] {
                let (status, _, html) = request(page.path).await;
                assert_eq!(status, StatusCode::OK);
                assert!(html.contains(&format!("<html lang=\"{lang}\"")));
                assert_eq!(html.matches("<h1").count(), 1);
                assert!(html.contains(&format!(
                    "rel=\"canonical\" href=\"{SITE_URL}{}\"",
                    page.path
                )));
                assert!(html.contains(&format!("href=\"{}\"", other.path)));
                let marker = "<script type=\"application/ld+json\">";
                let data = html.split(marker).nth(1).unwrap();
                let data = data.split("</script>").next().unwrap();
                let data: serde_json::Value = serde_json::from_str(data).unwrap();
                let url = format!("{SITE_URL}{}", page.path);
                let graph = &data["@graph"];
                assert_eq!(graph[0]["@type"], "BreadcrumbList");
                assert_eq!(graph[0]["itemListElement"][1]["item"], url);
                let subject = &graph[1];
                assert!(
                    subject["url"] == url || subject["mainEntityOfPage"] == url,
                    "{url}"
                );
                assert!(sitemap.contains(&format!("<loc>{SITE_URL}{}</loc>", page.path)));
                let (status, headers, _) = request(&format!("{}/?ref=portfolio", page.path)).await;
                assert_eq!(status, StatusCode::PERMANENT_REDIRECT);
                assert_eq!(
                    headers[header::LOCATION],
                    format!("{}?ref=portfolio", page.path)
                );
            }
        }
    }

    #[tokio::test]
    async fn booking_uses_only_configured_calendly_links() {
        assert_eq!(booking_link("https://calendly.com.evil.example/me"), None);
        assert_eq!(booking_link("javascript:alert(1)"), None);
        let url = "https://calendly.com/test-user/20min";
        for path in ["/", "/fr"] {
            let (_, _, html) = request(path).await;
            assert!(html.contains("<input type=\"datetime-local\""));
            assert!(!html.contains("calendly.com"));
            let response = app(Settings {
                calendly_url: booking_link(url),
                ..Default::default()
            })
            .oneshot(Request::get(path).body(Body::empty()).unwrap())
            .await
            .unwrap();
            let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            let html = String::from_utf8(body.to_vec()).unwrap();
            assert!(html.contains(url));
            assert!(!html.contains("<input type=\"datetime-local\""));
        }
    }

    #[test]
    fn json_ld_script_wrapper_escapes_script_and_html_delimiters() {
        let raw = "{\"name\":\"</script><!-- & > <tag>\u{2028}\",\"safe\":true}";
        let rendered = JsonLd::new(raw).to_string();
        assert!(rendered.starts_with("<script type=\"application/ld+json\">"));
        assert!(rendered.ends_with("</script>"));
        assert_eq!(rendered.matches("</script>").count(), 1);
        assert!(!rendered.contains("<!--"));
        assert!(!rendered.contains("<tag>"));
        let body = rendered
            .strip_prefix("<script type=\"application/ld+json\">")
            .unwrap()
            .strip_suffix("</script>")
            .unwrap();
        let value: serde_json::Value = serde_json::from_str(body).unwrap();
        assert_eq!(value["name"], "</script><!-- & > <tag>\u{2028}");
        assert!(value["safe"].as_bool().unwrap());
    }

    fn assert_json_ld_is_valid(document: &str) -> serde_json::Value {
        let marker = "<script type=\"application/ld+json\">";
        let start = document.find(marker).unwrap() + marker.len();
        let end = document[start..].find("</script>").unwrap() + start;
        let value: serde_json::Value = serde_json::from_str(&document[start..end]).unwrap();
        assert_eq!(value["@context"], "https://schema.org");
        assert_eq!(value["@graph"][0]["name"], "Antoine Laborderie");
        value
    }
}
