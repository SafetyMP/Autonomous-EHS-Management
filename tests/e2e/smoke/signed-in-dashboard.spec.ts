import { expect, test } from "@playwright/test";
import { signInViaEmailPassword } from "../../helpers/e2e-signed-in";

/**
 * In GitHub Actions the job sets PLAYWRIGHT_E2E_* after `seed-ci-e2e`.
 * Locally, skip unless you export the same credentials and run Postgres + migrate + seed.
 */
const email = process.env.PLAYWRIGHT_E2E_EMAIL;
const password = process.env.PLAYWRIGHT_E2E_PASSWORD;
const runSignedIn = Boolean(email && password);

test.describe("authenticated dashboard (@smoke when creds set)", () => {
  test.skip(
    !runSignedIn,
    "Set PLAYWRIGHT_E2E_EMAIL and PLAYWRIGHT_E2E_PASSWORD (CI sets these automatically).",
  );

  test("@smoke reaches dashboard after sign-in", async ({ page }) => {
    await page.goto("/sign-in?callbackUrl=/dashboard");
    await page.getByLabel("Email").fill(email!);
    await page.getByLabel("Password", { exact: true }).fill(password!);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Corporate overview/);
  });

  test("@smoke sign-out allows retry and replaces the dashboard document", async ({ page }) => {
    await signInViaEmailPassword(page, { email: email!, password: password! }, "/dashboard");
    const button = page.getByRole("button", { name: "Sign out", exact: true });
    await expect(button).toBeVisible({ timeout: 30_000 });

    await page.route("**/api/auth/sign-out", (route) =>
      route.fulfill({ status: 503, json: { message: "Temporary outage" } }),
      { times: 1 },
    );
    await button.click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not confirm sign-out" })).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === "/dashboard");
    await expect(button).toBeEnabled();

    const historyLength = await page.evaluate(() => history.length);
    const home = new URL("/", page.url()).href;
    const navigation = page.waitForRequest((request) =>
      request.isNavigationRequest() && request.url() === home,
    );
    await button.click();
    await navigation;
    await expect(page).toHaveURL(home);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    const session = await page.request.get("/api/auth/get-session");
    expect(session.ok()).toBe(true);
    expect(await session.json()).toBeNull();
    await page.goto("/dashboard");
    await expect(page).toHaveURL((url) => url.pathname === "/sign-in");
  });
});
