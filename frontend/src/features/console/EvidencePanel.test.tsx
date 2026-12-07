import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { EvidencePanel } from "./EvidencePanel";

describe("EvidencePanel", () => {
  it("shows trace, logs and metric, each with a link to Logfire", () => {
    renderIn("en", <EvidencePanel evidence={scenarios[5].evidence} />);
    expect(
      screen.getByRole("heading", { name: "Evidence" }),
    ).toBeInTheDocument();
    for (const name of ["Trace", "Logs", "Metric"])
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /Open in Logfire/ });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute(
      "href",
      expect.stringContaining("4f9c2e7a1b0d8e63"),
    );
    expect(links[0]).toHaveAttribute("target", "_blank");
  });

  it("keeps the evidence folded until the reviewer opens it", () => {
    renderIn("en", <EvidencePanel evidence={scenarios[5].evidence} />);
    const fold = screen.getByRole("group");
    expect(fold.tagName).toBe("DETAILS");
    expect(fold).not.toHaveAttribute("open");
  });

  it("keeps the Arabic trace label right-to-left and the id in its own left-to-right run", () => {
    renderIn("ar", <EvidencePanel evidence={scenarios[5].evidence} />);
    const id = screen.getByText("4f9c2e7a1b0d8e63");
    expect(id).toHaveAttribute("dir", "ltr");
    const caption = id.parentElement!;
    expect(caption).not.toHaveAttribute("dir", "ltr");
    expect(caption).toHaveTextContent("التتبع 4f9c2e7a1b0d8e63");
  });
});
