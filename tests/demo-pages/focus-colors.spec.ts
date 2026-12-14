import { expect, test, type Page } from "@playwright/test";

// A :focus-visible outline sits against the parent surface, even when a button
// supplies its own background. Axe's text-color check cannot detect this case.
async function checkFocus(page: Page) {
  const issues = await page.evaluate(() => {
    function luminance(rgb: string) {
      const [r = 0,g = 0,b = 0] = (rgb.match(/\d+/g) ?? []).map(Number).map(value => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const failures: string[] = [];
    for (const node of document.querySelectorAll<HTMLElement>("a[href],summary,button,input,select")) {
      if (!node.checkVisibility() || node.matches(":disabled")) continue;
      node.focus({preventScroll:true});
      if (node !== document.activeElement || !node.matches(":focus-visible")) continue;
      const style = getComputedStyle(node);
      let surface = node.parentElement;
      while (surface && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") surface = surface.parentElement;
      if (!surface) continue;
      const background = getComputedStyle(surface).backgroundColor;
      const line = luminance(style.outlineColor);
      const base = luminance(background);
      const ratio = (Math.max(line,base) + 0.05) / (Math.min(line,base) + 0.05);
      if (ratio < 3 || style.outlineStyle === "none" || parseFloat(style.outlineWidth) < 2) {
        failures.push([node.id || node.innerText.slice(0,40), style.outlineColor, background, ratio.toFixed(2)].join(" · "));
      }
    }
    return failures;
  });
  expect.soft(issues, page.url()).toEqual([]);
}

for (const colorScheme of ["dark","light"] as const) {
  test(`keyboard outlines stay visible on light panels and dark chrome in ${colorScheme} mode`, async ({page}) => {
    await page.emulateMedia({colorScheme});
    await page.setViewportSize({width: colorScheme === "dark" ? 390 : 1280, height:844});
    for (const route of ["dispatch", "dispatch?benchmark=yes", "dispatch?pilot=yes", "case?section=brief",
      "case?section=round", "case?section=packet", "case?section=revision", "case?section=refresh", "case?section=pilot", "technical"]) {
      await page.goto("./?focus=" + encodeURIComponent(route) + "#/" + route);
      await page.waitForFunction(() => !!document.querySelector("main article,main .case-guide"));
      const details = page.locator("#package-details");
      await details.locator("summary").focus();
      if (await details.evaluate(el => el.hasAttribute("open"))) await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      const footer = page.locator("footer a");
      await expect(footer).toBeFocused();
      await expect(footer).toHaveCSS("outline-style","solid");
      await expect(footer).toHaveCSS("outline-color","rgb(255, 220, 56)");
      await checkFocus(page);
      if (route === "dispatch") {
        await page.locator("#open-technical").click();
        await page.keyboard.press("Tab");
        await checkFocus(page);
        await page.locator("#open-workspace").click();
        await page.keyboard.press("Tab");
        await checkFocus(page);
      }
    }
  });
}
