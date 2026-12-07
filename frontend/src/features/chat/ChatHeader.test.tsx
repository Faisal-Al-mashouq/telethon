import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { ChatHeader } from "./ChatHeader";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/chat";
});

describe("ChatHeader", () => {
  it("names the assistant and marks it as AI", () => {
    renderIn("en", <ChatHeader onCall={vi.fn()} onStartOver={vi.fn()} />);
    expect(
      screen.getByRole("heading", { name: "Soob support" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
    // Short enough to fit beside three buttons at 390px; the AI tag says the rest.
    expect(screen.getByText("Replies in seconds")).toBeInTheDocument();
  });

  it("can always switch to a call, start over, or change language", async () => {
    const onCall = vi.fn();
    const onStartOver = vi.fn();
    renderIn("en", <ChatHeader onCall={onCall} onStartOver={onStartOver} />);
    await userEvent.click(screen.getByRole("button", { name: "Call instead" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Start a new conversation" }),
    );
    expect(onCall).toHaveBeenCalled();
    expect(onStartOver).toHaveBeenCalled();
    expect(
      screen.getByRole("link", { name: /Arabic|العربية/ }),
    ).toHaveAttribute("href", "/ar/chat");
  });

  it("hides the call button during a call", () => {
    renderIn("en", <ChatHeader inCall onStartOver={vi.fn()} />);
    expect(
      screen.queryByRole("button", { name: "Call instead" }),
    ).not.toBeInTheDocument();
  });
});
