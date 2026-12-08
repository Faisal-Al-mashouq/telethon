import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import {
  esimDone,
  esimIncident,
  paymentIncident,
  silentDone,
} from "@/test/sentinelFixture";
import { NotificationPreview } from "./NotificationPreview";
import type { SentinelIncident } from "./types";

const view = (i: SentinelIncident) => (
  <NotificationPreview
    notifications={i.notifications}
    remediation={i.remediation}
  />
);

describe("NotificationPreview", () => {
  it("previews both messages in English and Arabic before anything is sent", () => {
    renderIn("en", view(esimIncident));
    expect(
      screen.getByText(esimIncident.notifications.fixed.en),
    ).toHaveAttribute("lang", "en");
    expect(screen.getAllByText("Preview · sends after verify")).toHaveLength(2);
    expect(screen.getAllByText("English · 94 customers affected")).toHaveLength(
      2,
    );
    expect(screen.getAllByText("Arabic · 218 customers affected")).toHaveLength(
      2,
    );
  });

  it("sets Arabic right to left, masked, with no internal ids (T9)", () => {
    renderIn("ar", view(esimIncident));
    const ar = screen.getByText(esimIncident.notifications.fixed.ar);
    expect(ar).toHaveAttribute("lang", "ar");
    expect(ar).toHaveAttribute("dir", "rtl");
    const text = ar.textContent ?? "";
    expect(text).toContain("••31");
    expect(text.match(/\p{L}/u)?.[0]).toMatch(/\p{Script=Arabic}/u);
    for (const leak of [
      "pc_",
      "inc_",
      "PB-",
      "0c7d19e2",
      "SB-",
      "SM-DP",
      "Galaxy",
    ])
      expect(text).not.toContain(leak);
    // Formal Arabic, signed by the line's own brand.
    expect(text.startsWith("عميلنا العزيز، ")).toBe(true);
    expect(text.endsWith("نوفا موبايل")).toBe(true);
  });

  it("heads each message with its sender and SMS parts", () => {
    renderIn("en", view(esimIncident));
    const fixed = screen.getByRole("group", { name: "When fixed" });
    expect(
      within(fixed).getByText(/^From: .NovaMobile. · 2 SMS parts · .AR.$/),
    ).toBeInTheDocument();
    expect(
      within(fixed).getByText(/^From: .NovaMobile. · \d SMS parts · .EN.$/),
    ).toBeInTheDocument();
  });

  it("says the sender and parts in Arabic", () => {
    renderIn("ar", view(esimIncident));
    const fixed = screen.getByRole("group", { name: "إذا انحلّت" });
    expect(
      within(fixed).getByText(
        /^المرسل: .NovaMobile. · رسالة SMS من جزأين · .AR.$/,
      ),
    ).toBeInTheDocument();
  });

  it("leaves the header out when the server names no sender", () => {
    const rest = { ...esimIncident.notifications, sender: undefined };
    renderIn(
      "en",
      <NotificationPreview
        notifications={rest}
        remediation={esimIncident.remediation}
      />,
    );
    expect(screen.queryByText(/^From:/)).not.toBeInTheDocument();
  });

  it("puts the page's language first", () => {
    renderIn("ar", view(esimIncident));
    const fixed = screen.getByRole("group", { name: "إذا انحلّت" });
    const langs = within(fixed)
      .getAllByRole("figure")
      .map((f) => f.querySelector("p")?.getAttribute("lang"));
    expect(langs).toEqual(["ar", "en"]);
  });

  it("says how many got each message once sent", () => {
    renderIn("en", view(esimDone));
    expect(screen.getByText("Sent to 309 customers")).toBeInTheDocument();
    expect(screen.getByText("Sent to 3 customers")).toBeInTheDocument();
  });

  it("splits each sent message by language so the counts add up", () => {
    renderIn("en", view(esimDone));
    const fixed = screen.getByRole("group", { name: "When fixed" });
    expect(
      within(fixed).getByText("English · 93 customers"),
    ).toBeInTheDocument();
    expect(
      within(fixed).getByText("Arabic · 216 customers"),
    ).toBeInTheDocument();
    const fixing = screen.getByRole("group", {
      name: "If we can't confirm the fix",
    });
    expect(
      within(fixing).getByText("English · 1 customer"),
    ).toBeInTheDocument();
    expect(
      within(fixing).getByText("Arabic · 2 customers"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/94 customers|218 customers/)).toBeNull();
  });

  it("splits the sent counts in Arabic too", () => {
    renderIn("ar", view(silentDone));
    const fixing = screen.getByRole("group", {
      name: "إذا ما قدرنا نتأكد من الحل",
    });
    expect(within(fixing).getByText("انرسلت لـ 7 عملاء")).toBeInTheDocument();
    expect(within(fixing).getByText("العربية · 5 عملاء")).toBeInTheDocument();
    expect(within(fixing).getByText("الإنجليزية · عميلان")).toBeInTheDocument();
    expect(screen.queryByText(/279|290/)).toBeNull();
  });

  it("shows only the language for a message nobody got", () => {
    renderIn("en", view(paymentIncident));
    const fixing = screen.getByRole("group", {
      name: "If we can't confirm the fix",
    });
    const captions = within(fixing)
      .getAllByRole("figure")
      .map((f) => f.querySelector("figcaption")?.textContent);
    expect(captions).toEqual(["English", "Arabic"]);
  });

  it("says the fallback wasn't needed when every fix verified", () => {
    renderIn("en", view(paymentIncident));
    expect(screen.getByText("Sent to 37 customers")).toBeInTheDocument();
    expect(
      screen.getByText("Not needed: every fix verified"),
    ).toBeInTheDocument();
  });
});
