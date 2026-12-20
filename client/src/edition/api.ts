import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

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

/** Today's edition in Zurich, which the front page explains when it isn't readable yet. */
export type Today = {
  date: string
  status: "generating" | "published" | "failed" | null
}

/** The front page: the latest published edition, if any, and today's state. */
export type Latest = {
  edition: Edition | null
  today: Today
}

/** An answer other than 2xx, for TanStack Query to report. */
export class ApiError extends Error {
  readonly status: number

  constructor(path: string, status: number, method = "GET") {
    super(`${method} ${path} answered ${status}`)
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

/** The latest edition, or none when nothing is published yet; today's state either way. */
async function getLatest(): Promise<Latest> {
  const path = "/api/editions/latest"
  const response = await fetch(path)
  if (response.status === 404) {
    const { today } = (await response.json()) as { today: Today }
    return { edition: null, today }
  }
  if (!response.ok) {
    throw new ApiError(path, response.status)
  }
  const { today, ...edition } = (await response.json()) as Edition & {
    today: Today
  }
  return { edition, today }
}

/** How often the front page checks on an edition being made. */
const PRINTING_POLL_MS = 5000

export function useLatestEdition() {
  return useQuery({
    queryKey: ["editions", "latest"],
    queryFn: getLatest,
    refetchInterval: (query) =>
      query.state.data?.today.status === "generating"
        ? PRINTING_POLL_MS
        : false,
  })
}

/** Starts making the edition for `date`, which must be today in Zurich. */
async function startEdition(date: string): Promise<void> {
  const path = `/api/editions/${date}/generate`
  const response = await fetch(path, { method: "POST" })
  if (!response.ok) {
    throw new ApiError(path, response.status, "POST")
  }
}

/**
 * Starts today's edition. It stays pending until the front page has reloaded
 * the edition's state, so the button can't be pressed twice.
 */
export function useStartEdition() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: startEdition,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["editions"] }),
  })
}

export function useEdition(date: string) {
  return useQuery({
    queryKey: ["editions", date],
    queryFn: () => getJson<Edition>(`/api/editions/${date}`),
  })
}
