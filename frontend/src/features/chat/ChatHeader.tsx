"use client";

import { Phone, RotateCcw } from "lucide-react";
import { LocaleToggle } from "@/components/app/LocaleToggle";
import { AiTag } from "@/components/domain/AiTag";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/I18nProvider";

/** Who the customer is talking to, plus the ways out: call, language, start over. */
export function ChatHeader({
  onCall,
  onStartOver,
  inCall,
}: {
  onCall?: () => void;
  onStartOver: () => void;
  inCall?: boolean;
}) {
  const t = useT("chat");
  return (
    <header className="flex shrink-0 items-center gap-1 border-b border-line bg-surface px-3 py-2">
      <div className="min-w-0 flex-1 pe-1">
        <h1 className="truncate text-md font-semibold">{t("header.name")}</h1>
        <div className="flex items-center gap-1.5">
          <AiTag />
          <p className="truncate text-xs text-fg-muted">{t("header.status")}</p>
        </div>
      </div>
      {!inCall && onCall && (
        <Button
          variant="secondary"
          aria-label={t("header.callLabel")}
          onClick={onCall}
          className="h-11 px-2.5"
        >
          <Phone aria-hidden />
          {t("header.call")}
        </Button>
      )}
      <LocaleToggle className="h-11 px-2" />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("header.startOverLabel")}
        title={t("header.startOver")}
        onClick={onStartOver}
        className="size-11 after:inset-0"
      >
        <RotateCcw aria-hidden className="rtl:-scale-x-100" />
      </Button>
    </header>
  );
}
