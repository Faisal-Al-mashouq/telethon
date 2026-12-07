import { Suspense } from "react";
import { AggregatorCasesScreen } from "@/features/aggregator/AggregatorCasesScreen";

export const metadata = { title: "Cases" };

export default function AggregatorCasesPage() {
  return (
    <Suspense>
      <AggregatorCasesScreen />
    </Suspense>
  );
}
