import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("is a real button that fires on click and on Enter", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Approve</Button>);
    const button = screen.getByRole("button", { name: "Approve" });
    expect(button).toHaveAttribute("type", "button");
    await userEvent.click(button);
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("does not fire while disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Approve
      </Button>,
    );
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("styles the primary variant differently from the default", () => {
    render(
      <>
        <Button variant="primary">A</Button>
        <Button>B</Button>
      </>,
    );
    const [a, b] = screen.getAllByRole("button");
    expect(a.className).not.toBe(b.className);
  });

  it("gives an icon button a 40px target around its 32px face", () => {
    render(<Button size="icon" aria-label="Copy" />);
    expect(screen.getByRole("button", { name: "Copy" })).toHaveClass(
      "size-8",
      "after:-inset-1",
    );
  });
});
