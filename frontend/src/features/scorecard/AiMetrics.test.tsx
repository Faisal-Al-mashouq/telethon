import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { AiMetrics } from "./AiMetrics";

describe("AiMetrics", () => {
  it("shows L0 containment and L1 accuracy with their sample size and meaning", () => {
    renderIn(
      "en",
      <AiMetrics
        l0Containment={0.68}
        l0Conversations={4830}
        l1Accuracy={0.871}
        l1Verdicts={1540}
      />,
    );
    const l0 = screen.getByRole("region", { name: /L0 containment/ });
    expect(l0).toHaveTextContent("68%");
    expect(l0).toHaveTextContent("of 4,830 conversations");
    expect(l0).toHaveTextContent("without handing them to a person");
    const l1 = screen.getByRole("region", { name: /L1 accuracy/ });
    expect(l1).toHaveTextContent("87%");
    expect(l1).toHaveTextContent("of 1,540 verdicts");
    expect(screen.getAllByRole("meter")[1]).toHaveAttribute(
      "aria-valuenow",
      "87",
    );
  });

  it("tags both numbers as AI metrics", () => {
    renderIn(
      "en",
      <AiMetrics
        l0Containment={0.68}
        l0Conversations={4830}
        l1Accuracy={0.87}
        l1Verdicts={1540}
      />,
    );
    expect(screen.getAllByText("AI")).toHaveLength(2);
  });

  it("refuses to show a percentage built on too few samples", () => {
    renderIn(
      "en",
      <AiMetrics
        l0Containment={0.68}
        l0Conversations={4830}
        l1Accuracy={1}
        l1Verdicts={3}
      />,
    );
    const l1 = screen.getByRole("region", { name: /L1 accuracy/ });
    expect(l1).toHaveTextContent("Not enough data");
    expect(l1).not.toHaveTextContent("100%");
    expect(screen.getAllByRole("meter")).toHaveLength(1);
  });

  it("speaks Arabic with Western digits", () => {
    renderIn(
      "ar",
      <AiMetrics
        l0Containment={0.68}
        l0Conversations={4830}
        l1Accuracy={0.87}
        l1Verdicts={1540}
      />,
    );
    expect(screen.getByRole("region", { name: /احتواء L0/ })).toHaveTextContent(
      "من أصل 4,830 محادثةً",
    );
  });
});
