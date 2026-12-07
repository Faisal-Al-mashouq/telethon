import type { Viewport } from "next";
import { Suspense } from "react";
import { ChatScreen } from "@/features/chat/ChatScreen";

export const metadata = { title: "Support chat" };

// Lets the composer pad itself clear of the home indicator on notched phones.
export const viewport: Viewport = { viewportFit: "cover" };

export default function ChatPage() {
  return (
    <Suspense>
      <ChatScreen />
    </Suspense>
  );
}
