// Identity: a real access token from the mock OIDC provider in the test pod,
// signed with its key and carrying the roles set in mock-oidc.json.
import { createHash, randomBytes } from "node:crypto";
import type { BrowserContext } from "@playwright/test";
import { pod } from "./pod.ts";

const provider = pod.oidcUrl;
const issuer = `${provider}/default`;
// The client registered in mock-oidc.json.
const clientId = "daily-news-test";
const clientSecret = "daily-news-test-secret";
// Only compared by the mock; the helper never follows the redirect.
const redirectUri = "http://localhost:8150/test";

/**
 * Runs the authorization code flow with PKCE, which the mock approves without
 * a login. The token has the owner's roles, `readEditions` and `manageEditions`.
 */
export async function getAccessToken(): Promise<string> {
  const verifier = randomBytes(32).toString("base64url");
  const authorize = new URL(`${issuer}/authorize`);
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid offline_access",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: randomBytes(16).toString("hex"),
    nonce: randomBytes(16).toString("hex"),
  }).toString();
  const authorization = await fetch(authorize, { redirect: "manual" });
  const location = authorization.headers.get("location");
  const code = location && new URL(location).searchParams.get("code");
  if (!code) {
    throw new Error(`Mock OIDC authorize answered ${authorization.status} without a code`);
  }

  const tokens = await fetch(`${issuer}/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
      code_verifier: verifier,
    }),
  });
  if (!tokens.ok) {
    throw new Error(`Mock OIDC token request failed: ${tokens.status}`);
  }
  const { access_token } = (await tokens.json()) as { access_token: string };
  return access_token;
}

/** A valid token for a user the platform has granted no role in Daily News. */
export async function getAccessTokenWithoutRoles(): Promise<string> {
  await control("mode", { mode: "missing_api_role" });
  try {
    return await getAccessToken();
  } finally {
    await resetIdentity();
  }
}

/** A valid token for a user who may read the paper but not make editions. */
export async function getReaderAccessToken(): Promise<string> {
  await control("reset", { user: "reader", mode: "normal" });
  try {
    return await getAccessToken();
  } finally {
    await resetIdentity();
  }
}

/** Back to the owner with their roles, and no codes or refresh tokens issued. */
export async function resetIdentity(): Promise<void> {
  await control("reset", { user: "owner", mode: "normal" });
}

async function control(action: "mode" | "reset", body: object): Promise<void> {
  const response = await fetch(`${provider}/test/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Mock OIDC /test/${action} failed: ${response.status}`);
  }
}

const apiRoutes = "**/api/**";
const userInfoRoute = "**/oauth2/userinfo";

/** The mock's users: the owner, who may also make editions, and a reader who may only read. */
const users = {
  owner: { getToken: getAccessToken, email: "test-user@example.com", name: "Test User" },
  reader: { getToken: getReaderAccessToken, email: "second-reader@example.com", name: "Second Reader" },
};

/**
 * Stands in for the gateway: adds a real token to every API request and answers the profile.
 * Signs in as the owner unless `user` says otherwise.
 */
export async function signIn(
  context: BrowserContext,
  { user = "owner" }: { user?: keyof typeof users } = {},
): Promise<void> {
  const { getToken, email, name } = users[user];
  const token = await getToken();
  await context.route(apiRoutes, (route) =>
    route.continue({
      headers: { ...route.request().headers(), authorization: `Bearer ${token}` },
    }),
  );
  await context.route(userInfoRoute, (route) => route.fulfill({ json: { email, additionalClaims: { name } } }));
}

/** Removes the gateway stand-in, so the app is seen signed out. */
export async function signOut(context: BrowserContext): Promise<void> {
  await context.unroute(apiRoutes);
  await context.unroute(userInfoRoute);
}
