import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DEMO_OTP } from "@/data/fixtures";
import { renderIn } from "@/test/render";
import { CodeStep } from "./CodeStep";

// input-otp looks for password-manager badges with elementFromPoint, which jsdom lacks.
beforeAll(() => {
  document.elementFromPoint = () => null;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CodeStep", () => {
  it("shows the demo code as a hint", () => {
    renderIn("en", <CodeStep onVerified={vi.fn()} />);
    expect(
      screen.getByText(`Demo only. Your code is ${DEMO_OTP}`),
    ).toBeInTheDocument();
  });

  it("takes focus when it appears", () => {
    renderIn("en", <CodeStep onVerified={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "6-digit code" })).toHaveFocus();
  });

  it("accepts the code from the SMS", async () => {
    const onVerified = vi.fn();
    renderIn("en", <CodeStep onVerified={onVerified} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "6-digit code" }),
      DEMO_OTP,
    );
    expect(onVerified).toHaveBeenCalledTimes(1);
  });

  it("says when the code doesn't match, and lets the customer try again", async () => {
    const onVerified = vi.fn();
    renderIn("en", <CodeStep onVerified={onVerified} />);
    const input = screen.getByRole("textbox", { name: "6-digit code" });
    await userEvent.type(input, "111111");
    expect(onVerified).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "That code doesn't match",
    );
    expect(input).toHaveValue("");
  });

  it("stays left-to-right in Arabic", () => {
    renderIn("ar", <CodeStep onVerified={vi.fn()} />);
    expect(
      screen
        .getByRole("textbox", { name: "الرمز المكون من 6 أرقام" })
        .closest("[dir]"),
    ).toHaveAttribute("dir", "ltr");
  });

  it("offers a new code once the resend timer runs out", () => {
    vi.useFakeTimers();
    renderIn("en", <CodeStep onVerified={vi.fn()} />);
    expect(screen.getByText("Resend code in 00:30")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
    expect(screen.getByText("We sent a new code.")).toBeInTheDocument();
    expect(screen.getByText("Resend code in 00:30")).toBeInTheDocument();
  });
});
