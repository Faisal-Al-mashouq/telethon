import { Suspense } from "react";
import { ScorecardScreen } from "@/features/scorecard/ScorecardScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("scorecard");

export default function ScorecardPage() {
  return (
    <Suspense>
      <ScorecardScreen />
    </Suspense>
  );
}
