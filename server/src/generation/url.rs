//! Source addresses compared the way a reader would: the same page is the same
//! source, whatever tracking or anchor the link carries.

use url::Url;

/// The address in a form two links to the same page share: lowercase host, no
/// fragment, no `utm_*` parameters and no trailing slash. `None` when it is not
/// an `http` or `https` address.
pub fn normalize(address: &str) -> Option<String> {
    let url = Url::parse(address.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    // The parser already lowercases the host and drops the scheme's default port.
    let host = url.host_str()?;
    let port = url
        .port()
        .map(|port| format!(":{port}"))
        .unwrap_or_default();
    let path = url.path().trim_end_matches('/');
    // Segments are kept as written, so the remaining parameters keep their encoding.
    let query: Vec<&str> = url
        .query()
        .unwrap_or_default()
        .split('&')
        .filter(|pair| !pair.is_empty() && !is_tracking(pair))
        .collect();
    let query = if query.is_empty() {
        String::new()
    } else {
        format!("?{}", query.join("&"))
    };
    Some(format!("{}://{host}{port}{path}{query}", url.scheme()))
}

fn is_tracking(pair: &str) -> bool {
    let name = pair.split('=').next().unwrap_or_default();
    name.to_ascii_lowercase().starts_with("utm_")
}

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn links_to_the_same_page_compare_equal() {
        let cases = [
            ("https://Example.CH/choir", "https://example.ch/choir"),
            ("https://example.ch/choir/", "https://example.ch/choir"),
            ("https://example.ch/", "https://example.ch"),
            ("https://example.ch", "https://example.ch"),
            (
                "https://example.ch/choir#comments",
                "https://example.ch/choir",
            ),
            (
                "https://example.ch/choir?utm_source=openai",
                "https://example.ch/choir",
            ),
            (
                "https://example.ch/choir?id=7&utm_medium=x&UTM_CAMPAIGN=y",
                "https://example.ch/choir?id=7",
            ),
            (
                "https://example.ch/choir/?page=2#top",
                "https://example.ch/choir?page=2",
            ),
            ("http://example.ch:80/choir", "http://example.ch/choir"),
            ("https://example.ch:443/choir", "https://example.ch/choir"),
            ("  https://example.ch/choir  ", "https://example.ch/choir"),
        ];
        let normalized = cases.map(|(address, _)| normalize(address));
        assert_eq!(normalized, cases.map(|(_, same)| Some(same.to_owned())));
    }

    #[test]
    fn keeps_what_makes_pages_different() {
        let cases = [
            "https://example.ch/Choir",
            "https://example.ch/choir?id=7",
            "https://example.ch/choir?utm=7",
            "http://example.ch/choir",
            "https://example.ch:8443/choir",
            "https://news.example.ch/choir",
        ];
        assert_eq!(
            cases.map(normalize),
            cases.map(|address| Some(address.to_owned()))
        );
    }

    #[test]
    fn rejects_what_is_not_a_web_page() {
        let cases = [
            "",
            "example.ch/choir",
            "/choir",
            "mailto:choir@example.ch",
            "javascript:alert(1)",
            "ftp://example.ch/choir",
            "https://",
        ];
        assert_eq!(cases.map(normalize), cases.map(|_| None));
    }
}
