import { ApiError } from "@/http"
import { useEdition } from "./api"
import { shortDate } from "./dates"
import { Newspaper } from "./Newspaper"
import { EditionNotice, SettingTheType } from "./notices"

/** The edition of one day, at /editions/<YYYY-MM-DD>. */
export function EditionPage({ date }: { date: string }) {
  const { data, isPending, isError, error } = useEdition(date)

  if (isPending) return <SettingTheType />
  if (error instanceof ApiError && error.status === 404)
    return (
      <EditionNotice title={`Erre a napra nincs szám: ${shortDate(date)}`}>
        <a href="/" className="underline underline-offset-2 hover:decoration-2">
          A legfrissebb szám
        </a>
      </EditionNotice>
    )
  if (isError)
    return <EditionNotice title="Ezt a számot nem sikerült betölteni." />
  return <Newspaper edition={data} />
}
