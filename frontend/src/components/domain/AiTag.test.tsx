import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { AiTag } from "./AiTag";

describe("AiTag", () => {
  it("labels AI output and shows its confidence", () => {
    renderIn("en", <AiTag confidence={0.92} />);
    expect(screen.getByText("AI")).toBeInTheDocument();
    expect(screen.getByText("92%")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Written by AI, 92% confidence"),
    ).toBeInTheDocument();
  });

  it("flags low confidence", () => {
    renderIn("en", <AiTag confidence={0.31} />);
    expect(screen.getByLabelText(/31% confidence/)).toHaveAttribute(
      "data-level",
      "low",
    );
  });
});
