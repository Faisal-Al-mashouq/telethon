import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ThreadMessage } from "@/data/types";
import { renderIn } from "@/test/render";
import { CaseThread } from "./CaseThread";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const MIN = 60_000;
const same = (s: string) => ({ en: s, ar: s });

const thread: ThreadMessage[] = [
  {
    id: "m3",
    at: T0 + 120 * MIN,
    from: "system",
    author: "caserelay",
    kind: "reminder",
    body: same("Automatic reminder: 50% of the response time has passed."),
  },
  {
    id: "m1",
    at: T0,
    from: "soob",
    author: "layla",
    kind: "sent",
    body: same("Soob approved this case."),
  },
  {
    id: "m2",
    at: T0 + 5 * MIN,
    from: "agent",
    author: "nova-agent",
    kind: "acknowledged",
    body: same("Pulled the case and evidence pack."),
  },
  {
    id: "m4",
    at: T0 + 130 * MIN,
    from: "aggregator",
    author: "nova-ops",
    kind: "fix",
    body: same("Released the profiles."),
  },
];

describe("CaseThread", () => {
  it("lists the messages in order, each with who sent it and when", () => {
    renderIn("en", <CaseThread thread={thread} />);
    const items = within(
      screen.getByRole("list", { name: "Messages on this case" }),
    ).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent("Layla Al-Qahtani");
    expect(items[0]).toHaveTextContent("Sent to you");
    expect(items[0]).toHaveTextContent("11:00");
    expect(items[0]).toHaveAttribute("data-from", "soob");
    expect(items[2]).toHaveTextContent("Automatic");
    expect(items[2]).toHaveTextContent("Reminder");
    expect(items[3]).toHaveAttribute("data-kind", "fix");
    expect(items[3]).toHaveTextContent("Nova support");
  });

  it("marks the agent's messages as AI-written", () => {
    renderIn("en", <CaseThread thread={thread} />);
    const agent = screen
      .getAllByRole("listitem")
      .find((li) => li.dataset.from === "agent")!;
    expect(agent).toHaveTextContent("Nova Assist");
    expect(agent).toHaveTextContent("Your AI agent");
    expect(
      within(agent).getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
  });

  it("shows the agent's confidence on its judgments", () => {
    renderIn(
      "en",
      <CaseThread
        thread={[
          {
            id: "m5",
            at: T0,
            from: "agent",
            author: "nova-agent",
            kind: "fix",
            confidence: 0.94,
            body: same("Released the stuck profiles."),
          },
        ]}
      />,
    );
    expect(
      screen.getByRole("img", { name: "Written by AI, 94% confidence" }),
    ).toBeInTheDocument();
  });

  it("wraps long URLs and log lines inside the card instead of overflowing it", () => {
    const long = `https://status.nova.example/incidents/${"x".repeat(200)}`;
    renderIn(
      "ar",
      <CaseThread
        thread={[
          {
            id: "m6",
            at: T0,
            from: "aggregator",
            author: "nova-ops",
            body: same(long),
          },
        ]}
      />,
    );
    const body = screen.getByText(long);
    expect(body).toHaveClass("break-words", "[overflow-wrap:anywhere]");
    expect(body.parentElement).toHaveClass("min-w-0");
  });

  it("names people in Arabic", () => {
    renderIn("ar", <CaseThread thread={thread} />);
    expect(screen.getByText("مساعد نوفا")).toBeInTheDocument();
    expect(screen.getByText("تذكير")).toBeInTheDocument();
  });
});
