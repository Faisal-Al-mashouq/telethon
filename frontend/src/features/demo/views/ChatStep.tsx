"use client";

import { Check } from "lucide-react";
import { PhoneFrame } from "@/components/app/PhoneFrame";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";
import { L0_TICKS_AT, StagePhoneChat } from "./StagePhoneChat";

const TICKS = ["language", "verified", "order", "case"] as const;

/** The phone's content is scaled up a little so it reads from the back of the room. */
export const STAGE_PHONE_ZOOM = 1.12;

/**
 * Frame 4: a customer still writes in. Hana's Arabic chat replays on her phone; beside it, what L0
 * did, each tick landing as it happens in the chat.
 */
export function ChatStep({ reveal }: { reveal: number }) {
  const t = useT("demo");
  const tc = useT("common");
  return (
    <>
      <LiveRegion className="justify-center gap-10">
        <Eyebrow>{t("steps.chat.title")}</Eyebrow>
        <ol className="flex flex-col gap-8">
          {TICKS.map((tick) => {
            const done = reveal >= L0_TICKS_AT[tick];
            return (
              <li
                key={tick}
                data-done={done}
                className={cn(
                  "flex items-center gap-7 transition-opacity duration-300",
                  done ? "opacity-100" : "opacity-25",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-16 shrink-0 place-items-center rounded-full",
                    done
                      ? "bg-success text-white"
                      : "border-2 border-line-strong",
                  )}
                >
                  {done && <Check className="size-9" strokeWidth={3} />}
                </span>
                <span className="text-[44px] leading-tight font-semibold">
                  {t(`steps.chat.ticks.${tick}`)}
                </span>
              </li>
            );
          })}
        </ol>
      </LiveRegion>
      <SideRegion className="items-center">
        <PhoneFrame
          frameFrom="always"
          caption={tc("phone.caption")}
          className="[--phone-h:740px] [&>p]:text-[22px] [&>p]:leading-[1.3]"
        >
          <StagePhoneChat reveal={reveal} zoom={STAGE_PHONE_ZOOM} />
        </PhoneFrame>
      </SideRegion>
    </>
  );
}
