import { useLatestEdition } from "./api"
import { Newspaper } from "./Newspaper"
import { EditionNotice, SettingTheType } from "./notices"

/** The front page, at /: the latest published edition. */
export function FrontPage() {
  const { data, isPending, isError } = useLatestEdition()

  if (isPending) return <SettingTheType />
  if (isError)
    return (
      <EditionNotice>The latest edition could not be loaded.</EditionNotice>
    )
  return <Newspaper edition={data} />
}
