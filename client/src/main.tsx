import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "@fontsource/unifrakturmaguntia/400.css"
import "@fontsource/playfair-display/700.css"
import "@fontsource/source-serif-4/400.css"
import "@fontsource/source-serif-4/400-italic.css"
import "@fontsource/source-serif-4/600.css"
import "@fontsource/source-serif-4/700.css"
import "./index.css"
import { App } from "./App.tsx"
import { ApiError } from "./edition/api.ts"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 4xx answer, such as no edition on a date, won't change on a retry.
      retry: (failures, error) =>
        !(error instanceof ApiError && error.status < 500) && failures < 3,
    },
  },
})

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
)
