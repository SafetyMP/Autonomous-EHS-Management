import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const root = path.resolve(__dirname, "../../..");

// Check local file destinations, including references across moved folders.
// The site and external link targets have separate deployment checks.
test("documentation links resolve in the repository", () => {
  const files = [
    ...readdirSync(root).filter(name => name.endsWith(".md")),
    ...["docs", ".github", "formal"].flatMap(dir =>
      readdirSync(path.join(root, dir), {recursive: true, encoding: "utf8"}).map(String)
        .filter(name => name.endsWith(".md"))
        .map(name => path.join(dir, name))),
    "demo/llms.txt", "llms.txt",
  ];
  const missing: string[] = [];
  for (const file of files) {
    const doc = readFileSync(path.join(root, file), "utf8");
    for (const link of doc.matchAll(/\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g)) {
      const href = link[1]!.split("#")[0];
      if (!href) continue;
      const repo = "https://github.com/SafetyMP/Autonomous-EHS-Management/blob/main/";
      if (!href.startsWith(repo) && /^[\w+.-]+:/.test(href)) continue;
      const target = href.startsWith(repo) ? href.slice(repo.length) : path.join(path.dirname(file), href);
      if (!existsSync(path.join(root, decodeURIComponent(target)))) missing.push(file + " → " + href);
    }
  }
  expect(missing).toEqual([]);
});
