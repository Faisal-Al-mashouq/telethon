import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { CopyButton } from "./CopyButton";

describe("CopyButton", () => {
  it("copies the value and confirms it", async () => {
    const user = userEvent.setup();
    renderIn(
      "en",
      <CopyButton value="https://example.test/mcp" label="Copy endpoint" />,
    );
    await user.click(screen.getByRole("button", { name: "Copy endpoint" }));
    expect(await navigator.clipboard.readText()).toBe(
      "https://example.test/mcp",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Copied to clipboard");
  });
});
