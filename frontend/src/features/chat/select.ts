// Read-side helpers for the customer chat. Pure; the screen calls them with the store's data.

import { chatCustomer } from "@/data/fixtures";
import type { DemoData } from "@/data/state";
import type {
  Case,
  ChatMessage,
  CustomerNotification,
  Order,
} from "@/data/types";

/** The chat visitor's orders, newest first. Customers see them only as plain-language cards. */
export function customerOrders(d: DemoData): Order[] {
  return Object.values(d.orders)
    .filter((o) => o.customerId === chatCustomer.id)
    .sort((a, b) => a.purchasedMinutesAgo - b.purchasedMinutesAgo);
}

/** The case this conversation escalated, once L0 has passed it on. */
export function chatCase(d: DemoData): Case | undefined {
  return d.chat.caseId ? d.cases[d.chat.caseId] : undefined;
}

/** Status updates sent to the customer about this conversation's case, oldest first. */
export function caseUpdates(d: DemoData): CustomerNotification[] {
  const id = d.chat.caseId;
  if (!id) return [];
  return d.notifications
    .filter((n) => n.caseId === id)
    .sort((a, b) => a.at - b.at);
}

export type ThreadItem =
  | { kind: "message"; message: ChatMessage }
  | { kind: "update"; update: CustomerNotification };

/** Messages and case updates in the order they happened. */
export function threadItems(d: DemoData): ThreadItem[] {
  const items: ThreadItem[] = d.chat.messages.map((message) => ({
    kind: "message",
    message,
  }));
  for (const update of caseUpdates(d)) {
    // Ties go after the message: an update never comes before what caused it.
    const i = items.findIndex(
      (x) => x.kind === "message" && x.message.at > update.at,
    );
    const item: ThreadItem = { kind: "update", update };
    if (i === -1) items.push(item);
    else items.splice(i, 0, item);
  }
  return items;
}
