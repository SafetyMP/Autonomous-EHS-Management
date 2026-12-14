import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [320, 1280]) {
  test(`the verifier checks for changes after review at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("./");
    await page.locator(".desk-more summary").press("Enter");
    await page.getByRole("link", { name: "Check for changes before verification" }).press("Enter");
    const select = page.locator("#shift-update");
    const button = page.getByRole("button", { name: "Check for changes" });
    const result = page.locator("#packet-delta");
    await expect(page.locator(".refresh-prior")).toContainText("Condition 2 · Review at entry 8");
    await expect(button).toBeInViewport();
    await expect(result).toContainText("Latest packet not checked");
    await button.press("Enter");
    await expect(result).toContainText("A concern arrived after review");
    await expect(result).toContainText("Condition 2 · Entry 9");
    await expect(result).toContainText("B-03");
    await page.reload();
    await expect(result).toContainText("A concern arrived after review");
    await page.getByRole("link", { name: "Trace the packet history" }).click();
    await expect(page.locator(".revision-log li")).toHaveCount(9);
    await expect(page.locator(".revision-log li").last()).toContainText("B-03");
    await page.getByRole("link", { name: "Return to the refresh check" }).click();
    await expect(result).toContainText("A concern arrived after review");
    const axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
    expect((await axe.analyze()).violations).toEqual([]);
    for (const [update, heading, detail] of [
      ["reissue", "Same wording, new condition", "Day and Night"],
      ["support", "The new note needs review", "B-03"],
      ["same", "No change since review", "Condition 2 · Entry 8"],
      ["unavailable", "Packet unavailable", "The refresh failed"],
    ] as const) {
      await select.selectOption(update);
      await expect(result).toContainText("Latest packet not checked");
      await expect(result).not.toContainText("B-03");
      await button.press("Enter");
      await expect(result.locator("h2")).toHaveText(heading);
      await expect(result).toContainText(detail);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await expect(result).not.toContainText("Entry 8");
    await expect(result).not.toContainText("No change");
    await page.getByRole("link", { name: "Return to the revision check" }).click();
    await expect(page.locator("#revision-summary")).toContainText("Review reopened");
  });
}

test("a fabricated update cannot restore a checked state", async ({ page }) => {
  await page.goto("./#/case?section=refresh&update=constructor&checked=yes");
  await expect(page.locator("#packet-delta")).toContainText("Latest packet not checked");
});

for (const width of [390, 1280]) {
  test(`shift lead rehearses a draft collision at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto("./#/case?section=refresh");
    const choice = page.getByRole("button", {name: "Try the 21:30 draft"});
    const feedback = page.locator("#draft-feedback");
    for (const [update, result, next] of [
      ["late", "Verification would stop", "Val Ortiz"],
      ["support", "Verification would stop", "additional supporting note"],
      ["reissue", "Verification would stop", "Maya needs new accounts"],
      ["same", "The entries still match", "Alex’s review covers"],
      ["unavailable", "Pause the handoff", "Retry the check"],
    ] as const) {
      await page.locator("#shift-update").selectOption(update);
      await expect(choice).toBeHidden();
      await page.locator("#refresh-packet").click();
      await expect(page.locator("#packet-delta")).toContainText(next);
      await expect(feedback).toBeEmpty();
      await choice.press("Enter");
      await expect(feedback).toContainText(result);
      if (result === "Verification would stop") {
        await expect(feedback).toContainText("entry 8. The file now ends at entry 9");
        await expect(feedback).toContainText("saves no verification");
      }
      await page.getByRole("button", {name: "Pause and recheck"}).click();
      await expect(feedback).toContainText(update === "same" ? "optional" : "Keep the file open");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  });
}
