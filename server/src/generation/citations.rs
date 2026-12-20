//! Citations inside story text. Web search makes the model cite its pages
//! inline as Markdown, like `([site](url))`, even inside structured output.
//! A paragraph keeps the citations of its story's own sources, which the rules
//! check, and the client shows them as links; nothing else in the text links.

use super::url::normalize;

/// `text` with each citation in parentheses keeping only its links to one of
/// `sources`, under that source's address, and dropped with the space before
/// it when none is left. Every other Markdown link is reduced to its text.
pub fn cite(text: &str, sources: &[String]) -> String {
    rewrite(text, |address| {
        let address = normalize(address)?;
        sources
            .iter()
            .find(|source| normalize(source).as_ref() == Some(&address))
            .map(String::as_str)
    })
}

/// `text` without citations or links, as the reader reads it in print.
pub fn plain(text: &str) -> String {
    rewrite(text, |_| None)
}

/// Rewrites `text`, keeping a cited link under the address `kept` gives it.
fn rewrite<'a>(text: &str, kept: impl Fn(&str) -> Option<&'a str>) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(next) = rest.chars().next() {
        if let Some((links, length)) = citation(rest) {
            let links: Vec<String> = links
                .into_iter()
                .filter_map(|(label, address)| Some(format!("[{label}]({})", kept(address)?)))
                .collect();
            out.truncate(out.trim_end().len());
            if !links.is_empty() {
                if !out.is_empty() {
                    out.push(' ');
                }
                out.push('(');
                out.push_str(&links.join("; "));
                out.push(')');
            }
            rest = &rest[length..];
        } else if let Some((label, _, length)) = link(rest) {
            out.push_str(label);
            rest = &rest[length..];
        } else {
            out.push(next);
            rest = &rest[next.len_utf8()..];
        }
    }
    out
}

/// The links and length of the citation `text` starts with: parentheses
/// holding only links, separated by commas or semicolons.
fn citation(text: &str) -> Option<(Vec<(&str, &str)>, usize)> {
    let mut at = 1 + leading_separators(text.strip_prefix('(')?);
    let mut links = Vec::new();
    loop {
        let (label, address, length) = link(&text[at..])?;
        links.push((label, address));
        at += length;
        at += leading_separators(&text[at..]);
        if text[at..].starts_with(')') {
            return Some((links, at + 1));
        }
    }
}

fn leading_separators(text: &str) -> usize {
    text.len() - text.trim_start_matches([' ', ',', ';']).len()
}

/// The label, address and length of the Markdown link `[label](address)` that
/// `text` starts with. The address may hold balanced parentheses but no spaces.
fn link(text: &str) -> Option<(&str, &str, usize)> {
    let inner = text.strip_prefix('[')?;
    let label_end = inner.find([']', '['])?;
    let after_label = inner[label_end..].strip_prefix("](")?;
    let mut depth = 0;
    for (index, char) in after_label.char_indices() {
        match char {
            '(' => depth += 1,
            ')' if depth == 0 => {
                let length = 1 + label_end + 2 + index + 1;
                return (index > 0).then_some((&inner[..label_end], &after_label[..index], length));
            }
            ')' => depth -= 1,
            char if char.is_whitespace() => return None,
            _ => {}
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::{cite, plain};

    #[test]
    fn keeps_citations_of_the_storys_sources_under_their_addresses() {
        let sources = ["https://x.ch/a".to_owned(), "https://y.ch/b/".to_owned()];
        let cases = [
            ("A quiet morning.", "A quiet morning."),
            (
                "She competed. ([x.ch](https://x.ch/a?utm_source=openai))",
                "She competed. ([x.ch](https://x.ch/a))",
            ),
            (
                "She competed.([x.ch](https://X.ch/a/))",
                "She competed. ([x.ch](https://x.ch/a))",
            ),
            (
                "Two agree. ([x.ch](https://x.ch/a), [y.ch](https://y.ch/b))",
                "Two agree. ([x.ch](https://x.ch/a); [y.ch](https://y.ch/b/))",
            ),
            (
                "One is ours. ([x.ch](https://x.ch/a); [z.ch](https://z.ch/c))",
                "One is ours. ([x.ch](https://x.ch/a))",
            ),
            (
                "Bar routines ([x.ch](https://x.ch/a)). Then more.",
                "Bar routines ([x.ch](https://x.ch/a)). Then more.",
            ),
            ("Not ours. ([z.ch](https://z.ch/c))", "Not ours."),
            (
                "The [village choir](https://x.ch/a) sang.",
                "The village choir sang.",
            ),
        ];
        for (text, expected) in cases {
            assert_eq!(cite(text, &sources), expected, "{text}");
        }
    }

    #[test]
    fn plain_text_keeps_the_prose_and_drops_the_links() {
        let cases = [
            ("A quiet morning.", "A quiet morning."),
            (
                "She competed at a Swiss championship. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen-isabel-hirzel/))",
                "She competed at a Swiss championship.",
            ),
            (
                "They work on bar routines ([birmensdorfer.ch](https://birmensdorfer.ch/a/)). Then more.",
                "They work on bar routines. Then more.",
            ),
            (
                "Two sources agree. ([a.ch](https://a.ch/x); [b.ch](https://b.ch/y))",
                "Two sources agree.",
            ),
            (
                "Two sources agree. ([a.ch](https://a.ch/x), [b.ch](https://b.ch/y))",
                "Two sources agree.",
            ),
            (
                "The [village choir](https://choir.example.ch/) sang.",
                "The village choir sang.",
            ),
            (
                "A bridge ([Wikipedia](https://en.wikipedia.org/wiki/Bridge_(Zurich))) reopened.",
                "A bridge reopened.",
            ),
            (
                "Müller won. ([zürich.ch](https://zürich.ch/müller))",
                "Müller won.",
            ),
        ];
        for (text, expected) in cases {
            assert_eq!(plain(text), expected, "{text}");
        }
    }

    #[test]
    fn leaves_text_that_only_looks_like_a_link() {
        let cases = [
            "Prices rose (by 5%) [sic].",
            "An array [1, 2] (and more).",
            "A list [a](b c).",
            "Brackets [open (never closed.",
        ];
        for text in cases {
            assert_eq!(plain(text), text);
            assert_eq!(cite(text, &[]), text);
        }
    }
}
