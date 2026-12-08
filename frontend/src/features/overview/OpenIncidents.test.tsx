import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { OpenIncidents } from "./OpenIncidents";
import { openIncidents } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);

describe("OpenIncidents", () => {
  it("lists each open incident with its customers and stage", () => {
    const rows = openIncidents(createInitialData(NOW), NOW);
    renderIn("en", <OpenIncidents rows={rows} />);
    const link = screen.getByRole("link", { name: /Activation stuck/ });
    expect(link).toHaveAttribute("href", "/en/incidents/INC-0409");
    expect(link).toHaveTextContent("3 customers");
    expect(link).toHaveTextContent("Needs review");
  });

  it("links to every incident", () => {
    renderIn("en", <OpenIncidents rows={[]} />);
    expect(screen.getByRole("link", { name: "All incidents" })).toHaveAttribute(
      "href",
      "/en/incidents",
    );
  });

  it("says so when no incident is open", () => {
    renderIn("en", <OpenIncidents rows={[]} />);
    expect(screen.getByText(/No open incidents/)).toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    const rows = openIncidents(createInitialData(NOW), NOW);
    renderIn("ar", <OpenIncidents rows={rows} />);
    expect(
      screen.getByRole("heading", { name: "حوادث مفتوحة" }),
    ).toBeInTheDocument();
    const links = within(screen.getByRole("list")).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/ar/incidents/INC-0409");
  });
  it("sits on an opaque card, so small text never lies on the page gradient", () => {
    renderIn("en", <OpenIncidents rows={[]} />);
    expect(screen.getByRole("region", { name: "Open incidents" })).toHaveClass(
      "bg-surface",
      "shadow-e1",
    );
  });
});
