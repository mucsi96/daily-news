import { Button } from "@/components/ui/button"
import { type Today, useLatestEdition, useStartEdition } from "./api"
import { Newspaper } from "./Newspaper"
import {
  EditionNotice,
  SettingTheType,
  TodayNotice,
  todayMessage,
} from "./notices"

/** The front page, at /: the latest published edition and how today's is doing. */
export function FrontPage() {
  const { data, isPending, isError } = useLatestEdition()

  if (isPending) return <SettingTheType />
  if (isError)
    return (
      <EditionNotice title="A legfrissebb számot nem sikerült betölteni." />
    )

  const message = todayMessage(data.today)
  if (!data.edition)
    return (
      <EditionNotice title={message ?? "Még nem jelent meg szám."}>
        <StartToday today={data.today} />
      </EditionNotice>
    )
  return (
    <Newspaper
      edition={data.edition}
      notice={
        <div className="print:hidden">
          {message && <TodayNotice>{message}</TodayNotice>}
          <p className="mt-4 text-center empty:hidden">
            <StartToday today={data.today} />
          </p>
        </div>
      }
    />
  )
}

/** Offers to make today's edition when it doesn't exist yet or failed. */
function StartToday({ today }: { today: Today }) {
  const start = useStartEdition()

  if (today.status !== null && today.status !== "failed") return null
  return (
    <>
      <Button
        className="label shadow-none"
        disabled={start.isPending}
        onClick={() => start.mutate(today.date)}
      >
        {today.status === "failed" ? "Újrapróbálás" : "Mai szám elkészítése"}
      </Button>
      {start.isError && (
        <span role="alert" className="mt-2 block italic">
          A mai szám készítése nem indult el.
        </span>
      )}
    </>
  )
}
