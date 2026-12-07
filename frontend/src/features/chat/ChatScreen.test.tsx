import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_OTP } from "@/data/fixtures";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { ChatScreen } from "./ChatScreen";

// input-otp looks for password-manager badges with elementFromPoint, which jsdom lacks.
beforeAll(() => {
  document.elementFromPoint = () => null;
});

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/chat";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

const log = () => screen.getByRole("log", { name: "Conversation" });

async function describeProblem(text: string) {
  await userEvent.type(
    screen.getByRole("textbox", { name: "Message" }),
    `${text}{Enter}`,
  );
  await screen.findByRole("textbox", { name: "Mobile number" });
}

async function verify() {
  await userEvent.type(
    screen.getByRole("textbox", { name: "Mobile number" }),
    "552147731{Enter}",
  );
  await userEvent.type(
    await screen.findByRole("textbox", { name: "6-digit code" }),
    DEMO_OTP,
  );
}

describe("ChatScreen", () => {
  it("greets the customer in a polite live log", () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    expect(log()).toHaveAttribute("aria-live", "polite");
    expect(log()).toHaveTextContent("Tell me what's wrong in your own words");
  });

  it("puts the conversation and the composer in the main landmark", () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    const main = screen.getByRole("main");
    expect(main).toContainElement(log());
    expect(main).toContainElement(screen.getByRole("textbox"));
  });

  it("brings new messages in, but not the conversation already on screen", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    const greeting = within(log()).getByText(
      /Tell me what's wrong in your own words/,
    );
    expect(greeting.closest(".animate-enter")).toBeNull();
    await describeProblem("My eSIM won't download");
    expect(
      within(log())
        .getByText("My eSIM won't download")
        .closest(".animate-enter"),
    ).not.toBeNull();
  });

  it("walks from the problem to a case the customer can follow", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await describeProblem(
      "My eSIM won't activate. The QR code scans, but the profile can't be downloaded.",
    );
    expect(log()).toHaveTextContent(
      "What's the mobile number on your Soob account?",
    );

    await verify();
    const cards = await screen.findAllByRole("listitem");
    expect(log()).toHaveTextContent("Thanks, you're verified.");
    expect(within(cards[0]).getByText("Best match")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Choose 5G unlimited eSIM" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Your case" }),
    ).toBeInTheDocument();
    expect(log()).toHaveTextContent("I'll post every update here, in English.");

    const { chat, cases } = useDemo.getState().data;
    expect(chat.step).toBe("escalated");
    const opened = cases[chat.caseId ?? ""];
    expect(opened.channel).toBe("chat");
    expect(opened.orderId).toBe("ORD-77812");
    expect(document.body).not.toHaveTextContent(/ORD-|CR-\d/);
  });

  it("shows two orders and highlights neither when it can't tell", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await describeProblem("Something is wrong with my account");
    await verify();
    expect(await screen.findAllByRole("listitem")).toHaveLength(2);
    expect(log()).toHaveTextContent("I'm not sure which one you mean");
    expect(screen.queryByText("Best match")).not.toBeInTheDocument();
  });

  it("posts case updates as messages from the assistant", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    act(() => {
      useDemo.getState().escalate({
        orderId: "ORD-77812",
        text: "eSIM",
        locale: "en",
        channel: "chat",
      });
      const { data } = useDemo.getState();
      const caseId = data.chat.caseId ?? "";
      useDemo.setState({
        data: {
          ...data,
          notifications: [
            ...data.notifications,
            {
              id: "n-x",
              caseId,
              customerId: "c-chat",
              locale: "en",
              kind: "fixed",
              body: "Your eSIM is fixed.",
              at: Date.now() + 1,
            },
          ],
        },
      });
    });
    expect(await screen.findByText("Your eSIM is fixed.")).toBeInTheDocument();
    expect(screen.getByText("Case update")).toBeInTheDocument();
  });

  it("speaks Arabic, mirrored, with the phone number kept left-to-right", async () => {
    nav.pathname = "/ar/chat";
    renderIn("ar", <ChatScreen replyDelayMs={0} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "الرسالة" }),
      "الشريحة الإلكترونية ما تتفعل{Enter}",
    );
    const phone = await screen.findByRole("textbox", { name: "رقم الجوال" });
    expect(phone.closest("[dir]")).toHaveAttribute("dir", "ltr");
  });

  it("switches to a call from the header", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await userEvent.click(screen.getByRole("button", { name: "Call instead" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/chat?view=call", {
      scroll: false,
    });
  });

  it("shows the call when the URL asks for it", () => {
    nav.search = "view=call";
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    expect(
      screen.getByRole("heading", { name: "Voice call" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "End call" }),
    ).toBeInTheDocument();
  });

  it("starts over", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await describeProblem("My eSIM won't activate");
    await userEvent.click(
      screen.getByRole("button", { name: "Start a new conversation" }),
    );
    expect(useDemo.getState().data.chat.messages).toHaveLength(1);
    expect(
      screen.queryByRole("textbox", { name: "Mobile number" }),
    ).not.toBeInTheDocument();
  });

  it("shows a loading state until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    expect(
      screen.getByRole("status", { name: "Loading the chat…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", async () => {
    nav.search = "state=error";
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/chat");
  });

  it("shows a fresh conversation for the empty state", () => {
    useDemo.getState().chatAppend([{ from: "customer", text: "Old message" }]);
    nav.search = "state=empty";
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    expect(log()).toHaveTextContent("Tell me what's wrong");
    expect(log()).not.toHaveTextContent("Old message");
  });
});
