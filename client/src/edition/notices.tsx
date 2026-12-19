import type { ReactNode } from "react"

/** DESIGN.md "Loading": one centred line in italic. */
export function SettingTheType() {
  return (
    <p role="status" className="mt-12 text-center italic">
      Setting the type…
    </p>
  )
}

/** DESIGN.md "Empty and error states": a newspaper notice in a bordered box. */
export function EditionNotice({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto mt-12 max-w-xl border border-rule p-6 text-center">
      <p className="font-headline text-2xl font-bold">{children}</p>
    </main>
  )
}
