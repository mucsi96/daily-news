import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getJson, putJson } from "@/http"

/** A region of the paper, and whether the reader's editions research it. */
export type Region = { key: string; name: string; on: boolean }

/** What the reader chose for their editions. */
export type Settings = {
  /** Every region, in section order. */
  regions: Region[]
  /** Whether their editions have the "On this day" column. */
  onThisDay: boolean
}

/** The settings as the server takes them: only the keys of the regions that are on. */
function body({ regions, onThisDay }: Settings) {
  return {
    regions: regions.filter((region) => region.on).map((region) => region.key),
    onThisDay,
  }
}

const path = "/api/settings"
const queryKey = ["settings"]

export function useSettings() {
  return useQuery({ queryKey, queryFn: () => getJson<Settings>(path) })
}

/**
 * Saves the full settings at once. The change shows before the server
 * answers, and is undone when saving fails. Saves run one after another, so a
 * quick series of changes can't arrive out of order.
 */
export function useSaveSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    scope: { id: "settings" },
    mutationFn: (settings: Settings) => putJson<Settings>(path, body(settings)),
    onMutate: async (settings) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<Settings>(queryKey)
      queryClient.setQueryData(queryKey, settings)
      return { previous }
    },
    onError: (_error, _settings, context) => {
      queryClient.setQueryData(queryKey, context?.previous)
    },
  })
}
