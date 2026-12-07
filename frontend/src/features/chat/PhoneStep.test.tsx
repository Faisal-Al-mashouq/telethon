import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { PhoneStep } from "./PhoneStep";

describe("PhoneStep", () => {
  it("keeps the number left-to-right with the +966 prefix, even in Arabic", () => {
    renderIn("ar", <PhoneStep onSubmit={vi.fn()} />);
    const input = screen.getByRole("textbox", { name: "رقم الجوال" });
    expect(input).toHaveAttribute("type", "tel");
    expect(input).toHaveAttribute("enterkeyhint", "send");
    expect(input.closest("[dir]")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("+966")).toBeInTheDocument();
  });

  it("takes focus when it appears, so the customer can type straight away", () => {
    renderIn("en", <PhoneStep onSubmit={vi.fn()} />);
    expect(
      screen.getByRole("textbox", { name: "Mobile number" }),
    ).toHaveFocus();
  });

  it("rejects a number that isn't a Saudi mobile", async () => {
    const onSubmit = vi.fn();
    renderIn("en", <PhoneStep onSubmit={onSubmit} />);
    const input = screen.getByRole("textbox", { name: "Mobile number" });
    await userEvent.type(input, "12345{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/9 digits starting with 5/);
  });

  it("sends a valid number in a readable form", async () => {
    const onSubmit = vi.fn();
    renderIn("en", <PhoneStep onSubmit={onSubmit} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Mobile number" }),
      "0552147731",
    );
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(onSubmit).toHaveBeenCalledWith("+966 55 214 7731");
  });

  it("fills the demo number on request", async () => {
    renderIn("en", <PhoneStep onSubmit={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Use it" }));
    expect(screen.getByRole("textbox", { name: "Mobile number" })).toHaveValue(
      "55 214 7731",
    );
  });
});
