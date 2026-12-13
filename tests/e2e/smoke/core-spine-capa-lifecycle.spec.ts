import { expect, test } from "@playwright/test";
import { signInViaEmailPassword } from "../../helpers/e2e-signed-in";

/**
 * R-007 Core spine: CAPA lifecycle to verified with source traceability.
 * Skips locally unless PLAYWRIGHT_E2E_EMAIL / PLAYWRIGHT_E2E_PASSWORD are set (CI sets both).
 */
const email = process.env.PLAYWRIGHT_E2E_EMAIL;
const password = process.env.PLAYWRIGHT_E2E_PASSWORD;
const runSignedIn = Boolean(email && password);

test.describe("core spine CAPA lifecycle (@smoke)", () => {
  test.skip(
    !runSignedIn,
    "Set PLAYWRIGHT_E2E_EMAIL and PLAYWRIGHT_E2E_PASSWORD (CI sets these automatically).",
  );

  test("@smoke CAPA planned → verified with incident source link", async ({ page }) => {
    const stamp = Date.now();
    const incidentTitle = `E2E-CAPA-SRC-${stamp}`;
    const capaTitle = `E2E-CAPA-LIFE-${stamp}`;

    await signInViaEmailPassword(page, { email: email!, password: password! }, "/dashboard/incidents/new");
    await expect(page.getByRole("heading", { name: "Report incident" })).toBeVisible();
    await page.getByLabel("Title", { exact: true }).fill(incidentTitle);
    await page.getByLabel("What happened", { exact: true }).fill(
      "Playwright CAPA source incident — deterministic description for validators.",
    );
    await page.getByRole("button", { name: /^Submit$/ }).click();
    await expect(page).toHaveURL(/\/dashboard\/incidents\/[0-9a-f-]{36}/i, { timeout: 30_000 });

    await page.goto("/dashboard/capa");
    await expect(page.getByRole("heading", { name: /Corrective action/i })).toBeVisible({
      timeout: 30_000,
    });

    await page.getByLabel("Title", { exact: true }).fill(capaTitle);
    await page.getByText("Link to incident or audit finding (optional)").click();
    await page.getByRole("radio", { name: /^Incident$/ }).check();
    await page.locator("#capa-incident").selectOption({ label: incidentTitle });
    await page.getByRole("radio", { name: /Start as planned/i }).check();
    await page.getByRole("button", { name: /^Create CAPA$/ }).click();

    const capaLink = page.getByRole("link", { name: capaTitle });
    await expect(capaLink).toBeVisible({ timeout: 30_000 });
    await capaLink.click();
    await expect(page).toHaveURL(/\/dashboard\/capa\/[0-9a-f-]{36}/i, { timeout: 30_000 });

    await expect(page.getByRole("heading", { name: "Source & context" })).toBeVisible();
    await expect(page.getByRole("link", { name: incidentTitle })).toBeVisible();

    await page.getByRole("button", { name: /^Start work$/ }).click();
    await expect(page.locator('[data-capa-status="in_progress"]')).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: /^Mark complete$/ }).click();
    await expect(page.locator('[data-capa-status="completed"]')).toBeVisible({ timeout: 30_000 });

    // The shift review persists its own history independently of verification.
    await page.getByLabel("Condition 1 and work record reference").fill("Idle line · WO-1");
    await page.getByRole("button", { name: "Issue condition 1" }).click();
    await expect(page.getByText("Saved entry 1 for condition 1.")).toBeVisible();
    // The shared query will update under the draft when the shift editor
    // appends entry 2. An acknowledgement of entry 1 must never carry over.
    await page.getByRole("button", { name: /^Verify effectiveness$/ }).click();
    const draft = page.getByLabel(/Effectiveness \/ verification notes/i);
    const text = "Playwright verification notes confirming corrective action effectiveness.";
    await draft.fill(text);
    await page.getByLabel("I checked the shift file through entry #1.").check();
    await page.getByText("Issue a revised condition").click();
    await page.getByLabel("Condition 2 and work record reference").fill("Loaded line · WO-1");
    await page.getByRole("button", { name: "Issue condition 2" }).click();
    await expect(page.getByText("Saved entry 2 for condition 2.")).toBeVisible();
    await expect(page.locator('[data-capa-status="completed"]')).toBeVisible();

    const fresh = page.getByLabel("I checked the shift file through entry #2.");
    await expect(fresh).toBeVisible();
    await expect(fresh).not.toBeChecked();
    await expect(draft).toHaveValue(text);
    await page.getByRole("button", { name: /^Confirm verification$/ }).click();
    await expect(fresh).toBeFocused();
    await fresh.check();
    await page.getByRole("button", { name: /^Confirm verification$/ }).click();
    await expect(page.locator('[data-capa-status="verified"]')).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(page.locator('[data-capa-status="verified"]')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Condition 2 · Loaded line · WO-1")).toBeVisible();
    await expect(page.getByText("Issue a revised condition")).toHaveCount(0);
    await expect(
      page.getByText("Playwright verification notes confirming corrective action effectiveness."),
    ).toBeVisible();
  });
});
