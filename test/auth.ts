// Identity: a real access token from the mock OIDC provider in the test pod,
// signed with its key and carrying the roles set in test-pod.yaml.
import type { BrowserContext } from "@playwright/test";

const issuer = "http://localhost:8153/default";
const clientId = "daily-news-test";
const redirectUri = "http://localhost:8150/test";

/** Runs the authorization code flow, which the mock approves without a login. */
export async function getAccessToken(): Promise<string> {
  const authorize = new URL(`${issuer}/authorize`);
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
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
      redirect_uri: redirectUri,
      code,
    }),
  });
  if (!tokens.ok) {
    throw new Error(`Mock OIDC token request failed: ${tokens.status}`);
  }
  const { access_token } = (await tokens.json()) as { access_token: string };
  return access_token;
}

const apiRoutes = "**/api/**";
const userInfoRoute = "**/oauth2/userinfo";

/** Stands in for the gateway: adds a real token to every API request and answers the profile. */
export async function signIn(context: BrowserContext): Promise<void> {
  const token = await getAccessToken();
  await context.route(apiRoutes, (route) =>
    route.continue({
      headers: { ...route.request().headers(), authorization: `Bearer ${token}` },
    }),
  );
  await context.route(userInfoRoute, (route) =>
    route.fulfill({
      json: { email: "test-user@example.com", additionalClaims: { name: "Test User" } },
    }),
  );
}

/** Removes the gateway stand-in, so the app is seen signed out. */
export async function signOut(context: BrowserContext): Promise<void> {
  await context.unroute(apiRoutes);
  await context.unroute(userInfoRoute);
}
