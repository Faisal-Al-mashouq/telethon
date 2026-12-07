import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { chatOrders } from "@/data/fixtures";
import { renderIn } from "@/test/render";
import { rankOrders } from "./conversation";
import { OrderPicker } from "./OrderPicker";

const sure = rankOrders("My eSIM won't activate", chatOrders);
const unsure = rankOrders("Something is wrong", chatOrders);

describe("OrderPicker", () => {
  it("highlights the best match, says why, and marks it as the AI's guess", () => {
    renderIn("en", <OrderPicker ranking={sure} onPick={vi.fn()} />);
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    const best = within(cards[0]);
    expect(best.getByText("5G unlimited eSIM")).toBeInTheDocument();
    expect(best.getByText("Best match")).toBeInTheDocument();
    expect(best.getByText("You mentioned “eSIM”")).toBeInTheDocument();
    expect(
      best.getByRole("img", { name: /Written by AI, 84% confidence/ }),
    ).toBeInTheDocument();
    expect(within(cards[1]).queryByText("Best match")).not.toBeInTheDocument();
  });

  it("never shows an order ID", () => {
    renderIn("en", <OrderPicker ranking={sure} onPick={vi.fn()} />);
    expect(document.body).not.toHaveTextContent(/ORD-/);
  });

  it("shows the product and plain details, saying when it was bought once", () => {
    renderIn("en", <OrderPicker ranking={sure} onPick={vi.fn()} />);
    const best = within(screen.getAllByRole("listitem")[0]);
    expect(best.getByText("Nova 5G Unlimited eSIM")).toBeInTheDocument();
    expect(
      best.getByText("Bought yesterday evening · SAR 199"),
    ).toBeInTheDocument();
    expect(best.queryByText(/hr ago/)).not.toBeInTheDocument();
  });

  it("highlights nothing when it isn't sure", () => {
    renderIn("en", <OrderPicker ranking={unsure} onPick={vi.fn()} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("Best match")).not.toBeInTheDocument();
  });

  it("hands back the order the customer picks", async () => {
    const onPick = vi.fn();
    renderIn("en", <OrderPicker ranking={sure} onPick={onPick} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Choose 5G unlimited eSIM" }),
    );
    expect(onPick).toHaveBeenCalledWith(chatOrders[0]);
  });
});
