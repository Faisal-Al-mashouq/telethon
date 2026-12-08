import { MessageSquare } from "lucide-react";
import type { Locale } from "@/data/types";
import { cn } from "@/lib/cn";

/**
 * The SMS a fixed customer gets, as it lands on their lock screen: the sender, "now", the message.
 * The text is the incident's own "fixed" message (masked line, no IDs), in the language given.
 */
export function SmsBanner({
  sender,
  when,
  body,
  locale,
  shown,
}: {
  sender: string;
  when: string;
  body: string;
  locale: Locale;
  /** Slides in when it turns true (fades only under reduced motion). */
  shown: boolean;
}) {
  return (
    <div
      data-sms
      data-shown={shown}
      className={cn(
        "rounded-[22px] bg-surface/90 p-3.5 shadow-e2 backdrop-blur-md transition-[opacity,translate] duration-500",
        shown ? "translate-y-0 opacity-100" : "-translate-y-6 opacity-0",
      )}
    >
      <div className="mb-1 flex items-center gap-2">
        <span
          aria-hidden
          className="grid size-6 place-items-center rounded-md bg-success text-white"
        >
          <MessageSquare className="size-3.5" />
        </span>
        <span className="flex-1 text-sm font-semibold" dir="ltr">
          {sender}
        </span>
        <span className="text-sm text-fg-muted">{when}</span>
      </div>
      <p
        lang={locale}
        dir={locale === "ar" ? "rtl" : "ltr"}
        className="text-[15px] leading-snug"
      >
        {body}
      </p>
    </div>
  );
}
