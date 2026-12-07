import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { noFilter, type QueueFilter } from "@/data/selectors";
import { renderIn } from "@/test/render";
import { QueueFilters } from "./QueueFilters";

let latest: QueueFilter = noFilter;

function Harness({ initial = noFilter }: { initial?: QueueFilter }) {
  const [value, setValue] = useState(initial);
  return (
    <QueueFilters
      value={value}
      onChange={(next) => {
        latest = next;
        setValue(next);
      }}
    />
  );
}

beforeEach(() => {
  latest = noFilter;
});

describe("QueueFilters", () => {
  it("searches as you type and clears the search with Escape", async () => {
    renderIn("en", <Harness />);
    const search = screen.getByRole("searchbox", { name: "Search cases" });
    await userEvent.type(search, "507 734");
    expect(latest.query).toBe("507 734");
    await userEvent.keyboard("{Escape}");
    expect(search).toHaveValue("");
  });

  it("opens a filter as a menu with the current choice checked", async () => {
    renderIn("en", <Harness />);
    const owner = screen.getByRole("button", { name: "Owner" });
    expect(owner).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(owner);
    expect(owner).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menuitemradio", { name: "Any" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await userEvent.click(
      screen.getByRole("menuitemradio", { name: "Aggregator" }),
    );
    expect(latest.owner).toBe("aggregator");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Owner: Aggregator" }),
    ).toHaveFocus();
  });

  it("moves through a menu with the arrow keys and closes it with Escape", async () => {
    renderIn("en", <Harness />);
    const channel = screen.getByRole("button", { name: "Channel" });
    await userEvent.click(channel);
    expect(screen.getByRole("menuitemradio", { name: "Any" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: "Chat" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(channel).toHaveFocus();
    expect(latest.channel).toBe("");
  });

  it("toggles Past SLA", async () => {
    renderIn("en", <Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Past SLA" }));
    expect(latest.pastSla).toBe(true);
  });

  it("shows the chosen assignee by name in Arabic", () => {
    renderIn("ar", <Harness initial={{ ...noFilter, assignee: "majed" }} />);
    expect(
      screen.getByRole("button", { name: /ماجد العتيبي/ }),
    ).toBeInTheDocument();
  });
});
