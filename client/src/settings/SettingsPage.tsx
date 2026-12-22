import { useId, type ReactNode } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { SettingTheType } from "@/edition/notices"
import {
  type Preference,
  type Region,
  type Topic,
  useSaveSettings,
  useSettings,
} from "./api"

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
          <Fieldset legend="Régiók">
            <Regions
              regions={settings.regions}
              onChange={(regions) => save.mutate({ ...settings, regions })}
            />
          </Fieldset>
          <Fieldset legend="Témák">
            <Topics
              topics={settings.topics}
              onChange={(topics) => save.mutate({ ...settings, topics })}
            />
          </Fieldset>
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

/** A checkbox per region. The last one checked can't be unchecked. */
function Regions({
  regions,
  onChange,
}: {
  regions: Region[]
  onChange: (regions: Region[]) => void
}) {
  const id = useId()
  const onCount = regions.filter((region) => region.on).length
  return (
    <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {regions.map((region) => (
        <li key={region.key} className="flex items-center gap-3">
          <Checkbox
            id={`${id}-${region.key}`}
            checked={region.on}
            disabled={region.on && onCount === 1}
            onCheckedChange={(checked) =>
              onChange(
                regions.map((other) =>
                  other.key === region.key
                    ? { ...other, on: checked === true }
                    : other
                )
              )
            }
          />
          <Label
            htmlFor={`${id}-${region.key}`}
            className="text-base font-normal"
          >
            {region.name}
          </Label>
        </li>
      ))}
    </ul>
  )
}

const choices: { preference: Preference; label: string }[] = [
  { preference: "preferred", label: "Előnyben" },
  { preference: "neutral", label: "Semleges" },
  { preference: "excluded", label: "Kizárva" },
]

/** A row per topic: preferred, neutral or excluded. */
function Topics({
  topics,
  onChange,
}: {
  topics: Topic[]
  onChange: (topics: Topic[]) => void
}) {
  const id = useId()
  return (
    <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {topics.map((topic) => {
        const nameId = `${id}-${topic.key}`
        return (
          <li key={topic.key}>
            <p id={nameId} className="font-semibold">
              {topic.name}
            </p>
            <RadioGroup
              aria-labelledby={nameId}
              value={topic.preference}
              onValueChange={(preference) =>
                onChange(
                  topics.map((other) =>
                    other.key === topic.key
                      ? { ...other, preference: preference as Preference }
                      : other
                  )
                )
              }
              className="mt-1 flex flex-wrap gap-x-4 gap-y-1"
            >
              {choices.map(({ preference, label }) => (
                <div key={preference} className="flex items-center gap-1.5">
                  <RadioGroupItem
                    id={`${nameId}-${preference}`}
                    value={preference}
                  />
                  <Label
                    htmlFor={`${nameId}-${preference}`}
                    className="text-sm font-normal"
                  >
                    {label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </li>
        )
      })}
    </ul>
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
