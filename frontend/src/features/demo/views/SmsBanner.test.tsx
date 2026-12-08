import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SmsBanner } from "./SmsBanner";

describe("SmsBanner", () => {
  it("shows the sender, when, and the message in its own language", () => {
    render(
      <SmsBanner
        sender="NovaMobile"
        when="now"
        body="عميلنا العزيز، تم تثبيت الشريحة."
        locale="ar"
        shown
      />,
    );
    expect(screen.getByText("NovaMobile")).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("now")).toBeInTheDocument();
    const body = screen.getByText("عميلنا العزيز، تم تثبيت الشريحة.");
    expect(body).toHaveAttribute("lang", "ar");
    expect(body).toHaveAttribute("dir", "rtl");
  });

  it("waits off screen until it is shown", () => {
    const { container, rerender } = render(
      <SmsBanner
        sender="NovaMobile"
        when="now"
        body="Hi"
        locale="en"
        shown={false}
      />,
    );
    const banner = container.querySelector("[data-sms]");
    expect(banner).toHaveClass("opacity-0");
    rerender(
      <SmsBanner sender="NovaMobile" when="now" body="Hi" locale="en" shown />,
    );
    expect(banner).toHaveClass("opacity-100");
  });
});
