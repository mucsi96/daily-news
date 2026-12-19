import { useEdition } from "./api"
import { Newspaper } from "./Newspaper"
import { EditionNotice, SettingTheType } from "./notices"

/** The edition of one day, at /editions/<YYYY-MM-DD>. */
export function EditionPage({ date }: { date: string }) {
  const { data, isPending, isError } = useEdition(date)

  if (isPending) return <SettingTheType />
  if (isError)
    return <EditionNotice>This edition could not be loaded.</EditionNotice>
  return <Newspaper edition={data} />
}
