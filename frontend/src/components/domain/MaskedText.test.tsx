import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { MaskedText } from "./MaskedText";

describe("MaskedText", () => {
  it("shows the masked value until someone reveals it, and logs the reveal", async () => {
    const onReveal = vi.fn();
    const { rerender } = renderIn(
      "en",
      <MaskedText masked="H••• Y." value="Hana Yousef" onReveal={onReveal} />,
    );
    expect(screen.getByText("H••• Y.")).toBeInTheDocument();
    expect(screen.queryByText("Hana Yousef")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Reveal customer details (logged)" }),
    );
    expect(onReveal).toHaveBeenCalled();

    rerender(
      <MaskedText
        masked="H••• Y."
        value="Hana Yousef"
        revealedBy="layla"
        onReveal={onReveal}
      />,
    );
    expect(screen.getByText("Hana Yousef")).toBeInTheDocument();
  });

  it("takes a label that says what the reveal shows", () => {
    renderIn(
      "en",
      <MaskedText
        masked="H•••"
        value="Hana"
        onReveal={() => {}}
        revealLabel="Reveal name (logged)"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Reveal name (logged)" }),
    ).toBeInTheDocument();
  });
});
