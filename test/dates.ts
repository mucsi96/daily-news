/** A day relative to today in Zurich, the day the server calls today, as YYYY-MM-DD. */
export function zurichDay(offset = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(
    new Date(Date.now() + offset * 24 * 60 * 60 * 1000),
  );
}
