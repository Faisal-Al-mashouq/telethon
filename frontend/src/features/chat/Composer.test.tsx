import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { Composer } from "./Composer";

const suggestions = [
  {
    id: "esim",
    label: "My eSIM won't activate",
    text: "My eSIM won't activate. The QR code scans.",
  },
];

describe("Composer", () => {
  it("sends the trimmed message on Enter and clears the box", async () => {
    const onSend = vi.fn();
    renderIn(
      "en",
      <Composer onSend={onSend} placeholder="Describe the problem…" />,
    );
    const box = screen.getByRole("textbox", { name: "Message" });
    expect(box).toHaveAttribute("enterkeyhint", "send");
    await userEvent.type(box, "  My eSIM is broken  {Enter}");
    expect(onSend).toHaveBeenCalledWith("My eSIM is broken");
    expect(box).toHaveValue("");
  });

  it("stops at the server's 2000-character limit", () => {
    renderIn("en", <Composer onSend={vi.fn()} placeholder="Describe…" />);
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute(
      "maxlength",
      "2000",
    );
  });

  it("won't send an empty message", async () => {
    const onSend = vi.fn();
    renderIn(
      "en",
      <Composer onSend={onSend} placeholder="Describe the problem…" />,
    );
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Message" }),
      "   {Enter}",
    );
    expect(onSend).not.toHaveBeenCalled();
  });

  it("prefills a suggestion without sending it", async () => {
    const onSend = vi.fn();
    renderIn(
      "en",
      <Composer
        onSend={onSend}
        placeholder="Describe the problem…"
        suggestions={suggestions}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "My eSIM won't activate" }),
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
      suggestions[0].text,
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus();
    expect(onSend).not.toHaveBeenCalled();
  });

  it("can be switched off while a form above is waiting", () => {
    renderIn(
      "en",
      <Composer
        onSend={vi.fn()}
        disabled
        placeholder="Answer above to continue"
      />,
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDisabled();
    expect(
      screen.getByPlaceholderText("Answer above to continue"),
    ).toBeInTheDocument();
  });
});
