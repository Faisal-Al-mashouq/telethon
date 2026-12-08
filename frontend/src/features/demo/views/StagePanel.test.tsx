import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Eyebrow, Figure, LiveRegion, SideRegion } from "./StagePanel";

describe("StagePanel", () => {
  it("marks the live and side regions so the stage can lay them out", () => {
    const { container } = render(
      <>
        <LiveRegion>live</LiveRegion>
        <SideRegion className="justify-start">side</SideRegion>
      </>,
    );
    expect(container.querySelector('[data-region="live"]')).toHaveTextContent(
      "live",
    );
    const side = container.querySelector('[data-region="side"]');
    expect(side).toHaveTextContent("side");
    // Logical border and padding, so Arabic mirrors it.
    expect(side).toHaveClass("border-s", "ps-12", "justify-start");
  });

  it("keeps labels at the stage's 22 px floor and figures large", () => {
    render(
      <>
        <Eyebrow>Live events</Eyebrow>
        <Figure value="12,000" label="pilot lines watched" tone="accent" />
        <Figure value="14.2" label="events per second" size="md" />
      </>,
    );
    expect(screen.getByText("Live events")).toHaveClass("text-[22px]");
    expect(screen.getByText("12,000")).toHaveClass(
      "text-[120px]",
      "text-accent-fg",
      "tabular",
      "leading-none",
    );
    expect(screen.getByText("14.2")).toHaveClass("text-[72px]", "leading-none");
    expect(screen.getByText("pilot lines watched")).toHaveClass("text-[28px]");
  });
});
