import { useId, type ReactNode } from "react"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { SettingTheType } from "@/edition/notices"
import { useSaveSettings, useSettings } from "./api"

/** The reader's settings, at /settings. Each change is saved as soon as it is made. */
export function SettingsPage() {
  const { data: settings, isPending, isError } = useSettings()
  const save = useSaveSettings()
  const onThisDayId = useId()

  return (
    <main className="mx-auto mt-6 max-w-2xl">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-y border-t-[3px] border-rule py-1">
        <h2 className="font-headline text-2xl font-bold">Beállítások</h2>
        <a
          href="/"
          className="text-sm underline underline-offset-2 hover:decoration-2"
        >
          <span aria-hidden="true">← </span>Vissza az újsághoz
        </a>
      </div>
      {isPending ? (
        <SettingTheType />
      ) : isError ? (
        <p role="alert" className="mt-6 border border-rule p-4 text-center">
          A beállításokat nem sikerült betölteni.
        </p>
      ) : (
        <>
          <Fieldset legend="Ezen a napon">
            <div className="flex items-center gap-3">
              <Switch
                id={onThisDayId}
                checked={settings.onThisDay}
                onCheckedChange={(onThisDay) =>
                  save.mutate({ ...settings, onThisDay })
                }
              />
              <Label htmlFor={onThisDayId} className="text-base font-normal">
                Ezen a napon rovat
              </Label>
            </div>
          </Fieldset>
          <p role="status" className="mt-6 min-h-6 italic">
            {save.isSuccess && "Mentve"}
          </p>
          {save.isError && (
            <p role="alert" className="mt-2 italic">
              A módosítást nem sikerült menteni.
            </p>
          )}
        </>
      )}
    </main>
  )
}

/** A group of settings, set like a newspaper section. */
function Fieldset({
  legend,
  children,
}: {
  legend: string
  children: ReactNode
}) {
  return (
    <fieldset className="mt-6">
      <legend className="mb-3 w-full border-b border-rule pb-1 label text-section-label">
        {legend}
      </legend>
      {children}
    </fieldset>
  )
}
