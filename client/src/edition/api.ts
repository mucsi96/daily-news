import { useQuery } from "@tanstack/react-query"

export type Source = {
  publication: string
  title: string
  url: string
}

export type Story = {
  headline: string
  deck?: string
  paragraphs: string[]
  /** Only "On this day" stories have one: the year it happened. */
  year?: number
  sources: Source[]
}

/** A published edition, as the paper prints it. Dates are YYYY-MM-DD. */
export type Edition = {
  date: string
  number: number
  generatedAt: string
  lead: Story | null
  /** The regional sections in the paper's order, without empty ones. */
  sections: { name: string; stories: Story[] }[]
  /** The stories from the past, by year. */
  onThisDay: Story[]
  previousDate: string | null
  nextDate: string | null
}

/** An answer other than 2xx, for TanStack Query to report. */
export class ApiError extends Error {
  readonly status: number

  constructor(path: string, status: number) {
    super(`GET ${path} answered ${status}`)
    this.status = status
  }
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    throw new ApiError(path, response.status)
  }
  return response.json()
}

export function useLatestEdition() {
  return useQuery({
    queryKey: ["editions", "latest"],
    queryFn: () => getJson<Edition>("/api/editions/latest"),
  })
}

export function useEdition(date: string) {
  return useQuery({
    queryKey: ["editions", date],
    queryFn: () => getJson<Edition>(`/api/editions/${date}`),
  })
}
