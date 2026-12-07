import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { Switch } from "./Switch";

describe("Switch", () => {
  it("reports its state and flips it on click", async () => {
    const onChange = vi.fn();
    renderIn("en", <Switch checked label="Shortcuts" onChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Shortcuts" });
    expect(sw).toHaveAttribute("aria-checked", "true");
    await userEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("moves the knob to the other side in Arabic", () => {
    renderIn("ar", <Switch checked={false} label="x" onChange={() => {}} />);
    const knob = screen.getByRole("switch").firstElementChild!;
    expect(knob.className).toContain("rtl:-translate-x-0.5");
  });
});
