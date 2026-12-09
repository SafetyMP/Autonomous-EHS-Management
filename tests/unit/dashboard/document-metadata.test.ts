import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import DocumentDetailPage from "@/app/dashboard/documents/[documentId]/page";

const { doc, update } = vi.hoisted(() => ({
  doc: { id: "review", title: "Procedure", revision: "1", status: "draft", updatedAt: new Date(0) },
  update: { error: null as { message: string } | null },
}));

vi.mock("next/navigation", () => ({ useParams: () => ({ documentId: doc.id }) }));
vi.mock("@/components/org-context", () => ({ useOrg: () => ({ organizationId: "org" }) }));
vi.mock("@/components/org-switcher", () => ({ OrgSwitcher: () => null }));
vi.mock("@/trpc/react", () => ({
  trpc: {
    useUtils: () => ({}),
    document: {
      get: { useQuery: () => ({ data: doc }) },
      updateMetadata: { useMutation: () => update },
      setStatus: { useMutation: () => ({}) },
    },
  },
}));

it.each([
  ["draft", true], ["approved", true], ["obsolete", false], ["obsolete_retained", false],
] as const)("shows the metadata form for %s only when editable", (status, editable) => {
  doc.status = status;
  const html = renderToStaticMarkup(createElement(DocumentDetailPage));
  expect(html.includes("Save metadata")).toBe(editable);
});

it("shows the server response if a document was retired during an edit", () => {
  doc.status = "draft";
  update.error = { message: "Cannot edit an obsolete document." };
  try {
    const html = renderToStaticMarkup(createElement(DocumentDetailPage));
    expect(html).toContain('<p role="alert">Cannot edit an obsolete document.</p>');
  } finally {
    update.error = null;
  }
});
