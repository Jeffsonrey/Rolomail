import { Page, Route } from '@playwright/test';
import { TestAccount } from './accounts';

/**
 * Plays the Auth0 dev tenant inside the browser, so the tests need no password and no secret in CI.
 * The app runs its real sign-in code: it goes to /authorize, comes back to /callback with a code,
 * trades the code for tokens at /oauth/token, then calls /api/me. Playwright answers each of these.
 * What this cannot check (the real Auth0 page and "Wrong password") is checked by hand before the demo.
 */
const AUTH0 = 'https://rolomail-dev.ca.auth0.com';
const CLIENT_ID = 'oLLc1DRVEmuhexOzrq92dDBWZyxCnLn8';

export async function fakeAuth0(page: Page, account: TestAccount): Promise<void> {
  let nonce = '';

  // Registered first, so it only catches what the routes below do not: nothing reaches the real tenant.
  await page.route(`${AUTH0}/**`, (route) => route.abort());

  // The Auth0 login page: "signs in" at once and goes back to the app, like Auth0 after a good password.
  await page.route(`${AUTH0}/authorize?*`, async (route) => {
    const request = new URL(route.request().url());
    nonce = request.searchParams.get('nonce') ?? '';
    const back = new URL(request.searchParams.get('redirect_uri')!);
    back.searchParams.set('code', 'e2e-code');
    back.searchParams.set('state', request.searchParams.get('state')!);
    await goTo(route, back.toString());
  });

  await page.route(`${AUTH0}/oauth/token`, async (route) => {
    const headers = corsHeaders(route);
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    await route.fulfill({
      headers,
      json: {
        access_token: 'e2e-access-token',
        refresh_token: 'e2e-refresh-token',
        id_token: idToken(account, nonce),
        token_type: 'Bearer',
        expires_in: 86400,
        scope: 'openid profile email offline_access',
      },
    });
  });

  await page.route(`${AUTH0}/v2/logout?*`, async (route) => {
    await goTo(route, new URL(route.request().url()).searchParams.get('returnTo')!);
  });

  // RoloMail's answer: the account and its role, or 403 for a deactivated account.
  await page.route('**/api/me', async (route) => {
    if (account.active) {
      const { name, email, role, companyId = null, companyName = null, preferredLanguage = null } = account;
      await route.fulfill({ json: { name, email, role, companyId, companyName, preferredLanguage } });
    } else {
      await route.fulfill({ status: 403, json: { code: 'ACCOUNT_DEACTIVATED' } });
    }
  });

  await page.route('**/api/me/language', async (route) => {
    if (route.request().method() === 'PUT') {
      account.preferredLanguage = route.request().postDataJSON().language;
      await route.fulfill({
        json: {
          name: account.name,
          email: account.email,
          role: account.role,
          companyId: account.companyId ?? null,
          companyName: account.companyName ?? null,
          preferredLanguage: account.preferredLanguage,
        },
      });
    } else {
      await route.fallback();
    }
  });
}

/** A page that moves on at once (works the same in Chromium and WebKit). */
function goTo(route: Route, url: string) {
  return route.fulfill({
    contentType: 'text/html',
    body: `<script>location.replace(${JSON.stringify(url)})</script>`,
  });
}

function corsHeaders(route: Route): Record<string, string> {
  const request = route.request().headers();
  return {
    'access-control-allow-origin': request['origin'] ?? '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': request['access-control-request-headers'] ?? 'content-type',
  };
}

/** The SDK checks the claims of the ID token (issuer, audience, nonce, dates), not its signature. */
function idToken(account: TestAccount, nonce: string): string {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = part({ alg: 'RS256', typ: 'JWT' });
  const claims = part({
    iss: `${AUTH0}/`,
    aud: CLIENT_ID,
    sub: `auth0|e2e-${account.role.toLowerCase()}`,
    email: account.email,
    name: account.name,
    nonce,
    iat: now,
    exp: now + 3600,
  });
  return `${header}.${claims}.e2e-signature`;
}
