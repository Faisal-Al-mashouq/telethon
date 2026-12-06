import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { AppProviders } from "./AppProviders";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => useDemo.setState({ ready: false, presenterOpen: false }));

describe("AppProviders", () => {
  it("loads the demo data in the browser and renders the screen in the page language", async () => {
    render(
      <AppProviders locale="ar">
        <p>screen</p>
      </AppProviders>,
    );
    expect(screen.getByText("screen")).toBeInTheDocument();
    await waitFor(() => expect(useDemo.getState().ready).toBe(true));
    expect(
      screen.getByRole("button", { name: "إظهار أدوات المقدّم" }),
    ).toBeInTheDocument();
  });
});
