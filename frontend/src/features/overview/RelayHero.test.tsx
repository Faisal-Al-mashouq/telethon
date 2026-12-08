import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { esimAwaitingSnapshot } from "@/test/sentinelFixture";
import { renderIn } from "@/test/render";
import { RelayHero } from "./RelayHero";
import {
  agentStats,
  customersUpdated,
  overviewStats,
  sentinelSummary,
  stageTrends,
} from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);

function props() {
  const d = createInitialData(NOW);
  const stats = overviewStats(d, NOW);
  const agents = agentStats(d, NOW);
  const told = customersUpdated(d, NOW);
  return {
    stats,
    agents,
    told,
    l0Resolved: 19,
    trends: stageTrends(stats, agents, told),
  };
}

const stages = (name = "The relay's five stages") =>
  within(screen.getByRole("list", { name })).getAllByRole("listitem");
const figure = (li: HTMLElement) =>
  li.querySelector("[data-figure]")?.textContent;

describe("RelayHero", () => {
  it("draws the relay as five stages, in order, starting from the customer's report", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(
      screen.getByRole("heading", { name: "The relay, live" }),
    ).toBeInTheDocument();
    const names = stages().map((li) => li.dataset.stage);
    expect(names).toEqual(["report", "diagnose", "approve", "fix", "tell"]);
    expect(stages()[0]).toHaveTextContent(/^1 · Report/);
    expect(screen.queryByText(/Detect/)).not.toBeInTheDocument();
  });

  it("leads every stage but Approve with what it did in the last 24 hours, and 'now' under it", () => {
    renderIn("en", <RelayHero {...props()} />);
    const [report, diagnose, , fix, tell] = stages();
    expect(figure(report)).toBe("9");
    expect(report).toHaveTextContent("cases opened · 24 h");
    expect(figure(diagnose)).toBe("9");
    expect(diagnose).toHaveTextContent("diagnosed · 24 h");
    expect(diagnose).toHaveTextContent("0 investigating now");
    expect(figure(fix)).toBe("1");
    expect(fix).toHaveTextContent("fixed · 24 h");
    expect(fix).toHaveTextContent("1 with owners now");
    // CR-24790's approval and CR-24772's fix reached their customers.
    expect(figure(tell)).toBe("2");
    expect(tell).toHaveTextContent("customers told · 24 h");
    expect(tell).toHaveTextContent("1 on approval · 1 on fix");
  });

  it("marks Approve as the reviewer's stage visually, with the queue and its call to action", () => {
    renderIn("en", <RelayHero {...props()} />);
    const approve = stages()[2];
    expect(approve).not.toHaveAttribute("aria-current");
    expect(approve).toHaveTextContent("L2 · You");
    expect(figure(approve)).toBe("6");
    expect(approve).toHaveTextContent("waiting for you now");
    expect(approve).toHaveTextContent("1 past SLA");
    expect(
      within(approve).getByRole("link", { name: /Review 6/ }),
    ).toHaveAttribute("href", "/en/console");
    // The only stage drawn in the accent.
    expect(
      stages().filter((li) => li.querySelector(".bg-accent-soft")),
    ).toEqual([approve]);
  });

  it("keeps small text on the Approve card and in the legend at AA contrast", () => {
    renderIn("en", <RelayHero {...props()} />);
    const approve = stages()[2];
    expect(within(approve).getByText(/^3 · Approve$/)).toHaveClass(
      "text-fg-muted",
    );
    expect(within(approve).getByText(/^3 · Approve$/)).not.toHaveClass(
      "text-fg-subtle",
    );
    const legend = screen.getByText("A person decides").closest("li")!;
    expect(within(legend).getByText("Person")).toHaveClass("text-fg-muted");
  });

  it("sets every stage on an opaque card, like Sentinel's tiles", () => {
    renderIn("en", <RelayHero {...props()} />);
    for (const li of stages())
      expect(li.querySelector(".bg-surface")).not.toBeNull();
  });

  it("links only the stages that have a page of their own, each with a short name", () => {
    renderIn("en", <RelayHero {...props()} />);
    const [report, diagnose, , fix, tell] = stages();
    expect(
      within(report).getByRole("link", {
        name: "Report: 9 cases opened · 24 h. Open Agents",
      }),
    ).toHaveAttribute("href", "/en/agents");
    expect(
      within(diagnose).getByRole("link", {
        name: "Diagnose: 9 diagnosed · 24 h. Open Review",
      }),
    ).toHaveAttribute("href", "/en/console");
    expect(within(fix).queryByRole("link")).not.toBeInTheDocument();
    expect(within(tell).queryByRole("link")).not.toBeInTheDocument();
  });

  it("labels the AI stages and keeps L0's seeded figure marked as sample", () => {
    renderIn("en", <RelayHero {...props()} />);
    const [report, diagnose] = stages();
    expect(within(report).getByRole("img", { name: /AI/ })).toBeInTheDocument();
    expect(
      within(diagnose).getByRole("img", { name: /AI/ }),
    ).toBeInTheDocument();
    expect(report).toHaveTextContent("+19 resolved on their own");
    expect(within(report).getByText("Sample")).toBeInTheDocument();
  });

  it("draws each stage's last seven days beside its figure, sample until today", () => {
    renderIn("en", <RelayHero {...props()} />);
    for (const li of stages()) {
      const trend = within(li).getByRole("img", {
        name: /^Sample trend, last 7 days, oldest first: .+\. Today, live: \d+\.$/,
      });
      const today = li.querySelector("[data-figure]")!.textContent;
      expect(trend.getAttribute("aria-label")).toMatch(
        new RegExp(`Today, live: ${today}\\.$`),
      );
      // The trend sits in the figure's row, as on the old tiles.
      expect(trend.closest("[data-figure-row]")).not.toBeNull();
    }
  });

  it("says once, in the legend, that the trend lines are sample history", () => {
    renderIn("en", <RelayHero {...props()} />);
    const legend = screen.getByText(/trend lines/).closest("li")!;
    expect(within(legend).getByText("Sample")).toBeInTheDocument();
    expect(legend).toHaveTextContent(
      "Seeded history, and the trend lines before today",
    );
  });

  it("marks today in the accent only on Approve's trend", () => {
    renderIn("en", <RelayHero {...props()} />);
    const accented = stages().filter(
      (li) =>
        li.querySelector("[data-today]")?.getAttribute("fill") ===
        "var(--color-accent)",
    );
    expect(accented.map((li) => li.dataset.stage)).toEqual(["approve"]);
  });

  it("draws no trend without history, as before", () => {
    renderIn("en", <RelayHero {...props()} trends={undefined} />);
    expect(screen.queryByRole("img", { name: /trend/ })).toBeNull();
  });

  it("reads calm, not broken, before any customer has been told", () => {
    renderIn(
      "en",
      <RelayHero {...props()} told={{ customers: 0, ack: 0, fixed: 0 }} />,
    );
    const tell = stages()[4];
    expect(figure(tell)).toBe("0");
    expect(tell).toHaveTextContent("Sent on approval and on fix");
    expect(tell.querySelector(".bg-danger")).toBeNull();
  });

  it("puts an owner past their SLA under Fix as an alert", () => {
    const p = props();
    renderIn(
      "en",
      <RelayHero {...p} stats={{ ...p.stats, ownerOverdue: 1 }} />,
    );
    const fix = stages()[3];
    expect(fix).toHaveTextContent("1 past aggregator SLA");
    expect(fix.querySelector(".bg-danger")).not.toBeNull();
  });

  it("gives screen readers the whole relay in one sentence", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(
      screen.getByText(
        /^Last 24 hours: 9 cases opened, 9 diagnosed, 1 fixed, 2 customers told\. Right now: 0 with L1, 6 waiting for your review/,
      ),
    ).toHaveClass("sr-only");
  });

  it("adds Sentinel's lane under the stages, and its waiting fix only there", () => {
    renderIn(
      "en",
      <RelayHero
        {...props()}
        sentinel={{
          status: "live",
          summary: sentinelSummary(esimAwaitingSnapshot),
        }}
      />,
    );
    const lane = screen.getByRole("list", { name: "Sentinel's lane" });
    expect(lane).toHaveTextContent("1 fix waits for a person");
    const approve = stages()[2];
    expect(approve).not.toHaveTextContent(/Sentinel/);
    expect(stages()[4]).toHaveTextContent(/^5 · Tell/);
  });

  it("holds Sentinel's place while it connects", () => {
    renderIn("en", <RelayHero {...props()} sentinel={{ status: "pending" }} />);
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
  });

  it("leaves Sentinel out entirely when it isn't connected", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(screen.queryByText(/Sentinel/)).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <RelayHero {...props()} />);
    expect(
      screen.getByRole("heading", { name: "مسار الحالة، مباشر" }),
    ).toBeInTheDocument();
    const list = stages("مراحل المسار الخمس");
    expect(list[0]).toHaveTextContent(/^1 · البلاغ/);
    expect(list[2]).toHaveTextContent("L2 · أنت");
    expect(list[0]).toHaveTextContent("فُتحت · آخر 24 ساعة");
  });

  it("counts in Arabic with the right plural for each number", () => {
    renderIn("ar", <RelayHero {...props()} />);
    expect(
      screen.getByText(
        "آخر 24 ساعة: فُتحت 9 حالات، وشُخّصت 9، وأُصلحت واحدة، ووصل التحديث إلى عميلين. الآن: لا شيء لدى L1، و6 بانتظار مراجعتك، وواحدة لدى المسؤولين.",
      ),
    ).toHaveClass("sr-only");
  });
});
