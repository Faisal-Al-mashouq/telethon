import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { StageCaptionBar, StageTopBar } from "./StageNav";

const lanes = {
  sentinel: { mode: "live" as const },
  relay: { mode: "staged" as const, reason: "escalate: timeout" },
};

describe("StageTopBar", () => {
  it("shows where the story is: context, nine dots and n/9", () => {
    const { container } = renderIn(
      "en",
      <StageTopBar
        step={3}
        lanes={lanes}
        ready
        armed={null}
        resetting={false}
      />,
    );
    expect(
      screen.getByText("Nova Mobile incident · found by Sentinel"),
    ).toBeInTheDocument();
    const dots = container.querySelectorAll("[data-progress] li");
    expect(dots).toHaveLength(9);
    expect(dots[3]).toHaveAttribute("aria-current", "step");
    expect(screen.getByLabelText("Step 4 of 9")).toHaveTextContent("4/9");
  });

  it("doesn't give the incident away on the all-clear frame", () => {
    renderIn(
      "en",
      <StageTopBar
        step={0}
        lanes={lanes}
        ready
        armed={null}
        resetting={false}
      />,
    );
    expect(screen.getByText("Live service monitoring")).toBeInTheDocument();
    expect(screen.queryByText(/incident/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Step 1 of 9")).toHaveTextContent("1/9");
  });

  it("keeps the lanes and the Ready tick for the presenter only", () => {
    const { container } = renderIn(
      "en",
      <StageTopBar
        step={0}
        lanes={lanes}
        ready={false}
        armed={null}
        resetting={false}
      />,
    );
    const presenter = container.querySelector("[data-presenter-only]")!;
    expect(presenter).toHaveClass("hidden", "in-data-[presenter=open]:flex");
    expect(presenter.querySelector("[data-lane=relay]")).toHaveAttribute(
      "data-mode",
      "staged",
    );
    expect(presenter).toHaveTextContent("Preparing");
    expect(presenter.querySelector("[data-autoplay-note]")).toBeNull();
  });

  it("tells the presenter, only, that auto-play is running", () => {
    const { container } = renderIn(
      "ar",
      <StageTopBar
        step={2}
        lanes={lanes}
        ready
        armed={null}
        resetting={false}
        autoPlay
      />,
    );
    const presenter = container.querySelector("[data-presenter-only]")!;
    expect(presenter.querySelector("[data-autoplay-note]")).toHaveTextContent(
      "تشغيل تلقائي · أي مفتاح يوقفه",
    );
  });

  it("asks for the second R, then says it is resetting", () => {
    const { rerender } = renderIn(
      "ar",
      <StageTopBar step={0} lanes={lanes} ready armed="r" resetting={false} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "اضغط R مرة أخرى لإعادة الضبط",
    );
    rerender(
      <StageTopBar step={0} lanes={lanes} ready armed={null} resetting />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("إعادة ضبط العرض");
  });
});

describe("StageCaptionBar", () => {
  it("shows the caption, the number, the honesty line and Back/Next", () => {
    const onBack = vi.fn();
    const onNext = vi.fn();
    renderIn(
      "en",
      <StageCaptionBar
        caption="A caption"
        number="312 > 200"
        canBack={false}
        canNext
        onBack={onBack}
        onNext={onNext}
      />,
    );
    // Captions are short enough to show whole: never cut off with an ellipsis.
    expect(screen.getByText("A caption")).not.toHaveClass("truncate");
    expect(screen.getByText("312 > 200")).toBeInTheDocument();
    expect(screen.getByText("Synthetic data · real code")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onNext).toHaveBeenCalledOnce();
  });
});
