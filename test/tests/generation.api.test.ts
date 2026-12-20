import { beforeAll, describe, expect, test } from "vitest";
import { getAccessToken, getReaderAccessToken } from "../auth.ts";
import { zurichDay } from "../dates.ts";
import { createEdition, getEditionStatus } from "../db.ts";
import { modelSource, modelStory, recordedRequests, scriptSection } from "../openai.ts";
import { pod } from "../pod.ts";
import { regions, sectionKeys } from "../sections.ts";

const api = `${pod.baseUrl}/api`;
let token: string;

beforeAll(async () => {
  token = await getAccessToken();
});

function generate(date: string, authorization: string | null = `Bearer ${token}`): Promise<Response> {
  return fetch(`${api}/editions/${date}/generate`, {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

/** Waits until the edition started for `date` is published or failed. */
async function finished(date: string): Promise<void> {
  await expect.poll(() => getEditionStatus(date)).toMatch(/^(published|failed)$/);
}

// Starting an edition is tested through the UI; these cover what it cannot
// show: the refusals and the requests the server sends the model.
describe("Starting an edition", () => {
  test.each(["generating", "published"] as const)("Only one edition per day (%s)", async (status) => {
    await createEdition({ date: zurichDay(), status });

    const response = await generate(zurichDay());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "Conflict" });
    expect(await getEditionStatus(zurichDay())).toBe(status);
    expect(await recordedRequests()).toEqual([]);
  });

  test.each([-1, 1])("Only today's edition can be started (day %i)", async (offset) => {
    const response = await generate(zurichDay(offset));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Bad request" });
    expect(await getEditionStatus(zurichDay(offset))).toBeNull();
    expect(await recordedRequests()).toEqual([]);
  });

  test("Starting needs the manageEditions role", async () => {
    const response = await generate(zurichDay(), `Bearer ${await getReaderAccessToken()}`);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
    expect(await getEditionStatus(zurichDay())).toBeNull();
    expect(await recordedRequests()).toEqual([]);
  });

  test("Starting needs a token", async () => {
    const response = await generate(zurichDay(), null);

    expect(response.status).toBe(401);
    expect(await getEditionStatus(zurichDay())).toBeNull();
  });

  test("is accepted and made in the background", async () => {
    const response = await generate(zurichDay());

    expect(response.status).toBe(202);
    await finished(zurichDay());
  });
});

describe("Research requests", () => {
  const windows = { Birmensdorf: 14, Zurich: 7, Switzerland: 3, Europe: 3, World: 3, Hungary: 3, Ukraine: 3 };

  test("One request per region", async () => {
    const today = zurichDay();

    await generate(today);
    await finished(today);

    const requests = (await recordedRequests()).filter((request) => request.metadata.section !== "on_this_day");
    expect(requests.map((request) => request.metadata.section).sort()).toEqual(
      regions.map((region) => sectionKeys[region]).sort(),
    );
    for (const region of regions) {
      const request = requests.find((candidate) => candidate.metadata.section === sectionKeys[region]);
      expect(request?.tools).toEqual([expect.objectContaining({ type: "web_search" })]);
      expect(request?.include).toContain("web_search_call.action.sources");
      expect(request?.text.format).toEqual(expect.objectContaining({ type: "json_schema", strict: true }));
      expect(request?.input).toContain(region);
      expect(request?.input).toContain(today);
      expect(request?.input).toContain(`last ${windows[region]} days`);
    }
  });

  test("Stories are in English", async () => {
    const today = zurichDay();
    await scriptSection("Hungary", {
      stories: [
        modelStory("Budapest opens a rooftop garden", {
          sources: [modelSource("https://hirek.example.hu/tetokert", { title: "Megnyílt a tetőkert" })],
        }),
      ],
    });

    await generate(today);
    await finished(today);

    const requests = await recordedRequests();
    expect(requests).toHaveLength(regions.length + 1);
    for (const request of requests) {
      expect(request.instructions).toMatch(/\bin (plain )?(British )?English\b/);
    }
  });

  test("Request names the calendar day", async () => {
    const today = zurichDay();
    const [year, month, day] = today.split("-").map(Number);
    const calendarDay = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });

    await generate(today);
    await finished(today);

    const requests = (await recordedRequests()).filter((request) => request.metadata.section === "on_this_day");
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request.tools).toEqual([expect.objectContaining({ type: "web_search" })]);
    expect(request.text.format).toEqual(expect.objectContaining({ type: "json_schema", strict: true }));
    expect(request.input).toContain(calendarDay);
    expect(request.input).toContain(`before ${year}`);
  });
});
