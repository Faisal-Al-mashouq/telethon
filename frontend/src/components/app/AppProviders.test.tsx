import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as demoStore from "@/store/demo";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { AppProviders } from "./AppProviders";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  toast.dismiss();
  useDemo.setState({ ready: false, presenterOpen: false });
});

describe("AppProviders", () => {
  it("loads the demo data in the browser and renders the screen in the page language", async () => {
    render(
      <AppProviders locale="ar">
        <p>screen</p>
      </AppProviders>,
    );
    expect(screen.getByText("screen")).toBeInTheDocument();
    await waitFor(() => expect(useDemo.getState().ready).toBe(true));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "D", code: "KeyD", shiftKey: true });
    expect(
      screen.getByRole("region", { name: "أدوات المقدّم" }),
    ).toBeInTheDocument();
  });

  it("shows toasts at the bottom, clear of the case header and the decision rail", async () => {
    render(
      <AppProviders locale="en">
        <p>screen</p>
      </AppProviders>,
    );
    act(() => {
      toast("Approved and sent");
    });
    const item = await screen.findByText("Approved and sent");
    expect(item.closest("[data-y-position]")).toHaveAttribute(
      "data-y-position",
      "bottom",
    );
    expect(item.closest("[data-x-position]")).toHaveAttribute(
      "data-x-position",
      "center",
    );
  });

  it("keeps staff toasts off the customer chat", async () => {
    nav.pathname = "/en/chat";
    render(
      <AppProviders locale="en">
        <p>screen</p>
      </AppProviders>,
    );
    act(() => {
      toast("Approved and sent");
    });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryAllByText("Approved and sent")).toHaveLength(0);
  });

  it("keeps toasts off the demo stage, which follows the whole demo", async () => {
    const hydrate = vi.spyOn(demoStore, "hydrateDemo");
    nav.pathname = "/ar/demo";
    render(
      <AppProviders locale="ar">
        <p>screen</p>
      </AppProviders>,
    );
    act(() => {
      toast("Approved and sent");
    });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryAllByText("Approved and sent")).toHaveLength(0);
    await waitFor(() => expect(hydrate).toHaveBeenCalledWith("staff"));
    hydrate.mockRestore();
  });

  it("has the customer chat follow only the customer's own view", async () => {
    const hydrate = vi.spyOn(demoStore, "hydrateDemo");
    nav.pathname = "/ar/chat";
    render(
      <AppProviders locale="ar">
        <p>screen</p>
      </AppProviders>,
    );
    await waitFor(() => expect(hydrate).toHaveBeenCalledWith("customer"));
    hydrate.mockRestore();
  });

  it("has staff and partner screens follow the whole demo", async () => {
    const hydrate = vi.spyOn(demoStore, "hydrateDemo");
    nav.pathname = "/en/console";
    render(
      <AppProviders locale="en">
        <p>screen</p>
      </AppProviders>,
    );
    await waitFor(() => expect(hydrate).toHaveBeenCalledWith("staff"));
    hydrate.mockRestore();
  });
});
