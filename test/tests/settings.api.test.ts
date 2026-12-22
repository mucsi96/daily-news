import { beforeAll, describe, expect, test } from "vitest";
import { getAccessToken, getAccessTokenWithoutRoles } from "../auth.ts";
import { pod } from "../pod.ts";
import { regions, sectionKeys } from "../sections.ts";

const settings = `${pod.baseUrl}/api/settings`;
let token: string;

beforeAll(async () => {
  token = await getAccessToken();
});

/** The settings a new reader starts with, as the API answers them. */
const defaults = {
  regions: regions.map((region) => expect.objectContaining({ key: sectionKeys[region], on: true })),
  topics: expect.arrayContaining([expect.objectContaining({ key: "sports", preference: "neutral" })]),
  onThisDay: true,
};

/** A valid change: Ukraine left out, Sport preferred, "On this day" switched off. */
const change = {
  regions: regions.filter((region) => region !== "Ukraine").map((region) => sectionKeys[region]),
  preferredTopics: ["sports"],
  excludedTopics: [],
  onThisDay: false,
};

function headers(authorization: string | null): Record<string, string> {
  return authorization ? { authorization } : {};
}

function read(authorization: string | null = `Bearer ${token}`): Promise<Response> {
  return fetch(settings, { headers: headers(authorization) });
}

function save(body: unknown, authorization: string | null = `Bearer ${token}`): Promise<Response> {
  return fetch(settings, {
    method: "PUT",
    headers: { ...headers(authorization), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Reading and changing settings is tested through the UI; these cover the
// server's own checks, which the UI's stand-in gateway always passes.
describe("Settings need a reader's sign-in", () => {
  test("without a token", async () => {
    const reading = await read(null);
    const saving = await save(change, null);

    expect(reading.status).toBe(401);
    expect(saving.status).toBe(401);
    expect(await saving.json()).toEqual({ error: "Unauthorized" });
    expect(await (await read()).json()).toEqual(defaults);
  });

  test("with an invalid token", async () => {
    const saving = await save(change, "Bearer not-a-token");

    expect(saving.status).toBe(401);
    expect(await (await read()).json()).toEqual(defaults);
  });

  test("without the readEditions role", async () => {
    const withoutRoles = `Bearer ${await getAccessTokenWithoutRoles()}`;

    const reading = await read(withoutRoles);
    const saving = await save(change, withoutRoles);

    expect(reading.status).toBe(403);
    expect(saving.status).toBe(403);
    expect(await saving.json()).toEqual({ error: "Forbidden" });
    expect(await (await read()).json()).toEqual(defaults);
  });
});

test.each([
  {},
  { ...change, onThisDay: "no" },
  { onThisDay: false },
  { regions: change.regions, onThisDay: false },
  null,
])("a body that is not settings is refused (%j)", async (body) => {
  const saving = await save(body);

  expect(saving.status).toBe(400);
  expect(await saving.json()).toEqual({ error: "Bad request" });
  expect(await (await read()).json()).toEqual(defaults);
});

describe("Invalid settings are refused", () => {
  test.each([
    ["no region", []],
    ["an unknown region", ["zurich", "mars"]],
    ["a section that is not a region", ["zurich", "on_this_day"]],
  ])("%s", async (_case, regionKeys) => {
    const saving = await save({ ...change, regions: regionKeys });

    expect(saving.status).toBe(400);
    expect(await saving.json()).toEqual({ error: "Bad request" });
    expect(await (await read()).json()).toEqual(defaults);
  });

  test.each([
    ["an unknown preferred topic", { preferredTopics: ["sports", "politics"] }],
    ["an unknown excluded topic", { excludedTopics: ["crime"] }],
    ["a topic by its name", { preferredTopics: ["Sport"] }],
    ["a topic both preferred and excluded", { preferredTopics: ["sports"], excludedTopics: ["sports"] }],
  ])("%s", async (_case, topics) => {
    const saving = await save({ ...change, ...topics });

    expect(saving.status).toBe(400);
    expect(await saving.json()).toEqual({ error: "Bad request" });
    expect(await (await read()).json()).toEqual(defaults);
  });
});
