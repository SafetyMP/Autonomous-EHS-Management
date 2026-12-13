import { describe, expect, it } from "vitest";
import { isSafeHttpUrl, safeExternalHttpHref } from "@/lib/safe-http-url";

describe("isSafeHttpUrl", () => {
  it("accepts http and https", () => {
    expect(isSafeHttpUrl("https://example.com/doc")).toBe(true);
    expect(isSafeHttpUrl("http://example.com/doc")).toBe(true);
  });

  it("rejects javascript and other schemes", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,hi")).toBe(false);
    expect(isSafeHttpUrl("demo://local/rag/x")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });
});

describe("safeExternalHttpHref", () => {
  it("returns normalized href or null", () => {
    expect(safeExternalHttpHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeExternalHttpHref("javascript:alert(1)")).toBeNull();
    expect(safeExternalHttpHref(null)).toBeNull();
    expect(safeExternalHttpHref(undefined)).toBeNull();
  });
});

describe("external link policy", () => {
  it.each([
    "https://user@example.org/doc",
    "https://:pass@example.org",
    "https://user%40name:pass@example.org",
    "https://exam\tple.org",
    "https://example.org/one\r\ntwo",
    "https://example.org/one\u0000two",
    "https:example.org",
    "https:/example.org",
    "https:///example.org",
    "https://example.org\\doc",
    "httpother://example.org",
    "//example.org",
    "https://example.org:65536",
  ])("rejects ambiguous or credential-bearing URLs in both paths (%s)", (url) => {
    expect(isSafeHttpUrl(url)).toBe(false);
    expect(safeExternalHttpHref(url)).toBeNull();
  });

  it("preserves path and query data while normalizing the origin", () => {
    const raw = "HTTPS://EXAMPLE.ORG:443/doc one/@account?q=a%40b#part";
    expect(isSafeHttpUrl(raw)).toBe(true);
    expect(safeExternalHttpHref(raw)).toBe("https://example.org/doc%20one/@account?q=a%40b#part");
  });

  it.each([
    "http://[::1]:8080/file",
    "https://例え.テスト/文書",
    "https://example.org:65535/a%2Fb?sig=b%2Bc%3D&next=%40user",
  ])("keeps a typed web reference stable when rendered again (%s)", (raw) => {
    const href = safeExternalHttpHref(raw);
    expect(href).toBe(new URL(raw).href);
    expect(safeExternalHttpHref(href)).toBe(href);
    expect(isSafeHttpUrl(raw)).toBe(true);
  });
});
