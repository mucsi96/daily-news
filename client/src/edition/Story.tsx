import { useId } from "react"
import type { Story as StoryData } from "./api"
import { type CitedLink, parseParagraph } from "./citations"

/** A story as an article named by its headline, ending with links to its sources. */
export function Story({
  story,
  lead = false,
}: {
  story: StoryData
  lead?: boolean
}) {
  const headlineId = useId()
  const Headline = lead ? "h2" : "h3"

  return (
    <article aria-labelledby={headlineId} className="mb-6 print:mb-3">
      <header
        className={`break-inside-avoid break-after-avoid ${lead ? "print:[column-span:all]" : ""}`}
      >
        <Headline
          id={headlineId}
          className={
            lead
              ? "font-headline text-[clamp(2rem,4vw,3.25rem)] leading-[1.1] font-bold text-balance print:text-[2.75rem]"
              : "font-headline text-[1.375rem] leading-[1.1] font-bold text-balance"
          }
        >
          {story.year !== undefined && (
            <span className="oldstyle-nums">{story.year} </span>
          )}
          {story.headline}
        </Headline>
        {story.deck && (
          <p
            className={
              lead
                ? "mt-2 mb-3 text-xl italic print:mt-1 print:mb-1.5"
                : "mt-1 mb-2 italic print:mt-0.5 print:mb-1"
            }
          >
            {story.deck}
          </p>
        )}
      </header>
      <div className={lead ? "drop-cap story-body" : "story-body"}>
        {story.paragraphs.map((paragraph, index) => (
          <p key={index}>
            {parseParagraph(paragraph).map((part, partIndex) =>
              "text" in part ? (
                part.text
              ) : (
                <Citation key={partIndex} links={part.citation} />
              )
            )}
          </p>
        ))}
      </div>
      {story.sources.length > 0 && (
        <p className="mt-2 break-inside-avoid text-sm text-muted-foreground print:mt-1">
          <span className="label">Források</span>{" "}
          {story.sources.map((source, index) => (
            <span key={source.url}>
              {index > 0 && ", "}
              <a
                href={source.url}
                title={source.title}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline underline-offset-2 hover:decoration-2"
              >
                {source.publication}
              </a>
            </span>
          ))}
        </p>
      )}
    </article>
  )
}

/** "(site; site)" after a sentence, linking the pages it cites. Print leaves it out: the "Források" line names them. */
function Citation({ links }: { links: CitedLink[] }) {
  return (
    <span className="text-muted-foreground print:hidden">
      {" ("}
      {links.map((link, index) => (
        <span key={link.url}>
          {index > 0 && "; "}
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:decoration-2"
          >
            {link.label}
          </a>
        </span>
      ))}
      {")"}
    </span>
  )
}
