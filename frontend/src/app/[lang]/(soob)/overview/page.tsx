import { Suspense } from "react";
import { OverviewScreen } from "@/features/overview/OverviewScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("overview");

export default function OverviewPage() {
  return (
    <Suspense>
      <OverviewScreen />
    </Suspense>
  );
}
