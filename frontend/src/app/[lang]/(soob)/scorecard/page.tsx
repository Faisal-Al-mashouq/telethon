import { Suspense } from "react";
import { ScorecardScreen } from "@/features/scorecard/ScorecardScreen";

export const metadata = { title: "Scorecard" };

export default function ScorecardPage() {
  return (
    <Suspense>
      <ScorecardScreen />
    </Suspense>
  );
}
