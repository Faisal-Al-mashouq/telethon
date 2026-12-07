import { Suspense } from "react";
import { AggregatorCasesScreen } from "@/features/aggregator/AggregatorCasesScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("aggregator");

export default function AggregatorCasesPage() {
  return (
    <Suspense>
      <AggregatorCasesScreen />
    </Suspense>
  );
}
