import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EvidenceUri } from "@/components/dashboard/evidence-uri";

function render(uri: string, labels: { identifier?: string | null; linkLabel?: string } = {}) {
  return renderToStaticMarkup(createElement(EvidenceUri, { uri, className: "link", ...labels }));
}

describe("dashboard evidence references", () => {
  it("shows the same normalized URL as the incident link destination", () => {
    const html = render("HTTPS://EXAMPLE.ORG:443/doc one");
    expect(html).toContain('href="https://example.org/doc%20one"');
    expect(html).toContain(">https://example.org/doc%20one</a>");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("preserves registry and contractor link labels", () => {
    expect(render("https://example.org", { linkLabel: "Open" })).toContain(">Open</a>");
    expect(render("https://example.org", { identifier: "COI-1" })).toContain(">COI-1</a>");
  });

  it.each(["httpother://example.org", "https:/example.org", "https://exam\tple.org"])(
    "does not link a reference based on its prefix (%s)",
    (uri) => expect(render(uri)).not.toContain("<a "),
  );

  it("does not display rejected web credentials or a misleading Open action", () => {
    const uri = "https://reader:sample@example.org";
    expect(render(uri, { linkLabel: "Open" })).toBe("<code>Link unavailable</code>");
    expect(render("ht\ttps://reader:sample@example.org")).toBe("<code>Link unavailable</code>");
    expect(render(uri, { identifier: "COI-1" })).toBe("<span>COI-1</span>");
  });

  it("preserves non-web storage references as escaped text", () => {
    expect(render("s3://records/<doc>", { linkLabel: "Open" })).toBe(
      "<code>s3://records/&lt;doc&gt;</code>",
    );
  });
});
