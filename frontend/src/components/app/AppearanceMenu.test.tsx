import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE } from "@/lib/appearance";
import { useAppearance } from "@/store/appearance";
import { renderIn } from "@/test/render";
import { AppearanceMenu } from "./AppearanceMenu";

const root = document.documentElement;
const names = [
  "data-theme",
  "data-scheme-light",
  "data-scheme-dark",
  "data-glass",
  "data-density",
];

beforeEach(() => useAppearance.setState({ ...DEFAULT_APPEARANCE }));
afterEach(() => names.forEach((n) => root.removeAttribute(n)));

async function open(locale: "en" | "ar" = "en") {
  const user = userEvent.setup();
  renderIn(locale, <AppearanceMenu />);
  const trigger = screen.getByRole("button", {
    name: locale === "en" ? "Appearance" : "المظهر",
  });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await user.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  return { user, trigger, panel: screen.getByRole("dialog") };
}

describe("AppearanceMenu", () => {
  it("opens with the saved choices selected", async () => {
    window.localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ theme: "dark", dark: "ocean" }),
    );
    const { panel } = await open();
    const dark = within(panel).getByRole("group", { name: "Dark colours" });
    expect(within(dark).getByRole("radio", { name: "Ocean" })).toBeChecked();
    expect(within(panel).getByRole("radio", { name: "Dark" })).toBeChecked();
  });

  it("switches the theme mode", async () => {
    const { user, panel } = await open();
    await user.click(within(panel).getByRole("radio", { name: "Dark" }));
    expect(root).toHaveAttribute("data-theme", "dark");
    await user.click(within(panel).getByRole("radio", { name: "System" }));
    expect(root).not.toHaveAttribute("data-theme");
  });

  it("picks the light and dark colours separately", async () => {
    const { user, panel } = await open();
    const light = within(panel).getByRole("group", { name: "Light colours" });
    const dark = within(panel).getByRole("group", { name: "Dark colours" });
    await user.click(within(light).getByRole("radio", { name: "Grove" }));
    await user.click(within(dark).getByRole("radio", { name: "Iris" }));
    expect(root).toHaveAttribute("data-scheme-light", "grove");
    expect(root).toHaveAttribute("data-scheme-dark", "iris");
  });

  it("switches surfaces and density", async () => {
    const { user, panel } = await open();
    await user.click(within(panel).getByRole("radio", { name: "Solid" }));
    await user.click(within(panel).getByRole("radio", { name: "Compact" }));
    expect(root).toHaveAttribute("data-glass", "solid");
    expect(root).toHaveAttribute("data-density", "compact");
  });

  it("resets everything to the defaults", async () => {
    const { user, panel } = await open();
    await user.click(within(panel).getByRole("radio", { name: "Dark" }));
    await user.click(within(panel).getByRole("radio", { name: "Compact" }));
    await user.click(within(panel).getByRole("button", { name: "Reset" }));
    expect(root).not.toHaveAttribute("data-theme");
    expect(root).toHaveAttribute("data-density", "comfortable");
  });

  it("closes on Escape and hands focus back to its button", async () => {
    const { user, trigger } = await open();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes when you click outside it", async () => {
    const { user } = await open();
    await user.click(document.body);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("speaks Arabic", async () => {
    const { panel } = await open("ar");
    expect(
      within(panel).getByRole("group", { name: "ألوان الوضع الداكن" }),
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("radio", { name: "النظام" }),
    ).toBeInTheDocument();
  });
});
