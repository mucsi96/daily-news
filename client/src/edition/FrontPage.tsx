import { useLatestEdition } from "./api"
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
    return <EditionNotice title="The latest edition could not be loaded." />

  const message = todayMessage(data.today)
  if (!data.edition)
    return (
      <EditionNotice title={message ?? "No edition has been printed yet."} />
    )
  return (
    <Newspaper
      edition={data.edition}
      notice={message && <TodayNotice>{message}</TodayNotice>}
    />
  )
}
