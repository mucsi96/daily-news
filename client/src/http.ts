/** An answer other than 2xx, for TanStack Query to report. */
export class ApiError extends Error {
  readonly status: number

  constructor(path: string, status: number, method = "GET") {
    super(`${method} ${path} answered ${status}`)
    this.status = status
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path)
  if (!response.ok) {
    throw new ApiError(path, response.status)
  }
  return response.json()
}

export async function putJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new ApiError(path, response.status, "PUT")
  }
  return response.json()
}
