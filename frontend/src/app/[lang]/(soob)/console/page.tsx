import { Suspense } from "react";
import { ConsoleScreen } from "@/features/console/ConsoleScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("console");

export default function ConsolePage() {
  return (
    <Suspense>
      <ConsoleScreen />
    </Suspense>
  );
}
