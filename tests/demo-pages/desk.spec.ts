import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1280]) {
  test(`route the shift and compare the workload at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({width, height: 844});
    const requests: string[] = [];
    page.on("request", request => requests.push(request.url()));
    const check = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const axe = new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
      expect((await axe.analyze()).violations).toEqual([]);
    };
    const call = (key: string) => page.locator(`[data-call="${key}"]`);
    const receipt = page.locator("#dispatch-choice");
    const next = page.locator(".desk-next");
    await page.goto("./");
    await expect(page.locator("h1")).toHaveText("Who needs a call before handoff?");
    await expect(page.locator(".desk-log")).toContainText("A-02");
    await expect(page.locator(".desk-log")).not.toContainText("B-02");
    if (width < 730) {
      await page.locator(".desk-jump button").press("Enter");
      await expect(call("both")).toBeFocused();
    }
    await check();
    await call("both").press("Enter");
    await expect(receipt).toContainText("0 missed · 1 unnecessary");
    await expect(receipt).toBeFocused();
    await page.locator(".desk-retry").click();
    await call("review").click();
    await expect(receipt).toContainText("1 missed · 0 unnecessary");
    await next.click();
    await expect(page.locator(".desk-log")).toContainText("B-02");
    await call("review").click();
    await expect(receipt).toContainText("0 missed · 0 unnecessary");
    await next.click();
    await expect(page.locator(".desk-log")).toContainText("B-03");
    await page.locator(".desk-log summary").click();
    await expect(page.locator(".desk-log li")).toHaveCount(9);
    await call("log").click();
    await expect(receipt).toContainText("keep the draft open until Alex checks the new entry");
    await expect(receipt).toContainText("0 missed · 0 unnecessary");
    await page.reload();
    await expect(receipt).toContainText("Alex saw entry 8");
    await check();
    await next.click();
    await expect(page.locator("#desk-score tbody tr")).toHaveText([
      "Your choices10", "Two names on file20", "Ask both crews every time15", "Follow the EHS evidence00",
    ]);
    await check();
    await next.click();
    await expect(page.locator("#case-totals")).toContainText("$9,600");
    expect(requests.filter(url => url.startsWith("http")).every(url => url.startsWith(baseURL!))).toBe(true);
  });
}

test("managers can compare without assuming the visitor made any decisions", async ({page}) => {
  await page.goto("./");
  await page.getByRole("link", {name:/For managers/}).click();
  await expect(page.locator("h1")).toHaveText("Should we pilot EHS for shift handoffs?");
  await expect(page.locator("#desk-score tbody tr")).toHaveCount(3);
  await expect(page.getByRole("main")).not.toContainText("Your choices");
  await page.locator(".desk-retry").click();
  await expect(page.locator("[data-call]")).toHaveCount(4);
  for (const input of ["constructor", "both.night.review.log", "review..log", "review&plan=both", "night.new-report"]) {
    await page.goto("./#/dispatch?plan=" + input + "&receipt=yes");
    await expect(page.locator("h1")).toHaveText("Who needs a call before handoff?");
    await expect(page.locator(".desk-impact")).toHaveCount(0);
  }
});

test("bookmark selections produce only local links to known shift choices", async ({page}) => {
  await page.goto("./#/dispatch?plan=night&unused=notes");
  await expect(page.locator(".desk-timeline [aria-current]")).toContainText("Night report");
  for (const choice of ["both", "night", "review", "log"]) {
    await expect(page.locator(`[data-call="${choice}"]`))
      .toHaveAttribute("href", "#/dispatch?plan=night." + choice + "&receipt=yes");
  }
  await page.locator("[data-call=review]").click();
  await expect(page.locator(".desk-next")).toHaveAttribute("href", "#/dispatch?plan=night.review");
  await expect(page.locator(".desk-retry")).toHaveAttribute("href", "#/dispatch?plan=night");
});

for (const width of [320, 1280]) {
  test(`cost decisions stay on the same shift at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    const nav = page.getByRole("navigation", {name: "Demo navigation"});
    const tab = (name: string) => nav.getByRole("link", {name, exact: true});
    const verifyJourney = async () => {
      expect(await page.locator('a[href^="#/"]').evaluateAll(links =>
        links.every(a => a.getAttribute("href")?.startsWith("#/dispatch")))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    };
    await page.goto("./");
    await verifyJourney();
    await page.locator("[data-call=night]").click();
    await page.locator(".desk-next").click();
    await tab("Workload").click();
    await expect(page.locator("#desk-score tbody tr")).toHaveCount(3);
    const story = page.getByRole("link", {name:/SafetyMP · Why two signatures/});
    await expect(story).toHaveAttribute("href", "https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/ehs.md");
    await expect(story).toHaveAttribute("target", "_blank");
    await expect(story).toHaveAttribute("rel", "noopener noreferrer");
    await verifyJourney();
    await page.locator(".desk-next").click();
    await expect(tab("Pilot costs")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".funding-choice > h2")).toHaveText("What would you fund?");
    await expect(page.locator(".funding-choice .desk-label")).toContainText("Sample");
    await expect(page.locator(".funding-counts")).toHaveText("2 missed · 0 extra");
    await expect(page.locator("#case-totals")).toContainText("$1,400 more");
    await page.getByRole("button", {name:"1,200 reviews"}).click();
    await expect(page.locator("#case-totals")).toContainText("$1,600 less");
    await page.reload();
    await page.locator(".pilot-inputs summary").click();
    await expect(page.locator("#case-volume")).toHaveValue("1200");
    await verifyJourney();
    const axe = new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]);
    expect((await axe.analyze()).violations).toEqual([]);
    await tab("Shift desk").click();
    await expect(page.locator("h1")).toHaveText("The night report is in.");
    for (const choice of ["review","log"]) {
      await page.locator(`[data-call="${choice}"]`).click();
      await page.locator(".desk-next").click();
    }
    await expect(page.locator("#desk-score tbody tr").first()).toHaveText("Your choices00");
    await tab("Pilot costs").click();
    await expect(page.locator("#case-totals")).toContainText("$1,600 less");
    await page.getByRole("link", {name:"Return to your handoffs"}).click();
    await expect(page.locator("#desk-score tbody tr").first()).toHaveText("Your choices00");
    await page.locator("#package-details summary").click();
    await expect(page.getByRole("link", {name:"shift review rules"})).toBeVisible();
    await verifyJourney();
  });
}

