import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { SampleTag } from "./SampleTag";

describe("SampleTag", () => {
  it("marks a figure as seeded history, and says so on hover", () => {
    renderIn("en", <SampleTag />);
    const tag = screen.getByText("Sample");
    expect(tag).toHaveAttribute(
      "title",
      "Seeded 30-day history, not this demo's live state",
    );
  });

  it("can name its window", () => {
    renderIn("en", <SampleTag window />);
    expect(screen.getByText("Sample · 30 days")).toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <SampleTag />);
    expect(screen.getByText("عيّنة")).toBeInTheDocument();
  });
});
