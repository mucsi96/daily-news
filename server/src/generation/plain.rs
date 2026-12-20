//! Story text as the paper prints it. Web search makes the model cite its
//! pages inline as Markdown links, even inside structured output; a story names
//! its sources on its own line, so the text keeps only the prose.

/// `text` with every citation in parentheses, like `([site](url))`, removed
/// with the space before it, and every other Markdown link reduced to its text.
pub fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(next) = rest.chars().next() {
        if let Some(length) = citation(rest) {
            out.truncate(out.trim_end().len());
            rest = &rest[length..];
        } else if let Some((label, length)) = link(rest) {
            out.push_str(label);
            rest = &rest[length..];
        } else {
            out.push(next);
            rest = &rest[next.len_utf8()..];
        }
    }
    out
}

/// The length of the citation `text` starts with: parentheses holding only
/// links, separated by commas or semicolons.
fn citation(text: &str) -> Option<usize> {
    let mut at = 1 + leading_separators(text.strip_prefix('(')?);
    loop {
        let (_, length) = link(&text[at..])?;
        at += length;
        at += leading_separators(&text[at..]);
        if text[at..].starts_with(')') {
            return Some(at + 1);
        }
    }
}

fn leading_separators(text: &str) -> usize {
    text.len() - text.trim_start_matches([' ', ',', ';']).len()
}

/// The label and length of the Markdown link `[label](url)` that `text` starts
/// with. The address may hold balanced parentheses but no spaces.
fn link(text: &str) -> Option<(&str, usize)> {
    let inner = text.strip_prefix('[')?;
    let label_end = inner.find([']', '['])?;
    let after_label = inner[label_end..].strip_prefix("](")?;
    let mut depth = 0;
    for (index, char) in after_label.char_indices() {
        match char {
            '(' => depth += 1,
            ')' if depth == 0 => {
                let length = 1 + label_end + 2 + index + 1;
                return (index > 0).then_some((&inner[..label_end], length));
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
    use super::plain;

    #[test]
    fn keeps_the_prose_and_drops_the_links() {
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
        }
    }
}
