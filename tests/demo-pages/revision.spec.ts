import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [320, 1280]) {
  test(`shift observations follow the selected revision at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("./#/case?section=revision");
    const brief = page.locator('[data-case-opening="ehs"]');
    await expect(brief).toContainText(/Shift coordinator/i);
    await expect(brief).toContainText(/near miss.*idle.*cartons pass/);
    await expect(page.locator("#shift-scope-a")).toBeInViewport({ ratio: 1 });
    const summary = page.locator("#revision-summary");
    const evidence = page.locator("#shift-observations");
    const review = page.getByRole("button", { name: "Replay Alex’s review" });
    await expect(summary).toContainText("0 of 2 shifts covered");
    if (width === 320) {
      const jump = page.locator("#jump-to-evidence");
      await expect(jump).toContainText("Review reopened · 0/2 shifts");
      await jump.press("Enter");
      await expect(summary).toBeFocused();
      await expect(summary).toBeInViewport();
    }
    await expect(summary).toContainText("A-01 · Historical");
    await expect(summary).toContainText("A-02 · Historical");
    await expect(summary).toContainText("Review reopened");
    await page.locator("#shift-scope-a").check();
    await expect(evidence).toBeDisabled();
    if (width === 320) {
      await expect(page.locator("#jump-to-evidence")).toContainText("Packet reviewed · 2/2 shifts");
    }
    await expect(summary).toContainText("Packet reviewed");
    await expect(summary).toContainText("2 of 2 shifts covered");
    await page.locator("#shift-scope-b").check();
    await expect(summary).toContainText("Review reopened");
    for (const [shift, missing] of [["night", "day"], ["day", "night"]] as const) {
      await evidence.selectOption(shift);
      await expect(summary).toContainText("1 of 2 shifts covered");
      await expect(summary).toContainText("from the " + missing + " shift");
      await expect(review).toBeHidden();
    }
    await page.locator("#shift-concern").selectOption("open");
    await evidence.selectOption("both");
    await expect(summary).toContainText("2 of 2 shifts covered");
    await expect(summary).toContainText("Concern still open");
    await expect(review).toBeHidden();
    await page.getByText("Inspect the original and current notes", { exact: false }).click();
    await expect(page.locator("#revision-notes")).toContainText("A-03");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
    expect((await axe.analyze()).violations).toEqual([]);

    await page.locator("#shift-concern").selectOption("resolved");
    await expect(summary).toContainText("Ready for human review");
    await review.press("Enter");
    await expect(summary).toContainText("Packet reviewed");
    await page.reload();
    await expect(summary).toContainText("Packet reviewed");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download evidence handoff" }).click(),
    ]);
    const text = await readFile(await file.path(), "utf8");
    expect(text).toContain("Synthetic shift handoff · CAPA-021");
    expect(text).toContain("A-01");
    expect(text).toContain("B-02");
    expect(text).toContain("Resolved · A-03");
    expect(text).toContain("does not verify the action");
    await page.getByRole("link", { name: "Trace the revision check" }).click();
    await expect(page.locator("h1")).toHaveText("Trace the shift evidence");
    await expect(page.locator(".revision-log")).toContainText("B · Reviewed");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("link", { name: "Return to the revision check" }).click();
    await expect(summary).toContainText("Packet reviewed");
    await evidence.selectOption("none");
    await expect(summary).toContainText("Review reopened");
    await expect(page).not.toHaveURL(/review=recorded/);
  });
}

test("a bookmark cannot force a reviewed packet over incomplete or disputed evidence", async ({ page }) => {
  for (const query of ["coverage=constructor", "coverage=night", "coverage=both&concern=open"]) {
    await page.goto("./#/case?section=revision&review=recorded&" + query);
    await expect(page.locator("#revision-summary h2")).toHaveText(
      query.includes("open") ? "Concern still open" : "Review reopened",
    );
    await expect(page.locator("#shift-review")).toBeHidden();
  }
});
