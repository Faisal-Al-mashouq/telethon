import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { McpConnection } from "./McpConnection";
import { demoApiKey, maskKey } from "./select";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const KEY = demoApiKey("nova");
const base = {
  endpoint: "https://mcp.caserelay.soob.sa/v1/aggregators/nova",
  apiKey: KEY,
  connected: true,
  agentName: "Nova Assist",
  now: T0,
  auto: true,
  onAutoChange: () => {},
};

describe("McpConnection", () => {
  it("shows the endpoint and a masked key that can be revealed", async () => {
    renderIn("en", <McpConnection {...base} />);
    expect(screen.getByText(base.endpoint)).toHaveAttribute("dir", "ltr");
    expect(screen.getByText(maskKey(KEY))).toBeInTheDocument();
    expect(screen.queryByText(KEY)).not.toBeInTheDocument();
    const reveal = screen.getByRole("button", { name: "Show key" });
    expect(reveal).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(reveal);
    expect(screen.getByText(KEY)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide key" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Copy endpoint" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy API key" }),
    ).toBeInTheDocument();
  });

  it("says whether the agent is connected and when it last called", () => {
    const { rerender } = renderIn("en", <McpConnection {...base} />);
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("No calls yet")).toBeInTheDocument();
    rerender(<McpConnection {...base} lastSeen={T0 - 5 * 60_000} />);
    expect(screen.getByText("5 min ago")).toBeInTheDocument();
  });

  it("switches automatic case work on and off", async () => {
    const onAutoChange = vi.fn();
    renderIn("ar", <McpConnection {...base} onAutoChange={onAutoChange} />);
    const toggle = screen.getByRole("switch", {
      name: "العمل على الحالات تلقائيًا",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await userEvent.click(toggle);
    expect(onAutoChange).toHaveBeenCalledWith(false);
  });
});
