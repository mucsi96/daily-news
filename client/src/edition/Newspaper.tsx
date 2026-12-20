import { useId, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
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
      <div className="flex items-center gap-4 border-b border-rule py-1 print:hidden">
        <EditionLinks
          previousDate={edition.previousDate}
          nextDate={edition.nextDate}
        />
        <Button
          variant="outline"
          size="sm"
          className="border-rule label shadow-none"
          onClick={() => window.print()}
        >
          Print
        </Button>
      </div>
      {notice}
      <main className="mt-6 print:mt-3">
        {edition.lead && (
          <div className="mb-8 newspaper-columns border-b border-rule pb-2 lg:columns-2 print:mb-3">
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
    <section
      aria-labelledby={labelId}
      className={`mb-8 print:mb-3 ${className ?? ""}`}
    >
      <h2
        id={labelId}
        className="mb-3 break-after-avoid border-b border-rule pb-1 label text-section-label print:mb-2"
      >
        {name}
      </h2>
      {children}
    </section>
  )
}

/** DESIGN.md "Edition picker": the neighbouring editions, under the folio line. */
function EditionLinks({
  previousDate,
  nextDate,
}: {
  previousDate: string | null
  nextDate: string | null
}) {
  // No neighbours, no landmark: only keep the Print button on the right.
  if (!previousDate && !nextDate) return <span className="flex-1" />
  const link = "underline underline-offset-2 hover:decoration-2"
  return (
    <nav aria-label="Editions" className="flex flex-1 justify-between text-sm">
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
