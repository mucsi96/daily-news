import { useId, type ReactNode } from "react"
import type { Edition } from "./api"
import { Story } from "./Story"

/** An edition laid out as a broadsheet front page (DESIGN.md "Page anatomy"). */
export function Newspaper({ edition }: { edition: Edition }) {
  return (
    <>
      <p className="flex flex-wrap justify-between gap-x-6 border-y border-t-[3px] border-rule py-1 text-sm label">
        <time dateTime={edition.date}>{longDate(edition.date)}</time>
        <span>No. {edition.number}</span>
        <span>Good news only</span>
      </p>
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

/** "Monday, 21 December 2026" for the calendar day 2026-12-21. */
function longDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`)
  const format = (options: Intl.DateTimeFormatOptions) =>
    day.toLocaleDateString("en-GB", { timeZone: "UTC", ...options })
  return `${format({ weekday: "long" })}, ${format({ day: "numeric", month: "long", year: "numeric" })}`
}

/** The time the edition was made, in Zurich, where the paper is made. */
function generatedAt(timestamp: string): string {
  return new Date(timestamp).toLocaleString("en-GB", {
    timeZone: "Europe/Zurich",
    dateStyle: "long",
    timeStyle: "short",
  })
}
