import { useId, type ReactNode } from "react"
import type { Edition } from "./api"
import { generatedAt, longDate } from "./dates"
import { Story } from "./Story"

/** An edition laid out as a broadsheet front page (DESIGN.md "Page anatomy"). */
export function Newspaper({
  edition,
  notice,
}: {
  edition: Edition
  /** Shown under the folio line, such as why today's edition is missing. */
  notice?: ReactNode
}) {
  return (
    <>
      <p className="flex flex-wrap justify-between gap-x-6 border-y border-t-[3px] border-rule py-1 text-sm label">
        <time dateTime={edition.date}>{longDate(edition.date)}</time>
        <span>No. {edition.number}</span>
        <span>Good news only</span>
      </p>
      <EditionLinks
        previousDate={edition.previousDate}
        nextDate={edition.nextDate}
      />
      {notice}
      <main className="mt-6">
        {edition.lead && (
          <div className="mb-8 newspaper-columns border-b border-rule pb-2 lg:columns-2">
            <Story story={edition.lead} lead />
          </div>
        )}
        {edition.sections.map((section) => (
          <Section key={section.name} name={section.name}>
            <div className="newspaper-columns md:columns-2 lg:columns-4">
              {section.stories.map((story) => (
                <Story key={story.headline} story={story} />
              ))}
            </div>
          </Section>
        ))}
        {edition.onThisDay.length > 0 && (
          <Section
            name="On this day"
            className="border border-rule bg-popover px-4 pt-3"
          >
            <div className="newspaper-columns md:columns-2 lg:columns-3">
              {edition.onThisDay.map((story) => (
                <Story key={story.headline} story={story} />
              ))}
            </div>
          </Section>
        )}
      </main>
      <footer className="mt-4 border-t border-rule pt-2 text-sm text-muted-foreground italic">
        <p>
          Researched from public sources and written by an AI model. Every story
          links its sources.
        </p>
        <p>
          Generated on{" "}
          <time dateTime={edition.generatedAt}>
            {generatedAt(edition.generatedAt)}
          </time>
          .
        </p>
      </footer>
    </>
  )
}

function Section({
  name,
  className,
  children,
}: {
  name: string
  className?: string
  children: ReactNode
}) {
  const labelId = useId()
  return (
    <section aria-labelledby={labelId} className={`mb-8 ${className ?? ""}`}>
      <h2
        id={labelId}
        className="mb-3 border-b border-rule pb-1 label text-section-label"
      >
        {name}
      </h2>
      {children}
    </section>
  )
}

/** DESIGN.md "Edition picker": the neighbouring editions, next to the folio line. */
function EditionLinks({
  previousDate,
  nextDate,
}: {
  previousDate: string | null
  nextDate: string | null
}) {
  if (!previousDate && !nextDate) return null
  const link = "underline underline-offset-2 hover:decoration-2"
  return (
    <nav
      aria-label="Editions"
      className="flex justify-between border-b border-rule py-1 text-sm"
    >
      {previousDate ? (
        <a href={`/editions/${previousDate}`} className={link}>
          <span aria-hidden="true">← </span>Previous edition
        </a>
      ) : (
        <span />
      )}
      {nextDate && (
        <a href={`/editions/${nextDate}`} className={link}>
          Next edition<span aria-hidden="true"> →</span>
        </a>
      )}
    </nav>
  )
}