test("earlier exercises always offer a direct return to the current desk", async ({page}) => {
  for (const hash of ["#/case", "#/technical", "#/field", "#/case?section=pilot",
    "#/case?section=refresh", "#/case?section=packet", "#/case?section=brief"]) {
    await page.goto("./" + hash);
    const back = page.getByRole("link", {name:"Back to shift desk"});
    await expect(back).toBeInViewport();
    await back.click();
    await expect(page.getByRole("heading", {level:1})).toHaveText("Who needs a call before handoff?");
  }
});

for (const width of [390,1280]) {
  test(`resolve Sam’s dispute, inspect freshness and decide whether to fund the pilot at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:844});
    const files: string[] = [];
    page.on("download", file => files.push(file.suggestedFilename()));
    const check = async () => {
      await expect(page.locator('a[download], a[href^="blob:"], a[href^="data:"], a[href$=".zip"], a[href$=".pdf"]')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const axe = new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]);
      expect((await axe.analyze()).violations).toEqual([]);
    };
    const click = (selector:string) => page.locator(selector).click();
    const status = page.locator("#follow-result");
    await page.goto("./");
    await expect(page.locator("#desk-tech")).toBeHidden();
    await expect(page.locator("#package-details")).not.toHaveAttribute("open", "");
    await expect(page.locator(".desk-source")).toBeHidden();
    await click("#open-technical");
    await expect(page.locator("#draft-result")).toContainText("Draft entry 4 · Latest entry 6");
    await click("#close-technical");
    await expect(page.locator("#desk-tech")).toBeHidden();
    await expect(page.locator("#open-technical")).toBeFocused();
    for (const call of ["night","review"]) {
      await click(`[data-call="${call}"]`);
      await click(".desk-next");
    }
    await click("[data-call=log]");
    await expect(status).toContainText("Review blocked");
    await click("#reply-old");
    await click("#review-fresh");
    await expect(status).toContainText("Review blocked · B-03 open");
    await click("#reply-current");
    await expect(status).toContainText("new review needed");
    await click("#review-prior");
    await expect(status).toContainText("Earlier review out of date");
    await click("#review-fresh");
    await page.reload();
    await expect(status).toContainText("Fresh review recorded · entry 11");
    await click(".desk-dispute-panel summary");
    await expect(page.locator(".follow-history")).toContainText("Sam Dale · B-03");
    await expect(page.locator(".follow-history")).toContainText("Val Ortiz · B-03");
    await expect(page.locator(".follow-history")).toContainText("Alex Morgan");
    await check();
    await click("#open-technical");
    const result = page.locator("#draft-result");
    await expect(result).toContainText("Draft entry 8 · Latest entry 11");
    await expect(result.locator("code")).toHaveText("matchesShiftVersion(8, 11) → false");
    const source = page.locator("#desk-tech .desk-source");
    const repo = "https://github.com/SafetyMP/Autonomous-EHS-Management";
    const paths = [
      "demo/shift-desk.js", "demo/revision-review.mjs",
      "src/server/trpc/routers/capa.ts", "src/server/trpc/routers/shiftReview.ts",
      "tests/demo-pages/desk.spec.ts", "tests/integration/trpc/capa-verification.test.ts",
      "tests/integration/trpc/capa-postgres.test.ts",
    ];
    for (const href of [repo, ...paths.map(path => repo + "/blob/main/" + path)]) {
      const link = source.locator(`a[href="${href}"]`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    await expect(source).toContainText("CONFLICT");
    await page.locator("#draft-source").selectOption("latest");
    await expect(result).toContainText("Versions match");
    await expect(result.locator("code")).toHaveText("matchesShiftVersion(11, 11) → true");
    await check();
    await page.locator("#draft-source").selectOption("unavailable");
    await expect(result).toContainText("Pause");
    await expect(result.locator("code")).toHaveCount(0);
    await click("#close-technical");
    await click(".desk-next");
    await expect(status).toContainText("Fresh review recorded");
    await click(".desk-next");
    await expect(page.locator(".funding-choice")).toContainText("0 missed · 0 extra");
    const measurement = page.getByRole("heading", {name:"What to measure next"});
    await expect(measurement).toBeHidden();
    await click("#fund-tracker");
    await expect(measurement).toBeVisible();
    await expect(page.locator("#funding-result")).toContainText("named owner");
    await expect(page.locator("#funding-result")).toContainText("Keep the tracker · Lower modeled cost");
    await expect(page.locator("#funding-result")).toContainText("Maya got Sam’s question back to Alex");
    await expect(page.locator("#funding-result")).toContainText("$1,400 more");
    await click('[data-volume="1200"]');
    await expect(page.locator('[data-volume="1200"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-volume="600"]')).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#funding-result")).not.toContainText("$1,400 more");
    await expect(measurement).toBeHidden();
    await click("#fund-pilot");
    await expect(measurement).toBeVisible();
    await expect(page.locator("#funding-result")).toContainText("same cases");
    await expect(page.locator("#funding-result")).toContainText("Pilot EHS · Lower modeled cost");
    await expect(page.locator("#funding-result")).toContainText("$1,600 less");
    await expect(page.locator(".funding-choice")).toContainText("Alex reviewed the corrected file");
    await check();
    await click(".desk-next");
    await click("#reply-pending");
    await expect(status).toContainText("Review blocked");
    await click("#review-hold");
    await expect(status).toContainText("Next shift takes over");
    await click(".desk-next");
    await expect(page.locator(".funding-choice")).toContainText("Val still owes");
    await click("#fund-tracker");
    await expect(page.locator("#funding-result")).toContainText("Keep the tracker · Higher modeled cost");
    await expect(page.locator("#funding-result")).toContainText("Sam’s question is open");
    await expect(page.locator("#case-totals")).toContainText("$1,600 less");
    expect(files).toEqual([]);
  });
}

test("bookmarked technical guides preserve the trial when inspecting GitHub", async ({page}) => {
  const repo = "https://github.com/SafetyMP/Autonomous-EHS-Management";
  for (const selector of ["packet", "round", "revision", "refresh"]) {
    await page.goto("./#/technical?section=" + selector);
    const trace = page.locator(".case-guide");
    await expect(trace.locator(`a[href="${repo}"]`)).toBeVisible();
    await expect(trace.locator('a[href*="/blob/main/tests/integration/"]')).toBeVisible();
    const links = trace.locator('a[href^="https://github.com/"]');
    expect(await links.evaluateAll((anchors, root) => anchors.every(anchor =>
      (anchor.getAttribute("href") === root || anchor.getAttribute("href")?.startsWith(root + "/blob/main/")) &&
      anchor.getAttribute("target") === "_blank" && anchor.getAttribute("rel") === "noopener noreferrer"
    ), repo)).toBe(true);
  }
});

for (const width of [320, 1280]) {
  test(`inspect dashboard modules and backend services at ${width}px`, async ({page}) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("./");
    await expect(page.locator("#open-map")).toBeHidden();
    await page.locator("#open-technical").click();
    await page.locator("#draft-source").selectOption("latest");
    await page.locator("#open-map").press("Enter");
    const select = (name: string, choice: string) => page.locator("#scope-" + name).selectOption(choice);
    await expect(page.locator(".desk-replay")).toContainText("33 of 33 destinations");
    await select("mode", "field");
    await select("area", "Administration");
    await expect(page.locator(".desk-replay")).toContainText("25 of 33 destinations · Hidden");
    await select("feature", "privacy-requests");
    await expect(page.locator("#scope-info")).toContainText("Plumbing · Limited implementation");
    await select("area", "Access & intake services");
    await select("feature", "evidence");
    await expect(page.locator("#scope-info")).toContainText("HTTP 501");
    await expect(page.locator("#scope-mode")).toBeHidden();
    await select("area", "Storage, jobs & delivery");
    await select("feature", "worker");
    await expect(page.locator("#scope-info")).toContainText("pg-boss");
    await select("area", "Reports & evidence");
    await select("feature", "analytics/incidence-rates");
    await expect(page.locator("#sample-rate")).toContainText("= 2");
    await page.locator("#sample-hours").selectOption("0");
    await expect(page.locator("#sample-rate")).toContainText("unavailable");
    await page.locator("#sample-hours").selectOption("400000");
    await expect(page.locator("#sample-rate")).toContainText("= 1");
    for (const link of await page.locator("#scope-info a").all()) {
      await expect(link).toHaveAttribute("href", /^https:\/\/github\.com\/SafetyMP\/Autonomous-EHS-Management\/blob\/main\//);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze()).violations).toEqual([]);
    await page.locator("#back-draft").click();
    await expect(page.locator("#open-map")).toBeFocused();
    await expect(page.locator("#draft-source")).toHaveValue("latest");
    await expect(page.locator("#draft-result")).toContainText("Versions match");
    await page.locator("#open-map").click();
    await page.locator("#close-map").click();
    await expect(page.locator("#open-technical")).toBeFocused();
    await page.locator("#open-technical").click();
    await expect(page.locator("#draft-result")).toBeVisible();
  });
}
