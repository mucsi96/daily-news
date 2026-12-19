import { ApiError, useEdition } from "./api"
import { shortDate } from "./dates"
import { Newspaper } from "./Newspaper"
import { EditionNotice, SettingTheType } from "./notices"

/** The edition of one day, at /editions/<YYYY-MM-DD>. */
export function EditionPage({ date }: { date: string }) {
  const { data, isPending, isError, error } = useEdition(date)

  if (isPending) return <SettingTheType />
  if (error instanceof ApiError && error.status === 404)
    return (
      <EditionNotice title={`There is no edition for ${shortDate(date)}.`}>
        <a href="/" className="underline underline-offset-2 hover:decoration-2">
          Read the latest edition
        </a>
      </EditionNotice>
    )
  if (isError)
    return <EditionNotice title="This edition could not be loaded." />
  return <Newspaper edition={data} />
}
