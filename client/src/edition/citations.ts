/**
 * Citations in story paragraphs. The server keeps a citation the model wrote,
 * like "([site](url))", only for the story's own sources, so the page can show
 * it as links; the same grammar as the server's `citations.rs`.
 */

export type CitedLink = { label: string; url: string }

/** A paragraph as prose and the citations between it. */
export type ParagraphPart = { text: string } | { citation: CitedLink[] }

export function parseParagraph(paragraph: string): ParagraphPart[] {
  const parts: ParagraphPart[] = []
  let text = ""
  let at = 0
  while (at < paragraph.length) {
    const found = paragraph[at] === "(" ? citation(paragraph, at) : null
    if (found) {
      if (text.trimEnd()) parts.push({ text: text.trimEnd() })
      parts.push({ citation: found.links })
      text = ""
      at = found.end
    } else {
      text += paragraph[at]
      at += 1
    }
  }
  if (text) parts.push({ text })
  return parts
}

/** The citation at `start`: parentheses holding only links to web pages, separated by commas or semicolons. */
function citation(
  text: string,
  start: number
): { links: CitedLink[]; end: number } | null {
  const links: CitedLink[] = []
  let at = skipSeparators(text, start + 1)
  for (;;) {
    const found = link(text, at)
    if (!found || !/^https?:\/\//i.test(found.url)) return null
    links.push({ label: found.label, url: found.url })
    at = skipSeparators(text, found.end)
    if (text[at] === ")") return { links, end: at + 1 }
  }
}

function skipSeparators(text: string, at: number): number {
  while (at < text.length && " ,;".includes(text[at])) at += 1
  return at
}

/** The Markdown link "[label](url)" at `start`; the address may hold balanced parentheses but no spaces. */
function link(
  text: string,
  start: number
): (CitedLink & { end: number }) | null {
  if (text[start] !== "[") return null
  const labelEnd = text.slice(start + 1).search(/[[\]]/)
  if (labelEnd < 0) return null
  const close = start + 1 + labelEnd
  if (!text.startsWith("](", close)) return null
  const urlStart = close + 2
  let depth = 0
  for (let at = urlStart; at < text.length; at += 1) {
    const char = text[at]
    if (char === "(") depth += 1
    else if (char === ")" && depth === 0) {
      if (at === urlStart) return null
      return {
        label: text.slice(start + 1, close),
        url: text.slice(urlStart, at),
        end: at + 1,
      }
    } else if (char === ")") depth -= 1
    else if (/\s/.test(char)) return null
  }
  return null
}
