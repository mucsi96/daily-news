import { beforeAll, describe, expect, test } from "vitest";
import { getAccessToken, getReaderAccessToken } from "../auth.ts";
import { zurichDay } from "../dates.ts";
import { createEdition, createReader, getEditionStatus } from "../db.ts";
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

  test("Another reader's edition does not block", async () => {
    await createEdition({
      date: zurichDay(),
      reader: await createReader({ subject: "reader" }),
      stories: [{ section: "Zurich", headline: "The other reader's story" }],
    });
    await scriptSection("Zurich", { stories: [modelStory("The owner's story")] });

    const response = await generate(zurichDay());

    expect(response.status).toBe(202);
    await expect.poll(() => getEditionStatus(zurichDay())).toBe("published");
    expect(await getEditionStatus(zurichDay(), "reader")).toBe("published");
  });

  test("is accepted and made in the background", async () => {
    const response = await generate(zurichDay());

    expect(response.status).toBe(202);
    await finished(zurichDay());
  });
});

// The repeat rules are tested through the UI for the owner's own editions;
// another reader's editions cannot be seen there.
describe("Repeat rules per reader", () => {
  /** The headlines of the owner's published edition for `date`. */
  async function headlines(date: string): Promise<string[]> {
    const response = await fetch(`${api}/editions/${date}`, { headers: { authorization: `Bearer ${token}` } });
    const edition = (await response.json()) as {
      lead: { headline: string } | null;
      sections: { stories: { headline: string }[] }[];
      onThisDay: { headline: string }[];
    };
    return [edition.lead, ...edition.sections.flatMap((section) => section.stories), ...edition.onThisDay]
      .filter((story) => story !== null)
      .map((story) => story.headline);
  }

  test("Another reader's story may be told", async () => {
    const choir = "https://example.ch/choir";
    await createEdition({
      date: zurichDay(-1),
      reader: await createReader({ subject: "reader" }),
      stories: [
        {
          section: "Zurich",
          headline: "Choir sings in the old town",
          sources: [{ publication: "Zurich Herald", title: "Choir", url: choir }],
        },
      ],
    });
    await scriptSection("Zurich", {
      stories: [modelStory("Choir sings in the old town again", { sources: [modelSource(choir)] })],
    });

    await generate(zurichDay());

    await expect.poll(() => getEditionStatus(zurichDay())).toBe("published");
    expect(await headlines(zurichDay())).toContain("Choir sings in the old town again");
  });

  test("Another reader's event may be told", async () => {
    const apollo = "https://en.wikipedia.org/wiki/Apollo_8";
    await createEdition({
      date: zurichDay(-365),
      reader: await createReader({ subject: "reader" }),
      stories: [
        { section: "Zurich", headline: "Last year's good news" },
        {
          section: "On this day",
          headline: "Apollo 8 leaves for the Moon",
          year: 1968,
          sources: [{ publication: "Wikipedia", title: "Apollo 8", url: apollo }],
        },
      ],
    });
    await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun")] });
    await scriptSection("On this day", {
      stories: [modelStory("Apollo 8 orbits the Moon", { year: 1968, sources: [modelSource(apollo)] })],
    });

    await generate(zurichDay());

    await expect.poll(() => getEditionStatus(zurichDay())).toBe("published");
    expect(await headlines(zurichDay())).toContain("Apollo 8 orbits the Moon");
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

  test("Stories are in Hungarian", async () => {
    const today = zurichDay();
    const story = modelStory("Kórus tölti meg a zürichi Fraumünstert", {
      deck: "Kétszáz énekes lépett fel december 20-án az adventi hangversenyen.",
      paragraphs: [
        "A templomban egyetlen szabad hely sem maradt.",
        "A kórus egy órán át énekelt, a közönség vastapssal köszönte meg.",
      ],
      sources: [modelSource("https://www.tagesanzeiger.ch/chor-fraumuenster", { title: "Chor füllt das Fraumünster" })],
    });
    await scriptSection("Zurich", { stories: [story] });

    await generate(today);
    await finished(today);

    const requests = await recordedRequests();
    expect(requests).toHaveLength(regions.length + 1);
    for (const request of requests) {
      expect(request.instructions).toMatch(/\bin (plain, )?(natural )?Hungarian\b/);
      expect(request.instructions).not.toMatch(/English/);
    }
    const response = await fetch(`${api}/editions/${today}`, { headers: { authorization: `Bearer ${token}` } });
    // The edition's only story is its lead.
    const edition = (await response.json()) as {
      lead: { headline: string; deck: string | null; paragraphs: string[] } | null;
    };
    expect(edition.lead).toEqual(
      expect.objectContaining({ headline: story.headline, deck: story.deck, paragraphs: story.paragraphs }),
    );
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

  test("Only the reader's regions", async () => {
    const today = zurichDay();
    await createReader({ subject: "owner", regions: ["Zurich", "Hungary"] });
    await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun", { rating: 5 })] });
    await scriptSection("Hungary", { stories: [modelStory("Budapest opens a rooftop garden")] });
    await scriptSection("Ukraine", { stories: [modelStory("Kyiv choir tours the country")] });

    await generate(today);
    await finished(today);

    const sections = (await recordedRequests()).map((request) => request.metadata.section);
    expect(sections.filter((section) => section !== "on_this_day").sort()).toEqual(["hungary", "zurich"]);
    const response = await fetch(`${api}/editions/${today}`, { headers: { authorization: `Bearer ${token}` } });
    const edition = (await response.json()) as { lead: { headline: string } | null; sections: { name: string }[] };
    expect([edition.lead?.headline, ...edition.sections.map((section) => section.name)]).toEqual([
      "Lake swimmers greet the winter sun",
      "Magyarország",
    ]);
  });

  test("On this day switched off", async () => {
    const today = zurichDay();
    await createReader({ subject: "owner", onThisDay: false });
    await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun")] });
    await scriptSection("On this day", {
      stories: [modelStory("Apollo 8 orbits the Moon", { year: 1968 })],
    });

    await generate(today);
    await finished(today);

    const sections = (await recordedRequests()).map((request) => request.metadata.section);
    expect(sections).toHaveLength(regions.length);
    expect(sections).not.toContain("on_this_day");
    const response = await fetch(`${api}/editions/${today}`, { headers: { authorization: `Bearer ${token}` } });
    expect(await response.json()).toMatchObject({ onThisDay: [] });
  });

  test("Preferred and excluded topics in the request", async () => {
    const today = zurichDay();
    await createReader({
      subject: "owner",
      preferredTopics: ["sports", "technology"],
      excludedTopics: ["construction"],
    });

    await generate(today);
    await finished(today);

    const requests = await recordedRequests();
    expect(requests).toHaveLength(regions.length + 1);
    for (const request of requests) {
      expect(request.input).toContain(
        "The reader especially enjoys stories about these topics: Informatika és technológia and Sport. " +
          "Favour them when they are as good as the others, but keep good stories on other topics too.",
      );
      expect(request.input).toContain(
        "The reader does not want stories mainly about these topics: Építőipar és építészet. " +
          "Avoid them, and choose one only when nothing else fits.",
      );
    }
  });

  test("No preferences", async () => {
    const today = zurichDay();

    await generate(today);
    await finished(today);

    const requests = await recordedRequests();
    expect(requests).toHaveLength(regions.length + 1);
    for (const request of requests) {
      expect(request.input).not.toMatch(/topic/i);
    }
  });
});
