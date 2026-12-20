import { describe, expect, it } from "vitest"
import { parseParagraph } from "./citations"

describe("parseParagraph", () => {
  it("keeps prose without citations as one piece of text", () => {
    expect(parseParagraph("A quiet morning.")).toEqual([
      { text: "A quiet morning." },
    ])
  })

  it("splits off a citation and the space before it", () => {
    expect(parseParagraph("She competed. ([x.ch](https://x.ch/a))")).toEqual([
      { text: "She competed." },
      { citation: [{ label: "x.ch", url: "https://x.ch/a" }] },
    ])
  })

  it("keeps the text after a citation", () => {
    expect(
      parseParagraph("Bar routines ([x.ch](https://x.ch/a)). Then more.")
    ).toEqual([
      { text: "Bar routines" },
      { citation: [{ label: "x.ch", url: "https://x.ch/a" }] },
      { text: ". Then more." },
    ])
  })

  it("reads several links in one citation", () => {
    expect(
      parseParagraph(
        "Two agree. ([x.ch](https://x.ch/a); [y.ch](https://y.ch/b?utm_source=openai), [z.ch](https://z.ch/(c)))"
      )
    ).toEqual([
      { text: "Two agree." },
      {
        citation: [
          { label: "x.ch", url: "https://x.ch/a" },
          { label: "y.ch", url: "https://y.ch/b?utm_source=openai" },
          { label: "z.ch", url: "https://z.ch/(c)" },
        ],
      },
    ])
  })

  it("leaves citations of other kinds of address as text", () => {
    const text = "Click. ([here](javascript:alert(1)))"
    expect(parseParagraph(text)).toEqual([{ text }])
  })

  it("leaves text that only looks like a citation", () => {
    for (const text of [
      "Prices rose (by 5%) [sic].",
      "A list ([a](b c)).",
      "Brackets ([open (never closed.",
    ]) {
      expect(parseParagraph(text)).toEqual([{ text }])
    }
  })
})
