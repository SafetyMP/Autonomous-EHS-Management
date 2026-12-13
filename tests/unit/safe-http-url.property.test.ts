import fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EvidenceUri } from "@/components/dashboard/evidence-uri";
import { isSafeHttpUrl, safeExternalHttpHref } from "@/lib/safe-http-url";

describe("generated evidence links", () => {
  // fast-check shrinks failing inputs and prints the seed and replay path.
  const runs = { seed: Number(process.env.FC_SEED ?? 20261213), numRuns: 500 };
  const text = fc.string({ unit: "binary", maxLength: 64 });
  const origin = fc
    .tuple(
      fc.constantFrom("HTTP", "https", "hTTps"),
      fc.stringMatching(/^[a-z][a-z0-9]{0,20}$/),
      fc.integer({ min: 1, max: 65535 }),
    )
    .map(([scheme, host, port]) => `${scheme}://${host}.example.org:${port}`);

  it("preserves the origin and query value across repeated normalization", () => {
    fc.assert(
      fc.property(origin, text, text, (base, segment, value) => {
        const raw = `${base}/doc-${encodeURIComponent(segment)}?q=${encodeURIComponent(value)}`;
        const href = safeExternalHttpHref(raw);
        expect(isSafeHttpUrl(raw)).toBe(true);
        expect(href).toBe(new URL(raw).href);
        const parsed = new URL(href ?? "");
        expect(parsed.origin).toBe(new URL(base).origin);
        expect(parsed.searchParams.get("q")).toBe(value);
        expect(safeExternalHttpHref(href)).toBe(href);
      }),
      runs,
    );
  });

  it("rejects a forbidden character anywhere in a generated web link", () => {
    const forbidden = fc.oneof(
      fc.integer({ min: 0, max: 31 }),
      fc.integer({ min: 127, max: 159 }),
      fc.constant(92), // backslash
    );
    fc.assert(
      fc.property(fc.webUrl(), forbidden, fc.nat(), (url, code, position) => {
        const at = position % (url.length + 1);
        const raw = url.slice(0, at) + String.fromCharCode(code) + url.slice(at);
        expect(isSafeHttpUrl(raw)).toBe(false);
        expect(safeExternalHttpHref(raw)).toBeNull();
      }),
      runs,
    );
  });

  it("hides credential-bearing dashboard links regardless of the encoded username", () => {
    fc.assert(
      fc.property(origin, text, (base, username) => {
        const uri = base.replace("://", () => `://${encodeURIComponent(username)}:synthetic@`);
        expect(isSafeHttpUrl(uri)).toBe(false);
        expect(safeExternalHttpHref(uri)).toBeNull();
        const html = renderToStaticMarkup(createElement(EvidenceUri, { uri, className: "doc" }));
        expect(html).toBe("<code>Link unavailable</code>");
      }),
      runs,
    );
  });
});

describe("evidence URL properties", () => {
  it("rejects raw control characters and backslashes at every insertion point", () => {
    const base = "https://example.org/a?q=1#b";
    const forbidden = [
      ...Array.from({ length: 32 }, (_, i) => String.fromCharCode(i)),
      ...Array.from({ length: 33 }, (_, i) => String.fromCharCode(127 + i)),
      "\\",
    ];
    for (const character of forbidden) {
      for (let i = 0; i <= base.length; i++) {
        const raw = base.slice(0, i) + character + base.slice(i);
        expect(safeExternalHttpHref(raw), JSON.stringify(raw)).toBeNull();
        expect(isSafeHttpUrl(raw), JSON.stringify(raw)).toBe(false);
      }
    }
  });

  it("keeps the origin and encoded data stable after normalizing a valid link", () => {
    for (const scheme of ["HTTP", "hTtPs"]) {
      for (const host of ["EXAMPLE.ORG", "[::1]", "例え.テスト"]) {
        for (const port of ["", ":80", ":443", ":65535"]) {
          const origin = new URL(`${scheme}://${host}${port}`).origin;
          for (const value of ["x y", "/", "@", "文", "a+b", "#", "%2F", "&", "="]) {
            const encoded = encodeURIComponent(value);
            const suffix = `/docs/${encoded}?q=${encoded}#${encoded}`;
            const raw = `${scheme}://${host}${port}${suffix}`;
            const href = safeExternalHttpHref(raw);
            expect(href, raw).toBe(origin + suffix);
            expect(isSafeHttpUrl(raw), raw).toBe(true);
            expect(safeExternalHttpHref(href), raw).toBe(href);
          }
        }
      }
    }
  });

  it("never links or echoes credentials in rejected dashboard references", () => {
    for (const scheme of ["http", "HTTPS"]) {
      for (const user of ["", "sample", "a%40b", "文"]) {
        for (const host of ["example.org", "[::1]:8080", "例え.テスト"]) {
          const uri = `${scheme}://${user}:synthetic@${host}/doc`;
          expect(isSafeHttpUrl(uri)).toBe(false);
          const rendered = renderToStaticMarkup(
            createElement(EvidenceUri, { uri, className: "document", linkLabel: "View" }),
          );
          expect(rendered).toBe("<code>Link unavailable</code>");
        }
      }
    }
  });
});
