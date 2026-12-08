import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { ScaleStep } from "./ScaleStep";

const props = { reveal: Infinity, motion: false, verified: 309, affected: 312 };

describe("ScaleStep", () => {
  it("bridges from the demo's own fix to the operator's money", () => {
    renderIn("en", <ScaleStep sizeIndex={2} {...props} />);
    expect(
      screen.getByText("In our demo: 309 of 312 fixed before anyone called."),
    ).toBeInTheDocument();
    expect(screen.getByText("SAR 15.6M")).toBeInTheDocument();
    expect(screen.getByText("3.8×")).toBeInTheDocument();
    expect(screen.getByText("2.4M")).toBeInTheDocument();
    expect(screen.getByText("157k")).toBeInTheDocument();
    expect(screen.getByText("81.5 FTE")).toBeInTheDocument();
    expect(screen.getByText("SAR 0.50")).toBeInTheDocument();
    expect(
      screen.getByText("Less than one agent minute (SAR 0.82)"),
    ).toBeInTheDocument();
    expect(screen.queryByText("SAR 4.1M")).not.toBeInTheDocument();
    expect(screen.getByText("972k")).toBeInTheDocument();
    expect(
      screen.getByText("Payback incl. setup & ramp: month 15"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Steady-state return on our fee"),
    ).toBeInTheDocument();
  });

  it("marks the chosen size and lets the presenter pick another", () => {
    const onPick = vi.fn();
    renderIn("en", <ScaleStep sizeIndex={0} {...props} onPick={onPick} />);
    expect(
      screen.getByRole("button", { name: /Digital brand/ }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText(/after year 5; the fit starts at 2M/),
    ).toBeInTheDocument();
    expect(screen.getByText("1.9×")).toBeInTheDocument();
    expect(screen.getByText("SAR 0.65")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /National operator/ }));
    expect(onPick).toHaveBeenCalledWith(2);
  });

  it("counts up from zero when a size is picked", () => {
    renderIn("en", <ScaleStep sizeIndex={2} {...props} reveal={0} motion />);
    expect(screen.getAllByText("SAR 0")).toHaveLength(1);
    expect(screen.getByText("SAR 0.00")).toBeInTheDocument();
    expect(screen.getByText("0.0×")).toBeInTheDocument();
  });

  it("shows where the numbers come from, in Arabic too", () => {
    const { container } = renderIn(
      "ar",
      <ScaleStep sizeIndex={2} {...props} />,
    );
    expect(screen.getByText("15.6 مليون ر.س")).toBeInTheDocument();
    expect(container.querySelector("[data-source]")).toHaveTextContent(
      "النموذج المالي v2.2",
    );
    // One line, no citation tags, no operator named on the projector.
    expect(container.querySelector("[data-source]")).not.toHaveTextContent(
      /\[|زين/,
    );
    expect(container.querySelector("[data-stack]")).toHaveTextContent(
      "يعمل في سحابتكم",
    );
  });
});
