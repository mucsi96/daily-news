import { generateKeyPairSync, sign } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { getAccessToken, getAccessTokenWithoutRoles, getReaderAccessToken } from "../auth.ts";
import { createEdition, createReader, type StoryFixture } from "../db.ts";
import { pod } from "../pod.ts";

const api = `${pod.baseUrl}/api`;
let token: string;

beforeAll(async () => {
  token = await getAccessToken();
});

function get(
  path: string,
  authorization: string | null = `Bearer ${token}`,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${api}${path}`, { headers: { ...headers, ...(authorization ? { authorization } : {}) } });
}

const villageChoir: StoryFixture = {
  section: "Birmensdorf",
  headline: "Village choir fills the church",
  deck: "Two hundred singers joined the Advent concert",
  paragraphs: ["The church was full on Sunday evening.", "The choir sang for an hour."],
  sources: [
    {
      publication: "Limmattaler Zeitung",
      title: "Advent concert in Birmensdorf",
      url: "https://www.limmattalerzeitung.ch/birmensdorf-advent",
      publishedOn: "2026-12-19",
    },
    {
      publication: "Gemeinde Birmensdorf",
      title: "Adventskonzert",
      url: "https://www.birmensdorf.ch/adventskonzert",
    },
  ],
};

// API tests cover only what the UI cannot show: the response body and the
// server's own token checks (the UI tests stand in for the gateway).
describe("edition", () => {
  test("Only published content is returned", async () => {
    await createEdition({ date: "2026-12-20", stories: [{ ...villageChoir, rating: 5 }] });

    const body = (await (await get("/editions/2026-12-20")).json()) as {
      sections: { stories: Record<string, unknown>[] }[];
    };

    const [story] = body.sections[0].stories;
    expect(Object.keys(story).sort()).toEqual(["deck", "headline", "paragraphs", "sources"]);
    expect(story.sources).toEqual([
      expect.not.objectContaining({ publishedOn: expect.anything() }),
      expect.not.objectContaining({ publishedOn: expect.anything() }),
    ]);
  });

  test.each(["generating", "failed"] as const)("an edition that is %s is never returned", async (status) => {
    await createEdition({ date: "2026-12-20", status, stories: [villageChoir] });

    const response = await get("/editions/2026-12-20");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  test("answers 400 for a path that is not a date", async () => {
    expect((await get("/editions/2026-02-30")).status).toBe(400);
  });
});

describe("readers", () => {
  test("Another reader's edition is not returned", async () => {
    await createEdition({ date: "2026-12-20", reader: await createReader({ subject: "reader" }) });

    const response = await get("/editions/2026-12-20");

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  test("A reader without manageEditions does not take them", async () => {
    const beforeReaders = await createReader({ subject: null });
    await createEdition({ date: "2026-12-20", reader: beforeReaders });
    await createEdition({ date: "2026-12-21", reader: beforeReaders });

    const asReader = await get("/editions/latest", `Bearer ${await getReaderAccessToken()}`);
    const asOwner = await get("/editions/latest");

    expect(asReader.status).toBe(404);
    expect(asOwner.status).toBe(200);
    expect(await asOwner.json()).toMatchObject({ date: "2026-12-21", number: 2 });
  });
});

describe("Request without a valid token", () => {
  test.each(["/editions/latest", "/editions/2026-12-20"])("rejects %s without a token", async (path) => {
    const response = await get(path, null);

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  test("rejects a token that is not a JWT", async () => {
    expect((await get("/editions/latest", "Bearer cTX2xn5u3Wq1y0bFq9Jx4Yh3mZp0aLkR8sV7dE6wGc4")).status).toBe(401);
  });

  test("rejects a token whose claims were changed", async () => {
    const [header, payload, signature] = token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const changed = Buffer.from(JSON.stringify({ ...claims, sub: "someone-else" })).toString("base64url");

    expect((await get("/editions/latest", `Bearer ${header}.${changed}.${signature}`)).status).toBe(401);
  });

  test("rejects a token naming a signing key the issuer never published", async () => {
    const [header, payload, signature] = token.split(".");
    const fields = JSON.parse(Buffer.from(header, "base64url").toString());
    const changed = Buffer.from(JSON.stringify({ ...fields, kid: "unknown-key" })).toString("base64url");

    expect((await get("/editions/latest", `Bearer ${changed}.${payload}.${signature}`)).status).toBe(401);
  });

  test("rejects a token signed with another key", async () => {
    const [header, payload] = token.split(".");
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const signature = sign("sha256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url");

    expect((await get("/editions/latest", `Bearer ${header}.${payload}.${signature}`)).status).toBe(401);
  });

  test.each(["/editions/latest", "/editions/2026-12-20"])(
    "rejects %s with a token without the readEditions role",
    async (path) => {
      await createEdition({ date: "2026-12-20" });
      const withoutRoles = await getAccessTokenWithoutRoles();

      const response = await get(path, `Bearer ${withoutRoles}`);

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: "Forbidden" });
    },
  );
});

// The gateway session rides along on any request the browser sends, so the
// server itself tells requests from the app apart by their Fetch Metadata.
describe("cross-site requests", () => {
  const fetchedBy = (site: string) => ({
    "sec-fetch-site": site,
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
  });

  test("are rejected", async () => {
    expect((await get("/editions/latest", undefined, fetchedBy("cross-site"))).status).toBe(403);
  });

  test("from a sibling subdomain are rejected", async () => {
    expect((await get("/editions/latest", undefined, fetchedBy("same-site"))).status).toBe(403);
  });
});
