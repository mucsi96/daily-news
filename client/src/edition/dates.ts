const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    ...options,
  })

/** "1 January 2026" for the calendar day 2026-01-01. */
export function shortDate(date: string): string {
  return formatDay(date, { day: "numeric", month: "long", year: "numeric" })
}

/** "Monday, 21 December 2026" for the calendar day 2026-12-21. */
export function longDate(date: string): string {
  return `${formatDay(date, { weekday: "long" })}, ${shortDate(date)}`
}

/** The time the edition was made, in Zurich, where the paper is made. */
export function generatedAt(timestamp: string): string {
  return new Date(timestamp).toLocaleString("en-GB", {
    timeZone: "Europe/Zurich",
    dateStyle: "long",
    timeStyle: "short",
  })
}
