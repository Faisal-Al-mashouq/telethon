import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedSentinel } from "../stagedSentinel";
import { GuardrailStep } from "./GuardrailStep";

const awaiting = stagedSentinel({ injectedAt: 0 }, 1000).incident!;
const running = stagedSentinel(
  { injectedAt: 0, approvedAt: 1000 },
  2000,
).incident!;

describe("GuardrailStep", () => {
  it("shows 312 against the 200 cap, with the reasons a person must approve", () => {
    renderIn("en", <GuardrailStep incident={awaiting} pressed={false} />);
    expect(screen.getByRole("img", { name: "312 > 200" })).toBeInTheDocument();
    expect(screen.getByText("Cap 200")).toBeInTheDocument();
    expect(screen.getByText("Over the 200 cap")).toBeInTheDocument();
    expect(
      screen.getByText("Runs on Nova Mobile's systems"),
    ).toBeInTheDocument();
    expect(screen.getByText("Changes a partner's system")).toBeInTheDocument();
  });

  it("labels the cap right above its marker, not at the end of the bar", () => {
    const { container } = renderIn(
      "en",
      <GuardrailStep incident={awaiting} pressed={false} />,
    );
    const label = container.querySelector<HTMLElement>("[data-cap-label]")!;
    const marker = container.querySelector<HTMLElement>("[data-cap]")!;
    expect(label).toHaveTextContent("Cap 200");
    expect(label.style.insetInlineStart).toBe(marker.style.insetInlineStart);
  });

  it("puts Layla's approval up, pressed when the presenter moves on", () => {
    const { container, rerender } = renderIn(
      "en",
      <GuardrailStep incident={awaiting} pressed={false} />,
    );
    expect(screen.getByText("Layla Al-Qahtani")).toBeInTheDocument();
    expect(screen.getByText("Approve and fix 312")).toBeInTheDocument();
    rerender(<GuardrailStep incident={awaiting} pressed />);
    expect(container.querySelector("[data-approve]")).toHaveAttribute(
      "data-pressed",
      "true",
    );
    rerender(<GuardrailStep incident={running} pressed={false} />);
    expect(screen.getByText("Approved")).toBeInTheDocument();
  });

  it("lists the guardrails in Arabic too", () => {
    renderIn("ar", <GuardrailStep incident={awaiting} pressed={false} />);
    expect(screen.getByText("الضوابط")).toBeInTheDocument();
    expect(screen.getByText("فوق حد 200")).toBeInTheDocument();
    expect(screen.getByText("ليلى القحطاني")).toBeInTheDocument();
  });
});
