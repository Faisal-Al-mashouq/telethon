import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { DEMO_OTP } from "@/data/fixtures";
import { configureDemoBackend, useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { pendingBackend } from "@/test/pendingBackend";
import { renderIn } from "@/test/render";
import { ChatScreen } from "./ChatScreen";
import type { L0Turn } from "./conversation";
import { modelAvailable, remoteL0Turn } from "./l0Remote";

// input-otp looks for password-manager badges with elementFromPoint, which jsdom lacks.
beforeAll(() => {
  document.elementFromPoint = () => null;
});

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

// Rule-based L0 unless a test turns the backend's model on.
vi.mock("./l0Remote", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./l0Remote")>()),
  modelAvailable: vi.fn(() => false),
  remoteL0Turn: vi.fn(async () => null),
}));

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
  it("fills the window on a phone and the PhoneFrame's screen from md", () => {
    const { container } = renderIn("en", <ChatScreen replyDelayMs={0} />);
    const root = container.querySelector("[data-chat-root]");
    expect(root).toHaveClass(
      "h-[calc(100dvh-var(--presenter-h))]",
      "max-w-md",
      "md:h-full",
      "md:max-w-none",
    );
    // The frame draws the edges from md; the chat adds no side borders of its own.
    expect(root?.className).not.toMatch(/md:border-x/);
  });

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

describe("ChatScreen, against the backend", () => {
  const FAILED =
    "Something didn't go through. Check your connection and try again.";
  let server: ReturnType<typeof pendingBackend>;
  beforeEach(() => {
    server = pendingBackend();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    configureDemoBackend(undefined);
    vi.restoreAllMocks();
  });

  /** The customer has described the problem and picked an order: L0's next turn escalates. */
  function pickedAnOrder() {
    const s = useDemo.getState();
    s.chatAppend([{ from: "customer", text: "My eSIM won't activate" }]);
    s.chatStep("order");
    s.chatAppend([
      {
        from: "customer",
        text: "5G unlimited eSIM",
        vars: { orderId: "ORD-77812" },
      },
    ]);
  }

  it("tells the customer when their message didn't go through, and sends it again on request", async () => {
    configureDemoBackend(server.api);
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Message" }),
      "My eSIM won't activate{Enter}",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await server.refuse(0, "Backend unreachable: TypeError");
    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(document.body).not.toHaveTextContent("Backend unreachable");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(server.sent.at(-1)).toEqual({
      type: "chatAppend",
      messages: [{ from: "customer", text: "My eSIM won't activate" }],
    });
    await server.confirm();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(log()).toHaveTextContent("My eSIM won't activate");
  });

  it("doesn't tell the customer their case was passed on until the server has opened it", async () => {
    pickedAnOrder();
    configureDemoBackend(server.api);
    renderIn("en", <ChatScreen replyDelayMs={0} />);

    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toMatchObject({
      type: "escalate",
      orderId: "ORD-77812",
    });
    await server.refuse(503);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(server.sent).toHaveLength(1);
    expect(log()).not.toHaveTextContent("passed it to our specialist team");
    expect(
      screen.queryByRole("status", { name: "The assistant is typing" }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(server.sent[1]).toMatchObject({ type: "escalate" });
    await server.confirm();
    expect(server.sent[2]).toMatchObject({ type: "chatAppend" });
    await server.confirm();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(log()).toHaveTextContent("passed it to our specialist team");
  });

  it("sends the phone number once, however often it is submitted while the server answers", async () => {
    const s = useDemo.getState();
    s.chatAppend([{ from: "customer", text: "My eSIM won't activate" }]);
    s.chatAppend([{ from: "l0", textKey: "l0.askPhone", widget: "phone" }]);
    s.chatStep("phone");
    configureDemoBackend(server.api);
    renderIn("en", <ChatScreen replyDelayMs={0} />);

    const field = screen.getByRole("textbox", { name: "Mobile number" });
    await userEvent.type(field, "552147731{Enter}");
    await userEvent.type(field, "{Enter}");

    expect(server.sent).toEqual([
      {
        type: "chatAppend",
        messages: [{ from: "customer", text: "+966 55 214 7731" }],
      },
    ]);
  });

  it("moves the chat to its order step before a call opens the case, as the server requires", async () => {
    vi.useFakeTimers();
    try {
      nav.search = "view=call";
      configureDemoBackend(server.api);
      renderIn("en", <ChatScreen replyDelayMs={0} />);
      // The scripted call plays out on its own: the caller is verified by their number and
      // confirms the order.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120_000);
      });

      expect(server.sent).toEqual([{ type: "chatStep", step: "order" }]);
      await server.confirm();
      expect(server.sent[1]).toMatchObject({
        type: "escalate",
        orderId: "ORD-77812",
        channel: "voice",
      });
      await server.confirm();
      expect(server.sent[2]).toMatchObject({ type: "chatAppend" });
      await server.confirm();
      expect(useDemo.getState().data.chat.step).toBe("escalated");
    } finally {
      vi.useRealTimers();
    }
  });

  it("says so in Arabic", async () => {
    nav.pathname = "/ar/chat";
    configureDemoBackend(server.api);
    renderIn("ar", <ChatScreen replyDelayMs={0} />);
    await userEvent.type(
      screen.getByRole("textbox", { name: "الرسالة" }),
      "الشريحة ما تتفعل{Enter}",
    );
    await server.refuse(500);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "تعذّر إكمال ذلك. تحقّق من اتصالك وحاول مجددًا.",
    );
    expect(
      screen.getByRole("button", { name: "حاول مجددًا" }),
    ).toBeInTheDocument();
  });
});

