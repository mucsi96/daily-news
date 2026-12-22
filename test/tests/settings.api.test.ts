import { beforeAll, describe, expect, test } from "vitest";
import { getAccessToken, getAccessTokenWithoutRoles } from "../auth.ts";
import { pod } from "../pod.ts";

const settings = `${pod.baseUrl}/api/settings`;
let token: string;

beforeAll(async () => {
  token = await getAccessToken();
});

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
    const saving = await save({ onThisDay: false }, null);

    expect(reading.status).toBe(401);
    expect(saving.status).toBe(401);
    expect(await saving.json()).toEqual({ error: "Unauthorized" });
    expect(await (await read()).json()).toEqual({ onThisDay: true });
  });

  test("with an invalid token", async () => {
    const saving = await save({ onThisDay: false }, "Bearer not-a-token");

    expect(saving.status).toBe(401);
    expect(await (await read()).json()).toEqual({ onThisDay: true });
  });

  test("without the readEditions role", async () => {
    const withoutRoles = `Bearer ${await getAccessTokenWithoutRoles()}`;

    const reading = await read(withoutRoles);
    const saving = await save({ onThisDay: false }, withoutRoles);

    expect(reading.status).toBe(403);
    expect(saving.status).toBe(403);
    expect(await saving.json()).toEqual({ error: "Forbidden" });
    expect(await (await read()).json()).toEqual({ onThisDay: true });
  });
});

test.each([{}, { onThisDay: "no" }, null])("a body that is not settings is refused (%j)", async (body) => {
  const saving = await save(body);

  expect(saving.status).toBe(400);
  expect(await saving.json()).toEqual({ error: "Bad request" });
  expect(await (await read()).json()).toEqual({ onThisDay: true });
});
