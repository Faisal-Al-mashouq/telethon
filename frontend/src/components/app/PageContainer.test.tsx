import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageContainer, PageHeader, pageContainerClass } from "./PageContainer";

describe("PageContainer", () => {
  it("centres the page in the shared column", () => {
    render(
      <PageContainer>
        <p>Body</p>
      </PageContainer>,
    );
    const container = screen.getByText("Body").parentElement;
    expect(container).toHaveAttribute("data-page-container");
    for (const cls of pageContainerClass.split(" ")) {
      expect(container).toHaveClass(cls);
    }
    expect(container).toHaveClass("max-w-[80rem]", "px-6", "py-6");
  });

  it("passes through extra props such as a loading role", () => {
    render(
      <PageContainer role="status" aria-label="Loading">
        <p>Body</p>
      </PageContainer>,
    );
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute(
      "data-page-container",
    );
  });
});

describe("PageHeader", () => {
  it("shows the title as the page heading with its subtitle", () => {
    render(<PageHeader title="Scorecard" subtitle="How each one performs" />);
    const h1 = screen.getByRole("heading", { level: 1, name: "Scorecard" });
    expect(h1).toHaveClass("text-xl", "font-semibold");
    expect(screen.getByText("How each one performs")).toHaveClass(
      "text-sm",
      "text-fg-muted",
    );
  });

  it("puts an aside at the end of the header row", () => {
    render(<PageHeader title="Incidents" aside={<span>3 incidents</span>} />);
    expect(screen.getByText("3 incidents")).toBeInTheDocument();
  });
});