describe("ChatScreen with the backend's model", () => {
  beforeEach(() => {
    vi.mocked(modelAvailable).mockReturnValue(true);
  });
  afterEach(() => {
    vi.mocked(modelAvailable).mockReturnValue(false);
    vi.mocked(remoteL0Turn).mockReset().mockResolvedValue(null);
  });

  /** The server's L0: writes its turn into the chat itself, then returns it. */
  function serverAnswers(turn: L0Turn) {
    vi.mocked(remoteL0Turn).mockImplementationOnce(async () => {
      const s = useDemo.getState();
      s.chatAppend(turn.messages, { step: turn.step });
      return turn;
    });
  }

  it("lets the model answer a question, once, and keeps the chat open", async () => {
    serverAnswers({
      messages: [{ from: "l0", text: "It takes up to 15 minutes." }],
    });
    renderIn("en", <ChatScreen replyDelayMs={0} />);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Message" }),
      "How long does a bundle take?{Enter}",
    );

    expect(
      await within(log()).findByText("It takes up to 15 minutes."),
    ).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(
      within(log()).getAllByText("It takes up to 15 minutes."),
    ).toHaveLength(1);
    expect(remoteL0Turn).toHaveBeenCalledWith("en", { delayMs: 0 });
    expect(
      screen.getByRole("textbox", { name: "Message" }),
    ).toBeInTheDocument();
    expect(useDemo.getState().data.chat.step).toBe("describe");
  });

  it("moves to the phone step when the model asks to verify", async () => {
    serverAnswers({
      messages: [{ from: "l0", text: "Sorry! Your number?", widget: "phone" }],
      step: "phone",
    });
    renderIn("en", <ChatScreen replyDelayMs={0} />);

    await describeProblem("Money taken, no bundle");

    expect(within(log()).getByText("Sorry! Your number?")).toBeInTheDocument();
    expect(useDemo.getState().data.chat.step).toBe("phone");
  });

  it("falls back to the rules when the model doesn't answer", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);

    await describeProblem("My eSIM won't download");

    expect(log()).toHaveTextContent(
      "What's the mobile number on your Soob account?",
    );
  });

  it("never asks the model during verification", async () => {
    renderIn("en", <ChatScreen replyDelayMs={0} />);
    await describeProblem("My eSIM won't download");
    vi.mocked(remoteL0Turn).mockClear();

    await verify();
    await screen.findAllByRole("listitem");

    expect(remoteL0Turn).not.toHaveBeenCalled();
  });
});
