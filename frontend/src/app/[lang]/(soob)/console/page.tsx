import { Suspense } from "react";
import { ConsoleScreen } from "@/features/console/ConsoleScreen";

export const metadata = { title: "Review" };

export default function ConsolePage() {
  return (
    <Suspense>
      <ConsoleScreen />
    </Suspense>
  );
}
