import type { ReactNode } from "react"
import type { Today } from "./api"

/** DESIGN.md "Loading": one centred line in italic. */
export function SettingTheType() {
  return (
    <p role="status" className="mt-12 text-center italic">
      Setting the type…
    </p>
  )
}

/**
 * DESIGN.md "Empty and error states": a newspaper notice in a bordered box,
 * in place of an edition. `children` adds a line below it, such as a link.
 */
export function EditionNotice({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <main className="mx-auto mt-12 max-w-xl border border-rule p-6 text-center">
      <h2 className="font-headline text-2xl font-bold">{title}</h2>
      {children && <p className="mt-3">{children}</p>}
    </main>
  )
}

/** What the front page says about today's edition while it can't be read. */
export function todayMessage(today: Today): string | null {
  switch (today.status) {
    case "generating":
      return "Today's edition is still at the printer."
    case "failed":
      return "Today's edition could not be printed."
    default:
      return null
  }
}

/** A notice above an earlier edition, saying why today's isn't shown. */
export function TodayNotice({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="mt-4 border border-rule px-4 py-2 text-center font-headline text-lg font-bold print:hidden"
    >
      {children}
    </p>
  )
}
