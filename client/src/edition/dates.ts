const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("hu-HU", {
    timeZone: "UTC",
    ...options,
  })

/** "2026. január 1." for the calendar day 2026-01-01. */
export function shortDate(date: string): string {
  return formatDay(date, { day: "numeric", month: "long", year: "numeric" })
}

/** "2026. december 21., hétfő" for the calendar day 2026-12-21. */
export function longDate(date: string): string {
  return formatDay(date, { dateStyle: "full" })
}

/** The time the edition was made, in Zurich, where the paper is made. */
export function generatedAt(timestamp: string): string {
  return new Date(timestamp).toLocaleString("hu-HU", {
    timeZone: "Europe/Zurich",
    dateStyle: "long",
    timeStyle: "short",
  })
}
