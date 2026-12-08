import type { Viewport } from "next";
import { Suspense } from "react";
import { PhoneFrame } from "@/components/app/PhoneFrame";
import { ChatScreen } from "@/features/chat/ChatScreen";
import { defaultLocale, isLocale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { pageTitle } from "@/i18n/pageTitle";
import { translate } from "@/i18n/translate";

export const generateMetadata = pageTitle("chat");

// Lets the composer pad itself clear of the home indicator on notched phones.
export const viewport: Viewport = { viewportFit: "cover" };

/** On a laptop or a projector the chat sits in a phone, captioned, so it reads as the customer's. */
export default async function ChatPage({ params }: PageProps<"/[lang]/chat">) {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  return (
    <PhoneFrame
      frameFrom="md"
      caption={translate(messages[locale].common, locale, "phone.caption")}
    >
      <Suspense>
        <ChatScreen />
      </Suspense>
    </PhoneFrame>
  );
}
