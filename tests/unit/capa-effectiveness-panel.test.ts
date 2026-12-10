import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { EffectivenessPanel } from "@/components/dashboard/effectiveness-panel";

it("prepares a read-only handoff without providing a workflow action", () => {
  const markup = renderToStaticMarkup(createElement(EffectivenessPanel, { owner: "Shift supervisor" }));
  expect(markup).toContain("Draft a field-check handoff");
  expect(markup).toContain("Shift supervisor");
  expect(markup).toContain("This handoff does not verify the action");
  expect(markup).toMatch(/<textarea[^>]+readOnly/);
  expect(markup).not.toMatch(/<form|type="submit"/);
});
