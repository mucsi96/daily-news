import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getJson, putJson } from "@/http"

/** A region of the paper, and whether the reader's editions research it. */
export type Region = { key: string; name: string; on: boolean }

/** How the reader's editions treat a topic. */
export type Preference = "preferred" | "neutral" | "excluded"

/** A topic, and how the reader's editions treat it. */
export type Topic = { key: string; name: string; preference: Preference }

/** What the reader chose for their editions. */
export type Settings = {
  /** Every region, in section order. */
  regions: Region[]
  /** Every topic, in alphabetical order. */
  topics: Topic[]
  /** Whether their editions have the "On this day" column. */
  onThisDay: boolean
}

/** The settings as the server takes them: only the keys of the regions that are on, and of the topics with a preference. */
function body({ regions, topics, onThisDay }: Settings) {
  const keys = (preference: Preference) =>
    topics
      .filter((topic) => topic.preference === preference)
      .map((topic) => topic.key)
  return {
    regions: regions.filter((region) => region.on).map((region) => region.key),
    preferredTopics: keys("preferred"),
    excludedTopics: keys("excluded"),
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
